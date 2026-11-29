// Hand-Painted 2.5D Wuxia / Võ Lâm Truyền Kỳ (JX1) Sprite Bakery
// Pre-bakes all glowing light sprites (including 6-tier +3..+15 weapon glows), paper grain, runic circles,
// multi-layer gnarled trees, ornate 2.5D town pavilions with 45° cast shadows, ALL 2.5D monsters & 10 bespoke Unique Bosses
// onto offscreen canvases so the 60 FPS main render loop uses ultra-fast ctx.drawImage() with ZERO ctx.shadowBlur!

import { MonsterTemplate } from '../types/game';

export const INK_WARM = '#231814';
export const INK_SOFT = '#3b2920';

function makeCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d')!;
  return [c, ctx];
}

// 3-Tone Wuxia Color Shading Helper (+amt brightens sunlit side, -amt darkens shadow side)
export function shadeHex(hex: string, amt: number): string {
  const clean = hex.replace('#', '');
  if (clean.length !== 6) return hex;
  const n = parseInt(clean, 16);
  const r = Math.max(0, Math.min(255, ((n >> 16) & 255) + amt));
  const g = Math.max(0, Math.min(255, ((n >> 8) & 255) + amt));
  const b = Math.max(0, Math.min(255, (n & 255) + amt));
  return `#${((1 << 24) + (r << 16) + (g << 8) + b).toString(16).slice(1)}`;
}

