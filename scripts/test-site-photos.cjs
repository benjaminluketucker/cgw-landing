// CGW-2053: five photos sit at fixed addresses. Mission Control's small list may name another photo for each one;
// when the list cannot be read, the address answers with today's own file. Run: node --test scripts/test-site-photos.cjs
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),{createHash}=require('node:crypto');
const {createHandler,PLACES}=require('../api/photo.js'),{createHost}=require('./local-host.cjs');
const root=path.join(__dirname,'..'),read=name=>fs.readFileSync(path.join(root,name)),sha=b=>createHash('sha256').update(b).digest('hex');
const PHOTO=read('assets/f-saved-2.webp'),FILE=sha(PHOTO)+'.webp',LIST='https://list.test/',HOST='https://photos.test/';
const list=photos=>()=>new Response(JSON.stringify({v:1,photos}),{status:200});
function world({answer=list({}),photo=()=>new Response(PHOTO,{headers:{'content-type':'image/webp'}}),clock={t:1e6}}={}){
 const asked=[];const state={answer,photo};
 const fetchImpl=async(url,{signal}={})=>{asked.push(url);const work=Promise.resolve().then(()=>url===LIST?state.answer(url):state.photo(url));
  return Promise.race([work,new Promise((_,no)=>signal?.addEventListener('abort',()=>no(signal.reason)))])};
 const handler=createHandler({fetchImpl,listUrl:LIST,photoHost:HOST,now:()=>clock.t,listMs:60,photoMs:60});
 const get=async(place,method='GET')=>{const headers={};let body,status=200;await handler({method,query:{place},headers:{}},{setHeader(k,v){headers[k.toLowerCase()]=v},end(b){body=b},set statusCode(v){status=v},get statusCode(){return status}});return{status,headers,body}};
 return{asked,state,clock,get,handler};
}
const builtIn=(place,body)=>assert.equal(sha(body),sha(read('assets/'+PLACES[place].file)),place+' is today\'s file');

test('the page itself asks for the five places, and nothing about its layout changed',()=>{
 const html=read('index.html').toString();
 for(const [place,attrs] of [['opening','alt="" width="1333" height="2000" fetchpriority="high"'],['weekly-edit','alt="The Weekly Edit" width="576" height="712" loading="lazy"'],['shop-the-feed','alt="Shop the Feed" width="829" height="919" loading="lazy"'],['saved','alt="Discover and Saved" width="576" height="712" loading="lazy"']])
  assert.match(html,new RegExp('<img [^>]*data-photo="'+place+'" src="/assets/website/'+place+'" '+attrs));
 for(const page of ['index.html','support.html','privacy.html','terms.html','404.html']){const text=read(page).toString();
  assert.equal(text.match(/content="https:\/\/coolgirlwears\.app\/assets\/website\/share"/g)?.length,2,page+' names the share picture twice');
  assert.match(text,/<meta property="og:image:alt" content="Cool Girl Wears">/)}
});
test('nothing changed yet: every place is today\'s file, and is kept',async()=>{const w=world();
 for(const place of Object.keys(PLACES)){const r=await w.get(place);assert.equal(r.status,200);builtIn(place,r.body);assert.match(r.headers['vercel-cdn-cache-control'],/max-age=10, stale-while-revalidate=\d{6,}, stale-if-error=\d{6,}/);assert.equal(r.headers['cache-control'],'public, max-age=0, must-revalidate')}
 assert.equal((await w.get('share')).headers['content-type'],'image/png')});
test('a named photo is shown, and only in its own place',async()=>{const w=world({answer:list({opening:{file:'opening-'+FILE}})});
 const r=await w.get('opening');assert.equal(r.status,200);assert.equal(sha(r.body),sha(PHOTO));assert.equal(r.headers['content-type'],'image/webp');assert.equal(w.asked.at(-1),HOST+'opening-'+FILE);builtIn('saved',(await w.get('saved')).body)});
for(const [name,answer] of Object.entries({missing:()=>new Response('no',{status:404}),slow:()=>new Promise(()=>{}),'down':()=>{throw new TypeError('down')},'not a list':()=>new Response('<html>'),'wrong shape':()=>new Response('{"v":1,"photos":[]}')}))
 test('list '+name+': today\'s photo, at once, never kept over a good one',async()=>{const w=world({answer}),started=Date.now(),r=await w.get('opening');
  builtIn('opening',r.body);assert.equal(r.status,503);assert.equal(r.headers['cache-control'],'no-store');assert.equal(r.headers['vercel-cdn-cache-control'],undefined);assert.ok(Date.now()-started<1000);
  const before=w.asked.length;await w.get('saved');assert.equal(w.asked.length,before,'the next visitor does not wait for it again');
  w.clock.t+=11e3;w.state.answer=list({});assert.equal((await w.get('opening')).status,200)});
