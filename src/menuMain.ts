import './petSettings.css';
import { invoke } from '@tauri-apps/api/core';
import { listen } from '@tauri-apps/api/event';
import type { CatSkinConfig } from './catSkins';
import { applyDomTranslations, setActiveLocale, t } from './i18n';
import { setupPhotoDiy } from './photoDiy';
import { DEFAULT_PORTRAIT_ID, PORTRAIT_BODIES, PORTRAIT_CATS, WENGWENG_EDITION, isPortraitCat } from './portraitCats';

interface MenuSettings extends Record<string, unknown> {
  catBreed: string;
  scale: number;
  opacity?: number;
  alwaysOnTop: boolean;
  language?: string;
}

type MenuChange = Partial<Pick<MenuSettings, 'catBreed' | 'scale' | 'opacity' | 'alwaysOnTop'>>;

const catChoices = document.querySelector('#breed-pills')!;
const scaleSlider = document.querySelector<HTMLInputElement>('#scale-slider')!;
const opacitySlider = document.querySelector<HTMLInputElement>('#opacity-slider')!;
const scaleValue = document.querySelector<HTMLButtonElement>('#scale-value')!;
const opacityValue = document.querySelector<HTMLButtonElement>('#opacity-value')!;
const alwaysOnTop = document.querySelector<HTMLInputElement>('#always-on-top')!;
const diagnoseInput = document.querySelector<HTMLButtonElement>('#diagnose-input')!;
const menuStatus = document.querySelector<HTMLElement>('#settings-status')!;
const tabs = Array.from(document.querySelectorAll<HTMLButtonElement>('[role="tab"]'));
const previewing = new Set<HTMLInputElement>();

let settings: MenuSettings = { catBreed: DEFAULT_PORTRAIT_ID, scale: 1, opacity: 1, alwaysOnTop: true, language: 'auto' };
let backendLocale: string | null = null;
let updates = Promise.resolve();

function showStatus(message = ''): void {
  menuStatus.textContent = message;
  menuStatus.hidden = message === '';
}

function selectTab(tab: HTMLButtonElement): void {
  for (const candidate of tabs) {
    const selected = candidate === tab;
    candidate.setAttribute('aria-selected', String(selected));
    candidate.tabIndex = selected ? 0 : -1;
    document.getElementById(candidate.getAttribute('aria-controls')!)!.hidden = !selected;
  }
}

function updateSelection(): void {
  for (const button of catChoices.querySelectorAll<HTMLButtonElement>('button[data-cat]')) {
    button.setAttribute('aria-pressed', String(button.dataset.cat === settings.catBreed));
  }
}

function renderCats(cats: CatSkinConfig[]): void {
  catChoices.classList.toggle('compact', cats.length > 2);
  catChoices.replaceChildren(...cats.map((cat) => {
    const button = document.createElement('button');
    button.className = 'cat-choice';
    button.type = 'button';
    button.dataset.cat = cat.id;
    if (isPortraitCat(cat.id)) {
      const photo = document.createElement('img');
      photo.alt = '';
      photo.src = PORTRAIT_BODIES[cat.id];
      button.append(photo);
    } else {
      const icon = document.createElement('span');
      icon.className = 'cat-choice-icon';
      icon.setAttribute('aria-hidden', 'true');
      icon.textContent = cat.emoji ?? '🐱';
      button.append(icon);
    }
    const name = document.createElement('span');
    name.textContent = cat.name;
    button.append(name);
    button.addEventListener('click', () => { void save({ catBreed: cat.id }); });
    return button;
  }));
  updateSelection();
}

function syncSettings(next: MenuSettings): void {
  settings = next;
  setActiveLocale(settings.language, backendLocale);
  applyDomTranslations();
  updateSelection();
  alwaysOnTop.checked = settings.alwaysOnTop;
  if (!previewing.has(scaleSlider)) setSlider(scaleSlider, scaleValue, settings.scale);
  if (!previewing.has(opacitySlider)) setSlider(opacitySlider, opacityValue, settings.opacity ?? 1);
}

