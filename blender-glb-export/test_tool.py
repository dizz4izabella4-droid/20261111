"""GLB書き出しツールの自動テスト（Blender をバックグラウンドで動かす）

  /Applications/Blender.app/Contents/MacOS/Blender -b --factory-startup --python blender-glb-export/test_tool.py [-- 出力フォルダ]

出力フォルダを省くと一時フォルダに書く。最後に「44/44 OK」のように出る（NG があれば終了コード 1）。

- A: スペアボディの体（new_female.glb）を「背中が正面・センチ単位・100倍」にわざと崩して書き出す → 59本・足元0・正面 +Z・左 +X に戻るか
- A2: A の骨 hand_l を hand.L に変える → エラーで書き出さないか
- B: 初期名の立方体＋見つからない画像 → エラーと注意が出るか
- C: 左右の靴（shoe_l / shoe_r）が +Y を向いている小物、位置はそのまま → 自動で向きを直すか
- どれも、実行後に元のオブジェクト（名前・位置・データ数）が変わっていないか
"""
import importlib.util
import json
import os
import struct
import sys
import tempfile

import bpy
import numpy as np
from mathutils import Matrix

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(HERE, '..'))
OUT = os.path.abspath(sys.argv[sys.argv.index('--') + 1]) if '--' in sys.argv[:-1] else tempfile.mkdtemp(prefix='glbx_test_')
os.makedirs(OUT, exist_ok=True)

spec = importlib.util.spec_from_file_location('glb_export_tool', os.path.join(HERE, 'glb_export_tool.py'))
tool = importlib.util.module_from_spec(spec)
spec.loader.exec_module(tool)
tool.register()

results = []


def ok(name, cond, detail=''):
    results.append((name, bool(cond), detail))


def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    tool.register()


def snapshot():
    objs = {o.name: [round(x, 6) for row in o.matrix_world for x in row] for o in bpy.data.objects}
    counts = {k: len(getattr(bpy.data, k)) for k in ('objects', 'meshes', 'materials', 'images', 'armatures',
                                                      'collections', 'scenes', 'cameras', 'lights', 'worlds', 'actions')}
    data_names = sorted(d.name for d in list(bpy.data.meshes) + list(bpy.data.armatures))
    return objs, counts, data_names


def read_glb(path):
    b = open(path, 'rb').read()
    jl = struct.unpack('<I', b[12:16])[0]
    j = json.loads(b[20:20 + jl])
    return j


def node_world(j):
    nodes = j['nodes']
    parent = {}
    for i, n in enumerate(nodes):
        for c in n.get('children', []):
            parent[c] = i

    def local(n):
        if 'matrix' in n:
            return np.array(n['matrix']).reshape(4, 4).T
        x, y, z, w = n.get('rotation', [0, 0, 0, 1])
        R = np.array([[1 - 2 * (y * y + z * z), 2 * (x * y - z * w), 2 * (x * z + y * w)],
                      [2 * (x * y + z * w), 1 - 2 * (x * x + z * z), 2 * (y * z - x * w)],
                      [2 * (x * z - y * w), 2 * (y * z + x * w), 1 - 2 * (x * x + y * y)]])
        M = np.eye(4)
        M[:3, :3] = R @ np.diag(n.get('scale', [1, 1, 1]))
        M[:3, 3] = n.get('translation', [0, 0, 0])
        return M

    W = {}

    def world(i):
        if i not in W:
            W[i] = (world(parent[i]) if i in parent else np.eye(4)) @ local(nodes[i])
        return W[i]

    return {nodes[i].get('name', str(i)): world(i) for i in range(len(nodes))}


