# 追跡：拳銃の発砲音（室内）を物理寄りに合成する
# 作成：テッサ (Claude Opus 5.5, claude.ai) — dizz の指示「銃の音を本気で作成」 2026-12-01
#
# 構成
#   1. 銃口の音源（無響・1m 基準）: 衝撃波（Friedlander 波形）＋燃焼ガスの膨張（長い Friedlander）＋銃口ガスの乱流ノイズ
#   2. 部屋の響き: 8×3×12m の箱部屋で鏡像法（面ごと・帯域ごとの反射率）→ 80ms 以降は帯域別 RT60 の拡散残響へつなぐ
#      左右の耳を別々に計算（両耳の時間差・遠い耳の頭の陰）
#   3. 録音の飽和: 直接音のピークを 1 にそろえてから柔らかく潰す（実際の銃声録音の「割れ」と押し出し）
#   4. 機構音: スライドが下がり切る音・戻る音（鋼の固有振動の重ね合わせ）
#   5. 薬莢: 床に落ちて数回跳ねる真鍮の音（真鍮の固有振動）
# 出力: gunshot_1..4.wav（48kHz・16bit・ステレオ）と、4 発を並べた試聴用 preview.wav
import numpy as np
from scipy.signal import butter, sosfilt, resample_poly
import wave, sys, os

FS = 48000
C = 343.0
OUT = os.path.dirname(os.path.abspath(__file__))

# ---- 部屋と位置（ゲーム内と同じ座標）
ROOM = {'x': (-4.0, 4.0), 'y': (0.0, 3.0), 'z': (-7.0, 5.0)}
EAR_L = np.array([-0.09, 1.65, 1.5])
EAR_R = np.array([0.09, 1.65, 1.5])
MUZZLE = np.array([0.22, 1.45, 1.0])   # 右手で前方 0.5m に構えた銃口

# 帯域（Hz）と面ごとの吸音率 α（帯域ごと）。反射率 R = sqrt(1-α)
BANDS = [(20, 300), (300, 1200), (1200, 5000), (5000, 20000)]
ALPHA = {
    'x': [0.09, 0.08, 0.08, 0.10],   # 左右の壁（漆喰＋壁紙＋下半分の腰板）
    'z': [0.09, 0.08, 0.08, 0.10],   # 前後の壁
    'floor': [0.16, 0.13, 0.14, 0.17],  # 木の床（敷物・瓦礫あり）
    'ceil': [0.09, 0.08, 0.09, 0.11],   # 漆喰の天井（穴あり）
}
FURN_LOSS = [0.97, 0.94, 0.92, 0.90]   # 家具による反射 1 回あたりの散乱・吸収
RT60 = [1.15, 0.95, 0.78, 0.52]        # 拡散残響の残響時間（帯域ごと）
AIR_DB_PER_M = [0.0, 0.001, 0.005, 0.025]


def band_sos(lo, hi):
    if lo <= 20:
        return butter(4, hi, 'lowpass', fs=FS, output='sos')
    if hi >= 20000:
        return butter(4, lo, 'highpass', fs=FS, output='sos')
    return butter(4, [lo, hi], 'bandpass', fs=FS, output='sos')


SOS = [band_sos(*b) for b in BANDS]


def axis_images(s, a, b, nmax):
    """1 軸ぶんの鏡像: (座標, 壁a の反射回数, 壁b の反射回数)"""
    L = b - a
    u = s - a
    out = []
    for n in range(-nmax, nmax + 1):
        out.append((a + 2 * n * L + u, abs(n), abs(n)))
        out.append((a + 2 * n * L - u, abs(n - 1), abs(n)))
    return out


