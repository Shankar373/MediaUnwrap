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

## Public browser edition (no server upload)
The Vite site uses a self-hosted, single-threaded FFmpeg WebAssembly engine loaded on demand and runs conversion in a worker. Its conservative limit is 100 MB / 10 minutes. The browser may require less for larger or high-resolution files. No remote FFmpeg server is required. The Python app above remains a separate local alternative.

```bash
npm ci
npm run build
npm run preview
```

For browser end-to-end tests, install native FFmpeg and `npx playwright install chromium`, then run `npm test`. CI uses synthetic fixtures and tests photo, resized-video and MP3 downloads before deploy.

Enable free GitHub Pages using **Settings → Pages → Source: GitHub Actions** in this repository, then run the "Verify and publish MediaUnwrap" workflow. It builds and tests the public static site. Publication is confirmed only after the deployment succeeds. No guarantee of search ranking or indexing.

### Third-party engine notices
The browser build includes unmodified npm releases `@ffmpeg/ffmpeg@0.13.0` (MIT) and `@ffmpeg/core@0.13.0` (GPL-2.0-or-later). Their license notices are copied to the static output. The upstream source and build scripts are published at https://github.com/ffmpegwasm/ffmpeg.wasm (release 0.13.0); the exact npm versions and integrity hashes are pinned in package-lock.json. FFmpeg itself is at https://ffmpeg.org/; see the upstream project for its bundled codec sources and licenses.

### Branch-hosting fallback
If a Pages repository is set to deploy its root instead of the tested Actions artifact, the tracked root index and compiled JS assets also provide the same app. The fallback loads the **exact pinned open-source engine** from the npm CDN, verifies its SHA-256 before use, and still processes media only on-device. Rebuild those small root assets with `npm run build && node scripts/prepare-root-fallback.mjs`. Preferred Actions deployments serve the full same-origin engine and are tested before release.

### Public link-only flow
The public site has no file upload picker. Paste a direct, authorized HTTPS media URL that allows browser requests; one Analyze Link action imports and inspects the media on-device. Social platform page URLs show an in-app explanation instead of redirecting or claiming stream extraction. The local Python edition retains optional file conversion for private use. Browser tests use synthetic media at mocked direct HTTPS URLs and real FFmpeg WASM conversion.
