#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""Design-stage checker for episode JSON (format: design/sample/schema.json).

Usage:
  python3 validate_episode.py                   # check episode_guitar.json (expected: PASS)
  python3 validate_episode.py FILE.json [...]   # check the given files
  python3 validate_episode.py --selftest        # sample must PASS, and every file in
                                                # broken/ must FAIL with its expected code

Checks (numbers follow the review list in design/03_tech_design.md):
  C16  branch targets: scene and line targets exist, ids are unique, no unreachable scene
  C17  every path from the start reaches the end (no loop, no dead end)
  C18  every line (and choice option / reaction) has speaker, translation (ja),
       tag (new / known / set), and audio.segment_id; tag rules are consistent
  C19  an expression used as known/new/set is introduced earlier on the same path
  C20  image and audio file names are in the asset list
  LINT English style: straight apostrophes only, "play the guitar" (with "the")

Standard library only. No network access.
"""
import json
import os
import re
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
SAMPLE = os.path.join(HERE, "episode_guitar.json")
BROKEN_DIR = os.path.join(HERE, "broken")

SPEAKERS = {"A", "B", "C", "T"}
TAGS = {"new", "known", "set"}
CURLY = re.compile("[‘’“”]")
PLAY_NO_THE = re.compile(r"\bplay guitar\b", re.IGNORECASE)

CODES = ["C16", "C17", "C18", "C19", "C20", "LINT"]
CHECK_NAMES = {
    "C16": "branch targets exist (scene and line)",
    "C17": "every path reaches the end (no loop, no dead end)",
    "C18": "speaker, translation, tag, audio segment ID present",
    "C19": "expressions used after they are introduced (learning order)",
    "C20": "image and audio file names are in the asset list",
    "LINT": "English style (straight apostrophe, play the guitar)",
}
# broken/ file name prefix -> the code it must trigger
EXPECT = [("16", "C16"), ("17", "C17"), ("18", "C18"), ("19", "C19"),
          ("20", "C20"), ("lint", "LINT")]


class Report:
    def __init__(self):
        self.errors = []
        self._seen = set()

    def add(self, code, where, msg):
        key = (code, where, msg)
        if key not in self._seen:
            self._seen.add(key)
            self.errors.append(key)

    def codes(self):
        return {e[0] for e in self.errors}


def check(data):
    rep = Report()
    stats = {}
    if not isinstance(data, dict):
        rep.add("C18", "top", "top level is not a JSON object")
        return rep, stats

    for key in ("episode_id", "expressions", "start", "scenes", "assets", "prior_known"):
        if key not in data:
            rep.add("C18", "top", f"missing top-level key '{key}'")
    expressions = data.get("expressions") or {}
    assets = data.get("assets") or {}
    images = set(assets.get("images", []))
    audio_files = set(assets.get("audio", []))
    prior = set(data.get("prior_known", []))

    # ---- scenes and ids -------------------------------------------------
    scenes = data.get("scenes") or []
    scene_by_id = {}
    id_count = {}
    for s in scenes:
        sid = s.get("id")
        if not sid:
            rep.add("C16", "scene", "scene without id")
            continue
        if sid in scene_by_id:
            rep.add("C16", sid, "duplicate scene id")
        scene_by_id[sid] = s
        for l in s.get("lines", []):
            id_count[l.get("id")] = id_count.get(l.get("id"), 0) + 1
        for c in s.get("choices", []):
            id_count[c.get("id")] = id_count.get(c.get("id"), 0) + 1
            for r in c.get("reaction", []):
                id_count[r.get("id")] = id_count.get(r.get("id"), 0) + 1
    for lid, n in id_count.items():
        if n > 1:
            rep.add("C16", str(lid), "duplicate line id")

    start = data.get("start")
    if start not in scene_by_id:
        rep.add("C16", "start", f"start scene '{start}' does not exist")

    def line_in_scene(sid, lid):
        return any(l.get("id") == lid for l in scene_by_id[sid].get("lines", []))

    def resolve(target, where):
        """Return (scene_id, line_id or None), or None after reporting C16."""
        if not isinstance(target, str) or not target:
            rep.add("C16", where, "branch target is missing")
            return None
        sid, _, lid = target.partition("#")
        if sid not in scene_by_id:
            rep.add("C16", where, f"target scene '{sid}' does not exist")
            return None
        if lid and not line_in_scene(sid, lid):
            rep.add("C16", where, f"target line '{lid}' does not exist in scene '{sid}'")
            return None
        return sid, (lid or None)

    # ---- per-line checks (C18, C20, LINT, tag rules) ------------------------
    def check_line(l, where):
        if not isinstance(l, dict):
            rep.add("C18", where, "line is not an object")
            return
        for key in ("speaker", "en", "ja", "tag", "expr", "audio"):
            if l.get(key) in (None, "", []):
                rep.add("C18", where, f"missing '{key}'")
        if l.get("speaker") and l.get("speaker") not in SPEAKERS:
            rep.add("C18", where, f"unknown speaker '{l.get('speaker')}'")
        tag = l.get("tag")
        if tag and tag not in TAGS:
            rep.add("C18", where, f"tag '{tag}' is not new / known / set")
        audio = l.get("audio")
        if isinstance(audio, dict):
            if not audio.get("segment_id"):
                rep.add("C18", where, "missing audio.segment_id")
            fname = audio.get("file")
            if not fname:
                rep.add("C20", where, "missing audio.file")
            elif fname not in audio_files:
                rep.add("C20", where, f"audio file '{fname}' is not in assets.audio")
        elif audio is not None:
            rep.add("C18", where, "audio must be an object")
        for e in l.get("expr") or []:
            if e not in expressions:
                rep.add("C19", where, f"expression '{e}' is not in the expression bank")
        introduces = l.get("introduces") or []
        for e in introduces:
            if e not in expressions:
                rep.add("C19", where, f"introduces '{e}', which is not in the expression bank")
        if tag == "new" and not introduces:
            rep.add("C18", where, "tag 'new' but nothing is introduced")
        if tag == "known" and introduces:
            rep.add("C18", where, "tag 'known' must not introduce expressions")
        if tag == "set" and not any(
                isinstance(expressions.get(e), dict) and expressions[e].get("kind") == "set"
                for e in (l.get("expr") or [])):
            rep.add("C18", where, "tag 'set' but no set phrase is used")
        en = l.get("en") or ""
        if CURLY.search(en):
            rep.add("LINT", where, "curly quote or apostrophe in English text; use straight '")
        if PLAY_NO_THE.search(en):
            rep.add("LINT", where, "'play guitar' must be 'play the guitar'")

    n_lines = 0
    for sid, s in scene_by_id.items():
        where = sid
        if s.get("image") not in images:
            rep.add("C20", where, f"image '{s.get('image')}' is not in assets.images")
        for p in s.get("portraits", []):
            if p not in images:
                rep.add("C20", where, f"portrait '{p}' is not in assets.images")
        lines = s.get("lines") or []
        if not lines:
            rep.add("C18", where, "scene has no lines")
        for l in lines:
            n_lines += 1
            check_line(l, f"{sid}#{l.get('id')}")
        choices = s.get("choices") or []
        for c in choices:
            n_lines += 1
            cw = f"{sid}#{c.get('id')}"
            check_line(c, cw)
            if not c.get("reaction"):
                rep.add("C18", cw, "choice has no reaction lines (small-window reaction)")
            for r in c.get("reaction", []):
                n_lines += 1
                check_line(r, f"{sid}#{r.get('id')}")
            if "next" in c:
                resolve(c["next"], cw)
            else:
                rep.add("C17", cw, "choice has no next target (dead end)")
        out = int(bool(choices)) + int("next" in s) + int(bool(s.get("terminal")))
        if out != 1:
            rep.add("C17", where, "scene must have exactly one of: choices / next / terminal")
        if "next" in s:
            resolve(s["next"], where)

    # ---- path walk: C17 (reach end, no loop) and C19 (learning order) ------
    reached = set()
    ends = []

    def apply_line(l, intro, where):
        if not isinstance(l, dict):
            return intro
        introduces = set(l.get("introduces") or [])
        for e in introduces:
            if e in intro:
                rep.add("C19", where, f"'{e}' is introduced again (it was already introduced earlier)")
        intro2 = intro | introduces
        for e in l.get("expr") or []:
            if e in expressions and e not in intro2:
                rep.add("C19", where,
                        f"'{e}' used as '{l.get('tag')}' before it is introduced on this path")
        return intro2

    def walk(sid, start_idx, intro, stack, trail):
        s = scene_by_id[sid]
        reached.add(sid)
        lines = s.get("lines") or []
        for l in lines[start_idx:]:
            intro = apply_line(l, intro, f"{sid}#{l.get('id')}")
        if s.get("terminal"):
            ends.append(trail + [sid])
            return
        if "next" in s:
            step(s["next"], intro, stack, trail + [sid])
        for c in s.get("choices") or []:
            ci = apply_line(c, intro, f"{sid}#{c.get('id')}")
            for r in c.get("reaction") or []:
                ci = apply_line(r, ci, f"{sid}#{r.get('id')}")
            if "next" in c:
                step(c["next"], ci, stack, trail + [sid])

    def step(target, intro, stack, trail):
        if not isinstance(target, str):
            return
        sid, _, lid = target.partition("#")
        if sid not in scene_by_id:
            return  # already reported as C16
        if sid in stack:
            rep.add("C17", sid, "loop: a path returns to this scene and never reaches the end")
            return
        idx = 0
        if lid:
            if not line_in_scene(sid, lid):
                return  # already reported as C16
            idx = next(i for i, l in enumerate(scene_by_id[sid].get("lines", []))
                       if l.get("id") == lid)
        walk(sid, idx, intro, stack + [sid], trail)

    if start in scene_by_id:
        walk(start, 0, set(prior), [], [])
    if not ends:
        rep.add("C17", "start", "no path from the start reaches a terminal scene")
    for sid in scene_by_id:
        if sid not in reached:
            rep.add("C16", sid, "scene is not reachable from the start")

    stats["scenes"] = len(scene_by_id)
    stats["lines (incl. options and reactions)"] = n_lines
    stats["paths reaching the end"] = len(ends)
    stats["expressions"] = len(expressions)
    stats["audio segments"] = len(audio_files)
    return rep, stats


def load(path):
    try:
        with open(path, encoding="utf-8") as f:
            return json.load(f), None
    except (OSError, json.JSONDecodeError) as e:
        return None, str(e)


def run_file(path, quiet=False):
    data, err = load(path)
    if err:
        rep, stats = Report(), {}
        rep.add("C18", "file", f"cannot read JSON: {err}")
    else:
        rep, stats = check(data)
    if not quiet:
        print(f"== {os.path.relpath(path)}")
        for code in CODES:
            errs = [e for e in rep.errors if e[0] == code]
            print(f"  {code:4} {CHECK_NAMES[code]}: {'FAIL' if errs else 'PASS'}")
            for _, where, msg in errs[:10]:
                print(f"         - [{where}] {msg}")
            if len(errs) > 10:
                print(f"         ... {len(errs) - 10} more")
        for k, v in stats.items():
            print(f"  stats: {k} = {v}")
        print(f"  RESULT: {'PASS' if not rep.errors else 'FAIL'}")
    return rep


def selftest():
    ok = True
    print("[1] sample must PASS")
    sample_rep = run_file(SAMPLE)
    if sample_rep.errors:
        ok = False
    print(f"    -> {'OK' if not sample_rep.errors else 'NG'}\n")

    print("[2] each broken file must FAIL with its expected code")
    names = sorted(n for n in os.listdir(BROKEN_DIR) if n.endswith(".json"))
    for name in names:
        expected = next((code for prefix, code in EXPECT
                          if name.lower().startswith(prefix)), None)
        rep = run_file(os.path.join(BROKEN_DIR, name), quiet=True)
        detected = expected is not None and expected in rep.codes()
        good = detected and bool(rep.errors)
        ok = ok and good
        first = next((f"[{w}] {m}" for c, w, m in rep.errors if c == expected), "NOT DETECTED")
        print(f"  {'PASS' if good else 'FAIL'}  {name:40s} expect {expected:4s} -> {first}")
    print(f"\nselftest: {'ALL OK' if ok else 'SOMETHING IS WRONG'}")
    return 0 if ok else 1


def main(argv):
    if argv and argv[0] == "--selftest":
        return selftest()
    paths = argv or [SAMPLE]
    failed = False
    for p in paths:
        if run_file(p).errors:
            failed = True
        print()
    return 1 if failed else 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
