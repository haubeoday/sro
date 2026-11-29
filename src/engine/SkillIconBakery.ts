// Hand-Painted Wuxia Skill & Hotbar Item Icon Bakery (64x64 cached DataURLs)
// Each skill across Chinese (7 masteries) & European (6 classes) + consumables gets a bespoke illustration!
// Automatically supports optional PNG overrides at /sprites/icons/<id>.png

import { MasteryId, SkillKind } from '../types/game';

const INK = '#221611';

const MASTERY_BG: Record<MasteryId | 'item' | 'zerk', [string, string, string]> = {
  bicheon: ['#1f3654', '#2e5580', '#7ec2f2'],
  heuksal: ['#4a1c24', '#7a252d', '#f07167'],
  pacheon: ['#1d4029', '#2f6b42', '#8ee39b'],
  fire: ['#5c1f12', '#a83c1b', '#ffb55a'],
  lightning: ['#2d1d52', '#52348f', '#d5a8ff'],
  cold: ['#173852', '#266a8f', '#9be7ff'],
  force: ['#234525', '#3e7a44', '#b8f288'],
  warrior: ['#4f1e1e', '#852f27', '#f29268'],
  rogue: ['#3d2d17', '#735120', '#f5c767'],
  wizard: ['#1a2957', '#2e4e9e', '#8cbcff'],
  warlock: ['#381847', '#66267d', '#d988ff'],
  cleric: ['#4f3d16', '#8c6d24', '#fff099'],
  bard: ['#154242', '#247573', '#8ef2e5'],
  item: ['#302218', '#543c29', '#e5c178'],
  zerk: ['#591616', '#9e2b1c', '#ffd166'],
};

class SkillIconBakery {
  private cache = new Map<string, string>();
  private pngOverrides = new Map<string, string>();
  private probed = new Set<string>();

  public getIconUrl(id: string, mastery: MasteryId | 'item' | 'zerk' = 'item', kind: SkillKind | 'item' = 'attack'): string {
    const override = this.pngOverrides.get(id);
    if (override) return override;

    // Non-blocking background check for user custom PNG in public/sprites/icons/<id>.png
    if (typeof window !== 'undefined' && !this.probed.has(id)) {
      this.probed.add(id);
      const img = new Image();
      img.onload = () => {
        this.pngOverrides.set(id, `/sprites/icons/${id}.png`);
      };
      img.src = `/sprites/icons/${id}.png`;
    }

    const key = `${id}_${mastery}_${kind}`;
    const cached = this.cache.get(key);
    if (cached) return cached;

    const url = this.bakeIcon(id, mastery, kind);
    this.cache.set(key, url);
    return url;
  }

