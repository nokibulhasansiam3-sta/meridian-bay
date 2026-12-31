// Runs on Cloudflare next to the web game, at /news: the latest headlines of two
// newspapers from their public feeds, with the link to every article.
const FEEDS=[['Prothom Alo','https://www.prothomalo.com/feed/'],['Al Jazeera','https://www.aljazeera.com/xml/rss/all.xml']]
const plain=t=>String(t||'').replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g,'$1').replace(/<[^>]+>/g,'').replace(/&#(x?)([0-9a-f]+);/gi,(_,h,n)=>{const c=parseInt(n,h?16:10);return c>31&&c<1114112?String.fromCodePoint(c):''}).replace(/&quot;/g,'"').replace(/&apos;/g,"'").replace(/&lt;/g,'<').replace(/&gt;/g,'>').replace(/&nbsp;/g,' ').replace(/&amp;/g,'&').trim()
const tag=(s,n)=>plain(new RegExp('<'+n+'[^>]*>([\\s\\S]*?)</'+n+'>','i').exec(s)?.[1])
export function read(xml,name,most=9){const l=[];for(const m of xml.matchAll(/<item[\s>]([\s\S]*?)<\/item>/gi)){const t=tag(m[1],'title').slice(0,180),u=tag(m[1],'link'),d=Date.parse(tag(m[1],'pubDate'));if(t&&/^https:\/\//.test(u))l.push({t,l:u,s:name,at:d||0,b:tag(m[1],'description').replace(/\s+/g,' ').slice(0,320)});if(l.length>=most)break}return l}
export async function onRequestGet(){
 const all=await Promise.all(FEEDS.map(async([n,u])=>{try{const r=await fetch(u,{signal:AbortSignal.timeout(7000),headers:{'User-Agent':'MeridianBay/1.0 (feed reader; +https://meridian-bay-b1z.pages.dev)'},cf:{cacheTtl:600,cacheEverything:true}});return r.ok?read(await r.text(),n):[]}catch{return []}})),l=[]
 for(let i=0;i<9;i++)for(const q of all)if(q[i])l.push(q[i])
 return new Response(JSON.stringify({items:l}),{status:l.length?200:502,headers:{'Content-Type':'application/json','Access-Control-Allow-Origin':'*','Cache-Control':l.length?'public, max-age=300':'no-store'}})
}
