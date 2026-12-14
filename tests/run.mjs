import {launch} from './browser.mjs';
import tasks from './tasks-adapter.mjs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';

// Run with: node tests/run.mjs
// Drives the real index.html in headless Chrome with real clicks and typing.

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const W = 'https://en.wikipedia.org/wiki/Google_Chrome';
const J = 'http://localhost:8765/#company=Affirm&location=Canada';

// Every URL must come back byte for byte (after the browser's own normalization).
const urls = [W,W+'#User_interface',J,'https://e.com/p?a=1,2&t=~x&s=a%20b&p=a+b&flag&path=/a/b&k=v#frag','https://e.com/?q=1#x=2','https://e.com/#/jobs?c=A','https://e.com/#/jobs','https://e.com/#!/r','https://e.com/#?a=1','https://e.com/?#a=1','https://e.com/#header?key=value','https://us:pw@e.com:8443/a%20b','https://e.com/?=v&k=','https://e.com/?','https://e.com/#','https://e.com/#/jobs?','https://e.com/#section?','https://e.com/#a&&b=1','https://e.com/?a&&b=1','https://e.com/#a=1?b','https://e.com/#a+b=c+d','https://e.com/#%E0%A4%A','https://e.com/#a#b=2','https://e.com/#page=5','https://e.com/#:~:text=hello%20world','https://e.com/#/a/b?x=1?y=2','https://e.com/#a&b',
    "https://e.com/#a=1&"
,    "https://e.com/#&a=1"
,    "https://e.com/#="
,    "https://e.com/#?"
,    "https://e.com/#??a=1"
,    "https://e.com/#a==b"
,    "https://e.com/#access_token=ab.c-d_e&expires_in=3600"
,    "https://e.com/#id:~:text=a,b"
,    "https://e.com/#L10-L20"
,    "https://e.com/#%23x"
,    "https://e.com/#caf%C3%A9"
,    "https://e.com/#a%3Db"
,    "https://e.com/#a%26b=c%3Fd"
,    "https://e.com/?a=1&#b"
,    "https://e.com/?&"
,    "https://e.com/#/x#y=1"
,    "https://e.com/#t=1m30s"
,    "https://e.com/#!/a?b=c#d"
,    "https://e.com/#nav?a"
,    "https://e.com/#a=b=c&d"
,    "https://e.com/#xywh=160,120,320,240"
,    "https://e.com/?a=1?b=2#c"
,    "https://e.com/#a;b=1"
,    "https://e.com/#+"
,    "https://e.com/#%20x"
,    "https://e.com/#search/foo?bar"
];

// [task, starting URL, expected URL (null: unchanged)]; tasks-adapter.mjs performs each with clicks and typing.
const taskCases = [
['change an anchor',W+'#User_interface',W+'#History'],['add an anchor',W,W+'#History'],['change a fragment value',J,J.replace('Affirm','Stripe')],
['turn a fragment parameter off, then on',J,null],['add a fragment parameter',J,J+'&remote=true'],['change a route, keep its parameter','https://e.com/#/jobs?company=A','https://e.com/#/saved?company=A'],
['anchor plus a query parameter',W+'#User_interface',W+'?key=value#User_interface'],['remove the whole fragment',W+'#User_interface',W],
['edit a parameter after an anchor','https://e.com/#header?key=value','https://e.com/#header?key=2'],['turn an anchor off, then on',W+'#User_interface',null],
['change #page=5','https://e.com/a.pdf#page=5','https://e.com/a.pdf#page=6'],['change highlighted text','https://e.com/#:~:text=hello','https://e.com/#:~:text=goodbye'],
['build route + parameter from nothing','https://e.com/','https://e.com/#/jobs?company=A'],['remove one fragment parameter',J,'http://localhost:8765/#location=Canada'],['build a fragment parameter from nothing','https://e.com/','https://e.com/#company=A']];

const p = await launch(root);
const results = [];
let group = '';
async function check(name, from, fn) {
    await p.open();
    await p.load(from);
    let ok = false, detail;
    try {
        [ok, detail] = await fn();
    } catch (e) {
        detail = e.message;
    }
    results.push({group, name, ok: !!ok, detail});
}

