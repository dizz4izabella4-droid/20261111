// shotcheck — ゲーム側に入れる補助スクリプト（three.js 用）。
// 使い方は docs/INTEGRATION.md。グローバル THREE は使わない（必要な物は引数で受け取る）ので、
// <script> 読み込み（three.js r128 のグローバル THREE）でも ES モジュールの作品でも、そのまま使える。
//
//   ?shot=1    … window.__SHOT__ を定義する（撮影ツール用）
//   ?shotdev=1 … F9 で今のカメラ位置を視点の JSON にしてコピーする（視点集め用）
(function () {
  'use strict';

  var FONT = '"Hiragino Sans", "Hiragino Kaku Gothic ProN", "Yu Gothic", "YuGothic", "Meiryo", "Noto Sans CJK JP", "Noto Sans JP", sans-serif';
  var attached = false;

  function urlFlag(name) {
    try {
      return new URLSearchParams(window.location.search).get(name) === '1';
    } catch (e) {
      return false;
    }
  }

  function round(x, digits) {
    var p = Math.pow(10, digits);
    var v = Math.round(x * p) / p;
    return v === 0 ? 0 : v; // -0 を 0 に
  }

  // ---------------------------------------------------------------- ?shot=1

  function applyCamera(camera, cam) {
    // position はワールド座標。カメラに親（リグ）があれば親の座標系に直す。
    var p = camera.position.clone().set(cam.position[0], cam.position[1], cam.position[2]);
    if (camera.parent) {
      camera.parent.updateMatrixWorld(true);
      camera.parent.worldToLocal(p);
    }
    camera.position.copy(p);
    var t = camera.position.clone().set(cam.target[0], cam.target[1], cam.target[2]);
    camera.lookAt(t); // three.js の lookAt はワールド座標の注視点を受け取る（親の回転も考慮）
    if (typeof cam.fov === 'number') {
      camera.fov = cam.fov;
    }
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld(true);
  }

  function defineShot(o) {
    var renderer = o.renderer, scene = o.scene, camera = o.camera;
    var shot = {
      ready: function () {
        return Promise.resolve(typeof o.ready === 'function' ? o.ready() : undefined).then(function () {});
      },
      freeze: function () {
        o.stopLoop();
      },
      setView: function (view) {
        if (view && view.camera) applyCamera(camera, view.camera);
        if (typeof o.onView === 'function') return Promise.resolve(o.onView(view));
        return Promise.resolve();
      },
      renderOnce: function () {
        renderer.render(scene, camera);
      },
      info: function () {
        return { triangles: renderer.info.render.triangles, drawCalls: renderer.info.render.calls };
      }
    };
    if (typeof o.skipIntro === 'function') {
      shot.skipIntro = function () {
        return o.skipIntro();
      };
    }
    window.__SHOT__ = shot;
  }

  // ---------------------------------------------------------------- ?shotdev=1

  var toastEl = null;
  var toastTimer = 0;

  function toast(text) {
    if (!toastEl) {
      toastEl = document.createElement('div');
      toastEl.setAttribute('data-shotcheck-toast', '');
      toastEl.style.cssText =
        'position:fixed;left:50%;bottom:32px;transform:translateX(-50%);z-index:2147483647;' +
        'padding:10px 18px;background:#222;color:#fff;font-size:14px;line-height:1.4;' +
        'border:1px solid #555;pointer-events:none;font-family:' + FONT + ';';
    }
    toastEl.textContent = text;
    if (!toastEl.parentNode) document.body.appendChild(toastEl);
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () {
      if (toastEl && toastEl.parentNode) toastEl.parentNode.removeChild(toastEl);
    }, 2000);
  }

  function buildViewEntry(camera, n) {
    camera.updateMatrixWorld(true);
    var e = camera.matrixWorld.elements;
    var px = e[12], py = e[13], pz = e[14];
    // カメラの前方向 = ワールド行列の -Z 軸
    var fx = -e[8], fy = -e[9], fz = -e[10];
    var len = Math.sqrt(fx * fx + fy * fy + fz * fz) || 1;
    fx /= len; fy /= len; fz /= len;
    return {
      id: 'v' + n,
      label: '',
      camera: {
        position: [round(px, 3), round(py, 3), round(pz, 3)],
        target: [round(px + fx * 5, 3), round(py + fy * 5, 3), round(pz + fz * 5, 3)],
        fov: round(camera.fov, 1)
      }
    };
  }

  function enablePicker(camera) {
    var count = 0;
    window.addEventListener('keydown', function (ev) {
      if (ev.key !== 'F9' && ev.code !== 'F9') return;
      ev.preventDefault();
      count += 1;
      var n = count;
      var json = JSON.stringify(buildViewEntry(camera, n));
      console.log(json);
      var ok = function () { toast('視点をコピーしました（v' + n + '）'); };
      var ng = function () { toast('コピー失敗：コンソールを見てください'); };
      try {
        if (!navigator.clipboard || !navigator.clipboard.writeText) return ng();
        navigator.clipboard.writeText(json).then(ok, ng);
      } catch (e) {
        ng();
      }
    });
  }

  // ---------------------------------------------------------------- 公開 API

  function attachThree(o) {
    var shotMode = urlFlag('shot');
    var devMode = urlFlag('shotdev');
    if (!shotMode && !devMode) return;
    if (attached) return;
    if (!o || !o.renderer || !o.scene || !o.camera) {
      throw new Error('ShotHook.attachThree: renderer・scene・camera は必須です');
    }
    if (shotMode) {
      if (typeof o.stopLoop !== 'function') throw new Error('ShotHook.attachThree: stopLoop は必須です');
      attached = true;
      defineShot(o);
      return;
    }
    attached = true;
    enablePicker(o.camera);
  }

  window.ShotHook = { attachThree: attachThree };
})();
