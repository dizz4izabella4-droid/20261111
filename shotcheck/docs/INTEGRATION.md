# ゲームにフックを入れる（three.js r128 の単一HTMLゲーム向け）

shotcheck は、ゲームが `window.__SHOT__` を用意してくれることを前提に動きます。
`hook/shot-hook.js` を使えば、数行で用意できます。ここでは、`<script>` で three.js r128 を読み込んでいる
既存のゲーム（`index.html` 1枚）に入れる手順を説明します。完成例は `examples/demo/index.html` です。

`__SHOT__` が作られるのは URL に `shot=1` があるときだけです。ふだんの遊び方には影響しません。

## 1. shot-hook.js をコピーして読み込む

`shotcheck/hook/shot-hook.js` をゲームの横にコピーし、three.js の後ろで読み込みます。

```html
<script src="three.min.js"></script>
<script src="shot-hook.js"></script>   <!-- 追加 -->
<script>
  // ここにゲーム本体
</script>
```

`shot-hook.js` はグローバルの `THREE` を使いません（必要な物は引数で受け取ります）。
ES モジュールで書いたゲーム（`import * as THREE from ...`）でも、同じ `<script src="shot-hook.js">` を
モジュールより前に置けば `window.ShotHook` が使えます。

## 2. ゲームループを止められるようにする

`freeze()` でループを止めるため、`requestAnimationFrame` の番号を取っておき、`cancelAnimationFrame` できるようにします。

改修前：

```js
function loop() {
  requestAnimationFrame(loop);
  update(clock.getDelta());
  renderer.render(scene, camera);
}
loop();
```

改修後：

```js
let rafId = 0;
function loop() {
  rafId = requestAnimationFrame(loop);
  update(clock.getDelta());
  renderer.render(scene, camera);
}
loop();

function stopLoop() {
  cancelAnimationFrame(rafId);   // ループを止める
  rafId = 0;
  // 入力・タイマー・物理・アニメーションも止める
  window.removeEventListener('keydown', onKeyDown);
  clearInterval(spawnTimer);
  // 動いている物は「毎回同じ時刻」の姿にそろえる（止めた瞬間の姿は毎回違うため）
  mixer.setTime(1.5);            // AnimationMixer を使っている場合
  spinner.rotation.y = 0.8;      // 自前で回している物の例
}
```

止めた時点の姿は、撮影のたびに少しずつ違います。**`stopLoop` の中で、動く物を決まった時刻・角度にそろえてください。**
そろえないと、同じ状態で撮り直しても画像が一致しません（`npm run diff` の平均絶対差が 0.5 を超える）。

## 3. シーンができたら ShotHook.attachThree を呼ぶ

シーン・カメラ・レンダラーを作り終えたところで呼びます。

```js
ShotHook.attachThree({
  renderer,                 // THREE.WebGLRenderer
  scene,                    // THREE.Scene
  camera,                   // THREE.PerspectiveCamera
  stopLoop,                 // 必須：2 で作った関数
  ready: () => assetsReady, // 任意：読み込みが全部終わったら解決する Promise を返す
  skipIntro: () => startGame(),   // 任意：タイトル画面などを飛ばす
  onView: (view) => {             // 任意：view.hookArgs を使って時間帯などを切り替える
    if (view.hookArgs.night) setNight(true);
  }
});
```

### ready でテクスチャや GLTF の読み込みを待つ

`ready` が返す Promise が解決するまで、撮影は始まりません。`THREE.LoadingManager` を使うのが簡単です。

```js
const manager = new THREE.LoadingManager();
const assetsReady = new Promise((resolve, reject) => {
  manager.onLoad = resolve;          // 登録した読み込みが全部終わった
  manager.onError = (url) => reject(new Error('読み込み失敗: ' + url));
});
const texLoader = new THREE.TextureLoader(manager);
const gltfLoader = new THREE.GLTFLoader(manager);   // GLTFLoader を読み込んでいる場合

const wallTex = texLoader.load('assets/wall.jpg');
gltfLoader.load('assets/axe.glb', (gltf) => scene.add(gltf.scene));

ShotHook.attachThree({ renderer, scene, camera, stopLoop, ready: () => assetsReady });
```

`ready` が `readyTimeoutMs`（既定 30 秒）以内に終わらないと、撮影は終了コード 2 で止まります。

### shot-hook.js が作る window.__SHOT__