try {
    group = 'round trip';
    for (const u of urls) {
        const want = new URL(u).href;
        await check(u, u, async () => [(await p.out()) === want && (await p.url()) === want, await p.out()]);
    }

    group = 'editing the host changes nothing else';
    for (const u of urls) {
        const {host} = new URL(u);
        const want = new URL(u).href.replace('@' + host, '@z.test').replace('//' + host, '//z.test');
        await check(u, u, async () => {
            await p.fill('#hostInput', 'z.test');
            return [(await p.out()) === want && (await p.url()) === want, await p.out()];
        });
    }

    group = 'tasks';
    for (const [name, from, to] of taskCases) {
        await check(name, from, async () => {
            if (!tasks[name]) throw Error('no adapter for this task');
            const mid = await tasks[name](p);
            const want = to ?? from;
            const midWant = name.includes('then on') ? (name.includes('anchor') ? W : 'http://localhost:8765/#company=Affirm') : undefined;
            const ok = (await p.out()) === want && (await p.url()) === want && (midWant === undefined || mid === midWant);
            return [ok, {got: await p.out(), mid}];
        });
    }

    group = 'review findings';
    const H='#hashSection ',HEAD=H+'.head-row [data-field=prefix]',HT=H+'.head-row .param-toggle',HX=H+'.head-row .btn-remove';
const vis=s=>p.ev(`[...document.querySelectorAll(${JSON.stringify(s)})].filter(e=>e.checkVisibility()).length`);
const hint=()=>p.ev('hashHint.textContent');
const typeUrl=async u=>{await p.click('#urlInput');await p.ev('urlInput.select()');for(const ch of u)await p.type(ch);await p.key('Tab')};
const rowKeys=s=>p.ev(`[...document.querySelectorAll('${s} .item-row:not(.head-row)')].map(r=>r.querySelector('[data-field=key]').value+(r.classList.contains('disabled')?'(off)':''))`);

await check('text link with parameters after it is flagged','https://e.com/#k=v',async()=>{await p.click(H+'.add-head');await p.type(':~:text=hello');const h=await hint();return [/won.t|not/i.test(h)&&(await p.out())==='https://e.com/#:~:text=hello?k=v',h]});
await check('a switched-off text link still steers parameters to the query','https://e.com/#:~:text=hello',async()=>{await p.click(HT);return [await vis(H+'.add-to-query')===1&&await vis(H+'.add-param, '+H+'.add-anyway')===0]});
await check('move to query works after typing header?key=value',W+'#header',async()=>{await p.fill(HEAD,'header?key=value');await p.click(H+'.move-to-query');return [(await p.out())===W+'?key=value#header',await p.out()]});
await check('route typed with ? joins existing parameters with &','https://e.com/#/jobs?company=A',async()=>{await p.fill(HEAD,'/saved?x=1');return [(await p.out())==='https://e.com/#/saved?x=1&company=A',await p.out()]});
await check('turning a route off leaves no stray ?','https://e.com/#/jobs?c=A',async()=>{await p.click(HT);return [(await p.out())==='https://e.com/#c=A',await p.out()]});
await check('removing a route leaves no stray ?','https://e.com/#/jobs?c=A',async()=>{await p.click(HX);return [(await p.out())==='https://e.com/#c=A',await p.out()]});
await check('a switched-off anchor still steers parameters to the query',W+'#User_interface',async()=>{await p.click(HT);return [await vis(H+'.add-to-query')===1&&await vis(H+'.add-param')===0]});
await check('query row switched off survives typing the URL character by character',W+'?a=1&b=2&c=3',async()=>{await p.click('#querySection .param-toggle',1);await typeUrl(W+'?a=1&c=3');const k=await rowKeys('#querySection');await p.click('#querySection .param-toggle',1);return [JSON.stringify(k)==='["a","b(off)","c"]'&&(await p.out())===W+'?a=1&b=2&c=3',k]});
await check('fragment row switched off survives typing the URL character by character',J,async()=>{await p.click(H+'.param-toggle',1);await typeUrl('http://localhost:8765/#company=Stripe');const k=await rowKeys('#hashSection');return [JSON.stringify(k)==='["company","location(off)"]',k]});
await check('retyping a switched-off row does not duplicate it',W+'?a=1&b=2',async()=>{await p.click('#querySection .param-toggle',1);await p.retype(W+'?a=1&b=2');const k=await rowKeys('#querySection');return [JSON.stringify(k)==='["a","b"]',k]});
await check('anchor row is labelled and hint names the browser',W+'#User_interface',async()=>{const l=await p.ev(`document.querySelector('${H}.head-row').innerText`);const h=await hint();return [/Anchor/.test(l)&&/browser/i.test(h),[l,h]]});
await check('route row is labelled and hint names the site JavaScript','https://e.com/#/jobs?c=A',async()=>{const l=await p.ev(`document.querySelector('${H}.head-row').innerText`);const h=await hint();return [/Route/.test(l)&&/JavaScript/.test(h),[l,h]]});
await check('parameters hint names the site JavaScript',J,async()=>[/JavaScript/.test(await hint()),await hint()]);
await check('slashless word before parameters: conditional wording and make-it-a-route fix','https://e.com/#jobs?company=A',async()=>{const h=await hint();await p.click(H+'.make-route');return [/if/i.test(h)&&(await p.out())==='https://e.com/#/jobs?company=A',[h,await p.out()]]});
await check('#page=5 on a PDF names the PDF viewer and offers no route','https://e.com/a.pdf#page=5',async()=>{const h=await hint();return [/PDF/.test(h)&&await vis(H+'.add-head')===0,h]});
await check('removing the last fragment parameter focuses + Parameter','https://e.com/#a=1',async()=>{await p.click(H+'.btn-remove');return [await p.ev(`document.activeElement.classList.contains('add-param')`),await p.ev('document.activeElement.outerHTML.slice(0,80)')]});
await check('row controls are named by key',J,async()=>{const n=await p.ev(`document.querySelector('${H}.param-toggle').getAttribute('aria-label')+' | '+document.querySelector('${H}.btn-remove').getAttribute('aria-label')`);return [/company/.test(n)&&/Remove.*company/.test(n),n]});
await check('row names follow key edits',J,async()=>{await p.fill(H+'[data-field=key]','firm');const n=await p.ev(`document.querySelector('${H}.param-toggle').getAttribute('aria-label')`);return [/firm/.test(n),n]});
await check('invalid URL hides output and copy does nothing stale',W+'?a=1',async()=>{await p.retype('example.org/?secret=2');return [(await p.out())===null,await p.out()]});

    group = 'safety and layout';
    await check('pasted markup is not injected', 'https://e.com/?x=%22%20onmouseover%3D%22alert(1)&y=%3Cimg%20src%3Dx%20onerror%3Dalert(1)%3E#x=%22%20onmouseover%3D%22alert(1)&%3Cimg%20src%3Dx%20onerror%3Dalert(1)%3E=1',
        async () => [await p.ev(`!document.querySelector('[onmouseover],[onerror]')`) && p.dialogs === 0]);
    for (const bad of ['javascript:alert(1)', 'myapp://x#a=1', 'nope']) {
        await check('rejects ' + bad, bad, async () => [!(await p.out()) && await p.ev('urlError.textContent.length > 0')]);
    }
    await check('copy puts the URL on the clipboard', J, async () => {
        await p.click('#copyBtn');
        await new Promise(r => setTimeout(r, 200));
        return [(await p.ev('navigator.clipboard.readText()')) === J];
    });
    for (const u of [W + '#User_interface', J, 'https://e.com/#/jobs?c=A', 'https://e.com/#jobs?company=A']) {
        results.push(await (async () => {
            await p.open(375, 800);
            await p.load(u);
            const width = await p.ev('document.documentElement.scrollWidth');
            return {group, name: 'no sideways scroll at 375px: ' + u, ok: width <= 375, detail: width};
        })());
    }
    for (const u of ['', W + '#User_interface', J, 'https://e.com/#header?key=value', 'https://e.com/#/jobs?c=A']) {
        await check('every control has a name: ' + (u || 'empty page'), u, async () => {
            const unnamed = await p.ev(`[...document.querySelectorAll('input,select,textarea,button')]
                .filter(e => e.checkVisibility() && !(e.getAttribute('aria-label') || e.labels?.length || (e.tagName === 'BUTTON' && e.textContent.trim())))
                .map(e => e.outerHTML.slice(0, 90))`);
            return [unnamed.length === 0, unnamed];
        });
    }
    results.push({group, name: 'no uncaught errors', ok: p.errors.length === 0, detail: p.errors});
} finally {
    await p.close();
}

let last = '';
for (const r of results) {
    if (r.group !== last) {
        const inGroup = results.filter(x => x.group === r.group);
        console.log(`${r.group}: ${inGroup.filter(x => x.ok).length}/${inGroup.length}`);
        last = r.group;
    }
    if (!r.ok) console.log('  FAIL', r.name, JSON.stringify(r.detail));
}
const failed = results.filter(r => !r.ok).length;
console.log(failed ? `${failed} of ${results.length} checks failed` : `all ${results.length} checks passed`);
process.exitCode = failed ? 1 : 0;
