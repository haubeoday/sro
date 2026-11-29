// Zero-GC Object-Pooled Signature Skill VFX, Flying Projectiles & Ground Decals
// - 1.8x - 2.2x enlarged contrast & duration for unmistakable visual impact at 60 FPS (ZERO shadowBlur!)
// - Real flying projectiles (540-680 px/s) with trailing elemental particles & on-impact bursts + ground decals
// - Wuxia Calligraphy Skill Callout floating over the hero on every active skill cast!

import { GraphicsQuality, ImbueElement, WeatherType } from '../types/game';

export interface FloatingText {
  active: boolean;
  x: number;
  y: number;
  vy: number;
  text: string;
  color: string;
  size: number;
  life: number;
  maxLife: number;
  bold: boolean;
  isCallout: boolean;
}

export interface Particle {
  active: boolean;
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  color: string;
  life: number;
  maxLife: number;
  kind: 'spark' | 'dust' | 'petal' | 'shard' | 'flame' | 'footstep' | 'note';
}

export interface SlashEffect {
  active: boolean;
  x: number;
  y: number;
  angle: number;
  radius: number;
  color: string;
  coreColor: string;
  life: number;
  maxLife: number;
  delay: number;
  isCircle: boolean;
  arcHalf: number;
}

export type GroundDecalKind = 'scorch_fire' | 'frost_patch' | 'electric_ring' | 'earth_crack' | 'cast_seal';

export interface GroundDecal {
  active: boolean;
  kind: GroundDecalKind;
  x: number;
  y: number;
  radius: number;
  color: string;
  life: number;
  maxLife: number;
}

export type ProjectileStyle =
  | 'fireball'
  | 'fire_dragon'
  | 'lightning_bolt'
  | 'lightning_serpent'
  | 'ice_bolt'
  | 'ice_orb'
  | 'fly_sword'
  | 'dragon_wave'
  | 'arrow'
  | 'thunder_arrow'
  | 'warlock_orb';

export interface ActiveProjectile {
  active: boolean;
  style: ProjectileStyle;
  x: number;
  y: number;
  startX: number;
  startY: number;
  tx: number;
  ty: number;
  vx: number;
  vy: number;
  speed: number;
  angle: number;
  radius: number;
  color: string;
  trailTimer: number;
  life: number;
  maxLife: number;
  targetId: string | null;
  onImpact?: (px: number, py: number) => void;
}

export type NukeKind =
  | 'fire_dragon'
  | 'meteor_shower'
  | 'snow_storm'
  | 'chain_lightning'
  | 'ring_burst'
  | 'projectile'
  | 'earth_crack'
  | 'stab_beam'
  | 'fly_sword'
  | 'lotus_bloom'
  | 'bagua_flash'
  | 'spear_thrust'
  | 'dark_cyclone'
  | 'glaive_fan'
  | 'dragon_wave'
  | 'thunder_arrow'
  | 'heal_lotus'
  | 'dash_ghost'
  | 'music_wave'
  | 'holy_beam'
  | 'snow_flash'
  | 'armor_break'
  | 'impact_explosion'
  | 'cast_converge'
  | 'flame_cone'
  | 'earth_quake'
  | 'holy_nova';

export interface NukeEffect {
  active: boolean;
  kind: NukeKind;
  x: number;
  y: number;
  tx: number;
  ty: number;
  angle: number;
  chainPoints: { x: number; y: number }[];
  radius: number;
  color: string;
  life: number;
  maxLife: number;
}

export interface WeatherParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  alpha: number;
  phase: number;
}

export interface LaunchingDragon {
  active: boolean;
  element: 'fire' | 'cold' | 'lightning' | 'force';
  startX: number;
  startY: number;
  tx: number;
  ty: number;
  x: number;
  y: number;
  angle: number;
  speed: number;
  elapsed: number;
  duration: number;
  trailTimer: number;
  isSelfSoar: boolean;
}

const MAX_PARTICLES_POOL = 260;
const MAX_TEXTS_POOL = 64;
const MAX_SLASHES_POOL = 48;
const MAX_NUKES_POOL = 48;
const MAX_DECALS_POOL = 32;
const MAX_PROJ_POOL = 32;
const MAX_DRAGONS_POOL = 8;

