import { chromium } from "playwright";
import fs from "node:fs"; import { execSync } from "node:child_process";
const b = await chromium.launch({ channel: "chrome" });
const p = await b.newPage({ viewport: { width: 1920, height: 1080 } });
fs.mkdirSync("anim", { recursive: true });
for (const id of ["close"]) {
  await p.goto("about:blank"); await p.goto("file://" + process.cwd() + "/slides.html#" + id);
  await p.waitForLoadState("networkidle"); await p.evaluate(() => document.fonts.ready);
  const end = await p.evaluate(() => { document.getAnimations().forEach(a => a.pause()); return window.ANIM_END; });
  const dir = `anim/${id}`; fs.rmSync(dir, { recursive: true, force: true }); fs.mkdirSync(dir);
  const N = Math.ceil((end + 0.2) * 30);
  for (let f = 0; f <= N; f++) {
    await p.evaluate((ms) => document.getAnimations().forEach(a => a.currentTime = ms), f * 1000 / 30);
    await p.screenshot({ path: `${dir}/${String(f).padStart(4, "0")}.png` });
  }
  execSync(`ffmpeg -loglevel error -y -framerate 30 -i ${dir}/%04d.png -c:v libx264 -crf 14 -pix_fmt yuv420p anim/${id}.mp4`);
  console.log(id, end.toFixed(1), N);
}
await b.close();
