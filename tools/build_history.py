#!/usr/bin/env python3
"""作品台帳（data/works.json）とGit履歴から、公開日・最終更新日を集計して data/history.json を作る。

  公開日     = その作品に関係する最初のコミットの日付
  最終更新日 = その作品に関係する最後の実更新コミットの日付（管理のみの変更を除外）
  日付       = コミットの author date を日本時間（UTC+09:00）に直した日付

使い方（リポジトリのどこからでも可）:
  python3 tools/build_history.py          # 集計して history.json を更新
  python3 tools/build_history.py --check  # 書き込まずに確認だけ（未登録フォルダ・要確認の作品を表示）
  python3 tools/build_history.py --add-stubs  # 未登録の作品フォルダを works.json に仮登録

標準ライブラリだけで動く（Python 3.8 以上）。浅いclone（--depth）では日付を判定せず、エラーで止まる。

2026-12-05 の分割後：台帳に "site"（例 20261111-game）がある作品は、そのリポジトリの履歴と、
このリポジトリに残っている分割前の履歴の両方から集計する。分けたリポジトリは、このリポジトリの
隣のフォルダ（例 ../20261111-game）に全履歴で clone しておく（場所は環境変数 HISTORY_SITES_DIR で変えられる）。
件名が "[split]" で始まる移設と、"[maintenance-only]" で始まる管理のみの変更、および確認済みの2026-12-23の権利告知・検索よけを数えない。実更新を含むコミットにはこの印を付けない。
"""
import json
import os
import subprocess
import sys
from datetime import datetime, timedelta, timezone

JST = timezone(timedelta(hours=9), "JST")
HERE = os.path.dirname(os.path.abspath(__file__))
SITE = os.path.dirname(HERE)
WORKS_JSON = os.path.join(SITE, "data", "works.json")
HISTORY_JSON = os.path.join(SITE, "data", "history.json")

# 複製（コピー）とみなす類似度の下限。音声ファイルどうし等の偶然の一致を拾わないよう高めにする
COPY_MIN = 70
# 移設・管理のみの変更（公開日・実更新日に数えない）。混在コミットは除外しない。
SKIP_PREFIXES = ("[split]", "[maintenance-only]")
# 2026-12-23: 4リポジトリの検索よけ・権利告知だけのコミット。
MAINTENANCE_COMMITS = {
    "87bd36e51a034b888801e2d43d92d64c1bae9bfb",
    "9c659e9f316ff4f066b43d47670a497fb5badef2",
    "ef79fd485b834e09f3595d604a7e5f58614493a5",
    "20d880e6fa89fa36cff8021feeae8f669c167013",
    "bc187f7d3d547fbf6253500416bd00ccf5d4125c",
    "fd140fb2796385bedccdc07ca02b08d7f5bb7ad1",
    "961cc5f89fe49e48dddd931d6ff24e85fbedabeb",
    "6d963b807db96dbd96cda67eb2eb190cbc2e632a",
}


def is_maintenance(commit, subject):
    return commit in MAINTENANCE_COMMITS or subject.startswith(SKIP_PREFIXES)


def git(*args, root=None):
    r = subprocess.run(["git", *args], cwd=root, capture_output=True, text=True, encoding="utf-8")
    if r.returncode != 0:
        raise SystemExit("git " + " ".join(args) + " に失敗しました:\n" + r.stderr.strip())
    return r.stdout


def to_jst(iso):
    dt = datetime.fromisoformat(iso.replace("Z", "+00:00")).astimezone(JST)
    return dt


def norm_path(p):
    return p.strip("/")


def under(path, base):
    base = norm_path(base)
    return path == base or path.startswith(base + "/")