def room_ir(src, ear, max_t, rng, shadow=False):
    """鏡像法（早期反射）＋拡散残響。帯域ごとに作って帯域フィルタで合成する。"""
    n = int(max_t * FS)
    max_d = C * 0.13
    xs = axis_images(src[0], *ROOM['x'], 3)
    ys = axis_images(src[1], *ROOM['y'], 8)
    zs = axis_images(src[2], *ROOM['z'], 2)
    bands_ir = [np.zeros(n) for _ in BANDS]
    Rx = [np.sqrt(1 - a) for a in ALPHA['x']]
    Rz = [np.sqrt(1 - a) for a in ALPHA['z']]
    Rf = [np.sqrt(1 - a) for a in ALPHA['floor']]
    Rc = [np.sqrt(1 - a) for a in ALPHA['ceil']]
    for (x, xa, xb) in xs:
        for (y, ya, yb) in ys:
            for (z, za, zb) in zs:
                d = np.sqrt((x - ear[0]) ** 2 + (y - ear[1]) ** 2 + (z - ear[2]) ** 2)
                if d > max_d:
                    continue
                order = xa + xb + ya + yb + za + zb
                if order == 0:
                    continue  # 直接音は別に足す
                t = d / C
                # 鏡像の到着時刻をわずかに揺らす（壁の凹凸・家具の散乱）。次数が高いほど大きく
                t += rng.normal(0, 0.00004 * order)
                i = int(round(t * FS))
                if i >= n:
                    continue
                # 80〜130ms で早期反射を消し、拡散残響へ渡す
                fade = 1.0 if t < 0.08 else max(0.0, 1 - (t - 0.08) / 0.05)
                sign = 1.0
                for k in range(len(BANDS)):
                    g = (Rx[k] ** (xa + xb)) * (Rz[k] ** (za + zb)) * (Rf[k] ** ya) * (Rc[k] ** yb)
                    g *= FURN_LOSS[k] ** order
                    g *= 10 ** (-AIR_DB_PER_M[k] * d / 20)
                    bands_ir[k][i] += sign * g / d * fade
    # 拡散残響：30ms から立ち上げ、早期反射の終わりのエネルギーに合わせる
    t = np.arange(n) / FS
    out = np.zeros(n)
    for k in range(len(BANDS)):
        early = bands_ir[k]
        w0, w1 = int(0.05 * FS), int(0.08 * FS)
        e_early = np.sqrt(np.mean(early[w0:w1] ** 2) + 1e-20)
        decay = np.exp(-6.91 * t / RT60[k])
        noise = rng.normal(0, 1, n)
        rise = np.clip((t - 0.03) / 0.05, 0, 1)
        rise = 0.5 - 0.5 * np.cos(np.pi * rise)
        tail = noise * decay * rise
        e_tail = np.sqrt(np.mean(tail[w0:w1] ** 2) + 1e-20)
        tail *= e_early / e_tail * 1.15
        b = sosfilt(SOS[k], early + tail)
        if shadow and k >= 2:
            b *= 0.55 if k == 2 else 0.35  # 遠い耳：頭の陰で高域が落ちる
        out += b
    return out


def friedlander(T, b, dur, rise=0.00002, os_=8):
    """衝撃波の Friedlander 波形。急峻なので 8 倍で作って帯域制限してから間引く"""
    fs = FS * os_
    t = np.arange(int(dur * fs)) / fs
    p = (1 - t / T) * np.exp(-b * t / T)
    r = np.clip(t / rise, 0, 1)
    p *= r
    return resample_poly(p, 1, os_)


def muzzle_source(rng, v):
    dur = 0.06
    n = int(dur * FS)
    blast = friedlander(0.00038 * v['T'], 1.25, dur)[:n]
    gas = friedlander(0.0016 * v['Tg'], 1.6, dur)[:n] * 0.22 * v['gas']
    gas = np.roll(gas, int(0.00015 * FS))
    # 銃口ガスの乱流：1〜9kHz の噴出ノイズを数 ms で減衰
    t = np.arange(n) / FS
    turb = rng.normal(0, 1, n) * np.exp(-t / 0.0032) * 0.10
    turb = sosfilt(butter(2, [900, 9000], 'bandpass', fs=FS, output='sos'), turb)
    src = blast + gas + turb
    return src / np.max(np.abs(src))


def modal(freqs, decays, amps, dur, rng, exc_len=0.0004, jitter=0.03):
    n = int(dur * FS)
    t = np.arange(n) / FS
    y = np.zeros(n)
    for f, d, a in zip(freqs, decays, amps):
        f *= 1 + rng.normal(0, jitter)
        y += a * np.sin(2 * np.pi * f * t + rng.uniform(0, 2 * np.pi)) * np.exp(-t / d)
    # 打撃の当たり（短いノイズ）
    m = int(exc_len * FS)
    hit = rng.normal(0, 1, m) * np.hanning(m)
    hit = sosfilt(butter(2, 1500, 'highpass', fs=FS, output='sos'), hit)
    y[:m] += hit * 0.6
    return y


def place(buf, sig, t0):
    i = int(t0 * FS)
    j = min(len(buf), i + len(sig))
    if i < len(buf):
        buf[i:j] += sig[:j - i]


def ear_render(sig, src_pos, rng, max_t, direct_gain=1.0):
    """1 つの音源を左右の耳へ（直接音＋部屋）"""
    out = []
    for ear, shadow in ((EAR_L, src_pos[0] > 0), (EAR_R, src_pos[0] < 0)):
        n = int(max_t * FS)
        ir = room_ir(src_pos, ear, max_t, rng, shadow=shadow)
        d = np.linalg.norm(src_pos - ear)
        di = int(round(d / C * FS))
        direct = np.zeros(n)
        direct[di] = direct_gain / d
        if shadow:  # 遠い耳の直接音も高域を少し落とす
            direct = 0.65 * direct + 0.35 * sosfilt(butter(1, 2500, 'lowpass', fs=FS, output='sos'), direct)
        h = direct + ir
        y = np.convolve(sig, h)[:n]
        out.append(y)
    return np.stack(out)


def softclip(x, drive):
    return np.tanh(drive * x) / np.tanh(drive)


def lowshelf(x, f, gain_db):
    lp = sosfilt(butter(2, f, 'lowpass', fs=FS, output='sos'), x)
    return x + (10 ** (gain_db / 20) - 1) * lp


