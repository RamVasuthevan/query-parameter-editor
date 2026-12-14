// Bugs found by an adversarial review of the fragment editor. Each test failed
// before its fix.
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
    JOBS, WIKIPEDIA, expectUrl, fragment, fragmentHint, openEditor, output, query,
    rowKeys, setUrlField, start, typeUrl, visibleCount,
} from './editor.mjs';

const page = await openEditor();

describe('an anchor and fragment parameters are not mixed by accident', () => {
    it('a switched-off anchor still steers new parameters to the query', async () => {
        await start(page, `${WIKIPEDIA}#User_interface`);
        await page.click(fragment.headToggle);
        assert.equal(await visibleCount(page, fragment.addToQuery), 1);
        assert.equal(await visibleCount(page, fragment.addParameter), 0);
    });

    it('a switched-off text link still steers new parameters to the query', async () => {
        await start(page, 'https://example.com/#:~:text=hello');
        await page.click(fragment.headToggle);
        assert.equal(await visibleCount(page, fragment.addToQuery), 1);
        assert.equal(await visibleCount(page, fragment.addParameter), 0);
        assert.equal(await visibleCount(page, fragment.addAnyway), 0);
    });

    it('a text link followed by parameters is flagged', async () => {
        await start(page, 'https://example.com/#k=v');
        await page.click(fragment.addHead);
        await page.type(':~:text=hello');
        assert.equal(await output(page), 'https://example.com/#:~:text=hello?k=v');
        assert.match(await fragmentHint(page), /won.t/i);
    });

    it('"Move parameters to query" works after typing header?key=value into one field', async () => {
        await start(page, `${WIKIPEDIA}#header`);
        await page.fill(fragment.headField, 'header?key=value');
        await page.click(fragment.moveToQuery);
        await expectUrl(page, `${WIKIPEDIA}?key=value#header`);
    });

    it('a word without / before parameters gets conditional wording and "Make it a route"', async () => {
        await start(page, 'https://example.com/#jobs?company=A');
        assert.match(await fragmentHint(page), /only useful if/i);
        await page.click(fragment.makeRoute);
        await expectUrl(page, 'https://example.com/#/jobs?company=A');
    });
});

describe('routes join their parameters correctly', () => {
    it('a route typed with its own ? joins existing parameters with &', async () => {
        await start(page, 'https://example.com/#/jobs?company=A');
        await page.fill(fragment.headField, '/saved?x=1');
        await expectUrl(page, 'https://example.com/#/saved?x=1&company=A');
    });

    it('turning a route off leaves no stray ?', async () => {
        await start(page, 'https://example.com/#/jobs?c=A');
        await page.click(fragment.headToggle);
        await expectUrl(page, 'https://example.com/#c=A');
    });

    it('removing a route leaves no stray ?', async () => {
        await start(page, 'https://example.com/#/jobs?c=A');
        await page.click(fragment.headRemove);
        await expectUrl(page, 'https://example.com/#c=A');
    });
});

describe('switched-off rows survive edits to the URL field', () => {
    it('a query row survives typing the URL character by character', async () => {
        await start(page, `${WIKIPEDIA}?a=1&b=2&c=3`);
        await page.click(query.toggle, { nth: 1 });
        await typeUrl(page, `${WIKIPEDIA}?a=1&c=3`);
        assert.deepEqual(await rowKeys(page, 'query'), ['a', 'b (off)', 'c']);
        await page.click(query.toggle, { nth: 1 });
        await expectUrl(page, `${WIKIPEDIA}?a=1&b=2&c=3`);
    });

    it('a fragment row survives typing the URL character by character', async () => {
        await start(page, JOBS);
        await page.click(fragment.toggle, { nth: 1 });
        await typeUrl(page, 'http://localhost:8765/#company=Stripe');
        assert.deepEqual(await rowKeys(page, 'fragment'), ['company', 'location (off)']);
    });

    it('retyping a switched-off row does not duplicate it', async () => {
        await start(page, `${WIKIPEDIA}?a=1&b=2`);
        await page.click(query.toggle, { nth: 1 });
        await setUrlField(page, `${WIKIPEDIA}?a=1&b=2`);
        assert.deepEqual(await rowKeys(page, 'query'), ['a', 'b']);
    });

    it('an invalid URL hides the output instead of leaving a stale one to copy', async () => {
        await start(page, `${WIKIPEDIA}?a=1`);
        await setUrlField(page, 'example.org/?secret=2');
        assert.equal(await output(page), null);
    });
});

describe('the fragment says who reads it', () => {
    it('an anchor row is labelled and the hint names the browser', async () => {
        await start(page, `${WIKIPEDIA}#User_interface`);
        assert.match(await page.evaluate(s => document.querySelector(s).innerText, fragment.headRow), /Anchor/);
        assert.match(await fragmentHint(page), /browser/i);
    });

    it("a route row is labelled and the hint names the site's JavaScript", async () => {
        await start(page, 'https://example.com/#/jobs?c=A');
        assert.match(await page.evaluate(s => document.querySelector(s).innerText, fragment.headRow), /Route/);
        assert.match(await fragmentHint(page), /JavaScript/);
    });

    it("parameters' hint names the site's JavaScript", async () => {
        await start(page, JOBS);
        assert.match(await fragmentHint(page), /JavaScript/);
    });

    it('#page=5 on a PDF names the PDF viewer and offers no route', async () => {
        await start(page, 'https://example.com/a.pdf#page=5');
        assert.match(await fragmentHint(page), /PDF/);
        assert.equal(await visibleCount(page, fragment.addHead), 0);
    });
});

describe('keyboard and screen readers', () => {
    it('removing the last fragment parameter moves focus to "+ Parameter"', async () => {
        await start(page, 'https://example.com/#a=1');
        await page.click(fragment.remove);
        assert.ok(await page.evaluate(() => document.activeElement.classList.contains('add-param')));
    });

    it('row controls are named by their key', async () => {
        await start(page, JOBS);
        const labels = await page.evaluate(s => [s.toggle, s.remove].map(sel => document.querySelector(sel).getAttribute('aria-label')), fragment);
        assert.match(labels[0], /company/);
        assert.match(labels[1], /Remove .*company/);
    });

    it('row names follow edits to the key', async () => {
        await start(page, JOBS);
        await page.fill(fragment.key, 'firm');
        assert.match(await page.evaluate(s => document.querySelector(s).getAttribute('aria-label'), fragment.toggle), /firm/);
    });
});
