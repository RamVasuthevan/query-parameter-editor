// Text nobody edited must come back exactly as pasted (after the browser's own
// URL normalization), including the odd pieces that are easy to drop.
import { describe, it } from 'node:test';
import { JOBS, WIKIPEDIA, expectUrl, openEditor, start } from './editor.mjs';

const URLS = [
    // Everyday URLs
    WIKIPEDIA,
    `${WIKIPEDIA}#User_interface`,
    JOBS,
    'https://e.com/?q=1#x=2',
    'https://e.com/#page=5',
    'https://e.com/a.pdf#page=5',
    'https://e.com/#access_token=ab.c-d_e&expires_in=3600',
    'https://e.com/#t=1m30s',
    'https://e.com/#L10-L20',
    'https://e.com/#xywh=160,120,320,240',

    // Encoding and characters servers care about
    'https://e.com/p?a=1,2&t=~x&s=a%20b&p=a+b&flag&path=/a/b&k=v#frag',
    'https://us:pw@e.com:8443/a%20b',
    'https://e.com/#a+b=c+d',
    'https://e.com/#+',
    'https://e.com/#%20x',
    'https://e.com/#%E0%A4%A',
    'https://e.com/#%23x',
    'https://e.com/#caf%C3%A9',
    'https://e.com/#a%3Db',
    'https://e.com/#a%26b=c%3Fd',
    'https://e.com/#a;b=1',

    // Routes
    'https://e.com/#/jobs',
    'https://e.com/#/jobs?c=A',
    'https://e.com/#/jobs?',
    'https://e.com/#!/r',
    'https://e.com/#!/a?b=c#d',
    'https://e.com/#/a/b?x=1?y=2',
    'https://e.com/#/x#y=1',
    'https://e.com/#search/foo?bar',

    // Anchors with things after them
    'https://e.com/#header?key=value',
    'https://e.com/#section?',
    'https://e.com/#nav?a',
    'https://e.com/#a=1?b',
    'https://e.com/#a#b=2',

    // Text links
    'https://e.com/#:~:text=hello%20world',
    'https://e.com/#id:~:text=a,b',

    // Empty pieces and bare delimiters
    'https://e.com/?',
    'https://e.com/#',
    'https://e.com/?#a=1',
    'https://e.com/#?',
    'https://e.com/#?a=1',
    'https://e.com/#??a=1',
    'https://e.com/?&',
    'https://e.com/?a&&b=1',
    'https://e.com/#a&&b=1',
    'https://e.com/#a=1&',
    'https://e.com/#&a=1',
    'https://e.com/?a=1&#b',
    'https://e.com/?=v&k=',
    'https://e.com/#=',
    'https://e.com/#a==b',
    'https://e.com/#a=b=c&d',
    'https://e.com/#a&b',
    'https://e.com/?a=1?b=2#c',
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
