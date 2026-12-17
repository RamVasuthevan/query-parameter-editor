// Helpers for driving index.html. Each test file calls openEditor() once.
import assert from 'node:assert/strict';
import path from 'node:path';
import { after } from 'node:test';
import { fileURLToPath } from 'node:url';
import { launch } from './browser.mjs';

const INDEX_HTML = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'index.html');

export const WIKIPEDIA = 'https://en.wikipedia.org/wiki/Google_Chrome';
export const JOBS = 'http://localhost:8765/#company=Affirm&location=Canada';

const QUERY = '#querySection';
const FRAGMENT = '#hashSection';

export const query = {
    key: `${QUERY} [data-field=key]`,
    value: `${QUERY} [data-field=value]`,
    toggle: `${QUERY} .param-row .param-toggle`,
    addParameter: `${QUERY} .add-param`,
};

export const fragment = {
    key: `${FRAGMENT} [data-field=key]`,
    value: `${FRAGMENT} [data-field=value]`,
    toggle: `${FRAGMENT} .param-row .param-toggle`,
    remove: `${FRAGMENT} .param-row .btn-remove`,
    headRow: `${FRAGMENT} .head-row`,
    headField: `${FRAGMENT} .head-row [data-field=prefix]`,
    headToggle: `${FRAGMENT} .head-row .param-toggle`,
    headRemove: `${FRAGMENT} .head-row .btn-remove`,
    addParameter: `${FRAGMENT} .add-param`,
    addHead: `${FRAGMENT} .add-head`,
    addAnyway: `${FRAGMENT} .add-anyway`,
    addToQuery: `${FRAGMENT} .add-to-query`,
    moveToQuery: `${FRAGMENT} .move-to-query`,
    makeRoute: `${FRAGMENT} .make-route`,
};

// Starts Chrome for this test file and closes it when the file's tests finish,
// failing the run if the page threw any uncaught errors along the way.
export async function openEditor() {
    const page = await launch(INDEX_HTML);
    after(async () => {
        const { errors } = page;
        await page.close();
        assert.deepEqual(errors, [], 'the page threw uncaught errors');
    });
    return page;
}

// Fresh page with the URL pasted into the URL field.
export async function start(page, url, viewport) {
    await page.reload(viewport);
    await setUrlField(page, url);
}

// Sets the URL field as a paste would, without clicking.
export function setUrlField(page, text) {
    return page.evaluate(value => {
        const field = document.getElementById('urlInput');
        field.value = value;
        field.dispatchEvent(new Event('input', { bubbles: true }));
    }, text);
}

// Selects the URL field and types the new URL one character at a time.
export async function typeUrl(page, url) {
    await page.click('#urlInput');
    await page.evaluate(() => document.getElementById('urlInput').select());
    for (const character of url) await page.type(character);
    await page.press('Tab');
}

export function output(page) {
    return page.evaluate(() => {
        const link = document.getElementById('outputUrl');
        return link.checkVisibility() ? link.textContent : null;
    });
}

export function urlField(page) {
    return page.evaluate(() => document.getElementById('urlInput').value);
}

export function fragmentHint(page) {
    return page.evaluate(() => document.getElementById('hashHint').textContent);
}

export function visibleCount(page, selector) {
    return page.evaluate(s => [...document.querySelectorAll(s)].filter(el => el.checkVisibility()).length, selector);
}

// Keys of a section's parameter rows, with "(off)" after switched-off ones.
export function rowKeys(page, section) {
    return page.evaluate(s => [...document.querySelectorAll(`${s} .param-row`)].map(row => {
        const key = row.querySelector('[data-field=key]').value;
        return row.classList.contains('disabled') ? `${key} (off)` : key;
    }), section === 'query' ? QUERY : FRAGMENT);
}

// The output and the URL field must both show the expected URL.
export async function expectUrl(page, expected) {
    assert.equal(await output(page), expected, 'output');
    assert.equal(await urlField(page), expected, 'URL field');
}
