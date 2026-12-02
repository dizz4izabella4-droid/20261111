"""GLB書き出しツール（Blender アドオン／スクリプト）

ボタン1つで、次をまとめて行う。元の .blend の中身は変えない（複製に対して作業し、終わったら消す）。

  1. 命名ルールのチェック（骨・オブジェクト・材質・シェイプキー・画像）
  2. スケールと向きの統一（単位をメートルに、正面を −Y＝glTF の +Z に、回転・拡大を適用、足元を原点に）
  3. GLB 書き出し（毎回同じ設定）
  4. 書き出した GLB を読み直して、確認用の回転サムネイル（8方向の一覧画像・正面画像・任意で MP4）を撮る
  5. 結果をサイドバーとレポート（*_report.txt）に出す

使い方は同じフォルダの README.md を見る。

- アドオンとして：編集 > プリファレンス > アドオン > 右上の ∨ > ディスクからインストール でこのファイルを選ぶ。
  3Dビューのサイドバー（N キー）に「GLB書き出し」タブが出る。
- スクリプトとして：テキストエディタでこのファイルを開いて「スクリプト実行」。同じタブが出る。
- コマンドで（まとめて書き出すとき）：
    blender -b モデル.blend --python glb_export_tool.py -- --out 書き出し先 [--preset spare_body] ...
  エラーがあると終了コード 1。オプションは --help で。
"""

bl_info = {
    "name": "GLB書き出しツール",
    "author": "20261111",
    "version": (1, 0, 0),
    "blender": (4, 2, 0),
    "location": "3Dビュー > サイドバー（N） > GLB書き出し",
    "description": "命名チェック・スケールと向きの統一・GLB書き出し・回転サムネイルを一度に行う",
    "category": "Import-Export",
}

import datetime
import json
import math
import os
import re
import shutil
import struct
import sys
import tempfile
import traceback

import bpy
from bpy.props import BoolProperty, EnumProperty, FloatProperty, IntProperty, PointerProperty, StringProperty
from mathutils import Matrix, Vector

try:
    import numpy as np
except ImportError:  # Blender には同梱されているので通常は来ない
    np = None


# ---------------------------------------------------------------------------
# 規格
# ---------------------------------------------------------------------------

# スペアボディ・傀儡の骨（59本）と親。spare-body/_src/src/model/body.ts と new_female.glb に合わせる
def _spare_body_bones():
    parent = {
        'hips': None, 'spine': 'hips', 'chest': 'spine', 'neck': 'chest', 'head': 'neck',
    }
    for s in ('l', 'r'):
        parent.update({
            f'upperarm_{s}': 'chest', f'forearm_{s}': f'upperarm_{s}', f'hand_{s}': f'forearm_{s}',
            f'thigh_{s}': 'hips', f'shin_{s}': f'thigh_{s}', f'foot_{s}': f'shin_{s}', f'toe_{s}': f'foot_{s}',
            f'thumb_cmc_{s}': f'hand_{s}', f'thumb_mcp_{s}': f'thumb_cmc_{s}',
            f'thumb_ip_{s}': f'thumb_mcp_{s}', f'thumb_tip_{s}': f'thumb_ip_{s}',
        })
        for f in ('index', 'middle', 'ring', 'pinky'):
            parent.update({
                f'{f}_mcp_{s}': f'hand_{s}', f'{f}_pip_{s}': f'{f}_mcp_{s}',
                f'{f}_dip_{s}': f'{f}_pip_{s}', f'{f}_tip_{s}': f'{f}_dip_{s}',
            })
    return parent


SPARE_BODY_BONES = _spare_body_bones()
assert len(SPARE_BODY_BONES) == 59

PRESET_ITEMS = [
    ('GENERIC', '一般（小物・パーツ・服など）', '命名・大きさ・材質などの共通のチェックだけ行う'),
    ('SPARE_BODY', 'スペアボディの体（骨59本）', 'スペアボディ・傀儡と同じ骨の名前と親子か、身長が人の範囲か、寝ていないか、も確かめる'),
]
TARGET_ITEMS = [
    ('SELECTED', '選択中のもの', '選んでいるオブジェクト（と、その子・骨格）を書き出す'),
    ('VISIBLE', '見えているもの全部', '3Dビューで見えているものを全部書き出す'),
    ('COLLECTION', 'アクティブなコレクション', 'アウトライナーで選んでいるコレクションの中身を書き出す'),
]
FRONT_ITEMS = [
    ('AUTO', '自動（左右の名前から判定）', '骨やオブジェクトの名前の _l / _r（.L / Left なども）から、モデルの正面を判定する。判定できないときは −Y のまま'),
    ('NEG_Y', '−Y（フロントビュー［テンキー1］で顔が見える）', 'Blender の正面。回さない'),
    ('POS_Y', '+Y（フロントビューで背中が見える）', '180度回す'),
    ('POS_X', '+X（ライトビュー［テンキー3］で顔が見える）', '90度回す'),
    ('NEG_X', '−X（レフトビュー［Ctrl+テンキー3］で顔が見える）', '90度回す'),
]
FRONT_ANGLE = {'NEG_Y': 0.0, 'POS_Y': math.pi, 'POS_X': -math.pi / 2, 'NEG_X': math.pi / 2}
FRONT_NAME = {'NEG_Y': '−Y', 'POS_Y': '+Y', 'POS_X': '+X', 'NEG_X': '−X'}
LOOK_ITEMS = [
    ('SHAPE', '形を見る（速い）', '灰色の粘土のような見え方。形・向き・大きさの確認向け（Workbench）'),
    ('MATERIAL', '色・材質も見る', '材質と画像を付けて撮る。少し時間がかかる（EEVEE）'),
]

KIND_LABEL = {'MESH': 'メッシュ', 'ARMATURE': '骨格', 'EMPTY': '空', 'CURVE': 'カーブ', 'FONT': '文字'}
EXPORTABLE = {'MESH', 'ARMATURE', 'EMPTY', 'CURVE', 'SURFACE', 'FONT', 'META'}
GEOMETRY = {'MESH', 'CURVE', 'SURFACE', 'FONT', 'META'}
DEFAULT_NAME = re.compile(
    r'^(Cube|Sphere|UVSphere|Icosphere|Plane|Cylinder|Cone|Torus|Suzanne|Circle|Grid|Empty|Armature|'
    r'Material|Mesh|Text|Curve|BezierCurve|BezierCircle|NurbsPath|Bone|Key \d+)(\.\d+)?$')
DUP_SUFFIX = re.compile(r'\.\d{3,}$')
# three.js は名前の空白を _ に、[ ] . : / を消す（PropertyBinding.sanitizeNodeName）。骨の名前で引く仕組みとずれる
THREE_UNSAFE = re.compile(r'[\s\[\]\.:/]')
FILE_NAME_OK = re.compile(r'^[A-Za-z0-9_\-]+$')


def side_of(name):
    """名前から左右を判定する。'L' / 'R' / None"""
    if re.search(r'(?:^|[._\-\s:])(?:Left|left|LEFT)(?=$|[A-Z0-9_.\-\s])', name):
        return 'L'
    if re.search(r'(?:^|[._\-\s:])(?:Right|right|RIGHT)(?=$|[A-Z0-9_.\-\s])', name):
        return 'R'
    if re.search(r'[._\-\s][lL]$', name) or re.match(r'^[lL][._\-]', name):
        return 'L'
    if re.search(r'[._\-\s][rR]$', name) or re.match(r'^[rR][._\-]', name):
        return 'R'
    return None


def side_style_ok(name):
    """左右の付け方がこのプロジェクトの形（末尾の _l / _r）か"""
    return side_of(name) is None or re.search(r'_[lr]$', name) is not None


# ---------------------------------------------------------------------------
# 結果
# ---------------------------------------------------------------------------

LEVEL_LABEL = {'ERROR': 'エラー', 'WARN': '注意', 'INFO': '情報'}


class Report:
    def __init__(self):
        self.items = []  # (level, message, hint)
        self.paths = {}
        self.facts = []  # (label, value) レポートの「中身」欄
        self.exported = False

    def add(self, level, msg, hint=''):
        self.items.append((level, msg, hint))

    def error(self, msg, hint=''):
        self.add('ERROR', msg, hint)

    def warn(self, msg, hint=''):
        self.add('WARN', msg, hint)

    def info(self, msg, hint=''):
        self.add('INFO', msg, hint)

    def count(self, level):
        return sum(1 for it in self.items if it[0] == level)

    @property
    def errors(self):
        return self.count('ERROR')

    def sorted_items(self):
        order = {'ERROR': 0, 'WARN': 1, 'INFO': 2}
        return sorted(self.items, key=lambda it: order[it[0]])

    def summary(self):
        head = '書き出しました' if self.exported else ('書き出していません' if self.errors else 'チェックのみ')
        return f'{head}（エラー {self.errors}・注意 {self.count("WARN")}・情報 {self.count("INFO")}）'

    def text(self):
        lines = [self.summary()]
        for label, value in self.facts:
            lines.append(f'  {label}: {value}')
        for level, msg, hint in self.sorted_items():
            lines.append(f'[{LEVEL_LABEL[level]}] {msg}')
            if hint:
                lines.append(f'    なおし方: {hint}')
        for k, p in self.paths.items():
            lines.append(f'  {k}: {p}')
        return '\n'.join(lines)


LAST = {'report': None, 'time': ''}


def names_list(names, n=6):
    names = list(names)
    s = '、'.join(names[:n])
    return s + (f' ほか{len(names) - n}件' if len(names) > n else '')


# ---------------------------------------------------------------------------
# 対象を集める
# ---------------------------------------------------------------------------

