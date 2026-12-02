import babaiFocus from './portraits/babai-focus.png';
import babaiLow from './portraits/babai-low.png';
import babaiLeft from './portraits/babai-left.png';
import babaiRight from './portraits/babai-right.png';
import feizaiLeft from './portraits/feizai-left.png';
import feizaiRight from './portraits/feizai-right.png';
import yorkieLeft from './portraits/yorkie-left.png';
import yorkieRight from './portraits/yorkie-right.png';
import bagelLeft from './portraits/bagel-left.png';
import bagelRight from './portraits/bagel-right.png';
import { isPortraitCat, PORTRAIT_BODIES, WENGWENG_EDITION, type PortraitId } from './portraitCats';
import type { HumanPortrait } from './humanPortrait';

type Point = { x: number; y: number };
type Side = 'left' | 'right';
type Eye = { x: number; y: number; rx: number; ry: number; angle: number };
const relaxedEyes: Eye[] = [
  { x: 247, y: 119, rx: 24, ry: 15, angle: 0.18 },
  { x: 311, y: 114, rx: 23, ry: 15, angle: -0.20 },
];
const dippingEyes: Eye[] = [
  { x: 243, y: 129, rx: 24, ry: 15, angle: 0.18 },
  { x: 308, y: 122, rx: 23, ry: 15, angle: -0.2 },
];
const loweredEyes: Eye[] = [
  { x: 240, y: 138, rx: 24, ry: 15, angle: 0.18 },
  { x: 305, y: 129, rx: 23, ry: 15, angle: -0.2 },
];
const devonEyes: Eye[] = [
  { x: 257, y: 262, rx: 54, ry: 38, angle: 0.14 },
  { x: 445, y: 257, rx: 53, ry: 38, angle: -0.21 },
];

const yorkieEyes: Eye[] = [
  { x: 202, y: 310, rx: 37, ry: 28, angle: 0.10 },
  { x: 348, y: 318, rx: 37, ry: 29, angle: -0.12 },
];
const bagelEyes: Eye[] = [
  { x: 177, y: 228, rx: 46, ry: 34, angle: 0.09 },
  { x: 315, y: 228, rx: 44, ry: 34, angle: -0.11 },
];

async function loadImage(src: string) {
  const image = new Image();
  image.src = src;
  await image.decode();
  return image;
}

const eyelidTextures = new WeakMap<Eye, HTMLCanvasElement>();

export function drawEyelid(ctx: CanvasRenderingContext2D, image: HTMLImageElement, eye: Eye, closure: number) {
  const { x, y, rx, ry, angle } = eye;
  let texture = eyelidTextures.get(eye);
  if (!texture) {
    texture = document.createElement('canvas');
    texture.width = rx * 2;
    texture.height = ry * 2;
    const layer = texture.getContext('2d')!;
    layer.drawImage(image, x - rx, y - ry * 2.5, rx * 2, ry * 1.35, 0, 0, rx * 2, ry * 2);
    layer.globalCompositeOperation = 'destination-in';
    layer.translate(rx, ry);
    layer.scale(rx, ry);
    const fade = layer.createRadialGradient(0, 0, 0.76, 0, 0, 1);
    fade.addColorStop(0, 'black');
    fade.addColorStop(1, 'transparent');
    layer.fillStyle = fade;
    layer.fillRect(-1, -1, 2, 2);
    eyelidTextures.set(eye, texture);
  }
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  ctx.drawImage(texture, 0, 0, rx * 2, ry * 2 * closure, -rx, -ry, rx * 2, ry * 2 * closure);
  ctx.globalAlpha *= Math.max(0, (closure - 0.7) / 0.3);
  ctx.beginPath();
  ctx.moveTo(-rx * 0.58, -ry * 0.07);
  ctx.quadraticCurveTo(0, ry * 0.60, rx * 0.58, -ry * 0.12);
  ctx.strokeStyle = '#100e10';
  ctx.lineWidth = ry * 0.15;
  ctx.lineCap = 'round';
  ctx.stroke();
  ctx.restore();
}

interface PortraitPose {
  image: HTMLImageElement;
  eyes: Eye[];
}

interface PortraitRig {
  rest: PortraitPose;
  focus?: PortraitPose;
  low?: PortraitPose;
  bodyWidth: number;
  bodyAnchor: number;
  hunchDepth?: number;
  paws: Record<Side, CanvasImageSource>;
  pawAnchors: Record<Side, number>;
  pawWidth: { base: number; reach: number; max: number; scale?: number; squash: number; padding: number };
  shoulderRoots?: Record<Side, Point>;
  mouseTrail?: boolean;
}

function featherShoulder(image: HTMLImageElement): HTMLCanvasElement {
  const layer = document.createElement('canvas');
  layer.width = image.width;
  layer.height = image.height;
  const ctx = layer.getContext('2d')!;
  ctx.drawImage(image, 0, 0);
  const mask = ctx.createLinearGradient(0, 0, 0, layer.height * 0.32);
  mask.addColorStop(0.10, 'transparent');
  mask.addColorStop(0.65, 'rgba(0, 0, 0, 0.69)');
  mask.addColorStop(1, 'black');
  ctx.globalCompositeOperation = 'destination-in';
  ctx.fillStyle = mask;
  ctx.fillRect(0, 0, layer.width, layer.height);
  return layer;
}

