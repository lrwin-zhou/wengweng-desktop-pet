type Point = { x: number; y: number };
type Side = 'left' | 'right';
type Expression = 'idle' | 'typing' | 'sleep' | 'mouse';
type ExpressionFrames = Record<Exclude<Expression, 'mouse'>, HTMLImageElement> & { mouse?: HTMLImageElement };

interface HumanPortraitGeometry {
  bodyAnchor: Point;
  scale: Point;
  shoulders: Record<Side, Point>;
  arms: Record<Side, { root: Point; hand: Point }>;
  sleeveFade: { start: number; end: number };
  followArmAngle?: boolean;
  minimumArmDrop?: number;
  torsoClip?: Path2D;
}

async function loadImage(url: string): Promise<HTMLImageElement> {
  const image = new Image();
  image.src = url;
  await image.decode();
  return image;
}

function blendSleeve(image: HTMLImageElement, fadeRange: HumanPortraitGeometry['sleeveFade']): HTMLCanvasElement {
  const layer = document.createElement('canvas');
  layer.width = image.width;
  layer.height = image.height;
  const ctx = layer.getContext('2d')!;
  ctx.drawImage(image, 0, 0);
  const fade = ctx.createLinearGradient(0, fadeRange.start, 0, fadeRange.end);
  fade.addColorStop(0, 'transparent');
  fade.addColorStop(1, 'black');
  ctx.globalCompositeOperation = 'destination-in';
  ctx.fillStyle = fade;
  ctx.fillRect(0, 0, layer.width, layer.height);
  return layer;
}

export async function loadHumanPortrait(
  urls: readonly [idle: string, typing: string, sleep: string, left: string, right: string, mouse?: string],
  geometry: HumanPortraitGeometry,
): Promise<HumanPortrait> {
  const [idle, typing, sleep, left, right, mouse] = urls;
  const [idleFrame, typingFrame, sleepFrame, leftArm, rightArm, mouseFrame] = await Promise.all([
    loadImage(idle), loadImage(typing), loadImage(sleep), loadImage(left), loadImage(right),
    mouse ? loadImage(mouse) : undefined,
  ]);
  return new HumanPortrait(
    { idle: idleFrame, typing: typingFrame, sleep: sleepFrame, mouse: mouseFrame },
    { left: leftArm, right: rightArm }, geometry,
  );
}

export class HumanPortrait {
  private readonly arms;
  private readonly shoulders: Record<Side, Point> = { left: { x: 0, y: 0 }, right: { x: 0, y: 0 } };
  private expressionUntil = 0;
  private current: Expression = 'idle';
  private previous: Expression = 'idle';
  private changedAt = 0;
  private now = 0;

  constructor(
    private readonly faces: ExpressionFrames,
    sleeves: Record<Side, HTMLImageElement>,
    private readonly geometry: HumanPortraitGeometry,
  ) {
    this.arms = {
      left: { image: blendSleeve(sleeves.left, geometry.sleeveFade), ...geometry.arms.left },
      right: { image: blendSleeve(sleeves.right, geometry.sleeveFade), ...geometry.arms.right },
    };
  }

  get singleArmLayer(): boolean {
    return this.geometry.torsoClip !== undefined;
  }

  prepareFrame(now: number, eyesClosed: boolean, typing: boolean, mouseActive = false): void {
    this.now = now;
    let next: Expression = 'idle';
    if (eyesClosed) next = 'sleep';
    else if (typing || now < this.expressionUntil) next = 'typing';
    else if (mouseActive && this.faces.mouse) next = 'mouse';
    if (next !== this.current) {
      this.previous = this.current;
      this.current = next;
      this.changedAt = now;
    }
  }

  showTypingExpression(): void {
    this.expressionUntil = performance.now() + 1_800;
  }

  drawBody(ctx: CanvasRenderingContext2D, top: Point, base: Point, breath: number, hunch: number): void {
    const { scale, bodyAnchor, shoulders } = this.geometry;
    const scaleY = scale.y - hunch * 0.015 - breath * 0.0007;
    const x = base.x + (top.x - base.x) * 0.45;
    const y = base.y + 4;
    const angle = (top.x - base.x) * 0.002;
    const cos = Math.cos(angle);
    const sin = Math.sin(angle);
    for (const side of ['left', 'right'] as const) {
      const dx = (shoulders[side].x - bodyAnchor.x) * scale.x;
      const dy = (shoulders[side].y - bodyAnchor.y) * scaleY;
      this.shoulders[side].x = x + dx * cos - dy * sin;
      this.shoulders[side].y = y + dx * sin + dy * cos;
    }
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(angle);
    ctx.scale(scale.x, scaleY);
    ctx.translate(-bodyAnchor.x, -bodyAnchor.y);
    if (this.geometry.torsoClip) ctx.clip(this.geometry.torsoClip);
    const to = Math.min(1, (this.now - this.changedAt) / 150);
    if (to < 1 && this.previous !== this.current) {
      ctx.drawImage(this.faces[this.previous] ?? this.faces.idle, 0, 0);
      ctx.globalAlpha *= to;
    }
    ctx.drawImage(this.faces[this.current] ?? this.faces.idle, 0, 0);
    ctx.restore();
  }

  drawPaw(ctx: CanvasRenderingContext2D, side: Side, tip: Point, squash = 0): void {
    const { image, root, hand } = this.arms[side];
    const from = this.shoulders[side];
    const sourceX = hand.x - root.x;
    const sourceY = hand.y - root.y;
    const wristBias = side === 'left' ? 4 : -4;
    const dx = tip.x + wristBias - from.x;
    const targetY = this.geometry.minimumArmDrop === undefined
      ? tip.y + 1
      : Math.max(tip.y + 1, from.y + this.geometry.minimumArmDrop);
    const dy = targetY - from.y;
    const span = Math.hypot(sourceX, sourceY);
    const across = 0.30 + 0.018 * squash;
    const reachAngle = Math.atan2(dy, dx);
    const bendAngle = this.geometry.followArmAngle ? reachAngle : Math.max(1.03, Math.min(1.86, reachAngle));
    ctx.save();
    ctx.translate(from.x, from.y);
    ctx.transform(dx / span, dy / span, -Math.sin(bendAngle) * across, Math.cos(bendAngle) * across, 0, 0);
    ctx.rotate(-Math.atan2(sourceY, sourceX));
    ctx.drawImage(image, -root.x, -root.y);
    ctx.restore();
  }
}
