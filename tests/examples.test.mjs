// The "Try an example" chips: each example loads unchanged, and its
// "Try this" instructions give the URL they describe.
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { expectUrl, fragment, fragmentHint, openEditor, output, query } from './editor.mjs';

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

// Key (or head kind) of each highlighted row, and the note text right under each row that has one.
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
        await pickExample('Page through an API');
        const { targets, notes } = await annotations('query');
        assert.deepEqual(targets, ['labels', 'page']);
        assert.deepEqual(Object.keys(notes), ['state', 'labels', 'sort', 'direction', 'per_page', 'page']);
        assert.match(notes.per_page, /100 at most/);
        const describedBy = await page.evaluate(() => document.querySelector('#querySection [data-field=key]').getAttribute('aria-describedby'));
        assert.match(await page.evaluate(id => document.getElementById(id).textContent, describedBy), /open \(the default\)/);
    });

    it('a name covering several keys explains them once', async () => {
        await pickExample('Clean up a shared link');
        const { notes } = await annotations('query');
        assert.match(notes.utm_source, /Google Analytics campaign tags/);
        assert.equal(notes.utm_medium, 'Used in Try this. Same as utm_source above.');
    });

    it('notes the route, anchor and text link rows', async () => {
        await pickExample('Change a screen in a web app');
        assert.match((await annotations('hash')).notes.Route, /which screen the app shows/);
        await pickExample('Link to a highlighted sentence');
        const { notes, targets } = await annotations('hash');
        assert.match(notes['Text link'], /:~:.*text=.*&text=/s);
        assert.deepEqual(targets, ['Text link']);
    });

    it('a key not in the URL yet gets its own note, which moves to the row once added', async () => {
        await pickExample('Tag a campaign link');
        assert.equal((await annotations('query')).orphans.length, 1);
        assert.ok(await page.evaluate(() => document.querySelector('#hashSection .add-to-query').classList.contains('example-target')));
        await page.click(fragment.addToQuery);
        await typePair('utm_term', 'spring_dresses');
        const { orphans, notes, targets } = await annotations('query');
        assert.deepEqual(orphans, []);
        assert.equal(notes.utm_term, 'Used in Try this. The paid search keyword.');
        assert.deepEqual(targets, ['utm_term']);
        assert.deepEqual((await annotations('hash')).targets, ['Anchor']);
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

    it('the clear button clears the notes and returns focus to the chip', async () => {
        await pickExample('Open a PDF at a page');
        await page.click('#exampleClose');
        assert.ok(!(await stripIsVisible()));
        assert.equal(await noteCount(), 0);
        assert.equal(await page.evaluate(() => document.activeElement.textContent), 'Open a PDF at a page');
    });

    it('fits a 375px phone without sideways scrolling', async () => {
        for (const title of ['Read a signed download link', 'Link to a highlighted sentence']) {
            await pickExample(title, { width: 375, height: 812 });
            assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= 375), title);
        }
    });
});

describe('each example’s “Try this” works as described', () => {
    it('Clean up a shared link', async () => {
        await pickExample('Clean up a shared link');
        for (let row = 5; row >= 1; row--) await page.click(query.toggle, { nth: row });
        await expectUrl(page, 'https://shop.example.com/dresses/cocktail?color=red');
    });

    it('Link to a highlighted sentence', async () => {
        await pickExample('Link to a highlighted sentence');
        await page.fill(fragment.headField, ':~:text=hreflang&text=linked');
        await expectUrl(page, 'https://developer.mozilla.org/en-US/docs/Web/HTML/Reference/Elements/a#:~:text=hreflang&text=linked');
    });

    it('Open a PDF at a page', async () => {
        await pickExample('Open a PDF at a page');
        assert.match(await fragmentHint(page), /PDF/);
        await page.fill(fragment.value, '20');
        await expectUrl(page, 'https://www.rfc-editor.org/rfc/rfc9110.pdf#page=20&zoom=150');
    });

    it('Tag a campaign link', async () => {
        await pickExample('Tag a campaign link');
        await page.click(fragment.addToQuery);
        await typePair('utm_term', 'spring_dresses');
        await expectUrl(page, 'https://www.example.com/spring-sale?utm_source=newsletter&utm_medium=email&utm_campaign=spring_sale_2027&utm_content=hero_button&utm_term=spring_dresses#pricing');
    });

    it('Change a screen in a web app', async () => {
        await pickExample('Change a screen in a web app');
        await page.fill(fragment.value, '1', { nth: 1 });
        await page.click(fragment.toggle, { nth: 0 });
        await expectUrl(page, 'https://app.example.com/#/orders?page=1');
    });

    it('Page through an API', async () => {
        await pickExample('Page through an API');
        await page.click(query.toggle, { nth: 1 });
        await page.fill(query.value, '1', { nth: 5 });
        await expectUrl(page, 'https://api.github.com/repos/cli/cli/issues?state=all&sort=updated&direction=asc&per_page=100&page=1');
    });

    it('Read a signed download link keeps every byte, including %2F', async () => {
        await pickExample('Read a signed download link');
        const url = await page.evaluate(() => EXAMPLES.find(e => e.title === 'Read a signed download link').url);
        assert.equal(await output(page), url);
        await page.click(query.toggle, { nth: 3 });
        await page.click(query.toggle, { nth: 3 });
        assert.equal(await output(page), url, 'switching a row off and on changes nothing');
    });
});
