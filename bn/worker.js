// A small Bangla voice that runs on the device itself (Mithi Tiny by Oomni, Apache License 2.0).
import * as ort from './ort.wasm.min.mjs'
import {MithiEngine} from './engine.mjs'
import espeak from './espeak-ng.js'
import {EspeakG2P,pieces,sounds} from './words.js'
let up=null,E,G,now=0
const url=(b,t)=>URL.createObjectURL(new Blob([b],{type:t})),json=b=>JSON.parse(new TextDecoder().decode(b))
async function start(f){
 ort.env.wasm.numThreads=1;ort.env.wasm.wasmPaths={mjs:url(f['glue'],'text/javascript'),wasm:url(f['ort.wasm'],'application/wasm')}
 const data=url(f['espeak.data'],'application/octet-stream');G=new EspeakG2P(await espeak({locateFile:()=>data}));const o={};for(const n of ['decoder','reader','writer_kv','writer_mem','word_encoder'])o[n+'.onnx']=f[n];o['depth.bin']=f['depth.bin'];for(const n of ['depth.json','voices.json','mithi.json'])o[n]=json(f[n]);E=new MithiEngine(ort,o);await E.init()
}
self.onmessage=async({data:m})=>{
 if(m.stop!==undefined){now=0;return}
 try{if(m.files){up=start(m.files);await up;postMessage({ready:true});return}
  now=m.id;await up;for(const p of pieces(m.text)){if(now!==m.id)return;const q=sounds(G,p);if(q.ids.length<4)continue;const r=await E.synthPiece(q,'bn',m.voice,{speed:m.speed,pitch_shift:m.pitch,seed:m.seed||0});if(now!==m.id)return;postMessage({id:m.id,audio:r.audio,ms:r.timing},[r.audio.buffer]);await new Promise(f=>setTimeout(f,0))}
  postMessage({id:m.id,end:true})
 }catch(e){postMessage({id:m.id,fail:String(e?.message||e)})}
}
