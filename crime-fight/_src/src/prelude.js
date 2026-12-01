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
  uniforms: { t: { value: PIX.rt.texture }, res: { value: new THREE.Vector2(384, 216) }, crt: { value: 1 } },
  vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }',
  fragmentShader: 'uniform sampler2D t; uniform vec2 res; uniform float crt; varying vec2 vUv;\n' +
    'void main(){ vec3 c = texture2D(t, vUv).rgb;\n' +
    ' if (crt > .5) { float y = fract(vUv.y * res.y); c *= .72 + .28 * sin(y * 3.14159);\n' + // 走査線（ドット1段ごとの上下を暗く）
    '  vec2 d = vUv - .5; c *= 1.12 - dot(d, d) * 1.1; }\n' + // 四隅を暗く
    ' gl_FragColor = vec4(c, 1.); }',
  depthTest: false, depthWrite: false,
});
PIX.scene.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), PIX.mat));
PIX.setLevel = i => { PIX.lvl = i; const [w, h] = PIX.levels[i]; PIX.rt.setSize(w, h); PIX.mat.uniforms.res.value.set(w, h); R.setSize(w * 3, h * 3, false); };
PIX.render = () => { R.info.reset(); PIX.mat.uniforms.crt.value = PIX.crt ? 1 : 0; R.setRenderTarget(PIX.rt); R.render(S, cam); PIX.calls = R.info.render.calls; PIX.tris = R.info.render.triangles; R.setRenderTarget(null); R.render(PIX.scene, PIX.cam); };
PIX.setLevel(0);
