// The "Show me an example" menu: each example loads unchanged, and its
// "Try this" instructions give the URL they describe.
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { expectUrl, fragment, fragmentHint, openEditor, output, query } from './editor.mjs';

const page = await openEditor();

const MENU = '#examplesMenu summary';
const OPTION = '#examplesList .example-option';

async function pickExample(title) {
    await page.reload();
    await page.click(MENU);
    const titles = await page.evaluate(s => [...document.querySelectorAll(s)].map(el => el.querySelector('strong').textContent), OPTION);
    const index = titles.indexOf(title);
    assert.notEqual(index, -1, `no example titled ${title}`);
    await page.click(OPTION, { nth: index });
}

async function typePair(key, value) {
    await page.type(key);
    await page.press('Tab');
    await page.type(value);
}

const cardIsVisible = () => page.evaluate(() => !document.getElementById('exampleCard').hidden);
const menuIsOpen = () => page.evaluate(() => document.getElementById('examplesMenu').open);

describe('the examples menu', () => {
    it('loads every example unchanged and shows its card', async () => {
        await page.reload();
        const examples = await page.evaluate(() => EXAMPLES.map(({ title, url }) => ({ title, url })));
        assert.equal(examples.length, 7);
        for (const { title, url } of examples) {
            await pickExample(title);
            await expectUrl(page, new URL(url).href);
            assert.equal(await page.evaluate(() => document.getElementById('exampleTitle').textContent), title);
            assert.ok(await cardIsVisible());
            assert.ok(!(await menuIsOpen()), 'menu closes after choosing');
        }
    });

    it('Escape closes the menu', async () => {
        await page.reload();
        await page.click(MENU);
        assert.ok(await menuIsOpen());
        await page.press('Escape');
        assert.ok(!(await menuIsOpen()));
    });

    it('typing a different URL hides the card', async () => {
        await pickExample('Open a PDF at a page');
        await page.click('#urlInput');
        await page.type('x');
        assert.ok(!(await cardIsVisible()));
    });

    it('the close button hides the card', async () => {
        await pickExample('Open a PDF at a page');
        await page.click('#exampleClose');
        assert.ok(!(await cardIsVisible()));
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
