// スペアボディ → GLB: the body as one skinned mesh with its skeleton in the bind (standing) pose.
// This is the file 傀儡 (kugutsu) reads. Format notes are in HANDOFF.md ("体の GLB").
import type { BodyMesh } from '../model/body';
import type { BodyParams } from '../model/params';
import { BODY_COLOR } from '../viewer';
import { writeSkinnedGlb, type FaceDecal } from './glb';
import { bakeSoftness, defaultSoftness, normalizeSoftness, type SoftnessSettings } from '../model/softness';
import { handMapping, HAND_JOINTS, HAND_PARENTS } from '../model/handRig';
import { boxUvSplit, expand } from './skinUv';

/** skin image ready for the GLB (PNG or JPEG bytes) and the viewer's repeats per metre */
export interface ExportSkin { image: Uint8Array; mimeType: 'image/png' | 'image/jpeg'; name: string; repeat: number }

export const BODY_GLB_FORMAT = 'spare-body-glb-v1';

export function exportBodyGlb(b: BodyMesh, params: BodyParams, name = 'spare_body', input: SoftnessSettings = defaultSoftness(), faceDecal?: FaceDecal, extras: Record<string, unknown> = {}, skin?: ExportSkin): ArrayBuffer {
  const settings = normalizeSoftness(input);
  const field = bakeSoftness(b, settings);
  let mesh = { positions: b.positions, normals: b.normals, indices: b.indices, joints: b.skinIndex, weights: b.skinWeight,
    scalars: { _SOFTNESS: field.softness, _MAX_OFFSET: field.maxOffset, _DAMPING: field.damping } as Record<string, Float32Array> };
  let skinTexture: { uvs: Float32Array; image: Uint8Array; mimeType: 'image/png' | 'image/jpeg'; name: string } | undefined;
  if (skin) {
    const split = boxUvSplit(b.positions, b.indices, skin.repeat);
    mesh = { positions: expand(b.positions, 3, split.source), normals: expand(b.normals, 3, split.source), indices: split.indices,
      joints: expand(b.skinIndex, 4, split.source), weights: expand(b.skinWeight, 4, split.source),
      scalars: Object.fromEntries(Object.entries(mesh.scalars).map(([k, v]) => [k, expand(v, 1, split.source)])) };
    skinTexture = { uvs: split.uvs, image: skin.image, mimeType: skin.mimeType, name: skin.name };
  }
  return writeSkinnedGlb(
    { name, faceDecal, ...mesh, color: BODY_COLOR, materialName: 'body_blue', skinTexture },
    b.bones.map((x) => ({ name: x.name, parent: x.parent, head: x.head })),
    { format: BODY_GLB_FORMAT, units: 'meters', up: '+Y', front: '+Z', left: '+X', heightMeters: b.height, params, ...extras,
      handRig: { format: 'spare-body-hand-v1', motionFormat: 'hand-mocap-v1', joints: [...HAND_JOINTS], parents: [...HAND_PARENTS],
        maps: { Left: handMapping('l'), Right: handMapping('r') } },
      ...(skin ? { skinTexture: { format: 'spare-body-skin-v1', name: skin.name, repeatPerMeter: skin.repeat, mapping: 'box (per-triangle axis, TEXCOORD_0, REPEAT)',
        note: 'Vertices on axis changes are duplicated with identical position, normal, weights and scalars.', sourceVertices: b.positions.length / 3 } } : {}),
      ...(b.seams ? { seams: { format: b.seams.format, components: b.seams.components, boundaryEdges: b.seams.boundaryEdges, joints: b.seams.joints.map((j) => j.name) } } : {}),
      softness: { format: 'spare-body-softness-v1', settings, attributes: {
        _SOFTNESS: { unit: 'ratio', min: 0, max: 1 },
        _MAX_OFFSET: { unit: 'meters', description: 'Maximum secondary displacement; already scaled by softness.' },
        _DAMPING: { unit: 'ratio', min: 0, max: 1, description: 'Larger values settle faster.' },
      } } },
    'spare-body',
  );
}
