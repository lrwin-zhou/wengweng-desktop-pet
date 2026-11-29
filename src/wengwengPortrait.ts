import smileUrl from './portraits/wengweng/smile.png';
import glanceUrl from './portraits/wengweng/glance.png';
import sleepUrl from './portraits/wengweng/sleep.png';
import leftUrl from './portraits/wengweng/left-arm.png';
import rightUrl from './portraits/wengweng/right-arm.png';

import { loadHumanPortrait } from './humanPortrait';

export function loadWengwengPortrait() {
  return loadHumanPortrait([smileUrl, glanceUrl, sleepUrl, leftUrl, rightUrl], {
    bodyAnchor: { x: 214, y: 719 },
    scale: { x: 0.325, y: 0.325 },
    shoulders: { left: { x: 61, y: 440 }, right: { x: 369, y: 440 } },
    arms: {
      left: { root: { x: 123, y: 80 }, hand: { x: 339, y: 407 } },
      right: { root: { x: 282, y: 80 }, hand: { x: 65, y: 407 } },
    },
    sleeveFade: { start: 37, end: 166 },
  });
}
