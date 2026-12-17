// Starts headless Google Chrome, serves one HTML file to it, and controls the
// page through the Chrome DevTools Protocol. Uses only what ships with Node 22+.
import { spawn } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import http from 'node:http';
import { tmpdir } from 'node:os';
import path from 'node:path';

const CHROME_PATHS = [
    process.env.CHROME_PATH,
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    '/usr/bin/google-chrome',
    '/usr/bin/google-chrome-stable',
    '/usr/bin/chromium',
    '/usr/bin/chromium-browser',
    'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
];

const STEP_DELAY_MS = 15;
const PAGE_LOAD_DELAY_MS = 250;
const CHROME_START_TIMEOUT_MS = 15000;
const CHROME_EXIT_TIMEOUT_MS = 5000;

const KEY_CODES = { Backspace: 8, Tab: 9, Enter: 13, Escape: 27 };

const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));

function findChrome() {
    const found = CHROME_PATHS.find(p => p && existsSync(p));
    if (!found) throw new Error('Google Chrome not found. Install it or set CHROME_PATH.');
    return found;
}

async function serveFile(file) {
    const server = http.createServer((request, response) => {
        response.setHeader('content-type', 'text/html; charset=utf-8');
        response.end(readFileSync(file));
    });
    await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
    return { server, origin: `http://127.0.0.1:${server.address().port}` };
}

async function startChrome(profileDir) {
    const args = [
        '--headless=new',
        '--no-first-run',
        '--no-default-browser-check',
        '--remote-debugging-port=0',
        `--user-data-dir=${profileDir}`,
        'about:blank',
    ];
    // GitHub's Linux runners don't allow Chrome's sandbox.
    if (process.env.CI) args.unshift('--no-sandbox');

    const chrome = spawn(findChrome(), args, { stdio: ['ignore', 'ignore', 'pipe'] });

    const devToolsUrl = await new Promise((resolve, reject) => {
        let stderr = '';
        chrome.stderr.on('data', chunk => {
            stderr += chunk;
            const match = stderr.match(/ws:\/\/\S+/);
            if (match) resolve(match[0]);
        });
        setTimeout(() => reject(new Error(`Chrome did not start:\n${stderr}`)), CHROME_START_TIMEOUT_MS).unref();
    });
    return { chrome, devToolsUrl };
}

class DevTools {
    #socket;
    #nextId = 1;
    #pending = new Map();
    #listeners = new Map();
    sessionId = undefined;

