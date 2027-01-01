// t272: node art_src/topdown/dragon.mjs OUT_DIR [http://localhost:5173]  -> OUT_DIR/boss_dragon_<pose>_<heading>.png and _sh.png (needs Playwright and a running `npx vite`), then dragon.py
import { createRequire } from 'node:module'; import fs from 'node:fs'; import { execSync } from 'node:child_process';
const { chromium } = createRequire(execSync('npm root -g').toString().trim() + '/')('playwright'), [out, url = 'http://localhost:5173'] = process.argv.slice(2), W = 2.1, MID = 0.16, PX = 340, N = 12; fs.mkdirSync(out, { recursive: true });
const b = await chromium.launch(), p = await b.newPage(); p.on('pageerror', (e) => console.log(e.message)); await p.goto(url + '/art_src/topdown/dragon.html'); await p.waitForFunction('window.ready', null, { timeout: 60000 });
for (let n = 0; n < 9; n++) for (let h = 0; h < N; h++) { const [a, s] = await p.evaluate((q) => window.take(...q), [n, h * Math.PI * 2 / N, PX * 1.5, W, MID]), f = `${out}/boss_dragon_${n}_${String(h).padStart(2, '0')}`; fs.writeFileSync(f + '.png', Buffer.from(a.split(',')[1], 'base64')); fs.writeFileSync(f + '_flat.png', Buffer.from(s.split(',')[1], 'base64')); }
await b.close();
