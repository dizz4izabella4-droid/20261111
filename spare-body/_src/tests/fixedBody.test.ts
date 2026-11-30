import { describe, expect, it } from 'vitest';
import { presetParams, BODY_PRESETS, FIXED_BODY_PRESETS, clampParams } from '../src/model/params';
import { buildBody } from '../src/model/body';
import { readFileSync } from 'node:fs';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { parseFixedBodyGlb } from '../src/model/fixedBody';
import { BONE_NAMES } from '../src/model/body';
import { exportBodyGlb } from '../src/export/exportBody';
import { bakeSoftness, defaultSoftness } from '../src/model/softness';
import { createFixedChestEditor, FIXED_CHEST_SECTIONS, normalizeFixedChest } from '../src/model/fixedChest';
import { createFixedShapeEditor, FIXED_SHAPE_GROUPS, fixedShapeParams } from '../src/model/fixedShape';
import { watertight } from './geom';

const file = readFileSync(new URL('../src/assets/new_female.glb', import.meta.url));
const body = parseFixedBodyGlb(file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength));

describe('新型女性 (fixed body GLB)', () => {
  it('is selectable next to the generated bodies', () => {
    expect(Object.keys(BODY_PRESETS)).toEqual(['female', 'male', 'newFemale', 'newFemaleFit']);
    expect(FIXED_BODY_PRESETS).toEqual(['newFemale', 'newFemaleFit']);
    expect(BODY_PRESETS.newFemale.label).toBe('新型女性');
  });

  it('has the same 59 bones and parents as the generated body', () => {
    expect(body.bones.map((b) => b.name)).toEqual([...BONE_NAMES]);
    const parent = (n: string) => { const b = body.bones.find((x) => x.name === n)!; return b.parent < 0 ? null : body.bones[b.parent].name; };
    expect(parent('hips')).toBeNull();
    expect(parent('upperarm_l')).toBe('chest');
    expect(parent('toe_r')).toBe('foot_r');
    expect(parent('thumb_cmc_l')).toBe('hand_l');
    expect(parent('pinky_tip_r')).toBe('pinky_dip_r');
    // left is +X, front is +Z
    expect(body.bones.find((b) => b.name === 'hand_l')!.head[0]).toBeGreaterThan(0.4);
    expect(body.bones.find((b) => b.name === 'toe_l')!.head[2]).toBeGreaterThan(body.bones.find((b) => b.name === 'foot_l')!.head[2]);
  });

  it('is a headless body standing on the floor with normalized weights', () => {
    let minY = Infinity;
    for (let i = 1; i < body.positions.length; i += 3) minY = Math.min(minY, body.positions[i]);
    expect(minY).toBeCloseTo(0, 3);
    expect(body.height).toBeGreaterThan(1.45);
    expect(body.height).toBeLessThan(1.55);
    for (let v = 0; v < body.skinWeight.length; v += 4) {
      expect(body.skinWeight[v] + body.skinWeight[v + 1] + body.skinWeight[v + 2] + body.skinWeight[v + 3]).toBeCloseTo(1, 4);
    }
    expect(body.parts.map((p) => p.name)).toEqual(expect.arrayContaining(['torso', 'hand_l', 'hand_r', 'thigh_l', 'foot_r']));
    expect(body.parts.reduce((s, p) => s + p.count, 0)).toBe(body.indices.length);
  });

  it('bakes softness and exports a GLB that loads with its skeleton', async () => {
    const field = bakeSoftness(body, defaultSoftness());
    expect(field.softness.length).toBe(body.positions.length / 3);
    const glb = exportBodyGlb(body, presetParams('newFemale'), 'new_female', undefined, undefined, { bodyPreset: 'newFemale' });
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const gltf: any = await new Promise((res, rej) => new GLTFLoader().parse(glb, '', res, rej));
    const extras = gltf.parser.json.scenes[0].extras;
    expect(extras.format).toBe('spare-body-glb-v1');
    expect(extras.bodyPreset).toBe('newFemale');
    let skinned = 0, bones = 0;
    gltf.scene.traverse((o: { isSkinnedMesh?: boolean; isBone?: boolean }) => { if (o.isSkinnedMesh) skinned++; if (o.isBone) bones++; });
    expect(skinned).toBe(1);
    expect(bones).toBe(59);
  });
});