export class VFXSystem {
  public floatingTexts: FloatingText[] = [];
  public particles: Particle[] = [];
  public slashes: SlashEffect[] = [];
  public nukes: NukeEffect[] = [];
  public decals: GroundDecal[] = [];
  public projectiles: ActiveProjectile[] = [];
  public launchingDragons: LaunchingDragon[] = [];
  public weatherParticles: WeatherParticle[] = [];

  private particleCap = 160;
  private weatherCap = 65;
  public quality: GraphicsQuality = 'medium';

  public shakeTime = 0;
  public shakeIntensity = 0;
  public hitstopTimer = 0;

  constructor() {
    for (let i = 0; i < MAX_PARTICLES_POOL; i++) {
      this.particles.push({ active: false, x: 0, y: 0, vx: 0, vy: 0, size: 3, color: '#fff', life: 0, maxLife: 1, kind: 'spark' });
    }
    for (let i = 0; i < MAX_TEXTS_POOL; i++) {
      this.floatingTexts.push({ active: false, x: 0, y: 0, vy: -48, text: '', color: '#fff', size: 14, life: 0, maxLife: 1, bold: false, isCallout: false });
    }
    for (let i = 0; i < MAX_SLASHES_POOL; i++) {
      this.slashes.push({ active: false, x: 0, y: 0, angle: 0, radius: 90, color: '#f4d9a6', coreColor: '#fff9eb', life: 0, maxLife: 0.4, delay: 0, isCircle: false, arcHalf: 1.15 });
    }
    for (let i = 0; i < MAX_NUKES_POOL; i++) {
      this.nukes.push({ active: false, kind: 'ring_burst', x: 0, y: 0, tx: 0, ty: 0, angle: 0, chainPoints: [], radius: 80, color: '#f5b041', life: 0, maxLife: 0.7 });
    }
    for (let i = 0; i < MAX_DECALS_POOL; i++) {
      this.decals.push({ active: false, kind: 'scorch_fire', x: 0, y: 0, radius: 60, color: '#ff6a1a', life: 0, maxLife: 1.2 });
    }
    for (let i = 0; i < MAX_PROJ_POOL; i++) {
      this.projectiles.push({
        active: false,
        style: 'fireball',
        x: 0,
        y: 0,
        startX: 0,
        startY: 0,
        tx: 0,
        ty: 0,
        vx: 0,
        vy: 0,
        speed: 600,
        angle: 0,
        radius: 18,
        color: '#ff6a1a',
        trailTimer: 0,
        life: 0,
        maxLife: 1,
        targetId: null,
      });
    }
    for (let i = 0; i < MAX_DRAGONS_POOL; i++) {
      this.launchingDragons.push({
        active: false,
        element: 'fire',
        startX: 0,
        startY: 0,
        tx: 0,
        ty: 0,
        x: 0,
        y: 0,
        angle: 0,
        speed: 620,
        elapsed: 0,
        duration: 0.72,
        trailTimer: 0,
        isSelfSoar: false,
      });
    }
    this.setQuality('medium');
  }

  public setQuality(q: GraphicsQuality) {
    this.quality = q;
    this.particleCap = q === 'low' ? 80 : q === 'medium' ? 160 : 260;
    this.weatherCap = q === 'low' ? 28 : q === 'medium' ? 60 : 105;
  }

  public triggerShake(intensity = 5, duration = 0.16) {
    this.shakeIntensity = Math.max(this.shakeIntensity, intensity);
    this.shakeTime = Math.max(this.shakeTime, duration);
  }

  public triggerHitstop(duration = 0.036) {
    this.hitstopTimer = Math.max(this.hitstopTimer, duration);
  }

  private allocParticle(): Particle | null {
    for (let i = 0; i < this.particleCap; i++) {
      if (!this.particles[i].active) return this.particles[i];
    }
    return null;
  }

