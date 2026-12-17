// The "Try an example" chips: each example loads unchanged, and its
// "Try this" instructions give the URL they describe.
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { expectUrl, fragment, fragmentHint, openEditor, query } from './editor.mjs';

const page = await openEditor();

const CHIP = '#examplesList .example-chip';

async function pickExample(title, viewport) {
    await page.reload(viewport);
    const titles = await page.evaluate(s => [...document.querySelectorAll(s)].map(el => el.textContent), CHIP);
    const index = titles.indexOf(title);
    assert.notEqual(index, -1, `no example titled ${title}`);
    await page.click(CHIP, { nth: index });
}

async function typePair(key, value) {
    await page.type(key);
    await page.press('Tab');
    await page.type(value);
}

const stripIsVisible = () => page.evaluate(() => !document.getElementById('exampleStrip').hidden);
const pressedChips = () => page.evaluate(s => [...document.querySelectorAll(s)].filter(el => el.getAttribute('aria-pressed') === 'true').map(el => el.textContent), CHIP);
const noteCount = () => page.evaluate(() => document.querySelectorAll('.example-note-row').length);

function annotations(section) {
    return page.evaluate(s => {
        const rows = [...document.querySelectorAll(`${s} .item-row`)];
        const name = row => row.querySelector('[data-field=key]')?.value ?? row.querySelector('.head-kind').textContent;
        return {
            targets: rows.filter(row => row.classList.contains('example-target')).map(name),
            notes: Object.fromEntries(rows
                .filter(row => row.nextElementSibling?.classList.contains('example-note-row'))
                .map(row => [name(row), row.nextElementSibling.querySelector('.example-note').textContent])),
            orphans: [...document.querySelectorAll(`${s} .example-note-row.orphan`)].map(row => row.textContent),
        };
    }, section === 'query' ? '#querySection' : '#hashSection');
}

describe('the example chips', () => {
    it('loads every example unchanged and shows its strip', async () => {
        await page.reload();
        const examples = await page.evaluate(() => EXAMPLES.map(({ title, url }) => ({ title, url })));
        assert.equal(examples.length, 7);
        for (const { title, url } of examples) {
            await pickExample(title);
            await expectUrl(page, new URL(url).href);
            assert.equal(await page.evaluate(() => document.getElementById('exampleTitle').textContent), title);
            assert.ok(await stripIsVisible());
            assert.deepEqual(await pressedChips(), [title]);
        }
    });

    it('a chip works from the keyboard', async () => {
        await page.reload();
        await page.evaluate(() => document.querySelector('.example-chip').focus());
        await page.press('Enter');
        assert.ok(await stripIsVisible());
        assert.ok(await noteCount() > 0);
    });

    it('puts each parameter’s meaning under its row and highlights the rows “Try this” names', async () => {
        await pickExample('Edit an API URL');
        const { targets, notes } = await annotations('query');
        assert.deepEqual(targets, ['labels', 'page']);
        assert.deepEqual(Object.keys(notes), ['state', 'labels', 'sort', 'direction', 'per_page', 'page']);
        assert.match(notes.per_page, /100 at most/);
        const describedBy = await page.evaluate(() => document.querySelector('#querySection [data-field=key]').getAttribute('aria-describedby'));
        assert.match(await page.evaluate(id => document.getElementById(id).textContent, describedBy), /open \(the default\)/);
    });

    it('a name covering several keys explains them once', async () => {
        await pickExample('Remove trackers from a link');
        const { notes, targets } = await annotations('query');
        assert.deepEqual(targets, ['utm_source', 'utm_medium', 'utm_campaign']);
        assert.match(notes.utm_source, /Tracking parameters for analytics/);
        assert.equal(notes.utm_medium, 'Used in Try this. Same as utm_source above.');
    });

    it('notes the route, anchor and text link rows', async () => {
        await pickExample('Deep link into a web app');
        assert.match((await annotations('hash')).notes.Route, /opens that API call/);
        await page.fill(fragment.headField, '/store/getInventory');
        assert.deepEqual((await annotations('hash')).orphans, [], 'an edited route leaves no “isn’t in this URL yet” note');
        await pickExample('Link to highlighted text');
        const { notes, targets } = await annotations('hash');
        assert.match(notes['Text link'], /:~:.*text=.*&text=/s);
        assert.deepEqual(targets, ['Text link']);
    });

    it('a key not in the URL yet gets its own note, which moves to the row once added', async () => {
        await pickExample('Add UTM tracking parameters');
        assert.equal((await annotations('query')).orphans.length, 1);
        assert.deepEqual(await page.evaluate(() => [...document.querySelectorAll('button.example-target')].map(b => `${b.closest('tbody').id} ${b.textContent}`)), ['querySection + Parameter']);
        assert.deepEqual((await annotations('hash')).targets, [], 'the anchor row is left alone');
        await page.click(query.addParameter);
        await typePair('utm_term', 'code_hosting');
        const { orphans, notes, targets } = await annotations('query');
        assert.deepEqual(orphans, []);
        assert.equal(notes.utm_term, 'Used in Try this. The paid search keyword.');
        assert.deepEqual(targets, ['utm_term']);
        assert.deepEqual((await annotations('hash')).targets, []);
    });

    it('typing a different URL clears the strip, notes and highlights', async () => {
        await pickExample('Open a PDF at a page');
        await page.click('#urlInput');
        await page.type('x');
        assert.ok(!(await stripIsVisible()));
        assert.equal(await noteCount(), 0);
        assert.equal(await page.evaluate(() => document.querySelectorAll('.example-target').length), 0);
        assert.deepEqual(await pressedChips(), []);
    });

    it('editing the table keeps the notes', async () => {
        await pickExample('Open a PDF at a page');
        await page.click(fragment.toggle, { nth: 1 });
        assert.equal(await noteCount(), 2);
        assert.deepEqual(await page.evaluate(() => [...document.querySelectorAll('#hashSection .example-note-row')].map(row => row.classList.contains('off'))), [false, true]);
    });

    const isCleared = () => page.evaluate(() => ({
        url: document.getElementById('urlInput').value,
        rows: document.querySelectorAll('.param-row, .head-row').length,
        notes: document.querySelectorAll('.example-note-row').length,
        strip: !document.getElementById('exampleStrip').hidden,
        pressed: document.querySelectorAll('.example-chip[aria-pressed=true]').length,
    }));
    const CLEARED = { url: '', rows: 0, notes: 0, strip: false, pressed: 0 };

    it('the clear button removes the example and returns focus to its chip', async () => {
        await pickExample('Open a PDF at a page');
        await page.click('#exampleClose');
        assert.deepEqual(await isCleared(), CLEARED);
        assert.equal(await page.evaluate(() => document.activeElement.textContent), 'Open a PDF at a page');
    });

    it('clicking the chosen chip again removes the example', async () => {
        await pickExample('Remove trackers from a link');
        await page.click('.example-chip[aria-pressed=true]');
        assert.deepEqual(await isCleared(), CLEARED);
    });

    it('Escape removes the example, but not while typing in a field', async () => {
        await pickExample('Add UTM tracking parameters');
        await page.click(query.key);
        await page.press('Escape');
        assert.ok(await stripIsVisible());
        await page.evaluate(() => document.querySelector('#querySection .param-toggle').focus());
        await page.press('Escape');
        assert.deepEqual(await isCleared(), CLEARED);
    });

    it('once the example is edited, Escape and its chip keep the URL and only drop the notes', async () => {
        const edited = 'https://api.github.com/repos/cli/cli/issues?state=all&sort=updated&direction=asc&per_page=100&page=2';
        await pickExample('Edit an API URL');
        await page.click(query.toggle, { nth: 1 });
        await page.press('Escape');
        assert.deepEqual(await isCleared(), { ...CLEARED, url: edited, rows: 6 });

        await pickExample('Edit an API URL');
        await page.click(query.toggle, { nth: 1 });
        await page.click('.example-chip[aria-pressed=true]');
        assert.deepEqual(await isCleared(), { ...CLEARED, url: edited, rows: 6 });
    });

    it('the clear button removes an edited example too', async () => {
        await pickExample('Edit an API URL');
        await page.click(query.toggle, { nth: 1 });
        await page.click('#exampleClose');
        assert.deepEqual(await isCleared(), CLEARED);
    });

    it('fits a 375px phone without sideways scrolling', async () => {
        for (const title of ['Edit a search URL', 'Link to highlighted text']) {
            await pickExample(title, { width: 375, height: 812 });
            assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= 375), title);
        }
    });
});