describe('新型女性の肌', () => {
  it('is a valid, shown-by-default skin texture that survives save / load', async () => {
    const { newFemaleSkinTexture, normalizeSkinTexture, isNewFemaleSkin, defaultSkinTexture } = await import('../src/model/skinTexture');
    const skin = newFemaleSkinTexture();
    expect(skin.enabled).toBe(true);
    expect(skin.source).toMatch(/^data:image\/webp;base64,/);
    expect(normalizeSkinTexture(JSON.parse(JSON.stringify(skin)))).toEqual(skin);
    expect(isNewFemaleSkin(skin)).toBe(true);
    expect(isNewFemaleSkin(defaultSkinTexture())).toBe(false);
  });
});

describe('新型女性の胸の微調整', () => {
  const edit = createFixedChestEditor(body);
  const defaults = normalizeFixedChest();

  it('reuses the original geometry at the defaults, even after editing', () => {
    for (const settings of [defaults, normalizeFixedChest(undefined)]) {
      const edited = edit({ ...settings, chestDepthDelta: 0.008, fixedNippleRise: 0.003 });
      expect(edited.positions).not.toBe(body.positions);
      const reset = edit(settings);
      expect(reset.positions).toBe(body.positions);
      expect(reset.normals).toBe(body.normals);
      expect(reset.indices).toBe(body.indices);
    }
  });

  it('moves only front-chest vertices and keeps the surface connected at combined extremes', () => {
    const defs = FIXED_CHEST_SECTIONS.flatMap(section => section.params);
    const original = watertight(body);
    for (const direction of ['min', 'max'] as const) {
      const edited = edit(normalizeFixedChest(Object.fromEntries(defs.map(def => [def.key, def[direction]]))));
      let changed = 0;
      for (let i = 0; i < body.positions.length; i += 3) {
        const [x, y, z] = body.positions.subarray(i, i + 3);
        const delta = Math.hypot(x - edited.positions[i], y - edited.positions[i + 1], z - edited.positions[i + 2]);
        if (delta > 0) {
          changed++;
          expect(Math.abs(x)).toBeLessThan(0.147);
          expect(y).toBeGreaterThan(1.154);
          expect(y).toBeLessThan(1.346);
          expect(z).toBeGreaterThan(0.025);
          expect(delta).toBeLessThan(0.032);
        }
      }
      expect(changed).toBeGreaterThan(100);
      expect(edited.bones).toBe(body.bones);
      expect(edited.height).toBe(body.height);
      const report = watertight(edited);
      expect(report.badEdges).toBe(original.badEdges);
      expect(report.inconsistentEdges).toBe(original.inconsistentEdges);
      expect(report.degenerate).toBe(original.degenerate);
      expect(edited.parts.reduce((count, part) => count + part.count, 0)).toBe(edited.indices.length);
      for (let i = body.skinWeight.length; i < edited.skinWeight.length; i += 4) {
        expect(edited.skinWeight[i] + edited.skinWeight[i + 1] + edited.skinWeight[i + 2] + edited.skinWeight[i + 3]).toBeCloseTo(1, 5);
      }
    }
  });

  it('uses every control and clamps prior or invalid settings without changing defaults', () => {
    const relief = { ...defaults, fixedNippleRise: 0.003, fixedAreolaRise: 0.0018 };
    const baseline = edit(relief);
    for (const { key, max } of FIXED_CHEST_SECTIONS.flatMap(section => section.params)) {
      const edited = edit({ ...relief, [key]: max });
      expect(edited.positions.some((v, i) => v !== baseline.positions[i]), key).toBe(true);
    }
    expect(normalizeFixedChest({ fixedNippleRise: 1, chestLift: Infinity, unknown: 9 })).toEqual({ ...defaults, fixedNippleRise: 0.005 });
  });
});

