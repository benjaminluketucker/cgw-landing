// Runs this website on this computer the way the host runs it: files first, then vercel.json's own rewrites and
// headers, api/photo.js, and a store in front that keeps an answer for as long as its header says.
//   node scripts/local-host.cjs            -> http://127.0.0.1:4310
//   CGW_WEBSITE_PHOTOS_LIST=<address>      -> which list of photos to read
const http=require('node:http'),fs=require('node:fs'),path=require('node:path');
const {createHash}=require('node:crypto');
const TYPES={'.html':'text/html; charset=utf-8','.css':'text/css; charset=utf-8','.js':'application/javascript; charset=utf-8','.webp':'image/webp','.png':'image/png','.svg':'image/svg+xml','.ico':'image/x-icon','.woff2':'font/woff2','.xml':'application/xml','.txt':'text/plain'};
const seconds=(rule,name)=>Number(new RegExp('(?:^|[ ,])'+name+'=(\\d+)').exec(rule||'')?.[1]||0);

function createHost({root=path.join(__dirname,'..'),photo=null,now=Date.now}={}){
 const config=JSON.parse(fs.readFileSync(path.join(root,'vercel.json'),'utf8'));
 const site=config.headers.find(rule=>rule.source==='/(.*)').headers;
 const store=new Map(),runs=[];
 function file(pathname){
  const clean=pathname==='/'?'/index.html':pathname;
  for(const name of [clean,clean+'.html']){const full=path.join(root,path.normalize(name));if(full.startsWith(root+path.sep)&&fs.existsSync(full)&&fs.statSync(full).isFile())return full}
  return null;
 }
 async function run(place,method='GET'){
  runs.push(place);const headers={};let body=Buffer.alloc(0),status=200;
  await photo({method,query:{place},headers:{}},{setHeader(k,v){headers[k.toLowerCase()]=v},end(b){body=b?Buffer.from(b):body},set statusCode(v){status=v},get statusCode(){return status}});
  return{status,headers,body};
 }
 // What the host's store does: keeps only good answers; after max-age gives the kept one at once and asks again
 // behind it; a failed ask leaves the kept one where it is.
 async function stored(place){
  const kept=store.get(place),age=kept?(now()-kept.at)/1000:0;
  const keep=answer=>{const rule=answer.headers['vercel-cdn-cache-control'];if(answer.status===200&&seconds(rule,'max-age')&&!/no-store/.test(rule))store.set(place,{...answer,at:now(),rule});return answer};
  if(kept){const fresh=seconds(kept.rule,'max-age');
   if(age<=fresh)return{...kept,hit:'HIT'};
   if(age<=fresh+seconds(kept.rule,'stale-while-revalidate')){kept.asking??=run(place).then(keep).catch(()=>{}).finally(()=>{kept.asking=null});return{...kept,hit:'STALE'}}}
  return{...keep(await run(place)),hit:'MISS'};
 }
 const server=http.createServer(async(req,res)=>{try{
  const url=new URL(req.url,'http://local');res.setHeader('access-control-allow-origin','*'); // the host sends this with every file
  for(const h of site)res.setHeader(h.key,h.value);
  const full=file(url.pathname);
  const send=(status,headers,body)=>{for(const[k,v]of Object.entries(headers))if(k!=='vercel-cdn-cache-control')res.setHeader(k,v);
   if(status===200&&headers.etag&&req.headers['if-none-match']===headers.etag){res.statusCode=304;return res.end()}
   res.statusCode=status;res.setHeader('content-length',body.length);res.end(req.method==='HEAD'?undefined:body)};
  if(full&&!/^\/api\//.test(url.pathname)){const body=fs.readFileSync(full);
   return send(200,{'content-type':TYPES[path.extname(full)]||'application/octet-stream','cache-control':'public, max-age=0, must-revalidate','x-vercel-cache':'HIT',etag:'"'+createHash('md5').update(body).digest('hex')+'"'},body)}
  const rule=config.rewrites.find(r=>r.destination==='/api/photo?place=:place'),place=rule&&photo&&new RegExp('^'+rule.source.replace(':place','([^/]+)')+'$').exec(url.pathname)?.[1];
  if(place){const answer=await stored(decodeURIComponent(place));return send(answer.status,{...answer.headers,'x-vercel-cache':answer.hit},answer.body)}
  send(404,{'content-type':'text/html; charset=utf-8'},fs.readFileSync(path.join(root,'404.html')));
 }catch(error){res.statusCode=500;res.end(String(error.message))}});
 return{server,store,runs,listen:(port=0)=>new Promise(done=>server.listen(port,'127.0.0.1',()=>done('http://127.0.0.1:'+server.address().port))),close:()=>new Promise(done=>{server.closeAllConnections();server.close(done)})};
}
module.exports={createHost};
if(require.main===module){const {createHandler}=require('../api/photo.js');createHost({photo:createHandler()}).listen(Number(process.env.PORT)||4310).then(origin=>console.log(origin))}
