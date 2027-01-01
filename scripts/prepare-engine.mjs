import { mkdir, copyFile } from "node:fs/promises";
await mkdir("web/public/engine",{recursive:true});
for(const n of ["ffmpeg-core.js","ffmpeg-core.wasm"]) await copyFile("node_modules/@ffmpeg/core/dist/esm/"+n,"web/public/engine/"+n);
await copyFile("node_modules/@ffmpeg/core/LICENSE","web/public/engine/LICENSE");
await copyFile("node_modules/@ffmpeg/ffmpeg/LICENSE","web/public/engine/FFMPEG-WRAPPER-LICENSE");
