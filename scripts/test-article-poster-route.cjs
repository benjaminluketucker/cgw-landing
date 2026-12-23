// CGW-1421: coolgirlwears.app/article/<id> shows the designed page Free already serves (route A, narrow form, ruled 4 Dec 2026).
// Everything else on this site keeps the owner it has today.
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),{createHash}=require('node:crypto');
const config=JSON.parse(fs.readFileSync(path.join(__dirname,'../vercel.json'),'utf8'));
const FREE='https://free.coolgirlwears.app',id='453ce226-568d-48a5-a97f-43ed88ca7835';

// The few source forms this file uses: ":name", ":name(pattern)", ":name*". Case-sensitive and whole-path, as on Vercel; first match wins.
function compile(source){const names=[];const body=source.replace(/\/:(\w+)\*|:(\w+)(?:\(((?:[^()]|\([^()]*\))+)\))?/g,(m,star,name,pattern)=>{names.push(star||name);return star?'(?:/(.*))?':'('+(pattern||'[^/]+?')+')'});return {re:new RegExp('^'+body+'$'),names}}
function matches(condition,url){assert.equal(condition.type,'query');const values=url.searchParams.getAll(condition.key);return values.some(v=>condition.value===undefined||new RegExp('^(?:'+condition.value+')$').test(v))}
function route(target){const url=new URL(target,'https://coolgirlwears.app');
 for(const rule of config.rewrites){const {re,names}=compile(rule.source),m=re.exec(url.pathname);if(!m)continue;
  if((rule.has||[]).some(c=>!matches(c,url))||(rule.missing||[]).some(c=>matches(c,url)))continue;
  return names.reduce((d,name,i)=>d.replace(new RegExp(':'+name+'\\*?'),m[i+1]??''),rule.destination)}
 return null}
module.exports={route};

const poster=ref=>FREE+'/api/smart-article-link?linkPath=article/'+ref;
for(const [link,ref] of [['/article/'+id,id],['/article/'+id.toUpperCase(),id.toUpperCase()],['/article/'+id+'?articleSource=weekly_edit&utm_source=email',id],['/article/'+id+'?articleSource=shop_the_feed',id],['/article/the-summer-edit?utm_source=email&utm_medium=weekly_edit','the-summer-edit']])
 test('designed page: '+link,()=>assert.equal(route(link),poster(ref)));
test('the page can load its styles, fonts, older covers and buttons at this address',()=>{
 assert.equal(route('/assets/smart-links/poster.css'),FREE+'/assets/smart-links/poster.css');
 assert.equal(route('/assets/smart-links/fonts/Inter-latin.woff2'),FREE+'/assets/smart-links/fonts/Inter-latin.woff2');
 assert.equal(route('/weekly-edit/2026-08-19/cool-girl-news-hero.jpg'),FREE+'/weekly-edit/2026-08-19/cool-girl-news-hero.jpg');
 assert.equal(route('/free-thumbnails/b05d7be8788c8333-7118abc37df6c20d-720.webp'),FREE+'/free-thumbnails/b05d7be8788c8333-7118abc37df6c20d-720.webp');
 assert.equal(route('/api/smart-article-link?linkPath=article/'+id+'&cgwAction=open'),FREE+'/api/smart-article-link');
 for(const file of ['/assets/editorial/x.webp','/assets/shop-the-feed/x.webp'])assert.equal(route(file),FREE+file);
});
test('links the designed page cannot carry yet keep today\'s page',()=>{
 for(const link of ['/article/'+id+'?returnTo=%2Fsaved%3Ftab%3Darticles','/article/'+id+'?articleSource=premium','/article/Legacy-Mixed-Case','/article/%2fabc'])assert.equal(route(link),'/open/article');
});
test('nothing else moves to Free',()=>{
 for(const link of ['/content/'+id,'/section/cool-girl-news?edition=2026-10-02','/brand/x','/shop-the-feed?post='+id])assert.equal(route(link),'/open/article');
 for(const link of ['/','/support','/privacy','/open/article','/open/article-links.js','/open/app-links.js','/open/weekly-edit?edition=2026-10-02','/open/shop-the-feed','/open/discover','/shop-the-feed','/api/content','/api/build-info','/weekly-edit/current','/.well-known/apple-app-site-association','/article/'+id+'/extra'])assert.equal(route(link),null);
 assert.deepEqual(config.redirects.find(r=>r.source==='/week/:id'),{source:'/week/:id',destination:'/open/weekly-edit?edition=:id',permanent:false});
});
test('never sends the page request back to a public /article/ address (no loop)',()=>{for(const r of config.rewrites)assert.doesNotMatch(r.destination,/^https:\/\/[^/]+\/article\//)});
test('the file that lets an installed app open links itself is byte-identical',()=>{
 const file=fs.readFileSync(path.join(__dirname,'../.well-known/apple-app-site-association'));
 assert.equal(createHash('sha256').update(file).digest('hex'),'ea68131006c8810862d862b19520a8a8993dbbc9bc66885fe32da43c58df7c46');
});