export async function loadCatPortraits(): Promise<CatPortraits> {
  const [images, people] = await Promise.all([
    Promise.all([
      PORTRAIT_BODIES.babai, babaiFocus, babaiLow, babaiLeft, babaiRight,
      PORTRAIT_BODIES.feizai, feizaiLeft, feizaiRight,
      PORTRAIT_BODIES.yorkie, yorkieLeft, yorkieRight,
      PORTRAIT_BODIES.bagel, bagelLeft, bagelRight,
    ].map(loadImage)),
    WENGWENG_EDITION ? Promise.all([
      import('./wengwengPortrait').then(({ loadWengwengPortrait }) => loadWengwengPortrait()),
      import('./azePortrait').then(({ loadAzePortrait }) => loadAzePortrait()),
      import('./photoCompanionPortrait').then(({ loadPhotoCompanionPortrait }) => loadPhotoCompanionPortrait()),
    ]).then(([wengweng, aze, photoCompanion]) => ({ wengweng, aze, 'photo-companion': photoCompanion })) : undefined,
  ]);
  const [body, focus, low, left, right, blackBody, blackLeft, blackRight, dogBody, dogLeft, dogRight, goldBody, goldLeft, goldRight] = images;
  return new CatPortraits({
    ...people,
    babai: {
      rest: { image: body, eyes: relaxedEyes }, focus: { image: focus, eyes: dippingEyes },
      low: { image: low, eyes: loweredEyes }, bodyWidth: 216, bodyAnchor: 0.605,
      paws: { left, right }, pawAnchors: { left: 0.71, right: 0.28 },
      pawWidth: { base: 31, reach: 0.15, max: 45, squash: 2, padding: 12 },
    },
    feizai: {
      rest: { image: blackBody, eyes: devonEyes }, bodyWidth: 178, bodyAnchor: 0.487, hunchDepth: 12,
      paws: { left: blackLeft, right: blackRight }, pawAnchors: { left: 0.67, right: 0.34 },
      pawWidth: { base: 31, reach: 0.15, max: 45, scale: 0.70, squash: 2, padding: 12 },
    },
    yorkie: {
      rest: { image: dogBody, eyes: yorkieEyes }, bodyWidth: 182, bodyAnchor: 0.365, hunchDepth: 8,
      paws: { left: dogLeft, right: dogRight }, pawAnchors: { left: 0.50, right: 0.46 },
      pawWidth: { base: 25, reach: 0.14, max: 43, squash: 1.5, padding: 12 }, mouseTrail: true,
    },
    bagel: {
      rest: { image: goldBody, eyes: bagelEyes }, bodyWidth: 176, bodyAnchor: 0.346, hunchDepth: 8,
      paws: { left: featherShoulder(goldLeft), right: featherShoulder(goldRight) },
      pawAnchors: { left: 0.52, right: 0.45 },
      pawWidth: { base: 23, reach: 0.13, max: 40, squash: 1.5, padding: 10 },
      shoulderRoots: { left: { x: 0.199, y: 0.552 }, right: { x: 0.480, y: 0.552 } }, mouseTrail: true,
    },
  });
}

type VisiblePortrait = PortraitRig | HumanPortrait;

export class CatPortraits {
  private selectedId = '';
  private previousRig: VisiblePortrait | undefined;
  private currentRig: VisiblePortrait | undefined;
  private visibleRig: VisiblePortrait | undefined;
  private switchStartedAt = 0;
  private pawTuck = 0;
  private eyesClosed = 0;
  private lastEyeFrameAt = 0;
  private typing = false;
  private mouseActive = false;
  private closed = false;
  private readonly shoulders: Record<Side, Point> = { left: { x: 0, y: 0 }, right: { x: 0, y: 0 } };

  constructor(private readonly rigs: Partial<Record<PortraitId, VisiblePortrait>>) {}

  get showsMouseTrail(): boolean {
    const rig = this.visibleRig;
    return rig !== undefined && ('prepareFrame' in rig || rig.mouseTrail === true);
  }

  get singleArmLayer(): boolean {
    const rig = this.visibleRig;
    return rig !== undefined && 'prepareFrame' in rig && rig.singleArmLayer;
  }

  get active(): boolean {
    return this.currentRig !== undefined;
  }

  get moving(): boolean {
    return this.previousRig !== undefined;
  }

  select(id: string, now: number): boolean {
    if (id === this.selectedId) return false;
    this.selectedId = id;
    const next = isPortraitCat(id) ? this.rigs[id] : undefined;
    const current = this.currentRig;
    this.currentRig = next;
    this.previousRig = next && current && !this.previousRig &&
      !window.matchMedia('(prefers-reduced-motion: reduce)').matches ? current : undefined;
    this.visibleRig = this.previousRig ?? next;
    this.switchStartedAt = now;
    return true;
  }

