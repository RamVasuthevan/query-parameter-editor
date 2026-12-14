const H='#hashSection ',V=H+'[data-field=value]',P=H+'[data-field=prefix]',T=H+'.param-toggle',X=H+'.btn-remove',ADD=H+'.add-param',HEAD=H+'.add-head';
const offOn=n=>async p=>{await p.click(T,n);const m=await p.out();await p.click(T,n);return m};
const pair=async(p,k,v)=>{await p.type(k);await p.key('Tab');await p.type(v)};
export default {
'change an anchor':p=>p.fill(P,'History'),
'add an anchor':async p=>{await p.click(HEAD);await p.type('History')},
'change a fragment value':p=>p.fill(V,'Stripe'),
'turn a fragment parameter off, then on':offOn(1),
'add a fragment parameter':async p=>{await p.click(ADD);await pair(p,'remote','true')},
'change a route, keep its parameter':p=>p.fill(P,'/saved'),
'anchor plus a query parameter':async p=>{await p.click(H+'.add-to-query');await pair(p,'key','value')},
'remove the whole fragment':p=>p.click(X),
'edit a parameter after an anchor':p=>p.fill(V,'2'),
'turn an anchor off, then on':offOn(0),
'change #page=5':p=>p.fill(V,'6'),
'change highlighted text':p=>p.fill(P,':~:text=goodbye'),
'build route + parameter from nothing':async p=>{await p.click(HEAD);await p.type('/jobs');await p.click(ADD);await pair(p,'company','A')},
'remove one fragment parameter':p=>p.click(X,0),
'build a fragment parameter from nothing':async p=>{await p.click(ADD);await pair(p,'company','A')}};