def collect_objects(context, s, rep):
    vl = context.view_layer
    in_vl = set(vl.objects)
    if s.target == 'SELECTED':
        base = list(context.selected_objects)
        if not base:
            rep.error('何も選ばれていません。',
                      '書き出したいものを3Dビューかアウトライナーでクリックして選ぶ（複数は Shift+クリック）。'
                      '全部なら「書き出すもの」を「見えているもの全部」に。')
            return []
    elif s.target == 'VISIBLE':
        base = [o for o in vl.objects if o.visible_get()]
    else:
        col = vl.active_layer_collection.collection
        base = [o for o in col.all_objects if o in in_vl]

    result, seen = [], set()

    def add(o):
        if o in seen or o.type not in EXPORTABLE or o not in in_vl:
            return False
        seen.add(o)
        result.append(o)
        return True

    for o in base:
        add(o)
    added = []
    if s.target == 'SELECTED':
        for o in list(result):
            for ch in o.children_recursive:
                if ch.visible_get() and add(ch):
                    added.append(ch.name)
    for o in list(result):
        for m in o.modifiers:
            if m.type == 'ARMATURE' and m.object and add(m.object):
                added.append(m.object.name)
        p = o.parent
        while p is not None:
            if p.type == 'ARMATURE' and add(p):
                added.append(p.name)
            p = p.parent
    if added:
        rep.info(f'つながっているもの（子・骨格）を自動で加えました: {names_list(added)}')
    if not any(o.type in GEOMETRY for o in result):
        rep.error('書き出す形（メッシュ）がありません。', '「書き出すもの」の設定と、選んでいるものを確かめる。')
    return result


# ---------------------------------------------------------------------------
# 命名・材質などのチェック（元のオブジェクトを見るだけ）
# ---------------------------------------------------------------------------

def material_images(mat):
    found, stack, seen = [], [mat.node_tree] if mat and mat.node_tree else [], set()
    while stack:
        nt = stack.pop()
        if nt in seen:
            continue
        seen.add(nt)
        for n in nt.nodes:
            if n.type == 'TEX_IMAGE':
                found.append((n, n.image))
            elif n.type == 'GROUP' and n.node_tree:
                stack.append(n.node_tree)
    return found


def check_names(objs, s, rep):
    strict_bones = s.preset == 'SPARE_BODY'
    groups = {}

    def note(key, name):
        groups.setdefault(key, []).append(name)

    for o in objs:
        n = o.name
        if DUP_SUFFIX.search(n):
            note('obj_dup', n)
        elif DEFAULT_NAME.match(n):
            note('obj_default', n)
        if THREE_UNSAFE.search(n) or not n.isascii():
            note('obj_chars', n)
        if not side_style_ok(n):
            note('obj_side', n)
        if o.type == 'ARMATURE':
            for b in o.data.bones:
                if THREE_UNSAFE.search(b.name):
                    note('bone_chars', b.name)
                elif not b.name.isascii():
                    note('bone_ascii', b.name)
                if not side_style_ok(b.name):
                    note('bone_side', b.name)
                if DEFAULT_NAME.match(b.name):
                    note('bone_default', b.name)
        if o.type == 'MESH' and o.data.shape_keys:
            for kb in o.data.shape_keys.key_blocks[1:]:
                if DEFAULT_NAME.match(kb.name):
                    note('key_default', f'{o.name}:{kb.name}')
    mats = {sl.material for o in objs if o.type in GEOMETRY for sl in o.material_slots if sl.material}
    for m in sorted(mats, key=lambda m: m.name):
        if DUP_SUFFIX.search(m.name):
            note('mat_dup', m.name)
        elif DEFAULT_NAME.match(m.name):
            note('mat_default', m.name)
        if not m.name.isascii():
            note('mat_ascii', m.name)

    G = groups
    if 'bone_chars' in G:
        msg = f'名前に「.」「:」「/」や空白が入った骨が {len(G["bone_chars"])} 本あります: {names_list(G["bone_chars"])}'
        hint = ('three.js で読むと名前が書き換わり、名前で骨を探す仕組み（傀儡のモーションなど）と合わなくなる。'
                '骨を選んで F2 で、hand_l のように半角英数字と _ だけの名前にする（左右は末尾 _l / _r）。')
        (rep.error if strict_bones else rep.warn)(msg, hint)
    if 'bone_ascii' in G:
        rep.warn(f'半角英数字以外の名前の骨: {names_list(G["bone_ascii"])}', '骨の名前は半角英数字と _ にそろえる。')
    if 'bone_side' in G:
        rep.warn(f'左右の付け方が「末尾の _l / _r」でない骨: {names_list(G["bone_side"])}',
                 'このプロジェクトでは hand_l / hand_r の形。.L や Left は _l に直す。')
    if 'bone_default' in G:
        rep.warn(f'作ったときの名前のままの骨: {names_list(G["bone_default"])}', '役割がわかる名前を付ける（例: spine）。')
    if 'obj_dup' in G:
        rep.warn(f'複製したときの番号（.001 など）が付いたままのオブジェクト: {names_list(G["obj_dup"])}',
                 'アウトライナーでダブルクリックして名前を付け直す（例: body、hair_front）。')
    if 'obj_default' in G:
        rep.warn(f'作ったときの名前のままのオブジェクト: {names_list(G["obj_default"])}',
                 '何の部品かわかる名前にする（例: Cube → shoe_l）。')
    if 'obj_chars' in G:
        rep.warn(f'空白・記号・全角文字が入ったオブジェクト名: {names_list(G["obj_chars"])}',
                 'three.js で読むと名前が変わる。半角英数字と _ - だけにする。')
    if 'obj_side' in G:
        rep.warn(f'左右の付け方が「末尾の _l / _r」でないオブジェクト: {names_list(G["obj_side"])}', '例: shoe.L → shoe_l')
    if 'mat_dup' in G:
        rep.warn(f'番号（.001 など）が付いたままの材質: {names_list(G["mat_dup"])}',
                 '同じ材質が増えていないか確かめ、名前を付け直す（プロパティ > マテリアル）。')
    if 'mat_default' in G:
        rep.warn(f'作ったときの名前のままの材質: {names_list(G["mat_default"])}', '例: Material → skin')
    if 'mat_ascii' in G:
        rep.warn(f'半角英数字以外の材質名: {names_list(G["mat_ascii"])}', '半角英数字と _ にそろえる。')
    if 'key_default' in G:
        rep.warn(f'作ったときの名前のままのシェイプキー: {names_list(G["key_default"])}', '何を動かすキーかわかる名前にする（例: Chin Length）。')


def check_content(objs, rep):
    meshes = [o for o in objs if o.type == 'MESH']
    no_mat, no_uv, keys_mods, neg, loose_parent = [], [], [], [], []
    missing_img, empty_img, udim = set(), set(), set()
    arms = {o for o in objs if o.type == 'ARMATURE'}
    for o in objs:
        if o.matrix_world.to_3x3().determinant() < 0:
            neg.append(o.name)
    for o in meshes:
        mats = [sl.material for sl in o.material_slots if sl.material]
        if not mats:
            no_mat.append(o.name)
        uses_img = False
        for m in mats:
            for node, img in material_images(m):
                if img is None:
                    empty_img.add(m.name)
                    continue
                uses_img = True
                if img.source == 'TILED':
                    udim.add(img.name)
                elif img.source == 'FILE' and not img.packed_file:
                    path = bpy.path.abspath(img.filepath, library=img.library)
                    if not img.filepath or not os.path.exists(path):
                        missing_img.add(f'{img.name}（{img.filepath or "パスなし"}）')
        if uses_img and len(o.data.uv_layers) == 0:
            no_uv.append(o.name)
        if o.data.shape_keys and any(m.type != 'ARMATURE' and m.show_viewport for m in o.modifiers):
            keys_mods.append(o.name)
        if o.parent in arms and not any(m.type == 'ARMATURE' for m in o.modifiers) and o.parent_type != 'BONE':
            loose_parent.append(o.name)

    if missing_img:
        rep.error(f'画像ファイルが見つかりません: {names_list(sorted(missing_img), 4)}',
                  '画像を移動・改名していないか確かめる。ファイル > 外部データ > 不足ファイルを検索、'
                  'または ファイル > 外部データ > リソースをパック で .blend に入れる。')
    if udim:
        rep.error(f'UDIM（タイル画像）は GLB に入りません: {names_list(sorted(udim))}', '1枚の画像にまとめる。')
    if empty_img:
        rep.warn(f'画像が空の画像テクスチャノードがある材質: {names_list(sorted(empty_img))}', '画像を選ぶか、ノードを消す。')
    if no_mat:
        rep.warn(f'材質のないメッシュ（白く出ます）: {names_list(no_mat)}', 'プロパティ > マテリアル で「新規」を押して色を付ける。')
    if no_uv:
        rep.warn(f'画像を使っているのに UV がないメッシュ: {names_list(no_uv)}', '編集モードで U キー > スマートUV投影 など。')
    if keys_mods:
        rep.warn(f'シェイプキーとモディファイアの両方があるメッシュ: {names_list(keys_mods)}',
                 'GLB ではモディファイアが反映されないことがある。シェイプキーを作る前にモディファイアを適用しておく。')
    if loose_parent:
        rep.warn(f'骨格の子なのにスキン（アーマチュアモディファイア）がないメッシュ: {names_list(loose_parent)}',
                 '骨と一緒に動かすなら、メッシュ→骨格の順に選んで Ctrl+P > 自動のウェイトで。')
    if neg:
        rep.info(f'裏返し（マイナスの拡大）があったので直して書き出します: {names_list(neg)}')


# ---------------------------------------------------------------------------
# 複製して作業する（元は変えない）
# ---------------------------------------------------------------------------