def main():
    args = set(sys.argv[1:])
    root = git("rev-parse", "--show-toplevel", root=SITE).strip()
    if git("rev-parse", "--is-shallow-repository", root=root).strip() == "true":
        raise SystemExit("浅いclone（履歴の一部しかない状態）では日付を判定しません。"
                         "`git fetch --unshallow` してから実行してください。")

    with open(WORKS_JSON, encoding="utf-8") as f:
        reg = json.load(f)
    works = reg["works"]
    site_dir = os.path.relpath(SITE, root).replace(os.sep, "/")

    owner = (reg.get("repository", "") or "/").split("/")[0]
    sites_dir = os.environ.get("HISTORY_SITES_DIR") or os.path.dirname(root)
    roots = {"": root}  # site名 -> clone の場所（"" はこのリポジトリ）
    for s in sorted(({w.get("site") for w in works} | {p.get("site") for w in works for p in (w.get("historyPaths") or []) if isinstance(p, dict)}) - {None, ""}):
        if s not in roots:
            d = os.path.join(sites_dir, s)
            if not os.path.isdir(os.path.join(d, ".git")):
                raise SystemExit("%s の clone が見つかりません（%s）。全履歴で clone してから実行してください。" % (s, d))
            if git("rev-parse", "--is-shallow-repository", root=d).strip() == "true":
                raise SystemExit("%s が浅いcloneです。`git -C %s fetch --unshallow` してから実行してください。" % (s, d))
            roots[s] = d

    meta = {}      # (site, hash) -> (author date JST, subject)
    lineage = []   # (site, commit, kind, similarity, src, dst)
    for site, rdir in roots.items():
        for line in git("log", "--format=%H%x09%aI%x09%s", root=rdir).splitlines():
            h, iso, subj = line.split("\t", 2)
            meta[(site, h)] = (to_jst(iso), subj)
        # 移動（rename）・複製（copy）の記録を全履歴から1回で拾う
        cur = None
        for line in git("log", "-M", "-C", "--find-copies-harder", "--name-status", "--format===%H", root=rdir).splitlines():
            if line.startswith("=="):
                cur = line[2:]
                continue
            if line[:1] in ("R", "C"):
                parts = line.split("\t")
                kind, sim = parts[0][0], int(parts[0][1:] or 0)
                if kind == "C" and sim < COPY_MIN:
                    continue
                lineage.append((site, cur, kind, sim, parts[1], parts[2]))

    first_seen_cache = {}

    def first_seen(site, path):
        key = (site, path)
        if key not in first_seen_cache:
            out = [h for h in git("log", "--format=%H", "--reverse", "--", path, root=roots[site]).split()
                   if not is_maintenance(h, meta[(site, h)][1])]
            first_seen_cache[key] = meta[(site, out[0])][0] if out else None
        return first_seen_cache[key]

    # 台帳にない作品フォルダ（index.html を持つトップレベルのフォルダ）
    known = {w["path"].split("/")[0] for w in works}
    for w in works:
        for p in (w.get("historyPaths") or []):
            known.add((p["path"] if isinstance(p, dict) else p).split("/")[0])
    known |= set(reg.get("notWorks", {}).keys())
    known.add(site_dir.split("/")[0])
    tracked_dirs = {p.split("/")[0] for p in git("ls-files", root=root).splitlines() if "/" in p}
    unregistered = sorted(d for d in tracked_dirs
                          if d not in known and not d.startswith(".")
                          and os.path.isfile(os.path.join(root, d, "index.html")))

    if "--add-stubs" in args and unregistered:
        for d in unregistered:
            works.insert(0, {"id": d, "path": d + "/", "title": d, "titleEn": d.upper(), "category": "lab",
                             "summary": "", "status": "test"})
            print("  works.json に仮登録: %s（title・category・summary を直してください）" % d)
        with open(WORKS_JSON, "w", encoding="utf-8") as f:
            json.dump(reg, f, ensure_ascii=False, indent=2)
            f.write("\n")
        unregistered = []

    result = {}
    for w in works:
        wid = w["id"]
        hp = w.get("historyPaths") or [w["path"].split("/")[0]]
        specs = [p if isinstance(p, dict) else {"path": p} for p in hp]
        commits = set()
        per_path = []
        # 分割前の履歴（このリポジトリ）と、移設先リポジトリの履歴の両方を見る。rev 付きの旧パスはこのリポジトリだけ
        sites = [""] + ([w["site"]] if w.get("site") else [])
        for s in specs:
            # "site" つきの旧パス：別のリポジトリから移した作品の、移す前の履歴（例：-lab から -game へ）。このリポジトリと "site" の両方を見る
            for site in (["", s["site"]] if s.get("site") else sites):
                rev = s.get("rev", "HEAD")
                if site and s.get("rev"):
                    continue
                hs = {(site, h) for h in git("log", "--format=%H", rev, "--", s["path"], root=roots[site]).split()
                      if not is_maintenance(h, meta[(site, h)][1])}
                per_path.append((s, hs))
                commits |= hs
        entry = {"paths": [(s["site"] + ":" if s.get("site") else "") + s["path"] + ("@" + s["rev"] if s.get("rev") else "") for s in specs]}
        if not commits:
            entry.update(status="none", commits=0)
            result[wid] = entry
            continue
        ordered = sorted(commits, key=lambda h: meta[h][0])
        f, l = ordered[0], ordered[-1]

        def pack(k):
            dt, subj = meta[k]
            p = {"date": dt.strftime("%Y-%m-%d"), "time": dt.strftime("%H:%M"), "commit": k[1], "subject": subj}
            if k[0]:
                p["repo"] = owner + "/" + k[0]
            return p

        entry["first"] = pack(f)
        entry["last"] = pack(l)
        entry["commits"] = len(commits)
        entry["days"] = sorted({meta[k][0].strftime("%Y-%m-%d") for k in commits})

        # 移動・複製で入ってきたのに、元の履歴が台帳に書かれていないものを探す
        ignore = {norm_path(x["from"] if isinstance(x, dict) else x) for x in w.get("lineageIgnore", [])}
        flags = []
        first_dt = meta[f][0]
        for (site, c, kind, sim, src, dst) in lineage:
            if is_maintenance(c, meta[(site, c)][1]):
                continue
            inside_dst = any((site, c) in hs and under(dst, s["path"]) for s, hs in per_path)
            if not inside_dst:
                continue
            if any(under(src, s["path"]) for s in specs):
                continue  # 作品の中での移動、または台帳に書いてある旧パス
            if norm_path(src) in ignore or any(under(src, i) for i in ignore):
                continue
            src_first = first_seen(site, src)
            if src_first and src_first < first_dt:
                flags.append({"kind": "移動" if kind == "R" else "複製", "similarity": sim,
                              "from": src, "to": dst, "commit": c})
                if site:
                    flags[-1]["repo"] = owner + "/" + site
        entry["status"] = "unverified" if flags else "ok"
        if flags:
            entry["flags"] = flags
        result[wid] = entry

    work_commits = set()
    for e in result.values():
        if e.get("last"):
            r = e["last"].get("repo", "")
            work_commits.add((r.split("/", 1)[1] if r else "", e["last"]["commit"]))
    latest = max(work_commits, key=lambda k: meta[k][0])[1] if work_commits else None

    out = {
        "note": "build_history.py が自動生成。手で編集しない。",
        "rule": "公開日=作品に関係する最初の実更新コミット、最終更新日=最後の実更新コミット。移設・権利告知・検索よけなど管理のみの変更を除外。日付はauthor dateを日本時間(UTC+09:00)に換算。",
        "timezone": "Asia/Tokyo (UTC+09:00)",
        "repository": reg.get("repository", ""),
        "latestWorkCommit": latest,
        "works": result,
        "unregistered": unregistered,
    }

    # 表示
    bad = [k for k, v in result.items() if v["status"] != "ok"]
    print("作品 %d 件を集計（要確認 %d 件・履歴なし %d 件）" % (
        len(result), sum(v["status"] == "unverified" for v in result.values()),
        sum(v["status"] == "none" for v in result.values())))
    for k in bad:
        v = result[k]
        if v["status"] == "none":
            print("  履歴なし: %s（historyPaths を確認）" % k)
        for fl in v.get("flags", []):
            print("  要確認: %s ← %s %s（%s, %s）" % (k, fl["from"], fl["kind"], fl["to"], fl["commit"][:7]))
    for d in unregistered:
        print("  未登録の作品フォルダ: %s/" % d)

    if "--check" in args:
        return

    # 中身が変わったときだけ書き込む（generatedAt だけの差分コミットを作らない）
    old = None
    if os.path.exists(HISTORY_JSON):
        with open(HISTORY_JSON, encoding="utf-8") as f:
            try:
                old = json.load(f)
            except ValueError:
                old = None
    if old is not None:
        o = dict(old)
        o.pop("generatedAt", None)
        if o == out:
            print("history.json は最新です（変更なし）")
            return
    out = {"generatedAt": datetime.now(JST).isoformat(timespec="seconds"), **out}
    with open(HISTORY_JSON, "w", encoding="utf-8") as f:
        json.dump(out, f, ensure_ascii=False, indent=1)
        f.write("\n")
    print("history.json を更新しました")


if __name__ == "__main__":
    main()