  public spawnParticle(
    x: number,
    y: number,
    vx: number,
    vy: number,
    size: number,
    color: string,
    life: number,
    kind: Particle['kind'] = 'spark'
  ) {
    const p = this.allocParticle();
    if (!p) return;
    p.active = true;
    p.x = x;
    p.y = y;
    p.vx = vx;
    p.vy = vy;
    p.size = size;
    p.color = color;
    p.life = life;
    p.maxLife = life;
    p.kind = kind;
  }

  public addText(x: number, y: number, text: string, color: string, size = 15, bold = false, isCallout = false) {
    let slot: FloatingText | null = null;
    for (let i = 0; i < MAX_TEXTS_POOL; i++) {
      if (!this.floatingTexts[i].active) {
        slot = this.floatingTexts[i];
        break;
      }
    }
    if (!slot) slot = this.floatingTexts[0];
    slot.active = true;
    slot.x = isCallout ? x : x + (Math.random() - 0.5) * 24;
    slot.y = isCallout ? y - 54 : y - 18;
    slot.vy = isCallout ? -24 : -50;
    slot.text = text;
    slot.color = color;
    slot.size = size;
    slot.life = isCallout ? 0.78 : 1.0;
    slot.maxLife = slot.life;
    slot.bold = bold;
    slot.isCallout = isCallout;
  }

  // Wuxia Calligraphy Skill Callout above Hero!
  public spawnSkillCallout(x: number, y: number, skillName: string, color = '#ffe599') {
    const short = skillName.split(' (')[0];
    this.addText(x, y, `${short}!`, color, 16, true, true);
  }

  public spawnGroundDecal(kind: GroundDecalKind, x: number, y: number, radius: number, color: string, duration = 1.2) {
    let slot: GroundDecal | null = null;
    for (let i = 0; i < MAX_DECALS_POOL; i++) {
      if (!this.decals[i].active) {
        slot = this.decals[i];
        break;
      }
    }
    if (!slot) slot = this.decals[0];
    slot.active = true;
    slot.kind = kind;
    slot.x = x;
    slot.y = y;
    slot.radius = radius;
    slot.color = color;
    slot.life = duration;
    slot.maxLife = duration;
  }

  // Real Flying Spell / Weapon Projectile (540-680 px/s, unmistakable trail & impact callback!)
  public spawnFlyingProjectile(params: {
    style: ProjectileStyle;
    x: number;
    y: number;
    tx: number;
    ty: number;
    speed?: number;
    radius?: number;
    color: string;
    targetId?: string | null;
    onImpact?: (px: number, py: number) => void;
  }) {
    let slot: ActiveProjectile | null = null;
    for (let i = 0; i < MAX_PROJ_POOL; i++) {
      if (!this.projectiles[i].active) {
        slot = this.projectiles[i];
        break;
      }
    }
    if (!slot) slot = this.projectiles[0];
    const dist = Math.max(12, Math.hypot(params.tx - params.x, params.ty - params.y));
    const speed = params.speed || 600;
    const angle = Math.atan2(params.ty - params.y, params.tx - params.x);
    const flightTime = Math.min(1.4, dist / speed);

    slot.active = true;
    slot.style = params.style;
    slot.x = params.x;
    slot.y = params.y;
    slot.startX = params.x;
    slot.startY = params.y;
    slot.tx = params.tx;
    slot.ty = params.ty;
    slot.speed = speed;
    slot.angle = angle;
    slot.vx = Math.cos(angle) * speed;
    slot.vy = Math.sin(angle) * speed;
    slot.radius = params.radius || 22;
    slot.color = params.color;
    slot.trailTimer = 0;
    slot.life = flightTime;
    slot.maxLife = Math.max(0.05, flightTime);
    slot.targetId = params.targetId || null;
    slot.onImpact = params.onImpact;
  }

  private imbueColors(imbue: ImbueElement): [string, string] {
    if (imbue === 'fire') return ['#ff6a1a', '#fff4cc'];
    if (imbue === 'cold') return ['#42c8f5', '#ecfbff'];
    if (imbue === 'lightning') return ['#c478ff', '#faf0ff'];
    if (imbue === 'poison') return ['#4ade80', '#dcfce7'];
    return ['#e8be6b', '#fffaf0'];
  }