class WorkCopies:
    """元のオブジェクトを複製して作業用コレクションに置く。複製は元と同じ名前（元は一時的に改名）。
    終わったら複製を消して名前を戻す（途中で失敗しても戻す）。"""

    def __init__(self, context, originals):
        self.context = context
        self.originals = list(originals)
        self.map = {}
        self.obj_names = []
        self.data_names = {}
        self.col = None
        self.garbage = []  # 作業中に入れ替えた複製のデータ

    def __enter__(self):
        self.col = bpy.data.collections.new('_glbx_work')
        self.context.scene.collection.children.link(self.col)
        for i, o in enumerate(self.originals):
            self.obj_names.append((o, o.name))
            o.name = f'_glbx_o{i}'
        for o in self.originals:
            if o.data is not None and o.data not in self.data_names:
                self.data_names[o.data] = o.data.name
        for j, d in enumerate(self.data_names):
            d.name = f'_glbx_d{j}'
        for o, name in self.obj_names:
            c = o.copy()
            if o.data is not None:
                c.data = o.data.copy()
                c.data.name = self.data_names[o.data]
            c.name = name
            self.col.objects.link(c)
            self.map[o] = c
        for o, c in self.map.items():
            if o.parent is not None:
                if o.parent in self.map:
                    c.parent = self.map[o.parent]  # 親を付け替えると逆行列が初期化されるので戻す
                    c.parent_type = o.parent_type
                    if o.parent_type == 'BONE':
                        c.parent_bone = o.parent_bone
                    c.matrix_parent_inverse = o.matrix_parent_inverse.copy()
                    c.matrix_basis = o.matrix_basis.copy()
                else:
                    c.parent = None
                    c.matrix_world = o.matrix_world.copy()
            for m in c.modifiers:
                if getattr(m, 'object', None) in self.map:
                    m.object = self.map[m.object]
            for con in c.constraints:
                if getattr(con, 'target', None) in self.map:
                    con.target = self.map[con.target]
            c.hide_viewport = False
            c.hide_select = False
            c.hide_set(False)
        self.context.view_layer.update()
        return self

    @property
    def copies(self):
        return list(self.map.values())

    def __exit__(self, *exc):
        datas = [c.data for c in self.map.values() if c.data is not None] + self.garbage
        if self.map:
            bpy.data.batch_remove(list(self.map.values()))
        if datas:  # 複製のデータは作業用なので、書き出しが参照を残していても消す
            bpy.data.batch_remove(list(set(datas)))
        for o, name in self.obj_names:
            o.name = name
        for d, name in self.data_names.items():
            d.name = name
        if self.col is not None:
            bpy.data.collections.remove(self.col)
        return False


def world_bbox(objs, depsgraph):
    lo = hi = None
    for o in objs:
        if o.type not in GEOMETRY:
            continue
        oe = o.evaluated_get(depsgraph)
        try:
            me = oe.to_mesh()
        except RuntimeError:
            continue
        try:
            n = len(me.vertices) if me else 0
            if n == 0:
                continue
            co = np.empty(n * 3, np.float64)
            me.vertices.foreach_get('co', co)
            co = co.reshape(-1, 3)
            M = np.array(oe.matrix_world)
            w = co @ M[:3, :3].T + M[:3, 3]
            a, b = w.min(0), w.max(0)
            lo = a if lo is None else np.minimum(lo, a)
            hi = b if hi is None else np.maximum(hi, b)
        finally:
            oe.to_mesh_clear()
    if lo is None:
        return None, None
    return Vector(lo), Vector(hi)


def decide_front(copies, s, rep):
    if s.front != 'AUTO':
        axis = s.front
        how = f'指定（{FRONT_NAME[axis]}）'
    else:
        L, R = [], []
        for c in copies:
            if c.type == 'ARMATURE':
                mw = c.matrix_world
                for b in c.data.bones:
                    sd = side_of(b.name)
                    if sd:
                        (L if sd == 'L' else R).append(mw @ b.head_local)
            elif c.type in GEOMETRY:
                sd = side_of(c.name)
                if sd:
                    (L if sd == 'L' else R).append(c.matrix_world @ (sum((Vector(v) for v in c.bound_box), Vector()) / 8))
        lv = None
        if L and R:
            lv = sum(L, Vector()) / len(L) - sum(R, Vector()) / len(R)
            lv.z = 0
        if lv is None or lv.length < 1e-6:
            rep.info('左右の名前（_l / _r など）が見つからないので、向きはそのまま（正面＝−Y）として書き出します。',
                     '向きが違うときは「そろえ方」の「正面の向き」で選ぶ。')
            return 0.0, '判定できず（そのまま）', 'NEG_Y'
        f = Vector((lv.y, -lv.x)).normalized()
        if abs(f.x) > abs(f.y):
            axis = 'POS_X' if f.x > 0 else 'NEG_X'
        else:
            axis = 'POS_Y' if f.y > 0 else 'NEG_Y'
        if max(abs(f.x), abs(f.y)) < 0.9:
            rep.warn('左右の位置から見ると、正面が斜めを向いています。', '体を正面（−Y）に向けてから書き出す（R Z 角度 で回す）。')
        how = f'自動（左右の名前から {FRONT_NAME[axis]} と判定）'
    angle = FRONT_ANGLE[axis]
    if axis != 'NEG_Y':
        rep.info(f'正面が {FRONT_NAME[axis]} を向いていたので、{abs(round(math.degrees(angle)))}度回して −Y（Blender の正面＝glTF の +Z）にそろえます。')
    return angle, how, axis


def apply_modifiers(context, work, rep):
    """複製のモディファイア（アーマチュア以外）を形に焼き込む。回転・拡大を形に入れる前にやらないと、
    ミラーの軸や厚み付けの厚さが変わってしまう。シェイプキーがあるメッシュはできない（check_content で注意を出す）"""
    vl = context.view_layer
    for c in work.copies:
        if c.type != 'MESH' or c.data.shape_keys:
            continue
        mods = [m for m in c.modifiers if m.type != 'ARMATURE']
        if not mods:
            continue
        arm_mods = [(m, m.show_viewport) for m in c.modifiers if m.type == 'ARMATURE']
        for m, _ in arm_mods:
            m.show_viewport = False
        vl.update()
        dg = context.evaluated_depsgraph_get()
        new = bpy.data.meshes.new_from_object(c.evaluated_get(dg), preserve_all_data_layers=True, depsgraph=dg)
        for m, v in arm_mods:
            m.show_viewport = v
        old = c.data
        name = old.name
        old.name = '_glbx_old'
        c.data = new
        new.name = name
        work.garbage.append(old)
        for m in mods:
            c.modifiers.remove(m)
    vl.update()


def bake_transforms(context, work, ground, rep):
    """回転と拡大を形（頂点・骨）に入れ、どのオブジェクトも平行移動だけにする。
    ground のときは形のあるものの位置も 0 にする（空のオブジェクトは位置を残す）。
    bpy.ops.object.transform_apply は親子（特に空の親）があるとずれることがあるので、行列で直接やる。"""
    vl = context.view_layer
    vl.update()
    copies = work.copies

    def depth(o):
        d, p = 0, o.parent
        while p is not None:
            d, p = d + 1, p.parent
        return d

    order = sorted(copies, key=depth)
    world = {c: c.matrix_world.copy() for c in copies}
    target = {}
    kept = []
    for c in order:
        W = world[c]
        if c.type in ('MESH', 'CURVE', 'SURFACE', 'ARMATURE'):
            T = Matrix.Identity(4) if ground else Matrix.Translation(W.to_translation())
            D = T.inverted_safe() @ W
            if c.type == 'MESH':
                c.data.transform(D, shape_keys=True)
                if D.to_3x3().determinant() < 0:
                    c.data.flip_normals()
            elif c.type == 'ARMATURE':
                c.data.transform(D)
            else:
                c.data.transform(D)
        elif c.type == 'EMPTY':
            T = Matrix.Translation(W.to_translation())
            sc = W.to_scale()
            c.empty_display_size *= (abs(sc.x) + abs(sc.y) + abs(sc.z)) / 3
        else:  # 文字・メタボールは形に入れられないので、そのまま
            T = W
            kept.append(c.name)
        target[c] = T
    vl.update()  # 骨の位置が変わったので、骨に付いた子の計算の前に更新
    for d in sorted({depth(c) for c in copies}):
        for c in order:
            if depth(c) == d:
                c.matrix_world = target[c]
        vl.update()
    if kept:
        rep.warn(f'回転・拡大を形に入れられない種類のオブジェクト（文字など）: {names_list(kept)}', 'メッシュに変換してから書き出す（オブジェクト > 変換 > メッシュ）。')


