import { defaultSkinTexture, type SkinTextureSettings } from '../model/skinTexture';
export function skinTexturePanel(parent: HTMLElement, initial: SkinTextureSettings, change: (settings: SkinTextureSettings, nipplesUnlocked: boolean) => Promise<void>) {
  const host = document.createElement('details'); host.className = 'g1'; host.open = false;
  host.innerHTML = '<summary>肌テクスチャ</summary>'; parent.appendChild(host);
  const enabledLabel = document.createElement('label'), enabled = document.createElement('input'); enabled.type = 'checkbox'; enabled.id = 'skinTextureEnabled';
  enabledLabel.append(enabled, ' 肌テクスチャを表示'); host.appendChild(enabledLabel);
  const actions = document.createElement('div'); actions.className = 'line'; host.appendChild(actions);
  const fileLabel = document.createElement('label'); fileLabel.className = 'btn'; fileLabel.textContent = '肌の画像を選ぶ';
  const input = document.createElement('input'); input.type = 'file'; input.accept = 'image/png,image/jpeg,image/webp'; input.hidden = true; fileLabel.appendChild(input);
  const sample = document.createElement('button'); sample.className = 'btn'; sample.textContent = 'サンプルを貼る';
  const remove = document.createElement('button'); remove.className = 'btn'; remove.textContent = '画像を外す'; actions.append(fileLabel, sample, remove);
  const repeatLabel = document.createElement('label'); repeatLabel.htmlFor = 'skinTextureRepeat'; repeatLabel.textContent = '繰り返し（1mあたり）';
  const repeat = document.createElement('input'); repeat.id = 'skinTextureRepeat'; repeat.type = 'range'; repeat.min = '1'; repeat.max = '20'; repeat.step = '0.5';
  const value = document.createElement('output'); value.setAttribute('for', repeat.id); host.append(repeatLabel, repeat, value);
  const preview = document.createElement('img'); preview.alt = '肌テクスチャの見本'; preview.width = 64; preview.height = 64; preview.style.cssText = 'display:block;border-radius:6px;margin-top:8px'; host.appendChild(preview);
  const status = document.createElement('p'); status.className = 'note'; status.setAttribute('role', 'status'); host.appendChild(status);
  const note = document.createElement('p'); note.className = 'note'; note.textContent = '画像は体の設定と一緒に保存できます。表示しているときは、GLBにも肌の画像と貼り方（UV）を入れて書き出します。色で塗る機能は表示用で、GLBには含まれません。'; host.appendChild(note);
  const colorBox = document.createElement('div'); colorBox.className = 'g2'; colorBox.style.marginTop = '10px'; host.appendChild(colorBox);
  const colorTitle = document.createElement('div'); colorTitle.textContent = '色で塗る'; colorTitle.style.fontWeight = '600'; colorBox.appendChild(colorTitle);
  const paintLine = document.createElement('div'); paintLine.className = 'line'; colorBox.appendChild(paintLine);
  const paintEnabledLabel = document.createElement('label'), paintEnabled = document.createElement('input'); paintEnabled.type = 'checkbox'; paintEnabled.id = 'paintEnabled';
  paintEnabledLabel.append(paintEnabled, ' 全身を色で塗る（テクスチャより優先）');
  const paintColor = document.createElement('input'); paintColor.type = 'color'; paintColor.id = 'paintColor'; paintColor.title = '全身の色';
  paintLine.append(paintEnabledLabel, paintColor);
  const nippleBox = document.createElement('div'); nippleBox.id = 'nippleColorBox'; nippleBox.hidden = true; colorBox.appendChild(nippleBox);
  const nippleLine = document.createElement('div'); nippleLine.className = 'line'; nippleBox.appendChild(nippleLine);
  const nippleEnabledLabel = document.createElement('label'), nippleEnabled = document.createElement('input'); nippleEnabled.type = 'checkbox'; nippleEnabled.id = 'nippleEnabled';
  nippleEnabledLabel.append(nippleEnabled, ' 乳頭付近だけ別の色にする');
  const nippleColor = document.createElement('input'); nippleColor.type = 'color'; nippleColor.id = 'nippleColor'; nippleColor.title = '乳頭付近の色';
  nippleLine.append(nippleEnabledLabel, nippleColor);
  const imageLine = document.createElement('div'); imageLine.className = 'line'; nippleBox.appendChild(imageLine);
  const imageLabel = document.createElement('label'); imageLabel.className = 'btn'; imageLabel.textContent = '乳頭まわりの画像を選ぶ';
  const nippleFile = document.createElement('input');
  nippleFile.id = 'nippleImage'; nippleFile.type = 'file'; nippleFile.accept = input.accept; nippleFile.hidden = true;
  imageLabel.appendChild(nippleFile);
  const removeNippleImage = document.createElement('button'); removeNippleImage.className = 'btn'; removeNippleImage.textContent = '乳頭の画像を外す';
  imageLine.append(imageLabel, removeNippleImage);
  const imageStatus = document.createElement('span'); imageStatus.setAttribute('role', 'status'); nippleBox.appendChild(imageStatus);
  let unlocked = false;
  let settings = { ...initial }, version = 0;
  const sync = () => {
    enabled.checked = settings.enabled; enabled.disabled = !settings.source;
    repeat.value = String(settings.repeat); value.textContent = `${settings.repeat} 回`;
    preview.hidden = !settings.source; if (settings.source) preview.src = settings.source; else preview.removeAttribute('src');
    status.textContent = settings.source ? settings.name : '画像なし';
    paintEnabled.checked = settings.paintEnabled; paintColor.value = settings.paintColor;
    nippleEnabled.checked = settings.nippleEnabled; nippleColor.value = settings.nippleColor;
    nippleBox.hidden = !unlocked;
    removeNippleImage.disabled = !settings.nippleImage;
  };
  const apply = async () => { sync(); try { await change({ ...settings }, unlocked); } catch (error) { status.textContent = error instanceof Error ? error.message : String(error); } };
  enabled.addEventListener('change', () => { settings.enabled = enabled.checked; void apply(); });
  repeat.addEventListener('input', () => { settings.repeat = Number(repeat.value); void apply(); });
  paintEnabled.addEventListener('change', () => { settings.paintEnabled = paintEnabled.checked; void apply(); });
  paintColor.addEventListener('input', () => { settings.paintColor = paintColor.value; settings.paintEnabled = true; void apply(); });
  nippleEnabled.addEventListener('change', () => { settings.nippleEnabled = nippleEnabled.checked; void apply(); });
  nippleColor.addEventListener('input', () => { settings.nippleColor = nippleColor.value; settings.nippleEnabled = true; void apply(); });
  let imageVersion = 0;
  nippleFile.addEventListener('change', async () => {
    const file = nippleFile.files?.[0]; nippleFile.value = '';
    if (!file || !unlocked) return;
    const token = ++imageVersion;
    const url = URL.createObjectURL(file);
    try {
      if (file.size > 30 * 1024 * 1024) throw new Error('30MB以下の画像を選んでください。');
      const image = new Image(); image.src = url; await image.decode();
      if (token !== imageVersion) return;
      const scale = Math.min(1, 512 / Math.max(image.naturalWidth, image.naturalHeight));
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
      canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
      canvas.getContext('2d')!.drawImage(image, 0, 0, canvas.width, canvas.height);
      settings.nippleImage = canvas.toDataURL('image/png');
      imageStatus.textContent = '';
      await apply();
    } catch (error) {
      if (token === imageVersion) imageStatus.textContent = error instanceof Error ? error.message : '画像を開けませんでした。';
    } finally { URL.revokeObjectURL(url); }
  });
  removeNippleImage.addEventListener('click', () => {
    imageVersion++;
    delete settings.nippleImage;
    imageStatus.textContent = '';
    void apply();
  });
  sample.addEventListener('click', () => { version++; settings = { ...defaultSkinTexture(), enabled: true, repeat: settings.repeat, paintEnabled: settings.paintEnabled, paintColor: settings.paintColor, nippleEnabled: settings.nippleEnabled, nippleColor: settings.nippleColor, nippleImage: settings.nippleImage }; void apply(); });
  remove.addEventListener('click', () => { version++; settings = { ...settings, source: null, enabled: false, name: '' }; void apply(); });
  input.addEventListener('change', async () => {
    const file = input.files?.[0]; input.value = ''; if (!file) return;
    const token = ++version; let url = '';
    try {
      if (file.size > 30 * 1024 * 1024) throw new Error('30MB以下の画像を選んでください。');
      url = URL.createObjectURL(file);
      const image = new Image(); image.src = url; await image.decode(); if (token !== version) return;
      const scale = Math.min(1, 2048 / Math.max(image.naturalWidth, image.naturalHeight));
      const canvas = document.createElement('canvas'); canvas.width = Math.max(1, Math.round(image.naturalWidth * scale)); canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
      const ctx = canvas.getContext('2d')!; ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, canvas.width, canvas.height); ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
      settings = { ...settings, source: canvas.toDataURL('image/jpeg', 0.93), name: file.name, enabled: true }; await apply();
    } catch (error) { if (token === version) status.textContent = error instanceof Error ? error.message : String(error); }
    finally { if (url) URL.revokeObjectURL(url); }
  });
  sync();
  return { unlock() { if (!unlocked) { unlocked = true; void apply(); } }, isUnlocked: () => unlocked, set(next: SkinTextureSettings) { version++; imageVersion++; imageStatus.textContent = ''; settings = { ...next }; sync(); } };
}