  public spawnSlash(
    x: number,
    y: number,
    angle: number,
    imbue: ImbueElement,
    radius = 96,
    isCircle = false,
    delay = 0,
    arcHalf = 1.22
  ) {
    let slot: SlashEffect | null = null;
    for (let i = 0; i < MAX_SLASHES_POOL; i++) {
      if (!this.slashes[i].active) {
        slot = this.slashes[i];
        break;
      }
    }
    if (!slot) slot = this.slashes[0];

    const [color, coreColor] = this.imbueColors(imbue);
    slot.active = true;
    slot.x = x;
    slot.y = y;
    slot.angle = angle;
    slot.radius = radius;
    slot.color = color;
    slot.coreColor = coreColor;
    slot.life = 0.42; // Bold 0.42s readability!
    slot.maxLife = 0.42;
    slot.delay = delay;
    slot.isCircle = isCircle;
    slot.arcHalf = arcHalf;

    if (delay === 0) {
      const count = this.quality === 'low' ? 4 : imbue ? 10 : 6;
      const pKind: Particle['kind'] = imbue === 'cold' ? 'shard' : imbue === 'fire' ? 'flame' : 'spark';
      for (let i = 0; i < count; i++) {
        const a = angle + (Math.random() - 0.5) * 1.6;
        const spd = 90 + Math.random() * 165;
        this.spawnParticle(
          x + Math.cos(a) * (radius * 0.5),
          y + Math.sin(a) * (radius * 0.5),
          Math.cos(a) * spd,
          Math.sin(a) * spd,
          3.2 + Math.random() * 3.5,
          color,
          0.42 + Math.random() * 0.24,
          pKind
        );
      }
    }
  }

  public spawnComboSlashes(x: number, y: number, angle: number, imbue: ImbueElement) {
    this.spawnSlash(x, y, angle - 0.4, imbue, 96, false, 0, 1.15);
    this.spawnSlash(x, y, angle + 0.4, imbue, 108, false, 0.09, 1.15);
    this.spawnSlash(x, y, angle, imbue, 118, false, 0.18, 0.85);
  }

  public spawnFootDust(x: number, y: number, color = '#d9c5a0', isSpeedStep = false) {
    if (this.quality === 'low') return;
    this.spawnParticle(
      x + (Math.random() - 0.5) * 10,
      y + 14,
      (Math.random() - 0.5) * 28,
      -10 - Math.random() * 16,
      isSpeedStep ? 5.5 : 3.5 + Math.random() * 2,
      isSpeedStep ? '#9be7ff' : color,
      isSpeedStep ? 0.5 : 0.36,
      isSpeedStep ? 'footstep' : 'dust'
    );
  }

  public spawnBurst(x: number, y: number, color: string, count = 16, speed = 170, kind: Particle['kind'] = 'spark') {
    const actual = this.quality === 'low' ? Math.max(5, Math.floor(count * 0.45)) : count;
    for (let i = 0; i < actual; i++) {
      const a = (Math.PI * 2 * i) / actual + Math.random() * 0.35;
      const spd = speed * (0.45 + Math.random() * 0.85);
      this.spawnParticle(x, y, Math.cos(a) * spd, Math.sin(a) * spd, 3.4 + Math.random() * 3.6, color, 0.48 + Math.random() * 0.28, kind);
    }
  }

  private allocNuke(): NukeEffect {
    for (let i = 0; i < MAX_NUKES_POOL; i++) {
      if (!this.nukes[i].active) return this.nukes[i];
    }
    return this.nukes[0];
  }

  public spawnSignature(
    kind: NukeKind,
    x: number,
    y: number,
    tx: number,
    ty: number,
    radius: number,
    color: string,
    duration = 0.7
  ) {
    const n = this.allocNuke();
    n.active = true;
    n.kind = kind;
    n.x = x;
    n.y = y;
    n.tx = tx;
    n.ty = ty;
    n.angle = Math.atan2(ty - y, tx - x);
    n.radius = radius;
    n.color = color;
    n.life = duration;
    n.maxLife = duration;
  }