def normalize(context, work, s, rep):
    """複製に対して、向き・単位・大きさ・位置をそろえ、回転と拡大を適用する。結果の (lo, hi) と説明を返す。"""
    copies = work.copies
    vl = context.view_layer
    if not s.animations:
        zeroed = []
        for c in copies:
            if c.animation_data:
                c.animation_data_clear()
            if c.type == 'ARMATURE':
                c.data.pose_position = 'REST'
            if c.type == 'MESH' and c.data.shape_keys:
                key = c.data.shape_keys
                if key.animation_data:
                    key.animation_data_clear()
                for kb in key.key_blocks[1:]:
                    if abs(kb.value) > 1e-6:
                        zeroed.append(f'{c.name}:{kb.name}')
                    kb.value = 0.0
        if zeroed:
            rep.info(f'シェイプキーの値を 0 にして書き出します（元のファイルはそのまま）: {names_list(zeroed)}')
    vl.update()

    apply_modifiers(context, work, rep)
    angle, how, axis = decide_front(copies, s, rep)
    u = context.scene.unit_settings.scale_length
    if abs(u - 1.0) > 1e-9:
        rep.info(f'シーンの単位の倍率が {u:g} なので、メートルに直して書き出します。')
    else:
        u = 1.0
    roots = [c for c in copies if c.parent is None]
    M1 = Matrix.Scale(u, 4) @ Matrix.Rotation(angle, 4, 'Z')
    for r in roots:
        r.matrix_world = M1 @ r.matrix_world
    vl.update()
    lo, hi = world_bbox(copies, context.evaluated_depsgraph_get())
    if lo is None:
        rep.error('形のある頂点がありません。', '空のメッシュだけになっていないか確かめる。')
        return None, None, {}
    k = 1.0
    if s.fit_height:
        h = hi.z - lo.z
        if h < 1e-6:
            rep.error('高さが 0 なので高さを合わせられません。')
            return None, None, {}
        k = s.height / h
        rep.info(f'高さを {h:.3f} m から {s.height:.3f} m に合わせます（{k:.4g} 倍）。')
    ground = s.ground or s.preset == 'SPARE_BODY'
    t = Vector((0, 0, 0))
    if ground:
        mid = (lo + hi) / 2
        t = Vector((-mid.x * k, -mid.y * k, -lo.z * k))
    M2 = Matrix.Translation(t) @ Matrix.Scale(k, 4)
    for r in roots:
        r.matrix_world = M2 @ r.matrix_world
    vl.update()

    if s.animations and abs(u * k - 1) > 1e-6:
        rep.warn('アニメーションの移動量は、拡大縮小に合わせて変わりません。', '動きのある物は、単位と大きさを Blender 側で直してから書き出す。')
    bake_transforms(context, work, ground, rep)
    lo, hi = world_bbox(copies, context.evaluated_depsgraph_get())
    info = {
        'front': how,
        'unit': u,
        'scale': k,
        'ground': '足元（底の中心）を原点に、位置も 0 に' if ground else '位置はそのまま',
    }
    return lo, hi, info


def check_after(copies, lo, hi, s, rep):
    size = hi - lo
    height = size.z
    maxdim = max(size)
    if maxdim < 0.005:
        rep.warn(f'とても小さいです（いちばん長い所 {maxdim * 1000:.2f} mm）。',
                 '単位を確かめる。オブジェクトの拡大率が 0.01 などになっていないか。高さを合わせる機能も使える。')
    elif maxdim > 50:
        rep.warn(f'とても大きいです（いちばん長い所 {maxdim:.1f} m）。', '単位がセンチのまま 100 倍になっていないか確かめる。')

    if s.preset != 'SPARE_BODY':
        return
    if height < max(size.x, size.y):
        rep.error('体が寝ているようです（高さより幅か奥行きのほうが長い）。',
                  '頭が +Z（上）になるように立たせる。読み込み時の向きの設定（Y が上）が原因のことが多い。')
    if not (1.0 <= height <= 2.2):
        rep.warn(f'身長が {height:.3f} m で、人の範囲（1.0〜2.2 m）から外れています。', '単位を確かめるか、「高さを合わせる」を使う。')
    arms = [c for c in copies if c.type == 'ARMATURE']
    if len(arms) != 1:
        rep.error(f'骨格（アーマチュア）は1つにしてください（今は {len(arms)} 個）。', '体の骨格だけを書き出す。')
        return
    arm = arms[0]
    bones = {b.name: b for b in arm.data.bones}
    missing = [n for n in SPARE_BODY_BONES if n not in bones]
    extra = [n for n in bones if n not in SPARE_BODY_BONES]
    wrong = []
    for n, p in SPARE_BODY_BONES.items():
        b = bones.get(n)
        if b is None:
            continue
        actual = b.parent.name if b.parent else None
        if actual != p:
            wrong.append(f'{n} の親が {actual or "なし"}（正しくは {p or "なし"}）')
    if missing:
        rep.error(f'規格の骨が {len(missing)} 本足りません: {names_list(missing, 8)}',
                  '名前は小文字と _ で、左右は末尾 _l / _r（例: upperarm_l、thumb_cmc_r）。')
    if wrong:
        rep.error(f'骨の親子が規格と違います: {names_list(wrong, 4)}', '編集モードで骨を選び、プロパティ > ボーン > 関係 の「親」を直す。')
    if extra:
        rep.warn(f'規格にない骨（スペアボディ・傀儡では使われません）: {names_list(extra)}')
    left = [arm.matrix_world @ bones[n].head_local for n in bones if n.endswith('_l') and n in SPARE_BODY_BONES]
    if left and sum(v.x for v in left) / len(left) < 0:
        rep.error('左の骨（_l）が −X 側にあります（左右が逆か、正面の向きの指定が違う）。', '「正面の向き」を「自動」にしてやり直す。')
    skinned = [c for c in copies if c.type == 'MESH' and any(m.type == 'ARMATURE' and m.object == arm for m in c.modifiers)]
    if not skinned:
        rep.error('骨格で動くメッシュがありません（アーマチュアモディファイアがない）。', 'メッシュ→骨格の順に選んで Ctrl+P > 自動のウェイトで。')


def gather_facts(copies, lo, hi, info, rep):
    dg = bpy.context.evaluated_depsgraph_get()
    verts = tris = 0
    for c in copies:
        if c.type not in GEOMETRY:
            continue
        oe = c.evaluated_get(dg)
        try:
            me = oe.to_mesh()
        except RuntimeError:
            continue
        if me:
            verts += len(me.vertices)
            n = len(me.polygons)
            if n:
                lt = np.empty(n, np.int64)
                me.polygons.foreach_get('loop_total', lt)
                tris += int(lt.sum() - 2 * n)
        oe.to_mesh_clear()
    mats = {sl.material for c in copies if c.type == 'MESH' for sl in c.material_slots if sl.material}
    imgs = {img for m in mats for _, img in material_images(m) if img}
    keys = {kb.name for c in copies if c.type == 'MESH' and c.data.shape_keys for kb in c.data.shape_keys.key_blocks[1:]}
    bones = sum(len(c.data.bones) for c in copies if c.type == 'ARMATURE')
    kinds = {}
    for c in copies:
        kinds[c.type] = kinds.get(c.type, 0) + 1
    kind_txt = '・'.join(f'{KIND_LABEL.get(k, k)} {v}' for k, v in kinds.items())
    size = hi - lo
    rep.facts += [
        ('大きさ', f'高さ {size.z:.3f} m／幅 {size.x:.3f} m／奥行き {size.y:.3f} m（底 {lo.z:+.3f}、中心 X {(lo.x + hi.x) / 2:+.3f} Y {(lo.y + hi.y) / 2:+.3f}）'),
        ('中身', f'オブジェクト {len(copies)}（{kind_txt}）、頂点 {verts:,}、三角形 {tris:,}、骨 {bones}、シェイプキー {len(keys)}、材質 {len(mats)}、画像 {len(imgs)}'),
        ('向き', info.get('front', '')),
        ('位置', info.get('ground', '')),
        ('倍率', f'単位 {info.get("unit", 1):g} × 高さ合わせ {info.get("scale", 1):.4g}'),
    ]
    if tris > 300_000:
        rep.warn(f'三角形が {tris:,} 個あり、ブラウザでは重いかもしれません。', 'デシメートモディファイアなどで減らす。')
    return {'size': [size.x, size.y, size.z], 'lo': list(lo), 'hi': list(hi), 'tris': tris, 'verts': verts, 'bones': bones}


# ---------------------------------------------------------------------------
# 書き出し
# ---------------------------------------------------------------------------

def export_glb(context, copies, path, s):
    vl = context.view_layer
    for o in vl.objects:
        if o.select_get():
            o.select_set(False)
    for c in copies:
        c.select_set(True)
    vl.objects.active = copies[0]
    want = dict(
        filepath=path, export_format='GLB',
        use_selection=True, use_visible=False, use_renderable=False,
        use_active_collection=False, use_active_scene=True,
        export_yup=True, export_apply=True,
        export_texcoords=True, export_normals=True, export_tangents=False,
        export_materials='EXPORT', export_image_format='AUTO',
        export_vertex_color='MATERIAL', export_active_vertex_color_when_no_material=False,
        export_cameras=False, export_lights=False, export_extras=True,
        export_skins=True, export_def_bones=False, export_rest_position_armature=True,
        export_all_influences=False, export_influence_nb=4,
        export_hierarchy_flatten_bones=False, export_leaf_bone=False,
        export_morph=True, export_morph_normal=True,
        export_animations=bool(s.animations),
        export_draco_mesh_compression_enable=False,
        will_save_settings=False,
    )
    props = bpy.ops.export_scene.gltf.get_rna_type().properties
    kwargs = {k: v for k, v in want.items() if k in props}
    res = bpy.ops.export_scene.gltf(**kwargs)
    return 'FINISHED' in res


def read_glb_json(path):
    with open(path, 'rb') as f:
        b = f.read()
    if b[:4] != b'glTF':
        raise ValueError('GLB ではありません')
    jl = struct.unpack('<I', b[12:16])[0]
    return json.loads(b[20:20 + jl])


def verify_glb(path, s, rep):
    try:
        j = read_glb_json(path)
    except Exception as e:  # noqa: BLE001
        rep.error(f'書き出した GLB が読めません: {e}')
        return
    nodes = j.get('nodes', [])
    skins = j.get('skins', [])
    meshes = j.get('meshes', [])
    morphs = sum(len(p.get('targets', [])) > 0 for m in meshes for p in m.get('primitives', []))
    bad = [n.get('name', '') for n in nodes if n.get('name', '').startswith('_glbx')]
    if bad:
        rep.error(f'作業用の名前が GLB に残りました: {names_list(bad)}（ツールの不具合）')
    joints = [len(sk.get('joints', [])) for sk in skins]
    rep.facts.append(('GLBの中身', f'ノード {len(nodes)}・メッシュ {len(meshes)}・スキン {len(skins)}（骨 {"/".join(map(str, joints)) or 0}）・'
                             f'シェイプキー付きの面 {morphs}・材質 {len(j.get("materials", []))}・画像 {len(j.get("images", []))}'))
    if s.preset == 'SPARE_BODY' and 59 not in joints:
        rep.error(f'GLB のスキンの骨が 59 本ではありません（{joints}）。')