// Hand-painted foliage brushstroke cluster (NO single flat geometric polygon!)
function paintLeafCluster(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  seed: number,
  shadowCol: string,
  midCol: string,
  lightCol: string
) {
  const count = 9;
  for (let i = 0; i < count; i++) {
    const a = (i / count) * Math.PI * 2 + seed * 0.7;
    const dist = 0.25 + ((Math.sin(i * 4.3 + seed) + 1) * 0.34);
    const lx = cx + Math.cos(a) * rx * dist;
    const ly = cy + Math.sin(a) * ry * dist;
    const lr = (rx * 0.38) * (0.78 + ((i * 7) % 5) * 0.08);
    // Shadow base
    ctx.fillStyle = shadowCol;
    ctx.beginPath();
    ctx.ellipse(lx + 2, ly + 3, lr, lr * 0.76, a * 0.3, 0, Math.PI * 2);
    ctx.fill();
  }
  for (let i = 0; i < count; i++) {
    const a = (i / count) * Math.PI * 2 + seed * 1.1;
    const dist = 0.2 + ((Math.cos(i * 3.1 + seed) + 1) * 0.3);
    const lx = cx + Math.cos(a) * rx * dist;
    const ly = cy + Math.sin(a) * ry * dist - 2;
    const lr = (rx * 0.34) * (0.8 + ((i * 5) % 4) * 0.07);
    ctx.fillStyle = midCol;
    ctx.strokeStyle = INK_SOFT;
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.ellipse(lx, ly, lr, lr * 0.74, a * 0.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }
  // Sunlit top-left leaf highlights
  for (let i = 0; i < 6; i++) {
    const a = -2.4 + i * 0.45 + (seed % 1) * 0.3;
    const lx = cx + Math.cos(a) * rx * 0.46 - 4;
    const ly = cy + Math.sin(a) * ry * 0.42 - 5;
    const lr = rx * 0.22;
    ctx.fillStyle = lightCol;
    ctx.beginPath();
    ctx.ellipse(lx, ly, lr, lr * 0.68, -0.3, 0, Math.PI * 2);
    ctx.fill();
  }
}

// Soft 45° Southeast Cast Shadow for 2.5D Buildings & Trees
function drawCastShadow45(ctx: CanvasRenderingContext2D, cx: number, cy: number, rx: number, ry: number) {
  ctx.save();
  ctx.translate(cx + rx * 0.26, cy + ry * 0.22);
  ctx.rotate(0.22);
  const g = ctx.createRadialGradient(0, 0, 4, 0, 0, rx);
  g.addColorStop(0, 'rgba(22, 14, 12, 0.48)');
  g.addColorStop(0.65, 'rgba(22, 14, 12, 0.24)');
  g.addColorStop(1, 'rgba(22, 14, 12, 0)');
  ctx.fillStyle = g;
  ctx.scale(1, ry / Math.max(1, rx));
  ctx.beginPath();
  ctx.arc(0, 0, rx, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

export type PropKind =
  | 'tree_peach'
  | 'tree_ancient'
  | 'tree_palm'
  | 'tree_snow_pine'
  | 'rock_sandstone'
  | 'desert_bones'
  | 'tomb_pillar'
  | 'lantern_post'
  | 'pavilion_jangan'
  | 'pavilion_donwhang'
  | 'pavilion_hotan'
  | 'pavilion_tomb'
  | 'pavilion_thief'
  | 'portal_ferry'
  | 'portal_gate'
  | 'portal_outpost'
  | 'portal_tomb';

export type GlowKey =
  | 'amber'
  | 'fire'
  | 'cold'
  | 'lightning'
  | 'silver'
  | 'amethyst'
  | 'gold'
  | 'electric'
  | 'violet'
  | 'jade'
  | 'crimson'
  | 'shadow'
  | 'beam_sos'
  | 'beam_som'
  | 'beam_sun';

export type RuneKey = 'champion' | 'giant' | 'party' | 'unique';

class SpriteBakery {
  private glows = new Map<GlowKey, HTMLCanvasElement>();
  private runes = new Map<RuneKey, HTMLCanvasElement>();
  private props = new Map<PropKind, HTMLCanvasElement>();
  private monsters = new Map<string, HTMLCanvasElement>();
  private paperPatternCanvas: HTMLCanvasElement | null = null;
  private initialized = false;

  public init() {
    if (this.initialized || typeof document === 'undefined') return;
    this.initialized = true;
    this.bakeGlows();
    this.bakeRunes();
    this.bakePaperGrain();
    this.bakeAllProps();
  }

  public getPaperGrain(): HTMLCanvasElement {
    if (!this.initialized) this.init();
    return this.paperPatternCanvas!;
  }

  public getGlow(key: GlowKey): HTMLCanvasElement {
    if (!this.initialized) this.init();
    return this.glows.get(key) || this.glows.get('amber')!;
  }

  public getRune(key: RuneKey): HTMLCanvasElement {
    if (!this.initialized) this.init();
    return this.runes.get(key)!;
  }

  public getProp(kind: PropKind): HTMLCanvasElement {
    if (!this.initialized) this.init();
    return this.props.get(kind)!;
  }

  // ==================== 1. PAPER GRAIN (WUXIA RICE-PAPER TEXTURE) ====================
  private bakePaperGrain() {
    const [c, ctx] = makeCanvas(192, 192);
    const img = ctx.createImageData(192, 192);
    const d = img.data;
    let s = 1337;
    const rand = () => {
      s = (s * 16807) % 2147483647;
      return (s - 1) / 2147483646;
    };
    for (let i = 0; i < d.length; i += 4) {
      const v = rand() > 0.5 ? 245 : 40;
      d[i] = v;
      d[i + 1] = v - 5;
      d[i + 2] = Math.max(0, v - 14);
      d[i + 3] = Math.floor(rand() * 20);
    }
    ctx.putImageData(img, 0, 0);
    ctx.strokeStyle = 'rgba(65, 48, 32, 0.07)';
    ctx.lineWidth = 1;
    for (let i = 0; i < 42; i++) {
      const x = rand() * 192;
      const y = rand() * 192;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + (rand() - 0.5) * 26, y + (rand() - 0.5) * 14);
      ctx.stroke();
    }
    this.paperPatternCanvas = c;
  }

  // ==================== 2. PRE-BAKED SOFT RADIAL GLOWS (6-TIER WEAPON GLOWS + LOOT BEAMS!) ====================
  private bakeGlows() {
    const makeRadial = (r0: string, r1: string, r2: string, size = 128) => {
      const [c, ctx] = makeCanvas(size, size);
      const half = size / 2;
      const g = ctx.createRadialGradient(half, half, 2, half, half, half);
      g.addColorStop(0, r0);
      g.addColorStop(0.45, r1);
      g.addColorStop(1, r2);
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, size, size);
      return c;
    };

    this.glows.set('amber', makeRadial('rgba(255,232,165,0.9)', 'rgba(235,165,65,0.38)', 'rgba(235,140,40,0)'));
    this.glows.set('fire', makeRadial('rgba(255,236,170,0.95)', 'rgba(238,108,42,0.48)', 'rgba(195,48,24,0)'));
    this.glows.set('cold', makeRadial('rgba(232,250,255,0.92)', 'rgba(92,190,224,0.44)', 'rgba(32,128,176,0)'));
    this.glows.set('lightning', makeRadial('rgba(245,232,255,0.92)', 'rgba(168,118,235,0.44)', 'rgba(105,58,185,0)'));
    // 6-Tier Weapon Enhancement Glow Sprites (+3..+15)
    this.glows.set('silver', makeRadial('rgba(255,255,255,0.95)', 'rgba(218,228,242,0.42)', 'rgba(210,220,235,0)'));
    this.glows.set('amethyst', makeRadial('rgba(255,222,255,0.95)', 'rgba(232,102,218,0.5)', 'rgba(168,48,185,0)'));
    this.glows.set('gold', makeRadial('rgba(255,252,210,0.96)', 'rgba(245,190,54,0.52)', 'rgba(220,145,24,0)'));
    this.glows.set('electric', makeRadial('rgba(224,248,255,0.96)', 'rgba(56,178,248,0.54)', 'rgba(37,99,235,0)'));
    this.glows.set('violet', makeRadial('rgba(248,214,255,0.9)', 'rgba(196,108,218,0.42)', 'rgba(140,56,178,0)'));
    this.glows.set('jade', makeRadial('rgba(215,255,236,0.9)', 'rgba(72,196,148,0.42)', 'rgba(36,138,98,0)'));
    this.glows.set('crimson', makeRadial('rgba(255,212,170,0.95)', 'rgba(232,58,42,0.54)', 'rgba(160,20,20,0)'));

    // 45° Grounded Contact Shadow
    {
      const [c, ctx] = makeCanvas(96, 48);
      const g = ctx.createRadialGradient(52, 26, 4, 52, 26, 42);
      g.addColorStop(0, 'rgba(26, 16, 14, 0.56)');
      g.addColorStop(0.65, 'rgba(26, 16, 14, 0.28)');
      g.addColorStop(1, 'rgba(26, 16, 14, 0)');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, 96, 48);
      this.glows.set('shadow', c);
    }

    // Soft Vertical Seal Beams (SOS / SOM / SUN)
    const makeBeam = (core: string, edge: string) => {
      const [c, ctx] = makeCanvas(44, 210);
      const gradV = ctx.createLinearGradient(0, 210, 0, 0);
      gradV.addColorStop(0, core);
      gradV.addColorStop(0.55, edge);
      gradV.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = gradV;
      ctx.fillRect(10, 0, 24, 210);
      const gradC = ctx.createLinearGradient(0, 210, 0, 45);
      gradC.addColorStop(0, 'rgba(255,252,240,0.92)');
      gradC.addColorStop(1, 'rgba(255,252,240,0)');
      ctx.fillStyle = gradC;
      ctx.fillRect(19, 45, 6, 165);
      return c;
    };
    this.glows.set('beam_sos', makeBeam('rgba(64,188,242,0.78)', 'rgba(64,188,242,0.22)'));
    this.glows.set('beam_som', makeBeam('rgba(232,240,248,0.84)', 'rgba(210,224,238,0.25)'));
    this.glows.set('beam_sun', makeBeam('rgba(248,194,64,0.9)', 'rgba(240,152,42,0.28)'));
  }

  // ==================== 3. ANCIENT WUXIA RUNIC CIRCLES ====================
  private bakeRunes() {
    const makeRune = (color: string, inner: string) => {
      const [c, ctx] = makeCanvas(160, 160);
      ctx.translate(80, 80);
      ctx.strokeStyle = color;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(0, 0, 68, 0, Math.PI * 2);
      ctx.stroke();

      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(0, 0, 56, 0, Math.PI * 2);
      ctx.stroke();

      for (let i = 0; i < 8; i++) {
        const a = (i * Math.PI) / 4;
        ctx.save();
        ctx.rotate(a);
        ctx.strokeStyle = inner;
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.moveTo(57, -5);
        ctx.lineTo(67, -5);
        ctx.moveTo(57, 5);
        ctx.lineTo(67, 5);
        ctx.stroke();
        ctx.restore();
      }
      return c;
    };

    this.runes.set('champion', makeRune('rgba(98,196,232,0.85)', '#d8f4ff'));
    this.runes.set('giant', makeRune('rgba(220,76,58,0.9)', '#ffd5b8'));
    this.runes.set('party', makeRune('rgba(182,118,232,0.88)', '#f2d9ff'));
    this.runes.set('unique', makeRune('rgba(244,194,76,0.95)', '#fff3c4'));
  }

  // ==================== 4. 2.5D JX1 TREES, MULTI-TIER PAVILIONS & LANDMARKS ====================
  private bakeAllProps() {
    // 1. Jangan Flowering Peach Tree (Gnarled branching trunk + 5-layer hand-dotted blossoms + 45° shadow)
    {
      const [c, ctx] = makeCanvas(190, 210);
      drawCastShadow45(ctx, 96, 168, 66, 26);

      // Gnarled multi-branch trunk with roots
      ctx.fillStyle = '#533928';
      ctx.strokeStyle = INK_WARM;
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(76, 174);
      ctx.quadraticCurveTo(86, 146, 84, 108);
      ctx.lineTo(54, 78);
      ctx.lineTo(62, 74);
      ctx.lineTo(88, 98);
      ctx.lineTo(94, 74);
      ctx.lineTo(102, 76);
      ctx.lineTo(98, 98);
      ctx.lineTo(126, 76);
      ctx.lineTo(132, 82);
      ctx.quadraticCurveTo(104, 122, 114, 174);
      ctx.quadraticCurveTo(95, 182, 76, 174);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      // Bark sunlit highlight & furrows
      ctx.strokeStyle = '#7e5940';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(86, 168);
      ctx.quadraticCurveTo(90, 134, 92, 102);
      ctx.stroke();

      // 5 overlapping blossom foliage layers
      paintLeafCluster(ctx, 58, 84, 38, 26, 1, '#853848', '#b95b6e', '#e38fa0');
      paintLeafCluster(ctx, 130, 82, 38, 25, 2, '#853848', '#bf6073', '#e896a6');
      paintLeafCluster(ctx, 95, 62, 46, 30, 3, '#9c4558', '#d47488', '#f5b5c2');
      paintLeafCluster(ctx, 76, 52, 30, 20, 4, '#b85b6e', '#e592a4', '#fcd0d9');
      paintLeafCluster(ctx, 112, 50, 28, 19, 5, '#b85b6e', '#e898aa', '#ffe0e7');
      // Delicate blossom petals
      ctx.fillStyle = '#fff0f3';
      for (let i = 0; i < 20; i++) {
        ctx.beginPath();
        ctx.arc(46 + ((i * 29) % 98), 34 + ((i * 19) % 52), 2.3, 0, Math.PI * 2);
        ctx.fill();
      }
      this.props.set('tree_peach', c);
    }

    // 2. Ancient Wuxia Weeping Willow / Gnarled Pine (Multi-branch + 5 leaf layers + drooping willow strands!)
    {
      const [c, ctx] = makeCanvas(200, 215);
      drawCastShadow45(ctx, 100, 172, 72, 28);
      ctx.fillStyle = '#4c3626';
      ctx.strokeStyle = INK_WARM;
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.moveTo(78, 178);
      ctx.quadraticCurveTo(88, 144, 86, 104);
      ctx.lineTo(52, 76);
      ctx.lineTo(62, 70);
      ctx.lineTo(90, 94);
      ctx.lineTo(136, 72);
      ctx.lineTo(142, 80);
      ctx.quadraticCurveTo(110, 122, 120, 178);
      ctx.quadraticCurveTo(99, 185, 78, 178);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      // Bark sunlit grain
      ctx.strokeStyle = '#75543c';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(90, 170);
      ctx.quadraticCurveTo(94, 136, 95, 100);
      ctx.stroke();

      // 5 layers of JX1 mossy foliage brushstrokes
      paintLeafCluster(ctx, 56, 86, 40, 28, 7, '#223b26', '#385c36', '#567c46');
      paintLeafCluster(ctx, 142, 84, 40, 27, 8, '#223b26', '#3a6037', '#588048');
      paintLeafCluster(ctx, 100, 62, 52, 34, 9, '#28452a', '#446d3d', '#6d9450');
      paintLeafCluster(ctx, 76, 50, 32, 22, 10, '#365934', '#588248', '#83a85c');
      paintLeafCluster(ctx, 118, 48, 30, 21, 11, '#365934', '#5c874a', '#8cb062');
      // Flowing willow tendrils hanging down gracefully
      ctx.strokeStyle = '#4e753f';
      ctx.lineWidth = 1.6;
      for (let i = 0; i < 8; i++) {
        const vx = 46 + i * 15;
        const vy = 84 + (i % 2) * 10;
        ctx.beginPath();
        ctx.moveTo(vx, vy);
        ctx.quadraticCurveTo(vx - 3, vy + 24, vx + 2, vy + 46);
        ctx.stroke();
      }
      this.props.set('tree_ancient', c);
    }

    // 3. Hotan Oasis Palm Tree (Ringed trunk + 8 serrated multi-tone fronds + dates!)
    {
      const [c, ctx] = makeCanvas(180, 205);
      drawCastShadow45(ctx, 90, 166, 56, 22);
      ctx.strokeStyle = INK_WARM;
      ctx.fillStyle = '#735335';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(78, 174);
      ctx.quadraticCurveTo(68, 126, 90, 68);
      ctx.lineTo(100, 70);
      ctx.quadraticCurveTo(84, 126, 96, 174);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      // Trunk bark rings
      ctx.strokeStyle = '#4c3420';
      ctx.lineWidth = 1.3;
      for (let ry = 84; ry < 168; ry += 12) {
        const rx = 86 - Math.sin((ry - 70) * 0.03) * 8;
        ctx.beginPath();
        ctx.moveTo(rx - 6, ry);
        ctx.lineTo(rx + 6, ry + 2);
        ctx.stroke();
      }
      // Golden date cluster
      ctx.fillStyle = '#c8832c';
      ctx.beginPath();
      ctx.arc(92, 74, 5, 0, Math.PI * 2);
      ctx.arc(98, 76, 4.5, 0, Math.PI * 2);
      ctx.fill();

      const angles = [-2.75, -2.2, -1.65, -1.05, -0.45, 0.15, 0.7, 1.2];
      for (let i = 0; i < angles.length; i++) {
        const a = angles[i];
        ctx.save();
        ctx.translate(94, 68);
        ctx.rotate(a);
        ctx.fillStyle = i % 2 === 0 ? '#32633e' : '#4f854d';
        ctx.strokeStyle = INK_WARM;
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.quadraticCurveTo(28, -16, 62, 6);
        ctx.quadraticCurveTo(28, 3, 0, 5);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        // Sunlit center rib
        ctx.strokeStyle = '#7bb068';
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.moveTo(2, 1);
        ctx.quadraticCurveTo(26, -7, 54, 4);
        ctx.stroke();
        ctx.restore();
      }
      this.props.set('tree_palm', c);
    }

    // 4. Karakoram Snow Pine (Feathery boughs + layered snowdrifts + 45° shadow)
    {
      const [c, ctx] = makeCanvas(170, 205);
      drawCastShadow45(ctx, 86, 168, 56, 22);
      ctx.fillStyle = '#473326';
      ctx.strokeStyle = INK_WARM;
      ctx.lineWidth = 2;
      ctx.fillRect(77, 138, 16, 38);
      ctx.strokeRect(77, 138, 16, 38);

      const tiers = [
        { y: 146, w: 60, h: 46 },
        { y: 114, w: 48, h: 42 },
        { y: 84, w: 38, h: 38 },
        { y: 58, w: 26, h: 32 },
        { y: 36, w: 15, h: 24 },
      ];
      for (const t of tiers) {
        ctx.fillStyle = '#25444d';
        ctx.strokeStyle = INK_WARM;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(85, t.y - t.h);
        ctx.lineTo(85 + t.w, t.y);
        ctx.lineTo(85 + t.w * 0.55, t.y - 3);
        ctx.lineTo(85 + t.w * 0.25, t.y + 6);
        ctx.lineTo(85 - t.w * 0.25, t.y + 6);
        ctx.lineTo(85 - t.w * 0.55, t.y - 3);
        ctx.lineTo(85 - t.w, t.y);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        // Snow drift cap
        ctx.fillStyle = '#eaf4fa';
        ctx.beginPath();
        ctx.moveTo(85, t.y - t.h);
        ctx.lineTo(85 + t.w * 0.65, t.y - t.h * 0.34);
        ctx.quadraticCurveTo(85, t.y - t.h * 0.14, 85 - t.w * 0.65, t.y - t.h * 0.34);
        ctx.closePath();
        ctx.fill();
      }
      this.props.set('tree_snow_pine', c);
    }

    // 5. Layered Sandstone Rock (3-tone strata + 45° shadow)
    {
      const [c, ctx] = makeCanvas(130, 105);
      drawCastShadow45(ctx, 64, 78, 48, 18);
      ctx.fillStyle = '#995e35';
      ctx.strokeStyle = INK_WARM;
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(22, 82);
      ctx.lineTo(34, 40);
      ctx.lineTo(66, 24);
      ctx.lineTo(96, 46);
      ctx.lineTo(106, 80);
      ctx.quadraticCurveTo(64, 88, 22, 82);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#c8864e';
      ctx.beginPath();
      ctx.moveTo(34, 40);
      ctx.lineTo(66, 24);
      ctx.lineTo(74, 56);
      ctx.lineTo(34, 60);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = INK_SOFT;
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(30, 62);
      ctx.lineTo(96, 58);
      ctx.moveTo(36, 48);
      ctx.lineTo(86, 44);
      ctx.stroke();
      this.props.set('rock_sandstone', c);
    }

    // 6. Desert Bones & Scrub
    {
      const [c, ctx] = makeCanvas(110, 84);
      drawCastShadow45(ctx, 54, 58, 36, 14);
      ctx.strokeStyle = INK_WARM;
      ctx.lineWidth = 2.4;
      for (let i = 0; i < 3; i++) {
        ctx.beginPath();
        ctx.moveTo(32 + i * 14, 60);
        ctx.quadraticCurveTo(28 + i * 14, 30, 44 + i * 14, 26);
        ctx.stroke();
        ctx.strokeStyle = '#ece2cc';
        ctx.lineWidth = 1.4;
        ctx.stroke();
        ctx.strokeStyle = INK_WARM;
        ctx.lineWidth = 2.4;
      }
      paintLeafCluster(ctx, 72, 54, 16, 11, 21, '#44522a', '#64753d', '#889c54');
      this.props.set('desert_bones', c);
    }

    // 7. Qin Tomb Carved Jade-Torch Pillar
    {
      const [c, ctx] = makeCanvas(104, 158);
      drawCastShadow45(ctx, 52, 130, 34, 14);
      ctx.fillStyle = '#4c4352';
      ctx.strokeStyle = INK_WARM;
      ctx.lineWidth = 2.2;
      ctx.fillRect(34, 48, 36, 88);
      ctx.strokeRect(34, 48, 36, 88);
      ctx.fillStyle = '#685b70';
      ctx.fillRect(34, 48, 12, 88);
      ctx.fillRect(28, 124, 48, 14);
      ctx.strokeRect(28, 124, 48, 14);
      ctx.fillStyle = '#735838';
      ctx.beginPath();
      ctx.moveTo(28, 48);
      ctx.lineTo(76, 48);
      ctx.lineTo(68, 34);
      ctx.lineTo(36, 34);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#5eead4';
      ctx.beginPath();
      ctx.moveTo(52, 10);
      ctx.quadraticCurveTo(64, 26, 52, 36);
      ctx.quadraticCurveTo(40, 26, 52, 10);
      ctx.fill();
      this.props.set('tomb_pillar', c);
    }

    // 8. Silk Road Red Lantern Post
    {
      const [c, ctx] = makeCanvas(92, 154);
      drawCastShadow45(ctx, 44, 130, 26, 11);
      ctx.fillStyle = '#56301f';
      ctx.strokeStyle = INK_WARM;
      ctx.lineWidth = 2;
      ctx.fillRect(38, 34, 8, 98);
      ctx.strokeRect(38, 34, 8, 98);
      ctx.fillRect(38, 34, 26, 6);
      ctx.strokeRect(38, 34, 26, 6);
      ctx.fillStyle = '#c8382c';
      ctx.beginPath();
      ctx.ellipse(58, 56, 11, 14, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#f6c868';
      ctx.fillRect(52, 41, 12, 4);
      ctx.fillRect(52, 68, 12, 4);
      ctx.fillStyle = '#ffe599';
      ctx.beginPath();
      ctx.ellipse(58, 56, 5, 8, 0, 0, Math.PI * 2);
      ctx.fill();
      this.props.set('lantern_post', c);
    }

    // 9. ORNATE 2.5D JX1 TOWN PAVILIONS (Curved tiled roofs, weapon rack, medicine gourd, red lanterns, flag & 45° shadow!)
    const bakeAsianPavilion = (
      roofColor: string,
      roofLight: string,
      trimColor: string,
      wallColor: string,
      variant: 'jangan' | 'donwhang' | 'tomb' | 'thief'
    ) => {
      const [c, ctx] = makeCanvas(250, 215);
      // 45° Southeast building shadow
      drawCastShadow45(ctx, 128, 168, 102, 34);

      // Carved stone plinth with steps
      ctx.fillStyle = '#8b8375';
      ctx.strokeStyle = INK_WARM;
      ctx.lineWidth = 2.2;
      ctx.fillRect(38, 154, 174, 24);
      ctx.strokeRect(38, 154, 174, 24);
      ctx.fillStyle = '#aba292';
      ctx.fillRect(102, 166, 46, 14);
      ctx.strokeRect(102, 166, 46, 14);

      // Timber walls + shaded side + vermilion pillars
      ctx.fillStyle = wallColor;
      ctx.fillRect(50, 100, 150, 54);
      ctx.fillStyle = shadeHex(wallColor, -24);
      ctx.fillRect(166, 100, 34, 54);
      ctx.strokeRect(50, 100, 150, 54);

      // Crimson lacquered columns
      ctx.fillStyle = '#8a2820';
      for (const px of [52, 94, 148, 190]) {
        ctx.fillRect(px, 100, 8, 54);
        ctx.strokeRect(px, 100, 8, 54);
      }

      // Open double doorway + warm glowing lattice windows
      ctx.fillStyle = '#332018';
      ctx.fillRect(108, 114, 34, 40);
      ctx.strokeRect(108, 114, 34, 40);
      ctx.fillStyle = '#f2c46d';
      for (const wx of [66, 160]) {
        ctx.fillRect(wx, 112, 22, 26);
        ctx.strokeRect(wx, 112, 22, 26);
        ctx.strokeStyle = '#6c3824';
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.moveTo(wx + 11, 112);
        ctx.lineTo(wx + 11, 138);
        ctx.moveTo(wx, 125);
        ctx.lineTo(wx + 22, 125);
        ctx.stroke();
        ctx.strokeStyle = INK_WARM;
        ctx.lineWidth = 2.2;
      }

      // Authentic Wuxia Shop Props outside! (Weapon Rack on left + Medicine Gourd / Wine Banner on right)
      if (variant === 'jangan' || variant === 'donwhang') {
        // Wooden weapon rack with 3 gleaming blades
        ctx.strokeStyle = '#5c3720';
        ctx.lineWidth = 2.4;
        ctx.beginPath();
        ctx.moveTo(22, 174);
        ctx.lineTo(22, 142);
        ctx.lineTo(44, 142);
        ctx.lineTo(44, 174);
        ctx.stroke();
        ctx.strokeStyle = '#dce4ec';
        ctx.lineWidth = 2;
        for (const sx of [27, 33, 39]) {
          ctx.beginPath();
          ctx.moveTo(sx, 168);
          ctx.lineTo(sx, 132);
          ctx.stroke();
        }
        // Hanging Golden Medicine Gourd (Hồ lô) & Fluttering Tavern Pennant on right!
        ctx.strokeStyle = '#59321c';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.moveTo(212, 174);
        ctx.lineTo(212, 86);
        ctx.lineTo(234, 92);
        ctx.stroke();
        ctx.fillStyle = '#c4362a';
        ctx.strokeStyle = INK_WARM;
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(216, 92);
        ctx.lineTo(236, 96);
        ctx.lineTo(232, 132);
        ctx.lineTo(216, 126);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        // Golden medicine gourd on right eave
        ctx.fillStyle = '#d99a32';
        ctx.beginPath();
        ctx.arc(204, 120, 4.5, 0, Math.PI * 2);
        ctx.arc(204, 128, 6.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }

      // Lower curved glazed tile roof with individual tile ribs
      ctx.fillStyle = roofColor;
      ctx.strokeStyle = INK_WARM;
      ctx.lineWidth = 2.3;
      ctx.beginPath();
      ctx.moveTo(16, 108);
      ctx.quadraticCurveTo(44, 98, 60, 72);
      ctx.lineTo(190, 72);
      ctx.quadraticCurveTo(206, 98, 234, 108);
      ctx.quadraticCurveTo(125, 118, 16, 108);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      // Sunlit left slope highlight + tile ribs
      ctx.fillStyle = roofLight;
      ctx.globalAlpha = 0.4;
      ctx.beginPath();
      ctx.moveTo(24, 105);
      ctx.quadraticCurveTo(48, 96, 62, 74);
      ctx.lineTo(125, 74);
      ctx.lineTo(118, 110);
      ctx.closePath();
      ctx.fill();
      ctx.globalAlpha = 1;
      ctx.strokeStyle = INK_SOFT;
      ctx.lineWidth = 1;
      for (let tx = 44; tx <= 206; tx += 14) {
        ctx.beginPath();
        ctx.moveTo(tx, 74);
        ctx.lineTo(tx + (tx < 125 ? -8 : 8), 108);
        ctx.stroke();
      }

      // Upper second-tier curved roof
      ctx.fillStyle = roofColor;
      ctx.strokeStyle = INK_WARM;
      ctx.lineWidth = 2.3;
      ctx.beginPath();
      ctx.moveTo(46, 74);
      ctx.quadraticCurveTo(72, 62, 92, 32);
      ctx.lineTo(158, 32);
      ctx.quadraticCurveTo(178, 62, 204, 74);
      ctx.quadraticCurveTo(125, 82, 46, 74);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Golden upturned roof ridge & hanging red silk lanterns
      ctx.strokeStyle = trimColor;
      ctx.lineWidth = 3.6;
      ctx.beginPath();
      ctx.moveTo(86, 30);
      ctx.quadraticCurveTo(125, 34, 164, 30);
      ctx.stroke();
      for (const lx of [36, 214]) {
        ctx.fillStyle = '#d43528';
        ctx.strokeStyle = INK_WARM;
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.ellipse(lx, 118, 6, 8, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#ffe599';
        ctx.beginPath();
        ctx.arc(lx, 118, 2.5, 0, Math.PI * 2);
        ctx.fill();
      }
      return c;
    };

    this.props.set('pavilion_jangan', bakeAsianPavilion('#8a2d25', '#b8483c', '#e8c064', '#e0cfa9', 'jangan'));
    this.props.set('pavilion_donwhang', bakeAsianPavilion('#946434', '#be874e', '#e8c474', '#d8bc90', 'donwhang'));
    this.props.set('pavilion_tomb', bakeAsianPavilion('#443652', '#655278', '#a38954', '#756a7a', 'tomb'));
    this.props.set('pavilion_thief', bakeAsianPavilion('#632222', '#8a3535', '#bd7a40', '#543b36', 'thief'));

    // Hotan Persian Turquoise Dome Pavilion
    {
      const [c, ctx] = makeCanvas(225, 205);
      drawCastShadow45(ctx, 114, 164, 92, 30);
      ctx.fillStyle = '#dbc49f';
      ctx.strokeStyle = INK_WARM;
      ctx.lineWidth = 2.4;
      ctx.fillRect(42, 100, 140, 68);
      ctx.fillStyle = '#bfa67e';
      ctx.fillRect(150, 100, 32, 68);
      ctx.strokeRect(42, 100, 140, 68);
      // Ornate mosaic frieze
      ctx.fillStyle = '#247270';
      ctx.fillRect(42, 100, 140, 10);
      ctx.strokeRect(42, 100, 140, 10);
      // Persian Arch Door
      ctx.fillStyle = '#3b261c';
      ctx.beginPath();
      ctx.moveTo(92, 168);
      ctx.lineTo(92, 130);
      ctx.quadraticCurveTo(112, 106, 132, 130);
      ctx.lineTo(132, 168);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      // Turquoise Onion Dome with 3-tone sheen
      ctx.fillStyle = '#237572';
      ctx.beginPath();
      ctx.moveTo(48, 100);
      ctx.quadraticCurveTo(46, 54, 112, 22);
      ctx.quadraticCurveTo(178, 54, 176, 100);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#4cb0aa';
      ctx.beginPath();
      ctx.ellipse(94, 68, 16, 28, -0.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#f0c869';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(112, 22);
      ctx.lineTo(112, 8);
      ctx.stroke();
      this.props.set('pavilion_hotan', c);
    }

    // 10. TRANSFER PORTAL STRUCTURES
    {
      const [c, ctx] = makeCanvas(245, 195);
      drawCastShadow45(ctx, 110, 154, 96, 28);
      ctx.fillStyle = '#754e2e';
      ctx.strokeStyle = INK_WARM;
      ctx.lineWidth = 2.4;
      ctx.fillRect(16, 120, 122, 44);
      ctx.strokeRect(16, 120, 122, 44);
      for (let px = 28; px < 132; px += 16) {
        ctx.beginPath();
        ctx.moveTo(px, 120);
        ctx.lineTo(px, 164);
        ctx.stroke();
      }
      ctx.fillStyle = '#4c301a';
      ctx.fillRect(22, 92, 10, 76);
      ctx.strokeRect(22, 92, 10, 76);
      ctx.fillRect(120, 92, 10, 76);
      ctx.strokeRect(120, 92, 10, 76);
      ctx.fillStyle = '#d93829';
      ctx.beginPath();
      ctx.arc(27, 84, 9, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#8b5732';
      ctx.beginPath();
      ctx.moveTo(106, 148);
      ctx.quadraticCurveTo(166, 176, 230, 138);
      ctx.lineTo(216, 116);
      ctx.quadraticCurveTo(166, 130, 114, 120);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#4f321c';
      ctx.fillRect(164, 26, 7, 100);
      ctx.fillStyle = '#f3e5c8';
      ctx.beginPath();
      ctx.moveTo(168, 30);
      ctx.quadraticCurveTo(218, 48, 212, 104);
      ctx.lineTo(134, 98);
      ctx.quadraticCurveTo(140, 52, 168, 30);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.strokeStyle = '#9c7d52';
      ctx.lineWidth = 1.6;
      for (const sy of [50, 68, 86]) {
        ctx.beginPath();
        ctx.moveTo(142, sy);
        ctx.lineTo(210, sy + 4);
        ctx.stroke();
      }
      this.props.set('portal_ferry', c);
    }

    {
      const [c, ctx] = makeCanvas(235, 200);
      drawCastShadow45(ctx, 118, 164, 96, 30);
      ctx.fillStyle = '#7c6e5e';
      ctx.strokeStyle = INK_WARM;
      ctx.lineWidth = 2.4;
      ctx.fillRect(28, 46, 48, 124);
      ctx.strokeRect(28, 46, 48, 124);
      ctx.fillRect(158, 46, 48, 124);
      ctx.strokeRect(158, 46, 48, 124);
      ctx.fillRect(68, 54, 98, 34);
      ctx.strokeRect(68, 54, 98, 34);
      ctx.fillStyle = '#943228';
      ctx.beginPath();
      ctx.moveTo(14, 54);
      ctx.quadraticCurveTo(64, 42, 117, 16);
      ctx.quadraticCurveTo(170, 42, 220, 54);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#f5c768';
      ctx.fillRect(88, 62, 58, 16);
      ctx.strokeRect(88, 62, 58, 16);
      this.props.set('portal_gate', c);
    }

    {
      const [c, ctx] = makeCanvas(225, 190);
      drawCastShadow45(ctx, 112, 154, 92, 28);
      ctx.fillStyle = '#c48640';
      ctx.strokeStyle = INK_WARM;
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.moveTo(26, 152);
      ctx.lineTo(54, 68);
      ctx.lineTo(112, 28);
      ctx.lineTo(170, 68);
      ctx.lineTo(198, 152);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#962c24';
      ctx.beginPath();
      ctx.moveTo(54, 68);
      ctx.lineTo(112, 28);
      ctx.lineTo(170, 68);
      ctx.lineTo(112, 82);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#2d1e17';
      ctx.beginPath();
      ctx.moveTo(88, 152);
      ctx.lineTo(112, 98);
      ctx.lineTo(136, 152);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      this.props.set('portal_outpost', c);
    }

    {
      const [c, ctx] = makeCanvas(235, 200);
      drawCastShadow45(ctx, 118, 164, 96, 30);
      ctx.fillStyle = '#4a3e50';
      ctx.strokeStyle = INK_WARM;
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(24, 168);
      ctx.lineTo(42, 34);
      ctx.lineTo(192, 34);
      ctx.lineTo(210, 168);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#18101c';
      ctx.beginPath();
      ctx.moveTo(76, 168);
      ctx.lineTo(76, 98);
      ctx.arc(117, 98, 41, Math.PI, 0);
      ctx.lineTo(158, 168);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#5eead4';
      ctx.beginPath();
      ctx.arc(54, 86, 10, 0, Math.PI * 2);
      ctx.arc(180, 86, 10, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#fbbf24';
      ctx.fillRect(88, 44, 58, 14);
      ctx.strokeRect(88, 44, 58, 14);
      this.props.set('portal_tomb', c);
    }
  }

  // ==================== 5. 2.5D JX1 MONSTERS & 10 BESPOKE UNIQUE BOSSES (140x140 3-TONE SHADING!) ====================
  public getMonsterSprite(
    templateId: string,
    shape: MonsterTemplate['shape'],
    color: string,
    accent: string,
    isUnique: boolean
  ): HTMLCanvasElement {
    const key = `v2_${templateId}_${shape}_${color}`;
    const cached = this.monsters.get(key);
    if (cached) return cached;

    const size = 140;
    const [c, ctx] = makeCanvas(size, size);
    ctx.translate(size / 2, size / 2 + 8);
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';

    const colLight = shadeHex(color, 34);
    const colDark = shadeHex(color, -34);
    const accLight = shadeHex(accent, 30);

    const drawInk = (lw = 2.2) => {
      ctx.strokeStyle = INK_WARM;
      ctx.lineWidth = lw;
      ctx.stroke();
    };

    // ==================== BESPOKE 10 UNIQUE BOSSES ====================
    if (templateId === 'boss_tiger_girl') {
      // Hổ Nữ Vương riding her prowling White Tiger!
      // White Tiger mount body
      ctx.fillStyle = '#e5e7eb';
      ctx.beginPath();
      ctx.ellipse(-2, 16, 36, 18, -0.05, 0, Math.PI * 2);
      ctx.fill();
      drawInk(2.4);
      // Tiger muscular paws
      ctx.fillStyle = '#d1d5db';
      for (const px of [-26, -10, 10, 24]) {
        ctx.fillRect(px - 5, 24, 10, 18);
        ctx.strokeRect(px - 5, 24, 10, 18);
      }
      // Tiger dark stripes
      ctx.strokeStyle = '#374151';
      ctx.lineWidth = 2.6;
      for (const sx of [-18, -8, 4, 14]) {
        ctx.beginPath();
        ctx.moveTo(sx, 2);
        ctx.lineTo(sx - 3, 18);
        ctx.stroke();
      }
      // Roaring White Tiger head
      ctx.fillStyle = '#f3f4f6';
      ctx.beginPath();
      ctx.ellipse(32, 8, 16, 13, 0, 0, Math.PI * 2);
      ctx.fill();
      drawInk(2.2);
      ctx.fillStyle = '#f59e0b';
      ctx.beginPath();
      ctx.arc(37, 5, 2.8, 0, Math.PI * 2);
      ctx.fill();
      // Tiger Girl rider torso & crimson battle silk
      ctx.fillStyle = '#dc2626';
      ctx.beginPath();
      ctx.moveTo(-12, -4);
      ctx.lineTo(-10, -28);
      ctx.lineTo(10, -28);
      ctx.lineTo(12, -4);
      ctx.closePath();
      ctx.fill();
      drawInk(2.2);
      // Flowing ribbon behind her
      ctx.strokeStyle = '#f87171';
      ctx.lineWidth = 3.5;
      ctx.beginPath();
      ctx.moveTo(-10, -22);
      ctx.quadraticCurveTo(-36, -34, -46, -12);
      ctx.stroke();
      // Heroine head & golden tiger crown
      ctx.fillStyle = '#f7d5b4';
      ctx.beginPath();
      ctx.ellipse(0, -38, 8.5, 10, 0, 0, Math.PI * 2);
      ctx.fill();
      drawInk(2);
      ctx.fillStyle = '#fbbf24';
      ctx.beginPath();
      ctx.moveTo(-10, -44);
      ctx.lineTo(-4, -56);
      ctx.lineTo(0, -48);
      ctx.lineTo(4, -56);
      ctx.lineTo(10, -44);
      ctx.closePath();
      ctx.fill();
      drawInk(1.8);
      // Crescent glaive raised high
      ctx.strokeStyle = '#fef08a';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(14, -18);
      ctx.quadraticCurveTo(34, -36, 26, -54);
      ctx.stroke();
    } else if (templateId === 'boss_cerberus') {
      // 3-Headed Hellhound Cerberus with fiery mane
      ctx.fillStyle = '#450a0a';
      ctx.beginPath();
      ctx.ellipse(-6, 14, 34, 22, 0, 0, Math.PI * 2);
      ctx.fill();
      drawInk(2.5);
      ctx.fillStyle = '#7f1d1d';
      ctx.beginPath();
      ctx.ellipse(-10, 8, 22, 13, 0, 0, Math.PI * 2);
      ctx.fill();
      // Fiery mane spikes
      ctx.fillStyle = '#f97316';
      for (let i = 0; i < 6; i++) {
        ctx.beginPath();
        ctx.moveTo(-4 + i * 5, -6);
        ctx.lineTo(4 + i * 5, -24);
        ctx.lineTo(12 + i * 5, -4);
        ctx.fill();
      }
      // 3 Fierce Hound Heads
      const heads = [
        { x: 18, y: -24 },
        { x: 34, y: -4 },
        { x: 24, y: 14 },
      ];
      for (const h of heads) {
        ctx.fillStyle = '#3b0a0a';
        ctx.beginPath();
        ctx.ellipse(h.x, h.y, 13, 10, 0, 0, Math.PI * 2);
        ctx.fill();
        drawInk(2.2);
        ctx.fillStyle = '#fde047';
        ctx.beginPath();
        ctx.arc(h.x + 5, h.y - 2, 2.5, 0, Math.PI * 2);
        ctx.fill();
      }
    } else if (templateId === 'boss_roc') {
      // Colossal Thunder-Fire Phoenix Roc with sweeping layered wings!
      // Outer crimson-fire wings
      ctx.fillStyle = '#b91c1c';
      ctx.beginPath();
      ctx.moveTo(0, -16);
      ctx.quadraticCurveTo(36, -52, 62, -16);
      ctx.quadraticCurveTo(46, 12, 18, 16);
      ctx.lineTo(0, 34);
      ctx.lineTo(-18, 16);
      ctx.quadraticCurveTo(-46, 12, -62, -16);
      ctx.quadraticCurveTo(-36, -52, 0, -16);
      ctx.closePath();
      ctx.fill();
      drawInk(2.5);
      // Mid golden feather layer
      ctx.fillStyle = '#f59e0b';
      ctx.beginPath();
      ctx.moveTo(0, -10);
      ctx.quadraticCurveTo(28, -36, 48, -10);
      ctx.quadraticCurveTo(30, 8, 12, 10);
      ctx.lineTo(0, 22);
      ctx.lineTo(-12, 10);
      ctx.quadraticCurveTo(-30, 8, -48, -10);
      ctx.quadraticCurveTo(-28, -36, 0, -10);
      ctx.closePath();
      ctx.fill();
      drawInk(1.8);
      // Electric lightning arcs across wingtips
      ctx.strokeStyle = '#fef08a';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(-54, -14);
      ctx.lineTo(-34, -22);
      ctx.lineTo(-18, -8);
      ctx.moveTo(54, -14);
      ctx.lineTo(34, -22);
      ctx.lineTo(18, -8);
      ctx.stroke();
      // Imperial bird head & blazing crown
      ctx.fillStyle = '#fef08a';
      ctx.beginPath();
      ctx.moveTo(-8, -18);
      ctx.lineTo(0, -44);
      ctx.lineTo(8, -18);
      ctx.closePath();
      ctx.fill();
      drawInk(2);
      ctx.fillStyle = '#38bdf8';
      ctx.beginPath();
      ctx.arc(-4, -14, 2.8, 0, Math.PI * 2);
      ctx.arc(4, -14, 2.8, 0, Math.PI * 2);
      ctx.fill();
    } else if (templateId === 'boss_medusa') {
      // Medusa Serpent Queen with coiled emerald-gold tail & writhing snake crown
      ctx.strokeStyle = INK_WARM;
      ctx.lineWidth = 18;
      ctx.beginPath();
      ctx.moveTo(-30, 32);
      ctx.quadraticCurveTo(22, 38, 16, 12);
      ctx.quadraticCurveTo(-10, -2, 0, -14);
      ctx.stroke();
      ctx.strokeStyle = '#15803d';
      ctx.lineWidth = 13;
      ctx.stroke();
      ctx.strokeStyle = '#4ade80';
      ctx.lineWidth = 4;
      ctx.stroke();
      // Armored torso
      ctx.fillStyle = '#ca8a04';
      ctx.beginPath();
      ctx.moveTo(-14, -4);
      ctx.lineTo(-12, -26);
      ctx.lineTo(12, -26);
      ctx.lineTo(14, -4);
      ctx.closePath();
      ctx.fill();
      drawInk(2.2);
      // Snake hair tendrils
      ctx.strokeStyle = '#22c55e';
      ctx.lineWidth = 3.2;
      for (const a of [-2.4, -2.0, -1.6, -1.2, -0.8]) {
        ctx.beginPath();
        ctx.moveTo(0, -38);
        ctx.quadraticCurveTo(Math.cos(a) * 18, -38 + Math.sin(a) * 20, Math.cos(a) * 28, -32 + Math.sin(a) * 26);
        ctx.stroke();
      }
      ctx.fillStyle = '#d1fae5';
      ctx.beginPath();
      ctx.ellipse(0, -36, 9, 10, 0, 0, Math.PI * 2);
      ctx.fill();
      drawInk(2);
      ctx.fillStyle = '#fef08a';
      ctx.beginPath();
      ctx.arc(-3.5, -37, 2.2, 0, Math.PI * 2);
      ctx.arc(3.5, -37, 2.2, 0, Math.PI * 2);
      ctx.fill();
    } else if (shape === 'beast') {
      // 2.5D Muscular Tiger / Wolf / Lion with 3-tone shading, stripes, claws & roaring maw
      // Sweeping tail
      ctx.strokeStyle = INK_WARM;
      ctx.lineWidth = 6.5;
      ctx.beginPath();
      ctx.moveTo(-26, 8);
      ctx.quadraticCurveTo(-50, -6, -42, -28);
      ctx.stroke();
      ctx.strokeStyle = color;
      ctx.lineWidth = 3.6;
      ctx.stroke();

      // Rear & front muscular legs
      ctx.fillStyle = colDark;
      for (const lx of [-24, -12, 8, 20]) {
        ctx.beginPath();
        ctx.roundRect(lx - 5, 12, 10, 22, 4);
        ctx.fill();
        drawInk(2);
      }
      // Muscular torso (3-tone shaded!)
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.ellipse(-4, 4, 30, 18, -0.06, 0, Math.PI * 2);
      ctx.fill();
      drawInk(2.4);
      ctx.fillStyle = colLight;
      ctx.beginPath();
      ctx.ellipse(-6, -3, 21, 9, -0.08, 0, Math.PI * 2);
      ctx.fill();
      // Stripes / Fur markings
      ctx.strokeStyle = accent;
      ctx.lineWidth = 2.6;
      for (const sx of [-18, -8, 2, 10]) {
        ctx.beginPath();
        ctx.moveTo(sx, -11);
        ctx.lineTo(sx - 4, 4);
        ctx.stroke();
      }
      // Fierce head, pointed ears & roaring jaws
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.ellipse(22, -10, 16, 14, 0, 0, Math.PI * 2);
      ctx.fill();
      drawInk(2.3);
      ctx.fillStyle = colLight;
      ctx.beginPath();
      ctx.moveTo(10, -20);
      ctx.lineTo(15, -32);
      ctx.lineTo(21, -21);
      ctx.moveTo(23, -21);
      ctx.lineTo(29, -32);
      ctx.lineTo(33, -19);
      ctx.fill();
      drawInk(1.8);
      // Snout & bared fangs
      ctx.fillStyle = '#f5e4c8';
      ctx.beginPath();
      ctx.ellipse(31, -5, 7.5, 5.5, 0, 0, Math.PI * 2);
      ctx.fill();
      drawInk(1.5);
      ctx.fillStyle = '#7f1d1d';
      ctx.beginPath();
      ctx.ellipse(32, -2, 5, 3, 0, 0, Math.PI * 2);
      ctx.fill();
      // Fierce predatory eye
      ctx.fillStyle = isUnique ? '#ffe27a' : '#ef4444';
      ctx.beginPath();
      ctx.ellipse(26, -12, 3.2, 2.1, -0.2, 0, Math.PI * 2);
      ctx.fill();
    } else if (shape === 'spider') {
      // Glossy Segmented Desert Scorpion with arched stinger & serrated pincers
      ctx.strokeStyle = INK_WARM;
      ctx.lineWidth = 2.8;
      for (const side of [-1, 1]) {
        for (let i = 0; i < 3; i++) {
          ctx.beginPath();
          ctx.moveTo(side * 14, -4 + i * 8);
          ctx.lineTo(side * 36, -12 + i * 11);
          ctx.lineTo(side * 46, 6 + i * 10);
          ctx.stroke();
        }
      }
      // Segmented venom tail curving overhead
      const tailPts = [
        [-10, 4],
        [-22, -12],
        [-24, -28],
        [-10, -40],
        [6, -38],
      ];
      for (let i = 0; i < tailPts.length; i++) {
        const [tx, ty] = tailPts[i];
        ctx.fillStyle = i % 2 === 0 ? color : accent;
        ctx.beginPath();
        ctx.arc(tx, ty, 7.5 - i * 0.6, 0, Math.PI * 2);
        ctx.fill();
        drawInk(2);
      }
      // Venom stinger tip
      ctx.fillStyle = '#fef08a';
      ctx.beginPath();
      ctx.moveTo(8, -42);
      ctx.lineTo(20, -34);
      ctx.lineTo(8, -32);
      ctx.closePath();
      ctx.fill();
      drawInk(1.6);
      // 3-tone glossy carapace
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.ellipse(0, 6, 24, 17, 0, 0, Math.PI * 2);
      ctx.fill();
      drawInk(2.4);
      ctx.fillStyle = colLight;
      ctx.beginPath();
      ctx.ellipse(-4, 0, 14, 7, -0.2, 0, Math.PI * 2);
      ctx.fill();
      // Serrated heavy pincers
      ctx.fillStyle = accent;
      ctx.beginPath();
      ctx.arc(28, -10, 10, 0.45, Math.PI * 1.65);
      ctx.closePath();
      ctx.fill();
      drawInk(2);
      ctx.beginPath();
      ctx.arc(28, 14, 10, 0.45, Math.PI * 1.65);
      ctx.closePath();
      ctx.fill();
      drawInk(2);
    } else if (shape === 'bird' || shape === 'dragon') {
      // Layered Feathered Winged Beast / Wyvern
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.moveTo(0, -16);
      ctx.quadraticCurveTo(32, -46, 56, -12);
      ctx.quadraticCurveTo(38, 12, 16, 16);
      ctx.lineTo(0, 30);
      ctx.lineTo(-16, 16);
      ctx.quadraticCurveTo(-38, 12, -56, -12);
      ctx.quadraticCurveTo(-32, -46, 0, -16);
      ctx.closePath();
      ctx.fill();
      drawInk(2.4);
      ctx.fillStyle = colLight;
      ctx.beginPath();
      ctx.ellipse(0, -2, 16, 20, 0, 0, Math.PI * 2);
      ctx.fill();
      drawInk(2);
      ctx.fillStyle = accent;
      ctx.beginPath();
      ctx.moveTo(-7, -20);
      ctx.lineTo(0, -38);
      ctx.lineTo(7, -20);
      ctx.closePath();
      ctx.fill();
      drawInk(1.8);
      ctx.fillStyle = '#fff5cc';
      ctx.beginPath();
      ctx.arc(-5, -12, 2.6, 0, Math.PI * 2);
      ctx.arc(5, -12, 2.6, 0, Math.PI * 2);
      ctx.fill();
    } else if (shape === 'serpent') {
      // Coiled 3-Tone Hooded Cobra
      ctx.strokeStyle = INK_WARM;
      ctx.lineWidth = 16;
      ctx.beginPath();
      ctx.moveTo(-26, 28);
      ctx.quadraticCurveTo(20, 32, 14, 8);
      ctx.quadraticCurveTo(-12, -6, 0, -24);
      ctx.stroke();
      ctx.strokeStyle = color;
      ctx.lineWidth = 11;
      ctx.stroke();
      ctx.strokeStyle = colLight;
      ctx.lineWidth = 4;
      ctx.stroke();
      ctx.fillStyle = accent;
      ctx.beginPath();
      ctx.ellipse(0, -22, 19, 15, 0, 0, Math.PI * 2);
      ctx.fill();
      drawInk(2.2);
      ctx.fillStyle = '#ffe485';
      ctx.beginPath();
      ctx.arc(-5, -24, 2.6, 0, Math.PI * 2);
      ctx.arc(5, -24, 2.6, 0, Math.PI * 2);
      ctx.fill();
    } else if (shape === 'golem' || shape === 'yeti') {
      // Towering Shaggy Yeti / Runed Stone Golem (2.5D Heavy Proportions!)
      // Heavy legs
      ctx.fillStyle = colDark;
      ctx.fillRect(-18, 16, 13, 22);
      ctx.strokeRect(-18, 16, 13, 22);
      ctx.fillRect(5, 16, 13, 22);
      ctx.strokeRect(5, 16, 13, 22);
      // Massive shoulders & arms
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.ellipse(-26, 0, 14, 18, 0.2, 0, Math.PI * 2);
      ctx.ellipse(26, 0, 14, 18, -0.2, 0, Math.PI * 2);
      ctx.fill();
      drawInk(2.4);
      // Broad torso with 3-tone highlight
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.moveTo(-24, -18);
      ctx.lineTo(24, -18);
      ctx.lineTo(18, 22);
      ctx.lineTo(-18, 22);
      ctx.closePath();
      ctx.fill();
      drawInk(2.5);
      ctx.fillStyle = colLight;
      ctx.beginPath();
      ctx.ellipse(-4, -6, 16, 12, 0, 0, Math.PI * 2);
      ctx.fill();
      // Glowing rune / shaggy fur tuft
      ctx.fillStyle = accLight;
      ctx.beginPath();
      ctx.moveTo(0, -14);
      ctx.lineTo(10, -2);
      ctx.lineTo(0, 10);
      ctx.lineTo(-10, -2);
      ctx.closePath();
      ctx.fill();
      drawInk(1.6);
      // Horned / Browed head
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.ellipse(0, -28, 13, 11, 0, 0, Math.PI * 2);
      ctx.fill();
      drawInk(2.3);
      ctx.fillStyle = '#ffe680';
      ctx.beginPath();
      ctx.arc(-4.5, -29, 2.5, 0, Math.PI * 2);
      ctx.arc(4.5, -29, 2.5, 0, Math.PI * 2);
      ctx.fill();
    } else if (shape === 'wasp') {
      // Translucent-Winged Desert Ong
      ctx.fillStyle = 'rgba(224, 242, 254, 0.72)';
      ctx.beginPath();
      ctx.ellipse(-22, -16, 26, 11, -0.35, 0, Math.PI * 2);
      ctx.ellipse(22, -16, 26, 11, 0.35, 0, Math.PI * 2);
      ctx.fill();
      drawInk(1.8);
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.ellipse(0, 10, 16, 23, 0, 0, Math.PI * 2);
      ctx.fill();
      drawInk(2.4);
      ctx.fillStyle = accent;
      ctx.fillRect(-13, 2, 26, 6);
      ctx.fillRect(-11, 14, 22, 5);
      ctx.fillStyle = INK_WARM;
      ctx.beginPath();
      ctx.moveTo(-4, 30);
      ctx.lineTo(0, 44);
      ctx.lineTo(4, 30);
      ctx.fill();
      ctx.fillStyle = colLight;
      ctx.beginPath();
      ctx.ellipse(0, -14, 11, 10, 0, 0, Math.PI * 2);
      ctx.fill();
      drawInk(2);
      ctx.fillStyle = '#fef08a';
      ctx.beginPath();
      ctx.arc(-4, -15, 2.6, 0, Math.PI * 2);
      ctx.arc(4, -15, 2.6, 0, Math.PI * 2);
      ctx.fill();
    } else if (shape === 'ghost') {
      // Fierce Floating Wuxia Specter / Yeoha with tattered robe & spectral claws
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.moveTo(0, -40);
      ctx.quadraticCurveTo(28, -32, 24, 12);
      ctx.lineTo(18, 36);
      ctx.lineTo(7, 20);
      ctx.lineTo(0, 38);
      ctx.lineTo(-9, 20);
      ctx.lineTo(-20, 36);
      ctx.lineTo(-24, 12);
      ctx.quadraticCurveTo(-28, -32, 0, -40);
      ctx.closePath();
      ctx.fill();
      drawInk(2.3);
      ctx.fillStyle = colLight;
      ctx.globalAlpha = 0.5;
      ctx.beginPath();
      ctx.ellipse(-6, -12, 10, 20, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 1;
      // Hypnotic Spirit Core / Eyes
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.ellipse(0, -16, 12, 8.5, 0, 0, Math.PI * 2);
      ctx.fill();
      drawInk(1.8);
      ctx.fillStyle = accent;
      ctx.beginPath();
      ctx.arc(0, -16, 5.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = INK_WARM;
      ctx.beginPath();
      ctx.arc(0, -16, 2.2, 0, Math.PI * 2);
      ctx.fill();
    } else if (shape === 'flower') {
      // Carnivorous Blood Devil Blossom
      for (let i = 0; i < 6; i++) {
        const a = (i * Math.PI) / 3;
        ctx.save();
        ctx.rotate(a);
        ctx.fillStyle = i % 2 === 0 ? color : colLight;
        ctx.beginPath();
        ctx.ellipse(0, -24, 12, 18, 0, 0, Math.PI * 2);
        ctx.fill();
        drawInk(2);
        ctx.restore();
      }
      ctx.fillStyle = '#4c0519';
      ctx.beginPath();
      ctx.arc(0, 0, 16, 0, Math.PI * 2);
      ctx.fill();
      drawInk(2.4);
      ctx.fillStyle = '#fef08a';
      for (let i = 0; i < 6; i++) {
        const a = (i * Math.PI) / 3;
        ctx.beginPath();
        ctx.arc(Math.cos(a) * 9, Math.sin(a) * 9, 2.4, 0, Math.PI * 2);
        ctx.fill();
      }
    } else if (shape === 'terracotta') {
      // Qin Terracotta Imperial Guard (2.5D armored proportions + bronze halberd)
      // Boots & greaves
      ctx.fillStyle = colDark;
      ctx.fillRect(-12, 18, 9, 20);
      ctx.strokeRect(-12, 18, 9, 20);
      ctx.fillRect(3, 18, 9, 20);
      ctx.strokeRect(3, 18, 9, 20);
      // Lamellar terracotta breastplate
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.moveTo(-17, -14);
      ctx.lineTo(17, -14);
      ctx.lineTo(14, 20);
      ctx.lineTo(-14, 20);
      ctx.closePath();
      ctx.fill();
      drawInk(2.4);
      ctx.fillStyle = colLight;
      ctx.fillRect(-14, -12, 12, 30);
      // Bronze chest plates & belt
      ctx.fillStyle = accent;
      ctx.fillRect(-14, -6, 28, 7);
      ctx.fillRect(-13, 7, 26, 6);
      // Helmet & topknot
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.ellipse(0, -27, 10, 11, 0, 0, Math.PI * 2);
      ctx.fill();
      drawInk(2.2);
      ctx.fillStyle = accent;
      ctx.fillRect(-7, -40, 14, 7);
      ctx.strokeRect(-7, -40, 14, 7);
      // Long Imperial Halberd
      ctx.strokeStyle = INK_WARM;
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(24, 34);
      ctx.lineTo(24, -40);
      ctx.stroke();
      ctx.fillStyle = '#e2e8f0';
      ctx.beginPath();
      ctx.moveTo(24, -40);
      ctx.lineTo(38, -26);
      ctx.lineTo(24, -16);
      ctx.closePath();
      ctx.fill();
      drawInk(1.8);
    } else if (shape === 'sphinx') {
      // Golden Nemes Sphinx / Pharaoh Guardian
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.ellipse(-4, 16, 34, 17, 0, 0, Math.PI * 2);
      ctx.fill();
      drawInk(2.5);
      ctx.fillStyle = colLight;
      ctx.fillRect(10, 22, 24, 9);
      ctx.strokeRect(10, 22, 24, 9);
      ctx.fillStyle = '#1e3a8a';
      ctx.beginPath();
      ctx.moveTo(6, -36);
      ctx.lineTo(30, -24);
      ctx.lineTo(34, 8);
      ctx.lineTo(-4, 8);
      ctx.lineTo(-2, -24);
      ctx.closePath();
      ctx.fill();
      drawInk(2.2);
      ctx.strokeStyle = accent;
      ctx.lineWidth = 2.2;
      for (const y of [-20, -11, -2]) {
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(28, y);
        ctx.stroke();
      }
      ctx.fillStyle = accent;
      ctx.beginPath();
      ctx.ellipse(15, -14, 10, 11, 0, 0, Math.PI * 2);
      ctx.fill();
      drawInk(2.1);
      ctx.fillStyle = '#38bdf8';
      ctx.beginPath();
      ctx.arc(12, -15, 2.3, 0, Math.PI * 2);
      ctx.arc(20, -15, 2.3, 0, Math.PI * 2);
      ctx.fill();
    } else if (shape === 'slime') {
      // Mangyang / Forest Spirit Sprout (3-tone shaded!)
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.ellipse(0, 10, 24, 17, 0, 0, Math.PI * 2);
      ctx.fill();
      drawInk(2.3);
      ctx.fillStyle = colLight;
      ctx.beginPath();
      ctx.ellipse(-7, 3, 12, 7, -0.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#5f993e';
      ctx.beginPath();
      ctx.moveTo(0, -8);
      ctx.quadraticCurveTo(-14, -26, -2, -30);
      ctx.quadraticCurveTo(8, -18, 0, -8);
      ctx.fill();
      drawInk(1.8);
      ctx.fillStyle = '#231814';
      ctx.beginPath();
      ctx.arc(-7, 8, 2.6, 0, Math.PI * 2);
      ctx.arc(7, 8, 2.6, 0, Math.PI * 2);
      ctx.fill();
    } else {
      // 2.5D JX1 Wuxia Humanoid Bandit / Outlaw / Skeleton / Boss Warlord (1:3.8 heroic proportions!)
      // Flowing battle cloak
      ctx.fillStyle = accent;
      ctx.beginPath();
      ctx.moveTo(-16, -18);
      ctx.lineTo(-28, 26);
      ctx.quadraticCurveTo(0, 32, 26, 24);
      ctx.lineTo(16, -18);
      ctx.closePath();
      ctx.fill();
      drawInk(2.2);
      // Articulated legs & boots
      ctx.fillStyle = '#2b2019';
      ctx.fillRect(-10, 18, 8, 18);
      ctx.strokeRect(-10, 18, 8, 18);
      ctx.fillRect(2, 18, 8, 18);
      ctx.strokeRect(2, 18, 8, 18);
      // Broad shoulders & tapered waist tunic (3-tone shading)
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.moveTo(-18, -18);
      ctx.lineTo(18, -18);
      ctx.lineTo(13, 12);
      ctx.lineTo(16, 22);
      ctx.lineTo(-16, 22);
      ctx.lineTo(-13, 12);
      ctx.closePath();
      ctx.fill();
      drawInk(2.3);
      ctx.fillStyle = colLight;
      ctx.beginPath();
      ctx.moveTo(-16, -16);
      ctx.lineTo(-2, -16);
      ctx.lineTo(-4, 18);
      ctx.lineTo(-14, 18);
      ctx.closePath();
      ctx.fill();
      // Waist sash & jade buckle
      ctx.fillStyle = '#d9ae52';
      ctx.fillRect(-13, 6, 26, 5);
      ctx.strokeRect(-13, 6, 26, 5);
      // Crisp non-chibi head (smaller proportioned!) + headscarf / helmet / warlord crown
      ctx.fillStyle = shape === 'skeleton' ? '#ebe4d5' : '#f2cda8';
      ctx.beginPath();
      ctx.ellipse(0, -30, 8.5, 10, 0, 0, Math.PI * 2);
      ctx.fill();
      drawInk(2.1);
      // Bandit headband / helmet / boss horns
      ctx.fillStyle = isUnique ? '#eab848' : '#3a241c';
      ctx.beginPath();
      ctx.arc(0, -33, 9.2, Math.PI, 0);
      ctx.fill();
      drawInk(1.8);
      if (isUnique) {
        ctx.fillStyle = '#fbbf24';
        ctx.beginPath();
        ctx.moveTo(-9, -36);
        ctx.lineTo(-15, -48);
        ctx.lineTo(-5, -39);
        ctx.moveTo(9, -36);
        ctx.lineTo(15, -48);
        ctx.lineTo(5, -39);
        ctx.fill();
        drawInk(1.5);
      }
      // Curved Wuxia Sabre / Halberd
      ctx.strokeStyle = '#e5edf5';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(18, 4);
      ctx.quadraticCurveTo(36, -14, 30, -38);
      ctx.stroke();
      ctx.strokeStyle = INK_WARM;
      ctx.lineWidth = 1.4;
      ctx.stroke();
    }

    this.monsters.set(key, c);
    return c;
  }
}

export const spriteBakery = new SpriteBakery();
