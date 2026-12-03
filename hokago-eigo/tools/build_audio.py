#!/usr/bin/env python3
"""会話一本ぶんの音声（MP3）と、台詞ごとの開始・終了時刻を作る。

Mac で：
    python3 hokago-eigo/tools/build_audio.py e01-guitar            # say コマンドで合成
    python3 hokago-eigo/tools/build_audio.py e01-guitar --rec DIR  # 人が収録した DIR/l1.wav, l2.wav … をつなぐ
動作確認用（声の代わりに音程の違う音を鳴らす）：
    python3 hokago-eigo/tools/build_audio.py e01-guitar --engine tone --out /tmp/x

できるもの
- hokago-eigo/audio/<会話id>.mp3（64kbps モノラル）
- 会話 JSON の "audio": {"src": "audio/<id>.mp3", "segments": {"l1": [開始, 終了], …}} を書き込む
  （--out を付けたときは JSON を書き換えず、<out>/<id>.json に結果を出す）

台詞のあいだには間（既定 0.55 秒、話者が替わるときは 0.75 秒）を入れて一本につなぐ。
アプリは区間ごとに字幕と話者を合わせ、一文だけ聞くときはその区間へ移動する。
必要なもの：ffmpeg（Mac なら `brew install ffmpeg`）。合成は macOS の say。
"""
import argparse
import json
import os
import shutil
import subprocess
import sys
import tempfile

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SR = 24000

# say の声（Mac に入っている英語の声。なければ say -v '?' で確かめて直す）
SAY_VOICES = {'you': 'Daniel', 'mio': 'Samantha', 'sora': 'Fred', 'brown': 'Karen'}


def run(cmd):
    r = subprocess.run(cmd, stdout=subprocess.PIPE, stderr=subprocess.PIPE, text=True)
    if r.returncode != 0:
        sys.exit(f'失敗：{" ".join(cmd)}\n{r.stderr[-800:]}')
    return r.stdout


def duration(path):
    out = run(['ffprobe', '-v', 'error', '-show_entries', 'format=duration', '-of', 'default=nw=1:nk=1', path])
    return float(out.strip())


def make_line(engine, line, idx, tmp, rec_dir):
    wav = os.path.join(tmp, f"{line['id']}.wav")
    if rec_dir:
        src = None
        for ext in ('wav', 'm4a', 'mp3', 'aiff'):
            p = os.path.join(rec_dir, f"{line['id']}.{ext}")
            if os.path.isfile(p):
                src = p
                break
        if not src:
            sys.exit(f"収録ファイルがありません：{rec_dir}/{line['id']}.wav")
        # 前後の無音を切りそろえる
        run(['ffmpeg', '-y', '-v', 'error', '-i', src, '-af',
             'silenceremove=start_periods=1:start_threshold=-45dB,areverse,silenceremove=start_periods=1:start_threshold=-45dB,areverse',
             '-ar', str(SR), '-ac', '1', wav])
    elif engine == 'say':
        aiff = os.path.join(tmp, f"{line['id']}.aiff")
        run(['say', '-v', SAY_VOICES.get(line['speaker'], 'Samantha'), '-o', aiff, line['en']])
        run(['ffmpeg', '-y', '-v', 'error', '-i', aiff, '-ar', str(SR), '-ac', '1', wav])
    else:  # tone：単語数に比例した長さの音
        words = len(line['en'].split())
        freq = 330 + 60 * (idx % 5)
        run(['ffmpeg', '-y', '-v', 'error', '-f', 'lavfi', '-i', f'sine=frequency={freq}:duration={0.35 * words + 0.4}',
             '-ar', str(SR), '-ac', '1', wav])
    return wav


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('episode')
    ap.add_argument('--engine', choices=['say', 'tone'], default='say')
    ap.add_argument('--rec', help='人が収録した台詞ファイル（l1.wav など）のフォルダ')
    ap.add_argument('--gap', type=float, default=0.55)
    ap.add_argument('--out', help='結果の出力先（指定すると教材を書き換えない）')
    a = ap.parse_args()
    for tool in ('ffmpeg', 'ffprobe'):
        if not shutil.which(tool):
            sys.exit(f'{tool} がありません（Mac なら brew install ffmpeg）')
    if a.engine == 'say' and not a.rec and not shutil.which('say'):
        sys.exit('say コマンドがありません（Mac で実行してください）。試すだけなら --engine tone')

    ep_path = os.path.join(ROOT, 'content', 'episodes', f'{a.episode}.json')
    with open(ep_path, encoding='utf-8') as f:
        ep = json.load(f)

    with tempfile.TemporaryDirectory() as tmp:
        parts, segs, t = [], {}, 0.0
        prev_sp = None
        silence = {}
        for i, line in enumerate(ep['lines']):
            if i:
                g = a.gap + (0.2 if line['speaker'] != prev_sp else 0)
                key = f'{g:.2f}'
                if key not in silence:
                    sp = os.path.join(tmp, f'sil_{key}.wav')
                    run(['ffmpeg', '-y', '-v', 'error', '-f', 'lavfi', '-i', f'anullsrc=r={SR}:cl=mono', '-t', key, sp])
                    silence[key] = sp
                parts.append(silence[key])
                t += float(key)
            wav = make_line(a.engine, line, i, tmp, a.rec)
            d = duration(wav)
            segs[line['id']] = [round(t, 3), round(t + d, 3)]
            parts.append(wav)
            t += d
            prev_sp = line['speaker']
        lst = os.path.join(tmp, 'list.txt')
        with open(lst, 'w') as f:
            for p in parts:
                f.write(f"file '{p}'\n")
        out_dir = a.out or os.path.join(ROOT, 'audio')
        os.makedirs(out_dir, exist_ok=True)
        mp3 = os.path.join(out_dir, f"{ep['id']}.mp3")
        run(['ffmpeg', '-y', '-v', 'error', '-f', 'concat', '-safe', '0', '-i', lst,
             '-ac', '1', '-b:a', '64k', mp3])

    audio = {'src': f"audio/{ep['id']}.mp3", 'segments': segs}
    if a.out:
        with open(os.path.join(a.out, f"{ep['id']}.json"), 'w', encoding='utf-8') as f:
            json.dump(audio, f, ensure_ascii=False, indent=2)
        print(f'書き出し：{mp3}（教材は書き換えていません）')
    else:
        ep['audio'] = audio
        with open(ep_path, 'w', encoding='utf-8') as f:
            json.dump(ep, f, ensure_ascii=False, indent=2)
            f.write('\n')
        print(f'書き出し：{mp3}、{os.path.relpath(ep_path, ROOT)} に区間を記入')
    print(f'長さ {t:.1f} 秒、{os.path.getsize(mp3) // 1024} KB')


if __name__ == '__main__':
    main()