# ---------------------------------------------------------------------------
# 回転サムネイル（書き出した GLB を読み直して撮る）
# ---------------------------------------------------------------------------

DATA_KINDS = ('objects', 'meshes', 'materials', 'images', 'textures', 'armatures', 'actions',
              'cameras', 'lights', 'worlds', 'node_groups', 'collections', 'curves')


def _even(x):
    return max(16, int(round(x / 2)) * 2)


def render_turntable(context, glb_path, base, s, rep, expect):
    snap = {k: set(getattr(bpy.data, k)) for k in DATA_KINDS}
    scenes_before = set(bpy.data.scenes)
    sc = bpy.data.scenes.new('_glbx_preview')
    tmpdir = tempfile.mkdtemp(prefix='glbx_')
    try:
        # 読み込みはシーンの単位の倍率を掛けてしまうので、その間だけ 1 にする
        us = context.scene.unit_settings
        old_unit = us.scale_length
        try:
            us.scale_length = 1.0
            bpy.ops.import_scene.gltf(filepath=glb_path)
        finally:
            us.scale_length = old_unit
        new_objs = []
        for o in [o for o in bpy.data.objects if o not in snap['objects']]:
            helper = any(c.name.startswith('glTF_not_exported') for c in o.users_collection)  # 骨の表示用の形
            for c in list(o.users_collection):
                c.objects.unlink(o)
            if not helper:
                sc.collection.objects.link(o)
                new_objs.append(o)
        vl = sc.view_layers[0]
        vl.update()
        lo, hi = world_bbox(new_objs, vl.depsgraph)
        if lo is None:
            rep.error('書き出した GLB を読み直すと、形がありませんでした。')
            return
        # 読み直した大きさが書き出す前と同じか
        size = hi - lo
        ex = Vector(expect['size'])
        tol = max(1e-4, 2e-3 * max(ex))
        if (size - ex).length > tol or (lo - Vector(expect['lo'])).length > tol:
            rep.warn(f'読み直した大きさ・位置が書き出す前と違います（前 {ex.z:.4f} m・後 {size.z:.4f} m）。',
                     '骨の拡大や、適用できないモディファイアが原因のことがある。サムネイルで形を確かめる。')
        else:
            rep.facts.append(('読み直し', f'一致（高さ {size.z:.3f} m、底 {lo.z:+.4f}）'))

        center = (lo + hi) / 2
        diag = math.hypot(size.x, size.y)
        elev = math.radians(10)
        S = max(64, int(s.thumb_size))
        if size.z > diag * 1.3:
            W, H = _even(S * 0.75), _even(S)
        elif diag > size.z * 1.3:
            W, H = _even(S), _even(S * 0.75)
        else:
            W, H = _even(S), _even(S)
        a = W / H
        hw = diag / 2
        hh = (size.z * math.cos(elev) + diag * math.sin(elev)) / 2
        ortho = (max(2 * hw, 2 * hh * a) if W >= H else max(2 * hh, 2 * hw / a)) * 1.12
        dist = max(size) * 3 + 1.0

        pivot = bpy.data.objects.new('_glbx_pivot', None)
        sc.collection.objects.link(pivot)
        pivot.location = center
        cam_data = bpy.data.cameras.new('_glbx_cam')
        cam_data.type = 'ORTHO'
        cam_data.ortho_scale = max(ortho, 1e-4)
        cam_data.clip_start = 0.001
        cam_data.clip_end = dist * 4
        cam = bpy.data.objects.new('_glbx_cam', cam_data)
        sc.collection.objects.link(cam)
        cam.parent = pivot
        cam.location = (0, -dist * math.cos(elev), dist * math.sin(elev))
        cam.rotation_euler = (-Vector(cam.location)).to_track_quat('-Z', 'Y').to_euler()
        sc.camera = cam

        world = bpy.data.worlds.new('_glbx_world')
        sc.world = world
        r = sc.render
        r.resolution_x, r.resolution_y, r.resolution_percentage = W, H, 100
        r.film_transparent = False
        r.image_settings.file_format = 'PNG'
        r.image_settings.color_mode = 'RGB'
        try:
            sc.view_settings.view_transform = 'Standard'
        except TypeError:
            pass
        if s.thumb_look == 'SHAPE':
            r.engine = 'BLENDER_WORKBENCH'
            world.color = (0.20, 0.21, 0.23)
            sh = sc.display.shading
            sh.light = 'STUDIO'
            sh.color_type = 'SINGLE'
            sh.single_color = (0.78, 0.76, 0.72)
            sh.show_cavity = True
            sh.show_specular_highlight = True
            sc.display.render_aa = '8'
        else:
            r.engine = 'BLENDER_EEVEE'
            if hasattr(sc.eevee, 'taa_render_samples'):
                sc.eevee.taa_render_samples = 16
            world.color = (0.3, 0.3, 0.32)
            nt = world.node_tree
            bg = nt.nodes.get('Background') if nt else None
            if bg:
                bg.inputs['Color'].default_value = (0.32, 0.32, 0.34, 1)
                bg.inputs['Strength'].default_value = 1.0
            sun_data = bpy.data.lights.new('_glbx_sun', 'SUN')
            sun_data.energy = 3.0
            sun = bpy.data.objects.new('_glbx_sun', sun_data)
            sc.collection.objects.link(sun)
            sun.parent = cam  # カメラと一緒に回るので、どの向きも同じ明るさ
            sun.rotation_euler = (math.radians(-35), math.radians(-30), 0)

        n = max(1, int(s.thumb_count))
        frames = []
        for i in range(n):
            pivot.rotation_euler = (0, 0, 2 * math.pi * i / n)
            fp = os.path.join(tmpdir, f'f{i:02d}.png')
            r.filepath = fp
            bpy.ops.render.render(write_still=True, scene=sc.name)
            frames.append(fp)

        shutil.copyfile(frames[0], base + '_thumb.png')
        rep.paths['正面の画像'] = base + '_thumb.png'
        cols = n if n <= 4 else (4 if n <= 8 else 6)
        rows = math.ceil(n / cols)
        sheet = np.zeros((rows * H, cols * W, 4), np.float32)
        for i, fp in enumerate(frames):
            img = bpy.data.images.load(fp, check_existing=False)
            px = np.empty(W * H * 4, np.float32)
            img.pixels.foreach_get(px)
            bpy.data.images.remove(img)
            px = px.reshape(H, W, 4)
            if i == 0:
                sheet[:, :] = px[2, 2]
            rr, cc = divmod(i, cols)
            y0 = (rows - 1 - rr) * H  # Blender の画像は下の行から
            sheet[y0:y0 + H, cc * W:(cc + 1) * W] = px
        out = bpy.data.images.new('_glbx_sheet', cols * W, rows * H, alpha=False)
        out.pixels.foreach_set(sheet.ravel())
        out.filepath_raw = base + '_turntable.png'
        out.file_format = 'PNG'
        out.save()
        bpy.data.images.remove(out)
        rep.paths['回転サムネイル'] = base + '_turntable.png'
        rep.facts.append(('サムネイル', f'{n}方向（左上が正面、そこから {360 // n}度ずつ、モデルの左側→背中→右側の順）{W}×{H}px'))

        if s.thumb_video:
            frames_n = 72
            pivot.rotation_euler = (0, 0, 0)
            fc = pivot.driver_add('rotation_euler', 2)
            fc.driver.type = 'SCRIPTED'
            fc.driver.expression = f'(frame - 1) * 2 * pi / {frames_n}'
            sc.frame_start, sc.frame_end = 1, frames_n
            r.fps = 24
            im = r.image_settings
            if hasattr(im, 'media_type'):
                im.media_type = 'VIDEO'
            im.file_format = 'FFMPEG'
            r.ffmpeg.format = 'MPEG4'
            r.ffmpeg.codec = 'H264'
            try:
                r.ffmpeg.constant_rate_factor = 'HIGH'
            except TypeError:
                pass
            r.filepath = os.path.join(tmpdir, 'turn_')
            bpy.ops.render.render(animation=True, scene=sc.name)
            made = [f for f in os.listdir(tmpdir) if f.startswith('turn_') and f.lower().endswith('.mp4')]
            if made:
                shutil.move(os.path.join(tmpdir, made[0]), base + '_turntable.mp4')
                rep.paths['回転動画'] = base + '_turntable.mp4'
            else:
                rep.warn('回転動画を作れませんでした。', 'この Blender で動画（FFmpeg）の書き出しが使えるか確かめる。')
    finally:
        for scn in list(bpy.data.scenes):
            if scn not in scenes_before:
                bpy.data.scenes.remove(scn)
        for k in DATA_KINDS:
            coll = getattr(bpy.data, k)
            new = [d for d in coll if d not in snap[k]]
            if new:
                try:
                    bpy.data.batch_remove(new)
                except Exception:  # noqa: BLE001
                    for d in new:
                        try:
                            coll.remove(d)
                        except Exception:  # noqa: BLE001
                            pass
        shutil.rmtree(tmpdir, ignore_errors=True)


# ---------------------------------------------------------------------------
# 全体の流れ
# ---------------------------------------------------------------------------

