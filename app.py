"""Local-first media converter. No platform scraping or server URL fetching."""
from fastapi import FastAPI, File, Form, UploadFile, HTTPException
from fastapi.responses import FileResponse
from starlette.background import BackgroundTask
from pathlib import Path
import json, shutil, subprocess, tempfile, math

app = FastAPI(title="MediaUnwrap", docs_url=None, redoc_url=None)
MAX_BYTES = 250 * 1024**2
MAX_SECONDS = 1200
QUALITIES = [2160,1440,1080,720,480,360,240,144]
# Deliberately allow ordinary standalone media containers only, not playlists.
FORMATS = {'.mp4':'mov','.mov':'mov','.m4v':'mov','.webm':'matroska',
           '.mkv':'matroska','.mp3':'mp3','.wav':'wav','.m4a':'mov',
           '.jpg':'image2','.jpeg':'image2','.png':'image2','.webp':'image2'}
@app.get("/")
def home():
    return FileResponse(Path(__file__).parent / "static/index.html")
@app.get("/health")
def health():
    return {"ok": bool(shutil.which("ffmpeg") and shutil.which("ffprobe"))}

def run(args, timeout=90):
    try:
        return subprocess.run(args, check=True, capture_output=True, timeout=timeout).stdout
    except (subprocess.SubprocessError, OSError):
        raise HTTPException(422, "Unable to process this media. Check that it is a valid, supported file.")

def ingest(upload, root):
    ext = Path(upload.filename or "").suffix.lower()
    if ext not in FORMATS:
        raise HTTPException(415, "Unsupported file type. Choose MP4, MOV, WebM, MKV, MP3, WAV, M4A, JPG, PNG or WebP.")
    path = root / ("source" + ext)
    with path.open("wb") as f:
        size = 0
        while chunk := upload.file.read(1024*1024):
            size += len(chunk)
            if size > MAX_BYTES:
                raise HTTPException(413, "Files must be 250 MB or smaller.")
            f.write(chunk)
    if not size: raise HTTPException(422, "Empty file.")
    return path

def input_args(path):
    return ["-protocol_whitelist", "file,pipe", "-f", FORMATS[path.suffix], "-i", str(path)]

def inspect(path):
    info = json.loads(run(["ffprobe","-v","error","-protocol_whitelist","file,pipe",
               "-f",FORMATS[path.suffix],"-show_streams","-show_format","-of","json",str(path)], 30))
    streams = info.get("streams", [])
    video = next((s for s in streams if s.get("codec_type")=="video" and not s.get("disposition",{}).get("attached_pic")), None)
    audio = any(s.get("codec_type")=="audio" for s in streams)
    image = path.suffix in {".jpg",".jpeg",".png",".webp"}
    try: seconds=float(info.get("format", {}).get("duration",0))
    except (TypeError, ValueError): seconds=0
    if not math.isfinite(seconds) or seconds > MAX_SECONDS:
        raise HTTPException(422, "Maximum supported duration is 20 minutes.")
    w,h=(int(video.get("width",0)),int(video.get("height",0))) if video else (0,0)
    if video and (w<=0 or h<=0 or w*h>40_000_000):
        raise HTTPException(422,"Unsupported image/video dimensions.")
    if not video and not audio: raise HTTPException(422,"No playable streams found.")
    kinds = ["jpg","png","webp"] if image else (["mp4","webm"] if video else []) + (["mp3","wav","m4a"] if audio else [])
    return {"kind":"photo" if image else "video" if video else "audio",
            "width":w,"height":h,"duration":round(seconds,1),"audio":audio,
            "formats":kinds,"qualities":["original"]+[str(q) for q in QUALITIES if q<min(w,h)] if video and not image else ["original"]}

@app.post("/inspect")
def inspect_endpoint(file:UploadFile=File(...)):
    with tempfile.TemporaryDirectory(prefix="mediaunwrap-") as name:
        return inspect(ingest(file, Path(name)))

def conversion_args(source, out, info, fmt, quality, bitrate):
    if fmt not in info["formats"]: raise HTTPException(400,"Choose an available output format.")
    if quality not in info["qualities"]: raise HTTPException(400,"Quality must be Original or a smaller available resolution.")
    if bitrate not in {128,192,256,320}: raise HTTPException(400,"Choose a valid audio bitrate.")
    args=["ffmpeg","-hide_banner","-loglevel","error","-nostdin","-y",*input_args(source),"-map_metadata","-1","-map_chapters","-1","-threads","2"]
    if fmt in ("mp4","webm"):
        w,h=info["width"],info["height"]
        if quality!="original":
            short=int(quality)
            w,h=(max(2,round(w*short/min(w,h)/2)*2),max(2,round(h*short/min(w,h)/2)*2))
        else: w,h=w-w%2,h-h%2
        args += ["-map","0:v:0","-map","0:a:0?","-vf",f"scale={w}:{h}:flags=lanczos,setsar=1"]
        args += ["-c:v","libx264","-preset","fast","-crf","21","-pix_fmt","yuv420p","-c:a","aac","-b:a",f"{bitrate}k","-movflags","+faststart"] if fmt=="mp4" else ["-c:v","libvpx-vp9","-deadline","realtime","-cpu-used","5","-crf","32","-b:v","0","-c:a","libopus","-b:a","128k"]
    elif fmt in ("mp3","wav","m4a"):
        args+=["-map","0:a:0","-vn"]
        args+=["-c:a","libmp3lame","-b:a",f"{bitrate}k"] if fmt=="mp3" else ["-c:a","pcm_s16le"] if fmt=="wav" else ["-c:a","aac","-b:a",f"{bitrate}k"]
    else:
        args+=["-map","0:v:0","-frames:v","1"]
        if fmt=="jpg": args+=["-q:v","2"]
        if fmt=="webp": args+=["-c:v","libwebp","-quality","90"]
    return args+[str(out)]

@app.post("/convert")
def convert(file:UploadFile=File(...), format:str=Form(...), quality:str=Form("original"), bitrate:int=Form(192)):
    root = Path(tempfile.mkdtemp(prefix="mediaunwrap-"))
    try:
        source = ingest(file,root)
        info = inspect(source)
        if format not in info["formats"]: raise HTTPException(400,"Unsupported output format for this file.")
        out = root / ("export."+format)
        run(conversion_args(source,out,info,format,quality,bitrate),300)
        if not out.is_file() or not out.stat().st_size: raise HTTPException(422,"Conversion produced no media.")
        if out.stat().st_size > MAX_BYTES*2: raise HTTPException(413,"Export is too large.")
        return FileResponse(out,filename="MediaUnwrap-"+quality+"."+format,background=BackgroundTask(shutil.rmtree,root,ignore_errors=True))
    except Exception:
        shutil.rmtree(root,ignore_errors=True)
        raise
