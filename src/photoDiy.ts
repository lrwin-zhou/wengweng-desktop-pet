import { invoke } from '@tauri-apps/api/core';
import type { CatSkinConfig } from './catSkins';
import { t } from './i18n';

const colorFields = [
  ['furColor', 'coat'], ['maskColor', 'face'], ['bellyBibColor', 'chest'],
  ['eyeColorTop', 'eyes'], ['pawColor', 'paws'], ['tailColor', 'tail'],
] as const;

const errorKeys: Record<string, string> = {
  unsupported: 'unsupported', image: 'bad_image', 'no-cat': 'no_cat',
  face: 'face_not_found', model: 'model_failed', name: 'bad_name', save: 'save_failed',
};

interface CatPhotoDraft {
  skin: CatSkinConfig;
  preview: string;
}

export async function setupPhotoDiy(selectCat: (id: string) => Promise<void>): Promise<void> {
  const section = document.querySelector<HTMLElement>('#photo-diy');
  if (!section || !(await invoke<boolean>('cat_photo_supported').catch(() => false))) return;

  const pickButton = section.querySelector<HTMLButtonElement>('#photo-diy-pick')!;
  const saveButton = section.querySelector<HTMLButtonElement>('#photo-diy-save')!;
  const form = section.querySelector<HTMLFormElement>('#photo-diy-draft')!;
  const name = section.querySelector<HTMLInputElement>('#photo-diy-name')!;
  const preview = section.querySelector<HTMLImageElement>('#photo-diy-preview')!;
  const status = section.querySelector<HTMLParagraphElement>('#photo-diy-status')!;
  const colors = section.querySelector<HTMLDivElement>('#photo-diy-colors')!;
  let draft: CatSkinConfig | null = null;

  const clearPreview = () => {
    preview.removeAttribute('src');
  };
  const setStatus = (key: string, error = false) => {
    status.textContent = t(`photo.${key}`);
    status.dataset.state = key;
    status.classList.toggle('photo-diy-error', error);
  };
  const showError = (error: unknown, fallback: string) => {
    const code = typeof error === 'string' ? error : '';
    setStatus(errorKeys[code] ?? fallback, true);
  };

  pickButton.onclick = async () => {
    pickButton.disabled = true;
    saveButton.disabled = true;
    setStatus('analyzing');
    try {
      const result = await invoke<CatPhotoDraft | null>('choose_cat_photo');
      if (!result) {
        setStatus(draft ? 'ready' : 'hint');
        return;
      }
      draft = result.skin;
      name.value = t('photo.default_name');
      colors.replaceChildren();
      for (const [field, key] of colorFields) {
        const value = draft[field];
        if (!value) continue;
        const label = document.createElement('label');
        const caption = document.createElement('span');
        caption.dataset.i18n = `photo.${key}`;
        caption.textContent = t(`photo.${key}`);
        const input = document.createElement('input');
        input.type = 'color';
        input.value = value;
        input.oninput = () => {
          if (!draft) return;
          draft[field] = input.value;
          if (field === 'eyeColorTop') draft.eyeColorBottom = input.value;
        };
        label.append(input, caption);
        colors.append(label);
      }
      if (result.preview) preview.src = `data:image/jpeg;base64,${result.preview}`;
      else clearPreview();
      form.hidden = false;
      setStatus('ready');
    } catch (error) {
      showError(error, 'model_failed');
    } finally {
      pickButton.disabled = false;
      saveButton.disabled = false;
    }
  };

  form.onsubmit = async (event) => {
    event.preventDefault();
    if (!draft || saveButton.disabled) return;
    saveButton.disabled = true;
    pickButton.disabled = true;
    try {
      const saved = await invoke<CatSkinConfig>('save_photo_cat', { draft, name: name.value });
      draft = null;
      form.hidden = true;
      clearPreview();
      await selectCat(saved.id);
      const active = await invoke<{ catBreed: string }>('get_settings').catch(() => null);
      setStatus(active?.catBreed === saved.id ? 'saved' : 'saved_choose');
    } catch (error) {
      showError(error, 'save_failed');
    } finally {
      saveButton.disabled = false;
      pickButton.disabled = false;
    }
  };

  window.addEventListener('pagehide', clearPreview, { once: true });
  setStatus('hint');
  section.hidden = false;
}