def resolve_output(context, s, rep, create=True):
    name = s.file_name.strip()
    if name:
        if name.lower().endswith('.glb'):
            name = name[:-4]
        if not FILE_NAME_OK.match(name):
            rep.error(f'ファイル名「{name}」に使えない文字があります。', '半角英数字と - _ だけにする（例: body_standard）。')
            return None
    else:
        stem = os.path.splitext(os.path.basename(bpy.data.filepath))[0] if bpy.data.filepath else ''
        name = re.sub(r'[^A-Za-z0-9_\-]+', '_', stem).strip('_') or 'model'
    d = s.out_dir.strip() or '//export/'
    if d.startswith('//') and not bpy.data.filepath:
        rep.error('.blend がまだ保存されていないので、書き出し先が決まりません。', '先に ファイル > 保存 をするか、「書き出し先」でフォルダを選ぶ。')
        return None
    d = os.path.abspath(bpy.path.abspath(d))
    if not create:
        return os.path.join(d, name)
    try:
        os.makedirs(d, exist_ok=True)
    except OSError as e:
        rep.error(f'書き出し先のフォルダを作れません: {d}（{e}）')
        return None
    return os.path.join(d, name)


def preview_output(s):
    name = s.file_name.strip() or (re.sub(r'[^A-Za-z0-9_\-]+', '_', os.path.splitext(os.path.basename(bpy.data.filepath))[0]).strip('_')
                                   if bpy.data.filepath else '') or 'model'
    if name.lower().endswith('.glb'):
        name = name[:-4]
    return os.path.join(s.out_dir.strip() or '//export/', name + '.glb')


class SceneState:
    """モード・選択・アクティブを覚えておき、最後に戻す"""

    def __init__(self, context):
        self.context = context

    def __enter__(self):
        vl = self.context.view_layer
        self.active = vl.objects.active
        self.mode = self.active.mode if self.active else 'OBJECT'
        if self.active and self.mode != 'OBJECT':
            bpy.ops.object.mode_set(mode='OBJECT')
        self.selected = [o for o in vl.objects if o.select_get()]
        return self

    def __exit__(self, *exc):
        vl = self.context.view_layer
        try:
            vl.update()
            for o in vl.objects:
                if o is not None and o.select_get():
                    o.select_set(False)
            for o in self.selected:
                try:
                    o.select_set(True)
                except (ReferenceError, RuntimeError):
                    pass
            vl.objects.active = self.active
            if self.active and self.mode != 'OBJECT':
                bpy.ops.object.mode_set(mode=self.mode)
        except Exception:  # noqa: BLE001
            traceback.print_exc()
        return False


def run(context, export=True):
    s = context.scene.glbx
    rep = Report()
    if np is None:
        rep.error('numpy が読み込めません（Blender 同梱のはず）。')
        return rep
    try:
        with SceneState(context):
            objs = collect_objects(context, s, rep)
            if not objs or rep.errors:
                return rep
            check_names(objs, s, rep)
            check_content(objs, rep)
            base = resolve_output(context, s, rep, create=export)
            expect = None
            with WorkCopies(context, objs) as work:
                lo, hi, info = normalize(context, work, s, rep)
                if lo is None:
                    return rep
                check_after(work.copies, lo, hi, s, rep)
                expect = gather_facts(work.copies, lo, hi, info, rep)
                rep.info('回転・拡大の適用は複製で行いました。元のオブジェクトは変えていません。')
                if export and base and not rep.errors:
                    glb = base + '.glb'
                    if not export_glb(context, work.copies, glb, s):
                        rep.error('GLB の書き出しに失敗しました。', 'Blender のシステムコンソールのメッセージを見る。')
                        return rep
                    rep.exported = True
                    rep.paths['GLB'] = glb
            if rep.exported:
                glb = rep.paths['GLB']
                verify_glb(glb, s, rep)
                rep.facts.insert(0, ('ファイル', f'{os.path.basename(glb)}（{os.path.getsize(glb) / 1024 / 1024:.2f} MB）'))
                if s.thumbs:
                    render_turntable(context, glb, base, s, rep, expect)
                write_report(base + '_report.txt', s, rep)
    except Exception as e:  # noqa: BLE001
        traceback.print_exc()
        rep.error(f'予期しないエラーで止まりました: {e}', 'システムコンソールの詳細を添えて相談する。元のファイルは戻してあります。')
    return rep


def write_report(path, s, rep):
    preset = dict((k, v) for k, v, _ in PRESET_ITEMS)[s.preset]
    lines = [
        'GLB書き出しレポート',
        f'日時: {datetime.datetime.now():%Y-%m-%d %H:%M:%S}',
        f'元ファイル: {bpy.data.filepath or "（未保存）"}',
        f'規格: {preset}',
        f'Blender: {bpy.app.version_string}　ツール: {".".join(map(str, bl_info["version"]))}',
        '',
    ]
    rep.paths['レポート'] = path
    lines.append(rep.text())
    with open(path, 'w', encoding='utf-8') as f:
        f.write('\n'.join(lines) + '\n')


# ---------------------------------------------------------------------------
# 画面（サイドバー）
# ---------------------------------------------------------------------------

class GLBX_Props(bpy.types.PropertyGroup):
    preset: EnumProperty(name='規格', items=PRESET_ITEMS, default='GENERIC')
    target: EnumProperty(name='書き出すもの', items=TARGET_ITEMS, default='SELECTED')
    file_name: StringProperty(name='ファイル名', default='', description='空なら .blend の名前。半角英数字と - _')
    out_dir: StringProperty(name='書き出し先', default='//export/', subtype='DIR_PATH',
                            description='// で始まると .blend と同じ場所から数える')
    front: EnumProperty(name='正面の向き', items=FRONT_ITEMS, default='AUTO',
                        description='モデルの顔（正面）が今どちらを向いているか。−Y（glTF の +Z）にそろえて書き出す')
    ground: BoolProperty(name='足元を原点にそろえる', default=True,
                         description='底の中心を原点（0,0,0）に置き、オブジェクトの位置も 0 にする。空のオブジェクトは位置を残す')
    fit_height: BoolProperty(name='高さを合わせる', default=False, description='全体の高さを指定の値に拡大縮小する')
    height: FloatProperty(name='高さ', default=1.6, min=0.001, soft_max=10, unit='LENGTH', precision=3)
    animations: BoolProperty(name='アニメーションも書き出す', default=False,
                             description='オフなら立ち姿（レストポーズ）で、シェイプキーは 0 で書き出す')
    thumbs: BoolProperty(name='回転サムネイルを作る', default=True, description='書き出した GLB を読み直して、周りから撮る')
    thumb_look: EnumProperty(name='見え方', items=LOOK_ITEMS, default='SHAPE')
    thumb_count: IntProperty(name='枚数', default=8, min=4, max=24)
    thumb_size: IntProperty(name='大きさ', default=384, min=128, max=1024, subtype='PIXEL')
    thumb_video: BoolProperty(name='回転動画（MP4）も作る', default=False, description='3秒で1回転する動画')
    tutorial: BoolProperty(name='チュートリアルモード（はじめての人向け）', default=False,
                           description='手順を1つずつ案内し、各設定の意味を説明する')
    tut_step: IntProperty(name='手順', default=0, min=0)
    tut_terms: BoolProperty(name='ことばの説明を見る', default=False)


class GLBX_OT_export(bpy.types.Operator):
    bl_idname = 'glbx.export'
    bl_label = 'チェックして書き出す'
    bl_description = '命名チェック → 向きと大きさをそろえる → GLB 書き出し → 回転サムネイル、をまとめて行う。エラーがあれば書き出さない'

    def execute(self, context):
        rep = run(context, export=True)
        LAST['report'] = rep
        LAST['time'] = f'{datetime.datetime.now():%H:%M:%S}'
        print(rep.text())
        if rep.exported:
            self.report({'INFO'}, f'書き出しました: {rep.paths.get("GLB")}')
            return {'FINISHED'}
        self.report({'ERROR'}, f'エラーが {rep.errors} 件あるので書き出していません。サイドバーの結果を見てください')
        return {'CANCELLED'}


class GLBX_OT_check(bpy.types.Operator):
    bl_idname = 'glbx.check'
    bl_label = 'チェックだけ'
    bl_description = '書き出さずに、命名・向き・大きさなどを確かめる'

    def execute(self, context):
        rep = run(context, export=False)
        LAST['report'] = rep
        LAST['time'] = f'{datetime.datetime.now():%H:%M:%S}'
        print(rep.text())
        self.report({'WARNING'} if rep.errors else {'INFO'}, rep.summary())
        return {'FINISHED'}


class GLBX_OT_open_folder(bpy.types.Operator):
    bl_idname = 'glbx.open_folder'
    bl_label = 'フォルダを開く'
    bl_description = '書き出したフォルダを Finder などで開く'

    def execute(self, context):
        rep = LAST.get('report')
        p = rep.paths.get('GLB') if rep else None
        if p:
            bpy.ops.wm.path_open(filepath=os.path.dirname(p))
        return {'FINISHED'}


class GLBX_OT_open_file(bpy.types.Operator):
    bl_idname = 'glbx.open_file'
    bl_label = '開く'
    bl_description = 'ファイルを開く'
    path: StringProperty()

    def execute(self, context):
        if self.path and os.path.exists(self.path):
            bpy.ops.wm.path_open(filepath=self.path)
        return {'FINISHED'}


def wrap(text, region_width):
    scale = bpy.context.preferences.view.ui_scale
    width = max(12, int((region_width - 50) / (7.0 * scale)))
    lines, cur, w = [], '', 0
    for ch in text:
        cw = 2 if ord(ch) > 0x2E7F else 1
        if w + cw > width and cur:
            lines.append(cur)
            cur, w = '', 0
        cur += ch
        w += cw
    if cur:
        lines.append(cur)
    return lines


# ---------------------------------------------------------------------------
# チュートリアルモード（はじめての人向けの案内と説明）
# ---------------------------------------------------------------------------