def pos_bounds(j):
    """POSITION の min/max をノードのワールド行列で変換（スキンは立ち姿でワールド座標のはず）"""
    W = node_world(j)
    lo, hi = np.full(3, 1e9), np.full(3, -1e9)
    for n in j['nodes']:
        if 'mesh' not in n:
            continue
        M = np.eye(4) if 'skin' in n else W[n.get('name')]
        for p in j['meshes'][n['mesh']]['primitives']:
            a = j['accessors'][p['attributes']['POSITION']]
            for cx in (a['min'][0], a['max'][0]):
                for cy in (a['min'][1], a['max'][1]):
                    for cz in (a['min'][2], a['max'][2]):
                        v = M @ np.array([cx, cy, cz, 1])
                        lo, hi = np.minimum(lo, v[:3]), np.maximum(hi, v[:3])
    return lo, hi


def has_msg(rep, level, text):
    return any(lv == level and text in msg for lv, msg, _ in rep.items)


# ---------------------------------------------------------------- A: スペアボディの体
def build_body(scale_cm=True, rotate=True):
    reset()
    bpy.ops.import_scene.gltf(filepath=os.path.join(ROOT, 'spare-body/_src/src/assets/new_female.glb'))
    arm = next(o for o in bpy.data.objects if o.type == 'ARMATURE')
    if rotate:  # glTF から読んだものは回転がクォータニオンなので、行列で回す
        arm.matrix_world = Matrix.Rotation(3.14159265, 4, 'Z') @ arm.matrix_world
    if scale_cm:
        bpy.context.scene.unit_settings.scale_length = 0.01
        arm.scale = (100, 100, 100)
    arm.location = (0.3, -0.2, 0.5)
    bpy.context.view_layer.update()
    return arm


arm = build_body()
before = snapshot()
s = bpy.context.scene.glbx
s.preset, s.target, s.out_dir, s.file_name = 'SPARE_BODY', 'VISIBLE', OUT, 'body_a'
s.thumb_video = True
rep = tool.run(bpy.context, export=True)
print(rep.text())
ok('A 書き出し', rep.exported and rep.errors == 0, rep.summary())
ok('A 向きを自動で直した', has_msg(rep, 'INFO', '+Y を向いていた'))
ok('A 読み直しが一致', any(k == '読み直し' for k, _ in rep.facts))
after = snapshot()
ok('A 元の状態が同じ', after == before, [(k, before[1][k], after[1][k]) for k in before[1] if before[1][k] != after[1][k]]
   + [n for n in set(before[0]) ^ set(after[0])] + [n for n in before[0] if n in after[0] and before[0][n] != after[0][n]][:5]
   + [x for x in set(before[2]) ^ set(after[2])])
if rep.exported:
    j = read_glb(rep.paths['GLB'])
    W = node_world(j)
    joints = [len(sk['joints']) for sk in j.get('skins', [])]
    ok('A 骨59本', joints == [59], joints)
    lo, hi = pos_bounds(j)
    ok('A 足元 y=0', abs(lo[1]) < 1e-3, lo[1])
    ok('A 身長がもとと同じ(約1.6m)', 1.0 < hi[1] - lo[1] < 2.2, hi[1] - lo[1])
    ok('A 中心 x,z≈0', abs((lo[0] + hi[0]) / 2) < 1e-3 and abs((lo[2] + hi[2]) / 2) < 1e-3, ((lo[0] + hi[0]) / 2, (lo[2] + hi[2]) / 2))
    ok('A 左が +X', W['hand_l'][0, 3] > 0 > W['hand_r'][0, 3], (W['hand_l'][0, 3], W['hand_r'][0, 3]))
    ok('A 正面が +Z（つま先が足首より前）', W['toe_l'][2, 3] > W['foot_l'][2, 3], (W['toe_l'][2, 3], W['foot_l'][2, 3]))
    names = [n.get('name', '') for n in j['nodes']]
    ok('A 名前に作業用・番号なし', not any(n.startswith('_glbx') or '.00' in n for n in names), [n for n in names if 'Body' in n or 'Rig' in n])
    mesh_nodes = [n for n in j['nodes'] if 'mesh' in n]
    ok('A メッシュノードは回転・拡大なし', all('rotation' not in n and 'scale' not in n for n in mesh_nodes))
    for k in ('回転サムネイル', '正面の画像', 'レポート', '回転動画'):
        ok(f'A {k}', os.path.exists(rep.paths.get(k, '')), rep.paths.get(k))

