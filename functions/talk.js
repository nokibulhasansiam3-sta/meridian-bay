// Runs on Cloudflare next to the web game, at /talk. It keeps the key for the
// language model: the browser only ever sees what a person in the street says.
// The key is the secret GROQ_KEY in the settings of the Cloudflare project.
const MODELS=[['openai/gpt-oss-20b',{reasoning_effort:'low'}],['qwen/qwen3.8-27b',{reasoning_effort:'none'}],['openai/gpt-oss-120b',{reasoning_effort:'low'}]]
const FORM='\nAnswer only with JSON of this form: {"say":"your words","act":"none","town":"","move":"talk","topic":"","trust":0}. act is one of none, race, lift, route, leave. move is one of talk, laugh, angry, shrug, think, wave, accept, deny.'
const HOME=/^https:\/\/([a-z0-9-]+\.)?meridian-bay-b1z\.pages\.dev$/,seen=new Map()
// With Bangla voices the same words come a second time, to be read aloud.
const BN=', and add "bn": the same words as say, in natural spoken Bangla of Bangladesh, in Bengali script, numbers as words.'
const mine=o=>!o||o==='null'||HOME.test(o)||/^(file:|https?:\/\/(localhost|127\.0\.0\.1|appassets\.androidplatform\.net|meridian\.bay))/.test(o)
const head=o=>({'Content-Type':'application/json','Cache-Control':'no-store','Access-Control-Allow-Origin':o||'*','Access-Control-Allow-Headers':'Content-Type','Vary':'Origin'})
// Who else can think when the first one is busy or has no key: a computer of
// one's own (OWN_LLM, an address of Ollama or llama.cpp, with OWN_KEY if it asks
// for one) and the models Cloudflare itself runs (the binding named AI).
const answer=(o,heard,q)=>({heard:heard||undefined,say:o.say.slice(0,260),bn:q.tongue==='bn'&&typeof o.bn==='string'&&/[\u0980-\u09ff]/.test(o.bn)?o.bn.slice(0,320):undefined,act:o.act,town:o.town,move:o.move,topic:o.topic,trust:Number.isInteger(o.trust)?o.trust:0})
async function others(env,messages,max){
 const cut=t=>{const m=/\{[\s\S]*\}/.exec(String(t||'').replace(/<think>[\s\S]*?<\/think>/g,''));return m?JSON.parse(m[0]):null}
 if(env.OWN_LLM)try{const r=await fetch(env.OWN_LLM.trim().replace(/\/$/,'')+'/v1/chat/completions',{method:'POST',signal:AbortSignal.timeout(9000),headers:{'Content-Type':'application/json',...(env.OWN_KEY?{Authorization:'Bearer '+env.OWN_KEY.trim()}:{})},body:JSON.stringify({model:env.OWN_MODEL||'npc',messages,temperature:.8,max_tokens:max,response_format:{type:'json_object'}})});if(r.ok){const o=cut((await r.json()).choices?.[0]?.message?.content);if(o)return o}}catch{/* asleep */}
 if(env.AI)for(const model of ['@cf/google/gemma-4-26b-a4b-it','@cf/qwen/qwen3-30b-a3b-fp8'])try{const r=await env.AI.run(model,{messages,temperature:.8,max_tokens:max,response_format:{type:'json_object'},chat_template_kwargs:{enable_thinking:false}}),t=r?.choices?.[0]?.message?.content??r?.response,o=t&&typeof t==='object'?t:cut(t);if(o)return o}catch{/* used up for today */}
 return null
}
export const onRequestOptions=({request})=>new Response(null,{status:204,headers:head(request.headers.get('Origin'))})
export async function onRequestPost({request,env}){
 const from=request.headers.get('Origin'),out=(status,o)=>new Response(JSON.stringify(o),{status,headers:head(from)})
 if(!mine(from))return out(403,{no:'origin'});if(!env.GROQ_KEY&&!env.OWN_LLM&&!env.AI)return out(503,{no:'key'})
 // One player may speak sixteen times a minute, lines to translate included.
 const who=request.headers.get('CF-Connecting-IP')||'',now=Date.now(),l=(seen.get(who)||[]).filter(t=>now-t<60000);if(l.length>=16)return out(429,{no:'slow'});l.push(now);seen.set(who,l);if(seen.size>4000)seen.clear()
let q;try{const t=await request.text();if(t.length>700000)return out(413,{no:'long'});q=JSON.parse(t);if(!q.sound&&t.length>14000)return out(413,{no:'long'})}catch{return out(400,{no:'form'})}
 // A line of the game itself, to be read aloud in Bangla.
 if(typeof q.tr==='string'&&q.tr.trim()&&q.tr.length<=300){
  for(const [model,more] of env.GROQ_KEY?MODELS:[]){try{const r=await fetch('https://api.groq.com/openai/v1/chat/completions',{method:'POST',signal:AbortSignal.timeout(6000),headers:{'Content-Type':'application/json',Authorization:'Bearer '+env.GROQ_KEY.trim()},body:JSON.stringify({model,messages:[{role:'system',content:'Translate what a person in the street says into natural spoken Bangla of Bangladesh. Bengali script only, names in Bengali letters, numbers as words. Answer only with JSON: {"bn":"..."}'},{role:'user',content:q.tr}],temperature:.3,max_completion_tokens:600,response_format:{type:'json_object'},...more})});if(!r.ok)continue;const o=JSON.parse((await r.json()).choices?.[0]?.message?.content);if(typeof o.bn==='string'&&/[\u0980-\u09ff]/.test(o.bn))return out(200,{bn:o.bn.slice(0,400)})}catch{/* the next model */}}
  const o=await others(env,[{role:'system',content:'Translate what a person in the street says into natural spoken Bangla of Bangladesh. Bengali script only, numbers as words. Answer only with JSON: {"bn":"..."}'},{role:'user',content:q.tr}],400);if(/[\u0980-\u09ff]/.test(o?.bn||''))return out(200,{bn:String(o.bn).slice(0,400)})
  return out(429,{no:'busy'})}
 if(typeof q.brief!=='string'||typeof q.text!=='string')return out(400,{no:'form'})
 // A phone that cannot listen by itself sends what was said; it is written down here and not kept.
 let heard='';if(typeof q.sound==='string'&&q.sound){
  let b;try{b=Uint8Array.from(atob(q.sound),c=>c.charCodeAt(0))}catch{return out(400,{no:'form'})}
  for(const model of ['whisper-large-v3-turbo','whisper-large-v3']){try{const f=new FormData();f.append('file',new Blob([b],{type:'audio/wav'}),'said.wav');f.append('model',model);f.append('temperature','0');f.append('response_format','json');const r=await fetch('https://api.groq.com/openai/v1/audio/transcriptions',{method:'POST',signal:AbortSignal.timeout(8000),headers:{Authorization:'Bearer '+env.GROQ_KEY.trim()},body:f});if(r.status===401)return out(503,{no:'key'});if(!r.ok)continue;heard=String((await r.json()).text||'').trim();break}catch{/* the next model */}}
  if(!heard)return out(422,{no:'heard'});q.text=heard}
 if(!q.text.trim())return out(400,{no:'form'})
 const talk=(Array.isArray(q.talk)?q.talk:[]).slice(-10).filter(m=>Array.isArray(m)&&typeof m[1]==='string').map(([r,t])=>({role:r==='model'?'assistant':'user',content:t.slice(0,300)}))
 const messages=[{role:'system',content:q.brief.slice(0,7000)+FORM+(q.tongue==='bn'?'\nThe JSON has one more field'+BN:'')},...talk,{role:'user',content:q.text.slice(0,300)}]
 for(const [model,more] of env.GROQ_KEY?MODELS:[]){
  try{
   const r=await fetch('https://api.groq.com/openai/v1/chat/completions',{method:'POST',signal:AbortSignal.timeout(6000),headers:{'Content-Type':'application/json',Authorization:'Bearer '+env.GROQ_KEY.trim()},body:JSON.stringify({model,messages,temperature:.9,max_completion_tokens:q.tongue==='bn'?900:450,response_format:{type:'json_object'},...more})})
   if(!r.ok)continue
   const t=(await r.json()).choices?.[0]?.message?.content,o=JSON.parse(t);if(typeof o.say==='string'&&o.say)return out(200,answer(o,heard,q))
  }catch{/* the next model */}
 }
 const o=await others(env,messages,q.tongue==='bn'?700:300);if(typeof o?.say==='string'&&o.say)return out(200,answer(o,heard,q))
 return out(429,{no:'busy'})
}
