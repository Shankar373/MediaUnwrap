import {FFmpeg} from '@ffmpeg/ffmpeg';
const MAX_BYTES=100*1024**2, MAX_DURATION=600;
const choices=[2160,1440,1080,720,480,360,240,144];
const extensions=new Set(['mp4','mov','m4v','webm','mkv','mp3','wav','m4a','jpg','jpeg','png','webp']);
const images=new Set(['jpg','jpeg','png','webp']);
const mime={mp4:'video/mp4',webm:'video/webm',mp3:'audio/mpeg',wav:'audio/wav',m4a:'audio/mp4',jpg:'image/jpeg',png:'image/png',webp:'image/webp'};
let ff=null,busy=false;
const base=()=>new URL('./engine/',document.baseURI);
const pinnedCore={
  'ffmpeg-core.js':'3768cf6956aed622263e073851e8fbda70fc18edf6b4daa66d04ae55ed262b5f',
  'ffmpeg-core.wasm':'835a6df221f059011db44c2d3a77bdfc3028518e505e9deb05c380ccc6fd5996'
};
async function verifiedCoreBlob(name,mime){
  const response=await fetch('https://cdn.jsdelivr.net/npm/@ffmpeg/core@0.13.0/dist/esm/'+name,{credentials:'omit',mode:'cors'});
  if(!response.ok)throw Error('Conversion engine unavailable.');
  const bytes=await response.arrayBuffer();
  const digest=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),x=>x.toString(16).padStart(2,'0')).join('');
  if(digest!==pinnedCore[name])throw Error('Conversion engine integrity check failed.');
  return URL.createObjectURL(new Blob([bytes],{type:mime}));
}

async function getEngine(status) {
  if(ff?.loaded)return ff;
  status('Loading private conversion engine (first use may take a moment)…');
  ff=new FFmpeg();
  let blobs=[];
  try{
    let coreURL=new URL('ffmpeg-core.js',base()).href,wasmURL=new URL('ffmpeg-core.wasm',base()).href;
    // Branch-based static hosting serves the small compiled entry point; download only pinned,
    // open-source engine assets from their official npm CDN when local assets are unavailable.
    let available=false;try{available=(await fetch(wasmURL,{method:'HEAD',credentials:'same-origin'})).ok}catch{}
    if(!available){
      coreURL=await verifiedCoreBlob('ffmpeg-core.js','text/javascript');blobs.push(coreURL);
      wasmURL=await verifiedCoreBlob('ffmpeg-core.wasm','application/wasm');blobs.push(wasmURL);
    }
    await ff.load({coreURL,wasmURL});return ff;
  }
  catch(e){ff.terminate();ff=null;throw Error('Could not load the local conversion engine. Check your connection and reload.');}finally{for(const b of blobs)URL.revokeObjectURL(b)}
}
function extension(file){
  const ext=file.name.split('.').pop().toLowerCase();
  if(!extensions.has(ext))throw Error('Unsupported media file.');
  if(!file.size||file.size>MAX_BYTES)throw Error('Choose a non-empty media file under 100 MB.');
  return ext;
}
async function withSource(file,status,fn) {
  if(busy)throw Error('Another conversion is running.');
  busy=true;
  let engine,source,out=[];
  try {
    const ext=extension(file);
    engine=await getEngine(status);source='source.'+ext;
    await engine.writeFile(source,new Uint8Array(await file.arrayBuffer()));
    return await fn(engine,source,ext,out);
  }finally{
    if(engine?.loaded){for(const path of [source,...out]){if(path)try{await engine.deleteFile(path)}catch{}}}
    busy=false;
  }
}
export async function inspectMedia(file,status=()=>{}) {
  return withSource(file,status,async(engine,source,ext,out)=>{
    status('Checking actual media streams…');out.push('probe.json');
    const code=await engine.ffprobe(['-v','error','-protocol_whitelist','file,pipe','-show_streams','-show_format','-of','json',source,'-o','probe.json'],30_000);
    if(code!==0)throw Error('Cannot read this media file.');
    const data=JSON.parse(await engine.readFile('probe.json','utf8'));
    const streams=data.streams||[], v=streams.find(s=>s.codec_type==='video'&&!s.disposition?.attached_pic),
      audio=streams.some(s=>s.codec_type==='audio'),image=images.has(ext);
    const duration=Number(data.format?.duration||0),width=Number(v?.width||0),height=Number(v?.height||0);
    if(!Number.isFinite(duration)||duration>MAX_DURATION)throw Error('Media must be 10 minutes or shorter in the browser edition.');
    if(v&&(!width||!height||width*height>40_000_000))throw Error('Unsupported media dimensions.');
    if(!v&&!audio)throw Error('No playable streams found.');
    return {kind:image?'photo':v?'video':'audio',width,height,duration:Math.round(duration*10)/10,audio,
      formats:image?['jpg','png','webp']:[...(v?['mp4','webm']:[]),...(audio?['mp3','wav','m4a']:[])],
      qualities:v&&!image?['original',...choices.filter(q=>q<Math.min(width,height)).map(String)]:['original']};
  })
}
export function buildCommand(info,format,quality,bitrate,input,output){
  if(!info.formats.includes(format)||!info.qualities.includes(quality)||![128,192,256,320].includes(bitrate))throw Error('Please select an available output option.');
  const a=['-protocol_whitelist','file,pipe','-i',input,'-map_metadata','-1','-map_chapters','-1','-threads','1'];
  if(['mp4','webm'].includes(format)){
    const min=Math.min(info.width,info.height),q=quality==='original'?min:Number(quality),
      w=Math.max(2,Math.floor(info.width*q/min/2)*2),h=Math.max(2,Math.floor(info.height*q/min/2)*2);
    a.push('-map','0:v:0','-map','0:a:0?','-vf',`scale=${w}:${h},setsar=1`);
    if(format==='mp4')a.push('-c:v','libx264','-preset','ultrafast','-crf','23','-pix_fmt','yuv420p','-c:a','aac','-b:a',bitrate+'k','-movflags','+faststart');
    else a.push('-c:v','libvpx-vp9','-deadline','realtime','-cpu-used','5','-crf','32','-b:v','0','-c:a','libopus','-b:a','128k');
  }else if(['mp3','wav','m4a'].includes(format)){
    a.push('-map','0:a:0','-vn');
    if(format==='mp3')a.push('-c:a','libmp3lame','-b:a',bitrate+'k');
    else if(format==='wav')a.push('-c:a','pcm_s16le');
    else a.push('-c:a','aac','-b:a',bitrate+'k');
  }else{
    a.push('-map','0:v:0','-frames:v','1');
    if(format==='jpg')a.push('-q:v','2');
    if(format==='webp')a.push('-c:v','libwebp','-quality','90');
  }
  return [...a,output];
}
export async function convertMedia(file,info,format,quality,bitrate,status=()=>{}){
  return withSource(file,status,async(engine,source,ext,out)=>{
    const target='export.'+format;out.push(target);
    status('Converting on your device…');
    const update=({progress})=>{if(Number.isFinite(progress)&&progress>=0&&progress<=1)status('Converting on your device… '+Math.round(progress*100)+'%')};
    engine.on('progress',update);
    try{
      let code=await engine.exec(buildCommand(info,format,quality,bitrate,source,target),300_000);
      if(code!==0)throw Error('Conversion failed or timed out. Try a smaller file or lower quality.');
      const data=await engine.readFile(target);
      if(!data.length)throw Error('Conversion did not produce a usable file.');
      return new Blob([data],{type:mime[format]});
    }finally{engine.off('progress',update)}
  });
}