# ---------------------------------------------------------------- A2: 骨の名前が違う
arm = build_body(scale_cm=False, rotate=False)
arm.data.bones['hand_l'].name = 'hand.L'
before = snapshot()
s = bpy.context.scene.glbx
s.preset, s.target, s.out_dir, s.file_name, s.thumbs = 'SPARE_BODY', 'VISIBLE', OUT, 'body_a2', False
rep = tool.run(bpy.context, export=True)
ok('A2 書き出さない', not rep.exported and rep.errors >= 1, rep.summary())
ok('A2 記号のエラー', has_msg(rep, 'ERROR', '「.」'))
ok('A2 足りない骨のエラー', has_msg(rep, 'ERROR', '足りません'))
ok('A2 元の状態が同じ', snapshot() == before)
ok('A2 GLB を作っていない', not os.path.exists(os.path.join(OUT, 'body_a2.glb')))

# ---------------------------------------------------------------- B: 初期名・画像なし
reset()
bpy.ops.mesh.primitive_cube_add(size=2, location=(0, 0, 3))
cube = bpy.context.object
mat = bpy.data.materials.new('Material.001')
nt = mat.node_tree
tex = nt.nodes.new('ShaderNodeTexImage')
img = bpy.data.images.new('lost', 8, 8)
img.source = 'FILE'
img.filepath = '/nonexistent/lost.png'
tex.image = img
cube.data.materials.append(mat)
bpy.ops.object.select_all(action='SELECT')
before = snapshot()
s = bpy.context.scene.glbx
s.preset, s.target, s.out_dir, s.file_name = 'GENERIC', 'SELECTED', OUT, 'cube_b'
rep = tool.run(bpy.context, export=True)
ok('B 画像なしでエラー', has_msg(rep, 'ERROR', '画像ファイルが見つかりません'), rep.summary())
ok('B 初期名の注意', has_msg(rep, 'WARN', '作ったときの名前のままのオブジェクト'))
ok('B 材質の番号の注意', has_msg(rep, 'WARN', '番号（.001 など）が付いたままの材質'))
ok('B 元の状態が同じ', snapshot() == before)
s.file_name = 'cube b'
rep = tool.run(bpy.context, export=True)
ok('B ファイル名のエラー', has_msg(rep, 'ERROR', '使えない文字'))

# ---------------------------------------------------------------- C: +Y を向いた左右の靴、位置はそのまま
reset()
root = bpy.data.objects.new('shoes', None)
bpy.context.scene.collection.objects.link(root)
root.location = (5, 5, 1)
for name, x in (('shoe_l', -0.15), ('shoe_r', 0.15)):  # 左が −X ＝ 正面は +Y
    bpy.ops.mesh.primitive_cube_add(size=1, location=(5 + x, 5.2, 1.05))
    o = bpy.context.object
    o.name = name
    o.data.name = name
    o.scale = (0.1, 0.25, 0.05)
    o.location.y += 0.0
    o.parent = root
    o.matrix_parent_inverse = root.matrix_world.inverted()
    m = bpy.data.materials.new('leather')
    o.data.materials.append(m)
bpy.context.view_layer.update()
before = snapshot()
s = bpy.context.scene.glbx
s.preset, s.target, s.out_dir, s.file_name, s.ground = 'GENERIC', 'VISIBLE', OUT, 'shoes_c', False
s.thumb_look = 'MATERIAL'
rep = tool.run(bpy.context, export=True)
print(rep.text())
ok('C 書き出し', rep.exported, rep.summary())
ok('C 向きを自動で直した', has_msg(rep, 'INFO', '+Y を向いていた'))
ok('C 元の状態が同じ', snapshot() == before)
with tool.WorkCopies(bpy.context, list(bpy.data.objects)) as w:
    ok('C 複製の位置が元と同じ', all((w.map[o].matrix_world.translation - o.matrix_world.translation).length < 1e-6 for o in w.map))
