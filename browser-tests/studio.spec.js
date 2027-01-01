import { test, expect } from '@playwright/test';
import {execFileSync} from 'node:child_process';
import {mkdtempSync,readFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
test('link-only flow fetches permitted media and converts photo, video and audio',async({page})=>{
  const dir=mkdtempSync(join(tmpdir(),'mediaunwrap-e2e-'));
  const photo=join(dir,'photo.png'),video=join(dir,'video.mp4');
  try {
    // Synthetic color and test tone. No copyrighted assets.
    execFileSync('ffmpeg',['-v','error','-f','lavfi','-i','color=c=green:s=160x120','-frames:v','1','-threads','1',photo]);
    execFileSync('ffmpeg',['-v','error','-f','lavfi','-i','testsrc2=size=640x480:rate=10','-f','lavfi','-i','sine=frequency=440:sample_rate=44100','-t','0.8','-c:v','libx264','-c:a','aac',video]);
    const errors=[];page.on('pageerror',e=>errors.push(e.message));
    await page.goto('/');
    await page.locator('#url').fill('https://www.youtube.com/shorts/example');
    await page.locator('#import').click();
    await expect(page.locator('#guidance')).toContainText('page link detected');
    await page.locator('#url').fill('https://www.instagram.com/reel/example/');
    await page.locator('#import').click();
    await expect(page.locator('#guidance')).toContainText('page link detected');
    expect(await page.locator('input[type=file]').count()).toBe(0);
    await page.route('https://media.example.test/photo',r=>r.fulfill({path:photo,contentType:'image/png',headers:{'access-control-allow-origin':'*'}}));
    await page.route('https://media.example.test/video.mp4',r=>r.fulfill({path:video,contentType:'video/mp4',headers:{'access-control-allow-origin':'*'}}));
    await page.locator('#url').fill('https://media.example.test/photo');
    await page.locator('#import').click();
    await expect(page.locator('#result')).toContainText('Confirm');
    await page.locator('#rights').check();
    await page.locator('#import').click();
    await expect(page.locator('#options')).toBeVisible({timeout:120000});
    await page.locator('#format').selectOption('webp');
    const [p]=await Promise.all([page.waitForEvent('download',{timeout:120000}),page.locator('#convert').click()]);
    const convertedPhoto=join(dir,'photo.webp');await p.saveAs(convertedPhoto);
    expect(readFileSync(convertedPhoto).subarray(8,12).toString()).toBe('WEBP');
    await page.locator('#url').fill('https://media.example.test/video.mp4');
    await page.locator('#import').click();
    await expect(page.locator('#options')).toBeVisible({timeout:120000});
    await page.locator('#format').selectOption('mp4');
    await page.locator('#quality').selectOption('360');
    const [v]=await Promise.all([page.waitForEvent('download',{timeout:120000}),page.locator('#convert').click()]);
    const resized=join(dir,'resized.mp4');await v.saveAs(resized);
    const dims=JSON.parse(execFileSync('ffprobe',['-v','error','-select_streams','v:0','-show_entries','stream=width,height','-of','json',resized],{encoding:'utf8'})).streams[0];
    expect(dims).toEqual({width:480,height:360});
    await page.locator('#format').selectOption('mp3');
    const [a]=await Promise.all([page.waitForEvent('download',{timeout:120000}),page.locator('#convert').click()]);
    const audio=join(dir,'audio.mp3');await a.saveAs(audio);
    expect(execFileSync('ffprobe',['-v','error','-show_entries','format=format_name','-of','default=nw=1:nk=1',audio],{encoding:'utf8'}).trim()).toBe('mp3');
    expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
    expect(errors).toEqual([]);
  }finally{rmSync(dir,{recursive:true,force:true})}
});

test('branch-hosted entry can load the exact CDN fallback and export a photo',async({page})=>{
  const dir=mkdtempSync(join(tmpdir(),'mediaunwrap-fallback-'));
  const photo=join(dir,'photo.png');
  try{
    execFileSync('ffmpeg',['-v','error','-f','lavfi','-i','color=c=blue:s=120x160','-frames:v','1','-threads','1',photo]);
    await page.route('**/engine/ffmpeg-core.wasm',async route=>{
      if(route.request().method()==='HEAD')await route.fulfill({status:404,body:'branch source lacks binary'});
      else await route.continue();
    });
    await page.goto('/');
    await page.route('https://media.example.test/photo.png',r=>r.fulfill({path:photo,contentType:'image/png',headers:{'access-control-allow-origin':'*'}}));
    await page.locator('#url').fill('https://media.example.test/photo.png');await page.locator('#rights').check();
    await page.locator('#import').click();
    await expect(page.locator('#options')).toBeVisible({timeout:120000});
    await page.locator('#format').selectOption('webp');
    const [p]=await Promise.all([page.waitForEvent('download',{timeout:120000}),page.locator('#convert').click()]);
    const out=join(dir,'fallback.webp');await p.saveAs(out);
    expect(readFileSync(out).subarray(8,12).toString()).toBe('WEBP');
  }finally{rmSync(dir,{recursive:true,force:true})}
});