test('the photo itself cannot be fetched, or is not the photo named: today\'s photo',async()=>{
 for(const photo of [()=>new Response('no',{status:404}),()=>new Promise(()=>{}),()=>new Response('other bytes')]){const w=world({answer:list({opening:{file:'opening-'+FILE}}),photo}),r=await w.get('opening');assert.equal(r.status,503);builtIn('opening',r.body)}});
test('a name that is not this place\'s own photo is never fetched: today\'s photo',async()=>{
 for(const file of ['saved-'+FILE,'https://elsewhere.test/x.webp','../'+FILE,7]){const w=world({answer:list({opening:{file}})}),r=await w.get('opening');assert.equal(r.status,503);builtIn('opening',r.body);assert.deepEqual(w.asked,[LIST])}});
test('a sharing site is never given an error for the share picture',async()=>{const w=world({answer:()=>{throw Error('down')}}),r=await w.get('share');assert.equal(r.status,200);assert.equal(r.headers['cache-control'],'no-store');builtIn('share',r.body)});
test('changed words come as a short list of their own; unchanged words are not sent',async()=>{const w=world({answer:list({saved:{alt:'A gold cuff'},opening:{file:'opening-'+FILE,alt:'Sienna in brown'},share:{alt:'x'}})}),r=await w.get('words');
 assert.deepEqual(JSON.parse(r.body),{saved:'A gold cuff',opening:'Sienna in brown'});const down=await world({answer:()=>{throw Error('down')}}).get('words');assert.equal(down.status,503);assert.deepEqual(JSON.parse(down.body),{})});
test('no other address and no other method',async()=>{const w=world();assert.equal((await w.get('../vercel.json')).status,404);assert.equal((await w.get('__proto__')).status,404);assert.equal((await w.get('opening','POST')).status,405);assert.equal(w.asked.length,0);assert.equal((await w.get('opening','HEAD')).status,200)});
test('the settings send each address to the function and carry today\'s files with it',()=>{const c=JSON.parse(read('vercel.json'));
 assert.deepEqual(c.rewrites.find(r=>r.source==='/assets/website/:place'),{source:'/assets/website/:place',destination:'/api/photo?place=:place'});
 for(const {file} of Object.values(PLACES)){assert.ok(c.functions['api/photo.js'].includeFiles.includes(file),file);assert.ok(fs.existsSync(path.join(root,'assets',file)))}assert.ok(!fs.existsSync(path.join(root,'assets/website')),'a folder there would hide the function')});
test('with the store in front: shown again at once, a new photo within a minute, a broken list changes nothing, and put back',async()=>{
 const w=world(),host=createHost({photo:w.handler,now:()=>w.clock.t}),origin=await host.listen();const see=async()=>{const r=await fetch(origin+'/assets/website/opening');return{hit:r.headers.get('x-vercel-cache'),etag:r.headers.get('etag'),status:r.status,sha:sha(Buffer.from(await r.arrayBuffer()))}},today=sha(read('assets/welcome-sienna.webp'));
 const settle=()=>new Promise(d=>setTimeout(d,120));
 try{assert.deepEqual([(await see()).hit,(await see()).hit],['MISS','HIT']);
  const e=(await see()).etag;assert.equal((await fetch(origin+'/assets/website/opening',{headers:{'if-none-match':e}})).status,304);
  w.state.answer=list({opening:{file:'opening-'+FILE}});w.clock.t+=12e3;assert.equal((await see()).sha,today);await settle();assert.equal((await see()).sha,sha(PHOTO),'the next visitor sees the new photo');
  w.state.answer=()=>{throw Error('down')};w.clock.t+=3600e3;for(let i=0;i<3;i++){const r=await see();assert.equal(r.status,200);assert.equal(r.sha,sha(PHOTO));await settle()}
  w.state.answer=list({});w.clock.t+=12e3;await see();await settle();assert.equal((await see()).sha,today,'put back');
 }finally{await host.close()}});
