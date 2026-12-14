// Text nobody edited must come back exactly as pasted (after the browser's own
// URL normalization), including the odd pieces that are easy to drop.
import { describe, it } from 'node:test';
import { JOBS, WIKIPEDIA, expectUrl, openEditor, start } from './editor.mjs';

const URLS = [
    // Everyday URLs
    WIKIPEDIA,
    `${WIKIPEDIA}#User_interface`,
    JOBS,
    'https://example.com/?q=1#x=2',
    'https://example.com/#page=5',
    'https://example.com/a.pdf#page=5',
    'https://example.com/#access_token=ab.c-d_e&expires_in=3600',
    'https://example.com/#t=1m30s',
    'https://example.com/#L10-L20',
    'https://example.com/#xywh=160,120,320,240',

    // Encoding and characters servers care about
    'https://example.com/p?a=1,2&t=~x&s=a%20b&p=a+b&flag&path=/a/b&k=v#frag',
    'https://us:pw@example.com:8443/a%20b',
    'https://example.com/#a+b=c+d',
    'https://example.com/#+',
    'https://example.com/#%20x',
    'https://example.com/#%E0%A4%A',
    'https://example.com/#%23x',
    'https://example.com/#caf%C3%A9',
    'https://example.com/#a%3Db',
    'https://example.com/#a%26b=c%3Fd',
    'https://example.com/#a;b=1',

    // Routes
    'https://example.com/#/jobs',
    'https://example.com/#/jobs?c=A',
    'https://example.com/#/jobs?',
    'https://example.com/#!/r',
    'https://example.com/#!/a?b=c#d',
    'https://example.com/#/a/b?x=1?y=2',
    'https://example.com/#/x#y=1',
    'https://example.com/#search/foo?bar',

    // Anchors with things after them
    'https://example.com/#header?key=value',
    'https://example.com/#section?',
    'https://example.com/#nav?a',
    'https://example.com/#a=1?b',
    'https://example.com/#a#b=2',

    // Text links
    'https://example.com/#:~:text=hello%20world',
    'https://example.com/#id:~:text=a,b',

    // Empty pieces and bare delimiters
    'https://example.com/?',
    'https://example.com/#',
    'https://example.com/?#a=1',
    'https://example.com/#?',
    'https://example.com/#?a=1',
    'https://example.com/#??a=1',
    'https://example.com/?&',
    'https://example.com/?a&&b=1',
    'https://example.com/#a&&b=1',
    'https://example.com/#a=1&',
    'https://example.com/#&a=1',
    'https://example.com/?a=1&#b',
    'https://example.com/?=v&k=',
    'https://example.com/#=',
    'https://example.com/#a==b',
    'https://example.com/#a=b=c&d',
    'https://example.com/#a&b',
    'https://example.com/?a=1?b=2#c',
];

const page = await openEditor();

describe('pasting a URL gives it back unchanged', () => {
    for (const url of URLS) {
        it(url, async () => {
            await start(page, url);
            await expectUrl(page, new URL(url).href);
        });
    }
});

describe('editing only the host changes nothing else', () => {
    for (const url of URLS) {
        it(url, async () => {
            const { host, href } = new URL(url);
            const expected = href.replace(`@${host}`, '@z.test').replace(`//${host}`, '//z.test');
            await start(page, url);
            await page.fill('#hostInput', 'z.test');
            await expectUrl(page, expected);
        });
    }
});
