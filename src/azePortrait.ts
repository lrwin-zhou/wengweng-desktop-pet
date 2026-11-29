import { loadHumanPortrait } from './humanPortrait';
import idle from './portraits/aze/idle.png';
import typing from './portraits/aze/typing.png';
import sleep from './portraits/aze/sleep.png';
import left from './portraits/aze/left-arm.png';
import right from './portraits/aze/right-arm.png';

export function loadAzePortrait() {
  return loadHumanPortrait([idle, typing, sleep, left, right], {
    bodyAnchor: { x: 256, y: 586 },
    scale: { x: 0.36, y: 0.39 },
    shoulders: { left: { x: 65, y: 398 }, right: { x: 447, y: 397 } },
    arms: {
      left: { root: { x: 144, y: 76 }, hand: { x: 415, y: 365 } },
      right: { root: { x: 371, y: 76 }, hand: { x: 102, y: 365 } },
    },
    sleeveFade: { start: 49, end: 145 },
  });
}