  private bakeIcon(id: string, mastery: MasteryId | 'item' | 'zerk', kind: SkillKind | 'item'): string {
    if (typeof document === 'undefined') return '';
    const c = document.createElement('canvas');
    c.width = 64;
    c.height = 64;
    const ctx = c.getContext('2d')!;
    const [bgDark, bgMid, hi] = MASTERY_BG[mastery] || MASTERY_BG.item;
    const isPassive = kind === 'passive';

    // 1. Rich elemental radial backdrop
    const grad = ctx.createRadialGradient(32, 24, 4, 32, 32, 42);
    grad.addColorStop(0, bgMid);
    grad.addColorStop(1, bgDark);
    ctx.fillStyle = grad;
    ctx.fillRect(2, 2, 60, 60);

    // Soft top bevel sheen
    const sheen = ctx.createLinearGradient(0, 0, 0, 32);
    sheen.addColorStop(0, 'rgba(255, 245, 220, 0.22)');
    sheen.addColorStop(1, 'rgba(255, 245, 220, 0)');
    ctx.fillStyle = sheen;
    ctx.fillRect(3, 3, 58, 28);

    // 2. Bespoke Hand-Painted Glyph per Skill/Item ID
    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    this.drawGlyph(ctx, id, hi, bgMid);
    ctx.restore();

    // 3. Classical RPG Double Frame (Bronze-Gold for Active / Antique Silver for Passive)
    ctx.strokeStyle = INK;
    ctx.lineWidth = 4;
    ctx.strokeRect(1.5, 1.5, 61, 61);

    ctx.strokeStyle = isPassive ? '#9eaab8' : '#d6ae5e';
    ctx.lineWidth = 2.2;
    ctx.strokeRect(3, 3, 58, 58);

    ctx.strokeStyle = isPassive ? 'rgba(220,232,245,0.4)' : 'rgba(255,234,175,0.5)';
    ctx.lineWidth = 1;
    ctx.strokeRect(5.5, 5.5, 53, 53);

    // Corner filigree studs
    ctx.fillStyle = isPassive ? '#cbd5e1' : '#f7d98b';
    for (const [cx, cy] of [[6, 6], [58, 6], [6, 58], [58, 58]]) {
      ctx.beginPath();
      ctx.arc(cx, cy, 2, 0, Math.PI * 2);
      ctx.fill();
    }

    // Passive circular emblem in bottom-right
    if (isPassive) {
      ctx.fillStyle = '#1e242b';
      ctx.strokeStyle = '#cbd5e1';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(52, 52, 7, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#e2e8f0';
      ctx.font = 'bold 9px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('P', 52, 55);
    }

    return c.toDataURL('image/png');
  }

  private drawGlyph(ctx: CanvasRenderingContext2D, id: string, hi: string, mid: string) {
    const drawSword = (x1: number, y1: number, x2: number, y2: number, bladeColor = '#f2ede2', w = 4.5) => {
      ctx.strokeStyle = INK;
      ctx.lineWidth = w + 2.6;
      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.lineTo(x2, y2);
      ctx.stroke();
      ctx.strokeStyle = bladeColor;
      ctx.lineWidth = w;
      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.lineTo(x2, y2);
      ctx.stroke();
    };

    switch (id) {
      // ==================== BICHEON (PHI THIÊN KIẾM PHÁP) ====================
      case 'bi_combo': {
        // 3 diagonal layered slash arcs + crossed sword
        for (let i = 0; i < 3; i++) {
          ctx.strokeStyle = i === 1 ? '#ffffff' : hi;
          ctx.lineWidth = 3.5 - i * 0.5;
          ctx.beginPath();
          ctx.arc(34, 34, 15 + i * 5, -2.5 + i * 0.3, -0.3 + i * 0.2);
          ctx.stroke();
        }
        drawSword(16, 48, 48, 16);
        break;
      }
      case 'bi_knockdown': {
        // Downward cleaving blade cracking earth below
        ctx.strokeStyle = '#e8b968';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.moveTo(12, 48);
        ctx.lineTo(24, 44);
        ctx.lineTo(32, 52);
        ctx.lineTo(42, 43);
        ctx.lineTo(54, 49);
        ctx.stroke();
        drawSword(46, 12, 28, 45, '#d6efff', 5);
        break;
      }
      case 'bi_stab': {
        // Piercing straight thrust + crimson starburst
        ctx.fillStyle = '#ef4444';
        ctx.beginPath();
        ctx.arc(46, 18, 11, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#fff5d6';
        ctx.beginPath();
        ctx.arc(46, 18, 5, 0, Math.PI * 2);
        ctx.fill();
        drawSword(12, 52, 46, 18, '#ffffff', 4.5);
        break;
      }
      case 'bi_flysword': {
        // Flying sword leaving cyan qi ribbon
        ctx.strokeStyle = '#7dd3fc';
        ctx.lineWidth = 6;
        ctx.beginPath();
        ctx.moveTo(10, 48);
        ctx.quadraticCurveTo(22, 40, 34, 30);
        ctx.stroke();
        drawSword(24, 40, 52, 14, '#e0f7ff', 4.5);
        break;
      }
      case 'bi_armorbreak': {
        // Cracked shield split in two
        ctx.fillStyle = '#8b99a8';
        ctx.strokeStyle = INK;
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.moveTo(16, 16);
        ctx.lineTo(48, 16);
        ctx.lineTo(44, 40);
        ctx.lineTo(32, 52);
        ctx.lineTo(20, 40);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.strokeStyle = '#fb923c';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(36, 14);
        ctx.lineTo(28, 30);
        ctx.lineTo(36, 36);
        ctx.lineTo(27, 50);
        ctx.stroke();
        break;
      }
      case 'bi_shieldbuff': {
        // Golden dragon shield radiant
        ctx.fillStyle = '#d9a441';
        ctx.strokeStyle = INK;
        ctx.lineWidth = 2.4;
        ctx.beginPath();
        ctx.moveTo(16, 14);
        ctx.lineTo(48, 14);
        ctx.lineTo(46, 38);
        ctx.lineTo(32, 53);
        ctx.lineTo(18, 38);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.strokeStyle = '#fff5cc';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(32, 31, 9, 0, Math.PI * 2);
        ctx.stroke();
        break;
      }
      case 'bi_lotus_aoe': {
        // Spinning 6-petal sword lotus
        ctx.translate(32, 32);
        for (let i = 0; i < 6; i++) {
          ctx.rotate(Math.PI / 3);
          ctx.fillStyle = i % 2 === 0 ? '#93d5ff' : '#e0f4ff';
          ctx.strokeStyle = INK;
          ctx.lineWidth = 1.6;
          ctx.beginPath();
          ctx.moveTo(0, 0);
          ctx.quadraticCurveTo(9, -12, 0, -23);
          ctx.quadraticCurveTo(-9, -12, 0, 0);
          ctx.fill();
          ctx.stroke();
        }
        break;
      }
      case 'bi_passive': {
        ctx.fillStyle = '#94a3b8';
        ctx.strokeStyle = INK;
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.arc(32, 32, 17, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.strokeStyle = '#f8fafc';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(32, 32, 10, 0, Math.PI * 2);
        ctx.stroke();
        break;
      }

      // ==================== HEUKSAL (HẮC SÁT THƯƠNG PHÁP) ====================
      case 'hk_soulspear': {
        // Spear thrust wrapped in dark crimson-violet spiral
        ctx.strokeStyle = '#c084fc';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(32, 32, 16, 0.3, 2.7);
        ctx.stroke();
        drawSword(12, 52, 50, 14, '#fca5a5', 5);
        ctx.fillStyle = '#ef4444';
        ctx.beginPath();
        ctx.moveTo(52, 12);
        ctx.lineTo(38, 16);
        ctx.lineTo(48, 26);
        ctx.closePath();
        ctx.fill();
        break;
      }
      case 'hk_whirlwind': {
        // Black-red 360 cyclone around spear
        ctx.strokeStyle = '#1f1114';
        ctx.lineWidth = 6;
        ctx.beginPath();
        ctx.arc(32, 32, 19, 0, Math.PI * 1.6);
        ctx.stroke();
        ctx.strokeStyle = '#f87171';
        ctx.lineWidth = 3.5;
        ctx.beginPath();
        ctx.arc(32, 32, 14, 1.2, Math.PI * 2.5);
        ctx.stroke();
        drawSword(22, 42, 42, 22, '#fff0e5', 3.5);
        break;
      }
      case 'hk_sweep': {
        // Broad glaive arc sweep
        ctx.strokeStyle = '#fb7185';
        ctx.lineWidth = 7;
        ctx.beginPath();
        ctx.arc(32, 36, 22, Math.PI * 1.1, Math.PI * 1.9);
        ctx.stroke();
        drawSword(14, 46, 48, 20, '#f5deb3', 5.5);
        break;
      }
      case 'hk_dragonwave': {
        // Fierce dragon head launching from spear
        ctx.fillStyle = '#38bdf8';
        ctx.strokeStyle = INK;
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.moveTo(14, 40);
        ctx.quadraticCurveTo(28, 14, 52, 22);
        ctx.lineTo(40, 32);
        ctx.lineTo(50, 38);
        ctx.quadraticCurveTo(28, 48, 14, 40);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#fef08a';
        ctx.beginPath();
        ctx.arc(37, 25, 2.5, 0, Math.PI * 2);
        ctx.fill();
        break;
      }
      case 'hk_magshield': {
        // Emerald inner qi barrier
        ctx.strokeStyle = '#5eead4';
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.arc(32, 32, 19, 0, Math.PI * 2);
        ctx.stroke();
        ctx.fillStyle = 'rgba(94, 234, 212, 0.25)';
        ctx.fill();
        break;
      }
      case 'hk_passive_hp': {
        // Glowing crimson vitality heart
        ctx.fillStyle = '#e0433e';
        ctx.strokeStyle = INK;
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.moveTo(32, 49);
        ctx.bezierCurveTo(10, 34, 14, 14, 32, 24);
        ctx.bezierCurveTo(50, 14, 54, 34, 32, 49);
        ctx.fill();
        ctx.stroke();
        break;
      }

      // ==================== PACHEON (PHÁ THIÊN CUNG PHÁP) ====================
      case 'pa_combo': {
        // 3 consecutive flying arrows
        for (let i = 0; i < 3; i++) {
          const ox = i * 6;
          const oy = i * 5;
          drawSword(12 + ox, 40 + oy, 38 + ox, 14 + oy, '#b9f6ca', 3);
        }
        break;
      }
      case 'pa_fan_aoe': {
        // 5 arrows fanning out
        ctx.translate(20, 46);
        for (let i = -2; i <= 2; i++) {
          ctx.save();
          ctx.rotate(i * 0.26 - 0.78);
          drawSword(0, 0, 34, 0, '#a7f3d0', 2.6);
          ctx.restore();
        }
        break;
      }
      case 'pa_knockback': {
        // Thunder-wrapped heavy arrow
        ctx.strokeStyle = '#fde047';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.moveTo(16, 42);
        ctx.lineTo(26, 26);
        ctx.lineTo(36, 34);
        ctx.lineTo(48, 16);
        ctx.stroke();
        drawSword(12, 50, 50, 14, '#fef08a', 4);
        break;
      }
      case 'pa_pierce': {
        // Arrow piercing white cloud
        ctx.fillStyle = '#e2e8f0';
        ctx.beginPath();
        ctx.arc(32, 34, 10, 0, Math.PI * 2);
        ctx.arc(41, 35, 8, 0, Math.PI * 2);
        ctx.arc(23, 35, 8, 0, Math.PI * 2);
        ctx.fill();
        drawSword(10, 44, 54, 18, '#86efac', 3.5);
        break;
      }
      case 'pa_hawk': {
        // Golden Hawk head with fierce glowing eye
        ctx.fillStyle = '#d9a441';
        ctx.strokeStyle = INK;
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.moveTo(16, 44);
        ctx.quadraticCurveTo(22, 16, 44, 20);
        ctx.lineTo(54, 30);
        ctx.lineTo(42, 32);
        ctx.lineTo(36, 46);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#fff59d';
        ctx.beginPath();
        ctx.arc(36, 26, 3, 0, Math.PI * 2);
        ctx.fill();
        break;
      }
      case 'pa_passive_eye': {
        // Golden eagle eye
        ctx.fillStyle = '#fef08a';
        ctx.strokeStyle = INK;
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.moveTo(12, 32);
        ctx.quadraticCurveTo(32, 14, 52, 32);
        ctx.quadraticCurveTo(32, 50, 12, 32);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#991b1b';
        ctx.beginPath();
        ctx.arc(32, 32, 7, 0, Math.PI * 2);
        ctx.fill();
        break;
      }

      // ==================== FIRE (HỎA CÔNG) ====================
      case 'fi_imbue': {
        // Flaming blade
        ctx.fillStyle = '#f97316';
        ctx.beginPath();
        ctx.moveTo(18, 46);
        ctx.quadraticCurveTo(20, 16, 48, 12);
        ctx.quadraticCurveTo(46, 38, 22, 48);
        ctx.fill();
        drawSword(14, 50, 48, 16, '#fff0c2', 4);
        break;
      }
      case 'fi_shield': {
        // Blazing fire shield
        ctx.fillStyle = '#ea580c';
        ctx.strokeStyle = '#fde047';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.moveTo(16, 16);
        ctx.lineTo(48, 16);
        ctx.lineTo(44, 40);
        ctx.lineTo(32, 52);
        ctx.lineTo(20, 40);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        break;
      }
      case 'fi_body': {
        // Figure wreathed in crimson flame
        ctx.fillStyle = '#fb923c';
        ctx.beginPath();
        ctx.moveTo(32, 10);
        ctx.quadraticCurveTo(52, 30, 42, 52);
        ctx.lineTo(22, 52);
        ctx.quadraticCurveTo(12, 30, 32, 10);
        ctx.fill();
        ctx.fillStyle = '#fef08a';
        ctx.beginPath();
        ctx.arc(32, 27, 7, 0, Math.PI * 2);
        ctx.fill();
        break;
      }
      case 'fi_wall': {
        // 3 Rising fire pillars
        for (const px of [18, 32, 46]) {
          ctx.fillStyle = '#f97316';
          ctx.beginPath();
          ctx.moveTo(px - 6, 52);
          ctx.quadraticCurveTo(px, 12, px + 6, 52);
          ctx.fill();
          ctx.fillStyle = '#fef08a';
          ctx.beginPath();
          ctx.moveTo(px - 3, 52);
          ctx.quadraticCurveTo(px, 26, px + 3, 52);
          ctx.fill();
        }
        break;
      }
      case 'fi_fireball': {
        // Blazing Fireball streaking right
        ctx.fillStyle = '#ea580c';
        ctx.beginPath();
        ctx.moveTo(10, 44);
        ctx.quadraticCurveTo(22, 16, 46, 20);
        ctx.quadraticCurveTo(54, 34, 34, 48);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = '#fb923c';
        ctx.beginPath();
        ctx.arc(38, 30, 12, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#fff5cc';
        ctx.beginPath();
        ctx.arc(40, 29, 6, 0, Math.PI * 2);
        ctx.fill();
        break;
      }
      case 'fi_dragon': {
        // Fierce Fire Dragon head roaring flame
        ctx.fillStyle = '#dc2626';
        ctx.strokeStyle = '#fde047';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(12, 44);
        ctx.quadraticCurveTo(24, 14, 52, 20);
        ctx.lineTo(39, 32);
        ctx.lineTo(52, 40);
        ctx.quadraticCurveTo(26, 52, 12, 44);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#fff5cc';
        ctx.beginPath();
        ctx.arc(36, 24, 3, 0, Math.PI * 2);
        ctx.fill();
        break;
      }
      case 'fi_nuke':
      case 'eu_wiz_meteor': {
        // Falling Sky Meteors
        ctx.fillStyle = '#ea580c';
        ctx.beginPath();
        ctx.arc(28, 38, 15, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#fde047';
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.moveTo(52, 12);
        ctx.lineTo(34, 30);
        ctx.moveTo(42, 10);
        ctx.lineTo(24, 28);
        ctx.stroke();
        ctx.fillStyle = '#fff5cc';
        ctx.beginPath();
        ctx.arc(28, 38, 7, 0, Math.PI * 2);
        ctx.fill();
        break;
      }
      case 'fi_passive': {
        ctx.fillStyle = '#fb923c';
        ctx.beginPath();
        ctx.moveTo(32, 12);
        ctx.quadraticCurveTo(48, 34, 32, 50);
        ctx.quadraticCurveTo(16, 34, 32, 12);
        ctx.fill();
        break;
      }

      // ==================== LIGHTNING (LÔI CÔNG) ====================
      case 'lt_imbue': {
        // Crackling lightning bolt around blade
        ctx.strokeStyle = '#e879f9';
        ctx.lineWidth = 4.5;
        ctx.beginPath();
        ctx.moveTo(42, 10);
        ctx.lineTo(24, 30);
        ctx.lineTo(36, 32);
        ctx.lineTo(20, 54);
        ctx.stroke();
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 2;
        ctx.stroke();
        break;
      }
      case 'lt_speed': {
        // Winged boot gliding on lightning wind
        ctx.strokeStyle = '#7dd3fc';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(10, 26);
        ctx.lineTo(26, 26);
        ctx.moveTo(12, 36);
        ctx.lineTo(28, 36);
        ctx.stroke();
        ctx.fillStyle = '#e9d5ff';
        ctx.strokeStyle = INK;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(28, 18);
        ctx.lineTo(42, 18);
        ctx.lineTo(42, 38);
        ctx.lineTo(54, 42);
        ctx.lineTo(54, 48);
        ctx.lineTo(28, 48);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        break;
      }
      case 'lt_dash': {
        // 3 Phantom afterimages
        for (let i = 0; i < 3; i++) {
          ctx.globalAlpha = 0.35 + i * 0.3;
          ctx.fillStyle = '#d8b4fe';
          ctx.beginPath();
          ctx.arc(18 + i * 13, 24, 6, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillRect(13 + i * 13, 31, 10, 17);
        }
        ctx.globalAlpha = 1;
        break;
      }
      case 'lt_parry':
      case 'lt_passive': {
        // Electric protective aura ring
        ctx.strokeStyle = '#d8b4fe';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(32, 32, 18, 0, Math.PI * 2);
        ctx.stroke();
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(26, 20);
        ctx.lineTo(36, 30);
        ctx.lineTo(28, 34);
        ctx.lineTo(38, 46);
        ctx.stroke();
        break;
      }
      case 'lt_magbuff': {
        // Palm shooting electric orb
        ctx.fillStyle = '#c084fc';
        ctx.beginPath();
        ctx.arc(32, 28, 12, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(32, 28, 5, 0, Math.PI * 2);
        ctx.fill();
        break;
      }
      case 'lt_bolt': {
        // Bright horizontal lightning palm blast
        ctx.strokeStyle = '#d8b4fe';
        ctx.lineWidth = 5;
        ctx.beginPath();
        ctx.moveTo(10, 36);
        ctx.lineTo(26, 26);
        ctx.lineTo(34, 38);
        ctx.lineTo(54, 22);
        ctx.stroke();
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 2.2;
        ctx.stroke();
        ctx.fillStyle = '#f5d0fe';
        ctx.beginPath();
        ctx.arc(50, 24, 6, 0, Math.PI * 2);
        ctx.fill();
        break;
      }
      case 'lt_pierce': {
        // Piercing electric thunder serpent
        ctx.strokeStyle = '#c084fc';
        ctx.lineWidth = 6;
        ctx.beginPath();
        ctx.moveTo(10, 48);
        ctx.quadraticCurveTo(22, 18, 34, 34);
        ctx.quadraticCurveTo(44, 44, 54, 14);
        ctx.stroke();
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 2.4;
        ctx.stroke();
        break;
      }
      case 'lt_nuke_chain': {
        // Sky bolt branching into 3 forks
        ctx.strokeStyle = '#f5d0fe';
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.moveTo(32, 8);
        ctx.lineTo(26, 28);
        ctx.lineTo(36, 30);
        ctx.lineTo(30, 54);
        ctx.moveTo(36, 30);
        ctx.lineTo(50, 48);
        ctx.moveTo(26, 28);
        ctx.lineTo(14, 46);
        ctx.stroke();
        break;
      }

      // ==================== COLD (BĂNG CÔNG) ====================
      case 'co_imbue': {
        // Sharp ice crystals encasing sword
        ctx.fillStyle = '#bae6fd';
        ctx.strokeStyle = INK;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(48, 12);
        ctx.lineTo(42, 34);
        ctx.lineTo(20, 52);
        ctx.lineTo(26, 30);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        break;
      }
      case 'co_armor':
      case 'co_passive': {
        // Hexagonal frost plate
        ctx.fillStyle = '#7dd3fc';
        ctx.strokeStyle = '#e0f2fe';
        ctx.lineWidth = 2.4;
        ctx.beginPath();
        for (let i = 0; i < 6; i++) {
          const a = (i * Math.PI) / 3 - Math.PI / 6;
          const px = 32 + Math.cos(a) * 19;
          const py = 32 + Math.sin(a) * 19;
          if (i === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        break;
      }
      case 'co_snowshield': {
        // Translucent crystal snow sphere + snowflake
        ctx.fillStyle = 'rgba(125, 211, 252, 0.35)';
        ctx.strokeStyle = '#e0f2fe';
        ctx.lineWidth = 2.8;
        ctx.beginPath();
        ctx.arc(32, 32, 20, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 2;
        for (let i = 0; i < 3; i++) {
          const a = (i * Math.PI) / 3;
          ctx.beginPath();
          ctx.moveTo(32 - Math.cos(a) * 12, 32 - Math.sin(a) * 12);
          ctx.lineTo(32 + Math.cos(a) * 12, 32 + Math.sin(a) * 12);
          ctx.stroke();
        }
        break;
      }
      case 'co_icebolt': {
        // Glowing sharp ice spear lance flying diagonally
        ctx.fillStyle = '#7dd3fc';
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(54, 12);
        ctx.lineTo(36, 36);
        ctx.lineTo(14, 50);
        ctx.lineTo(26, 28);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        break;
      }
      case 'co_iceorb': {
        // Giant crystalline snow orb bursting frost
        ctx.fillStyle = '#38bdf8';
        ctx.strokeStyle = '#e0f2fe';
        ctx.lineWidth = 2.6;
        ctx.beginPath();
        ctx.arc(32, 32, 16, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(28, 27, 6, 0, Math.PI * 2);
        ctx.fill();
        break;
      }
      case 'co_nuke_storm':
      case 'eu_wiz_blizzard': {
        // Swirling snow tornado + ice shards
        ctx.strokeStyle = '#e0f2fe';
        ctx.lineWidth = 3.5;
        ctx.beginPath();
        ctx.arc(32, 32, 18, 0.2, 4.5);
        ctx.stroke();
        ctx.strokeStyle = '#38bdf8';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(32, 32, 11, 2.0, 6.0);
        ctx.stroke();
        break;
      }

      // ==================== FORCE (NỘI CÔNG) ====================
      case 'fo_heal': {
        // Glowing emerald healing lotus
        ctx.translate(32, 36);
        for (const ang of [-0.65, 0, 0.65]) {
          ctx.save();
          ctx.rotate(ang);
          ctx.fillStyle = '#86efac';
          ctx.strokeStyle = INK;
          ctx.lineWidth = 1.8;
          ctx.beginPath();
          ctx.moveTo(0, 10);
          ctx.quadraticCurveTo(10, -6, 0, -22);
          ctx.quadraticCurveTo(-10, -6, 0, 10);
          ctx.fill();
          ctx.stroke();
          ctx.restore();
        }
        break;
      }
      case 'fo_cure': {
        // Pure radiant water droplet
        ctx.fillStyle = '#5eead4';
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(32, 12);
        ctx.quadraticCurveTo(48, 34, 32, 50);
        ctx.quadraticCurveTo(16, 34, 32, 12);
        ctx.fill();
        ctx.stroke();
        break;
      }
      case 'fo_revive': {
        // Radiant crane wings
        ctx.fillStyle = '#fef08a';
        ctx.strokeStyle = INK;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(32, 40);
        ctx.quadraticCurveTo(10, 14, 10, 28);
        ctx.quadraticCurveTo(18, 44, 32, 44);
        ctx.quadraticCurveTo(46, 44, 54, 28);
        ctx.quadraticCurveTo(54, 14, 32, 40);
        ctx.fill();
        ctx.stroke();
        break;
      }
      case 'fo_debuff_atk':
      case 'fo_debuff_def':
      case 'fo_debuff_hp':
      case 'fo_debuff_slow': {
        // 4 Distinct Ancient Seal Glyphs
        const sealCol =
          id === 'fo_debuff_atk'
            ? '#cbd5e1'
            : id === 'fo_debuff_def'
            ? '#f87171'
            : id === 'fo_debuff_hp'
            ? '#d8b4fe'
            : '#a3e635';
        const ch = id === 'fo_debuff_atk' ? '虛' : id === 'fo_debuff_def' ? '破' : id === 'fo_debuff_hp' ? '衰' : '滯';
        ctx.strokeStyle = sealCol;
        ctx.lineWidth = 2.6;
        ctx.strokeRect(14, 14, 36, 36);
        ctx.fillStyle = sealCol;
        ctx.font = 'bold 24px "Noto Serif", serif';
        ctx.textAlign = 'center';
        ctx.fillText(ch, 32, 41);
        break;
      }
      case 'fo_passive_mp': {
        ctx.fillStyle = '#60a5fa';
        ctx.beginPath();
        ctx.arc(32, 32, 14, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#e0f2fe';
        ctx.lineWidth = 2.5;
        ctx.stroke();
        break;
      }

      // ==================== EUROPEAN 6 CLASSES (49 BESPOKE HAND-PAINTED ICONS!) ====================
      // --- WARRIOR ---
      case 'eu_war_frenzy': {
        drawSword(14, 50, 50, 14, '#fde68a', 6);
        drawSword(22, 54, 54, 22, '#f87171', 4);
        break;
      }
      case 'eu_war_turnrising': {
        ctx.strokeStyle = '#fb7185';
        ctx.lineWidth = 4.5;
        ctx.beginPath();
        ctx.arc(32, 34, 18, Math.PI * 0.75, Math.PI * 1.85);
        ctx.stroke();
        drawSword(16, 48, 46, 12, '#fff5d6', 5);
        break;
      }
      case 'eu_war_slash': {
        ctx.strokeStyle = '#ef4444';
        ctx.lineWidth = 5;
        ctx.beginPath();
        ctx.arc(32, 32, 20, 0.2, 4.6);
        ctx.stroke();
        drawSword(14, 50, 50, 14, '#fde68a', 6);
        break;
      }
      case 'eu_war_charge': {
        ctx.fillStyle = '#dc2626';
        ctx.strokeStyle = INK;
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.moveTo(14, 22);
        ctx.lineTo(38, 22);
        ctx.lineTo(52, 32);
        ctx.lineTo(38, 42);
        ctx.lineTo(14, 42);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.strokeStyle = '#fef08a';
        ctx.lineWidth = 2.4;
        ctx.beginPath();
        ctx.moveTo(10, 27);
        ctx.lineTo(24, 27);
        ctx.moveTo(10, 37);
        ctx.lineTo(24, 37);
        ctx.stroke();
        break;
      }
      case 'eu_war_ironskin': {
        ctx.fillStyle = '#94a3b8';
        ctx.strokeStyle = INK;
        ctx.lineWidth = 2.4;
        ctx.beginPath();
        ctx.moveTo(16, 16);
        ctx.lineTo(48, 16);
        ctx.lineTo(45, 40);
        ctx.lineTo(32, 52);
        ctx.lineTo(19, 40);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.strokeStyle = '#f8fafc';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(32, 19);
        ctx.lineTo(32, 48);
        ctx.stroke();
        break;
      }
      case 'eu_war_manaskin': {
        ctx.fillStyle = '#3b82f6';
        ctx.strokeStyle = '#bae6fd';
        ctx.lineWidth = 2.4;
        ctx.beginPath();
        ctx.moveTo(32, 12);
        ctx.lineTo(49, 24);
        ctx.lineTo(45, 44);
        ctx.lineTo(32, 53);
        ctx.lineTo(19, 44);
        ctx.lineTo(15, 24);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        break;
      }
      case 'eu_war_painquota': {
        ctx.strokeStyle = '#fbbf24';
        ctx.lineWidth = 3.5;
        ctx.beginPath();
        ctx.arc(24, 32, 11, 0, Math.PI * 2);
        ctx.arc(40, 32, 11, 0, Math.PI * 2);
        ctx.stroke();
        ctx.fillStyle = '#ef4444';
        ctx.beginPath();
        ctx.arc(32, 32, 5, 0, Math.PI * 2);
        ctx.fill();
        break;
      }
      case 'eu_war_passive': {
        ctx.fillStyle = '#e0433e';
        ctx.strokeStyle = '#fde68a';
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.moveTo(32, 50);
        ctx.lineTo(14, 34);
        ctx.lineTo(18, 16);
        ctx.lineTo(46, 16);
        ctx.lineTo(50, 34);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        break;
      }

      // --- ROGUE ---
      case 'eu_rog_poison': {
        ctx.fillStyle = '#22c55e';
        ctx.beginPath();
        ctx.arc(44, 20, 10, 0, Math.PI * 2);
        ctx.fill();
        drawSword(14, 50, 48, 16, '#86efac', 4.2);
        ctx.fillStyle = '#4ade80';
        ctx.beginPath();
        ctx.arc(46, 36, 3.5, 0, Math.PI * 2);
        ctx.arc(38, 44, 2.5, 0, Math.PI * 2);
        ctx.fill();
        break;
      }
      case 'eu_rog_stab': {
        drawSword(14, 46, 42, 14, '#f8fafc', 4);
        drawSword(24, 52, 52, 20, '#fbbf24', 4);
        break;
      }
      case 'eu_rog_crossbow': {
        ctx.strokeStyle = '#d97706';
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.arc(28, 32, 17, -1.1, 1.1);
        ctx.stroke();
        drawSword(14, 32, 52, 32, '#fef08a', 3.5);
        break;
      }
      case 'eu_rog_longshot': {
        ctx.strokeStyle = '#fde047';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(10, 32);
        ctx.lineTo(52, 32);
        ctx.stroke();
        ctx.fillStyle = '#fef08a';
        ctx.beginPath();
        ctx.moveTo(54, 32);
        ctx.lineTo(40, 23);
        ctx.lineTo(44, 32);
        ctx.lineTo(40, 41);
        ctx.closePath();
        ctx.fill();
        break;
      }
      case 'eu_rog_stealth': {
        ctx.fillStyle = '#1e293b';
        ctx.strokeStyle = '#94a3b8';
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.arc(32, 24, 10, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(14, 50);
        ctx.quadraticCurveTo(32, 30, 50, 50);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#38bdf8';
        ctx.fillRect(26, 22, 4, 2.5);
        ctx.fillRect(34, 22, 4, 2.5);
        break;
      }
      case 'eu_rog_haste': {
        ctx.strokeStyle = '#38bdf8';
        ctx.lineWidth = 3.5;
        for (const y of [20, 32, 44]) {
          ctx.beginPath();
          ctx.moveTo(12, y);
          ctx.quadraticCurveTo(32, y - 7, 52, y);
          ctx.stroke();
        }
        break;
      }
      case 'eu_rog_prick': {
        ctx.fillStyle = '#dc2626';
        ctx.beginPath();
        ctx.arc(46, 18, 12, 0, Math.PI * 2);
        ctx.fill();
        drawSword(10, 54, 50, 14, '#ffffff', 4.5);
        break;
      }
      case 'eu_rog_extreme': {
        ctx.fillStyle = '#f97316';
        ctx.beginPath();
        ctx.arc(32, 32, 18, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#fef08a';
        ctx.lineWidth = 2.6;
        ctx.beginPath();
        ctx.moveTo(32, 10);
        ctx.lineTo(32, 54);
        ctx.moveTo(10, 32);
        ctx.lineTo(54, 32);
        ctx.stroke();
        break;
      }
      case 'eu_rog_passive': {
        ctx.strokeStyle = '#fbbf24';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(32, 32, 15, 0, Math.PI * 2);
        ctx.stroke();
        drawSword(18, 46, 48, 16, '#e2e8f0', 4);
        break;
      }

      // --- WIZARD ---
      case 'eu_wiz_firebolt': {
        ctx.fillStyle = '#ff5500';
        ctx.beginPath();
        ctx.arc(36, 28, 14, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#fef08a';
        ctx.beginPath();
        ctx.arc(38, 26, 7, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#fb923c';
        ctx.lineWidth = 5;
        ctx.beginPath();
        ctx.moveTo(12, 50);
        ctx.lineTo(30, 34);
        ctx.stroke();
        break;
      }
      case 'eu_wiz_icebolt': {
        ctx.fillStyle = '#bae6fd';
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(52, 12);
        ctx.lineTo(28, 26);
        ctx.lineTo(14, 50);
        ctx.lineTo(38, 36);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        break;
      }
      case 'eu_wiz_chargedwind': {
        ctx.strokeStyle = '#c084fc';
        ctx.lineWidth = 5;
        ctx.beginPath();
        ctx.moveTo(38, 10);
        ctx.lineTo(22, 30);
        ctx.lineTo(38, 32);
        ctx.lineTo(24, 54);
        ctx.stroke();
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 2;
        ctx.stroke();
        break;
      }
      case 'eu_wiz_salamander': {
        ctx.fillStyle = '#ff5500';
        ctx.beginPath();
        ctx.moveTo(12, 46);
        ctx.quadraticCurveTo(26, 12, 54, 16);
        ctx.quadraticCurveTo(44, 42, 12, 46);
        ctx.fill();
        ctx.fillStyle = '#fef08a';
        ctx.beginPath();
        ctx.moveTo(18, 42);
        ctx.quadraticCurveTo(28, 22, 46, 22);
        ctx.quadraticCurveTo(38, 36, 18, 42);
        ctx.fill();
        break;
      }
      case 'eu_wiz_teleport': {
        ctx.fillStyle = 'rgba(96, 165, 250, 0.35)';
        ctx.beginPath();
        ctx.arc(20, 40, 9, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#bae6fd';
        ctx.beginPath();
        ctx.arc(44, 22, 11, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 2.4;
        ctx.beginPath();
        ctx.moveTo(24, 36);
        ctx.lineTo(40, 24);
        ctx.stroke();
        break;
      }
      case 'eu_wiz_earthquake': {
        ctx.fillStyle = '#92400e';
        ctx.strokeStyle = '#fbbf24';
        ctx.lineWidth = 2.4;
        ctx.beginPath();
        ctx.moveTo(12, 48);
        ctx.lineTo(22, 20);
        ctx.lineTo(34, 34);
        ctx.lineTo(44, 16);
        ctx.lineTo(54, 48);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        break;
      }
      case 'eu_wiz_lifecontrol': {
        // Half crimson heart + half blazing sapphire orb (classic Life Control!)
        ctx.fillStyle = '#ef4444';
        ctx.beginPath();
        ctx.arc(24, 32, 13, Math.PI * 0.5, Math.PI * 1.5);
        ctx.fill();
        ctx.fillStyle = '#38bdf8';
        ctx.beginPath();
        ctx.arc(40, 32, 13, -Math.PI * 0.5, Math.PI * 0.5);
        ctx.fill();
        ctx.strokeStyle = '#fef08a';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(32, 12);
        ctx.lineTo(32, 52);
        ctx.stroke();
        break;
      }
      case 'eu_wiz_passive': {
        drawSword(16, 52, 46, 18, '#a87d4b', 4);
        ctx.fillStyle = '#60a5fa';
        ctx.beginPath();
        ctx.arc(46, 18, 9, 0, Math.PI * 2);
        ctx.fill();
        break;
      }

      // --- WARLOCK ---
      case 'eu_wlk_dot': {
        ctx.fillStyle = '#a855f7';
        ctx.beginPath();
        for (let k = 0; k < 5; k++) {
          const a = (k * Math.PI * 2) / 5;
          ctx.arc(32 + Math.cos(a) * 10, 32 + Math.sin(a) * 10, 8, 0, Math.PI * 2);
        }
        ctx.fill();
        ctx.fillStyle = '#dc2626';
        ctx.beginPath();
        ctx.arc(32, 32, 6, 0, Math.PI * 2);
        ctx.fill();
        break;
      }
      case 'eu_wlk_blaze': {
        ctx.fillStyle = '#7e22ce';
        ctx.beginPath();
        ctx.moveTo(32, 10);
        ctx.quadraticCurveTo(50, 34, 32, 52);
        ctx.quadraticCurveTo(14, 34, 32, 10);
        ctx.fill();
        ctx.fillStyle = '#f97316';
        ctx.beginPath();
        ctx.moveTo(32, 22);
        ctx.quadraticCurveTo(42, 36, 32, 48);
        ctx.quadraticCurveTo(22, 36, 32, 22);
        ctx.fill();
        break;
      }
      case 'eu_wlk_vampire': {
        ctx.fillStyle = '#e11d48';
        ctx.strokeStyle = '#fda4af';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(32, 12);
        ctx.quadraticCurveTo(48, 34, 32, 50);
        ctx.quadraticCurveTo(16, 34, 32, 12);
        ctx.fill();
        ctx.stroke();
        break;
      }
      case 'eu_wlk_division': {
        ctx.strokeStyle = '#c084fc';
        ctx.lineWidth = 3.5;
        ctx.strokeRect(16, 16, 32, 32);
        ctx.strokeStyle = '#ef4444';
        ctx.beginPath();
        ctx.moveTo(14, 50);
        ctx.lineTo(50, 14);
        ctx.stroke();
        break;
      }
      case 'eu_wlk_weaken': {
        ctx.strokeStyle = '#a855f7';
        ctx.lineWidth = 4.5;
        ctx.beginPath();
        ctx.moveTo(32, 14);
        ctx.lineTo(32, 48);
        ctx.moveTo(20, 36);
        ctx.lineTo(32, 50);
        ctx.lineTo(44, 36);
        ctx.stroke();
        break;
      }
      case 'eu_wlk_stun': {
        // Crescent slumber moon + Zzz star
        ctx.fillStyle = '#e9d5ff';
        ctx.beginPath();
        ctx.arc(30, 32, 15, 0.5, Math.PI * 1.65);
        ctx.quadraticCurveTo(24, 32, 38, 42);
        ctx.fill();
        ctx.fillStyle = '#fef08a';
        ctx.beginPath();
        ctx.arc(44, 20, 3.5, 0, Math.PI * 2);
        ctx.fill();
        break;
      }
      case 'eu_wlk_swarm': {
        // Blood bat wings
        ctx.fillStyle = '#9333ea';
        ctx.strokeStyle = '#f0abfc';
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        ctx.moveTo(32, 30);
        ctx.quadraticCurveTo(16, 14, 10, 30);
        ctx.quadraticCurveTo(20, 36, 32, 40);
        ctx.quadraticCurveTo(44, 36, 54, 30);
        ctx.quadraticCurveTo(48, 14, 32, 30);
        ctx.fill();
        ctx.stroke();
        break;
      }
      case 'eu_wlk_reflect': {
        ctx.strokeStyle = '#e879f9';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.ellipse(32, 32, 14, 20, 0, 0, Math.PI * 2);
        ctx.stroke();
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(24, 22);
        ctx.lineTo(38, 36);
        ctx.stroke();
        break;
      }

      // --- CLERIC ---
      case 'eu_clr_trialcross': {
        ctx.fillStyle = '#fef08a';
        ctx.strokeStyle = '#f59e0b';
        ctx.lineWidth = 2;
        ctx.fillRect(27, 10, 10, 44);
        ctx.strokeRect(27, 10, 10, 44);
        ctx.fillRect(14, 20, 36, 10);
        ctx.strokeRect(14, 20, 36, 10);
        break;
      }
      case 'eu_clr_heal': {
        ctx.fillStyle = '#4ade80';
        ctx.strokeStyle = INK;
        ctx.lineWidth = 2;
        ctx.fillRect(27, 14, 10, 36);
        ctx.strokeRect(27, 14, 10, 36);
        ctx.fillRect(16, 25, 32, 10);
        ctx.strokeRect(16, 25, 32, 10);
        break;
      }
      case 'eu_clr_recovery': {
        ctx.strokeStyle = '#86efac';
        ctx.lineWidth = 3.5;
        ctx.beginPath();
        ctx.arc(32, 32, 17, 0.2, 5.2);
        ctx.stroke();
        ctx.fillStyle = '#fef08a';
        ctx.beginPath();
        ctx.arc(32, 32, 8, 0, Math.PI * 2);
        ctx.fill();
        break;
      }
      case 'eu_clr_holyspell': {
        ctx.fillStyle = '#fef9c3';
        ctx.strokeStyle = '#eab308';
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.moveTo(32, 12);
        ctx.lineTo(48, 22);
        ctx.lineTo(44, 44);
        ctx.lineTo(32, 52);
        ctx.lineTo(20, 44);
        ctx.lineTo(16, 22);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        break;
      }
      case 'eu_clr_bless': {
        ctx.fillStyle = '#fde047';
        ctx.beginPath();
        for (let k = 0; k < 8; k++) {
          const a = (k * Math.PI) / 4;
          const r = k % 2 === 0 ? 22 : 9;
          const px = 32 + Math.cos(a) * r;
          const py = 32 + Math.sin(a) * r;
          if (k === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
        ctx.closePath();
        ctx.fill();
        break;
      }
      case 'eu_clr_offering': {
        // Blazing crimson-gold sacrificial sun pillar
        ctx.fillStyle = '#ef4444';
        ctx.beginPath();
        ctx.arc(32, 34, 16, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#fef08a';
        ctx.fillRect(26, 8, 12, 46);
        ctx.fillRect(14, 24, 36, 8);
        break;
      }
      case 'eu_clr_passive': {
        ctx.fillStyle = '#eab308';
        ctx.strokeStyle = '#fef9c3';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(32, 32, 15, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        break;
      }

      // --- BARD ---
      case 'eu_brd_noise': {
        ctx.strokeStyle = '#5eead4';
        ctx.lineWidth = 3.5;
        ctx.beginPath();
        ctx.moveTo(26, 44);
        ctx.lineTo(26, 18);
        ctx.lineTo(44, 14);
        ctx.lineTo(44, 38);
        ctx.stroke();
        ctx.fillStyle = '#fef08a';
        ctx.beginPath();
        ctx.ellipse(22, 45, 6, 4.5, -0.3, 0, Math.PI * 2);
        ctx.ellipse(40, 39, 6, 4.5, -0.3, 0, Math.PI * 2);
        ctx.fill();
        break;
      }
      case 'eu_brd_march': {
        ctx.strokeStyle = '#2dd4bf';
        ctx.lineWidth = 3.5;
        ctx.beginPath();
        ctx.moveTo(14, 42);
        ctx.quadraticCurveTo(32, 14, 52, 24);
        ctx.stroke();
        ctx.fillStyle = '#fef08a';
        ctx.beginPath();
        ctx.arc(46, 24, 6, 0, Math.PI * 2);
        ctx.fill();
        break;
      }
      case 'eu_brd_manacycle': {
        ctx.fillStyle = '#38bdf8';
        ctx.strokeStyle = '#e0f2fe';
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.moveTo(32, 12);
        ctx.quadraticCurveTo(48, 34, 32, 50);
        ctx.quadraticCurveTo(16, 34, 32, 12);
        ctx.fill();
        ctx.stroke();
        break;
      }
      case 'eu_brd_calm': {
        ctx.strokeStyle = '#99f6e4';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(32, 32, 16, 0, Math.PI * 2);
        ctx.stroke();
        ctx.fillStyle = '#5eead4';
        ctx.beginPath();
        ctx.arc(32, 32, 6, 0, Math.PI * 2);
        ctx.fill();
        break;
      }
      case 'eu_brd_tambour': {
        ctx.fillStyle = '#d97706';
        ctx.strokeStyle = '#fef08a';
        ctx.lineWidth = 2.4;
        ctx.beginPath();
        ctx.arc(32, 32, 17, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#fef9c3';
        ctx.beginPath();
        ctx.arc(32, 32, 9, 0, Math.PI * 2);
        ctx.fill();
        break;
      }
      case 'eu_brd_booming': {
        ctx.strokeStyle = '#2dd4bf';
        ctx.lineWidth = 4;
        for (const r of [10, 18]) {
          ctx.beginPath();
          ctx.arc(32, 32, r, -0.9, 0.9);
          ctx.stroke();
          ctx.beginPath();
          ctx.arc(32, 32, r, Math.PI - 0.9, Math.PI + 0.9);
          ctx.stroke();
        }
        ctx.fillStyle = '#fef08a';
        ctx.beginPath();
        ctx.arc(32, 32, 5, 0, Math.PI * 2);
        ctx.fill();
        break;
      }
      case 'eu_brd_passive': {
        ctx.strokeStyle = '#fde047';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(20, 48);
        ctx.quadraticCurveTo(18, 16, 42, 16);
        ctx.quadraticCurveTo(46, 44, 20, 48);
        ctx.stroke();
        break;
      }

      // ==================== HOTBAR CONSUMABLES & ZERK ====================
      case 'hp_pot': {
        // Classical crimson gourd / jade flask
        ctx.fillStyle = '#d9382e';
        ctx.strokeStyle = INK;
        ctx.lineWidth = 2.4;
        ctx.beginPath();
        ctx.arc(32, 40, 14, 0, Math.PI * 2);
        ctx.arc(32, 24, 9, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#e5be67';
        ctx.fillRect(28, 11, 8, 5);
        ctx.fillStyle = 'rgba(255,235,230,0.6)';
        ctx.beginPath();
        ctx.arc(27, 38, 4, 0, Math.PI * 2);
        ctx.fill();
        break;
      }
      case 'mp_pot': {
        // Sapphire mana flask
        ctx.fillStyle = '#2678bd';
        ctx.strokeStyle = INK;
        ctx.lineWidth = 2.4;
        ctx.beginPath();
        ctx.arc(32, 40, 14, 0, Math.PI * 2);
        ctx.arc(32, 24, 9, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#e5be67';
        ctx.fillRect(28, 11, 8, 5);
        ctx.fillStyle = 'rgba(220,245,255,0.65)';
        ctx.beginPath();
        ctx.arc(27, 38, 4, 0, Math.PI * 2);
        ctx.fill();
        break;
      }
      case 'universal_pill': {
        // Glowing jade antidote pill
        ctx.fillStyle = '#3cb878';
        ctx.strokeStyle = '#d9ffea';
        ctx.lineWidth = 2.4;
        ctx.beginPath();
        ctx.arc(32, 32, 15, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#e6fff2';
        ctx.beginPath();
        ctx.arc(26, 26, 4.5, 0, Math.PI * 2);
        ctx.fill();
        break;
      }
      case 'return_scroll': {
        // Antique parchment scroll tied with crimson cord
        ctx.fillStyle = '#ebd4a2';
        ctx.strokeStyle = INK;
        ctx.lineWidth = 2.2;
        ctx.fillRect(16, 16, 32, 32);
        ctx.strokeRect(16, 16, 32, 32);
        ctx.fillStyle = '#8f5928';
        ctx.fillRect(12, 13, 40, 6);
        ctx.fillRect(12, 45, 40, 6);
        ctx.fillStyle = '#c83e32';
        ctx.fillRect(28, 19, 8, 26);
        break;
      }
      case 'zerk_flame': {
        // 5-orb spirit flame emblem
        ctx.fillStyle = '#fb923c';
        ctx.beginPath();
        ctx.moveTo(32, 10);
        ctx.quadraticCurveTo(50, 32, 32, 52);
        ctx.quadraticCurveTo(14, 32, 32, 10);
        ctx.fill();
        ctx.fillStyle = '#fef08a';
        ctx.beginPath();
        ctx.arc(32, 34, 8, 0, Math.PI * 2);
        ctx.fill();
        break;
      }
      default: {
        ctx.fillStyle = hi;
        ctx.beginPath();
        ctx.arc(32, 32, 14, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = mid;
        ctx.beginPath();
        ctx.arc(32, 32, 7, 0, Math.PI * 2);
        ctx.fill();
        break;
      }
    }
  }
}

export const skillIconBakery = new SkillIconBakery();