function save(change: MenuChange): Promise<void> {
  const pending = updates.then(async () => {
    // The native endpoint accepts the entire settings record. Merge into the latest
    // record so settings managed elsewhere keep their saved values.
    const latest = await invoke<MenuSettings>('get_settings');
    const saved = await invoke<MenuSettings>('update_settings', { patch: { ...latest, ...change } });
    showStatus();
    syncSettings(saved);
  });
  updates = pending.catch(() => {
    showStatus(t('photo.save_failed'));
    syncSettings(settings);
  });
  return updates;
}

function setSlider(slider: HTMLInputElement, value: HTMLButtonElement, fraction: number): void {
  slider.value = String(Math.round(fraction * 100));
  value.textContent = `${slider.value}%`;
}

function wireSlider(
  slider: HTMLInputElement,
  label: HTMLButtonElement,
  name: 'scale' | 'opacity',
): void {
  slider.addEventListener('input', () => {
    previewing.add(slider);
    label.textContent = `${slider.value}%`;
    void invoke(`preview_${name}`, { [name]: slider.valueAsNumber / 100 }).catch(() => {});
  });
  slider.addEventListener('change', () => {
    const fraction = slider.valueAsNumber / 100;
    void save({ [name]: fraction }).then(() => {
      previewing.delete(slider);
      syncSettings(settings);
    });
  });
  slider.addEventListener('pointercancel', () => {
    previewing.delete(slider);
    const fraction = settings[name] ?? 1;
    setSlider(slider, label, fraction);
    void invoke(`preview_${name}`, { [name]: fraction }).catch(() => {});
  });
  label.addEventListener('click', () => { void save({ [name]: 1 }); });
}

function run(command: string): void {
  void invoke(command).catch(() => showStatus(t('photo.save_failed')));
}

async function refresh(): Promise<void> {
  const [latest, cats, locale] = await Promise.all([
    invoke<MenuSettings>('get_settings'),
    invoke<CatSkinConfig[]>('get_cats'),
    invoke<string>('get_resolved_locale').catch(() => ''),
  ]);
  backendLocale = locale || null;
  renderCats(cats);
  syncSettings(latest);
}

async function bootstrap(): Promise<void> {
  if (WENGWENG_EDITION) document.title = '嗡嗡桌宠 · 设置';
  renderCats(PORTRAIT_CATS);
  syncSettings(settings);
  try {
    await refresh();
  } catch {
    return;
  }

  for (const [index, tab] of tabs.entries()) {
    tab.addEventListener('click', () => selectTab(tab));
    tab.addEventListener('keydown', (event) => {
      if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
      event.preventDefault();
      const next = tabs[(index + 1) % tabs.length];
      selectTab(next);
      next.focus();
    });
  }
  document.querySelector('#btn-close-menu')!.addEventListener('click', () => run('close_context_menu'));
  document.querySelector('#quit-app')!.addEventListener('click', () => run('quit_app'));
  document.querySelector('#reset-position')!.addEventListener('click', () => run('reset_position'));
  diagnoseInput.addEventListener('click', () => run('diagnose_macos_input'));
  alwaysOnTop.addEventListener('change', () => { void save({ alwaysOnTop: alwaysOnTop.checked }); });
  window.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') run('close_context_menu');
  });
  wireSlider(scaleSlider, scaleValue, 'scale');
  wireSlider(opacitySlider, opacityValue, 'opacity');
  void setupPhotoDiy((id) => save({ catBreed: id }));

  const status = await invoke<{ macInputDiag?: boolean }>('get_admin_status').catch(() => null);
  diagnoseInput.hidden = status?.macInputDiag !== true;
  await Promise.all([
    listen<MenuSettings>('kuro-settings', ({ payload }) => syncSettings(payload)),
    listen<CatSkinConfig[]>('kuro-cats', ({ payload }) => renderCats(payload)),
    listen('kuro-menu-opened', () => { void refresh().catch(() => {}); }),
  ]);
}

void bootstrap();
