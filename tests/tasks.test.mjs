// Everyday edits, done with real clicks and typing.
import assert from 'node:assert/strict';
import { it } from 'node:test';
import { JOBS, WIKIPEDIA, expectUrl, fragment, openEditor, output, start } from './editor.mjs';

const page = await openEditor();

async function typePair(key, value) {
    await page.type(key);
    await page.press('Tab');
    await page.type(value);
}

it('change an anchor', async () => {
    await start(page, `${WIKIPEDIA}#User_interface`);
    await page.fill(fragment.headField, 'History');
    await expectUrl(page, `${WIKIPEDIA}#History`);
});

it('add an anchor', async () => {
    await start(page, WIKIPEDIA);
    await page.click(fragment.addHead);
    await page.type('History');
    await expectUrl(page, `${WIKIPEDIA}#History`);
});

it('turn an anchor off, then on', async () => {
    await start(page, `${WIKIPEDIA}#User_interface`);
    await page.click(fragment.headToggle);
    assert.equal(await output(page), WIKIPEDIA);
    await page.click(fragment.headToggle);
    await expectUrl(page, `${WIKIPEDIA}#User_interface`);
});

it('remove the whole fragment', async () => {
    await start(page, `${WIKIPEDIA}#User_interface`);
    await page.click(fragment.headRemove);
    await expectUrl(page, WIKIPEDIA);
});

it('add a query parameter to a page with an anchor', async () => {
    await start(page, `${WIKIPEDIA}#User_interface`);
    await page.click(fragment.addToQuery);
    await typePair('key', 'value');
    await expectUrl(page, `${WIKIPEDIA}?key=value#User_interface`);
});

it('change a fragment value', async () => {
    await start(page, JOBS);
    await page.fill(fragment.value, 'Stripe');
    await expectUrl(page, JOBS.replace('Affirm', 'Stripe'));
});

it('turn a fragment parameter off, then on', async () => {
    await start(page, JOBS);
    await page.click(fragment.toggle, { nth: 1 });
    assert.equal(await output(page), 'http://localhost:8765/#company=Affirm');
    await page.click(fragment.toggle, { nth: 1 });
    await expectUrl(page, JOBS);
});

it('add a fragment parameter', async () => {
    await start(page, JOBS);
    await page.click(fragment.addParameter);
    await typePair('remote', 'true');
    await expectUrl(page, `${JOBS}&remote=true`);
});

it('remove one fragment parameter', async () => {
    await start(page, JOBS);
    await page.click(fragment.remove);
    await expectUrl(page, 'http://localhost:8765/#location=Canada');
});

it('build a fragment parameter from nothing', async () => {
    await start(page, 'https://example.com/');
    await page.click(fragment.addParameter);
    await typePair('company', 'A');
    await expectUrl(page, 'https://example.com/#company=A');
});

it('change a route and keep its parameter', async () => {
    await start(page, 'https://example.com/#/jobs?company=A');
    await page.fill(fragment.headField, '/saved');
    await expectUrl(page, 'https://example.com/#/saved?company=A');
});

it('build a route and parameter from nothing', async () => {
    await start(page, 'https://example.com/');
    await page.click(fragment.addHead);
    await page.type('/jobs');
    await page.click(fragment.addParameter);
    await typePair('company', 'A');
    await expectUrl(page, 'https://example.com/#/jobs?company=A');
});

it('edit a parameter after an anchor', async () => {
    await start(page, 'https://example.com/#header?key=value');
    await page.fill(fragment.value, '2');
    await expectUrl(page, 'https://example.com/#header?key=2');
});

it('change #page=5 to page 6', async () => {
    await start(page, 'https://example.com/a.pdf#page=5');
    await page.fill(fragment.value, '6');
    await expectUrl(page, 'https://example.com/a.pdf#page=6');
});

it('change the text of a text link', async () => {
    await start(page, 'https://example.com/#:~:text=hello');
    await page.fill(fragment.headField, ':~:text=goodbye');
    await expectUrl(page, 'https://example.com/#:~:text=goodbye');
});
