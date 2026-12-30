const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const origin = 'https://coolgirlwears.app';
const id = 'b6e7d341-628b-4e1f-9600-266bb559d904';
const edition = '2026-11-09-edit-c2bd0cacf77f';
function browser(path, options = {}) {
 const calls = [], listeners = [], button = {hidden: true, getAttribute(k) { return this[k]; }, setAttribute(k,v) { this[k]=v; }};
 let state = options.state ?? {reader: 'retained'};
 const banner = {setAttribute(k,v) { this[k]=v; }};
 const win = {document: {visibilityState: options.hidden ? 'hidden':'visible', prerendering: options.prerendering, getElementById: () => button, querySelector: () => banner}, navigator: {userAgent: options.ua ?? 'iPhone Gmail/6.0', platform: options.platform ?? 'iPhone', maxTouchPoints: options.touch ?? 0}, location: {href: origin+path, pathname: path.split('?')[0], search: new URL(origin+path).search, assign(value) { calls.push(value); if(options.blocked)throw Error('gesture required'); }}, history: {get state() {return state;}, replaceState(value) {if(options.historyBlocked)throw Error('blocked'); state=value;}}, addEventListener(...args) {listeners.push(args);}};
 const context = vm.createContext({window:win, document:win.document, navigator:win.navigator, URL, URLSearchParams, Set});
 const run = () => { for(const file of ['article-links.js','app-links.js'])vm.runInContext(fs.readFileSync(require.resolve('../open/'+file),'utf8'),context); };
 run(); return {calls,button,banner,run,get state() {return state;},listeners};
}
// The button's own address (CGW-5053): an edition, Shop the Feed and an article have one the installed app answers
// by itself, with the App Store behind it where no app does. Every other page keeps the app's own name on the button.
const tapHost = 'https://free.coolgirlwears.app/';
for (const [path,target,tap] of [
 ['/article/'+id+'?articleSource=weekly_edit&utm_source=email','cgw://article/'+id+'?articleSource=weekly_edit',tapHost+'article/'+id+'?articleSource=weekly_edit&cgwAction=store&utm_source=email'],
 ['/open/weekly-edit?edition='+edition+'&utm_source=email','cgw://week/'+edition,tapHost+'week/'+edition+'?cgwAction=store&utm_source=email'],
 ['/open/shop-the-feed?utm_source=email','cgw://shop-the-feed',tapHost+'shop-the-feed?cgwAction=store&utm_source=email'],
 ['/open/weekly-edit?edition='+edition,'cgw://week/'+edition,tapHost+'week/'+edition+'?cgwAction=store'],
 ['/open/weekly-edit?edition='+edition+'&utm_source=a%20b&utm_source=email','cgw://week/'+edition,tapHost+'week/'+edition+'?cgwAction=store'],
 ['/article/'+id+'?utm_source=E-mail','cgw://article/'+id,tapHost+'article/'+id+'?cgwAction=store'],
 ['/shop-the-feed?post='+id+'&brand=zara','cgw://shop-the-feed?post='+id+'&brand=zara'],
 ['/brand/published-brand~'+id+'~0','cgw://brand/published-brand~'+id+'~0'],
 ['/open/shop-the-feed?post='+id,'cgw://content/'+id+'?articleSource=shop_the_feed'],
 ['/content/'+id+'?y=123#look-2','cgw://content/'+id+'?y=123#look-2'],
 ['/open/discover','cgw://discover'],
 ['/open/weekly-edit','cgw://']
])test('one exact iOS handoff, manual fallback and no refresh retry: '+path,()=>{
 // A page with its own button address makes no call by itself; every other page calls the app's name once.
 const once=tap?[]:[target];
 const b=browser(path); assert.deepEqual(b.calls,once); assert.equal(b.button.href,tap??target); assert.equal(b.button.hidden,false); assert.equal(b.state.reader,'retained'); assert.equal('cgwAppHandoff' in b.state,!tap); b.run(); assert.deepEqual(b.calls,once); assert.match(b.banner.content,new RegExp('app-argument='+target.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')));
 const reload=browser(path,{state:b.state});assert.deepEqual(reload.calls,[]);assert.equal(reload.button.href,tap??target);
});
for(const ua of ['Android Chrome/141','Macintosh Safari/605','Windows Chrome/141'])test('no auto-open on '+ua,()=>assert.deepEqual(browser('/content/'+id,{ua,platform:'Linux'}).calls,[]));
test('desktop-mode iPad shows the same button for the pinned edition, and calls the app\'s name for a page without one',()=>{const b=browser('/open/weekly-edit?edition='+edition,{ua:'Macintosh Safari/605',platform:'MacIntel',touch:5});assert.equal(b.button.hidden,false);assert.equal(b.button.href,tapHost+'week/'+edition+'?cgwAction=store');assert.deepEqual(b.calls,[]);assert.deepEqual(browser('/content/'+id,{ua:'Macintosh Safari/605',platform:'MacIntel',touch:5}).calls,['cgw://content/'+id]);});
for(const opts of [{hidden:true},{prerendering:true},{historyBlocked:true}])test('manual fallback without automatic attempt: '+JSON.stringify(opts),()=>{const b=browser('/content/'+id,opts);assert.deepEqual(b.calls,[]);assert.equal(b.button.href,'cgw://content/'+id);const a=browser('/article/'+id,opts);assert.deepEqual(a.calls,[]);assert.equal(a.button.href,tapHost+'article/'+id+'?cgwAction=store');});
test('blocked scheme remains one attempt with working manual link',()=>{const b=browser('/content/'+id,{blocked:true});b.run();assert.deepEqual(b.calls,['cgw://content/'+id]);assert.equal(b.button.href,b.calls[0]);});
for(const path of ['/open/weekly-edit?edition=../secret','/open/weekly-edit?edition=x&edition=y','/open/weekly-edit?edition=','/open/shop-the-feed?post=bad','/open/shop-the-feed?post='+id+'&post='+id,'/article/%2fadmin','/open/unknown','/shop-the-feed?post='+id+'&brand=../x','/brand/%2fadmin'])test('invalid identity never opens home: '+path,()=>assert.deepEqual(browser(path).calls,[]));
test('all fallback documents show the approved simple choices and load the common handoff',()=>{
 for(const page of ['article','weekly-edit','shop-the-feed','discover']){const html=fs.readFileSync(require.resolve('../open/'+page+'.html'),'utf8');assert.match(html,/Open in the Cool Girl Wears app/);assert.match(html,/Don't have it\? Get it on the App Store/);assert.match(html,/https:\/\/apps.apple.com/);assert.match(html,/src="\/open\/app-links.js"/);assert.doesNotMatch(html,/free\.coolgirlwears|href="cgw:\/\/"/);}
});
test('the button\'s own address is one of three fixed shapes on one fixed host, and nothing she typed reaches it',()=>{
 for(const path of ['/article/'+id+'?articleSource=weekly_edit&returnTo=%2Fdiscover','/content/'+id,'/brand/published-brand~'+id+'~0','/shop-the-feed?post='+id+'&brand=zara','/open/shop-the-feed?post='+id,'/open/discover','/open/weekly-edit','/article/a-published-slug']){const b=browser(path);assert.match(b.button.href,/^cgw:\/\//,path);}
 for(const path of ['/open/weekly-edit?edition='+edition+'&utm_source=email&cgwAction=open&next=https://example.com','/article/'+id+'?articleSource=weekly_edit&piece=x&utm_campaign=<b>']){const b=browser(path);assert.match(b.button.href,/^https:\/\/free\.coolgirlwears\.app\/(?:week\/[a-z0-9-]+|article\/[0-9a-f-]{36}\?articleSource=weekly_edit)[?&]cgwAction=store(?:&utm_source=email)?$/,path);}
});
