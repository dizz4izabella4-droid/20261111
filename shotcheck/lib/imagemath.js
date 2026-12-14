// shotcheck — ImageData（{ width, height, data: RGBA }）に対する純粋関数。
// ビューア（viewer/index.html）と CLI のヘッドレスページ（bin/diff.mjs）の両方が
// <script> で読み込む。グローバル ImageMath に公開する。透明度（A）は無視する。
(function (root) {
  'use strict';

  var BIG_DIFF_THRESHOLD = 32;

  /** Rec.709 の輝度（sRGB 値 0–255 のまま）。 */
  function luma(r, g, b) {
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  }

  function pixelCount(img) {
    return img.width * img.height;
  }

  function assertSameSize(a, b) {
    if (a.width !== b.width || a.height !== b.height) {
      throw new Error('ImageMath: 画像の大きさが違います（先に同じ大きさにそろえてください）');
    }
  }

  /** 平均RGB [r, g, b]。 */
  function meanRGB(img) {
    var d = img.data;
    var n = pixelCount(img);
    var r = 0, g = 0, b = 0;
    for (var i = 0; i < d.length; i += 4) {
      r += d[i];
      g += d[i + 1];
      b += d[i + 2];
    }
    return n ? [r / n, g / n, b / n] : [0, 0, 0];
  }

  /** 平均輝度。 */
  function meanLuma(img) {
    var m = meanRGB(img);
    return luma(m[0], m[1], m[2]);
  }

  /** 平均絶対差：全画素・RGB 3チャンネルの |A−B| の平均。 */
  function meanAbsDiff(a, b) {
    assertSameSize(a, b);
    var da = a.data, db = b.data;
    var sum = 0;
    for (var i = 0; i < da.length; i += 4) {
      sum += Math.abs(da[i] - db[i]) + Math.abs(da[i + 1] - db[i + 1]) + Math.abs(da[i + 2] - db[i + 2]);
    }
    var n = pixelCount(a);
    return n ? sum / (n * 3) : 0;
  }

  /** 差が大きい画素の割合（%）：チャンネルごとの差の最大値が threshold（既定 32）を超える画素。 */
  function bigDiffPercent(a, b, threshold) {
    assertSameSize(a, b);
    var t = threshold === undefined ? BIG_DIFF_THRESHOLD : threshold;
    var da = a.data, db = b.data;
    var count = 0;
    for (var i = 0; i < da.length; i += 4) {
      var m = Math.max(Math.abs(da[i] - db[i]), Math.abs(da[i + 1] - db[i + 1]), Math.abs(da[i + 2] - db[i + 2]));
      if (m > t) count++;
    }
    var n = pixelCount(a);
    return n ? (count / n) * 100 : 0;
  }

  /** 輝度ヒストグラム（bins 個、既定 32）。各ビンは画素数の割合（合計 1）。 */
  function lumaHistogram(img, bins) {
    var nb = bins || 32;
    var h = new Array(nb);
    for (var k = 0; k < nb; k++) h[k] = 0;
    var d = img.data;
    var n = pixelCount(img);
    for (var i = 0; i < d.length; i += 4) {
      var y = luma(d[i], d[i + 1], d[i + 2]);
      var bin = Math.floor((y * nb) / 256);
      if (bin >= nb) bin = nb - 1;
      if (bin < 0) bin = 0;
      h[bin]++;
    }
    if (n) for (var j = 0; j < nb; j++) h[j] /= n;
    return h;
  }

  /**
   * 差分画像（グレースケール）：画素ごとに RGB の |A−B| の平均 × gain（0–255 に収める）。
   * 戻り値は { width, height, data: Uint8ClampedArray }（不透明）。
   */
  function diffGray(a, b, gain) {
    assertSameSize(a, b);
    var g = gain === undefined ? 4 : gain;
    var da = a.data, db = b.data;
    var out = new Uint8ClampedArray(da.length);
    for (var i = 0; i < da.length; i += 4) {
      var v = ((Math.abs(da[i] - db[i]) + Math.abs(da[i + 1] - db[i + 1]) + Math.abs(da[i + 2] - db[i + 2])) / 3) * g;
      out[i] = out[i + 1] = out[i + 2] = v;
      out[i + 3] = 255;
    }
    return { width: a.width, height: a.height, data: out };
  }

  /** 指標をまとめて計算（A は B と同じ大きさにそろえてから渡す）。 */
  function compare(a, b) {
    var rgbA = meanRGB(a);
    var rgbB = meanRGB(b);
    var lumaA = luma(rgbA[0], rgbA[1], rgbA[2]);
    var lumaB = luma(rgbB[0], rgbB[1], rgbB[2]);
    return {
      lumaA: lumaA,
      lumaB: lumaB,
      lumaDiff: lumaB - lumaA,
      rgbA: rgbA,
      rgbB: rgbB,
      meanAbsDiff: meanAbsDiff(a, b),
      bigDiffPercent: bigDiffPercent(a, b),
      histA: lumaHistogram(a, 32),
      histB: lumaHistogram(b, 32)
    };
  }

  /** 小数 d 桁に丸めた数（表示用）。 */
  function round(x, d) {
    var p = Math.pow(10, d);
    return Math.round(x * p) / p;
  }

  root.ImageMath = {
    BIG_DIFF_THRESHOLD: BIG_DIFF_THRESHOLD,
    luma: luma,
    meanRGB: meanRGB,
    meanLuma: meanLuma,
    meanAbsDiff: meanAbsDiff,
    bigDiffPercent: bigDiffPercent,
    lumaHistogram: lumaHistogram,
    diffGray: diffGray,
    compare: compare,
    round: round
  };
})(typeof globalThis !== 'undefined' ? globalThis : this);
