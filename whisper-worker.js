import { pipeline, env } from 'https://cdn.jsdelivr.net/npm/@huggingface/transformers@3.7.2';
env.allowLocalModels=false;
env.useBrowserCache=true;
if(env.backends?.onnx?.wasm) env.backends.onnx.wasm.numThreads=1;
let pipe, loading;
async function load(){if(pipe)return pipe;if(!loading)loading=pipeline('automatic-speech-recognition','Xenova/whisper-tiny.en',{device:'wasm',dtype:'q8',progress_callback:p=>{self.postMessage({type:'progress',status:p.status,file:p.file,progress:p.progress})}}).then(p=>pipe=p).catch(e=>{loading=null;throw e});return loading;}
self.onmessage=async ({data})=>{try{const asr=await load();if(data.type==='load'){self.postMessage({id:data.id,type:'ready'});return;}const result=await asr(data.samples,{chunk_length_s:25,stride_length_s:4,return_timestamps:false});self.postMessage({id:data.id,type:'result',text:result.text?.trim()||''});}catch(e){self.postMessage({id:data.id,type:'error',message:String(e?.message||e)});}};
