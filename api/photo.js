'use strict';
// The five photos on this website that can be changed from Mission Control without a new build (CGW-2053).
// Each has a fixed address, /assets/website/<place>. It answers with today's own file unless Mission Control's
// small list names another photo for that place. If the list or the photo cannot be read, today's file is shown.
const fs=require('node:fs'),path=require('node:path'),{createHash}=require('node:crypto');
const PLACES={opening:{file:'welcome-sienna.webp'},'weekly-edit':{file:'f-weekly-edit-2.webp'},'shop-the-feed':{file:'f-shop-the-feed-2.webp'},saved:{file:'f-saved-2.webp'},share:{file:'og-logo.png'}};
const LIST='https://dashboard.coolgirlwears.app/api/website-photos';
const PHOTOS='https://zsmnkwrkznvqyodlqmvy.supabase.co/storage/v1/object/public/cgw-published-photos/website/';
// The host keeps a good answer, gives it at once, and asks again behind it once it is 10 seconds old. A failed
// ask leaves the kept answer where it is. Readers' own browsers check each time, as they do for today's files.
const KEEP='max-age=10, stale-while-revalidate=31536000, stale-if-error=31536000',PAUSE=10e3,MAX=2e6;

function createHandler({fetchImpl=fetch,listUrl=process.env.CGW_WEBSITE_PHOTOS_LIST||LIST,photoHost=process.env.CGW_WEBSITE_PHOTOS_HOST||PHOTOS,now=Date.now,listMs=800,photoMs=2000}={}){
 let pausedUntil=0;
 async function readList(){
  if(now()<pausedUntil)throw Error('list paused');
  try{const response=await fetchImpl(listUrl,{signal:AbortSignal.timeout(listMs)});
   if(!response.ok)throw Error('list '+response.status);
   const list=await response.json();if(list?.v!==1||!list.photos||typeof list.photos!=='object'||Array.isArray(list.photos))throw Error('list shape');
   return list.photos;
  }catch(error){pausedUntil=now()+PAUSE;throw error}
 }
 async function readPhoto(place,name){
  const sha=new RegExp('^'+place+'-([a-f0-9]{64})\\.webp$').exec(name)?.[1];if(!sha)throw Error('photo name');
  const response=await fetchImpl(photoHost+name,{signal:AbortSignal.timeout(photoMs)});if(!response.ok)throw Error('photo '+response.status);
  const body=Buffer.from(await response.arrayBuffer());
  if(body.length>MAX||createHash('sha256').update(body).digest('hex')!==sha)throw Error('photo bytes');
  return body;
 }
 return async function handler(req,res){
  const place=typeof req.query?.place==='string'?req.query.place:'',words=place==='words';
  const send=(status,type,body,kept)=>{res.statusCode=status;res.setHeader('Content-Type',type);res.setHeader('Cache-Control',kept?'public, max-age=0, must-revalidate':'no-store');
   if(kept){res.setHeader('Vercel-CDN-Cache-Control',KEEP);res.setHeader('ETag','"'+createHash('sha256').update(body).digest('hex')+'"')}
   res.end(req.method==='HEAD'?undefined:body)};
  if(req.method!=='GET'&&req.method!=='HEAD')return send(405,'text/plain','');
  if(!words&&!Object.hasOwn(PLACES,place))return send(404,'text/plain','');
  const today=()=>fs.readFileSync(path.join(__dirname,'..','assets',PLACES[place].file)),todayType=words||PLACES[place].file.endsWith('.webp')?'image/webp':'image/png';
  try{
   const photos=await readList();
   if(words){const changed={};for(const key of Object.keys(PLACES))if(key!=='share'&&typeof photos[key]?.alt==='string')changed[key]=photos[key].alt.slice(0,300);return send(200,'application/json',JSON.stringify(changed),true)}
   const name=photos[place]?.file;
   return name===undefined?send(200,todayType,today(),true):send(200,'image/webp',await readPhoto(place,name),true);
  }catch(error){
   // 503, so the host goes on giving the last good answer it kept. A browser draws the photo that comes with it
   // either way. A sharing site would drop a picture sent with an error, so the share picture is sent as a 200.
   console.error('website photo',place,error.message);
   return words?send(503,'application/json','{}',false):send(place==='share'?200:503,todayType,today(),false);
  }
 };
}
module.exports=createHandler();
module.exports.createHandler=createHandler;
module.exports.PLACES=PLACES;
