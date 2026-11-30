import sampleSkin from '../assets/sampleSkin';
// 新型女性's skin (user-supplied tile, 2026-11-29), embedded so the offline HTML keeps working
import newFemaleSkin from '../assets/new_female_skin.webp?inline';
export interface SkinTextureSettings {
  source: string | null; name: string; enabled: boolean; repeat: number;
  /** paint the whole body one colour (instead of the texture) */
  paintEnabled: boolean; paintColor: string;
  /** a different colour around the nipples (the controls are shown after the pass code) */
  nippleEnabled: boolean; nippleColor: string; nippleImage?: string;
}
export const DEFAULT_PAINT = '#d9b5a3', DEFAULT_NIPPLE = '#b9766d';
const colorOk = (c: unknown, fallback: string) => typeof c === 'string' && /^#[0-9a-fA-F]{6}$/.test(c) ? c.toLowerCase() : fallback;
/** the pass code that reveals the nipple colour: the digit 3, half- or full-width */
export const isPassCode = (text: string) => text.normalize('NFKC').trim() === '3';
export const defaultSkinTexture = (): SkinTextureSettings => ({ source: sampleSkin, name: 'サンプル肌テクスチャ', enabled: false, repeat: 6, paintEnabled: false, paintColor: DEFAULT_PAINT, nippleEnabled: false, nippleColor: DEFAULT_NIPPLE });
/** 新型女性 starts with this skin shown */
export const newFemaleSkinTexture = (): SkinTextureSettings => ({ source: newFemaleSkin, name: '新型女性の肌', enabled: true, repeat: 6, paintEnabled: false, paintColor: DEFAULT_PAINT, nippleEnabled: false, nippleColor: DEFAULT_NIPPLE });
export const isNewFemaleSkin = (s: SkinTextureSettings) => s.source === newFemaleSkin;
export function normalizeSkinTexture(input?: SkinTextureSettings | null): SkinTextureSettings {
  if (input == null) return defaultSkinTexture();
  if (input.source != null && (typeof input.source !== 'string' || input.source.length > 16 * 1024 * 1024 || !/^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/]+=*$/.test(input.source))) throw new Error('肌テクスチャの保存画像が不正です。');
  const nippleImage = input.nippleImage;
  if (nippleImage != null && (typeof nippleImage !== 'string' || nippleImage.length > 4 * 1024 * 1024 || !/^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/]+=*$/.test(nippleImage))) throw new Error('乳頭の保存画像が不正です。');
  return { ...(nippleImage ? { nippleImage } : {}), source: input.source ?? null, name: typeof input.name === 'string' ? input.name.slice(0, 200) : '肌テクスチャ',
    enabled: input.enabled !== false && !!input.source, repeat: Number.isFinite(input.repeat) ? Math.min(20, Math.max(1, input.repeat)) : 6,
    paintEnabled: input.paintEnabled === true, paintColor: colorOk(input.paintColor, DEFAULT_PAINT), nippleEnabled: input.nippleEnabled === true, nippleColor: colorOk(input.nippleColor, DEFAULT_NIPPLE) };
}
