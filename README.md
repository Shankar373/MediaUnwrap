# MediaUnwrap

A local-first media converter for files you own or have permission to use. Paste a direct HTTPS media file link (CORS required) or import your own downloaded original; inspect the actual streams and choose an appropriate export.

- Video: MP4 H.264/AAC or WebM VP9/Opus; original or lower available 144p–2160p resolution, preserving aspect ratio.
- Audio: MP3 (128/192/256/320 kbps), WAV, M4A when source contains audio.
- Photos: JPEG, PNG, WebP.
- Platform URLs: recognizes YouTube/Shorts and Instagram/Reels/posts and links to official export options instead of scraping content, bypassing restrictions or downloading protected music.
- No API key, login, cloud storage, or paid service. Direct URL import happens in the user's browser; the server never fetches remote URLs. The local server uses temporary files and deletes them after conversion.

## Run on your machine
Install Python 3.10+ and FFmpeg (including ffprobe) from trusted sources. Verify `ffmpeg -version` and `ffprobe -version`.
```bash
python -m venv .venv
# Windows: .venv\Scripts\activate
# macOS/Linux: source .venv/bin/activate
pip install -r requirements.txt
uvicorn app:app --host 127.0.0.1 --port 8000
```
Open http://127.0.0.1:8000. Do not expose this local application to the public internet; public deployments require authentication, resource isolation, request size limits and rate limits. Files are capped at 250 MB and 20 minutes; output limits also apply. Conversions may lose some quality; no upscaling or protected audio retrieval. This app supports authorized local files, not unrestricted platform downloading.

## Tests
Install test dependencies with `pip install -r requirements-dev.txt`.
`python -m unittest discover -s tests -v`
