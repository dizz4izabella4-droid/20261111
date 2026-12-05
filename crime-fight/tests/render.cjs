// S・G・T の画面消失の回帰テスト。実際の WebGL 出力を、描画と同じタスク内で読む。
// THREE_DIR=... PLAYWRIGHT_MODULE=... CHROME=... node crime-fight/tests/render.cjs
const fs = require('node:fs');
const path = require('node:path');
const http = require('node:http');
const { once } = require('node:events');
const playwright = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const engine = process.env.CF_BROWSER || 'chromium';
const root = path.resolve(process.env.CF_RENDER_ROOT || path.join(__dirname, '../..'));
const three = path.resolve(process.env.THREE_DIR || 'node_modules/three');
const types = { '.html': 'text/html', '.js': 'application/javascript', '.json': 'application/json', '.jpg': 'image/jpeg', '.png': 'image/png', '.glb': 'model/gltf-binary', '.mp3': 'audio/mpeg' };
let passed = 0, failed = 0;
function check(label, condition, detail) {
  if (condition) passed++; else failed++;
  console.log((condition ? 'PASS ' : 'FAIL ') + label + (detail ? ' ' + JSON.stringify(detail) : ''));
}
const server = http.createServer((req, res) => {
  let file = path.resolve(root, '.' + decodeURIComponent(new URL(req.url, 'http://localhost').pathname));
  if (!file.startsWith(root + path.sep)) { res.writeHead(403).end(); return; }
  try {
    if (fs.statSync(file).isDirectory()) file = path.join(file, 'index.html');
    res.setHeader('Content-Type', types[path.extname(file)] || 'application/octet-stream');
    fs.createReadStream(file).on('error', () => res.destroy()).pipe(res);
  } catch { res.writeHead(404).end(); }
});
async function main() {
  server.listen(0, '127.0.0.1'); await once(server, 'listening');
  const base = 'http://127.0.0.1:' + server.address().port;
  let browser;
  try {
    browser = await playwright[engine].launch({
      executablePath: engine === 'chromium' ? process.env.CHROME || (process.platform === 'darwin' ? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome' : undefined) : undefined,
      headless: true, args: engine === 'chromium' ? ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] : [],
    });
    for (const mode of ['s', 'g', 't']) {
      const pg = await browser.newPage({ viewport: { width: 960, height: 720 } }), errors = [];
      pg.on('pageerror', e => errors.push(String(e)));
      await pg.addInitScript(() => {
        localStorage.setItem('crimeFight.hideHello', '1');
        // 自動フレームを止め、検査するフレームだけを進める（描画後のブラウザによるバッファ破棄も避ける）。
        window.requestAnimationFrame = () => 0; window.CF_FREEZE = true;
      });
      await pg.route('**/three.min.js', r => r.fulfill({ body: fs.readFileSync(path.join(three, 'build/three.min.js')), contentType: 'application/javascript' }));
      await pg.route('**/GLTFLoader.js', r => r.fulfill({ body: fs.readFileSync(path.join(three, 'examples/js/loaders/GLTFLoader.js')), contentType: 'application/javascript' }));
      await pg.route('**/crime-fight/' + mode + '/', r => {
        const html = fs.readFileSync(path.join(root, 'crime-fight', mode, 'index.html'), 'utf8');
        // テストだけの窓口。公開ファイルの API は変えない。
        return r.fulfill({ body: html.replace('window.CF_DEBUG = {', 'window.CF_DEBUG = { R, cam, SCREENS, advance: dt => frame(last + dt * 1000),'), contentType: 'text/html' });
      });
      await pg.goto(base + '/crime-fight/' + mode + '/');
      await pg.waitForFunction('window.CF_DEBUG && CF_DEBUG.ENT.p1 && CF_DEBUG.ENT.p2', null, { polling: 50 });
      await pg.evaluate(() => CF_CORE.endAttract());
      await pg.waitForTimeout(500); // デモ終了直後の誤タップ防止時間を過ぎてからボタンを押す。
      await pg.evaluate(() => CF_DEBUG.SCREENS.training());
      const draw = change => pg.evaluate(change => {
        const D = CF_DEBUG, P = D.PIX, R = D.R;
        if (change) Object.assign(D.PERF, { t: .99, sum: .99, n: change === 'down' ? 20 : 60, slow: change === 'down' ? 1 : 0, good: change === 'up' ? 7 : 0, since: 5 });
        D.advance(.02);
        const gl = R.getContext(), pixels = new Uint8Array(R.domElement.width * R.domElement.height * 4);
        gl.readPixels(0, 0, R.domElement.width, R.domElement.height, gl.RGBA, gl.UNSIGNED_BYTE, pixels);
        let lit = 0;
        for (let i = 0; i < pixels.length; i += 4) if (pixels[i] + pixels[i + 1] + pixels[i + 2] > 40) lit++;
        return { lit, level: P.lvl, width: P.rt.width, height: P.rt.height, aspect: D.cam.aspect, face: document.body.classList.contains('face'), error: gl.getError() };
      }, change);
      const visible = r => r.lit > 1000 && r.error === 0;
      check(mode + ': 通常の描画', visible(await draw()));
      for (const [direction, level] of [['down', 1], ['down', 2], ['up', 1], ['up', 0]]) {
        const r = await draw(direction);
        check(mode + ': 画質変更したフレームも描画 ' + direction + '→' + level, visible(r) && r.level === level, r);
      }
      // 外部モードに描画を委ねる分岐でも、画質変更のあとに描画されること。
      await pg.evaluate(() => { window.CF_DIABLO = { active: true, frame: () => CF_DEBUG.PIX.render(), resize() {} }; });
      for (const [direction, level] of [['down', 1], ['up', 0]]) {
        const r = await draw(direction);
        check(mode + ': 外部モードへの描画委譲 ' + direction, visible(r) && r.level === level, r);
      }
      await pg.evaluate(() => { delete window.CF_DIABLO; CF_DEBUG.SCREENS.title(); document.querySelector('#vs button[data-v=f]').click(); document.getElementById('start').click(); });
      await pg.waitForFunction("CF_DEBUG.P1 && CF_DEBUG.game.mode === 'intro'", null, { polling: 50 });
      for (const [width, height] of [[390, 844], [844, 390], [960, 450], [960, 451], [640, 300], [390, 844]]) {
        await pg.setViewportSize({ width, height });
        await pg.evaluate(() => dispatchEvent(new Event('resize')));
        const r = await draw();
        check(mode + ': 対面表示 ' + width + '×' + height, visible(r) && r.face && r.width > 0 && r.height > 0 && r.aspect > 0 && Number.isFinite(r.aspect), r);
      }
      check(mode + ': JavaScript エラーなし', errors.length === 0, errors);
      await pg.close();
    }
  } finally {
    if (browser) await browser.close();
    await new Promise(resolve => server.close(resolve));
  }
  console.log('結果: PASS ' + passed + ' / FAIL ' + failed);
  if (failed) process.exitCode = 1;
}
main().catch(e => { console.error(e); server.close(); process.exitCode = 1; });
