/* MODEL_CHECK_URL と PLAYWRIGHT_MODULE / CHROME_PATH で環境を指定可能。
   静的サーバーをリポジトリ直下で起動して実行。個人プロファイルは使わない。 */
const assert = require('node:assert/strict');
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const url = process.env.MODEL_CHECK_URL || 'http://127.0.0.1:18768/model-check/';
const path = require('node:path');
const sample = process.env.MODEL_CHECK_SAMPLE;
(async () => {
  const browser = await chromium.launch({ headless: true, executablePath: process.env.CHROME_PATH || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome' });
  try {
    const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
    const errors = []; page.on('pageerror', e => errors.push(e.message));
    await page.goto(url); await page.waitForFunction(() => typeof ModelPerformance !== 'undefined' && typeof S !== 'undefined');
    await page.locator('#tStart').click();
    assert(await page.locator('#perfStart').isDisabled());
    // 実際の GLTFLoader を通る、外部ファイル不要の三角形 fixture。
    const fixture = { asset: { version: '2.0' }, scene: 0, scenes: [{ nodes: [0] }], nodes: [{ mesh: 0 }],
      meshes: [{ primitives: [{ attributes: { POSITION: 0 } }] }],
      buffers: [{ byteLength: 36, uri: 'data:application/octet-stream;base64,' + Buffer.from(new Float32Array([-.5, 0, 0, .5, 0, 0, 0, 1, 0]).buffer).toString('base64') }],
      bufferViews: [{ buffer: 0, byteLength: 36 }], accessors: [{ bufferView: 0, componentType: 5126, count: 3, type: 'VEC3', min: [-.5, 0, 0], max: [.5, 1, 0] }] };
    await page.locator('#file').setInputFiles({ name: 'triangle.gltf', mimeType: 'model/gltf+json', buffer: Buffer.from(JSON.stringify(fixture)) });
    await page.waitForFunction(() => S.name === 'triangle.gltf' && !document.querySelector('#perfStart').disabled);
    assert.equal(await page.locator('#bigTri').innerText(), '1');
    assert((await page.locator('#perfStructure').innerText()).includes('展開容量目安'));
    const calls = await page.evaluate(() => renderer.info.render.calls);
    await page.locator('#perfStart').click();
    assert(await page.locator('#openBtn').isDisabled());
    assert(await page.evaluate(() => !controls.enabled));
    await page.waitForTimeout(1200);
    assert(await page.evaluate(() => renderer.info.render.calls) < calls, '計測中は他の5画面を描画しない');
    await page.locator('#perfCancel').click();
    assert((await page.locator('#perfResult').innerText()).includes('中止'));
    assert(await page.locator('#openBtn').isEnabled());
    await page.locator('#perfTarget').selectOption('30');
    await page.locator('#perfStart').click();
    await page.waitForFunction(() => !benchmark, null, { timeout: 15000 });
    assert((await page.locator('#perfResult').innerText()).includes('目標30 FPS'));
    assert((await page.locator('#perfResult').innerText()).includes('CPU処理'));
    assert((await page.locator('#perfResult').textContent()).includes('triangle.gltf'));
    await page.locator('#perfStart').click();
    await page.setViewportSize({ width: 1400, height: 1000 });
    await page.waitForFunction(() => !benchmark);
    assert((await page.locator('#perfResult').innerText()).includes('サイズ'));
    await page.locator('#perfStart').click(); await page.keyboard.press('Escape');
    assert((await page.locator('#perfResult').innerText()).includes('中止'));
    await page.locator('#perfStart').click();
    await page.evaluate(() => { Object.defineProperty(document, 'hidden', { configurable: true, value: true }); document.dispatchEvent(new Event('visibilitychange')); });
    assert((await page.locator('#perfResult').innerText()).includes('離れた'));
    await page.evaluate(() => { delete document.hidden; });
    await page.locator('#closeBtn').click();
    assert(await page.locator('#perfStart').isDisabled());
    assert(await page.evaluate(() => S.root === null));
    assert.equal(await page.locator('#perfResult').innerText(), '未計測');
    if (sample) {
      await page.locator('#speed').selectOption('2');
      await page.locator('#file').setInputFiles(path.resolve(sample));
      await page.waitForFunction(() => S.bones.length > 0 && !document.querySelector('#perfStart').disabled);
      await page.locator('#clips button').filter({ hasText: 'WALK' }).click();
      assert(await page.evaluate(() => S.mixer.timeScale === 2));
      await page.locator('[data-wire="both"]').click();
      await page.locator('#skelBtn').click();
      await page.locator('#perfTarget').selectOption('60');
      const bones = await page.locator('#boneCount').innerText();
      await page.locator('#perfStart').click();
      await page.waitForFunction(() => !benchmark, null, { timeout: 15000 });
      const text = await page.locator('#perfResult').textContent();
      assert(text.includes('WALK（再生・2倍）') && text.includes('目標60 FPS') && text.includes('骨あり'));
      assert((await page.locator('#boneCount').innerText()) === bones);
      if (process.env.MODEL_CHECK_SCREENSHOT) {
        await page.locator('#side').evaluate(el => { el.scrollTop = 150; });
        await page.screenshot({ path: process.env.MODEL_CHECK_SCREENSHOT });
      }
      // 同じモデルの再読込でメモリが積み上がらず、結果も未計測へ戻る。
      const before = await page.evaluate(() => renderer.info.memory.geometries);
      await page.locator('#file').setInputFiles(path.resolve(sample));
      await page.waitForFunction(() => document.querySelector('#perfResult').textContent === '未計測');
      await page.waitForTimeout(200);
      assert(await page.evaluate(() => renderer.info.memory.geometries) <= before);
    }
    assert.deepEqual(errors, []);
    if (process.env.MODEL_CHECK_SCREENSHOT && !sample) {
      await page.locator('#side').evaluate(el => { el.scrollTop = 150; });
      await page.screenshot({ path: process.env.MODEL_CHECK_SCREENSHOT });
    }
    console.log('PASS browser: GLTF load, structural report, single view, 30 FPS report, cancel, resize, hidden tab, close' + (sample ? ', 60 FPS report, animation, reload' : ''));
  } finally { await browser.close(); }
})().catch(e => { console.error(e); process.exitCode = 1; });
