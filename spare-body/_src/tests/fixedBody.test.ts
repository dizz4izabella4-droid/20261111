import { describe, expect, it } from 'vitest';
import { presetParams, BODY_PRESETS, FIXED_BODY_PRESETS, clampParams } from '../src/model/params';
import { buildBody } from '../src/model/body';
import { readFileSync } from 'node:fs';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { parseFixedBodyGlb } from '../src/model/fixedBody';
import { BONE_NAMES } from '../src/model/body';
import { exportBodyGlb } from '../src/export/exportBody';
import { bakeSoftness, defaultSoftness } from '../src/model/softness';

const file = readFileSync(new URL('../src/assets/new_female.glb', import.meta.url));
const body = parseFixedBodyGlb(file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength));

describe('新型女性 (fixed body GLB)', () => {
  it('is selectable next to the generated bodies', () => {
    expect(Object.keys(BODY_PRESETS)).toEqual(['female', 'male', 'newFemale', 'newFemaleFit']);
    expect(FIXED_BODY_PRESETS).toEqual(['newFemale']);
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