  public spawnDashAfterimages(x0: number, y0: number, x1: number, y1: number) {
    for (let i = 0; i < 3; i++) {
      const t = i / 3;
      this.spawnSignature('dash_ghost', x0 + (x1 - x0) * t, y0 + (y1 - y0) * t, x1, y1, 28, '#e879f9', 0.65 - i * 0.1);
    }
  }

  public spawnMeteorShower(x: number, y: number, tx: number, ty: number, radius: number) {
    this.spawnSignature('meteor_shower', x, y, tx, ty, radius * 1.15, '#ff5a1f', 1.25);
    this.spawnGroundDecal('scorch_fire', tx, ty, radius * 0.85, '#ff5500', 1.7);
    this.spawnBurst(tx, ty, '#ff7722', 26, 240, 'flame');
    this.spawnBurst(tx, ty, '#fff0b3', 14, 165, 'spark');
    this.spawnBurst(tx, ty, '#574842', 12, 110, 'dust');
    this.triggerShake(10, 0.32);
  }

  public spawnSnowStorm(tx: number, ty: number, radius: number) {
    this.spawnSignature('snow_storm', tx, ty, tx, ty, radius * 1.15, '#42c8f5', 1.2);
    this.spawnGroundDecal('frost_patch', tx, ty, radius * 0.85, '#7dd3fc', 1.5);
    this.spawnBurst(tx, ty, '#d8f6ff', 24, 195, 'shard');
    this.triggerShake(7, 0.22);
  }

  public spawnChainLightning(points: { x: number; y: number }[]) {
    if (points.length === 0) return;
    const n = this.allocNuke();
    n.active = true;
    n.kind = 'chain_lightning';
    n.x = points[0].x;
    n.y = points[0].y;
    n.tx = points[0].x;
    n.ty = points[0].y;
    n.chainPoints = points;
    n.radius = 65;
    n.color = '#d8b4fe';
    n.life = 0.85;
    n.maxLife = 0.85;
    for (const p of points) {
      this.spawnGroundDecal('electric_ring', p.x, p.y, 64, '#c084fc', 1.1);
      this.spawnBurst(p.x, p.y, '#f0abfc', 10, 165);
    }
    this.triggerShake(8, 0.24);
  }

  public spawnRing(x: number, y: number, radius: number, color: string) {
    this.spawnSignature('ring_burst', x, y, x, y, radius * 1.2, color, 0.6);
  }

  public spawnMusicNotes(x: number, y: number) {
    this.spawnSignature('music_wave', x, y, x, y, 210, '#5eead4', 0.85);
    for (let i = 0; i < 8; i++) {
      const a = (Math.PI * 2 * i) / 8;
      this.spawnParticle(x, y - 10, Math.cos(a) * 95, Math.sin(a) * 75 - 35, 16, '#fef08a', 0.95, 'note');
    }
  }

  public spawnLaunchingDragon(
    element: LaunchingDragon['element'],
    startX: number,
    startY: number,
    tx: number,
    ty: number,
    isSelfSoar = false
  ) {
    let slot: LaunchingDragon | null = null;
    for (let i = 0; i < MAX_DRAGONS_POOL; i++) {
      if (!this.launchingDragons[i].active) {
        slot = this.launchingDragons[i];
        break;
      }
    }
    if (!slot) slot = this.launchingDragons[0];
    const dx = tx - startX;
    const dy = ty - startY;
    const dist = Math.max(120, Math.hypot(dx, dy));
    const speed = isSelfSoar ? 380 : 610;
    slot.active = true;
    slot.element = element;
    slot.startX = startX;
    slot.startY = startY;
    slot.tx = tx;
    slot.ty = ty;
    slot.x = startX;
    slot.y = startY;
    slot.angle = Math.atan2(dy, dx);
    slot.speed = speed;
    slot.elapsed = 0;
    // Stay alive slightly past arrival so the tail sweeps cleanly through target & dissolves!
    slot.duration = Math.max(0.55, Math.min(0.92, dist / speed + 0.28));
    slot.trailTimer = 0;
    slot.isSelfSoar = isSelfSoar;
  }