if rep.exported:
    j = read_glb(rep.paths['GLB'])
    W = node_world(j)
    ok('C 左の靴が +X', W['shoe_l'][0, 3] > W['shoe_r'][0, 3], (W['shoe_l'][0, 3], W['shoe_r'][0, 3]))
    ok('C 空(shoes)の位置は残る', abs(np.linalg.norm(W['shoes'][:3, 3]) - np.linalg.norm([5, 5, 1])) < 1e-4, W['shoes'][:3, 3].tolist())
    ok('C 靴ノードの拡大なし', all(n.get('scale', [1, 1, 1]) == [1, 1, 1] for n in j['nodes']))
    ok('C 靴の位置（180度回した所）', np.allclose(W['shoe_l'][:3, 3], [-4.85, 1.05, 5.2], atol=1e-4), W['shoe_l'][:3, 3].tolist())
    ok('C 回転なし', all('rotation' not in n for n in j['nodes']))

# ---------------------------------------------------------------- D: ミラー＋厚み付け、回転・拡大した骨つきメッシュ
reset()
bpy.ops.object.armature_add(location=(0, 0, 0))
arm = bpy.context.object
arm.name = 'rig'
bpy.ops.object.mode_set(mode='EDIT')
eb = arm.data.edit_bones
root = eb[0]
root.name = 'root'
root.head, root.tail = (0, 0, 0), (0, 0, 0.5)
for nm, x in (('arm_l', 0.6), ('arm_r', -0.6)):
    b = eb.new(nm)
    b.head, b.tail, b.parent = (0, 0, 0.5), (x, 0, 0.5), root
bpy.ops.object.mode_set(mode='OBJECT')
bpy.ops.mesh.primitive_plane_add(size=0.4, location=(0.25, 0, 0.5))
pl = bpy.context.object
pl.name = 'cloth'
pl.data.name = 'cloth'
pl.rotation_euler = (1.5708, 0, 0)  # 立てる（ミラーはこの物体の X で）
pl.modifiers.new('mirror', 'MIRROR').mirror_object = None
sol = pl.modifiers.new('solid', 'SOLIDIFY')
sol.thickness = 0.02
pl.data.materials.append(bpy.data.materials.new('cloth'))
pl.select_set(True)
arm.select_set(True)
bpy.context.view_layer.objects.active = arm
bpy.ops.object.parent_set(type='ARMATURE_AUTO')
arm.scale = (2, 2, 2)  # 骨格ごと2倍
bpy.context.view_layer.update()
lo0, hi0 = tool.world_bbox([pl], bpy.context.evaluated_depsgraph_get())
before = snapshot()
s = bpy.context.scene.glbx
s.preset, s.target, s.out_dir, s.file_name, s.ground, s.thumbs = 'GENERIC', 'VISIBLE', OUT, 'cloth_d', True, True
s.thumb_look = 'SHAPE'
rep = tool.run(bpy.context, export=True)
print(rep.text())
ok('D 書き出し', rep.exported, rep.summary())
ok('D 元の状態が同じ', snapshot() == before)
ok('D 読み直しが一致', any(k == '読み直し' for k, _ in rep.facts))
if rep.exported:
    j = read_glb(rep.paths['GLB'])
    lo, hi = pos_bounds(j)
    size0 = hi0 - lo0
    ok('D 大きさが元の見た目と同じ', np.allclose(hi - lo, [size0.x, size0.z, size0.y], atol=1e-4), ((hi - lo).tolist(), list(size0)))
    prim = j['meshes'][0]['primitives'][0]
    ok('D スキンとウェイトあり', j.get('skins') and 'JOINTS_0' in prim['attributes'] and 'WEIGHTS_0' in prim['attributes'])
    joints = {i for sk in j.get('skins', []) for i in sk['joints']}
    ok('D 骨以外のノードに回転・拡大なし', all('rotation' not in n and 'scale' not in n for i, n in enumerate(j['nodes']) if i not in joints))