def make_shot(seed):
    rng = np.random.default_rng(seed)
    v = {'T': rng.uniform(0.92, 1.08), 'Tg': rng.uniform(0.9, 1.1), 'gas': rng.uniform(0.85, 1.15)}
    LEN = 1.6
    n = int(LEN * FS)

    # 1〜3. 発砲（直接音＋部屋）→ 録音の飽和
    src = muzzle_source(rng, v)
    blast = ear_render(src, MUZZLE, rng, LEN)
    blast /= np.max(np.abs(blast))
    blast = softclip(blast, 3.2)
    blast = np.stack([lowshelf(ch, 140, 1.5) for ch in blast])
    # 体で感じる低音の押し（ゲーム用の味付け、控えめ）
    t = np.arange(n) / FS
    f = 58 * np.exp(-t / 0.09) + 36
    sub = np.sin(2 * np.pi * np.cumsum(f) / FS) * np.exp(-t / 0.10) * 0.14
    sub *= np.clip(t / 0.002, 0, 1)
    blast += sub

    # 4. 機構音（スライド後退の当たり → 前進して閉じる音）
    steel_f = [1420, 2310, 3570, 4830, 6210, 7920, 10400]
    steel_d = [0.035, 0.028, 0.022, 0.018, 0.014, 0.010, 0.007]
    mech = np.zeros(int(0.2 * FS))
    back = modal(steel_f, steel_d, rng.uniform(0.3, 1.0, 7), 0.12, rng)
    fwd = modal([f * 0.94 for f in steel_f], [d * 1.2 for d in steel_d], rng.uniform(0.4, 1.0, 7), 0.15, rng)
    place(mech, back * 0.5, 0.005 + rng.uniform(-0.001, 0.001))
    place(mech, fwd, 0.021 + rng.uniform(-0.002, 0.002))
    mech_st = ear_render(mech, MUZZLE + np.array([0.0, 0.05, 0.35]), rng, LEN, direct_gain=1.0)
    mech_st /= np.max(np.abs(mech_st))
    mech_st *= 10 ** (-21 / 20)

    # 5. 薬莢（右前方の床へ落ちて跳ねる）
    land = np.array([rng.uniform(0.7, 1.1), 0.02, rng.uniform(0.5, 0.9)])
    t0 = rng.uniform(0.50, 0.60)
    gaps = [0, 0.13, 0.085, 0.055, 0.036, 0.024, 0.016]
    brass_f = [4650, 7380, 10150, 13300]
    casing = np.zeros(int(0.8 * FS))
    tt = 0.0
    for k, g in enumerate(gaps):
        tt += g * rng.uniform(0.85, 1.15)
        a = 0.55 ** k
        amps = rng.uniform(0.2, 1.0, 4)
        ring = modal(brass_f, [0.11, 0.08, 0.06, 0.045], amps, 0.25, rng, exc_len=0.0002, jitter=0.02) * a
        thud = rng.normal(0, 1, int(0.012 * FS)) * np.exp(-np.arange(int(0.012 * FS)) / FS / 0.002) * a * 0.3
        thud = sosfilt(butter(2, 500, 'lowpass', fs=FS, output='sos'), thud)
        place(casing, ring, tt)
        place(casing, thud, tt)
    # 最後に少し転がる
    rl = int(0.12 * FS)
    roll = rng.normal(0, 1, rl) * np.hanning(rl) * 0.04
    roll = sosfilt(butter(2, [3000, 9000], 'bandpass', fs=FS, output='sos'), roll)
    place(casing, roll, tt + 0.02)
    cas_full = np.zeros(int(LEN * FS))
    place(cas_full, casing, t0)
    cas_st = ear_render(cas_full[:int(LEN * FS)], land, rng, LEN, direct_gain=1.0)
    cas_st /= np.max(np.abs(cas_st))
    cas_st *= 10 ** (-27 / 20)

    mix = blast + mech_st + cas_st
    mix = np.stack([sosfilt(butter(2, 25, 'highpass', fs=FS, output='sos'), ch) for ch in mix])  # 直流と超低域を除く
    # 終わりを自然に閉じる
    fade = int(0.25 * FS)
    mix[:, -fade:] *= np.linspace(1, 0, fade) ** 2
    mix /= np.max(np.abs(mix))
    mix *= 10 ** (-0.8 / 20)
    return mix


def write_wav(path, st):
    data = (np.clip(st.T, -1, 1) * 32767).astype('<i2')
    with wave.open(path, 'wb') as w:
        w.setnchannels(2); w.setsampwidth(2); w.setframerate(FS)
        w.writeframes(data.tobytes())


if __name__ == '__main__':
    seeds = [101, 202, 303, 404]
    shots = []
    for i, s in enumerate(seeds):
        st = make_shot(s)
        write_wav(os.path.join(OUT, 'gunshot_%d.wav' % (i + 1)), st)
        shots.append(st)
        print('shot', i + 1, 'peak', np.max(np.abs(st)).round(3), 'rms dBFS', round(20 * np.log10(np.sqrt(np.mean(st ** 2))), 1))
    gap = np.zeros((2, int(0.4 * FS)))
    prev = np.concatenate(sum([[s, gap] for s in shots], []), axis=1)
    write_wav(os.path.join(OUT, 'preview.wav'), prev)
