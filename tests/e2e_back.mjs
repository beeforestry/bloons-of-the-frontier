// t246: a way back everywhere for people without a Back button (iPhone, tablets, computers), and Android's gesture doing the same.
// Usage: npm run build && node tests/e2e_back.mjs   (OUT=dir saves pictures)
import { createRequire } from 'node:module'; import { spawn } from 'node:child_process'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
const { chromium } = createRequire(import.meta.url)('playwright'), dist = process.env.DIST ?? path.join(path.dirname(path.dirname(fileURLToPath(import.meta.url))), 'dist'), port = 17000 + Math.floor(Math.random() * 900);
const srv = spawn('python3', ['-m', 'http.server', String(port), '-d', dist], { stdio: 'ignore' }); process.on('exit', () => srv.kill()); await new Promise((r) => setTimeout(r, 600));
let pass = 0, fail = 0; const check = (ok, m) => { ok ? pass++ : fail++; console.log(`  ${ok ? '✓' : '✗'} ${m}`); };
const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] }), errs = [];
const pg = await (await b.newContext({ viewport: { width: 390, height: 780 }, hasTouch: true, isMobile: true })).newPage(); pg.setDefaultTimeout(12000); pg.on('pageerror', (e) => errs.push(e.message));
const E = (f, a) => pg.evaluate(f, a), shot = (n) => process.env.OUT ? pg.screenshot({ path: path.join(process.env.OUT, `back-${n}.png`) }) : null, wait = (ms) => pg.waitForTimeout(ms);
const back = async () => { await pg.waitForSelector('#back-btn:not([hidden])'); await wait(200); await pg.tap('#back-btn'); await wait(250); }, shown = () => E(() => !document.getElementById('back-btn').hidden && document.getElementById('back-btn').textContent);
await pg.addInitScript(() => localStorage.setItem('bof.tutorialDone', '1')); const url = `http://127.0.0.1:${port}/index.html?fpq=low&phys=0`; await pg.goto(url); await pg.waitForSelector('#menu-survival:not([disabled])'); await wait(400);
check(!(await shown()), 'nothing to go back from on the main menu');
for (const [open, win] of [['#btn-combos', '#combo-guide'], ['#btn-menu-bug', '#bug-report']]) { await pg.tap(open); await pg.waitForSelector(win); await wait(300); await shot(win.slice(1)); await back(); check(!(await pg.$(win)), `Back closes ${win}`); }
await pg.tap('#menu-survival'); await wait(300); await E(() => { document.getElementById('menu').scrollTop = 9999; }); await wait(300); await shot('setup'); check(await shown() === '‹ Back', 'scrolled down the set-up, Back comes along');
await back(); check(await E(() => document.getElementById('menu').dataset.screen === 'home'), 'Back leads to the main menu');
await pg.tap('#menu-survival'); await pg.selectOption('#ov-map', 'tropical'); await pg.tap('#ov-solo'); await pg.waitForSelector('.ov-pick'); await wait(500); await shot('pick'); check(!(await shown()), 'its own Back shows, so none floats over the cards'); await E(() => { document.getElementById('ov-screen').scrollTop = 9999; }); await wait(300); check(await shown() === '‹ Back', 'scrolled down, Back comes along'); await back();
await pg.waitForSelector('#menu.show[data-screen="setup"] #ov-solo'); check(true, "Back from survival's start screen returns to its set-up");
// tower defense, top-down
await pg.goto(url); await pg.tap('#menu-defense'); await pg.waitForSelector('#maps .map-pick'); await pg.tap('#maps .map-pick'); await pg.waitForFunction(() => window.__game?.g); await wait(1200);
await E(() => { const G = window.__game; G.addCredits(9999); G.setView({ placing: 'dart_monkey' }); }); await wait(400); await shot('placing'); check(await shown() === '‹ Cancel', 'placing a tower can be cancelled'); await back(); check(!(await shown()), 'Cancel stops placing');
await E(() => { const G = window.__game, c = G.freeCells('dart_monkey')[0]; G.placeTower('dart_monkey', ...(Array.isArray(c) ? c : [c.c ?? c.x, c.r ?? c.y])); G.selectTower(0); }); await wait(700); await shot('tower');
if (await E(() => !!window.__game.g.towers.length)) { check(await E(() => /Back/.test(document.querySelector('#sel-panel .sp-x')?.textContent ?? '')), 'the tower panel says Back'); await E(() => history.back()); await wait(500); check(await E(() => !document.querySelector('#sel-panel.show') && !document.getElementById('leave-ask')), "Android's gesture closes the panel, not the match"); }
await E(() => history.back()); await wait(500); check(!!(await pg.$('#leave-ask')), 'with nothing open the gesture asks before leaving');
check(!errs.length, `no page errors ${errs.slice(0, 2)}`); await b.close(); console.log(`\n${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