  public spawnDragonShatter(x: number, y: number, element: LaunchingDragon['element']) {
    const colA =
      element === 'fire'
        ? '#ef4444'
        : element === 'cold'
        ? '#38bdf8'
        : element === 'lightning'
        ? '#a855f7'
        : '#fbbf24';
    const colB =
      element === 'fire'
        ? '#fde047'
        : element === 'cold'
        ? '#ffffff'
        : element === 'lightning'
        ? '#fde047'
        : '#ffffff';
    const pKind: Particle['kind'] = element === 'fire' ? 'flame' : element === 'cold' ? 'shard' : 'spark';
    const count = this.quality === 'low' ? 12 : 24;
    for (let i = 0; i < count; i++) {
      const a = (i / count) * Math.PI * 2 + Math.random() * 0.3;
      const rad = 16 + Math.random() * 18;
      const spd = 75 + Math.random() * 110;
      this.spawnParticle(
        x + Math.cos(a) * rad,
        y - 8 + Math.sin(a) * rad * 0.65,
        Math.cos(a) * spd,
        Math.sin(a) * spd - 25,
        2.8 + Math.random() * 2.5,
        i % 2 === 0 ? colA : colB,
        0.38 + Math.random() * 0.22,
        pKind
      );
    }
  }

  public update(dt: number, weather: WeatherType, isJangan: boolean, viewW: number, viewH: number) {
    if (this.shakeTime > 0) {
      this.shakeTime = Math.max(0, this.shakeTime - dt);
      if (this.shakeTime === 0) this.shakeIntensity = 0;
    }

    // Update Flying Projectiles + Continuous Elemental Trails + On-Impact Callback!
    for (let i = 0; i < MAX_PROJ_POOL; i++) {
      const pr = this.projectiles[i];
      if (!pr.active) continue;
      pr.x += pr.vx * dt;
      pr.y += pr.vy * dt;
      pr.life -= dt;
      pr.trailTimer -= dt;

      if (pr.trailTimer <= 0) {
        pr.trailTimer = this.quality === 'low' ? 0.05 : 0.02;
        const pKind: Particle['kind'] =
          pr.style === 'fireball' || pr.style === 'fire_dragon'
            ? 'flame'
            : pr.style === 'ice_bolt' || pr.style === 'ice_orb'
            ? 'shard'
            : 'spark';
        this.spawnParticle(
          pr.x + (Math.random() - 0.5) * 10,
          pr.y + (Math.random() - 0.5) * 10,
          -pr.vx * 0.12 + (Math.random() - 0.5) * 45,
          -pr.vy * 0.12 + (Math.random() - 0.5) * 45,
          pr.radius * 0.32,
          pr.color,
          0.32,
          pKind
        );
      }

      if (pr.life <= 0) {
        pr.active = false;
        const cb = pr.onImpact;
        pr.onImpact = undefined;
        if (cb) cb(pr.tx, pr.ty);
      }
    }

    for (let i = 0; i < MAX_DECALS_POOL; i++) {
      const d = this.decals[i];
      if (!d.active) continue;
      d.life -= dt;
      if (d.life <= 0) d.active = false;
    }

    for (let i = 0; i < MAX_TEXTS_POOL; i++) {
      const ft = this.floatingTexts[i];
      if (!ft.active) continue;
      ft.y += ft.vy * dt;
      ft.vy *= 0.96;
      ft.life -= dt;
      if (ft.life <= 0) ft.active = false;
    }

    for (let i = 0; i < this.particleCap; i++) {
      const p = this.particles[i];
      if (!p.active) continue;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vx *= 0.94;
      p.vy *= 0.94;
      p.life -= dt;
      if (p.life <= 0) p.active = false;
    }

    for (let i = 0; i < MAX_SLASHES_POOL; i++) {
      const s = this.slashes[i];
      if (!s.active) continue;
      if (s.delay > 0) {
        s.delay -= dt;
        continue;
      }
      s.life -= dt;
      if (s.life <= 0) s.active = false;
    }

    for (let i = 0; i < MAX_NUKES_POOL; i++) {
      const n = this.nukes[i];
      if (!n.active) continue;
      n.life -= dt;
      if (n.life <= 0) n.active = false;
    }

    // Update Launching Chinese Energy Dragons (head leads spell to target, then dissolves into particles!)
    for (let i = 0; i < MAX_DRAGONS_POOL; i++) {
      const dr = this.launchingDragons[i];
      if (!dr.active) continue;
      dr.elapsed += dt;
      const t = Math.min(1, dr.elapsed / Math.max(0.05, dr.duration));
      const travelT = Math.min(1.18, dr.elapsed * dr.speed / Math.max(120, Math.hypot(dr.tx - dr.startX, dr.ty - dr.startY)));
      dr.x = dr.startX + (dr.tx - dr.startX) * travelT;
      dr.y = dr.startY + (dr.ty - dr.startY) * travelT - (dr.isSelfSoar ? Math.sin(t * Math.PI) * 32 : 0);
      dr.trailTimer -= dt;
      if (dr.trailTimer <= 0) {
        dr.trailTimer = this.quality === 'low' ? 0.055 : 0.025;
        const pCol =
          dr.element === 'fire'
            ? Math.random() < 0.5 ? '#ff7a1a' : '#fde047'
            : dr.element === 'cold'
            ? Math.random() < 0.5 ? '#38bdf8' : '#ffffff'
            : dr.element === 'lightning'
            ? Math.random() < 0.5 ? '#a855f7' : '#fde047'
            : Math.random() < 0.5 ? '#fbbf24' : '#ffffff';
        const pKind: Particle['kind'] = dr.element === 'fire' ? 'flame' : dr.element === 'cold' ? 'shard' : 'spark';
        this.spawnParticle(
          dr.x + (Math.random() - 0.5) * 14,
          dr.y + (Math.random() - 0.5) * 14,
          -Math.cos(dr.angle) * 55 + (Math.random() - 0.5) * 40,
          -Math.sin(dr.angle) * 55 + (Math.random() - 0.5) * 40,
          2.6 + (1 - t) * 2.2,
          pCol,
          0.32,
          pKind
        );
      }
      if (dr.elapsed >= dr.duration) {
        dr.active = false;
      }
    }

    const targetWeather =
      weather === 'clear'
        ? isJangan && this.quality !== 'low'
          ? Math.floor(this.weatherCap * 0.45)
          : Math.floor(this.weatherCap * 0.22)
        : this.weatherCap;

    while (this.weatherParticles.length < targetWeather) {
      this.weatherParticles.push({
        x: Math.random() * viewW,
        y: Math.random() * viewH,
        vx: weather === 'sandstorm' ? -220 - Math.random() * 120 : weather === 'rain' ? -75 : -18 + Math.random() * 36,
        vy: weather === 'rain' ? 460 + Math.random() * 160 : weather === 'snow' ? 48 + Math.random() * 44 : weather === 'sandstorm' ? 28 : 18 + Math.random() * 22,
        size: weather === 'rain' ? 1.8 : weather === 'snow' ? 2.5 + Math.random() * 2.5 : 3 + Math.random() * 3.5,
        alpha: 0.35 + Math.random() * 0.45,
        phase: Math.random() * Math.PI * 2,
      });
    }
    if (this.weatherParticles.length > targetWeather) {
      this.weatherParticles.length = targetWeather;
    }

    for (let i = 0; i < this.weatherParticles.length; i++) {
      const wp = this.weatherParticles[i];
      wp.phase += dt * 2.2;
      wp.x += (wp.vx + (weather === 'clear' || weather === 'snow' ? Math.sin(wp.phase) * 18 : 0)) * dt;
      wp.y += wp.vy * dt;
      if (wp.x < -20) wp.x = viewW + 10;
      if (wp.x > viewW + 20) wp.x = -10;
      if (wp.y > viewH + 20) {
        wp.y = -10;
        wp.x = Math.random() * viewW;
      }
      if (wp.y < -20) wp.y = viewH + 10;
    }
  }
}
