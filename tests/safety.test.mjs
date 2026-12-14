// Injection, rejected input, copying, phone-width layout and accessible names.
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { JOBS, WIKIPEDIA, openEditor, output, start } from './editor.mjs';

const page = await openEditor();

describe('safety', () => {
    it('pasted markup is shown as text, not run', async () => {
        const attack = encodeURIComponent('" onmouseover="alert(1)');
        const image = encodeURIComponent('<img src=x onerror=alert(1)>');
        await start(page, `https://example.com/?x=${attack}&y=${image}#x=${attack}&${image}=1`);
        assert.ok(await page.evaluate(() => !document.querySelector('[onmouseover], [onerror]')));
        assert.equal(page.dialogs, 0);
    });

    for (const input of ['javascript:alert(1)', 'myapp://x#a=1', 'nope']) {
        it(`rejects ${input}`, async () => {
            await start(page, input);
            assert.equal(await output(page), null);
            assert.ok(await page.evaluate(() => document.getElementById('urlError').textContent.length > 0));
        });
    }

    it('Copy puts the URL on the clipboard', async () => {
        await start(page, JOBS);
        await page.click('#copyBtn');
        await new Promise(resolve => setTimeout(resolve, 200));
        assert.equal(await page.evaluate(() => navigator.clipboard.readText()), JOBS);
    });
});

describe('no sideways scrolling at 375px wide', () => {
    for (const url of [`${WIKIPEDIA}#User_interface`, JOBS, 'https://example.com/#/jobs?c=A', 'https://example.com/#jobs?company=A']) {
        it(url, async () => {
            await start(page, url, { width: 375, height: 800 });
            assert.ok(await page.evaluate(() => document.documentElement.scrollWidth) <= 375);
        });
    }
});

describe('every visible control has an accessible name', () => {
    for (const url of ['', `${WIKIPEDIA}#User_interface`, JOBS, 'https://example.com/#header?key=value', 'https://example.com/#/jobs?c=A']) {
        it(url || 'empty page', async () => {
            await start(page, url);
            const unnamed = await page.evaluate(() => [...document.querySelectorAll('input, select, textarea, button')]
                .filter(el => el.checkVisibility())
                .filter(el => !el.getAttribute('aria-label') && !el.labels?.length && !(el.tagName === 'BUTTON' && el.textContent.trim()))
                .map(el => el.outerHTML.slice(0, 90)));
            assert.deepEqual(unnamed, []);
        });
    }
});
