#!/usr/bin/env python3
# 制作: dizz（損益通算・繰越控除 事務所シミュレーター）
"""更新したら必ず実行する確認テスト（Playwright）。

準備:  pip install playwright && playwright install chromium
実行:  python3 smoke_test.py          （game/tools/ で）
確認すること:
  1. JSエラーが出ない  2. 全案件で「正しい金額」が正解になる（繰越額つきも）
  3. 間違った金額3回で、案件が引き取られる  4. 人物画像（A〜U・所長）が揃っている
  5. 最終画面まで通る  6. 電卓・書類カード・設定の復元チェック・途中再開
"""
import os, sys
from playwright.sync_api import sync_playwright

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(HERE, '..', '..'))
URL = 'file://' + os.path.join(ROOT, 'index.html')
IGNORE = ('tax-warning.js', 'bg_office')   # 単体で開くと無い物（共通ファイル・未着の絵）

def main():
    errs, fails = [], []
    with sync_playwright() as p:
        b = p.chromium.launch(); pg = b.new_page(viewport={'width': 390, 'height': 800})
        pg.on('pageerror', lambda e: errs.append(str(e)))
        pg.on('requestfailed', lambda r: fails.append(r.url) if not any(x in r.url for x in IGNORE) else None)
        pg.goto(URL); pg.wait_for_timeout(400)
        if pg.query_selector('#taxWarn button'): pg.click('#taxWarn button')
        pg.evaluate("localStorage.clear(); SAVE.speed=2")
        bad = pg.evaluate("""()=>{const bad=[],f=x=>String(Math.round(x*10)/10);
          for(const k of KEYS){startCase(k);boss();
            document.getElementById('in_t').value=f(R.totalIncome);
            Q.carry.forEach((c,i)=>document.getElementById('in_c'+i).value=f(R[c[0]]));
            if(Math.abs(R.totalIncome*10-Math.round(R.totalIncome*10))>1e-6)bad.push(k+' 総所得金額が0.1刻みでない');
            bossSubmit();if(!Q.bdone)bad.push(k+' 正しい金額が不正解になる');result();}
          return bad}""")
        strikes = pg.evaluate("""()=>{startCase(KEYS[0]);boss();document.getElementById('in_t').value='99999';
          Q.carry.forEach((c,i)=>document.getElementById('in_c'+i).value='0');bossSubmit();bossSubmit();bossSubmit();return Q.hp}""")
        src_ok = pg.evaluate("""()=>{manual(1);const h=document.getElementById('man').innerHTML;manual(0);
          startCase(KEYS[0]);return h.includes('根拠メモ')&&h.includes('taxanswer/shotoku/2250.htm')&&srcLine(2).includes('2250.htm')&&srcLine(4).includes('ronsou.pdf')&&h.includes('施行令第198条')&&srcLine(1)===''}""")
        persons = sorted(set(pg.evaluate("KEYS.map(k=>CASES[k].cl.nm[0])")))
        pg.evaluate("sceneOff();ending()"); pg.wait_for_timeout(300)
        ended = pg.evaluate("document.body.innerText.includes('提出完了')")
        n = pg.evaluate("KEYS.length")
        calc_ok = pg.evaluate("""()=>{startCase(KEYS[0]);boss();CE='';'2×3+1='.split('').forEach(calcKey);return document.getElementById('cd').value==='7'}""")
        paper_ok = pg.evaluate("startCase(KEYS[0]);docs().includes('（写し）')")
        bk_ok = pg.evaluate("""()=>{settings();$('bk').value='not json';backupRestore();const a=$('bkm').innerText.length>0;
          $('bk').value=JSON.stringify({done:{zz:3}});backupRestore();const b=$('bkm').innerText.length>0;manual(0);return a&&b}""")
        pg.evaluate("localStorage.clear()"); pg.reload(); pg.wait_for_timeout(300)
        if pg.query_selector('#taxWarn button'): pg.click('#taxWarn button')
        pg.evaluate("SAVE.speed=2; startCase(KEYS[0]); docsView(); gate(); Q.hp=2; saveCur()")
        pg.reload(); pg.wait_for_timeout(400)
        if pg.query_selector('#taxWarn button'): pg.click('#taxWarn button')
        resume_board = pg.evaluate("document.body.innerText.includes('作業中の案件')")
        resume_ok = pg.evaluate("()=>{resume();return Q.hp===2&&Q.phase==='gate'&&Q.k===KEYS[0]}")
        b.close()
    missing = [x for x in persons + ['shocho'] if not os.path.exists(os.path.join(ROOT, 'game', 'img', ('p_%s' % x if x != 'shocho' else x) + '.jpg'))]
    print('案件数:', n, '/ 登場人物:', ''.join(persons))
    print('JSエラー:', errs or 'なし'); print('読み込み失敗:', fails or 'なし')
    print('正解判定の不具合:', bad or 'なし'); print('3回間違えたときの残り:', strikes, '(0なら正常)')
    print('人物画像の不足:', missing or 'なし', '/ 事務所外観 bg_office.jpg:', 'あり' if os.path.exists(os.path.join(ROOT, 'game', 'img', 'bg_office.jpg')) else '未着（なくても動く）')
    print('電卓:', 'OK' if calc_ok else 'NG', '/ 書類カード:', 'OK' if paper_ok else 'NG', '/ 記録の復元の入力チェック:', 'OK' if bk_ok else 'NG')
    print('途中再開（案件ボードに表示・再開で状態が戻る）:', 'OK' if (resume_board and resume_ok) else 'NG')
    print('根拠メモと根拠リンク:', 'OK' if src_ok else 'NG')
    print('最終画面:', '表示OK' if ended else '表示されない')
    ok = not errs and not fails and not bad and strikes == 0 and not missing and ended and calc_ok and paper_ok and bk_ok and resume_board and resume_ok and src_ok
    print('結果:', 'OK' if ok else 'NG'); sys.exit(0 if ok else 1)

if __name__ == '__main__':
    main()