describe('each example’s “Try this” works as described', () => {
    it('Remove trackers from a link', async () => {
        await pickExample('Remove trackers from a link');
        for (let row = 4; row >= 2; row--) await page.click(query.toggle, { nth: row });
        await expectUrl(page, 'https://www.google.com/maps/search/?api=1&query=CN+Tower%2C+Toronto');
    });

    it('Link to highlighted text', async () => {
        await pickExample('Link to highlighted text');
        await page.fill(fragment.headField, ':~:text=hreflang&text=linked');
        await expectUrl(page, 'https://developer.mozilla.org/en-US/docs/Web/HTML/Reference/Elements/a#:~:text=hreflang&text=linked');
    });

    it('Open a PDF at a page', async () => {
        await pickExample('Open a PDF at a page');
        assert.match(await fragmentHint(page), /PDF/);
        await page.fill(fragment.value, '20');
        await expectUrl(page, 'https://www.rfc-editor.org/rfc/rfc9110.pdf#page=20&zoom=150');
    });

    it('Add UTM tracking parameters', async () => {
        await pickExample('Add UTM tracking parameters');
        await page.click(query.addParameter);
        await typePair('utm_term', 'code_hosting');
        await expectUrl(page, 'https://github.com/pricing?utm_source=google&utm_medium=cpc&utm_campaign=team_plans&utm_content=compare_link&utm_term=code_hosting#compare-plans');
    });

    it('Deep link into a web app', async () => {
        await pickExample('Deep link into a web app');
        await page.fill(fragment.headField, '/store/getInventory');
        await expectUrl(page, 'https://petstore.swagger.io/#/store/getInventory');
    });

    it('Edit an API URL', async () => {
        await pickExample('Edit an API URL');
        await page.click(query.toggle, { nth: 1 });
        await page.fill(query.value, '1', { nth: 5 });
        await expectUrl(page, 'https://api.github.com/repos/cli/cli/issues?state=all&sort=updated&direction=asc&per_page=100&page=1');
    });

    it('Edit a search URL', async () => {
        await pickExample('Edit a search URL');
        assert.deepEqual((await annotations('query')).targets, ['fulltext']);
        await page.click(query.toggle, { nth: 2 });
        await expectUrl(page, 'https://en.wikipedia.org/w/index.php?search=C%2B%2B+templates&title=Special%3ASearch&ns0=1');
        await page.click(query.toggle, { nth: 2 });
        await expectUrl(page, 'https://en.wikipedia.org/w/index.php?search=C%2B%2B+templates&title=Special%3ASearch&fulltext=1&ns0=1');
    });
});
