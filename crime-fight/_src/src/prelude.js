const cv = document.getElementById('c');
const MOBILE = matchMedia('(pointer:coarse)').matches;
// 方針書 4-1：3D は小さな内部解像度（384×216）に描き、ドットのまま拡大する。アンチエイリアス・影・映り込みは使わない
const R = new THREE.WebGLRenderer({ canvas: cv, antialias: false, powerPreference: 'high-performance' });
R.setPixelRatio(1); R.outputEncoding = THREE.sRGBEncoding; R.shadowMap.enabled = false;
R.toneMapping = THREE.ACESFilmicToneMapping; R.toneMappingExposure = 1.05; R.info.autoReset = false;
const S = new THREE.Scene();
const cam = new THREE.PerspectiveCamera(40, 16 / 9, 0.1, 60);
const TX = {}; ['floor', 'wallpaper', 'wainscot', 'plaster', 'wood', 'cloth', 'burlap', 'metal'].forEach(n => TX[n] = 'tex/' + n + '.jpg');
/* ---------- 低解像度の描画＋拡大（ブラウン管処理と拡大を1回にまとめる） ----------
   1. シーンを内部解像度のレンダーターゲットへ（NearestFilter）
   2. 板1枚で画面へ。出力は内部解像度の3倍まで。残りの拡大は CSS（image-rendering: pixelated）
   動的解像度：PIX.setLevel(0〜2)＝384×216／320×180／256×144（screens.js の PERF が切り替える） */
const PIX = {
  levels: [[384, 216], [320, 180], [256, 144]], lvl: 0, crt: true,
  rt: new THREE.WebGLRenderTarget(384, 216, { minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, depthBuffer: true, stencilBuffer: false }),
  scene: new THREE.Scene(), cam: new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1),
};
PIX.rt.texture.encoding = THREE.sRGBEncoding; // トーンマッピング・sRGB 変換までレンダーターゲットに書く。板は写すだけ
PIX.mat = new THREE.ShaderMaterial({
  uniforms: { t: { value: PIX.rt.texture }, res: { value: new THREE.Vector2(384, 216) }, crt: { value: 1 }, flip: { value: 0 } },
  vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }',
  fragmentShader: 'uniform sampler2D t; uniform vec2 res; uniform float crt; uniform float flip; varying vec2 vUv;\n' +
    'void main(){ vec2 uv = flip > .5 ? vec2(vUv.x, 1. - vUv.y) : vUv; vec3 c = texture2D(t, uv).rgb;\n' + // flip＝対面の2P側（上下だけ反転＝180度回して左右反転）
    ' if (crt > .5) { float y = fract(uv.y * res.y); c *= .72 + .28 * sin(y * 3.14159);\n' + // 走査線（ドット1段ごとの上下を暗く）
    '  vec2 d = vUv - .5; c *= 1.12 - dot(d, d) * 1.1; }\n' + // 四隅を暗く
    ' gl_FragColor = vec4(c, 1.); }',
  depthTest: false, depthWrite: false,
});
PIX.scene.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), PIX.mat));
/* 対面（PIX.face＝真ん中の帯の高さ÷モニターの高さ。0 なら通常）：3D は1回だけ描き、板を2回貼る。
   キャンバスは 下＝1P のモニター／すき間（帯）／上＝2P のモニター（上下反転）。uniforms は共有し flip だけ別 */
PIX.aspect = 16 / 9; PIX.face = 0; PIX.gap = 0;
PIX.mat2 = new THREE.ShaderMaterial({ uniforms: { t: PIX.mat.uniforms.t, res: PIX.mat.uniforms.res, crt: PIX.mat.uniforms.crt, flip: { value: 1 } }, vertexShader: PIX.mat.vertexShader, fragmentShader: PIX.mat.fragmentShader, depthTest: false, depthWrite: false });
PIX.scene2 = new THREE.Scene(); PIX.scene2.add(new THREE.Mesh(PIX.scene.children[0].geometry, PIX.mat2));
PIX.dims = i => { const w = PIX.levels[i][0]; return [w, Math.round(w / PIX.aspect)]; }; // 横幅はそのまま、縦はモニターの縦横比に合わせる（16:9 なら表のとおり）
PIX.setLevel = i => { PIX.lvl = i; const [w, h] = PIX.dims(i); PIX.rt.setSize(w, h); PIX.mat.uniforms.res.value.set(w, h); PIX.gap = PIX.face ? Math.round(h * 3 * PIX.face) : 0; R.setSize(w * 3, PIX.face ? h * 6 + PIX.gap : h * 3, false); };
PIX.setLayout = (aspect, face) => { if (PIX.aspect === aspect && PIX.face === face) return; PIX.aspect = aspect; PIX.face = face; PIX.setLevel(PIX.lvl); };
PIX.render = () => { R.info.reset(); PIX.mat.uniforms.crt.value = PIX.crt ? 1 : 0; R.setRenderTarget(PIX.rt); R.render(S, cam); PIX.calls = R.info.render.calls; PIX.tris = R.info.render.triangles; R.setRenderTarget(null);
  if (!PIX.face) { R.render(PIX.scene, PIX.cam); return; }
  const [w, h] = PIX.dims(PIX.lvl), W3 = w * 3, H3 = h * 3, all = H3 * 2 + PIX.gap;
  R.autoClear = false; R.setViewport(0, 0, W3, all); R.clear();
  R.setViewport(0, 0, W3, H3); R.render(PIX.scene, PIX.cam);
  R.setViewport(0, H3 + PIX.gap, W3, H3); R.render(PIX.scene2, PIX.cam);
  R.setViewport(0, 0, W3, all); R.autoClear = true; };
PIX.setLevel(0);
