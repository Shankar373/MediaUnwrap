import {copyFile,cp,mkdir} from 'node:fs/promises';
await mkdir('assets',{recursive:true});
await mkdir('engine',{recursive:true});
await cp('dist/assets','assets',{recursive:true});
for(const f of ['index.html','favicon.svg','robots.txt','sitemap.xml'])await copyFile('dist/'+f,f);
for(const f of ['LICENSE','FFMPEG-WRAPPER-LICENSE'])await copyFile('dist/engine/'+f,'engine/'+f);