    static async connect(url) {
        const devTools = new DevTools();
        devTools.#socket = new WebSocket(url);
        devTools.#socket.onmessage = event => devTools.#receive(JSON.parse(event.data));
        await new Promise(resolve => { devTools.#socket.onopen = resolve; });
        return devTools;
    }

    send(method, params = {}) {
        const id = this.#nextId++;
        const isBrowserWide = method.startsWith('Target.') || method.startsWith('Browser.');
        const sessionId = isBrowserWide ? undefined : this.sessionId;
        this.#socket.send(JSON.stringify({ id, method, params, sessionId }));
        return new Promise((resolve, reject) => this.#pending.set(id, { resolve, reject }));
    }

    on(method, listener) {
        this.#listeners.set(method, listener);
    }

    close() {
        this.#socket.close();
    }

    #receive(message) {
        if (message.id) {
            const { resolve, reject } = this.#pending.get(message.id);
            this.#pending.delete(message.id);
            if (message.error) reject(new Error(JSON.stringify(message.error)));
            else resolve(message.result);
        } else {
            this.#listeners.get(message.method)?.(message.params);
        }
    }
}

// Runs in the page: returns the centre of the nth visible match, or why it can't be clicked.
function findClickPoint(selector, nth) {
    const visible = [...document.querySelectorAll(selector)].filter(el => el.checkVisibility());
    const element = visible.at(nth);
    if (!element) return { error: `No visible element matches ${selector}` };

    element.scrollIntoView({ block: 'center' });
    const box = element.getBoundingClientRect();
    const x = box.x + box.width / 2;
    const y = box.y + box.height / 2;
    const topmost = document.elementFromPoint(x, y);
    if (!element.contains(topmost) && !topmost?.contains(element)) {
        return { error: `${selector} is covered by another element` };
    }
    return { x, y };
}

export class Page {
    errors = [];
    dialogs = 0;

    constructor({ devTools, chrome, server, origin, profileDir }) {
        this.devTools = devTools;
        this.chrome = chrome;
        this.server = server;
        this.origin = origin;
        this.profileDir = profileDir;

        devTools.on('Runtime.exceptionThrown', ({ exceptionDetails }) => {
            this.errors.push(exceptionDetails.exception?.description ?? exceptionDetails.text);
        });
        devTools.on('Page.javascriptDialogOpening', () => {
            this.dialogs++;
            devTools.send('Page.handleJavaScriptDialog', { accept: true });
        });
    }

    // Loads a fresh copy of the page at the given viewport size.
    async reload({ width = 1000, height = 900 } = {}) {
        await this.devTools.send('Emulation.setDeviceMetricsOverride', {
            width, height, deviceScaleFactor: 1, mobile: width < 600,
        });
        await this.devTools.send('Page.navigate', { url: `${this.origin}/?load=${performance.now()}` });
        await sleep(PAGE_LOAD_DELAY_MS);
    }

    // Runs a function (or expression string) in the page and returns its JSON-safe result.
    async evaluate(fn, ...args) {
        const expression = typeof fn === 'function' ? `(${fn})(...${JSON.stringify(args)})` : fn;
        const result = await this.devTools.send('Runtime.evaluate', {
            expression, awaitPromise: true, returnByValue: true, userGesture: true,
        });
        if (result.exceptionDetails) {
            const details = result.exceptionDetails;
            throw new Error(details.exception?.description ?? details.text);
        }
        return result.result.value;
    }

    // A real mouse click on the nth visible element matching the selector.
    async click(selector, { nth = 0 } = {}) {
        const point = await this.evaluate(findClickPoint, selector, nth);
        if (point.error) throw new Error(point.error);
        for (const type of ['mousePressed', 'mouseReleased']) {
            await this.devTools.send('Input.dispatchMouseEvent', { type, x: point.x, y: point.y, button: 'left', clickCount: 1 });
        }
        await sleep(STEP_DELAY_MS);
    }

    // Clicks a text field, selects its contents and types over them.
    async fill(selector, text, options) {
        await this.click(selector, options);
        await this.evaluate(() => document.activeElement.select?.());
        if (text === '') await this.press('Backspace');
        else await this.type(text);
    }

    // Types into whatever has focus, as if pasted.
    async type(text) {
        await this.devTools.send('Input.insertText', { text });
        await sleep(STEP_DELAY_MS);
    }

    async press(key) {
        const event = { key, code: key, windowsVirtualKeyCode: KEY_CODES[key] };
        await this.devTools.send('Input.dispatchKeyEvent', { type: 'keyDown', ...event, text: key === 'Enter' ? '\r' : undefined });
        await this.devTools.send('Input.dispatchKeyEvent', { type: 'keyUp', ...event });
        await sleep(STEP_DELAY_MS);
    }

    async close() {
        this.devTools.close();
        const exited = new Promise(resolve => {
            if (this.chrome.exitCode !== null) resolve();
            else this.chrome.once('exit', resolve);
        });
        this.chrome.kill();
        this.server.close();
        await Promise.race([exited, sleep(CHROME_EXIT_TIMEOUT_MS)]);
        try {
            rmSync(this.profileDir, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
        } catch (error) {
            console.warn('Could not remove the temporary Chrome profile:', error.message);
        }
    }
}

export async function launch(htmlFile) {
    const { server, origin } = await serveFile(htmlFile);
    const profileDir = mkdtempSync(path.join(tmpdir(), 'qpe-test-'));
    const { chrome, devToolsUrl } = await startChrome(profileDir);
    const devTools = await DevTools.connect(devToolsUrl);

    const { targetId } = await devTools.send('Target.createTarget', { url: 'about:blank' });
    devTools.sessionId = (await devTools.send('Target.attachToTarget', { targetId, flatten: true })).sessionId;
    await devTools.send('Page.enable');
    await devTools.send('Runtime.enable');
    await devTools.send('Browser.grantPermissions', { origin, permissions: ['clipboardReadWrite', 'clipboardSanitizedWrite'] });

    return new Page({ devTools, chrome, server, origin, profileDir });
}