HELP_FIELDS = {
    'preset': '何に使うモデルかを選びます。服・小物・髪などは「一般」。スペアボディや傀儡で動かす体は「スペアボディの体」（骨の名前まで細かく確かめます）。',
    'target': '「選択中のもの」はクリックで選んだものだけ（骨格や子は自動で付いてきます）。迷ったら「見えているもの全部」。',
    'file': 'ファイル名は空のままでよく、.blend と同じ名前になります。付けるなら半角英数字と - _ だけ。書き出し先の // は「.blend と同じ場所」という意味です。',
    'buttons': '「チェックだけ」は書き出さずに問題を探します。まずこちらで確かめ、エラーが 0 になったら「チェックして書き出す」。',
    'front': 'モデルの顔が今どちらを向いているか。ふつうは「自動」のままで大丈夫。サムネイルで後ろ向きに写ったときだけ選び直します。',
    'align': '「足元を原点に」は、床の真ん中に立たせる設定（オンのままでよい）。「高さを合わせる」は大きさを決まった高さにしたいときだけ。アニメーションは動きを付けたときだけオン。',
    'thumbs': '書き出したファイルを読み直して、周りから写真を撮ります。「形を見る」は速く、「色・材質も見る」は色まで確かめられます。',
}

TERMS = [
    ('GLB', 'ウェブやアプリで使う3Dファイルの形式。形・色・骨・動きを1つのファイルにまとめたもの。'),
    ('オブジェクト', 'アウトライナー（右上の一覧）に並ぶ1つ1つの物。名前はダブルクリックで変えられる。'),
    ('メッシュ', '点（頂点）と面でできた形そのもの。'),
    ('材質（マテリアル）', '色や質感の設定。プロパティ（右下）の赤い球のタブ。'),
    ('骨格（アーマチュア）と骨', '体を動かすための骨組み。骨の名前で「どこを曲げるか」を決めるので、名前の規則が大事。'),
    ('スキン・ウェイト', 'メッシュがどの骨に付いて動くかの設定。'),
    ('シェイプキー', '形の変化（あごを細く、など）を保存したもの。スライダーで混ぜられる。'),
    ('モディファイア', '形に後から効く加工（左右対称のミラー、厚み付けなど）。スパナのタブ。'),
    ('原点', '座標の (0,0,0)。このツールでは足元の真ん中を原点にそろえる。'),
    ('−Y・+Z などの向き', 'Blender は上が +Z、正面（フロントビュー＝テンキー1から見える面）が −Y。three.js では上が +Y、正面が +Z になる。'),
    ('レストポーズ', '骨を曲げていない、基本の立ち姿。'),
    ('UV', '画像を形に貼るときの「展開図」。画像を使うなら必要。'),
]


def _step_status_saved(context, s):
    return (bool(bpy.data.filepath), f'保存済み: {os.path.basename(bpy.data.filepath)}' if bpy.data.filepath else 'まだ保存されていません')


def _step_status_target(context, s):
    vl = context.view_layer
    if s.target == 'SELECTED':
        objs = [o for o in context.selected_objects if o.type in EXPORTABLE]
    elif s.target == 'VISIBLE':
        objs = [o for o in vl.objects if o.visible_get() and o.type in EXPORTABLE]
    else:
        objs = [o for o in vl.active_layer_collection.collection.all_objects if o.type in EXPORTABLE]
    n = len(objs)
    return (n > 0, f'今の設定で書き出すもの: {n} 個' + (f'（{names_list([o.name for o in objs], 3)}）' if n else ''))


def _step_status_check(context, s):
    rep = LAST.get('report')
    if rep is None:
        return (False, 'まだチェックしていません')
    return (rep.errors == 0, f'前回: エラー {rep.errors}・注意 {rep.count("WARN")}' + ('（下の「結果」を見て直す）' if rep.errors else ''))


def _step_status_export(context, s):
    rep = LAST.get('report')
    ok = bool(rep and rep.exported)
    return (ok, f'書き出しました: {os.path.basename(rep.paths["GLB"])}' if ok else 'まだ書き出していません')


TUTORIAL = [
    dict(title='はじめに',
         body='このツールは、Blender のモデルを毎回同じ決まりで GLB ファイルにします。'
              '名前の確認・向きと大きさの調整・書き出し・確認用の写真を、ボタン1つでまとめて行います。'
              '元の .blend の中身は変えないので、何度押しても大丈夫です。'
              '練習したいときは下のボタンで練習用の猿の頭を置けます（わざと名前を直していないので、注意が出ます）。',
         action=('glbx.practice', '練習用のモデルを置く', 'MONKEY')),
    dict(title='.blend を保存する',
         body='書き出したファイルは .blend の隣の「export」フォルダに入ります。そのため先に保存が必要です。'
              '上のメニューの ファイル > 名前を付けて保存（Shift+Ctrl+S）。名前は半角英数字がおすすめ（例: hat_red.blend）。',
         status=_step_status_saved, action=('wm.save_mainfile', '保存する', 'FILE_TICK')),
    dict(title='規格を選ぶ',
         body=HELP_FIELDS['preset'],
         field='preset'),
    dict(title='書き出すものを選ぶ',
         body=HELP_FIELDS['target'] + ' 3Dビューで物をクリックすると選べます（複数は Shift+クリック、全部は A キー）。',
         field='target', status=_step_status_target),
    dict(title='向きを見ておく',
         body='下のボタンでフロントビュー（正面から見た画面）にします。顔や前側がこちらを向いていれば、そのままで大丈夫。'
              '後ろや横を向いていても、名前に _l / _r（左右）があればツールが自動で回します。',
         action=('view3d.view_axis', 'フロントビューにする', 'VIEW_CAMERA'), action_props={'type': 'FRONT'}),
    dict(title='チェックだけしてみる',
         body='書き出さずに問題を探します。結果はこのタブの下の「結果」に出ます。'
              '赤い「エラー」は直さないと書き出せません。黄色い「注意」は書き出せますが、直すとよい所です。'
              'それぞれに「なおし方」が書いてあります。直したらもう一度押します。',
         status=_step_status_check, action=('glbx.check', 'チェックだけ', 'VIEWZOOM')),
    dict(title='書き出す',
         body='エラーが 0 になったら書き出します。GLB・回転サムネイル・正面の画像・レポートができます。',
         status=_step_status_export, action=('glbx.export', 'チェックして書き出す', 'EXPORT')),
    dict(title='できあがりを確かめる',
         body='回転サムネイルを開いて、形が崩れていないか、左上の1枚目が正面（顔）か、を見ます。'
              'レポートには高さ（メートル）や頂点の数が書いてあります。大きさがおかしければ単位を疑います。'
              'これで終わりです。次からは「チェックして書き出す」を押すだけです。',
         status=_step_status_export, open_result=True),
]


def explain(layout, s, text, width):
    if not s.tutorial:
        return
    col = layout.column(align=True)
    for i, line in enumerate(wrap(text, width)):
        col.label(text=line, icon='INFO' if i == 0 else 'BLANK1')


def draw_tutorial(lay, context, s):
    w = context.region.width
    n = len(TUTORIAL)
    i = min(s.tut_step, n - 1)
    st = TUTORIAL[i]
    box = lay.box()
    head = box.row()
    head.label(text=f'手順 {i + 1}/{n}　{st["title"]}', icon='HELP')
    col = box.column(align=True)
    for line in wrap(st['body'], w - 20):
        col.label(text=line)
    if 'status' in st:
        good, msg = st['status'](context, s)
        for j, line in enumerate(wrap(msg, w - 20)):
            col.label(text=line, icon=('CHECKMARK' if good else 'RADIOBUT_OFF') if j == 0 else 'BLANK1')
    if 'field' in st:
        box.prop(s, st['field'], text='')
    if 'action' in st:
        idname, label, icon = st['action']
        row = box.row()
        row.scale_y = 1.4
        op = row.operator(idname, text=label, icon=icon)
        for k, v in st.get('action_props', {}).items():
            setattr(op, k, v)
    if st.get('open_result'):
        rep = LAST.get('report')
        if rep and rep.paths.get('回転サムネイル'):
            op = box.operator('glbx.open_file', text='回転サムネイルを開く', icon='IMAGE_DATA')
            op.path = rep.paths['回転サムネイル']
        if rep and rep.paths.get('レポート'):
            op = box.operator('glbx.open_file', text='レポートを開く', icon='TEXT')
            op.path = rep.paths['レポート']
    nav = box.row(align=True)
    sub = nav.row(align=True)
    sub.enabled = i > 0
    sub.operator('glbx.tut_step', text='戻る', icon='TRIA_LEFT').delta = -1
    sub = nav.row(align=True)
    sub.enabled = i < n - 1
    sub.operator('glbx.tut_step', text='次へ', icon='TRIA_RIGHT').delta = 1
    lay.prop(s, 'tut_terms', icon='DOWNARROW_HLT' if s.tut_terms else 'RIGHTARROW')
    if s.tut_terms:
        tb = lay.box().column(align=True)
        for term, desc in TERMS:
            tb.label(text=term, icon='DOT')
            for line in wrap(desc, w - 30):
                tb.label(text=line, icon='BLANK1')


class GLBX_OT_tut_step(bpy.types.Operator):
    bl_idname = 'glbx.tut_step'
    bl_label = '手順を進める・戻る'
    bl_description = 'チュートリアルの手順を移る'
    bl_options = {'INTERNAL'}
    delta: IntProperty(default=1)

    def execute(self, context):
        s = context.scene.glbx
        s.tut_step = max(0, min(len(TUTORIAL) - 1, s.tut_step + self.delta))
        return {'FINISHED'}