# ---------------------------------------------------------------- 画面（パネルの描画とボタン）
class FakeLayout:
    def __init__(self, log):
        self.log = log

    def __getattr__(self, name):
        if name in ('column', 'row', 'box', 'split'):
            return lambda *a, **k: FakeLayout(self.log)
        if name == 'prop':
            def prop(data, attr, **k):
                if not hasattr(data, attr):
                    self.log.append(f'prop なし: {attr}')
            return prop
        if name == 'operator':
            def op(idname, **k):
                mod, fn = idname.split('.')
                if not hasattr(getattr(bpy.ops, mod), fn):
                    self.log.append(f'operator なし: {idname}')
                return type('O', (), {})()
            return op
        return lambda *a, **k: None

    def __setattr__(self, name, value):
        object.__setattr__(self, name, value)


class FakeContext:
    scene = bpy.context.scene
    region = type('R', (), {'width': 300})()
    view_layer = bpy.context.view_layer
    selected_objects = []
    object = None


log = []
g = bpy.context.scene.glbx
for tut in (False, True):
    g.tutorial, g.tut_terms = tut, tut
    for step in (range(len(tool.TUTORIAL)) if tut else [0]):
        g.tut_step = step
        for rep_state in (None, rep):
            tool.LAST['report'], tool.LAST['time'] = rep_state, '00:00:00'
            for P in (tool.GLBX_PT_main, tool.GLBX_PT_align, tool.GLBX_PT_thumbs, tool.GLBX_PT_result):
                try:
                    P.draw(type('Self', (), {'layout': FakeLayout(log)})(), FakeContext)
                except Exception as e:  # noqa: BLE001
                    log.append(f'{P.__name__} 手順{step}: {e!r}')
g.tutorial = False
ok('チュートリアル 全手順が描ける', not log, log)
g.tut_step = 0
bpy.ops.glbx.tut_step(delta=-1)
ok('チュートリアル 最初より前に戻らない', g.tut_step == 0)
for _ in range(20):
    bpy.ops.glbx.tut_step(delta=1)
ok('チュートリアル 最後で止まる', g.tut_step == len(tool.TUTORIAL) - 1)
ok('画面 パネルが描ける', not log, log)
bpy.context.scene.glbx.thumbs = False
ok('画面 「チェックだけ」ボタン', 'FINISHED' in bpy.ops.glbx.check())
ok('画面 「チェックして書き出す」ボタン', 'FINISHED' in bpy.ops.glbx.export())

# ---------------------------------------------------------------- 練習用モデル → 注意が出て、向きを直せば書き出せる
reset()
ok('練習 モデルを置く', 'FINISHED' in bpy.ops.glbx.practice())
g = bpy.context.scene.glbx
g.target, g.out_dir, g.file_name, g.thumbs = 'SELECTED', OUT, 'practice', False
rep = tool.run(bpy.context, export=True)
ok('練習 書き出せる', rep.exported, rep.summary())
ok('練習 初期名の注意が出る', has_msg(rep, 'WARN', '作ったときの名前のままのオブジェクト') and has_msg(rep, 'WARN', '作ったときの名前のままの材質'))

# ---------------------------------------------------------------- 結果
print('\n==== テスト結果 ====')
for name, good, detail in results:
    print(('OK  ' if good else 'NG  ') + name + ('' if good else f'   {detail}'))
bad = sum(1 for _, g, _ in results if not g)
print(f'{len(results) - bad}/{len(results)} OK')
sys.exit(1 if bad else 0)
