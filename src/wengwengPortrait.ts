import smileUrl from './portraits/wengweng/smile.png';
import glanceUrl from './portraits/wengweng/glance.png';
import sleepUrl from './portraits/wengweng/sleep.png';
import leftUrl from './portraits/wengweng/left-arm.png';
import rightUrl from './portraits/wengweng/right-arm.png';

type Point = { x: number; y: number };
type Side = 'left' | 'right';
type Expression = 'smile' | 'glance' | 'sleep';

async function loadImage(url: string): Promise<HTMLImageElement> {
  const image = new Image();
  image.src = url;
  await image.decode();
  return image;
}

function blendSleeve(image: HTMLImageElement): HTMLCanvasElement {
  const layer = document.createElement('canvas');
  layer.width = image.width;
  layer.height = image.height;
  const ctx = layer.getContext('2d')!;
  ctx.drawImage(image, 0, 0);
  const fade = ctx.createLinearGradient(0, 37, 0, 166);
  fade.addColorStop(0, 'transparent');
  fade.addColorStop(1, 'black');
  ctx.globalCompositeOperation = 'destination-in';
  ctx.fillStyle = fade;
  ctx.fillRect(0, 0, layer.width, layer.height);
  return layer;
}

export async function loadWengwengPortrait(): Promise<WengwengPortrait> {
  const [smile, glance, sleep, left, right] = await Promise.all(
    [smileUrl, glanceUrl, sleepUrl, leftUrl, rightUrl].map(loadImage),
  );
  return new WengwengPortrait({ smile, glance, sleep }, left, right);
}

export class WengwengPortrait {
  private readonly arms;
  private readonly shoulders: Record<Side, Point> = { left: { x: 0, y: 0 }, right: { x: 0, y: 0 } };
  private glanceUntil = 0;
  private current: Expression = 'smile';
  private previous: Expression = 'smile';
  private changedAt = 0;
  private now = 0;

  constructor(private readonly faces: Record<Expression, HTMLImageElement>, left: HTMLImageElement, right: HTMLImageElement) {
    this.arms = {
      left: { image: blendSleeve(left), root: { x: 123, y: 80 }, hand: { x: 339, y: 407 } },
      right: { image: blendSleeve(right), root: { x: 282, y: 80 }, hand: { x: 65, y: 407 } },
    };
  }

  prepareFrame(now: number, eyesClosed: boolean, typing: boolean): void {
    this.now = now;
    const next = eyesClosed ? 'sleep' : typing || now < this.glanceUntil ? 'glance' : 'smile';
    if (next !== this.current) {
      this.previous = this.current;
      this.current = next;
      this.changedAt = now;
    }
  }

  glance(): void {
    this.glanceUntil = performance.now() + 1_800;
  }

  drawBody(ctx: CanvasRenderingContext2D, top: Point, base: Point, breath: number, hunch: number): void {
    const scaleX = 0.325;
    const scaleY = scaleX - hunch * 0.015 - breath * 0.0007;
    const x = base.x + (top.x - base.x) * 0.45;
    const y = base.y + 4;
    const angle = (top.x - base.x) * 0.002;
    const cos = Math.cos(angle);
    const sin = Math.sin(angle);
    for (const side of ['left', 'right'] as const) {
      const dx = (side === 'left' ? 61 - 214 : 369 - 214) * scaleX;
      const dy = (440 - 719) * scaleY;
      this.shoulders[side].x = x + dx * cos - dy * sin;
      this.shoulders[side].y = y + dx * sin + dy * cos;
    }
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(angle);
    ctx.scale(scaleX, scaleY);
    ctx.translate(-214, -719);
    const to = Math.min(1, (this.now - this.changedAt) / 150);
    if (to < 1 && this.previous !== this.current) {
      ctx.drawImage(this.faces[this.previous], 0, 0);
      ctx.globalAlpha *= to;
    }
    ctx.drawImage(this.faces[this.current], 0, 0);
    ctx.restore();
  }

  drawPaw(ctx: CanvasRenderingContext2D, side: Side, tip: Point, squash = 0): void {
    const { image, root, hand } = this.arms[side];
    const from = this.shoulders[side];
    const sourceX = hand.x - root.x;
    const sourceY = hand.y - root.y;
    const wristBias = side === 'left' ? 4 : -4;
    const dx = tip.x + wristBias - from.x;
    const dy = tip.y + 1 - from.y;
    const span = Math.hypot(sourceX, sourceY);
    const across = 0.30 + 0.018 * squash;
    const bendAngle = Math.max(1.03, Math.min(1.86, Math.atan2(dy, dx)));
    ctx.save();
    ctx.translate(from.x, from.y);
    ctx.transform(dx / span, dy / span, -Math.sin(bendAngle) * across, Math.cos(bendAngle) * across, 0, 0);
    ctx.rotate(-Math.atan2(sourceY, sourceX));
    ctx.drawImage(image, -root.x, -root.y);
    ctx.restore();
  }
}