class GLBX_OT_practice(bpy.types.Operator):
    bl_idname = 'glbx.practice'
    bl_label = '練習用のモデルを置く'
    bl_description = '練習用の猿の頭（わざと作ったときの名前のまま）を「練習用」コレクションに置く。いらなくなったら消してよい'
    bl_options = {'REGISTER', 'UNDO'}

    def execute(self, context):
        if context.object and context.object.mode != 'OBJECT':
            bpy.ops.object.mode_set(mode='OBJECT')
        col = bpy.data.collections.get('練習用') or bpy.data.collections.new('練習用')
        if col.name not in context.scene.collection.children:
            context.scene.collection.children.link(col)
        me = bpy.data.meshes.new('Suzanne')
        import bmesh
        bm = bmesh.new()
        bmesh.ops.create_monkey(bm)
        bm.to_mesh(me)
        bm.free()
        for p in me.polygons:
            p.use_smooth = True
        obj = bpy.data.objects.new('Suzanne', me)
        col.objects.link(obj)
        obj.location = context.scene.cursor.location
        obj.location.z += 0.5
        obj.rotation_euler.z = math.pi  # わざと後ろ向き（名前に左右がないので、向きは自分で直す練習）
        obj.data.materials.append(bpy.data.materials.new('Material'))
        for o in context.view_layer.objects:
            if o.select_get():
                o.select_set(False)
        obj.select_set(True)
        context.view_layer.objects.active = obj
        self.report({'INFO'}, '練習用の猿の頭を置きました。「次へ」で進めてください')
        return {'FINISHED'}


class GLBX_PT_main(bpy.types.Panel):
    bl_space_type = 'VIEW_3D'
    bl_region_type = 'UI'
    bl_category = 'GLB書き出し'
    bl_label = 'GLB書き出し'
    bl_order = 0

    def draw(self, context):
        s = context.scene.glbx
        lay = self.layout
        lay.use_property_split = False
        lay.prop(s, 'tutorial', icon='HELP')
        if s.tutorial:
            draw_tutorial(lay, context, s)
            lay.separator()
        w = context.region.width
        col = lay.column(align=True)
        col.label(text='規格')
        col.prop(s, 'preset', text='')
        explain(col, s, HELP_FIELDS['preset'], w)
        col = lay.column(align=True)
        col.label(text='書き出すもの')
        col.prop(s, 'target', text='')
        explain(col, s, HELP_FIELDS['target'], w)
        col = lay.column(align=True)
        col.prop(s, 'file_name', text='ファイル名')
        col.prop(s, 'out_dir', text='')
        explain(col, s, HELP_FIELDS['file'], w)
        box = lay.box()
        for line in wrap('→ ' + preview_output(s), w):
            box.label(text=line)
        row = lay.row()
        row.scale_y = 1.8
        row.operator('glbx.export', icon='EXPORT')
        lay.operator('glbx.check', icon='VIEWZOOM')
        explain(lay, s, HELP_FIELDS['buttons'], w)


class GLBX_PT_align(bpy.types.Panel):
    bl_space_type = 'VIEW_3D'
    bl_region_type = 'UI'
    bl_category = 'GLB書き出し'
    bl_label = 'そろえ方'
    bl_parent_id = 'GLBX_PT_main'
    bl_options = {'DEFAULT_CLOSED'}

    def draw(self, context):
        s = context.scene.glbx
        lay = self.layout
        col = lay.column(align=True)
        col.label(text='正面の向き（今どちらを向いているか）')
        col.prop(s, 'front', text='')
        explain(col, s, HELP_FIELDS['front'], context.region.width)
        row = lay.row()
        row.enabled = s.preset != 'SPARE_BODY'
        row.prop(s, 'ground')
        if s.preset == 'SPARE_BODY':
            lay.label(text='（体では足元を原点に固定）')
        row = lay.row(align=True)
        row.prop(s, 'fit_height')
        sub = row.row(align=True)
        sub.enabled = s.fit_height
        sub.prop(s, 'height', text='')
        lay.prop(s, 'animations')
        explain(lay, s, HELP_FIELDS['align'], context.region.width)


class GLBX_PT_thumbs(bpy.types.Panel):
    bl_space_type = 'VIEW_3D'
    bl_region_type = 'UI'
    bl_category = 'GLB書き出し'
    bl_label = '確認用サムネイル'
    bl_parent_id = 'GLBX_PT_main'
    bl_options = {'DEFAULT_CLOSED'}

    def draw(self, context):
        s = context.scene.glbx
        lay = self.layout
        lay.prop(s, 'thumbs')
        col = lay.column()
        col.enabled = s.thumbs
        col.prop(s, 'thumb_look', text='見え方')
        row = col.row(align=True)
        row.prop(s, 'thumb_count')
        row.prop(s, 'thumb_size')
        col.prop(s, 'thumb_video')
        explain(lay, s, HELP_FIELDS['thumbs'], context.region.width)


class GLBX_PT_result(bpy.types.Panel):
    bl_space_type = 'VIEW_3D'
    bl_region_type = 'UI'
    bl_category = 'GLB書き出し'
    bl_label = '結果'
    bl_order = 1

    def draw(self, context):
        lay = self.layout
        rep = LAST.get('report')
        if rep is None:
            lay.label(text='まだ実行していません')
            return
        w = context.region.width
        lay.label(text=f'{LAST["time"]}  {rep.summary()}', icon='CHECKMARK' if rep.exported else ('ERROR' if rep.errors else 'INFO'))
        icons = {'ERROR': 'CANCEL', 'WARN': 'ERROR', 'INFO': 'INFO'}
        for level, msg, hint in rep.sorted_items():
            box = lay.box()
            col = box.column(align=True)
            for i, line in enumerate(wrap(f'{LEVEL_LABEL[level]}: {msg}', w)):
                col.label(text=line, icon=icons[level] if i == 0 else 'BLANK1')
            if hint:
                for line in wrap(f'なおし方: {hint}', w):
                    col.label(text=line, icon='BLANK1')
        if rep.facts:
            box = lay.box()
            col = box.column(align=True)
            for label, value in rep.facts:
                for line in wrap(f'{label}: {value}', w):
                    col.label(text=line)
        if rep.paths:
            col = lay.column(align=True)
            for label, p in rep.paths.items():
                op = col.operator('glbx.open_file', text=f'{label}: {os.path.basename(p)}', icon='FILE')
                op.path = p
            lay.operator('glbx.open_folder', icon='FILE_FOLDER')


CLASSES = (GLBX_Props, GLBX_OT_export, GLBX_OT_check, GLBX_OT_open_folder, GLBX_OT_open_file,
           GLBX_OT_tut_step, GLBX_OT_practice,
           GLBX_PT_main, GLBX_PT_align, GLBX_PT_thumbs, GLBX_PT_result)


def register():
    for cls in CLASSES:  # テキストエディタで2回実行しても困らないように、前の登録を外す
        old = cls if 'bl_rna' in cls.__dict__ else getattr(bpy.types, cls.__name__, None)
        if old is not None:
            try:
                bpy.utils.unregister_class(old)
            except RuntimeError:
                pass
    for cls in CLASSES:
        bpy.utils.register_class(cls)
    bpy.types.Scene.glbx = PointerProperty(type=GLBX_Props)


def unregister():
    if hasattr(bpy.types.Scene, 'glbx'):
        del bpy.types.Scene.glbx
    for cls in reversed(CLASSES):
        try:
            bpy.utils.unregister_class(cls)
        except RuntimeError:
            pass


# ---------------------------------------------------------------------------
# コマンドで使う
# ---------------------------------------------------------------------------

def cli_main(argv):
    import argparse
    p = argparse.ArgumentParser(
        prog='blender -b モデル.blend --python glb_export_tool.py --',
        description='GLB書き出しツール。指定しなかった項目は .blend に保存された設定（なければ初期値）を使う。')
    p.add_argument('--preset', choices=['generic', 'spare_body'])
    p.add_argument('--target', choices=['visible', 'selected', 'collection'], default='visible',
                   help='書き出すもの（初期値 visible）')
    p.add_argument('--name', help='ファイル名（拡張子なし）')
    p.add_argument('--out', help='書き出し先フォルダ')
    p.add_argument('--front', choices=['auto', '-y', '+y', '+x', '-x'], help='モデルの正面が今向いている方向')
    p.add_argument('--keep-position', action='store_true', help='足元を原点にそろえない')
    p.add_argument('--height', type=float, help='高さを合わせる（m）')
    p.add_argument('--animations', action='store_true')
    p.add_argument('--no-thumbs', action='store_true')
    p.add_argument('--look', choices=['shape', 'material'])
    p.add_argument('--count', type=int)
    p.add_argument('--size', type=int)
    p.add_argument('--video', action='store_true')
    p.add_argument('--check-only', action='store_true')
    a = p.parse_args(argv)
    s = bpy.context.scene.glbx
    if a.preset:
        s.preset = a.preset.upper()
    s.target = a.target.upper()
    if a.name is not None:
        s.file_name = a.name
    if a.out is not None:
        s.out_dir = os.path.abspath(a.out)
    if a.front:
        s.front = {'auto': 'AUTO', '-y': 'NEG_Y', '+y': 'POS_Y', '+x': 'POS_X', '-x': 'NEG_X'}[a.front]
    if a.keep_position:
        s.ground = False
    if a.height:
        s.fit_height, s.height = True, a.height
    if a.animations:
        s.animations = True
    if a.no_thumbs:
        s.thumbs = False
    if a.look:
        s.thumb_look = a.look.upper()
    if a.count:
        s.thumb_count = a.count
    if a.size:
        s.thumb_size = a.size
    if a.video:
        s.thumb_video = True
    rep = run(bpy.context, export=not a.check_only)
    print(rep.text())
    return 1 if rep.errors else 0


if __name__ == '__main__':
    register()
    if '--' in sys.argv:
        code = cli_main(sys.argv[sys.argv.index('--') + 1:])
        if bpy.app.background:
            sys.exit(code)