describe('新型女性の全身の調整', () => {
  const edit = createFixedShapeEditor(body);
  const defaults = fixedShapeParams();

  it('keeps the untouched source as its baseline and resets exactly', () => {
    expect(edit(body, defaults)).toBe(body);
    const changed = edit(body, fixedShapeParams({ waistCirc: 0.71, upperArmLength: 0.31, shinLength: 0.42 }));
    expect(changed.positions).not.toEqual(body.positions);
    expect(changed.indices).toBe(body.indices);
    expect(changed.height).toBeGreaterThan(body.height);
    expect(edit(body, defaults)).toBe(body);
  });

  it('applies each exposed control to the original surface or its skin weights', () => {
    const inactive: string[] = [];
    for (const { key, min, max } of FIXED_SHAPE_GROUPS.flatMap(group => group.sections.flatMap(section => section.params))) {
      const changed = edit(body, fixedShapeParams({ [key]: defaults[key] === max ? min : max }));
      const delta = changed.positions.some((value, i) => Math.abs(value - body.positions[i]) > 5e-6)
        || changed.skinWeight.some((value, i) => Math.abs(value - body.skinWeight[i]) > 1e-6)
        || changed.bones.some((bone, i) => bone.head.some((value, j) => Math.abs(value - body.bones[i].head[j]) > 5e-6));
      if (!delta) inactive.push(key);
    }
    expect(inactive).toEqual([]);
  });

  it('keeps a continuous surface, valid skin and adjusted chest details at combined limits', () => {
    const editChest = createFixedChestEditor(body);
    const chest = editChest(normalizeFixedChest({ fixedNippleRise: 0.004, fixedAreolaRise: 0.001, chestLift: 0.003 }));
    const baseline = watertight(chest);
    const defs = FIXED_SHAPE_GROUPS.flatMap(group => group.sections.flatMap(section => section.params));
    for (const side of ['min', 'max'] as const) {
      const p = fixedShapeParams(Object.fromEntries(defs.map(def => [def.key, def[side]])));
      const edited = edit(chest, p);
      const report = watertight(edited);
      expect(report.badEdges).toBe(baseline.badEdges);
      expect(report.inconsistentEdges).toBe(baseline.inconsistentEdges);
      expect(report.degenerate).toBe(baseline.degenerate);
      expect(edited.positions.every(Number.isFinite)).toBe(true);
      expect(edited.normals.every(Number.isFinite)).toBe(true);
      expect(edited.bones.map(({ name, parent }) => [name, parent])).toEqual(body.bones.map(({ name, parent }) => [name, parent]));
      for (let i = 0; i < edited.skinWeight.length; i += 4) {
        expect(edited.skinWeight[i] + edited.skinWeight[i + 1] + edited.skinWeight[i + 2] + edited.skinWeight[i + 3]).toBeCloseTo(1, 5);
      }
      expect(edited.nipples?.pos).not.toEqual(chest.nipples?.pos);
    }
  });
});

describe('新型女性 (slider body fitted to the reference)', () => {
  const gen = buildBody(clampParams(presetParams('newFemaleFit')), 'standard');
  it('matches the reference joints, and has nipples from the generated breast', () => {
    const H = (b: typeof gen, n: string) => b.bones.find((x) => x.name === n)!.head;
    for (const n of ['hips', 'neck', 'upperarm_l', 'hand_l', 'thigh_l', 'shin_l']) {
      const a = H(body, n), g = H(gen, n);
      expect(Math.abs(a[0] - g[0])).toBeLessThan(0.02);
      expect(Math.abs(a[1] - g[1])).toBeLessThan(0.02);
    }
    expect(gen.warnings).toEqual([]);
  });
});

describe('色で塗る', () => {
  it('opens the nipple colour only for the digit 3 (half- or full-width) and keeps colours through save / load', async () => {
    const { isPassCode, newFemaleSkinTexture, normalizeSkinTexture } = await import('../src/model/skinTexture');
    expect(['3', '３', ' ３ '].map(isPassCode)).toEqual([true, true, true]);
    expect(['', '2', '33', '三'].map(isPassCode)).toEqual([false, false, false, false]);
    const s = { ...newFemaleSkinTexture(), paintEnabled: true, paintColor: '#aabbcc', nippleEnabled: true, nippleColor: '#112233' };
    expect(normalizeSkinTexture(JSON.parse(JSON.stringify(s)))).toEqual(s);
    expect(normalizeSkinTexture({ ...s, paintColor: 'red' }).paintColor).toBe('#d9b5a3');
  });
  it('knows where the nipples are', () => {
    const b = buildBody(clampParams(presetParams('newFemaleFit')), 'light');
    expect(b.nipples!.pos).toHaveLength(2);
    expect(b.nipples!.pos[0][0]).toBeGreaterThan(0);
    expect(b.nipples!.pos[1][0]).toBeLessThan(0);
  });
});
