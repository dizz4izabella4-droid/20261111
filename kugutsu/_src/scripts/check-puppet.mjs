// 「あやつる」 in a real browser: pose by mouse drag, joint limits, strings. Images go to ../screenshots/puppet/.
//   npm run check:puppet   (CHROME=/path/to/chrome to choose the browser)
import { createServer } from 'vite';
import { chromium } from 'playwright';
import { mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';

const root = fileURLToPath(new URL('..', import.meta.url));
const out = join(root, '..', 'screenshots', 'puppet');
mkdirSync(out, { recursive: true });
const server = await createServer({ root, logLevel: 'error', server: { port: 5183, strictPort: false } });
await server.listen();
const url = server.resolvedUrls.local[0];
const browser = await chromium.launch({ executablePath: process.env.CHROME || undefined, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const page = await browser.newPage({ viewport: { width: 1280, height: 860 } });
const errors = [];
page.on('pageerror', (e) => errors.push(String(e)));
page.on('console', (m) => m.type() === 'error' && !/favicon|status of 404/.test(m.text()) && errors.push(m.text()));
page.on('response', (r) => r.status() >= 400 && !/favicon/.test(r.url()) && errors.push(`${r.status()} ${r.url()}`));
const fail = (msg) => { console.error('NG:', msg); process.exitCode = 1; };
try {
  await page.goto(url);
  await page.waitForFunction(() => window.__bust?.puppet?.point('hand_l'));
  await page.waitForTimeout(400);
  await page.screenshot({ path: join(out, '01_start.png') });

  // real mouse drag: grab the left hand marker and pull it up and forward
  const toScreen = (p) => page.evaluate((p) => {
    const c = document.getElementById('c'), r = c.getBoundingClientRect();
    const v = window.__dbgProject(p);
    return { x: r.left + (v[0] + 1) / 2 * r.width, y: r.top + (1 - v[1]) / 2 * r.height };
  }, p);
  await page.evaluate(() => {
    // tiny helper for this check only: project a world point with the viewer camera
    window.__dbgProject = (p) => {
      const cam = window.__dbgCamera; const v = new cam.position.constructor(...p).project(cam); return [v.x, v.y];
    };
  });
  const hasCam = await page.evaluate(() => !!window.__dbgCamera);
  if (hasCam) {
    const hand = await page.evaluate(() => window.__bust.puppet.point('hand_l'));
    const a = await toScreen(hand);
    await page.mouse.move(a.x, a.y);
    await page.mouse.down();
    for (let i = 1; i <= 15; i++) await page.mouse.move(a.x - 40 * i / 15 * 0, a.y - 260 * i / 15, { steps: 1 });
    await page.mouse.up();
    const moved = await page.evaluate(() => window.__bust.puppet.point('hand_l'));
    if (!(moved[1] > hand[1] + 0.4)) fail(`mouse drag did not raise the hand (${hand[1].toFixed(2)} → ${moved[1].toFixed(2)})`);
    await page.screenshot({ path: join(out, '02_drag_hand.png') });
  } else fail('camera hook missing');

  // poses by angle
  await page.evaluate(() => window.__bust.puppet.set({ 'arm_l.flex': 170, 'arm_r.abd': 90, 'arm_r.elbow': 90, 'leg_l.flex': 90, 'leg_l.knee': 100, 'neck.rot': 40, 'torso.rot': -20 }));
  await page.screenshot({ path: join(out, '03_pose.png') });
  // limits: asking too much is clamped
  await page.evaluate(() => window.__bust.puppet.set({ 'arm_l.elbow': -40, 'leg_r.knee': 400, 'neck.rot': 200 }));
  const a = await page.evaluate(() => window.__bust.puppet.angles());
  if (a['arm_l.elbow'] !== 0 || a['leg_r.knee'] !== 150 || a['neck.rot'] !== 75) fail(`limits not applied ${JSON.stringify([a['arm_l.elbow'], a['leg_r.knee'], a['neck.rot']])}`);
  // crouch: pull the hips down
  await page.evaluate(() => window.__bust.puppet.set({}));
  const hips = await page.evaluate(() => window.__bust.puppet.point('hips'));
  await page.evaluate((h) => window.__bust.puppet.drag('hips', [h[0], h[1] - 0.35, h[2] - 0.08]), hips);
  await page.screenshot({ path: join(out, '04_crouch.png') });
  // strings on black and on white
  await page.evaluate(() => window.__bust.puppet.set({ 'arm_l.flex': 60, 'arm_l.elbow': 60, 'arm_r.abd': 70, 'leg_r.flex': 50, 'leg_r.knee': 70, 'neck.flex': 15 }));
  await page.evaluate(() => window.__bust.puppet.flashStrings());
  await page.screenshot({ path: join(out, '05_strings_black.png') });
  await page.selectOption('#background', 'white');
  await page.evaluate(() => window.__bust.puppet.flashStrings());
  await page.screenshot({ path: join(out, '06_strings_white.png') });
  // motion playback still works, strings follow it
  await page.selectOption('#background', 'black');
  await page.evaluate(() => window.__bust.loadDemoMotion('pry'));
  await page.evaluate(() => window.__bust.setTime(2.0));
  await page.evaluate(() => window.__bust.puppet.flashStrings());
  await page.screenshot({ path: join(out, '07_motion_strings.png') });
  // phone-sized layout
  await page.setViewportSize({ width: 390, height: 844 });
  await page.evaluate(() => window.__bust.puppet.set({ 'arm_r.flex': 120 }));
  await page.waitForTimeout(200);
  await page.screenshot({ path: join(out, '08_phone.png') });
  if (errors.length) fail(errors.join('\n'));
  else console.log('OK: puppet checks passed; images in', out);
} finally {
  await browser.close();
  await server.close();
}
