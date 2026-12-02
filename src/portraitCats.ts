import portraits from './portraits/cats.json';
import babai from './portraits/babai.png';
import feizai from './portraits/feizai.png';
import yorkie from './portraits/yorkie.png';
import bagel from './portraits/bagel.png';
import wengweng from './portraits/wengweng/skin.json';
import wengwengImage from './portraits/wengweng/smile.png';
import aze from './portraits/aze/skin.json';
import azeImage from './portraits/aze/idle.png';
import photoCompanion from './portraits/photo-companion/skin.json';
import photoCompanionImage from './portraits/photo-companion/idle.png';
import type { CatSkinConfig } from './catSkins';

export const WENGWENG_EDITION = import.meta.env.VITE_WENGWENG_APP === '1';
export const DEFAULT_PORTRAIT_ID = WENGWENG_EDITION ? wengweng.id : 'babai';
const cats = portraits as CatSkinConfig[];
export const PORTRAIT_CATS: CatSkinConfig[] = WENGWENG_EDITION
  ? [wengweng, ...cats.filter(({ id }) => id === 'babai' || id === 'feizai'), aze, photoCompanion]
  : cats;
export const PORTRAIT_BODIES = { babai, feizai, yorkie, bagel, wengweng: wengwengImage, aze: azeImage, 'photo-companion': photoCompanionImage };
export type PortraitId = keyof typeof PORTRAIT_BODIES;

export function isPortraitCat(id: string): id is PortraitId {
  return PORTRAIT_CATS.some((cat) => cat.id === id);
}