| 関数 | 中身 |
|---|---|
| `ready()` | 渡した `ready` を待つ（なければすぐ解決） |
| `freeze()` | 渡した `stopLoop` を呼ぶ |
| `setView(view)` | カメラを `view.camera` の位置に置き、`target` を向かせ、`fov` を変える。そのあと `onView(view)` を呼ぶ |
| `renderOnce()` | `renderer.render(scene, camera)` を1回 |
| `skipIntro()` | 渡した `skipIntro`（渡したときだけ作られる） |
| `info()` | `{ triangles, drawCalls }`（renderer.info から） |

カメラが別の物の子（FPS の首・胴のリグなど）でも、`position` はワールド座標として扱います。
ポストエフェクト（EffectComposer）などで描き方が違うゲームは、`shot-hook.js` を使わず、
同じ形の `window.__SHOT__` を自分で用意しても構いません。

## 4. 視点を集める（?shotdev=1 と F9）

1. ゲームを `index.html?shotdev=1` で開き、いつもどおり遊んで、撮りたい場所・向きにカメラを動かす。
2. **F9** を押すと、今のカメラが視点の JSON になってクリップボードにコピーされ、コンソールにも出ます。
   画面下に「視点をコピーしました（v1）」と出ます。押すたびに v1, v2, … と番号が進みます。
3. 設定ファイルの `views` に貼り付け、`id` と `label` を分かりやすく直します。

```json
"views": [
  { "id": "v1_entrance", "label": "玄関から",
    "camera": { "position": [0, 1.6, 8], "target": [0, 1.2, 3.016], "fov": 60 } }
]
```

`target` は「カメラの位置＋前方向×5」です。`shotdev=1` のときは `__SHOT__` を作らず、ループも止めません。
「コピー失敗：コンソールを見てください」と出たら、コンソールに出た JSON を写してください。

## 5. 注意

- **ポインタロック・クリック待ち**：撮影ではクリックできないので、`skipIntro` でタイトル画面や
  「クリックで開始」を消し、ポインタロックを要求しないようにしてください。
- **HUD（HTML の表示）**：`skipIntro` で隠すか、設定で `"capture": "canvas"` にすると、canvas の中身だけを撮ります
  （HTML の照準・体力表示などは写りません）。
- **乱数**：`Math.random` は撮影時に種つきに置き換わります。`crypto.getRandomValues` や `Date.now()` を使った配置は置き換わらないので、
  撮影時に結果が変わるなら `Math.random` に寄せてください。
- **時刻で動くシェーダー**：`uniforms.time.value = performance.now()` のようなものは、`stopLoop` で決まった値に固定してください。
- **コンソールエラー**：撮影中のエラーは manifest.json に残り、`failOnConsoleError: true`（既定）なら終了コード 1 になります。

## 完成例（最小）

```html
<!doctype html>
<html lang="ja">
<head><meta charset="utf-8"><title>my game</title></head>
<body>
<div id="intro">クリックで開始</div>
<script src="three.min.js"></script>
<script src="shot-hook.js"></script>
<script>
  const renderer = new THREE.WebGLRenderer({ antialias: true });
  renderer.setSize(innerWidth, innerHeight);
  document.body.appendChild(renderer.domElement);
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(60, innerWidth / innerHeight, 0.1, 100);
  camera.position.set(0, 1.6, 5);

  const box = new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshNormalMaterial());
  scene.add(box);

  let rafId = 0, t = 0;
  function loop() {
    rafId = requestAnimationFrame(loop);
    t += 1 / 60;
    box.rotation.y = t;
    renderer.render(scene, camera);
  }
  function start() {
    document.getElementById('intro').remove();
    loop();
  }
  document.getElementById('intro').addEventListener('click', start, { once: true });

  ShotHook.attachThree({
    renderer, scene, camera,
    skipIntro: start,
    stopLoop() {
      cancelAnimationFrame(rafId);
      box.rotation.y = 0.8;   // 毎回同じ角度にそろえる
    }
  });
</script>
</body>
</html>
```

設定ファイル（ゲームが `games/mygame/index.html`、設定が `shotcheck/configs/mygame.json` の場合）：

```json
{
  "project": "mygame",
  "root": "../../games/mygame",
  "entry": "index.html",
  "query": "shot=1",
  "views": [
    { "id": "v1", "label": "正面", "camera": { "position": [0, 1.6, 5], "target": [0, 0.5, 0], "fov": 60 } }
  ]
}
```

撮影：`npm run shots -- --config configs/mygame.json`　見比べ：`npm run view -- --config configs/mygame.json`