  prepareFrame(ctx: CanvasRenderingContext2D, now: number, base: Point, travel: number, closed: boolean, typing: boolean, mouseActive: boolean): void {
    const elapsed = now - this.switchStartedAt;
    const dt = Math.min(100, Math.max(0, now - this.lastEyeFrameAt));
    this.lastEyeFrameAt = now;
    this.typing = typing;
    this.mouseActive = mouseActive;
    this.closed = closed;
    this.eyesClosed = closed ? Math.min(1, this.eyesClosed + dt / 220) : Math.max(0, this.eyesClosed - dt / 140);
    this.pawTuck = 0;
    if (!this.previousRig) return;
    if (elapsed >= 840) {
      this.previousRig = undefined;
      this.visibleRig = this.currentRig;
      return;
    }

    let x = 0;
    let y = 0;
    let tilt = 0;
    let squash = 0;
    this.visibleRig = elapsed < 400 ? this.previousRig : this.currentRig;
    if (elapsed < 115) {
      squash = 0.12 * (elapsed / 115) ** 2;
    } else if (elapsed < 400) {
      const flight = (elapsed - 115) / 285;
      const arc = Math.sin(Math.PI * flight);
      x = -travel * flight ** 1.3;
      y = -48 * arc;
      tilt = -0.17 * arc;
      squash = 0.12 * Math.max(0, 1 - 7 * flight);
      this.pawTuck = 0.85 * arc;
    } else if (elapsed < 700) {
      const flight = (elapsed - 400) / 300;
      const arc = Math.sin(Math.PI * flight);
      x = travel * (1 - flight) ** 2;
      y = -46 * arc;
      tilt = 0.13 * arc;
      this.pawTuck = 0.8 * arc;
    } else {
      squash = 0.12 * Math.sin(Math.PI * (elapsed - 700) / 140);
    }
    ctx.translate(base.x + x, base.y + y + 7);
    ctx.rotate(tilt);
    ctx.scale(1 + squash * 0.44, 1 - squash);
    ctx.translate(-base.x, -base.y - 7);
  }

  drawBody(ctx: CanvasRenderingContext2D, top: Point, base: Point, breath: number, hunch: number): void {
    const rig = this.visibleRig;
    if (!rig) return;
    if ('prepareFrame' in rig) {
      rig.prepareFrame(this.lastEyeFrameAt, this.closed, this.typing, this.mouseActive);
      rig.drawBody(ctx, top, base, breath, hunch);
      return;
    }
    const pose = (hunch > 0.58 ? rig.low : hunch > 0.25 ? rig.focus : undefined) ?? rig.rest;
    const { image, eyes } = pose;
    const width = rig.bodyWidth;
    const height = width * image.height / image.width - breath * 0.4 - (rig.hunchDepth ?? 0) * hunch;
    const x = base.x + (top.x - base.x) * 0.28;
    const y = base.y + 6;
    const angle = (top.x - base.x) * 0.0014;
    if (rig.shoulderRoots) {
      const cos = Math.cos(angle);
      const sin = Math.sin(angle);
      for (const side of ['left', 'right'] as const) {
        const root = rig.shoulderRoots[side];
        const dx = (root.x - rig.bodyAnchor) * width;
        const dy = (root.y - 1) * height;
        this.shoulders[side].x = x + dx * cos - dy * sin;
        this.shoulders[side].y = y + dx * sin + dy * cos;
      }
    }
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(angle);
    ctx.translate(-width * rig.bodyAnchor, -height);
    ctx.scale(width / image.width, height / image.height);
    ctx.drawImage(image, 0, 0);
    if (this.eyesClosed > 0) {
      const amount = this.eyesClosed * this.eyesClosed * (3 - 2 * this.eyesClosed);
      for (const eye of eyes) drawEyelid(ctx, image, eye, amount);
    }
    ctx.restore();
  }

  drawPaw(ctx: CanvasRenderingContext2D, side: Side, shoulder: Point, tip: Point, squash = 0): void {
    const rig = this.visibleRig;
    if (!rig) return;
    if ('prepareFrame' in rig) {
      rig.drawPaw(ctx, side, tip, squash);
      return;
    }
    const root = rig.shoulderRoots ? this.shoulders[side] : shoulder;
    const dx = (tip.x - root.x) * (1 - this.pawTuck * 0.4);
    const dy = (tip.y - root.y) * (1 - this.pawTuck * 0.6);
    const shape = rig.pawWidth;
    const height = Math.hypot(dx, dy) + shape.padding;
    const width = Math.min(shape.max, shape.base + height * shape.reach) * (shape.scale ?? 1) + squash * shape.squash;
    ctx.save();
    ctx.translate(root.x + dx, root.y + dy);
    ctx.rotate(Math.atan2(dy, dx) - Math.PI / 2);
    ctx.drawImage(rig.paws[side], -width * rig.pawAnchors[side], -height + 3, width, height);
    ctx.restore();
  }
}
