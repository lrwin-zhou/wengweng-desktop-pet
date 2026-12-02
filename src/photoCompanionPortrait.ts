import { loadHumanPortrait } from './humanPortrait';
import idle from './portraits/photo-companion/idle.png';
import mouse from './portraits/photo-companion/mouse.png';
import typing from './portraits/photo-companion/typing.png';
import sleep from './portraits/photo-companion/sleep.png';
import left from './portraits/photo-companion/left-arm.png';
import right from './portraits/photo-companion/right-arm.png';

export function loadPhotoCompanionPortrait() {
  return loadHumanPortrait([idle, typing, sleep, left, right, mouse], {
    bodyAnchor: { x: 322, y: 600 },
    scale: { x: 0.30, y: 0.34 },
    shoulders: { left: { x: 134, y: 436 }, right: { x: 510, y: 436 } },
    arms: {
      left: { root: { x: 104, y: 106 }, hand: { x: 418, y: 453 } },
      right: { root: { x: 382, y: 106 }, hand: { x: 69, y: 453 } },
    },
    sleeveFade: { start: 64, end: 166 },
    followArmAngle: true,
    minimumArmDrop: 44,
    // Keep the shirt front and shoulder joints. Animated sprites provide both sleeves.
    torsoClip: new Path2D(
      'M0 0 H630 V373 H573 C541 390 530 419 522 444 C508 489 499 545 498 623 ' +
      'H146 C145 545 136 489 122 444 C114 419 103 390 71 373 H0 Z',
    ),
  });
}
