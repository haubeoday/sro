// Hand-Painted Wuxia / Ink-Wash & Gouache 2.5D Canvas Renderer
// - ZERO ctx.shadowBlur or ctx.filter (100% pre-baked additive glow sprites!)
// - Static 512x512 Offscreen Terrain Chunk Caching (4-8 drawImage calls per frame!)
// - Strict Y-Sorting across Trees, Pavilions, Lanterns, NPCs, Monsters, Allies & Hero
// - Full Frustum Culling (+180px margin)
// - 100% compatible with public/sprites/manifest.json custom PNG overrides

import { getWeaponGlowStyle } from '../data/alchemyConfig';
import { MONSTER_GRADE_CONFIG } from '../data/monstersAndBosses';
import { getPetDef } from '../data/pets';
import { HWAN_TITLES } from '../data/quests';
import { getNpcsOnMap } from '../data/townsAndNpcs';
import {
  TownArchStyle,
  TownGatehouse,
  TownShopBuilding,
  TownWallSegment,
  TownWatchtower,
  getTownLayoutsOnMap,
} from '../data/townGeometry';
import { getMapScene, getPortalsOnMap } from '../data/worldMap';
import {
  ActiveCaravan,
  ActiveInstance,
  AllyEntity,
  AutoBotConfig,
  GraphicsQuality,
  GroundDrop,
  MapId,
  MapPortalDef,
  MonsterEntity,
  NpcDef,
  PlayerState,
  WeatherType,
} from '../types/game';
import { assetLoader } from './AssetLoader';
import {
  CAST_STYLE_CONFIGS,
  CHINESE_DRAGON_PALETTES,
  CastElementTheme,
  CastStyleId,
  ChineseDragonElement,
  ChineseDragonPalette,
} from './CombatSystem';
import { GlowKey, INK_WARM, PropKind, RuneKey, shadeHex, spriteBakery } from './SpriteBakery';
import { CHUNK_SIZE, terrainChunkCache } from './TerrainChunkCache';
import { VFXSystem } from './VFXSystem';

export interface ActiveCastVisual {
  progress: number; // 0..1
  element: CastElementTheme;
  style: CastStyleId;
  dragonElement?: ChineseDragonElement | null;
  color: string;
}

export interface CastReleaseVisual {
  style: CastStyleId;
  progress: number; // 0..1
  color: string;
  angle: number;
}

export interface RenderContextState {
  player: PlayerState;
  playerMoving: boolean;
  playerAttackAnim: number; // 0..1 swing follow-through
  activeCast?: ActiveCastVisual | null;
  castRelease?: CastReleaseVisual | null;
  monsters: MonsterEntity[];
  allies: AllyEntity[];
  drops: GroundDrop[];
  caravan: ActiveCaravan | null;
  targetId: string | null;
  hoveredMonsterId?: string | null;
  hoveredDropId?: string | null;
  showDropLabels?: boolean;
  vfx: VFXSystem;
  autoBot: AutoBotConfig;
  timeOfDay: number; // 0..24
  weather: WeatherType;
  zoneId: string;
  instance: ActiveInstance;
  cameraX: number;
  cameraY: number;
  cameraZoom?: number;
  time: number;
  quality: GraphicsQuality;
  moveMarker: { x: number; y: number; life: number } | null;
}

interface WorldProp {
  x: number;
  y: number; // base ground Y for Y-sorting
  kind: PropKind;
  hasLanternGlow?: 'amber' | 'jade';
}

// Deterministically build static hand-painted props PER MAP SCENE (zero cross-map overhead!)
const cachedPropsByMap = new Map<MapId, WorldProp[]>();
function getMapProps(mapId: MapId): WorldProp[] {
  const hit = cachedPropsByMap.get(mapId);
  if (hit) return hit;

  const list: WorldProp[] = [];
  const scene = getMapScene(mapId);

  for (const z of scene.zones) {
    const cx = z.x + z.width / 2;
    const cy = z.y + z.height / 2;
    if (z.isTown) {
      // Street-lining Red Lantern Posts along the 4 Grand Avenues (glow warmly at night!)
      const lanternOffs = [
        [-112, -420],
        [112, -420],
        [-112, 420],
        [112, 420],
        [-420, -108],
        [-420, 108],
        [420, -108],
        [420, 108],
        [-112, -165],
        [112, -165],
        [-112, 175],
        [112, 175],
      ];
      for (const [ox, oy] of lanternOffs) {
        list.push({
          x: cx + ox,
          y: cy + oy,
          kind: z.id === 'T5' ? 'tomb_pillar' : 'lantern_post',
          hasLanternGlow: z.id === 'T5' ? 'jade' : 'amber',
        });
      }

      // Regional Street Trees & Garden Landscaping (clear of shops & avenues!)
      if (z.id === 'T1') {
        list.push(
          { x: cx - 475, y: cy - 175, kind: 'tree_peach' },
          { x: cx + 475, y: cy - 175, kind: 'tree_peach' },
          { x: cx - 475, y: cy + 365, kind: 'tree_ancient' },
          { x: cx + 475, y: cy + 365, kind: 'tree_ancient' },
          { x: cx - 255, y: cy - 455, kind: 'tree_peach' },
          { x: cx + 255, y: cy - 455, kind: 'tree_peach' },
          { x: cx - 275, y: cy + 455, kind: 'tree_peach' },
          { x: cx + 275, y: cy + 455, kind: 'tree_peach' }
        );
      } else if (z.id === 'T3' || z.id === 'T6') {
        list.push(
          { x: cx - 475, y: cy - 175, kind: 'tree_palm' },
          { x: cx + 475, y: cy - 175, kind: 'tree_palm' },
          { x: cx - 475, y: cy + 365, kind: 'tree_palm' },
          { x: cx + 475, y: cy + 365, kind: 'tree_palm' },
          { x: cx - 255, y: cy - 455, kind: 'tree_palm' },
          { x: cx + 255, y: cy - 455, kind: 'tree_palm' }
        );
      } else if (z.id === 'T2' || z.id === 'T4') {
        list.push(
          { x: cx - 475, y: cy - 175, kind: 'rock_sandstone' },
          { x: cx + 475, y: cy - 175, kind: 'rock_sandstone' },
          { x: cx - 475, y: cy + 365, kind: 'desert_bones' },
          { x: cx + 475, y: cy + 365, kind: 'desert_bones' }
        );
      }
    } else {
      const seed = z.x * 11 + z.y * 17;
      const propKindA: PropKind =
        z.biome === 'plains' || z.biome === 'samarkand'
          ? 'tree_ancient'
          : z.biome === 'oasis_jungle'
          ? 'tree_palm'
          : z.biome === 'snow_mountain'
          ? 'tree_snow_pine'
          : z.biome === 'qin_tomb' || z.biome === 'cave_stone' || z.biome === 'tomb_ruins'
          ? 'tomb_pillar'
          : 'rock_sandstone';

      const propKindB: PropKind =
        z.biome === 'plains'
          ? 'tree_peach'
          : z.biome === 'desert' || z.biome === 'deep_desert'
          ? 'desert_bones'
          : propKindA;

      const count = 26;
      for (let i = 0; i < count; i++) {
        const px = z.x + 110 + ((seed + i * 431) % Math.max(150, z.width - 220));
        const py = z.y + 120 + ((seed + i * 647) % Math.max(150, z.height - 240));
        if (Math.abs(py - 3500) < 95 || Math.abs(px - 3500) < 95) continue;
        const k = i % 4 === 0 ? propKindB : propKindA;
        list.push({
          x: px,
          y: py,
          kind: k,
          hasLanternGlow: k === 'tomb_pillar' ? 'jade' : undefined,
        });
      }
    }
  }

  // Add hand-painted Transfer Portal structures (Ferry Dock, Mountain Gate, Desert Outpost, Tomb Gate)
  for (const p of getPortalsOnMap(mapId)) {
    const kind: PropKind =
      p.structureKind === 'ferry_dock'
        ? 'portal_ferry'
        : p.structureKind === 'tomb_gate'
        ? 'portal_tomb'
        : p.structureKind === 'desert_outpost'
        ? 'portal_outpost'
        : 'portal_gate';
    list.push({
      x: p.x,
      y: p.y - 36,
      kind,
      hasLanternGlow: p.structureKind === 'tomb_gate' ? 'jade' : 'amber',
    });
  }

  cachedPropsByMap.set(mapId, list);
  return list;
}

type RenderEntry =
  | { y: number; kind: 'prop'; prop: WorldProp }
  | { y: number; kind: 'town_wall'; wall: TownWallSegment }
  | { y: number; kind: 'town_tower'; tower: TownWatchtower }
  | { y: number; kind: 'town_gate'; gate: TownGatehouse }
  | { y: number; kind: 'town_shop'; shop: TownShopBuilding }
  | { y: number; kind: 'npc'; npc: NpcDef }
  | { y: number; kind: 'monster'; monster: MonsterEntity }
  | { y: number; kind: 'ally'; ally: AllyEntity }
  | { y: number; kind: 'caravan'; caravan: ActiveCaravan }
  | { y: number; kind: 'player' };

// Reusable Y-sort queue (zero per-frame array allocations!)
const renderQueue: RenderEntry[] = [];

export function renderGameCanvas(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  state: RenderContextState
) {
  spriteBakery.init();
  terrainChunkCache.setQuality(state.quality);

  const {
    player,
    monsters,
    allies,
    drops,
    caravan,
    targetId,
    hoveredDropId,
    showDropLabels,
    vfx,
    autoBot,
    timeOfDay,
    weather,
    zoneId,
    instance,
    time,
    quality,
  } = state;

  let shakeX = 0;
  let shakeY = 0;
  if (vfx.shakeTime > 0) {
    shakeX = (Math.random() - 0.5) * vfx.shakeIntensity * 2;
    shakeY = (Math.random() - 0.5) * vfx.shakeIntensity * 2;
  }

  const zoom = Math.max(0.55, Math.min(1.3, state.cameraZoom || 1.0));
  const viewW = width / zoom;
  const viewH = height / zoom;
  const camX = state.cameraX - viewW / 2 + shakeX;
  const camY = state.cameraY - viewH / 2 + shakeY;
  const cullMinX = camX - 200;
  const cullMaxX = camX + viewW + 200;
  const cullMinY = camY - 200;
  const cullMaxY = camY + viewH + 200;

  ctx.fillStyle = '#1c1510';
  ctx.fillRect(0, 0, width, height);

  ctx.save();
  ctx.scale(zoom, zoom);
  ctx.translate(-camX, -camY);

  // ==================== 1. STATIC TERRAIN OFFSCREEN CHUNKS (ULTRA-FAST DRAWIMAGE) ====================
  if (instance.type === 'world') {
    const startCx = Math.max(0, Math.floor(camX / CHUNK_SIZE));
    const endCx = Math.floor((camX + viewW) / CHUNK_SIZE);
    const startCy = Math.max(0, Math.floor(camY / CHUNK_SIZE));
    const endCy = Math.floor((camY + viewH) / CHUNK_SIZE);
    const now = performance.now();

    for (let cx = startCx; cx <= endCx; cx++) {
      for (let cy = startCy; cy <= endCy; cy++) {
        const chunkCanvas = terrainChunkCache.getChunk(cx, cy, now, player.currentMapId);
        ctx.drawImage(chunkCanvas, cx * CHUNK_SIZE, cy * CHUNK_SIZE);
      }
    }

    // Draw glowing ground beacons & signage for Inter-Region Transfer Portals on this map
    const mapPortals: MapPortalDef[] = getPortalsOnMap(player.currentMapId);
    for (const p of mapPortals) {
      if (p.x < cullMinX - 140 || p.x > cullMaxX + 140 || p.y < cullMinY - 140 || p.y > cullMaxY + 140) continue;
      const pulse = 0.8 + Math.sin(time * 3.2) * 0.2;
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = 0.45 * pulse;
      const glowKey: GlowKey = p.structureKind === 'ferry_dock' ? 'cold' : p.structureKind === 'tomb_gate' ? 'jade' : 'gold';
      ctx.drawImage(spriteBakery.getGlow(glowKey), p.x - 86, p.y - 44, 172, 92);
      ctx.restore();

      ctx.strokeStyle = p.structureKind === 'ferry_dock' ? '#5cc2e8' : p.structureKind === 'tomb_gate' ? '#5eead4' : '#f5c768';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.ellipse(p.x, p.y + 8, 66, 26, 0, 0, Math.PI * 2);
      ctx.stroke();

      ctx.font = '800 13px "Noto Serif", Georgia, serif';
      ctx.textAlign = 'center';
      const sign = `${p.structureKind === 'ferry_dock' ? '⛵ ' : p.structureKind === 'tomb_gate' ? '⛩️ ' : '🚩 '}${p.name}`;
      ctx.fillStyle = INK_WARM;
      ctx.fillText(sign, p.x + 1, p.y - 128);
      ctx.fillStyle = '#ffe9a6';
      ctx.fillText(sign, p.x, p.y - 129);
    }
  } else {
    // Painterly Instance Arena / FGW / Fortress Courtyard
    const bg = instance.type === 'fgw' ? '#362742' : instance.type === 'arena' ? '#6b553e' : '#574a3e';
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, 1800, 1400);
    ctx.strokeStyle = '#c8a45d';
    ctx.lineWidth = 10;
    ctx.strokeRect(40, 40, 1720, 1320);

    // Painted ceremonial courtyard rings
    ctx.strokeStyle = 'rgba(232, 198, 128, 0.35)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(900, 700, 320, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(900, 700, 560, 0, Math.PI * 2);
    ctx.stroke();
  }

  // ==================== 2. GROUND DECALS (AUTO-BOT CIRCLE, MOVE MARKER, GROUND LOOT) ====================
  if (autoBot.enabled && instance.type === 'world') {
    ctx.strokeStyle = 'rgba(92, 192, 232, 0.52)';
    ctx.fillStyle = 'rgba(92, 192, 232, 0.06)';
    ctx.lineWidth = 2;
    ctx.setLineDash([12, 8]);
    ctx.beginPath();
    ctx.arc(autoBot.centerX, autoBot.centerY, autoBot.radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.setLineDash([]);
  }

  if (state.moveMarker && state.moveMarker.life > 0) {
    const t = state.moveMarker.life;
    ctx.strokeStyle = `rgba(242, 204, 115, ${Math.min(1, t * 2)})`;
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.ellipse(state.moveMarker.x, state.moveMarker.y, 19 * (1 - t * 0.4), 9 * (1 - t * 0.4), 0, 0, Math.PI * 2);
    ctx.stroke();
  }

  // ==================== 2B. PERSISTENT GROUND DECALS (SCORCH, FROST, ELECTRIC RING, CAST SEAL) ====================
  drawGroundDecals(ctx, vfx, cullMinX, cullMaxX, cullMinY, cullMaxY, time);

  // ==================== 2C. CLEAN ICON-ONLY GROUND DROPS (NO TEXT CLUTTER — HOVER / ALT ONLY!) ====================
  let hoveredDropToLabel: GroundDrop | null = null;
  for (let i = 0; i < drops.length; i++) {
    const drop = drops[i];
    if (drop.x < cullMinX || drop.x > cullMaxX || drop.y < cullMinY || drop.y > cullMaxY) continue;

    const rarity = drop.item?.rarity;
    if (rarity === 'sos' || rarity === 'som' || rarity === 'sun') {
      const beamKey: GlowKey = rarity === 'sun' ? 'beam_sun' : rarity === 'som' ? 'beam_som' : 'beam_sos';
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = 0.82;
      ctx.drawImage(spriteBakery.getGlow(beamKey), drop.x - 22, drop.y - 205);
      ctx.restore();
    }

    drawGroundDropSprite(ctx, drop, time);

    if (drop.id === hoveredDropId) {
      hoveredDropToLabel = drop;
    } else if (showDropLabels) {
      drawDropTooltipPill(ctx, drop);
    }
  }
  if (hoveredDropToLabel) {
    drawDropTooltipPill(ctx, hoveredDropToLabel, true);
  }

  // ==================== 3. COLLECT & STRICT Y-SORT ALL 2.5D ENTITIES & PROPS ====================
  renderQueue.length = 0;

  if (instance.type === 'world') {
    // 2.5D Walled Towns: Y-Sorted Walls, 4 Corner Watchtowers, 4 Grand Gatehouses & 8 Bespoke NPC Shop Pavilions!
    const townLayouts = getTownLayoutsOnMap(player.currentMapId);
    for (let tIdx = 0; tIdx < townLayouts.length; tIdx++) {
      const tl = townLayouts[tIdx];
      const z = tl.zone;
      if (z.x + z.width + 200 < cullMinX || z.x - 200 > cullMaxX || z.y + z.height + 200 < cullMinY || z.y - 200 > cullMaxY) {
        continue;
      }
      for (let wIdx = 0; wIdx < tl.walls.length; wIdx++) {
        const wall = tl.walls[wIdx];
        if (wall.x + wall.w + 80 < cullMinX || wall.x - 80 > cullMaxX || wall.y + wall.h + 120 < cullMinY || wall.y - 120 > cullMaxY) {
          continue;
        }
        renderQueue.push({ y: wall.sortY, kind: 'town_wall', wall });
      }
      for (let twIdx = 0; twIdx < tl.towers.length; twIdx++) {
        const tower = tl.towers[twIdx];
        if (tower.x + 120 < cullMinX || tower.x - 120 > cullMaxX || tower.y + 140 < cullMinY || tower.y - 180 > cullMaxY) {
          continue;
        }
        renderQueue.push({ y: tower.sortY, kind: 'town_tower', tower });
      }
      for (let gIdx = 0; gIdx < tl.gates.length; gIdx++) {
        const gate = tl.gates[gIdx];
        if (gate.cx + 200 < cullMinX || gate.cx - 200 > cullMaxX || gate.cy + 180 < cullMinY || gate.cy - 200 > cullMaxY) {
          continue;
        }
        renderQueue.push({ y: gate.sortY, kind: 'town_gate', gate });
      }
      for (let bIdx = 0; bIdx < tl.buildings.length; bIdx++) {
        const shop = tl.buildings[bIdx];
        if (shop.x + 160 < cullMinX || shop.x - 160 > cullMaxX || shop.y + 120 < cullMinY || shop.y - 200 > cullMaxY) {
          continue;
        }
        renderQueue.push({ y: shop.y, kind: 'town_shop', shop });
      }
    }

    const props = getMapProps(player.currentMapId);
    const skipStep = quality === 'low' ? 2 : 1;
    for (let i = 0; i < props.length; i += skipStep) {
      const p = props[i];
      if (p.x < cullMinX - 120 || p.x > cullMaxX + 120 || p.y < cullMinY - 120 || p.y > cullMaxY + 140) continue;
      renderQueue.push({ y: p.y, kind: 'prop', prop: p });
    }

    const mapNpcs = getNpcsOnMap(player.currentMapId);
    for (let i = 0; i < mapNpcs.length; i++) {
      const npc = mapNpcs[i];
      if (npc.x < cullMinX || npc.x > cullMaxX || npc.y < cullMinY || npc.y > cullMaxY) continue;
      renderQueue.push({ y: npc.y, kind: 'npc', npc });
    }
  }

  for (let i = 0; i < monsters.length; i++) {
    const m = monsters[i];
    if (m.dead) continue;
    if (m.x < cullMinX || m.x > cullMaxX || m.y < cullMinY || m.y > cullMaxY) continue;
    renderQueue.push({ y: m.y + m.radius * 0.4, kind: 'monster', monster: m });
  }

  for (let i = 0; i < allies.length; i++) {
    const a = allies[i];
    if (a.x < cullMinX || a.x > cullMaxX || a.y < cullMinY || a.y > cullMaxY) continue;
    renderQueue.push({ y: a.y + 10, kind: 'ally', ally: a });
  }

  if (caravan && !caravan.completed && !caravan.failed && instance.type === 'world') {
    renderQueue.push({ y: caravan.y + 12, kind: 'caravan', caravan });
  }

  renderQueue.push({ y: player.y + 14, kind: 'player' });

  // Strict Y-Sort!
  renderQueue.sort((a, b) => a.y - b.y);

  const safeTimeOfDay = Number.isFinite(timeOfDay) ? ((timeOfDay % 24) + 24) % 24 : 10.5;
  const isNight = safeTimeOfDay < 6.5 || safeTimeOfDay > 18.5;

  // Draw sorted entities
  for (let i = 0; i < renderQueue.length; i++) {
    const item = renderQueue[i];
    if (item.kind === 'prop') {
      drawProp(ctx, item.prop, isNight, time);
    } else if (item.kind === 'town_wall') {
      drawTownWallSegment(ctx, item.wall);
    } else if (item.kind === 'town_tower') {
      drawTownWatchtower(ctx, item.tower, isNight, time);
    } else if (item.kind === 'town_gate') {
      drawTownGatehouse(ctx, item.gate, isNight, time);
    } else if (item.kind === 'town_shop') {
      drawTownShopBuilding(ctx, item.shop, isNight, time);
    } else if (item.kind === 'npc') {
      drawNpc(ctx, item.npc, time);
    } else if (item.kind === 'monster') {
      drawMonster(
        ctx,
        item.monster,
        item.monster.id === targetId,
        item.monster.id === state.hoveredMonsterId,
        time
      );
    } else if (item.kind === 'ally') {
      drawAlly(ctx, item.ally, time);
    } else if (item.kind === 'caravan') {
      drawCaravan(ctx, item.caravan);
    } else {
      drawWuxiaPlayer(ctx, player, state.playerMoving, state.playerAttackAnim, time, {
        activeCast: state.activeCast || null,
        castRelease: state.castRelease || null,
      });
    }
  }

  // ==================== 4. PAINTERLY CALLIGRAPHY SLASHES, NUKES, LAUNCHING DRAGONS & POOLED PARTICLES ====================
  drawVfxWorld(ctx, vfx, cullMinX, cullMaxX, cullMinY, cullMaxY, time);

  // ==================== 5. FLOATING DAMAGE NUMBERS & WUXIA SKILL CALLOUTS ====================
  for (let i = 0; i < vfx.floatingTexts.length; i++) {
    const ft = vfx.floatingTexts[i];
    if (!ft.active) continue;
    ctx.globalAlpha = Math.min(1, (ft.life / ft.maxLife) * 1.6);
    ctx.font = ft.isCallout
      ? `800 ${ft.size}px "Noto Serif", Georgia, serif`
      : `${ft.bold ? '800 ' : '600 '}${ft.size}px "Be Vietnam Pro", Segoe UI, sans-serif`;
    ctx.textAlign = 'center';
    if (ft.isCallout) {
      ctx.strokeStyle = INK_WARM;
      ctx.lineWidth = 4;
      ctx.strokeText(ft.text, ft.x, ft.y);
      ctx.fillStyle = ft.color;
      ctx.fillText(ft.text, ft.x, ft.y);
    } else {
      ctx.fillStyle = INK_WARM;
      ctx.fillText(ft.text, ft.x + 1.5, ft.y + 1.5);
      ctx.fillStyle = ft.color;
      ctx.fillText(ft.text, ft.x, ft.y);
    }
  }
  ctx.globalAlpha = 1;

  ctx.restore();

  // ==================== 6. DAY / NIGHT MOONLIGHT & ATMOSPHERE OVERLAY (SCREEN SPACE) ====================
  if (instance.type === 'world') {
    // Soft twilight / moonlight indigo tint
    let nightAlpha = 0;
    if (safeTimeOfDay < 6) nightAlpha = 0.34;
    else if (safeTimeOfDay < 8) nightAlpha = 0.34 * (1 - (safeTimeOfDay - 6) / 2);
    else if (safeTimeOfDay > 19.5) nightAlpha = 0.34;
    else if (safeTimeOfDay > 17.5) nightAlpha = 0.34 * ((safeTimeOfDay - 17.5) / 2);

    if (nightAlpha > 0.01) {
      ctx.fillStyle = `rgba(18, 26, 48, ${nightAlpha})`;
      ctx.fillRect(0, 0, width, height);
    } else if (quality === 'high' && safeTimeOfDay > 15.5 && safeTimeOfDay <= 17.5) {
      // Warm golden-hour sunset glaze
      ctx.fillStyle = 'rgba(214, 138, 62, 0.09)';
      ctx.fillRect(0, 0, width, height);
    }

    // Weather & Atmospheric Motes (Cherry blossoms in Jangan, Sun Motes, Rain, Snow, Sandstorm)
    const isJangan = zoneId === 'T1' || zoneId === 'K1' || zoneId === 'K2';
    if (weather === 'sandstorm') {
      ctx.fillStyle = 'rgba(196, 144, 78, 0.14)';
      ctx.fillRect(0, 0, width, height);
    } else if (weather === 'purple_mist') {
      ctx.fillStyle = 'rgba(72, 46, 94, 0.14)';
      ctx.fillRect(0, 0, width, height);
    }

    for (let i = 0; i < vfx.weatherParticles.length; i++) {
      const wp = vfx.weatherParticles[i];
      ctx.globalAlpha = wp.alpha;
      if (weather === 'rain') {
        ctx.strokeStyle = '#b4d6f0';
        ctx.lineWidth = 1.3;
        ctx.beginPath();
        ctx.moveTo(wp.x, wp.y);
        ctx.lineTo(wp.x - 4, wp.y + 14);
        ctx.stroke();
      } else if (weather === 'snow') {
        ctx.fillStyle = '#f2f8fc';
        ctx.beginPath();
        ctx.arc(wp.x, wp.y, wp.size, 0, Math.PI * 2);
        ctx.fill();
      } else if (weather === 'sandstorm') {
        ctx.fillStyle = '#e8c488';
        ctx.fillRect(wp.x, wp.y, wp.size * 3.2, 1.8);
      } else if (weather === 'purple_mist') {
        ctx.fillStyle = '#9ce3cc';
        ctx.beginPath();
        ctx.arc(wp.x, wp.y, wp.size * 1.4, 0, Math.PI * 2);
        ctx.fill();
      } else if (isJangan) {
        // Drifting pink cherry blossom petals in Jangan!
        ctx.fillStyle = '#f5b8c6';
        ctx.beginPath();
        ctx.ellipse(wp.x, wp.y, wp.size * 1.15, wp.size * 0.65, wp.phase, 0, Math.PI * 2);
        ctx.fill();
      } else {
        // Warm drifting golden sun motes
        ctx.fillStyle = '#fae4a8';
        ctx.beginPath();
        ctx.arc(wp.x, wp.y, wp.size * 0.65, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.globalAlpha = 1;
  }
}

function drawGroundDropSprite(ctx: CanvasRenderingContext2D, drop: GroundDrop, time: number) {
  const x = drop.x;
  const y = drop.y;
  const bob = Math.sin(time * 4 + x * 0.1) * 1.4;
  ctx.drawImage(spriteBakery.getGlow('shadow'), x - 14, y - 3, 28, 12);

  ctx.save();
  ctx.translate(x, y - 3 + bob);
  ctx.strokeStyle = INK_WARM;
  ctx.lineWidth = 1.5;

  if (drop.gold) {
    // Shimmering Gold Coin Pile / Silkroad Ingot
    ctx.fillStyle = '#d99a26';
    ctx.beginPath();
    ctx.ellipse(-4, 2, 5.5, 3.2, 0, 0, Math.PI * 2);
    ctx.ellipse(4, 2, 5.5, 3.2, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#fde047';
    ctx.beginPath();
    ctx.ellipse(0, -2, 6, 3.6, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    // Sparkle glint
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(-1.5, -4, 3, 1.5);
    ctx.restore();
    return;
  }

  const it = drop.item;
  if (!it) {
    ctx.restore();
    return;
  }
  const cat = it.category;
  const rar = it.rarity;
  const rarCol =
    rar === 'sun'
      ? '#fbbf24'
      : rar === 'som'
      ? '#e2e8f0'
      : rar === 'sos'
      ? '#38bdf8'
      : rar === 'magic'
      ? '#60a5fa'
      : '#d6cbb8';

  if (cat === 'potion_hp' || cat === 'potion_mp') {
    const isHp = cat === 'potion_hp';
    // Classic Glass Potion Vial (Ruby Red / Sapphire Blue)
    ctx.fillStyle = '#8b5e34';
    ctx.fillRect(-2.5, -11, 5, 3.5);
    ctx.strokeRect(-2.5, -11, 5, 3.5);
    ctx.fillStyle = isHp ? '#dc2626' : '#2563eb';
    ctx.beginPath();
    ctx.arc(0, -1, 6.8, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = isHp ? '#fca5a5' : '#93c5fd';
    ctx.beginPath();
    ctx.arc(-2.2, -3.2, 2.2, 0, Math.PI * 2);
    ctx.fill();
  } else if (cat === 'elixir' || cat === 'adv_elixir') {
    // Glowing Faceted Alchemy Elixir Flask
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = 0.65;
    ctx.drawImage(spriteBakery.getGlow(cat === 'adv_elixir' ? 'gold' : 'amber'), -16, -18, 32, 32);
    ctx.restore();
    ctx.fillStyle = cat === 'adv_elixir' ? '#fbbf24' : '#f59e0b';
    ctx.beginPath();
    ctx.moveTo(-2.5, -11);
    ctx.lineTo(2.5, -11);
    ctx.lineTo(7, 3);
    ctx.lineTo(-7, 3);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#fef9c3';
    ctx.fillRect(-2, -5, 2.4, 5);
  } else if (cat === 'magic_stone' || cat === 'attr_stone') {
    // Sparkling Faceted Alchemy Stone Gem (true color per stoneStat!)
    const stCol =
      cat === 'attr_stone'
        ? '#e879f9'
        : it.stoneStat === 'str'
        ? '#ef4444'
        : it.stoneStat === 'int'
        ? '#3b82f6'
        : it.stoneStat === 'hp'
        ? '#f43f5e'
        : it.stoneStat === 'mp'
        ? '#06b6d4'
        : it.stoneStat === 'lucky'
        ? '#22c55e'
        : it.stoneStat === 'steady'
        ? '#d97706'
        : it.stoneStat === 'astral'
        ? '#38bdf8'
        : '#f8fafc';
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = 0.58;
    ctx.drawImage(spriteBakery.getGlow(it.stoneStat === 'immortal' ? 'silver' : it.stoneStat === 'astral' ? 'electric' : 'amethyst'), -15, -17, 30, 30);
    ctx.restore();
    ctx.fillStyle = stCol;
    ctx.beginPath();
    ctx.moveTo(0, -10);
    ctx.lineTo(7.5, -2);
    ctx.lineTo(0, 6);
    ctx.lineTo(-7.5, -2);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#ffffff';
    ctx.globalAlpha = 0.72;
    ctx.beginPath();
    ctx.moveTo(0, -8.5);
    ctx.lineTo(3.5, -2.5);
    ctx.lineTo(0, -1);
    ctx.lineTo(-3.5, -2.5);
    ctx.closePath();
    ctx.fill();
    ctx.globalAlpha = 1;
  } else if (cat === 'lucky_powder' || cat === 'vip_lucky_powder') {
    // Golden Lucky Powder Pouch
    ctx.fillStyle = '#d97706';
    ctx.beginPath();
    ctx.ellipse(0, 0, 7, 6.5, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#fef08a';
    ctx.fillRect(-3.5, -7, 7, 2.5);
    ctx.strokeRect(-3.5, -7, 7, 2.5);
  } else if (cat === 'equipment') {
    // Miniature Hand-Painted Equipment Icon (Weapon / Shield / Armor / Helm / Accessory)
    const sl = it.slot;
    if (sl === 'weapon') {
      ctx.rotate(-0.65);
      ctx.fillStyle = '#6b4226';
      ctx.fillRect(-10, -2, 6, 4);
      ctx.fillStyle = '#fbbf24';
      ctx.fillRect(-4, -5.5, 2.5, 11);
      ctx.fillStyle = rarCol;
      ctx.beginPath();
      ctx.moveTo(-1.5, -3);
      ctx.lineTo(13, -1.5);
      ctx.lineTo(16, 0);
      ctx.lineTo(13, 1.5);
      ctx.lineTo(-1.5, 3);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    } else if (sl === 'shield') {
      ctx.fillStyle = rarCol;
      ctx.beginPath();
      ctx.moveTo(0, -9);
      ctx.lineTo(7.5, -4);
      ctx.lineTo(6.5, 4);
      ctx.lineTo(0, 8.5);
      ctx.lineTo(-6.5, 4);
      ctx.lineTo(-7.5, -4);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    } else if (sl === 'ring1' || sl === 'ring2' || sl === 'necklace' || sl === 'earring') {
      ctx.strokeStyle = '#fbbf24';
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.arc(0, -1, 5.5, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = rarCol;
      ctx.beginPath();
      ctx.arc(0, -6.5, 2.8, 0, Math.PI * 2);
      ctx.fill();
    } else if (sl === 'head') {
      ctx.fillStyle = rarCol;
      ctx.beginPath();
      ctx.arc(0, 0, 7.5, Math.PI, 0);
      ctx.lineTo(8, 3);
      ctx.lineTo(-8, 3);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    } else {
      // Armor piece (chest / legs / shoulder / hands / feet)
      ctx.fillStyle = rarCol;
      ctx.beginPath();
      ctx.moveTo(-7, -7);
      ctx.lineTo(7, -7);
      ctx.lineTo(9, 0);
      ctx.lineTo(6, 7);
      ctx.lineTo(-6, 7);
      ctx.lineTo(-9, 0);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#fbbf24';
      ctx.fillRect(-5, 0, 10, 2.2);
    }
  } else {
    // Dimension Hole / Scroll / Misc Treasure Box
    ctx.fillStyle = rarCol;
    ctx.beginPath();
    ctx.roundRect(-7, -6, 14, 11, 3);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#fbbf24';
    ctx.fillRect(-7, -1, 14, 2.2);
  }
  ctx.restore();
}


function drawDropTooltipPill(ctx: CanvasRenderingContext2D, drop: GroundDrop, emphasized = false) {
  const rarity = drop.item?.rarity;
  const label = drop.gold ? `${drop.gold.toLocaleString()} Vàng` : drop.item?.name || 'Vật phẩm';
  const textCol = drop.gold
    ? '#fde047'
    : rarity === 'sun'
    ? '#fcd34d'
    : rarity === 'som'
    ? '#f8fafc'
    : rarity === 'sos'
    ? '#38bdf8'
    : rarity === 'magic'
    ? '#93c5fd'
    : '#f5ebd6';

  ctx.save();
  ctx.font = emphasized ? '700 11px "Be Vietnam Pro", Segoe UI, sans-serif' : '600 10px "Be Vietnam Pro", Segoe UI, sans-serif';
  const tw = ctx.measureText(label).width;
  const pw = tw + 14;
  const ph = 18;
  const px = drop.x - pw / 2;
  const py = drop.y - 32;

  ctx.fillStyle = emphasized ? 'rgba(18, 12, 8, 0.92)' : 'rgba(18, 12, 8, 0.78)';
  ctx.strokeStyle = emphasized ? textCol : 'rgba(168, 130, 60, 0.75)';
  ctx.lineWidth = emphasized ? 1.5 : 1;
  ctx.beginPath();
  ctx.roundRect(px, py, pw, ph, 5);
  ctx.fill();
  ctx.stroke();

  ctx.textAlign = 'center';
  ctx.fillStyle = textCol;
  ctx.fillText(label, drop.x, py + 12.5);
  ctx.restore();
}


// ==================== 2.5D WUXIA TOWN ARCHITECTURE (WALLS, WATCHTOWERS, 4 GATEHOUSES & 8 SHOPS — ZERO SHADOWBLUR!) ====================
const TOWN_ARCH_PALETTE: Record<
  TownArchStyle,
  {
    wallFace: string;
    wallDark: string;
    wallTop: string;
    battlement: string;
    roof: string;
    roofLight: string;
    trim: string;
    timber: string;
    plaster: string;
    banner: string;
    moss: boolean;
  }
> = {
  jangan: {
    wallFace: '#665f56',
    wallDark: '#4d4740',
    wallTop: '#968f82',
    battlement: '#ada596',
    roof: '#8a2b24',
    roofLight: '#b8463b',
    trim: '#e8c064',
    timber: '#8a251e',
    plaster: '#e3d3b0',
    banner: '#c42f26',
    moss: true,
  },
  donwhang: {
    wallFace: '#a87443',
    wallDark: '#875a31',
    wallTop: '#cc9963',
    battlement: '#ddb07a',
    roof: '#8f5228',
    roofLight: '#b5713c',
    trim: '#f0c869',
    timber: '#6e3a20',
    plaster: '#d9bc8e',
    banner: '#b82c24',
    moss: false,
  },
  hotan: {
    wallFace: '#c2b396',
    wallDark: '#9e8f73',
    wallTop: '#ded2b8',
    battlement: '#ede3cc',
    roof: '#217370',
    roofLight: '#42a39e',
    trim: '#f0c869',
    timber: '#7d5634',
    plaster: '#e8dac0',
    banner: '#1f7a75',
    moss: false,
  },
  tomb: {
    wallFace: '#483f4f',
    wallDark: '#332c38',
    wallTop: '#6b5f75',
    battlement: '#7d7087',
    roof: '#3f324d',
    roofLight: '#5e4c73',
    trim: '#5eead4',
    timber: '#45354f',
    plaster: '#766b7d',
    banner: '#5eead4',
    moss: true,
  },
  thief: {
    wallFace: '#5c3c36',
    wallDark: '#422a25',
    wallTop: '#7d554c',
    battlement: '#8f645a',
    roof: '#6b2222',
    roofLight: '#913333',
    trim: '#d98c44',
    timber: '#592520',
    plaster: '#6e4e46',
    banner: '#b91c1c',
    moss: false,
  },
};

function drawTownWallSegment(ctx: CanvasRenderingContext2D, wall: TownWallSegment) {
  const pal = TOWN_ARCH_PALETTE[wall.style];
  const { x, y, w, h, orientation } = wall;
  ctx.save();
  ctx.strokeStyle = INK_WARM;
  ctx.lineWidth = 2;

  if (orientation === 'north' || orientation === 'south') {
    const faceH = 52; // True 2.5D vertical stone wall height!
    const topH = 18;
    const baseY = y + h;
    const faceTopY = baseY - faceH;
    const rampTopY = faceTopY - topH;

    // 45° Southeast Cast Shadow on ground
    ctx.fillStyle = 'rgba(20, 13, 10, 0.36)';
    ctx.beginPath();
    ctx.moveTo(x, baseY);
    ctx.lineTo(x + w, baseY);
    ctx.lineTo(x + w + 28, baseY + 26);
    ctx.lineTo(x + 28, baseY + 26);
    ctx.closePath();
    ctx.fill();

    // Vertical Stone Brick Wall Face (52px tall!)
    ctx.fillStyle = pal.wallFace;
    ctx.fillRect(x, faceTopY, w, faceH);
    // Lower weathered shadow band
    ctx.fillStyle = pal.wallDark;
    ctx.fillRect(x, baseY - 14, w, 14);
    // Stone brick mortar courses
    ctx.strokeStyle = 'rgba(35, 24, 20, 0.48)';
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    for (let row = 1; row <= 4; row++) {
      const ry = faceTopY + row * 10.5;
      ctx.moveTo(x, ry);
      ctx.lineTo(x + w, ry);
    }
    for (let row = 0; row < 5; row++) {
      const ry0 = faceTopY + row * 10.5;
      const ry1 = Math.min(baseY, ry0 + 10.5);
      const off = (row & 1) * 14;
      for (let bx = x + 14 + off; bx < x + w - 4; bx += 28) {
        ctx.moveTo(bx, ry0);
        ctx.lineTo(bx, ry1);
      }
    }
    ctx.stroke();

    // Base green moss tufts along ancient foot of wall (Jangan / Tomb)
    if (pal.moss) {
      ctx.fillStyle = '#486936';
      for (let mx = x + 16; mx < x + w - 18; mx += 52) {
        ctx.beginPath();
        ctx.ellipse(mx, baseY - 2, 11, 3.5, 0, Math.PI, 0);
        ctx.fill();
      }
    } else if (wall.style === 'hotan') {
      // Turquoise mosaic frieze along Hotan limestone wall
      ctx.fillStyle = '#237875';
      ctx.fillRect(x, faceTopY + 5, w, 6);
    }

    // Sunlit Upper Patrol Rampart Walkway
    ctx.fillStyle = pal.wallTop;
    ctx.fillRect(x, rampTopY, w, topH);
    ctx.strokeStyle = INK_WARM;
    ctx.lineWidth = 2;
    ctx.strokeRect(x, rampTopY, w, topH + faceH);
    ctx.beginPath();
    ctx.moveTo(x, faceTopY);
    ctx.lineTo(x + w, faceTopY);
    ctx.stroke();

    // Evenly Spaced Crenelated Battlements (Lỗ Châu Mai)
    ctx.fillStyle = pal.battlement;
    const batY = orientation === 'north' ? rampTopY - 8 : faceTopY - 6;
    for (let mx = x + 8; mx < x + w - 18; mx += 28) {
      ctx.fillRect(mx, batY, 15, 9);
      ctx.strokeRect(mx, batY, 15, 9);
    }
  } else {
    // West / East Vertical 2.5D Wall with raised parapet & 45° east cast shadow!
    const raise = 32;
    ctx.fillStyle = 'rgba(20, 13, 10, 0.34)';
    ctx.fillRect(x + w, y - raise + 24, 24, h + 16);

    // Sunlit stone walkway top
    ctx.fillStyle = pal.wallTop;
    ctx.fillRect(x, y - raise, w, h + raise);
    // Shaded eastern vertical drop face
    ctx.fillStyle = pal.wallFace;
    ctx.fillRect(x + w - 14, y - raise, 14, h + raise);
    ctx.strokeRect(x, y - raise, w, h + raise);

    // Stone joints & battlements along parapet
    ctx.strokeStyle = 'rgba(35, 24, 20, 0.45)';
    ctx.lineWidth = 1.2;
    for (let my = y - raise + 16; my < y + h; my += 24) {
      ctx.beginPath();
      ctx.moveTo(x, my);
      ctx.lineTo(x + w, my);
      ctx.stroke();
    }
    ctx.fillStyle = pal.battlement;
    ctx.strokeStyle = INK_WARM;
    ctx.lineWidth = 1.6;
    const batX = orientation === 'west' ? x - 4 : x + w - 8;
    for (let my = y - raise + 8; my < y + h - 18; my += 28) {
      ctx.fillRect(batX, my, 12, 15);
      ctx.strokeRect(batX, my, 12, 15);
    }
  }
  ctx.restore();
}


function drawTownWatchtower(ctx: CanvasRenderingContext2D, tower: TownWatchtower, isNight: boolean, time: number) {
  const pal = TOWN_ARCH_PALETTE[tower.style];
  const { x, y } = tower;
  ctx.save();
  ctx.translate(x, y);
  ctx.strokeStyle = INK_WARM;
  ctx.lineWidth = 2.2;

  // 45° Southeast Shadow
  ctx.fillStyle = 'rgba(20, 13, 10, 0.38)';
  ctx.beginPath();
  ctx.ellipse(22, 10, 48, 22, 0.25, 0, Math.PI * 2);
  ctx.fill();

  // Tall 2.5D Fortified Stone Bastion Base
  ctx.fillStyle = pal.wallFace;
  ctx.fillRect(-34, -64, 68, 68);
  ctx.fillStyle = pal.wallDark;
  ctx.fillRect(14, -64, 20, 68);
  ctx.strokeRect(-34, -64, 68, 68);

  // Upper wooden pavilion gallery
  ctx.fillStyle = pal.timber;
  ctx.fillRect(-26, -98, 52, 34);
  ctx.strokeRect(-26, -98, 52, 34);
  // Warm watchtower beacon window
  ctx.fillStyle = '#f5c768';
  ctx.fillRect(-10, -88, 20, 16);
  ctx.strokeRect(-10, -88, 20, 16);

  if (tower.style === 'hotan') {
    // Persian Turquoise Dome Turret
    ctx.fillStyle = pal.roof;
    ctx.beginPath();
    ctx.moveTo(-30, -96);
    ctx.quadraticCurveTo(-30, -134, 0, -152);
    ctx.quadraticCurveTo(30, -134, 30, -96);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = pal.roofLight;
    ctx.beginPath();
    ctx.ellipse(-8, -120, 8, 16, -0.2, 0, Math.PI * 2);
    ctx.fill();
  } else {
    // Upturned Curved Wuxia Watchtower Roof
    ctx.fillStyle = pal.roof;
    ctx.beginPath();
    ctx.moveTo(-48, -94);
    ctx.quadraticCurveTo(-24, -106, -12, -132);
    ctx.lineTo(12, -132);
    ctx.quadraticCurveTo(24, -106, 48, -94);
    ctx.quadraticCurveTo(0, -86, -48, -94);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.strokeStyle = pal.trim;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(-14, -132);
    ctx.lineTo(14, -132);
    ctx.stroke();
  }

  // Fluttering City Banner Flag waving live in the wind!
  const wave = Math.sin(time * 5.2 + x * 0.05) * 6;
  ctx.strokeStyle = '#4c2c1a';
  ctx.lineWidth = 2.6;
  ctx.beginPath();
  ctx.moveTo(0, -132);
  ctx.lineTo(0, -168);
  ctx.stroke();
  ctx.fillStyle = pal.banner;
  ctx.strokeStyle = INK_WARM;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(1, -166);
  ctx.quadraticCurveTo(18, -168 + wave * 0.5, 34, -160 + wave);
  ctx.lineTo(28, -148 + wave * 0.8);
  ctx.quadraticCurveTo(14, -152 + wave * 0.4, 1, -150);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Warm watchtower night beacon glow (pre-baked additive sprite, ZERO shadowBlur!)
  if (isNight) {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = 0.65;
    ctx.drawImage(spriteBakery.getGlow(tower.style === 'tomb' ? 'jade' : 'amber'), -58, -138, 116, 116);
    ctx.restore();
  }
  ctx.restore();
}


function drawGateGuard(ctx: CanvasRenderingContext2D, gx: number, gy: number, style: TownArchStyle) {
  ctx.save();
  ctx.translate(gx, gy);
  ctx.drawImage(spriteBakery.getGlow('shadow'), -12, 4, 24, 10);
  const armorCol = style === 'hotan' ? '#1f7370' : style === 'donwhang' ? '#9c5c2e' : '#7c241d';
  ctx.strokeStyle = INK_WARM;
  ctx.lineWidth = 1.6;
  // Legs & armor tunic
  ctx.fillStyle = '#2d2018';
  ctx.fillRect(-5, 6, 4, 8);
  ctx.fillRect(1, 6, 4, 8);
  ctx.fillStyle = armorCol;
  ctx.beginPath();
  ctx.roundRect(-7, -10, 14, 17, 3);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#e5be63';
  ctx.fillRect(-7, -1, 14, 3);
  // Head & steel helmet with red crest
  ctx.fillStyle = '#f2cfa9';
  ctx.beginPath();
  ctx.ellipse(0, -17, 5, 5.8, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#9ca3af';
  ctx.beginPath();
  ctx.arc(0, -19, 5.6, Math.PI, 0);
  ctx.fill();
  ctx.stroke();
  // Tall halberd spear held upright
  ctx.strokeStyle = '#5c3720';
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.moveTo(9, 13);
  ctx.lineTo(9, -28);
  ctx.stroke();
  ctx.fillStyle = '#e2e8f0';
  ctx.beginPath();
  ctx.moveTo(9, -35);
  ctx.lineTo(12, -26);
  ctx.lineTo(6, -26);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}


function drawTownGatehouse(ctx: CanvasRenderingContext2D, gate: TownGatehouse, isNight: boolean, time: number) {
  const pal = TOWN_ARCH_PALETTE[gate.style];
  const { cx, cy, dir, gateHalf, townShortName } = gate;
  ctx.save();
  ctx.strokeStyle = INK_WARM;
  ctx.lineWidth = 2.2;

  if (dir === 'north' || dir === 'south') {
    const baseY = cy + 20;
    // 45° shadow under gate piers
    ctx.fillStyle = 'rgba(20, 13, 10, 0.34)';
    ctx.fillRect(cx - gateHalf - 22, baseY, 44, 20);
    ctx.fillRect(cx + gateHalf - 8, baseY, 44, 20);

    // Twin Massive Flanking Stone Gate Piers
    ctx.fillStyle = pal.wallFace;
    ctx.fillRect(cx - gateHalf - 28, baseY - 76, 36, 76);
    ctx.strokeRect(cx - gateHalf - 28, baseY - 76, 36, 76);
    ctx.fillRect(cx + gateHalf - 8, baseY - 76, 36, 76);
    ctx.strokeRect(cx + gateHalf - 8, baseY - 76, 36, 76);

    // Vaulted Stone Arch Lintel spanning the 208px gateway!
    ctx.fillStyle = pal.wallTop;
    ctx.fillRect(cx - gateHalf - 28, baseY - 94, gateHalf * 2 + 56, 24);
    ctx.strokeRect(cx - gateHalf - 28, baseY - 94, gateHalf * 2 + 56, 24);

    // 2nd-Tier Crimson Gatehouse Tower
    ctx.fillStyle = pal.timber;
    ctx.fillRect(cx - gateHalf + 10, baseY - 126, gateHalf * 2 - 20, 32);
    ctx.strokeRect(cx - gateHalf + 10, baseY - 126, gateHalf * 2 - 20, 32);

    // Lower & Upper Upturned Curved Tile Roofs!
    ctx.fillStyle = pal.roof;
    ctx.beginPath();
    ctx.moveTo(cx - gateHalf - 44, baseY - 94);
    ctx.quadraticCurveTo(cx - gateHalf, baseY - 108, cx - gateHalf + 16, baseY - 122);
    ctx.lineTo(cx + gateHalf - 16, baseY - 122);
    ctx.quadraticCurveTo(cx + gateHalf, baseY - 108, cx + gateHalf + 44, baseY - 94);
    ctx.quadraticCurveTo(cx, baseY - 86, cx - gateHalf - 44, baseY - 94);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(cx - gateHalf - 16, baseY - 124);
    ctx.quadraticCurveTo(cx - gateHalf * 0.55, baseY - 140, cx - 54, baseY - 158);
    ctx.lineTo(cx + 54, baseY - 158);
    ctx.quadraticCurveTo(cx + gateHalf * 0.55, baseY - 140, cx + gateHalf + 16, baseY - 124);
    ctx.quadraticCurveTo(cx, baseY - 118, cx - gateHalf - 16, baseY - 124);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Gold ridge ornament
    ctx.strokeStyle = pal.trim;
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.moveTo(cx - 56, baseY - 158);
    ctx.lineTo(cx + 56, baseY - 158);
    ctx.stroke();

    // Crimson & Gold Ancient Town Plaque (Biển Tên Thành!)
    ctx.fillStyle = '#2a120d';
    ctx.strokeStyle = '#f0c869';
    ctx.lineWidth = 2.2;
    ctx.fillRect(cx - 72, baseY - 114, 144, 24);
    ctx.strokeRect(cx - 72, baseY - 114, 144, 24);
    ctx.fillStyle = '#fde68a';
    ctx.font = 'bold 13px "Noto Serif", Georgia, serif';
    ctx.textAlign = 'center';
    ctx.fillText(townShortName.toUpperCase(), cx, baseY - 97);

    // 2 Hanging Glowing Red Silk Lanterns!
    const sway = Math.sin(time * 3.5 + cx) * 2;
    for (const lx of [cx - gateHalf + 18, cx + gateHalf - 18]) {
      ctx.fillStyle = '#d43228';
      ctx.strokeStyle = INK_WARM;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.ellipse(lx + sway, baseY - 72, 8, 11, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#ffe599';
      ctx.beginPath();
      ctx.arc(lx + sway, baseY - 72, 3.5, 0, Math.PI * 2);
      ctx.fill();
      if (isNight) {
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        ctx.globalAlpha = 0.65;
        ctx.drawImage(spriteBakery.getGlow('amber'), lx - 48, baseY - 120, 96, 96);
        ctx.restore();
      }
    }

    // 2 Armored Gate Guards standing sentinel on either side!
    drawGateGuard(ctx, cx - gateHalf + 18, baseY - 2, gate.style);
    drawGateGuard(ctx, cx + gateHalf - 18, baseY - 2, gate.style);
  } else {
    // East & West Side Gatehouses (spanning vertical gateway with grand roof, lanterns & 2 Gate Guards!)
    const gx = cx;
    const topPierY = cy - gateHalf;
    const botPierY = cy + gateHalf;

    // Twin Flanking Gate Piers (North & South of the East/West passage)
    ctx.fillStyle = pal.wallFace;
    ctx.fillRect(gx - 22, topPierY - 44, 44, 52);
    ctx.strokeRect(gx - 22, topPierY - 44, 44, 52);
    ctx.fillRect(gx - 22, botPierY - 44, 44, 52);
    ctx.strokeRect(gx - 22, botPierY - 44, 44, 52);

    // Overhead Roofed Gatehouse Bridge spanning the East/West arch!
    ctx.fillStyle = pal.roof;
    ctx.beginPath();
    ctx.moveTo(gx - 34, topPierY - 48);
    ctx.lineTo(gx + 34, topPierY - 48);
    ctx.lineTo(gx + 38, botPierY - 34);
    ctx.lineTo(gx - 38, botPierY - 34);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.strokeStyle = pal.trim;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(gx, topPierY - 46);
    ctx.lineTo(gx, botPierY - 36);
    ctx.stroke();

    // Glowing Red Lanterns & 2 Sentinel Gate Guards!
    for (const ly of [topPierY + 14, botPierY - 14]) {
      ctx.fillStyle = '#d43228';
      ctx.strokeStyle = INK_WARM;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.ellipse(gx, ly - 44, 7, 9, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      if (isNight) {
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        ctx.globalAlpha = 0.6;
        ctx.drawImage(spriteBakery.getGlow('amber'), gx - 42, ly - 86, 84, 84);
        ctx.restore();
      }
    }
    drawGateGuard(ctx, gx + (dir === 'east' ? 24 : -24), topPierY + 18, gate.style);
    drawGateGuard(ctx, gx + (dir === 'east' ? 24 : -24), botPierY - 10, gate.style);
  }
  ctx.restore();
}


function drawTownShopBuilding(ctx: CanvasRenderingContext2D, shop: TownShopBuilding, isNight: boolean, time: number) {
  const pal = TOWN_ARCH_PALETTE[shop.style];
  const { x, y, kind, label } = shop;
  ctx.save();
  ctx.translate(x, y);
  ctx.strokeStyle = INK_WARM;
  ctx.lineWidth = 2;

  // 45° Southeast Cast Shadow
  ctx.fillStyle = 'rgba(20, 13, 10, 0.36)';
  ctx.beginPath();
  ctx.moveTo(-76, -2);
  ctx.lineTo(76, -2);
  ctx.lineTo(96, 22);
  ctx.lineTo(-56, 22);
  ctx.closePath();
  ctx.fill();

  // Carved Stone Plinth & Entry Steps
  ctx.fillStyle = '#8b8375';
  ctx.fillRect(-76, -22, 152, 22);
  ctx.strokeRect(-76, -22, 152, 22);
  ctx.fillStyle = '#aca494';
  ctx.fillRect(-24, -8, 48, 12);
  ctx.strokeRect(-24, -8, 48, 12);

  // Main 2.5D Walls + Shaded Right Face
  ctx.fillStyle = pal.plaster;
  ctx.fillRect(-68, -74, 136, 52);
  ctx.fillStyle = shadeHex(pal.plaster, -24);
  ctx.fillRect(38, -74, 30, 52);
  ctx.strokeRect(-68, -74, 136, 52);

  // Vermilion Timber Columns
  ctx.fillStyle = pal.timber;
  for (const px of [-66, -26, 20, 60]) {
    ctx.fillRect(px, -74, 7, 52);
    ctx.strokeRect(px, -74, 7, 52);
  }

  // Open Shop Doorway & Warm Glowing Lattice Windows
  ctx.fillStyle = '#2d1c14';
  ctx.fillRect(-16, -60, 32, 38);
  ctx.strokeRect(-16, -60, 32, 38);
  ctx.fillStyle = isNight ? '#ffd470' : '#ebc06c';
  for (const wx of [-54, 33]) {
    ctx.fillRect(wx, -62, 20, 22);
    ctx.strokeRect(wx, -62, 20, 22);
    ctx.strokeStyle = '#63341f';
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.moveTo(wx + 10, -62);
    ctx.lineTo(wx + 10, -40);
    ctx.moveTo(wx, -51);
    ctx.lineTo(wx + 20, -51);
    ctx.stroke();
    ctx.strokeStyle = INK_WARM;
    ctx.lineWidth = 2;
  }

  // Roof Architecture (Hotan Turquoise Dome vs Classic Multi-Tier Upturned Wuxia Roof!)
  if (shop.style === 'hotan') {
    ctx.fillStyle = pal.roof;
    ctx.fillRect(-76, -84, 152, 12);
    ctx.strokeRect(-76, -84, 152, 12);
    ctx.beginPath();
    ctx.moveTo(-48, -84);
    ctx.quadraticCurveTo(-48, -124, 0, -144);
    ctx.quadraticCurveTo(48, -124, 48, -84);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = pal.roofLight;
    ctx.beginPath();
    ctx.ellipse(-12, -108, 12, 20, -0.2, 0, Math.PI * 2);
    ctx.fill();
  } else {
    // Tier 1 Curved Glazed Roof
    ctx.fillStyle = pal.roof;
    ctx.beginPath();
    ctx.moveTo(-92, -68);
    ctx.quadraticCurveTo(-68, -78, -54, -100);
    ctx.lineTo(54, -100);
    ctx.quadraticCurveTo(68, -78, 92, -68);
    ctx.quadraticCurveTo(0, -60, -92, -68);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    // Tier 2 Upper Curved Roof
    ctx.beginPath();
    ctx.moveTo(-62, -98);
    ctx.quadraticCurveTo(-40, -108, -26, -130);
    ctx.lineTo(26, -130);
    ctx.quadraticCurveTo(40, -108, 62, -98);
    ctx.quadraticCurveTo(0, -92, -62, -98);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    // Golden Ridge
    ctx.strokeStyle = pal.trim;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(-28, -130);
    ctx.lineTo(28, -130);
    ctx.stroke();
  }

  // Hanging Wooden Shop Signboard (Biển hiệu tiệm!)
  ctx.fillStyle = '#29150f';
  ctx.strokeStyle = pal.trim;
  ctx.lineWidth = 1.6;
  ctx.fillRect(-46, -84, 92, 16);
  ctx.strokeRect(-46, -84, 92, 16);
  ctx.fillStyle = '#fde68a';
  ctx.font = 'bold 9.5px "Noto Serif", Georgia, serif';
  ctx.textAlign = 'center';
  ctx.fillText(label.toUpperCase(), 0, -73);

  // Bespoke Front-Porch Shop Props for EVERY NPC Shop Role!
  ctx.strokeStyle = INK_WARM;
  ctx.lineWidth = 1.6;
  if (kind === 'weapon_forge') {
    // Wooden Weapon Rack with 3 gleaming swords + Glowing Blacksmith Anvil!
    ctx.strokeStyle = '#5c3720';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(-72, -2);
    ctx.lineTo(-72, -32);
    ctx.lineTo(-48, -32);
    ctx.lineTo(-48, -2);
    ctx.stroke();
    ctx.strokeStyle = '#e2e8f0';
    ctx.lineWidth = 2;
    for (const sx of [-66, -60, -54]) {
      ctx.beginPath();
      ctx.moveTo(sx, -6);
      ctx.lineTo(sx, -40);
      ctx.stroke();
    }
    // Blacksmith Anvil & Forge Fire
    ctx.fillStyle = '#3f3f46';
    ctx.fillRect(46, -12, 22, 10);
    ctx.strokeRect(46, -12, 22, 10);
    ctx.fillStyle = '#f97316';
    ctx.beginPath();
    ctx.arc(57, -18, 5 + Math.sin(time * 12) * 1.2, 0, Math.PI * 2);
    ctx.fill();
  } else if (kind === 'armor_shop') {
    // Armor Mannequin Stand + Painted Shield on porch!
    ctx.fillStyle = '#5c3720';
    ctx.fillRect(-62, -32, 4, 30);
    ctx.fillStyle = '#94a3b8';
    ctx.fillRect(-69, -30, 18, 16);
    ctx.strokeRect(-69, -30, 18, 16);
    ctx.fillStyle = '#d97706';
    ctx.beginPath();
    ctx.arc(56, -14, 10, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  } else if (kind === 'potion_house') {
    // Hanging Golden Medicine Gourds (Hồ lô) & Herb Jars!
    ctx.fillStyle = '#e5a93c';
    for (const gx of [-58, 58]) {
      ctx.beginPath();
      ctx.arc(gx, -56, 4.5, 0, Math.PI * 2);
      ctx.arc(gx, -48, 6.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
    ctx.fillStyle = '#dc2626';
    ctx.fillRect(-66, -14, 9, 12);
    ctx.fillStyle = '#2563eb';
    ctx.fillRect(-54, -14, 9, 12);
  } else if (kind === 'grocery_market') {
    // Colorful Silk Market Stall + Ceramic Jars + Wooden Crates!
    ctx.fillStyle = '#b45309';
    ctx.fillRect(-70, -16, 22, 16);
    ctx.strokeRect(-70, -16, 22, 16);
    ctx.fillStyle = '#0d9488';
    ctx.fillRect(46, -14, 22, 14);
    ctx.strokeRect(46, -14, 22, 14);
    ctx.fillStyle = '#d97706';
    ctx.beginPath();
    ctx.ellipse(57, -20, 8, 6, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  } else if (kind === 'warehouse') {
    // Stacked Iron-Bound Treasure Chests!
    ctx.fillStyle = '#78350f';
    ctx.fillRect(-68, -16, 24, 15);
    ctx.strokeRect(-68, -16, 24, 15);
    ctx.fillStyle = '#fbbf24';
    ctx.fillRect(-68, -10, 24, 3);
    ctx.fillStyle = '#78350f';
    ctx.fillRect(46, -16, 24, 15);
    ctx.strokeRect(46, -16, 24, 15);
  } else if (kind === 'martial_hall') {
    // Twin Carved Stone Lions flanking dojo entrance!
    ctx.fillStyle = '#9ca3af';
    for (const lx of [-54, 54]) {
      ctx.beginPath();
      ctx.roundRect(lx - 8, -18, 16, 18, 4);
      ctx.fill();
      ctx.stroke();
    }
  } else if (kind === 'trade_guild') {
    // Stacked Silk Cargo Bales + Caravan Gold Pennant
    ctx.fillStyle = '#e8d4a2';
    ctx.fillRect(-70, -16, 24, 14);
    ctx.strokeRect(-70, -16, 24, 14);
    ctx.fillStyle = '#dc2626';
    ctx.fillRect(-61, -16, 6, 14);
  } else if (kind === 'tavern_elder') {
    // Fluttering Red Wine Pennant (TỬU) + Hanging Red Lanterns!
    const sway = Math.sin(time * 4.5 + x) * 4;
    ctx.strokeStyle = '#5c3720';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(76, 0);
    ctx.lineTo(76, -86);
    ctx.lineTo(96, -82);
    ctx.stroke();
    ctx.fillStyle = '#c82e24';
    ctx.beginPath();
    ctx.moveTo(80, -82);
    ctx.lineTo(98 + sway * 0.5, -78);
    ctx.lineTo(94 + sway, -44);
    ctx.lineTo(78 + sway * 0.4, -48);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#fde68a';
    ctx.font = 'bold 9px "Noto Serif", serif';
    ctx.fillText('TỬU', 88 + sway * 0.5, -60);
  }

  // Hanging Red Silk Lanterns under eaves + Night Warm Glow
  for (const lx of [-78, 78]) {
    ctx.fillStyle = '#d43528';
    ctx.strokeStyle = INK_WARM;
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.ellipse(lx, -58, 5.5, 7.5, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#ffe599';
    ctx.beginPath();
    ctx.arc(lx, -58, 2.2, 0, Math.PI * 2);
    ctx.fill();
  }
  if (isNight) {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = 0.52;
    ctx.drawImage(spriteBakery.getGlow('amber'), -64, -104, 128, 128);
    ctx.restore();
  }
  ctx.restore();
}


function drawProp(ctx: CanvasRenderingContext2D, prop: WorldProp, isNight: boolean, time: number) {
  const img = spriteBakery.getProp(prop.kind);
  ctx.drawImage(img, prop.x - img.width / 2, prop.y - img.height + 24);

  if (prop.hasLanternGlow) {
    const pulse = 1 + Math.sin(time * 5 + prop.x) * 0.08;
    const radius = (isNight ? 135 : 64) * pulse;
    const glow = spriteBakery.getGlow(prop.hasLanternGlow);
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = isNight ? 0.78 : 0.35;
    ctx.drawImage(glow, prop.x - radius + 12, prop.y - img.height + 68 - radius, radius * 2, radius * 2);
    ctx.restore();
  }
}

function drawNpc(ctx: CanvasRenderingContext2D, npc: NpcDef, time: number) {
  const custom = assetLoader.getSprite(`npc_${npc.id}`);
  if (custom) {
    ctx.drawImage(custom, npc.x - 28, npc.y - 46, 56, 56);
  } else if (npc.role === 'teleport') {
    // Rotating ancient blue talisman portal (pre-baked glow + rune)
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const glow = spriteBakery.getGlow('cold');
    const r = 56 + Math.sin(time * 3.5) * 4;
    ctx.drawImage(glow, npc.x - r, npc.y - r, r * 2, r * 2);
    ctx.restore();

    ctx.save();
    ctx.translate(npc.x, npc.y);
    ctx.rotate(time * 0.8);
    ctx.drawImage(spriteBakery.getRune('champion'), -38, -38, 76, 76);
    ctx.restore();
  } else {
    // 2.5D JX1 Wuxia NPC (Non-chibi heroic proportions + 3-tone robe shading + 45° shadow)
    ctx.drawImage(spriteBakery.getGlow('shadow'), npc.x - 18, npc.y + 8, 40, 16);
    const robeLight = shadeHex(npc.color, 26);
    const robeDark = shadeHex(npc.color, -28);
    // Boots
    ctx.fillStyle = '#2d1f17';
    ctx.fillRect(npc.x - 6, npc.y + 11, 5, 6);
    ctx.fillRect(npc.x + 1, npc.y + 11, 5, 6);
    // Flowing layered scholar/merchant robe (1:3.6 proportion)
    ctx.fillStyle = npc.color;
    ctx.strokeStyle = INK_WARM;
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(npc.x - 11, npc.y - 12);
    ctx.lineTo(npc.x + 11, npc.y - 12);
    ctx.lineTo(npc.x + 13, npc.y + 13);
    ctx.quadraticCurveTo(npc.x, npc.y + 16, npc.x - 13, npc.y + 13);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = robeLight;
    ctx.beginPath();
    ctx.moveTo(npc.x - 10, npc.y - 11);
    ctx.lineTo(npc.x - 1, npc.y - 11);
    ctx.lineTo(npc.x - 2, npc.y + 12);
    ctx.lineTo(npc.x - 11, npc.y + 12);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = robeDark;
    ctx.beginPath();
    ctx.moveTo(npc.x + 5, npc.y - 11);
    ctx.lineTo(npc.x + 10, npc.y - 11);
    ctx.lineTo(npc.x + 12, npc.y + 12);
    ctx.lineTo(npc.x + 6, npc.y + 12);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    // Jade-gold waist belt & crossed lapel
    ctx.fillStyle = '#e5be63';
    ctx.fillRect(npc.x - 10, npc.y - 1, 20, 3.6);
    ctx.strokeRect(npc.x - 10, npc.y - 1, 20, 3.6);
    ctx.strokeStyle = '#f5dfb0';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(npc.x - 4, npc.y - 12);
    ctx.lineTo(npc.x + 1, npc.y - 4);
    ctx.lineTo(npc.x + 5, npc.y - 12);
    ctx.stroke();
    // Crisp smaller oval head (non-chibi)
    ctx.fillStyle = '#f2cfa9';
    ctx.strokeStyle = INK_WARM;
    ctx.lineWidth = 1.7;
    ctx.beginPath();
    ctx.ellipse(npc.x, npc.y - 21, 6.4, 7.2, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    // Ancient scholar/merchant hat
    ctx.fillStyle = '#2d1e17';
    ctx.beginPath();
    ctx.ellipse(npc.x, npc.y - 26.5, 11.5, 3.4, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillRect(npc.x - 5.5, npc.y - 32, 11, 6);
    ctx.strokeRect(npc.x - 5.5, npc.y - 32, 11, 6);
  }

  ctx.font = '700 12px "Noto Serif", Georgia, serif';
  ctx.textAlign = 'center';
  ctx.fillStyle = INK_WARM;
  ctx.fillText(npc.name, npc.x + 1, npc.y - 36);
  ctx.fillStyle = '#fae19c';
  ctx.fillText(npc.name, npc.x, npc.y - 37);

  ctx.font = '10px "Be Vietnam Pro", Segoe UI, sans-serif';
  ctx.fillStyle = '#d6cab6';
  ctx.fillText(`[${npc.title}]`, npc.x, npc.y - 49);
}

function drawMonster(
  ctx: CanvasRenderingContext2D,
  m: MonsterEntity,
  isSelected: boolean,
  isHovered: boolean,
  time: number
) {
  const gCfg = MONSTER_GRADE_CONFIG[m.grade];
  const r = m.radius;

  // Grounded contact shadow
  ctx.drawImage(spriteBakery.getGlow('shadow'), m.x - r * 1.2, m.y + r * 0.25, r * 2.4, r * 1.0);

  // Ancient rotating Wuxia Rune Ring underfoot for Champion / Giant / Party / Unique!
  if (m.grade !== 'general') {
    const runeKey: RuneKey = m.isUnique
      ? 'unique'
      : m.grade === 'giant' || m.grade === 'giant_party'
      ? 'giant'
      : m.grade === 'party'
      ? 'party'
      : 'champion';
    ctx.save();
    ctx.translate(m.x, m.y + r * 0.52);
    ctx.scale(1, 0.45);
    ctx.rotate(time * (m.isUnique ? 0.9 : 0.55));
    const runeSize = r * 2.85;
    ctx.drawImage(spriteBakery.getRune(runeKey), -runeSize / 2, -runeSize / 2, runeSize, runeSize);
    ctx.restore();
  }

  // Hover highlight ellipse (subtle golden-orange ring when pointing mouse at monster)
  if (isHovered && !isSelected) {
    ctx.strokeStyle = 'rgba(251, 191, 36, 0.85)';
    ctx.lineWidth = 2.1;
    ctx.beginPath();
    ctx.ellipse(m.x, m.y + r * 0.55, r * 1.28, r * 0.53, 0, 0, Math.PI * 2);
    ctx.stroke();
  }

  // Target selection ellipse
  if (isSelected) {
    ctx.strokeStyle = '#e85b48';
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.ellipse(m.x, m.y + r * 0.55, r * 1.32, r * 0.56, 0, 0, Math.PI * 2);
    ctx.stroke();
  }

  const customSprite = assetLoader.getSprite(m.isUnique ? `boss_${m.templateId}` : `monster_${m.templateId}`);
  const bob = Math.sin(m.animTime * 5.2) * 2.4;
  const isFrozen = m.statuses.some((s) => s.type === 'freeze' || s.type === 'petrify');
  const isKnockdown = m.statuses.some((s) => s.type === 'knockdown');

  ctx.save();
  ctx.translate(m.x, m.y + bob);
  if (isKnockdown) ctx.rotate(Math.PI * 0.42);
  if (Math.cos(m.facing) < -0.15) ctx.scale(-1, 1);

  if (customSprite) {
    ctx.drawImage(customSprite, -r * 1.35, -r * 1.35, r * 2.7, r * 2.7);
  } else if (m.isFortressTarget) {
    ctx.fillStyle = m.isFortressTarget === 'heart' ? '#b8372e' : '#73685c';
    ctx.strokeStyle = INK_WARM;
    ctx.lineWidth = 3;
    ctx.fillRect(-r, -r, r * 2, r * 2);
    ctx.strokeRect(-r, -r, r * 2, r * 2);
    ctx.strokeStyle = '#e8c166';
    ctx.lineWidth = 2;
    ctx.strokeRect(-r + 6, -r + 6, r * 2 - 12, r * 2 - 12);
  } else if (m.isChest) {
    ctx.fillStyle = '#9e6228';
    ctx.strokeStyle = INK_WARM;
    ctx.lineWidth = 2.5;
    ctx.fillRect(-r, -r * 0.72, r * 2, r * 1.44);
    ctx.strokeRect(-r, -r * 0.72, r * 2, r * 1.44);
    ctx.fillStyle = '#e8be5a';
    ctx.fillRect(-r, -4, r * 2, 7);
  } else {
    const baked = spriteBakery.getMonsterSprite(m.templateId, m.shape, m.color, m.accentColor, m.isUnique);
    const drawDim = r * 2.65;
    ctx.drawImage(baked, -drawDim / 2, -drawDim / 2 - 4, drawDim, drawDim);
  }

  // Hit flash overlay (pre-baked bright glow)
  if (m.hitFlash > 0) {
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = 0.6;
    ctx.drawImage(spriteBakery.getGlow('silver'), -r * 1.2, -r * 1.2, r * 2.4, r * 2.4);
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
  }

  // Painted Translucent Hexagonal Ice Crystal Block for Frozen Monsters!
  if (isFrozen) {
    ctx.fillStyle = 'rgba(116, 206, 238, 0.48)';
    ctx.strokeStyle = '#e8faff';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(0, -r * 1.25);
    ctx.lineTo(r * 0.95, -r * 0.45);
    ctx.lineTo(r * 0.82, r * 0.85);
    ctx.lineTo(0, r * 1.05);
    ctx.lineTo(-r * 0.82, r * 0.85);
    ctx.lineTo(-r * 0.95, -r * 0.45);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    // Facet specular highlight line
    ctx.strokeStyle = 'rgba(255,255,255,0.65)';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(-r * 0.35, -r * 0.75);
    ctx.lineTo(r * 0.25, r * 0.35);
    ctx.stroke();
  }
  ctx.restore();

  // Persistent Status Visuals above/on Monster (Stars on Knockdown/Stun, Flames on Burn, 4 Ancient Debuff Seal Glyphs!)
  const isBurning = m.statuses.some((s) => s.type === 'burn');
  if (isBurning) {
    const fl = Math.sin(time * 16 + m.x) * 4;
    ctx.fillStyle = '#f97316';
    ctx.beginPath();
    ctx.moveTo(m.x - 8, m.y + 4);
    ctx.quadraticCurveTo(m.x, m.y - 20 + fl, m.x + 8, m.y + 4);
    ctx.fill();
    ctx.fillStyle = '#fef08a';
    ctx.beginPath();
    ctx.moveTo(m.x - 4, m.y + 4);
    ctx.quadraticCurveTo(m.x, m.y - 10 + fl, m.x + 4, m.y + 4);
    ctx.fill();
  }

  if (m.statuses.some((s) => s.type === 'sleep')) {
    const bob = Math.sin(time * 3.2) * 3;
    ctx.fillStyle = '#d8b4fe';
    ctx.font = 'bold 12px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('Zzz', m.x + 12, m.y - r - 10 + bob);
  }

  if (isKnockdown || m.statuses.some((s) => s.type === 'stun')) {
    for (let k = 0; k < 3; k++) {
      const a = time * 5.5 + (k * Math.PI * 2) / 3;
      const sx = m.x + Math.cos(a) * 18;
      const sy = m.y - r - 6 + Math.sin(a) * 6;
      ctx.fillStyle = '#fde047';
      ctx.font = 'bold 11px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('★', sx, sy);
    }
  }

  // Ancient Chinese Seal Talisman hovering above debuffed monster (Force 4 Debuffs!)
  let debuffIdx = 0;
  for (let s = 0; s < m.statuses.length; s++) {
    const st = m.statuses[s].type;
    let glyph = '';
    let col = '';
    if (st === 'weaken_atk') { glyph = '虛'; col = '#cbd5e1'; }
    else if (st === 'weaken_def') { glyph = '破'; col = '#f87171'; }
    else if (st === 'weaken_hp') { glyph = '衰'; col = '#d8b4fe'; }
    else if (st === 'slow_all') { glyph = '滯'; col = '#a3e635'; }
    if (!glyph) continue;
    const gx = m.x + (debuffIdx - 0.5) * 20;
    const gy = m.y - r - 38 + Math.sin(time * 4 + debuffIdx) * 3;
    ctx.strokeStyle = col;
    ctx.fillStyle = 'rgba(20, 12, 16, 0.78)';
    ctx.lineWidth = 1.5;
    ctx.fillRect(gx - 8, gy - 11, 16, 16);
    ctx.strokeRect(gx - 8, gy - 11, 16, 16);
    ctx.fillStyle = col;
    ctx.font = 'bold 11px "Noto Serif", serif';
    ctx.textAlign = 'center';
    ctx.fillText(glyph, gx, gy + 1);
    debuffIdx++;
  }

  // Hand-painted HP bar & Name
  const hpW = Math.max(42, r * 2.2);
  const hpPct = Math.max(0, m.hp / m.maxHp);
  ctx.fillStyle = 'rgba(28, 19, 14, 0.85)';
  ctx.fillRect(m.x - hpW / 2, m.y - r - 18, hpW, 6);
  ctx.fillStyle = m.isUnique ? '#eab848' : m.grade === 'giant' ? '#d96334' : '#c93b34';
  ctx.fillRect(m.x - hpW / 2 + 1, m.y - r - 17, (hpW - 2) * hpPct, 4);

  const badge = gCfg.shortBadge ? `${gCfg.shortBadge} ` : '';
  ctx.font = m.isUnique ? '700 12px "Noto Serif", Georgia, serif' : '600 11px "Be Vietnam Pro", Segoe UI, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillStyle = INK_WARM;
  ctx.fillText(`${badge}${m.name} (Lv.${m.level})`, m.x + 1, m.y - r - 23);
  ctx.fillStyle = gCfg.color;
  ctx.fillText(`${badge}${m.name} (Lv.${m.level})`, m.x, m.y - r - 24);
}

function drawAlly(ctx: CanvasRenderingContext2D, a: AllyEntity, time: number) {
  ctx.drawImage(spriteBakery.getGlow('shadow'), a.x - 16, a.y + 4, 32, 14);
  const yOff = a.kind === 'hawk' ? -28 + Math.sin(time * 7.5) * 5 : Math.sin(a.animTime * 7) * 2;

  ctx.fillStyle = a.color;
  ctx.strokeStyle = INK_WARM;
  ctx.lineWidth = 2;
  if (a.kind === 'hawk') {
    const flap = Math.sin(time * 12) * 7;
    ctx.beginPath();
    ctx.moveTo(a.x, a.y + yOff - 6);
    ctx.lineTo(a.x + 18, a.y + yOff - flap);
    ctx.lineTo(a.x, a.y + yOff + 6);
    ctx.lineTo(a.x - 18, a.y + yOff - flap);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  } else {
    ctx.beginPath();
    ctx.arc(a.x, a.y + yOff, a.kind === 'grab_pet' ? 9 : 13, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }

  ctx.font = '600 10px "Be Vietnam Pro", Segoe UI, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillStyle = INK_WARM;
  ctx.fillText(a.name, a.x + 1, a.y + yOff - 16);
  ctx.fillStyle = '#c8f0c8';
  ctx.fillText(a.name, a.x, a.y + yOff - 17);
}

function drawCaravan(ctx: CanvasRenderingContext2D, caravan: ActiveCaravan) {
  ctx.drawImage(spriteBakery.getGlow('shadow'), caravan.x - 32, caravan.y + 8, 64, 24);
  ctx.fillStyle = '#a86b32';
  ctx.strokeStyle = INK_WARM;
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.roundRect(caravan.x - 24, caravan.y - 16, 48, 28, 9);
  ctx.fill();
  ctx.stroke();

  // Silk cargo bales tied with gold cord
  ctx.fillStyle = '#e8d4a2';
  ctx.fillRect(caravan.x - 16, caravan.y - 26, 32, 14);
  ctx.strokeRect(caravan.x - 16, caravan.y - 26, 32, 14);
  ctx.fillStyle = '#b8372e';
  ctx.fillRect(caravan.x - 4, caravan.y - 26, 8, 14);

  const hpPct = Math.max(0, caravan.hp / caravan.maxHp);
  ctx.fillStyle = 'rgba(28,19,14,0.85)';
  ctx.fillRect(caravan.x - 30, caravan.y - 40, 60, 6);
  ctx.fillStyle = '#eab848';
  ctx.fillRect(caravan.x - 29, caravan.y - 39, 58 * hpPct, 4);
  ctx.font = '700 11px "Noto Serif", Georgia, serif';
  ctx.textAlign = 'center';
  ctx.fillStyle = '#fae19c';
  ctx.fillText(`Đoàn Hàng ${caravan.stars}★`, caravan.x, caravan.y - 45);
}

// ==================== DEGREE PALETTE & HAND-PAINTED WEAPON/SHIELD HELPERS ====================
function getDegreeArmorPalette(degree: number, armorClass: 'none' | 'armor' | 'protector' | 'garment') {
  if (armorClass === 'none') {
    return { main: '#cbb89d', secondary: '#9a8468', trim: '#b89b6a', metal: '#94a3b8' };
  }
  if (armorClass === 'armor') {
    if (degree >= 10) return { main: '#29242e', secondary: '#4a3d52', trim: '#f5b82e', metal: '#fde68a' };
    if (degree >= 7) return { main: '#7a2525', secondary: '#9b3832', trim: '#f0c76e', metal: '#e2e8f0' };
    if (degree >= 4) return { main: '#334e6e', secondary: '#4d6f96', trim: '#d9a94e', metal: '#bae6fd' };
    return { main: '#5b6673', secondary: '#7b8794', trim: '#c79e54', metal: '#cbd5e1' };
  }
  if (armorClass === 'protector') {
    if (degree >= 10) return { main: '#1e3a4c', secondary: '#2c5a6e', trim: '#fbbf24', metal: '#f8fafc' };
    if (degree >= 7) return { main: '#5e2934', secondary: '#823948', trim: '#eab848', metal: '#fde68a' };
    if (degree >= 4) return { main: '#24665e', secondary: '#34877c', trim: '#e2b963', metal: '#a7f3d0' };
    return { main: '#6b4f35', secondary: '#8a6847', trim: '#d4ab62', metal: '#cbd5e1' };
  }
  // garment
  if (degree >= 10) return { main: '#3b1c5a', secondary: '#632c8c', trim: '#fde047', metal: '#f5d0fe' };
  if (degree >= 7) return { main: '#7c1d3d', secondary: '#a62c54', trim: '#fcd34d', metal: '#fbcfe8' };
  if (degree >= 4) return { main: '#254a7a', secondary: '#3668a6', trim: '#e8c468', metal: '#bae6fd' };
  return { main: '#5b4372', secondary: '#775a94', trim: '#d8ba74', metal: '#e2e8f0' };
}

function getWeaponMetalColor(degree: number, activeImbue: PlayerState['activeImbue']): { blade: string; guard: string; shaft: string } {
  if (activeImbue === 'fire') return { blade: '#ff8a3d', guard: '#fbbf24', shaft: '#6e3018' };
  if (activeImbue === 'cold') return { blade: '#9be7ff', guard: '#bae6fd', shaft: '#2d4c63' };
  if (activeImbue === 'lightning') return { blade: '#e5b8ff', guard: '#f0abfc', shaft: '#402659' };
  if (degree >= 10) return { blade: '#fef08a', guard: '#f59e0b', shaft: '#3d241c' };
  if (degree >= 7) return { blade: '#f1f5f9', guard: '#e06c3c', shaft: '#52281c' };
  if (degree >= 4) return { blade: '#dbeafe', guard: '#d9a441', shaft: '#5e3b20' };
  return { blade: '#e2ddd2', guard: '#b58d46', shaft: '#6e4a2b' };
}

function drawHeroShield(
  ctx: CanvasRenderingContext2D,
  sx: number,
  sy: number,
  degree: number,
  plus: number,
  trimGold: string
) {
  const glow = getWeaponGlowStyle(plus);
  if (glow) {
    const gKey: GlowKey =
      plus >= 11 ? 'fire' : plus >= 9 ? 'cold' : plus >= 7 ? 'gold' : plus >= 5 ? 'violet' : 'silver';
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = 0.65;
    ctx.drawImage(spriteBakery.getGlow(gKey), sx - 18, sy - 18, 36, 36);
    ctx.restore();
  }

  const faceCol = degree >= 10 ? '#31233d' : degree >= 7 ? '#7a2525' : degree >= 4 ? '#2b4d6e' : '#6f7c8a';
  ctx.save();
  ctx.translate(sx, sy);
  // Hexagonal antique shield silhouette
  ctx.fillStyle = faceCol;
  ctx.strokeStyle = INK_WARM;
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.moveTo(0, -10.5);
  ctx.lineTo(8.5, -5.5);
  ctx.lineTo(8.5, 4.5);
  ctx.lineTo(0, 11);
  ctx.lineTo(-8.5, 4.5);
  ctx.lineTo(-8.5, -5.5);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Golden inner rim & central boss
  ctx.strokeStyle = trimGold;
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(0, -7.8);
  ctx.lineTo(6, -4);
  ctx.lineTo(6, 3.2);
  ctx.lineTo(0, 8);
  ctx.lineTo(-6, 3.2);
  ctx.lineTo(-6, -4);
  ctx.closePath();
  ctx.stroke();

  ctx.fillStyle = '#fde68a';
  ctx.beginPath();
  ctx.arc(0, 0, 2.7, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}


interface CastWeaponPose {
  handX?: number;
  handY?: number;
  angle?: number;
  bowDrawPull?: number;
  arrowColor?: string;
  bladeCharge?: number; // 0..1 extra glowing aura on blade
  spinBlur?: number; // 0..1 motion blur rings around spinning polearm
  tuckSide?: boolean;
}

function drawHeroWeapon(
  ctx: CanvasRenderingContext2D,
  player: PlayerState,
  facing: number,
  attackAnim: number,
  time: number,
  castPose?: CastWeaponPose
) {
  const weapon = player.equipment.weapon;
  if (!weapon) return; // Barehanded when unequipped!
  const wt = weapon.weaponType || 'sword';
  const degree = weapon.degree || 1;
  const plus = weapon.plus || 0;
  const glow = getWeaponGlowStyle(plus);
  const { blade, guard, shaft } = getWeaponMetalColor(degree, player.activeImbue);

  const isBowType = wt === 'bow' || wt === 'crossbow';
  const swingOff = !isBowType && attackAnim > 0 ? Math.sin(attackAnim * Math.PI) * 1.45 : 0;
  const wAngle =
    castPose?.angle !== undefined
      ? castPose.angle
      : castPose?.tuckSide
      ? facing + 1.15
      : facing - 0.35 + swingOff;
  const handX =
    castPose?.handX !== undefined
      ? castPose.handX
      : castPose?.tuckSide
      ? -Math.cos(facing) * 10
      : Math.cos(facing + 0.55) * 12;
  const handY =
    castPose?.handY !== undefined
      ? castPose.handY
      : castPose?.tuckSide
      ? 2
      : Math.sin(facing + 0.55) * 8;

  // Helper to paint 6-TIER BLADE-HUGGING WEAPON GLOW (+3..+15) + ELEMENTAL IMBUE (ZERO shadowBlur!)
  const paintGlowAndImbue = (gx: number, gy: number, len = 26) => {
    if (glow && plus >= 3) {
      const halfLen = Math.max(12, len * 0.55);
      const pulse = 0.88 + Math.sin(time * 9) * 0.12;
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';

      if (plus >= 13) {
        // +13..+15: Mythic Platinum-Rainbow Shifting Aura + Prismatic Stars!
        const hue = (time * 180) % 360;
        const cycleKeys: GlowKey[] = ['electric', 'amethyst', 'gold', 'crimson', 'jade'];
        const g1 = cycleKeys[Math.floor(time * 3.5) % cycleKeys.length];
        const g2 = cycleKeys[(Math.floor(time * 3.5) + 1) % cycleKeys.length];
        ctx.globalAlpha = 0.78 * pulse;
        ctx.drawImage(spriteBakery.getGlow(g1), gx - halfLen - 8, gy - 19, halfLen * 2 + 16, 38);
        ctx.globalAlpha = 0.65 * pulse;
        ctx.drawImage(spriteBakery.getGlow(g2), gx - halfLen, gy - 14, halfLen * 2, 28);
        ctx.globalAlpha = 0.9;
        ctx.drawImage(spriteBakery.getGlow('silver'), gx - halfLen * 0.8, gy - 11, halfLen * 1.6, 22);
        // Prismatic blade ribbon sheen
        ctx.strokeStyle = `hsla(${hue}, 95%, 72%, 0.88)`;
        ctx.lineWidth = 4.2;
        ctx.beginPath();
        ctx.moveTo(gx - halfLen * 0.75, gy);
        ctx.lineTo(gx + halfLen * 0.85, gy);
        ctx.stroke();
        // Orbiting rainbow star glints
        for (let k = 0; k < 3; k++) {
          const sx = gx - halfLen * 0.6 + ((time * 34 + k * 14) % (halfLen * 1.4));
          const sy = gy + Math.sin(time * 11 + k * 2.1) * 6;
          ctx.fillStyle = `hsl(${(hue + k * 90) % 360}, 100%, 82%)`;
          ctx.beginPath();
          ctx.arc(sx, sy, 2.3, 0, Math.PI * 2);
          ctx.fill();
        }
      } else if (plus >= 11) {
        // +11..+12: Blazing Crimson Flame Aura + Animated Fire Tongues licking blade!
        ctx.globalAlpha = 0.85 * pulse;
        ctx.drawImage(spriteBakery.getGlow('crimson'), gx - halfLen - 6, gy - 18, halfLen * 2 + 12, 36);
        ctx.globalAlpha = 0.72 * pulse;
        ctx.drawImage(spriteBakery.getGlow('fire'), gx - halfLen * 0.7, gy - 13, halfLen * 1.4, 26);
        for (let k = 0; k < 4; k++) {
          const fx = gx - halfLen * 0.6 + k * (halfLen * 0.42);
          const fl = Math.sin(time * 19 + k * 1.8) * 5;
          ctx.fillStyle = 'rgba(239, 68, 68, 0.85)';
          ctx.beginPath();
          ctx.moveTo(fx - 4, gy + 2);
          ctx.quadraticCurveTo(fx + fl * 0.4, gy - 9 - Math.abs(fl), fx + 4, gy + 2);
          ctx.fill();
          ctx.fillStyle = 'rgba(254, 240, 138, 0.9)';
          ctx.beginPath();
          ctx.arc(fx, gy, 2.2, 0, Math.PI * 2);
          ctx.fill();
        }
      } else if (plus >= 9) {
        // +9..+10: Electric Blue Aura + Crackling Lightning Arcs along blade!
        ctx.globalAlpha = 0.84 * pulse;
        ctx.drawImage(spriteBakery.getGlow('electric'), gx - halfLen - 5, gy - 17, halfLen * 2 + 10, 34);
        ctx.strokeStyle = '#bae6fd';
        ctx.lineWidth = 2.0;
        ctx.beginPath();
        ctx.moveTo(gx - halfLen * 0.7, gy);
        for (let s = 1; s <= 4; s++) {
          const lx = gx - halfLen * 0.7 + (halfLen * 1.4 * s) / 4;
          const ly = gy + Math.sin(time * 32 + s * 3.7) * 5.5;
          ctx.lineTo(lx, ly);
        }
        ctx.stroke();
      } else if (plus >= 7) {
        // +7..+8: Majestic Golden Aura + Golden Twinkle Glints!
        ctx.globalAlpha = 0.82 * pulse;
        ctx.drawImage(spriteBakery.getGlow('gold'), gx - halfLen - 4, gy - 16, halfLen * 2 + 8, 32);
        ctx.fillStyle = '#fef9c3';
        for (let k = 0; k < 2; k++) {
          const sx = gx - halfLen * 0.4 + k * (halfLen * 0.85);
          const sy = gy + Math.sin(time * 10 + k * 2.6) * 4.5;
          ctx.beginPath();
          ctx.arc(sx, sy, 2.1, 0, Math.PI * 2);
          ctx.fill();
        }
      } else if (plus >= 5) {
        // +5..+6: Radiant Amethyst-Magenta Aura + Pink-Violet Sparkles!
        ctx.globalAlpha = 0.78 * pulse;
        ctx.drawImage(spriteBakery.getGlow('amethyst'), gx - halfLen - 3, gy - 15, halfLen * 2 + 6, 30);
        ctx.fillStyle = '#fbcfe8';
        const sx = gx + Math.sin(time * 8) * halfLen * 0.55;
        const sy = gy + Math.cos(time * 10) * 4;
        ctx.beginPath();
        ctx.arc(sx, sy, 2, 0, Math.PI * 2);
        ctx.fill();
      } else {
        // +3..+4: Gentle Shimmering Silver-White Sheen!
        ctx.globalAlpha = 0.62 * pulse;
        ctx.drawImage(spriteBakery.getGlow('silver'), gx - halfLen, gy - 12, halfLen * 2, 24);
        const glintX = gx - halfLen * 0.5 + ((time * 28) % halfLen);
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(glintX, gy, 1.8, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    if (player.activeImbue) {
      const imbGlow: GlowKey =
        player.activeImbue === 'fire'
          ? 'fire'
          : player.activeImbue === 'cold'
          ? 'cold'
          : player.activeImbue === 'poison'
          ? 'jade'
          : 'lightning';
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = 0.85;
      ctx.drawImage(spriteBakery.getGlow(imbGlow), gx - 24, gy - 20, 48, 40);
      ctx.restore();

      if (player.activeImbue === 'fire') {
        const flick = Math.sin(time * 20) * 3.5;
        ctx.fillStyle = '#ff6a1a';
        ctx.beginPath();
        ctx.ellipse(gx, gy, len * 0.42, 4.5 + Math.abs(flick * 0.4), 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#fff3b0';
        ctx.beginPath();
        ctx.arc(gx + len * 0.35, gy, 3.6 + Math.sin(time * 22) * 1.2, 0, Math.PI * 2);
        ctx.fill();
      } else if (player.activeImbue === 'cold') {
        ctx.fillStyle = 'rgba(186, 240, 255, 0.92)';
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 1.2;
        for (const off of [-6, 4, 12]) {
          ctx.beginPath();
          ctx.moveTo(gx + off, gy - 5);
          ctx.lineTo(gx + off + 4, gy);
          ctx.lineTo(gx + off, gy + 5);
          ctx.lineTo(gx + off - 4, gy);
          ctx.closePath();
          ctx.fill();
          ctx.stroke();
        }
      } else if (player.activeImbue === 'lightning') {
        ctx.strokeStyle = '#f5d0fe';
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.moveTo(gx - 10, gy);
        ctx.lineTo(gx, gy + (Math.random() - 0.5) * 11);
        ctx.lineTo(gx + 12, gy);
        ctx.stroke();
      } else if (player.activeImbue === 'poison') {
        ctx.fillStyle = 'rgba(74, 222, 128, 0.85)';
        for (const off of [-6, 2, 10]) {
          const drip = ((time * 18 + off * 3) % 7) - 2;
          ctx.beginPath();
          ctx.arc(gx + off, gy + drip, 2.4, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }
  };

  // Bow quiver on hero's back!
  if (wt === 'bow') {
    ctx.save();
    ctx.translate(-Math.cos(facing) * 8, -4);
    ctx.rotate(-0.35);
    ctx.fillStyle = '#6e4226';
    ctx.strokeStyle = INK_WARM;
    ctx.lineWidth = 1.8;
    ctx.fillRect(-3.5, -10, 7, 16);
    ctx.strokeRect(-3.5, -10, 7, 16);
    // Feathered arrow fletchings sticking out
    ctx.fillStyle = '#f8fafc';
    ctx.fillRect(-3, -14, 2, 4);
    ctx.fillRect(0.5, -15, 2, 5);
    ctx.fillStyle = '#dc2626';
    ctx.fillRect(-3, -12, 2, 1.5);
    ctx.fillRect(0.5, -12.5, 2, 1.5);
    ctx.restore();
  }

  // Dual Daggers draw second dagger in left hand too!
  const drawSingleDagger = (ox: number, oy: number, ang: number) => {
    ctx.save();
    ctx.translate(ox, oy);
    ctx.rotate(ang);
    paintGlowAndImbue(10, 0, 16);
    ctx.fillStyle = shaft;
    ctx.strokeStyle = INK_WARM;
    ctx.lineWidth = 1.6;
    ctx.fillRect(-4, -2, 6, 4);
    ctx.strokeRect(-4, -2, 6, 4);
    ctx.fillStyle = guard;
    ctx.fillRect(1, -4.5, 2.5, 9);
    ctx.fillStyle = blade;
    ctx.beginPath();
    ctx.moveTo(3.5, -3);
    ctx.quadraticCurveTo(13, -4, 18, 0.5);
    ctx.quadraticCurveTo(11, 3.5, 3.5, 2.5);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  };

  if (wt === 'dagger') {
    drawSingleDagger(handX, handY, wAngle);
    const lx = Math.cos(facing - 1.15) * 12;
    const ly = Math.sin(facing - 1.15) * 8;
    drawSingleDagger(lx, ly, facing + 0.45 - swingOff * 0.8);
    return;
  }

  ctx.save();
  ctx.translate(handX, handY);
  ctx.rotate(castPose?.angle !== undefined ? castPose.angle : isBowType ? facing : wAngle);

  // Polearm spinning motion-blur crescents while winding up!
  if (castPose?.spinBlur && castPose.spinBlur > 0.05) {
    const sb = castPose.spinBlur;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.strokeStyle = `rgba(248, 113, 113, ${0.32 + sb * 0.45})`;
    ctx.lineWidth = 4 + sb * 4;
    ctx.beginPath();
    ctx.arc(4, 0, 26 + sb * 6, -1.2, 1.2);
    ctx.stroke();
    ctx.strokeStyle = `rgba(254, 240, 138, ${0.28 + sb * 0.48})`;
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.arc(4, 0, 28 + sb * 5, Math.PI - 1.0, Math.PI + 1.0);
    ctx.stroke();
    ctx.restore();
  }

  // Sword Qi blade charge glow along steel!
  if (castPose?.bladeCharge && castPose.bladeCharge > 0.05) {
    const bc = castPose.bladeCharge;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = 0.45 + bc * 0.55;
    ctx.drawImage(spriteBakery.getGlow('cold'), 2, -14 - bc * 6, 36 + bc * 10, 28 + bc * 12);
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 1.6 + bc * 2.4;
    ctx.beginPath();
    ctx.moveTo(5, 0);
    ctx.lineTo(31 + bc * 4, 0);
    ctx.stroke();
    ctx.restore();
  }

  if (wt === 'sword') {
    // Classic Wuxia Jian: straight slender blade, lotus crossguard & waving crimson tassel
    paintGlowAndImbue(16, 0, 26);
    // Waving red silk tassel at pommel
    const tw = Math.sin(time * 9) * 3;
    ctx.strokeStyle = '#dc2626';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(-6, 0);
    ctx.quadraticCurveTo(-11, tw, -15, tw * 1.4);
    ctx.stroke();
    // Hilt
    ctx.fillStyle = shaft;
    ctx.strokeStyle = INK_WARM;
    ctx.lineWidth = 1.6;
    ctx.fillRect(-6, -2, 8, 4);
    ctx.strokeRect(-6, -2, 8, 4);
    // Ornate crossguard
    ctx.fillStyle = guard;
    ctx.beginPath();
    ctx.moveTo(2, -7);
    ctx.lineTo(5, -4);
    ctx.lineTo(5, 4);
    ctx.lineTo(2, 7);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    // Straight blade with sharp tip + fuller ridge
    ctx.fillStyle = blade;
    ctx.beginPath();
    ctx.moveTo(4.5, -2.8);
    ctx.lineTo(26, -2.1);
    ctx.lineTo(32, 0);
    ctx.lineTo(26, 2.1);
    ctx.lineTo(4.5, 2.8);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(6, 0);
    ctx.lineTo(27, 0);
    ctx.stroke();
  } else if (wt === 'blade') {
    // Classic Chinese Dao: thick curved single-edged sabre + ring pommel
    paintGlowAndImbue(16, -2, 26);
    ctx.strokeStyle = guard;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(-8, 0, 3, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = shaft;
    ctx.strokeStyle = INK_WARM;
    ctx.lineWidth = 1.6;
    ctx.fillRect(-5, -2, 7, 4);
    ctx.strokeRect(-5, -2, 7, 4);
    ctx.fillStyle = guard;
    ctx.beginPath();
    ctx.ellipse(3, 0, 2.2, 6, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    // Curved broad sabre blade
    ctx.fillStyle = blade;
    ctx.beginPath();
    ctx.moveTo(4, -2.5);
    ctx.quadraticCurveTo(18, -3, 29, -7.5);
    ctx.quadraticCurveTo(31, 0, 25, 4.5);
    ctx.quadraticCurveTo(14, 4, 4, 2.5);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  } else if (wt === 'spear') {
    // Long Wuxia Spear extending behind & ahead + sharp leaf spearhead + crimson plume!
    paintGlowAndImbue(28, 0, 22);
    ctx.fillStyle = shaft;
    ctx.strokeStyle = INK_WARM;
    ctx.lineWidth = 1.7;
    ctx.fillRect(-16, -2, 38, 4);
    ctx.strokeRect(-16, -2, 38, 4);
    // Crimson feather plume
    ctx.fillStyle = '#dc2626';
    ctx.beginPath();
    ctx.moveTo(20, 0);
    ctx.lineTo(13, -6.5);
    ctx.lineTo(23, -3.5);
    ctx.lineTo(23, 3.5);
    ctx.lineTo(13, 6.5);
    ctx.closePath();
    ctx.fill();
    // Steel spearhead
    ctx.fillStyle = blade;
    ctx.beginPath();
    ctx.moveTo(21, -4.5);
    ctx.lineTo(39, 0);
    ctx.lineTo(21, 4.5);
    ctx.lineTo(24, 0);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  } else if (wt === 'glaive') {
    // Qinglong Yanyue Guan Dao (Đại Đao)
    paintGlowAndImbue(27, -2, 24);
    ctx.fillStyle = shaft;
    ctx.strokeStyle = INK_WARM;
    ctx.lineWidth = 1.8;
    ctx.fillRect(-16, -2.2, 36, 4.4);
    ctx.strokeRect(-16, -2.2, 36, 4.4);
    // Golden collar + red ribbon
    ctx.fillStyle = guard;
    ctx.fillRect(18, -3.5, 4, 7);
    ctx.strokeRect(18, -3.5, 4, 7);
    ctx.fillStyle = '#dc2626';
    ctx.beginPath();
    ctx.moveTo(19, 3);
    ctx.lineTo(12, 9);
    ctx.lineTo(17, 10);
    ctx.closePath();
    ctx.fill();
    // Massive crescent glaive blade
    ctx.fillStyle = blade;
    ctx.beginPath();
    ctx.moveTo(21, -2.5);
    ctx.quadraticCurveTo(30, -9, 38, -5.5);
    ctx.quadraticCurveTo(37, 6, 26, 7.5);
    ctx.quadraticCurveTo(21, 5, 21, 2.5);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  } else if (wt === 'bow') {
    // Recurve Horn Bow + Taut Bowstring + Knocked Arrow (pulls progressively back during bow_draw cast!)
    const drawPull =
      castPose?.bowDrawPull !== undefined
        ? castPose.bowDrawPull
        : attackAnim > 0
        ? Math.sin(attackAnim * Math.PI) * 8
        : 0;
    const arrowCol = castPose?.arrowColor || '#fde68a';
    paintGlowAndImbue(8, 0, 24);
    // Bowstring
    ctx.strokeStyle = '#f8fafc';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(4, -18);
    ctx.lineTo(-2 - drawPull, 0);
    ctx.lineTo(4, 18);
    ctx.stroke();
    // Curved wooden/horn bow limbs
    ctx.strokeStyle = INK_WARM;
    ctx.lineWidth = 5.4;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(4, -18);
    ctx.quadraticCurveTo(15, -8, 12, 0);
    ctx.quadraticCurveTo(15, 8, 4, 18);
    ctx.stroke();
    ctx.strokeStyle = degree >= 7 ? guard : '#a86b32';
    ctx.lineWidth = 3;
    ctx.stroke();
    // Knocked glowing arrow
    ctx.strokeStyle = arrowCol;
    ctx.lineWidth = castPose?.bowDrawPull ? 2.5 : 2;
    ctx.beginPath();
    ctx.moveTo(-2 - drawPull, 0);
    ctx.lineTo(22 - drawPull * 0.35, 0);
    ctx.stroke();
    ctx.fillStyle = castPose?.bowDrawPull ? '#ffffff' : blade;
    ctx.beginPath();
    ctx.moveTo(26 - drawPull * 0.35, 0);
    ctx.lineTo(19 - drawPull * 0.35, -3.5);
    ctx.lineTo(19 - drawPull * 0.35, 3.5);
    ctx.closePath();
    ctx.fill();
    if (castPose?.bowDrawPull && castPose.bowDrawPull > 1) {
      const tipX = 25 - drawPull * 0.35;
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = Math.min(1, 0.35 + drawPull * 0.05);
      ctx.drawImage(spriteBakery.getGlow('gold'), tipX - 14, -14, 28, 28);
      // Thin luminous aiming sightline extending toward target!
      ctx.strokeStyle = arrowCol;
      ctx.lineWidth = 1.3;
      ctx.setLineDash([5, 4]);
      ctx.beginPath();
      ctx.moveTo(tipX + 2, 0);
      ctx.lineTo(tipX + 46 + drawPull * 2.2, 0);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.restore();
    }
  } else if (wt === 'crossbow') {
    // Mechanical Crossbow (with bow_draw glowing bolt & sightline!)
    const drawPull = castPose?.bowDrawPull || 0;
    const arrowCol = castPose?.arrowColor || blade;
    paintGlowAndImbue(12, 0, 20);
    ctx.fillStyle = shaft;
    ctx.strokeStyle = INK_WARM;
    ctx.lineWidth = 1.6;
    ctx.fillRect(-4, -2.5, 22, 5);
    ctx.strokeRect(-4, -2.5, 22, 5);
    ctx.strokeStyle = guard;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(14, -13);
    ctx.quadraticCurveTo(20, 0, 14, 13);
    ctx.stroke();
    ctx.strokeStyle = '#f8fafc';
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    ctx.moveTo(14, -13);
    ctx.lineTo(4 - drawPull * 0.4, 0);
    ctx.lineTo(14, 13);
    ctx.stroke();
    ctx.strokeStyle = arrowCol;
    ctx.lineWidth = drawPull > 1 ? 2.4 : 2;
    ctx.beginPath();
    ctx.moveTo(4 - drawPull * 0.4, 0);
    ctx.lineTo(25, 0);
    ctx.stroke();
    if (drawPull > 1) {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = Math.min(1, 0.35 + drawPull * 0.05);
      ctx.drawImage(spriteBakery.getGlow('gold'), 12, -13, 26, 26);
      ctx.strokeStyle = arrowCol;
      ctx.lineWidth = 1.3;
      ctx.setLineDash([5, 4]);
      ctx.beginPath();
      ctx.moveTo(26, 0);
      ctx.lineTo(68 + drawPull * 2, 0);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.restore();
    }
  } else if (wt === 'twohand') {
    // Massive European Greatsword
    paintGlowAndImbue(20, 0, 32);
    ctx.fillStyle = shaft;
    ctx.strokeStyle = INK_WARM;
    ctx.lineWidth = 1.8;
    ctx.fillRect(-10, -2.5, 12, 5);
    ctx.strokeRect(-10, -2.5, 12, 5);
    // Winged crossguard
    ctx.fillStyle = guard;
    ctx.beginPath();
    ctx.moveTo(1, -10);
    ctx.lineTo(6, -6);
    ctx.lineTo(6, 6);
    ctx.lineTo(1, 10);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    // Huge broad blade
    ctx.fillStyle = blade;
    ctx.beginPath();
    ctx.moveTo(5, -4.5);
    ctx.lineTo(31, -3.5);
    ctx.lineTo(38, 0);
    ctx.lineTo(31, 3.5);
    ctx.lineTo(5, 4.5);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  } else if (wt === 'staff' || wt === 'warlock_rod' || wt === 'cleric_rod') {
    // Ornate Magic Staff / Warlock Scepter / Cleric Holy Rod with glowing crystal orb!
    const orbCol =
      wt === 'warlock_rod' ? '#c084fc' : wt === 'cleric_rod' ? '#fef08a' : '#38bdf8';
    const len = wt === 'staff' ? 32 : 24;
    paintGlowAndImbue(len, 0, 22);
    ctx.fillStyle = wt === 'cleric_rod' ? '#d9a441' : shaft;
    ctx.strokeStyle = INK_WARM;
    ctx.lineWidth = 1.8;
    ctx.fillRect(-10, -2.2, len + 8, 4.4);
    ctx.strokeRect(-10, -2.2, len + 8, 4.4);
    // Prongs / Holy cross head
    ctx.strokeStyle = guard;
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    if (wt === 'cleric_rod') {
      ctx.moveTo(len - 4, -8);
      ctx.lineTo(len - 4, 8);
      ctx.moveTo(len - 10, 0);
      ctx.lineTo(len + 6, 0);
    } else {
      ctx.arc(len, 0, 6.5, -Math.PI * 0.7, Math.PI * 0.7);
    }
    ctx.stroke();
    // Pulsing Crystal Orb
    const pulse = 4.2 + Math.sin(time * 7) * 0.8;
    ctx.fillStyle = orbCol;
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.arc(len + 1, 0, pulse, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  } else if (wt === 'harp') {
    // Golden Concert Harp
    paintGlowAndImbue(10, 0, 20);
    ctx.strokeStyle = '#eab308';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(0, -11);
    ctx.quadraticCurveTo(16, -9, 14, 0);
    ctx.quadraticCurveTo(12, 11, 0, 11);
    ctx.closePath();
    ctx.stroke();
    ctx.strokeStyle = '#fef9c3';
    ctx.lineWidth = 1;
    for (const sy of [-6, -2, 2, 6]) {
      ctx.beginPath();
      ctx.moveTo(1, sy);
      ctx.lineTo(12, sy * 0.75);
      ctx.stroke();
    }
  }

  ctx.restore();
}


// ==================== D2: 10 CLASS-SPECIFIC CAST POSES, CONVERGING ENERGY & RELEASE FX (ZERO SHADOWBLUR, ZERO CAST BAR!) ====================

function drawArticulatedArm(
  ctx: CanvasRenderingContext2D,
  sx: number,
  sy: number,
  hx: number,
  hy: number,
  sleeveCol: string,
  trimCol: string
) {
  const mx = (sx + hx) * 0.5;
  const my = (sy + hy) * 0.5 + 2.5;
  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  // Ink outline
  ctx.strokeStyle = INK_WARM;
  ctx.lineWidth = 6.2;
  ctx.beginPath();
  ctx.moveTo(sx, sy);
  ctx.quadraticCurveTo(mx, my, hx, hy);
  ctx.stroke();
  // Sleeve fill
  ctx.strokeStyle = sleeveCol;
  ctx.lineWidth = 3.8;
  ctx.stroke();
  // Cuff glint + hand
  ctx.fillStyle = trimCol;
  ctx.beginPath();
  ctx.arc(hx - (hx - sx) * 0.14, hy - (hy - sy) * 0.14, 2.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#f4d2b2';
  ctx.strokeStyle = INK_WARM;
  ctx.lineWidth = 1.1;
  ctx.beginPath();
  ctx.arc(hx, hy, 2.6, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.restore();
}


function drawCastPoseArms(
  ctx: CanvasRenderingContext2D,
  style: CastStyleId,
  phase: 'cast' | 'release',
  p: number,
  dir: number,
  time: number,
  sleeveCol: string,
  trimCol: string
) {
  if (style === 'instant') return;

  if (phase === 'cast') {
    if (style === 'fire_orb') {
      // Both arms raised high cupping the growing fireball!
      const lift = p * 4;
      drawArticulatedArm(ctx, -11, -11, dir * 4 - 8, -22 - lift, sleeveCol, trimCol);
      drawArticulatedArm(ctx, 11, -11, dir * 4 + 8, -22 - lift, sleeveCol, trimCol);
    } else if (style === 'ice_crystal') {
      // Both arms spread wide horizontally summoning orbiting ice lances!
      const spread = 16 + p * 6;
      drawArticulatedArm(ctx, -11, -11, -spread, -11 - p * 3, sleeveCol, trimCol);
      drawArticulatedArm(ctx, 11, -11, spread, -11 - p * 3, sleeveCol, trimCol);
    } else if (style === 'lightning_call') {
      // One arm raised high to the sky calling down lightning!
      drawArticulatedArm(ctx, dir * 11, -11, dir * 8, -33 - p * 3, sleeveCol, trimCol);
      drawArticulatedArm(ctx, -dir * 11, -11, -dir * 14, -4, sleeveCol, trimCol);
    } else if (style === 'dark_vortex') {
      // Hunched arms curved inward drawing dark mist into chest!
      const pull = Math.sin(time * 9) * 1.5;
      drawArticulatedArm(ctx, -11, -10, -8 + pull, -4, sleeveCol, trimCol);
      drawArticulatedArm(ctx, 11, -10, 8 - pull, -4, sleeveCol, trimCol);
    } else if (style === 'holy_chant') {
      // Hands clasped serenely together in front of chest!
      drawArticulatedArm(ctx, -11, -11, -2.5, -8, sleeveCol, trimCol);
      drawArticulatedArm(ctx, 11, -11, 2.5, -8, sleeveCol, trimCol);
    } else if (style === 'bard_play') {
      // One hand cradling harp, other strumming strings!
      const strum = Math.sin(time * 22) * 3.5;
      drawArticulatedArm(ctx, -11, -11, dir * 2 - 4, -8, sleeveCol, trimCol);
      drawArticulatedArm(ctx, 11, -11, dir * 6 + 3, -7 + strum, sleeveCol, trimCol);
    } else if (style === 'sword_qi') {
      // Both hands steady holding vertical sword in front of face/chest!
      drawArticulatedArm(ctx, dir * 11, -11, dir * 11, -5, sleeveCol, trimCol);
      drawArticulatedArm(ctx, -dir * 11, -11, dir * 6, -7, sleeveCol, trimCol);
    } else if (style === 'rogue_shadow') {
      // Crouched predator arms poised low & ready to pounce!
      drawArticulatedArm(ctx, -11, -9, -15, 0, sleeveCol, trimCol);
      drawArticulatedArm(ctx, 11, -9, 15, 0, sleeveCol, trimCol);
    }
  } else {
    // RELEASE POSE (decisive push / slam / open arms / point / sweep!)
    const snap = Math.sin(Math.min(1, p * 1.35) * Math.PI * 0.5);
    if (style === 'fire_orb') {
      // Both hands thrust sharply forward pushing fireball!
      drawArticulatedArm(ctx, -11, -11, dir * (14 + snap * 8), -13, sleeveCol, trimCol);
      drawArticulatedArm(ctx, 11, -11, dir * (16 + snap * 8), -8, sleeveCol, trimCol);
    } else if (style === 'ice_crystal') {
      // Front arm snaps forward pointing sharply at target!
      drawArticulatedArm(ctx, dir * 11, -11, dir * (20 + snap * 6), -12, sleeveCol, trimCol);
      drawArticulatedArm(ctx, -dir * 11, -11, -dir * 14, -7, sleeveCol, trimCol);
    } else if (style === 'lightning_call') {
      // Raised arm slams violently downward!
      drawArticulatedArm(ctx, dir * 11, -11, dir * (14 + snap * 5), 2 + snap * 4, sleeveCol, trimCol);
      drawArticulatedArm(ctx, -dir * 11, -11, -dir * 13, -5, sleeveCol, trimCol);
    } else if (style === 'dark_vortex' || style === 'holy_chant') {
      // Both arms open / push wide outward releasing energy!
      const wide = 16 + snap * 7;
      drawArticulatedArm(ctx, -11, -11, -wide, -12, sleeveCol, trimCol);
      drawArticulatedArm(ctx, 11, -11, wide, -12, sleeveCol, trimCol);
    } else if (style === 'bard_play') {
      // Dramatic sweeping strum flourish!
      drawArticulatedArm(ctx, -11, -11, dir * 4 - 4, -8, sleeveCol, trimCol);
      drawArticulatedArm(ctx, 11, -11, dir * (17 + snap * 5), -15, sleeveCol, trimCol);
    } else if (style === 'rogue_shadow') {
      // Explosive lunge arms swept back/forward!
      drawArticulatedArm(ctx, dir * 11, -10, dir * 21, -7, sleeveCol, trimCol);
      drawArticulatedArm(ctx, -dir * 11, -10, -dir * 17, -2, sleeveCol, trimCol);
    }
  }
}

function drawCastStyleBack(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  footY: number,
  cast: ActiveCastVisual,
  time: number
) {
  const p = Math.max(0, Math.min(1, cast.progress));
  const st = cast.style;
  if (st === 'instant') return;
  const cfg = CAST_STYLE_CONFIGS[st] || CAST_STYLE_CONFIGS.holy_chant;

  ctx.save();
  if (st === 'polearm_spin') {
    // Swirling wind + dust vortex spinning faster around boots!
    const spin = time * (7 + p * 12);
    const rx = 26 + p * 12;
    const ry = 10 + p * 4;
    ctx.strokeStyle = `rgba(252, 165, 165, ${0.32 + p * 0.45})`;
    ctx.lineWidth = 2.4 + p * 1.8;
    for (let k = 0; k < 3; k++) {
      const a0 = spin + (k * Math.PI * 2) / 3;
      ctx.beginPath();
      ctx.ellipse(x, footY - 1, rx - k * 3, ry - k * 1.2, 0, a0, a0 + 1.35);
      ctx.stroke();
    }
    // Dust puffs around feet
    ctx.fillStyle = `rgba(217, 197, 160, ${0.35 + p * 0.35})`;
    for (let k = 0; k < 6; k++) {
      const a = spin * 0.8 + (k * Math.PI * 2) / 6;
      ctx.beginPath();
      ctx.arc(x + Math.cos(a) * rx, footY - 1 + Math.sin(a) * ry, 2.5 + p * 2.2, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (st === 'dark_vortex') {
    // Rotating dark purple-black arcane sigil ring materializing under feet!
    const r = 24 + p * 14;
    ctx.save();
    ctx.translate(x, footY);
    ctx.scale(1, 0.46);
    ctx.rotate(time * (1.8 + p * 2.4));
    ctx.globalAlpha = 0.28 + p * 0.65;
    ctx.fillStyle = 'rgba(30, 10, 48, 0.58)';
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#a855f7';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = '#e9d5ff';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.7, 0, Math.PI * 2);
    ctx.stroke();
    // 6-point rotating arcane hex spokes inside sigil
    for (let k = 0; k < 6; k++) {
      const a1 = (k * Math.PI) / 3;
      const a2 = a1 + (Math.PI * 2) / 3;
      ctx.beginPath();
      ctx.moveTo(Math.cos(a1) * r * 0.94, Math.sin(a1) * r * 0.94);
      ctx.lineTo(Math.cos(a2) * r * 0.94, Math.sin(a2) * r * 0.94);
      ctx.stroke();
    }
    ctx.restore();
  } else if (st === 'holy_chant') {
    // Warm golden-white light rising upward from feet + rhythmic light halo!
    ctx.globalCompositeOperation = 'lighter';
    const pulse = 0.78 + Math.sin(time * 9) * 0.22;
    const gr = 26 + p * 20;
    ctx.globalAlpha = (0.35 + p * 0.45) * pulse;
    ctx.drawImage(spriteBakery.getGlow('gold'), x - gr, footY - gr * 0.65, gr * 2, gr * 1.2);
    // Vertical rising golden-white shafts behind hero
    for (let k = -2; k <= 2; k++) {
      const sx = x + k * 7.5;
      const sh = 24 + p * 36 + Math.sin(time * 7 + k) * 5;
      ctx.globalAlpha = (0.22 + p * 0.36) * (1 - Math.abs(k) * 0.16);
      ctx.fillStyle = k % 2 === 0 ? '#fef08a' : '#ffffff';
      ctx.fillRect(sx - 2, footY - sh, 4, sh);
    }
  } else if (st === 'rogue_shadow') {
    // Dark shadow pool tightening under feet!
    const rx = 28 - p * 4;
    const ry = 11 - p * 1.5;
    ctx.fillStyle = `rgba(18, 10, 32, ${0.42 + p * 0.45})`;
    ctx.beginPath();
    ctx.ellipse(x, footY, rx, ry, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = `rgba(139, 92, 246, ${0.35 + p * 0.55})`;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.ellipse(x, footY, rx + 2, ry + 1, 0, 0, Math.PI * 2);
    ctx.stroke();
  } else {
    // Subtle soft ground backlight so pose stays crisp and readable
    ctx.globalCompositeOperation = 'lighter';
    const gr = 22 + p * 14;
    ctx.globalAlpha = 0.22 + p * 0.28;
    ctx.drawImage(spriteBakery.getGlow(cfg.glowKey), x - gr, y - gr * 0.8, gr * 2, gr * 1.6);
  }
  ctx.restore();
}

// ==================== VIỆC E: CHINESE COILING & LAUNCHING ENERGY DRAGON (ZERO SHADOWBLUR, ZERO ALLOC!) ====================
const DRAGON_SEGMENTS = 28;
const _drX = new Float32Array(DRAGON_SEGMENTS);
const _drY = new Float32Array(DRAGON_SEGMENTS);
const _drZ = new Float32Array(DRAGON_SEGMENTS);

function drawOrientalDragonHead(
  ctx: CanvasRenderingContext2D,
  hx: number,
  hy: number,
  angle: number,
  scale: number,
  pal: ChineseDragonPalette,
  time: number,
  alpha: number
) {
  ctx.save();
  ctx.translate(hx, hy);
  ctx.rotate(angle);
  ctx.scale(scale, scale);

  // Pre-baked soft radial head aura (ZERO shadowBlur!)
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  ctx.globalAlpha = alpha * 0.85;
  ctx.drawImage(spriteBakery.getGlow(pal.glowKey), -22, -22, 44, 44);
  ctx.restore();

  ctx.globalAlpha = alpha;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  // 1. Flowing Dorsal Mane Flame/Crest behind head
  ctx.fillStyle = pal.mane;
  ctx.beginPath();
  ctx.moveTo(-2, -5.5);
  ctx.quadraticCurveTo(-11, -13, -17, -7 + Math.sin(time * 16) * 2);
  ctx.quadraticCurveTo(-10, -2, -16, 4 + Math.cos(time * 15) * 2);
  ctx.quadraticCurveTo(-9, 8, -2, 5);
  ctx.closePath();
  ctx.fill();

  // 2. Twin Branched Dragon Antlers / Horns sweeping backward!
  ctx.strokeStyle = pal.horn;
  ctx.lineWidth = 2.1;
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(-1, side * 4);
    ctx.quadraticCurveTo(-8, side * 11, -16, side * 10);
    ctx.moveTo(-7, side * 8.5);
    ctx.lineTo(-10, side * 14);
    ctx.stroke();
  }

  // 3. Sculpted Dragon Snout + Fierce Open Jaw
  ctx.fillStyle = pal.bodyDark;
  ctx.strokeStyle = pal.core;
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.moveTo(-5, -5.2);
  ctx.quadraticCurveTo(3, -6.2, 12.5, -2.6);
  ctx.lineTo(14.5, -0.4);
  ctx.lineTo(7, 1.2);
  ctx.lineTo(11.5, 3.6);
  ctx.quadraticCurveTo(2, 6.2, -5, 4.8);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Upper bright ridge
  ctx.fillStyle = pal.bodyMain;
  ctx.beginPath();
  ctx.moveTo(-4, -4.4);
  ctx.quadraticCurveTo(4, -5.2, 12.5, -2.2);
  ctx.lineTo(5, 0.4);
  ctx.lineTo(-4, 0.8);
  ctx.closePath();
  ctx.fill();

  // Glowing inner jaw breath core
  ctx.fillStyle = pal.core;
  ctx.beginPath();
  ctx.arc(8.5, 0.8, 1.8, 0, Math.PI * 2);
  ctx.fill();

  // 4. Two Long Undulating Dragon Whiskers (Râu Rồng) streaming back dynamically!
  ctx.strokeStyle = pal.mane;
  ctx.lineWidth = 1.45;
  const w1 = Math.sin(time * 13) * 4.2;
  const w2 = Math.cos(time * 11.5) * 4.2;
  ctx.beginPath();
  ctx.moveTo(9, -2.8);
  ctx.bezierCurveTo(4, -10 + w1 * 0.5, -5, -13 - w1, -15, -9 + w1);
  ctx.moveTo(9, 2.8);
  ctx.bezierCurveTo(4, 10 + w2 * 0.5, -5, 13 - w2, -15, 9 + w2);
  ctx.stroke();

  // 5. Piercing Bright Glowing Dragon Eyes!
  ctx.fillStyle = pal.eye;
  ctx.beginPath();
  ctx.ellipse(2.6, -2.4, 2.6, 1.35, -0.35, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(3.2, -2.4, 0.95, 0, Math.PI * 2);
  ctx.fill();

  ctx.restore();
}

function drawDragonBodyPass(
  ctx: CanvasRenderingContext2D,
  count: number,
  pal: ChineseDragonPalette,
  maxWidth: number,
  alpha: number,
  time: number,
  filterZ: 'all' | 'back' | 'front'
) {
  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  // Pass 1: Soft luminous outer aura ribbon (additive)
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  for (let i = 0; i < count - 1; i++) {
    const zMid = (_drZ[i] + _drZ[i + 1]) * 0.5;
    if (filterZ === 'back' && zMid > 0.14) continue;
    if (filterZ === 'front' && zMid < -0.14) continue;
    const u = (i + 0.5) / (count - 1);
    const w = 1.6 + Math.pow(u, 0.72) * maxWidth;
    ctx.strokeStyle = pal.mane;
    ctx.globalAlpha = alpha * (0.28 + u * 0.32);
    ctx.lineWidth = w * 1.9;
    ctx.beginPath();
    ctx.moveTo(_drX[i], _drY[i]);
    ctx.lineTo(_drX[i + 1], _drY[i + 1]);
    ctx.stroke();
  }
  ctx.restore();

  // Pass 2: Crisp tapered solid dragon body + luminous dorsal core + mane tufts!
  for (let i = 0; i < count - 1; i++) {
    const zMid = (_drZ[i] + _drZ[i + 1]) * 0.5;
    if (filterZ === 'back' && zMid > 0.14) continue;
    if (filterZ === 'front' && zMid < -0.14) continue;
    const u = (i + 0.5) / (count - 1);
    const w = 1.4 + Math.pow(u, 0.7) * maxWidth;

    // Dark outline depth edge
    ctx.globalAlpha = alpha * (0.65 + u * 0.35);
    ctx.strokeStyle = pal.bodyDark;
    ctx.lineWidth = w + 2.2;
    ctx.beginPath();
    ctx.moveTo(_drX[i], _drY[i]);
    ctx.lineTo(_drX[i + 1], _drY[i + 1]);
    ctx.stroke();

    // Main elemental body ribbon
    ctx.strokeStyle = pal.bodyMain;
    ctx.lineWidth = w;
    ctx.beginPath();
    ctx.moveTo(_drX[i], _drY[i]);
    ctx.lineTo(_drX[i + 1], _drY[i + 1]);
    ctx.stroke();

    // Inner bright luminous spine core
    ctx.strokeStyle = pal.core;
    ctx.globalAlpha = alpha * (0.45 + u * 0.5);
    ctx.lineWidth = Math.max(1.0, w * 0.34);
    ctx.beginPath();
    ctx.moveTo(_drX[i], _drY[i]);
    ctx.lineTo(_drX[i + 1], _drY[i + 1]);
    ctx.stroke();

    // Dorsal elemental mane spikes / flame tufts every 3rd segment!
    if (i >= 4 && i % 3 === 0) {
      const dx = _drX[i + 1] - _drX[i];
      const dy = _drY[i + 1] - _drY[i];
      const segLen = Math.max(0.01, Math.hypot(dx, dy));
      const nx = -dy / segLen;
      const ny = dx / segLen;
      const flick = Math.sin(time * 16 + i * 1.4) * 2.5;
      const spikeLen = (3.2 + u * 5.2) + flick * 0.4;
      ctx.strokeStyle = pal.mane;
      ctx.globalAlpha = alpha * 0.9;
      ctx.lineWidth = 1.7 + u * 1.2;
      ctx.beginPath();
      ctx.moveTo(_drX[i], _drY[i]);
      ctx.lineTo(_drX[i] + nx * spikeLen - (dx / segLen) * 3.5, _drY[i] + ny * spikeLen - (dy / segLen) * 3.5);
      ctx.stroke();
    }
  }

  // Pass 3: Lôi (Lightning Dragon) — Crackling Bright Golden-Yellow Lightning running along purple dragon body!
  if (pal.hasSpineLightning) {
    const tick = Math.floor(time * 24);
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = alpha * 0.98;
    ctx.strokeStyle = '#fde047';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    let started = false;
    for (let i = 2; i < count; i++) {
      if (filterZ === 'back' && _drZ[i] > 0.14) { started = false; continue; }
      if (filterZ === 'front' && _drZ[i] < -0.14) { started = false; continue; }
      const jagX = Math.sin(tick * 13.3 + i * 7.1) * 4.2;
      const jagY = Math.cos(tick * 11.7 + i * 5.3) * 4.2;
      if (!started) {
        ctx.moveTo(_drX[i] + jagX, _drY[i] + jagY);
        started = true;
      } else {
        ctx.lineTo(_drX[i] + jagX, _drY[i] + jagY);
      }
    }
    ctx.stroke();
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 1.05;
    ctx.stroke();
    ctx.restore();
  }

  ctx.restore();
}

function drawCoilingChineseDragon(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  footY: number,
  facing: number,
  progress: number,
  element: ChineseDragonElement,
  time: number,
  pass: 'back' | 'front'
) {
  const p = Math.max(0, Math.min(1, progress));
  const pal = CHINESE_DRAGON_PALETTES[element];
  const dir = Math.cos(facing) >= 0 ? 1 : -1;

  // Progress strictly expressed through dragon form (NO bar/circle/numbers!):
  // Early cast: faint (0.34), wide loose coils (42px), lower head
  // Near finish: blazing bright (0.98), tight coiled tension (25px), head reared high & proud!
  const alpha = 0.34 + p * 0.66;
  const turns = 1.35 + p * 0.58; // 1.35 -> 1.93 smooth coils around hero!
  const baseRx = 42 - p * 16.5;
  const baseRy = 14.5 - p * 4.5;
  const baseY = footY + 3;
  const topY = y - (18 + p * 28); // Head rises progressively higher!
  const spinPhase = time * (3.6 + p * 2.8);

  for (let i = 0; i < DRAGON_SEGMENTS; i++) {
    const u = i / (DRAGON_SEGMENTS - 1); // 0 = pointed tail, 1 = proud reared dragon head
    const theta = spinPhase + u * Math.PI * 2 * turns;
    const wave = Math.sin(u * 10 - time * 14) * (2.6 + p * 1.4);
    // Slight conical tightening toward upper coil + living serpentine undulation
    const rScale = (1.08 - u * 0.22) + Math.sin(u * 6 - time * 9) * 0.06;
    const rx = baseRx * rScale;
    const ry = baseRy * rScale;

    let px = x + Math.cos(theta) * rx;
    let py = baseY + (topY - baseY) * Math.pow(u, 0.92) + Math.sin(theta) * ry + wave;
    // Near the head (u > 0.85), rear the neck cleanly upward & slightly forward toward facing!
    if (u > 0.82) {
      const neckT = (u - 0.82) / 0.18;
      py -= neckT * (5 + p * 10);
      px += dir * neckT * (4 + p * 6);
    }

    _drX[i] = px;
    _drY[i] = py;
    _drZ[i] = Math.sin(theta);
  }

  const maxWidth = 6.2 + p * 3.0;
  drawDragonBodyPass(ctx, DRAGON_SEGMENTS, pal, maxWidth, alpha, time, pass);

  // Draw Dragon Head on front pass (or back pass ONLY if genuinely behind & low early in cast)
  const headZ = _drZ[DRAGON_SEGMENTS - 1];
  const headOnFront = headZ >= -0.25 || p > 0.45;
  if ((pass === 'front' && headOnFront) || (pass === 'back' && !headOnFront)) {
    const hx = _drX[DRAGON_SEGMENTS - 1];
    const hy = _drY[DRAGON_SEGMENTS - 1];
    const prevX = _drX[DRAGON_SEGMENTS - 3];
    const prevY = _drY[DRAGON_SEGMENTS - 3];
    // Blend coil tangent with proud forward/upward gaze as cast nears completion!
    const tangAng = Math.atan2(hy - prevY, hx - prevX);
    const gazeAng = dir >= 0 ? -0.32 - p * 0.18 : Math.PI + 0.32 + p * 0.18;
    const headAng = p > 0.65 ? gazeAng : tangAng;
    const headScale = 0.85 + p * 0.32;
    drawOrientalDragonHead(ctx, hx, hy, headAng, headScale, pal, time, alpha);
  }
}

function drawLaunchingDragons(
  ctx: CanvasRenderingContext2D,
  vfx: VFXSystem,
  time: number,
  minX: number,
  maxX: number,
  minY: number,
  maxY: number
) {
  const segs = 24;
  for (let d = 0; d < vfx.launchingDragons.length; d++) {
    const dr = vfx.launchingDragons[d];
    if (!dr.active) continue;
    if (dr.x < minX - 180 || dr.x > maxX + 180 || dr.y < minY - 180 || dr.y > maxY + 180) continue;

    const pal = CHINESE_DRAGON_PALETTES[dr.element];
    const t = Math.min(1, dr.elapsed / Math.max(0.05, dr.duration));
    // Stay blazing bright across the surge, then dissolve gracefully in final 32%!
    const alpha = t < 0.68 ? 1.0 : Math.max(0, (1 - t) / 0.32);
    if (alpha <= 0.02) continue;

    const cosA = Math.cos(dr.angle);
    const sinA = Math.sin(dr.angle);
    const perpX = -sinA;
    const perpY = cosA;
    const bodyLen = 112 + (1 - t) * 28;

    // Build 24-point slithering serpentine spine from tail (i=0) up to leading head (i=segs-1)
    for (let i = 0; i < segs; i++) {
      const u = i / (segs - 1); // 0 = tail, 1 = head
      const backDist = (1 - u) * bodyLen;
      const swayAmp = (10.5 * (1 - u * 0.72)) * (0.7 + (1 - t) * 0.4);
      const sway = Math.sin((1 - u) * 8.5 - dr.elapsed * 22) * swayAmp;
      _drX[i] = dr.x - cosA * backDist + perpX * sway;
      _drY[i] = dr.y - sinA * backDist + perpY * sway;
      _drZ[i] = 1;
    }

    drawDragonBodyPass(ctx, segs, pal, 8.8, alpha, time, 'all');

    // Leading Fierce Dragon Head surging ahead of the spell!
    const hx = _drX[segs - 1];
    const hy = _drY[segs - 1];
    const neckAng = Math.atan2(hy - _drY[segs - 3], hx - _drX[segs - 3]);
    drawOrientalDragonHead(ctx, hx, hy, neckAng, 1.18, pal, time, alpha);
  }
}

function drawCastStyleFront(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  footY: number,
  facing: number,
  cast: ActiveCastVisual,
  time: number
) {
  const p = Math.max(0, Math.min(1, cast.progress));
  const st = cast.style;
  if (st === 'instant') return;
  const dir = Math.cos(facing) >= 0 ? 1 : -1;

  ctx.save();

  if (st === 'sword_qi') {
    // White/cyan sword-qi streaks converging directly into the upright blade!
    const bx = x + dir * 11;
    const by = y - 20;
    ctx.globalCompositeOperation = 'lighter';
    const streakCount = 4 + Math.floor(p * 5);
    for (let k = 0; k < streakCount; k++) {
      const ang = (k * Math.PI * 2) / streakCount + time * 2.2;
      const phase = (time * 2.8 + k * 0.27) % 1;
      const outerR = (38 - phase * 30) * (0.85 + p * 0.35);
      const innerR = Math.max(2, outerR - (10 + p * 8));
      ctx.strokeStyle = k % 2 === 0 ? '#ffffff' : '#38bdf8';
      ctx.lineWidth = 1.4 + p * 1.4;
      ctx.globalAlpha = (1 - phase * 0.4) * (0.45 + p * 0.55);
      ctx.beginPath();
      ctx.moveTo(bx + Math.cos(ang) * outerR, by + Math.sin(ang) * outerR * 0.72);
      ctx.lineTo(bx + Math.cos(ang) * innerR, by + Math.sin(ang) * innerR * 0.72);
      ctx.stroke();
    }
    const gr = 14 + p * 14;
    ctx.globalAlpha = 0.35 + p * 0.55;
    ctx.drawImage(spriteBakery.getGlow('cold'), bx - gr, by - gr, gr * 2, gr * 2);
  } else if (st === 'polearm_spin') {
    // Front spinning wind arcs hugging boots & torso!
    const spin = time * (9 + p * 14);
    ctx.strokeStyle = `rgba(255, 237, 213, ${0.4 + p * 0.5})`;
    ctx.lineWidth = 2.2 + p * 1.6;
    ctx.beginPath();
    ctx.ellipse(x, footY - 2, 24 + p * 10, 9 + p * 3, 0, spin % (Math.PI * 2), (spin % (Math.PI * 2)) + 1.4);
    ctx.stroke();
  } else if (st === 'bow_draw') {
    // Converging glint motes pulling directly into the nocked glowing arrow tip!
    const ax = x + Math.cos(facing) * 26;
    const ay = y - 6 + Math.sin(facing) * 18;
    ctx.globalCompositeOperation = 'lighter';
    for (let k = 0; k < 4; k++) {
      const a = time * 5.2 + (k * Math.PI) / 2;
      const dist = 16 * (1 - ((time * 2.6 + k * 0.25) % 1));
      ctx.fillStyle = k % 2 === 0 ? '#ffffff' : '#fef08a';
      ctx.globalAlpha = 0.55 + p * 0.45;
      ctx.beginPath();
      ctx.arc(ax + Math.cos(a) * dist, ay + Math.sin(a) * dist, 1.8 + p * 1.4, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (st === 'fire_orb') {
    // Blazing Fireball visibly GROWING between both raised palms (r = 4 -> 15px)!
    const ox = x + dir * 4;
    const oy = y - 27 - p * 4;
    const orbR = 4.2 + p * 10.8;
    ctx.globalCompositeOperation = 'lighter';
    const glowR = orbR * 2.6;
    ctx.globalAlpha = 0.55 + p * 0.45;
    ctx.drawImage(spriteBakery.getGlow('fire'), ox - glowR, oy - glowR, glowR * 2, glowR * 2);
    // Converging fire sparks spiraling into the orb
    const sparkCount = 4 + Math.floor(p * 5);
    for (let k = 0; k < sparkCount; k++) {
      const ph = (time * 3.1 + k * 0.23) % 1;
      const a = time * 4.2 + (k * Math.PI * 2) / sparkCount;
      const r = (36 - ph * 28) * (0.75 + p * 0.35);
      ctx.fillStyle = k % 2 === 0 ? '#ff6a1a' : '#fef08a';
      ctx.globalAlpha = 0.85 * (1 - ph * 0.3);
      ctx.beginPath();
      ctx.arc(ox + Math.cos(a) * r, oy + Math.sin(a) * r, 2.2 + p * 1.2, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalCompositeOperation = 'source-over';
    // Solid vivid 3-layer growing fireball
    ctx.fillStyle = '#ea580c';
    ctx.beginPath();
    ctx.arc(ox, oy, orbR, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#fb923c';
    ctx.beginPath();
    ctx.arc(ox, oy, orbR * 0.74, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#fef9c3';
    ctx.beginPath();
    ctx.arc(ox, oy, orbR * 0.44, 0, Math.PI * 2);
    ctx.fill();
    // Animated flame tongues licking top of fireball
    for (let k = 0; k < 3; k++) {
      const fx = ox + (k - 1) * orbR * 0.55;
      const fl = 4 + p * 7 + Math.sin(time * 22 + k * 2) * 3;
      ctx.fillStyle = '#ff6a1a';
      ctx.beginPath();
      ctx.moveTo(fx - 2.6, oy - orbR * 0.5);
      ctx.quadraticCurveTo(fx, oy - orbR - fl, fx + 2.6, oy - orbR * 0.5);
      ctx.closePath();
      ctx.fill();
    }
  } else if (st === 'ice_crystal') {
    // 2 -> 6 sharp levitating diamond ice lances crystallizing & orbiting hero!
    const crystalCount = Math.max(2, Math.min(6, 2 + Math.floor(p * 4.5)));
    const orbitR = 23 + p * 6;
    for (let k = 0; k < crystalCount; k++) {
      const a = time * (2.6 + p * 2.2) + (k * Math.PI * 2) / crystalCount;
      const cx = x + Math.cos(a) * orbitR;
      const cy = y - 14 + Math.sin(a) * (orbitR * 0.56);
      const len = 6 + p * 7.5;
      const wid = 2.4 + p * 2.2;
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(a + Math.PI * 0.5);
      ctx.fillStyle = '#7dd3fc';
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(0, -len);
      ctx.lineTo(wid, 0);
      ctx.lineTo(0, len * 0.65);
      ctx.lineTo(-wid, 0);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }
    // Delicate swirling frost motes
    ctx.fillStyle = '#e0f2fe';
    for (let k = 0; k < 4; k++) {
      const a = -time * 3.8 + (k * Math.PI) / 2;
      ctx.beginPath();
      ctx.arc(x + Math.cos(a) * (orbitR + 5), y - 12 + Math.sin(a) * 14, 1.8 + p * 1.2, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (st === 'lightning_call') {
    // Sky-to-hand jagged lightning bolt striking down into raised hand + crackling body arcs!
    const hx = x + dir * 8;
    const hy = y - 34 - p * 3;
    const tick = Math.floor(time * 24);
    ctx.globalCompositeOperation = 'lighter';
    // Sky lightning bolt down to raised palm
    const topY = hy - (42 + p * 46);
    ctx.beginPath();
    ctx.moveTo(hx + Math.sin(tick * 3.1) * 10, topY);
    for (let s = 1; s <= 5; s++) {
      const frac = s / 5;
      const jag = s === 5 ? 0 : Math.sin(tick * 13.7 + s * 5.9) * (9 - frac * 5);
      ctx.lineTo(hx + jag, topY + (hy - topY) * frac);
    }
    ctx.strokeStyle = '#a855f7';
    ctx.lineWidth = 3.2 + p * 3.4;
    ctx.stroke();
    ctx.strokeStyle = '#f0f9ff';
    ctx.lineWidth = 1.3 + p * 1.4;
    ctx.stroke();

    // Raised-hand electric orb flare
    const hr = 10 + p * 12;
    ctx.globalAlpha = 0.6 + p * 0.4;
    ctx.drawImage(spriteBakery.getGlow('lightning'), hx - hr, hy - hr, hr * 2, hr * 2);

    // Crackling jagged electric arcs around body (2 -> 5 bolts as p increases!)
    const arcCount = 2 + Math.floor(p * 3.5);
    for (let b = 0; b < arcCount; b++) {
      const a0 = time * 4 + (b * Math.PI * 2) / arcCount;
      const sx = x + Math.cos(a0) * 20;
      const sy = y - 10 + Math.sin(a0) * 14;
      const ex = x + Math.cos(a0 + 1.1) * 18;
      const ey = y - 14 + Math.sin(a0 + 1.1) * 14;
      const mx = (sx + ex) * 0.5 + Math.sin(tick * 11 + b * 7) * 8;
      const my = (sy + ey) * 0.5 + Math.cos(tick * 9 + b * 5) * 8;
      ctx.beginPath();
      ctx.moveTo(sx, sy);
      ctx.lineTo(mx, my);
      ctx.lineTo(ex, ey);
      ctx.strokeStyle = '#c084fc';
      ctx.lineWidth = 2.4 + p * 1.4;
      ctx.stroke();
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 1.1;
      ctx.stroke();
    }
  } else if (st === 'dark_vortex') {
    // Dark purple-black mist wisps spiraling INWARD into hero!
    const wispCount = 4 + Math.floor(p * 5);
    for (let k = 0; k < wispCount; k++) {
      const ph = (time * 2.2 + k * 0.19) % 1;
      const a = time * 3.5 + (k * Math.PI * 2) / wispCount + ph * 2.2;
      const r = (36 - ph * 30) * (0.85 + p * 0.3);
      const wx = x + Math.cos(a) * r;
      const wy = y - 8 + Math.sin(a) * (r * 0.65);
      ctx.fillStyle = k % 2 === 0 ? 'rgba(30, 12, 46, 0.78)' : 'rgba(147, 51, 234, 0.72)';
      ctx.beginPath();
      ctx.arc(wx, wy, 3.2 + p * 2.8, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (st === 'holy_chant') {
    // Rhythmic pulsing golden-white light wave rings radiating gently from clasped hands!
    const pulseWave = (time * 1.9) % 1;
    const wr = 12 + pulseWave * (22 + p * 14);
    ctx.globalCompositeOperation = 'lighter';
    ctx.strokeStyle = '#fef08a';
    ctx.lineWidth = 2.2 * (1 - pulseWave) + 0.8;
    ctx.globalAlpha = (1 - pulseWave) * (0.45 + p * 0.5);
    ctx.beginPath();
    ctx.ellipse(x, footY - 4 - pulseWave * 18, wr, wr * 0.42, 0, 0, Math.PI * 2);
    ctx.stroke();
    // Warm glow between clasped hands at chest
    const cr = 10 + p * 12;
    ctx.globalAlpha = 0.4 + p * 0.55;
    ctx.drawImage(spriteBakery.getGlow('gold'), x - cr, y - 10 - cr, cr * 2, cr * 2);
  } else if (st === 'bard_play') {
    // Progressive musical notes (1 -> 7 notes as progress rises!) orbiting hero cleanly!
    const noteCount = Math.max(1, Math.min(7, 1 + Math.floor(p * 6.5)));
    const glyphs = ['♪', '♫', '♬'];
    ctx.font = `900 ${Math.round(13 + p * 3)}px "Be Vietnam Pro", sans-serif`;
    ctx.textAlign = 'center';
    for (let k = 0; k < noteCount; k++) {
      const a = time * 2.8 + (k * Math.PI * 2) / Math.max(3, noteCount);
      const rx = 24 + (k % 2) * 8;
      const nx = x + Math.cos(a) * rx;
      const ny = y - 14 + Math.sin(a) * 14 - Math.sin(time * 5 + k) * 4;
      ctx.fillStyle = '#0f172a';
      ctx.fillText(glyphs[k % glyphs.length], nx + 1, ny + 1);
      ctx.fillStyle = k % 2 === 0 ? '#5eead4' : '#fef08a';
      ctx.fillText(glyphs[k % glyphs.length], nx, ny);
    }
  } else if (st === 'rogue_shadow') {
    // Dark shadow wisps clinging to crouched body + sharp crimson eye glint!
    for (let k = 0; k < 5; k++) {
      const a = time * 4.5 + (k * Math.PI * 2) / 5;
      const sx = x + Math.cos(a) * (16 - p * 4);
      const sy = y + 4 + Math.sin(a) * 7 - ((time * 28 + k * 6) % 14);
      ctx.fillStyle = `rgba(24, 14, 42, ${0.45 + p * 0.4})`;
      ctx.beginPath();
      ctx.arc(sx, sy, 3.2 + p * 2.2, 0, Math.PI * 2);
      ctx.fill();
    }
    // Sharp crimson ambush glint near eyes
    ctx.globalCompositeOperation = 'lighter';
    ctx.strokeStyle = '#f43f5e';
    ctx.lineWidth = 1.8;
    const gx = x + dir * 3;
    const gy = y - 18;
    const fl = 4 + p * 7;
    ctx.beginPath();
    ctx.moveTo(gx - fl, gy);
    ctx.lineTo(gx + fl, gy);
    ctx.moveTo(gx, gy - fl * 0.6);
    ctx.lineTo(gx, gy + fl * 0.6);
    ctx.stroke();
  }

  ctx.restore();
}


function drawCastReleaseFront(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  release: CastReleaseVisual
) {
  const p = Math.max(0, Math.min(1, release.progress));
  const fade = 1 - p;
  const st = release.style;
  if (st === 'instant' || fade <= 0.02) return;
  const cfg = CAST_STYLE_CONFIGS[st] || CAST_STYLE_CONFIGS.holy_chant;
  const ang = release.angle;

  ctx.save();
  ctx.globalCompositeOperation = 'lighter';

  // Crisp short bright flash tailored to each class release!
  if (st === 'sword_qi') {
    // Wide bright white-cyan downward/horizontal sword slash arc!
    ctx.translate(x, y - 10);
    ctx.rotate(ang);
    ctx.strokeStyle = '#38bdf8';
    ctx.lineWidth = 12 * fade + 3;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.arc(6, 0, 34 + p * 18, -1.25, 1.25);
    ctx.stroke();
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 4.5 * fade + 1;
    ctx.stroke();
  } else if (st === 'polearm_spin') {
    // Decisive crimson-gold forward thrust shockwave cone!
    ctx.translate(x, y - 8);
    ctx.rotate(ang);
    const len = 38 + p * 34;
    ctx.strokeStyle = '#f87171';
    ctx.lineWidth = 10 * fade + 2;
    ctx.beginPath();
    ctx.moveTo(8, 0);
    ctx.lineTo(len, 0);
    ctx.stroke();
    ctx.strokeStyle = '#fef08a';
    ctx.lineWidth = 4 * fade + 1;
    ctx.stroke();
  } else if (st === 'bow_draw') {
    // Crisp bowstring snap recoil flare & bright forward streak!
    ctx.translate(x, y - 8);
    ctx.rotate(ang);
    ctx.strokeStyle = '#fef08a';
    ctx.lineWidth = 5 * fade + 1;
    ctx.beginPath();
    ctx.moveTo(12, 0);
    ctx.lineTo(52 + p * 36, 0);
    ctx.stroke();
    ctx.drawImage(spriteBakery.getGlow('gold'), 2, -20, 40, 40);
  } else if (st === 'fire_orb') {
    // Forward blazing push wave from outstretched hands!
    const fx = x + Math.cos(ang) * (20 + p * 26);
    const fy = y - 12 + Math.sin(ang) * (16 + p * 20);
    const r = 24 + p * 24;
    ctx.globalAlpha = fade * 0.95;
    ctx.drawImage(spriteBakery.getGlow('fire'), fx - r, fy - r, r * 2, r * 2);
  } else if (st === 'ice_crystal') {
    // Forward fan of darting white-cyan ice lances!
    ctx.translate(x, y - 12);
    ctx.rotate(ang);
    ctx.strokeStyle = '#7dd3fc';
    ctx.lineWidth = 4 * fade + 1.5;
    for (const off of [-0.28, 0, 0.28]) {
      ctx.beginPath();
      ctx.moveTo(14, off * 20);
      ctx.lineTo(44 + p * 28, off * 36);
      ctx.stroke();
    }
  } else if (st === 'lightning_call') {
    // Blazing electric strike flash as raised arm slams down!
    const lx = x + Math.cos(ang) * 24;
    const ly = y - 6 + Math.sin(ang) * 14;
    const r = 28 + p * 22;
    ctx.globalAlpha = fade * 0.95;
    ctx.drawImage(spriteBakery.getGlow('lightning'), lx - r, ly - r, r * 2, r * 2);
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 3.5 * fade + 1;
    ctx.beginPath();
    ctx.moveTo(lx - 18, ly - 18);
    ctx.lineTo(lx, ly);
    ctx.lineTo(lx + 18, ly + 14);
    ctx.stroke();
  } else if (st === 'dark_vortex') {
    // Dark purple miasma expanding shockwave from opened palms!
    const r = 22 + p * 38;
    ctx.strokeStyle = '#a855f7';
    ctx.lineWidth = 6 * fade + 1.5;
    ctx.globalAlpha = fade * 0.9;
    ctx.beginPath();
    ctx.ellipse(x, y - 8, r, r * 0.62, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.drawImage(spriteBakery.getGlow('violet'), x - r, y - 8 - r * 0.7, r * 2, r * 1.4);
  } else if (st === 'holy_chant') {
    // Radiant golden-white blessing halo expanding from opened arms!
    const r = 22 + p * 42;
    ctx.strokeStyle = '#fef08a';
    ctx.lineWidth = 5 * fade + 1.5;
    ctx.globalAlpha = fade * 0.95;
    ctx.beginPath();
    ctx.ellipse(x, y - 8, r, r * 0.65, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.drawImage(spriteBakery.getGlow('gold'), x - r, y - 8 - r * 0.75, r * 2, r * 1.5);
  } else if (st === 'bard_play') {
    // Expanding teal-gold sonic chord arcs!
    const r = 20 + p * 40;
    ctx.strokeStyle = '#5eead4';
    ctx.lineWidth = 4.5 * fade + 1.5;
    ctx.globalAlpha = fade * 0.92;
    ctx.beginPath();
    ctx.arc(x, y - 10, r, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = '#fef08a';
    ctx.lineWidth = 2.5 * fade + 1;
    ctx.beginPath();
    ctx.arc(x, y - 10, r * 0.72, 0, Math.PI * 2);
    ctx.stroke();
  } else if (st === 'rogue_shadow') {
    // Explosive shadow-dash flash trail!
    const bx = x - Math.cos(ang) * (16 + p * 18);
    const by = y - 8 - Math.sin(ang) * (12 + p * 14);
    ctx.globalAlpha = fade * 0.85;
    ctx.drawImage(spriteBakery.getGlow('violet'), bx - 24, by - 24, 48, 48);
    ctx.strokeStyle = '#f43f5e';
    ctx.lineWidth = 5 * fade + 1.5;
    ctx.beginPath();
    ctx.moveTo(bx, by);
    ctx.lineTo(x + Math.cos(ang) * 14, y - 8 + Math.sin(ang) * 10);
    ctx.stroke();
  } else {
    const r = 24 + p * 22;
    ctx.globalAlpha = fade * 0.85;
    ctx.drawImage(spriteBakery.getGlow(cfg.glowKey), x - r, y - 10 - r, r * 2, r * 2);
  }

  ctx.restore();
}


// ==================== HIGH-CRAFT HAND-PAINTED 2.5D WUXIA HERO ====================
function drawWuxiaPlayer(
  ctx: CanvasRenderingContext2D,
  player: PlayerState,
  moving: boolean,
  attackAnim: number,
  time: number,
  options?: {
    overridePos?: { x: number; y: number; facing: number };
    hideName?: boolean;
    hideMount?: boolean;
    activeCast?: ActiveCastVisual | null;
    castRelease?: CastReleaseVisual | null;
  }
) {
  const x = options?.overridePos ? options.overridePos.x : player.x;
  const y = options?.overridePos ? options.overridePos.y : player.y;
  const facing = options?.overridePos ? options.overridePos.facing : player.facing;
  const isStealth = !options?.overridePos && player.buffs.some((b) => b.effects.stealth);
  const cast = !options?.overridePos ? options?.activeCast || null : null;
  const release = !options?.overridePos ? options?.castRelease || null : null;
  const dir = Math.cos(facing) >= 0 ? 1 : -1;
  const breath = moving ? Math.abs(Math.sin(time * 12)) * -3.5 : Math.sin(time * 3.5) * 1.4;
  let lean = moving ? Math.cos(facing) * 0.08 : 0;
  let poseOffX = 0;
  let poseOffY = 0;
  let poseScaleY = 1;
  let shadowCastAlpha = 1;

  if (cast && cast.style !== 'instant') {
    const p = Math.max(0, Math.min(1, cast.progress));
    if (cast.style === 'rogue_shadow') {
      poseOffY = 4.5;
      poseScaleY = 0.87;
      lean = dir * 0.14;
      shadowCastAlpha = 0.9 - p * 0.54; // Fades smoothly into shadow (0.90 -> 0.36) while staying clearly visible!
    } else if (cast.style === 'dark_vortex') {
      poseOffY = 2.5;
      poseScaleY = 0.93;
      lean = dir * 0.08;
    } else if (cast.style === 'polearm_spin') {
      poseOffY = 2;
      poseScaleY = 0.96;
    } else if (cast.style === 'sword_qi') {
      poseOffY = 1;
    } else if (cast.style === 'bard_play') {
      lean = Math.sin(time * 6) * 0.07;
    }
  } else if (release && release.style !== 'instant') {
    const lunge = Math.sin(Math.min(1, release.progress * 1.4) * Math.PI);
    if (release.style === 'rogue_shadow' || release.style === 'polearm_spin' || release.style === 'sword_qi') {
      poseOffX = Math.cos(release.angle) * lunge * 11;
      poseOffY = Math.sin(release.angle) * lunge * 6;
      lean = dir * lunge * 0.16;
    } else if (release.style === 'fire_orb' || release.style === 'ice_crystal') {
      poseOffX = Math.cos(release.angle) * lunge * 6;
      lean = dir * lunge * 0.1;
    }
  }

  ctx.save();
  if (isStealth) ctx.globalAlpha = 0.45;
  else if (shadowCastAlpha < 1) ctx.globalAlpha = shadowCastAlpha;

  // Grounded soft contact shadow
  ctx.drawImage(spriteBakery.getGlow('shadow'), x - 24, y + 8, 48, 20);

  // Active Devil Spirit Flapping Demon Wings + Additive Aura (ZERO shadowBlur!)
  if (player.devilSpiritActive) {
    const isGradeS = player.equipment.devil_spirit?.devilGrade === 'S';
    const dGlowKey: GlowKey = isGradeS ? 'violet' : 'crimson';
    const flap = Math.sin(time * 13) * 14;
    const gr = 58 + Math.sin(time * 9) * 6;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = 0.72;
    ctx.drawImage(spriteBakery.getGlow(dGlowKey), x - gr, y - 10 - gr, gr * 2, gr * 2);
    ctx.restore();

    ctx.save();
    ctx.translate(x, y - 10);
    const wingFill = isGradeS ? '#6b21a8' : '#991b1b';
    const wingEdge = isGradeS ? '#f0abfc' : '#fca5a5';
    for (const side of [-1, 1]) {
      ctx.fillStyle = wingFill;
      ctx.strokeStyle = wingEdge;
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(side * 6, 0);
      ctx.quadraticCurveTo(side * 34, -26 - flap, side * 52, -10 - flap * 0.7);
      ctx.quadraticCurveTo(side * 38, 4 - flap * 0.3, side * 44, 14);
      ctx.quadraticCurveTo(side * 24, 6, side * 6, 10);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }
    ctx.restore();
  }

  // Angel Wing Avatar passive white feathered wings (respects hideAvatar!)
  const showAvatar = !player.hideAvatar;
  if (
    showAvatar &&
    (player.equipment.avatar_attach?.avatarStyle === 'angel' || player.equipment.avatar_dress?.avatarStyle === 'angel')
  ) {
    const flap = Math.sin(time * 5.5) * 6;
    ctx.save();
    ctx.translate(x, y - 10);
    for (const side of [-1, 1]) {
      ctx.fillStyle = '#f8fafc';
      ctx.strokeStyle = '#94a3b8';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.moveTo(side * 6, -2);
      ctx.quadraticCurveTo(side * 30, -22 - flap, side * 42, -4 - flap * 0.5);
      ctx.quadraticCurveTo(side * 32, 10, side * 6, 8);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }
    ctx.restore();
  }

  // Zerk / Hwan Pre-Baked Additive Glow (Zero shadowBlur!)
  if (player.zerkActive) {
    const zGlowKey: GlowKey =
      player.hwanTitle === 1
        ? 'cold'
        : player.hwanTitle === 2
        ? 'crimson'
        : player.hwanTitle === 3
        ? 'gold'
        : player.hwanTitle === 4
        ? 'violet'
        : 'fire';
    const r = 64 + Math.sin(time * 10) * 6;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = 0.72;
    ctx.drawImage(spriteBakery.getGlow(zGlowKey), x - r, y - r, r * 2, r * 2);
    ctx.restore();
  }

  // Snow Shield crystalline sphere with orbiting snowflakes
  if (!options?.overridePos && player.buffs.some((b) => (b.effects.snowShieldPct || 0) > 0)) {
    ctx.strokeStyle = 'rgba(128, 218, 248, 0.82)';
    ctx.fillStyle = 'rgba(116, 208, 240, 0.14)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(x, y - 4, 31, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#e0f7ff';
    for (let k = 0; k < 4; k++) {
      const a = time * 1.9 + (k * Math.PI) / 2;
      ctx.beginPath();
      ctx.arc(x + Math.cos(a) * 31, y - 4 + Math.sin(a) * 31, 2.6, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // Fire Wall: Circle of 6 flickering fire pillars orbiting hero!
  if (!options?.overridePos && player.buffs.some((b) => (b.effects.fireWallHp || 0) > 0)) {
    for (let k = 0; k < 6; k++) {
      const a = time * 1.6 + (k * Math.PI * 2) / 6;
      const fx = x + Math.cos(a) * 38;
      const fy = y + Math.sin(a) * 26;
      const flick = Math.sin(time * 16 + k) * 4;
      ctx.fillStyle = '#ea580c';
      ctx.beginPath();
      ctx.moveTo(fx - 5, fy + 6);
      ctx.quadraticCurveTo(fx, fy - 18 + flick, fx + 5, fy + 6);
      ctx.fill();
      ctx.fillStyle = '#fef08a';
      ctx.beginPath();
      ctx.moveTo(fx - 2.5, fy + 6);
      ctx.quadraticCurveTo(fx, fy - 8 + flick, fx + 2.5, fy + 6);
      ctx.fill();
    }
  }

  // Active Mount underneath
  const activeMount = !options?.hideMount
    ? player.pets.find((p) => p.active && (p.type === 'mount' || p.type === 'transport'))
    : undefined;
  let rideY = 0;
  if (activeMount) {
    rideY = -12;
    const mDef = getPetDef(activeMount.defId);
    ctx.fillStyle = mDef?.color || '#8c4c24';
    ctx.strokeStyle = INK_WARM;
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.ellipse(x, y + 6 + breath * 0.5, 24, 13, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    const dir = Math.cos(facing) >= 0 ? 1 : -1;
    ctx.beginPath();
    ctx.ellipse(x + dir * 20, y - 4 + breath * 0.5, 9, 7, dir * 0.3, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#c83e32';
    ctx.fillRect(x - 10, y - 4 + breath * 0.5, 20, 10);
  }

  const footY = y + 16 + rideY;
  if (cast) {
    drawCastStyleBack(ctx, x, y + rideY, footY, cast, time);
    if (cast.dragonElement) {
      drawCoilingChineseDragon(ctx, x, y + rideY, footY, facing, cast.progress, cast.dragonElement, time, 'back');
    }
  }

  const customPlayer = assetLoader.getSprite(player.race === 'chinese' ? 'player_chinese' : 'player_european');
  if (customPlayer && !options?.overridePos) {
    ctx.drawImage(customPlayer, x - 28 + poseOffX, y - 34 + rideY + breath + poseOffY, 56, 56);
  } else {
    ctx.save();
    ctx.translate(x + poseOffX, y + rideY + breath + poseOffY);
    if (poseScaleY !== 1) ctx.scale(1, poseScaleY);
    ctx.rotate(lean);

    const chest = player.equipment.chest;
    const headEq = player.equipment.head;
    const shoulderEq = player.equipment.shoulder;
    const jobSuit = player.equipment.job_suit;
    const avatarDress = showAvatar ? player.equipment.avatar_dress : undefined;
    const avatarHat = showAvatar ? player.equipment.avatar_hat : undefined;
    const avStyle = avatarDress?.avatarStyle || avatarHat?.avatarStyle;

    const armorClass: 'none' | 'armor' | 'protector' | 'garment' = chest?.armorClass || (chest ? 'protector' : 'none');
    const armorDeg = chest?.degree || 1;
    const pal = getDegreeArmorPalette(armorDeg, armorClass);

    let primaryCloth = pal.main;
    let secondaryCloth = pal.secondary;
    let trimGold = pal.trim;

    // 5 Exclusive F10 Avatar Set Palettes (ONLY when Avatar is not hidden!)
    if (avStyle === 'dragon') {
      primaryCloth = '#c98a1c';
      secondaryCloth = '#991b1b';
      trimGold = '#fef08a';
    } else if (avStyle === 'angel') {
      primaryCloth = '#e2e8f0';
      secondaryCloth = '#f8fafc';
      trimGold = '#bae6fd';
    } else if (avStyle === 'demon') {
      primaryCloth = '#1f1720';
      secondaryCloth = '#3b1525';
      trimGold = '#ef4444';
    } else if (avStyle === 'wuxia') {
      primaryCloth = '#2c3e50';
      secondaryCloth = '#1e293b';
      trimGold = '#d4af37';
    } else if (avStyle === 'persian') {
      primaryCloth = '#0d9488';
      secondaryCloth = '#115e59';
      trimGold = '#fbbf24';
    } else if (avatarDress) {
      primaryCloth = '#c97e2c';
      secondaryCloth = '#9a5b1e';
    }

    if (jobSuit && player.job !== 'none' && showAvatar) {
      primaryCloth = player.job === 'trader' ? '#b8842e' : player.job === 'hunter' ? '#24669c' : '#732424';
    }

    // ==================== 2.5D JX1 WUXIA HEROIC PROPORTIONS (1:3.6 — ZERO CHIBI ROUND HEAD!) ====================
    const clothLight = shadeHex(primaryCloth, 28);
    const clothDark = shadeHex(primaryCloth, -28);

    // 1. Flowing Wuxia Silk Scarf / Cape (Secondary wave motion!)
    const tailDir = facing + Math.PI;
    const wave = Math.sin(time * (moving ? 14 : 4.5)) * 7;
    if (armorClass !== 'none' || avStyle || jobSuit) {
      const capeCol =
        player.job === 'thief' && jobSuit ? '#992222' : avStyle === 'angel' ? '#e0f2fe' : '#b8372c';
      ctx.fillStyle = capeCol;
      ctx.strokeStyle = INK_WARM;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(0, -14);
      ctx.quadraticCurveTo(
        Math.cos(tailDir) * 16 + wave * 0.4,
        -6 + Math.sin(tailDir) * 10,
        Math.cos(tailDir) * 30 + wave,
        8 + Math.sin(tailDir) * 14
      );
      ctx.lineTo(Math.cos(tailDir) * 22 + wave * 0.7, 16 + Math.sin(tailDir) * 12);
      ctx.quadraticCurveTo(Math.cos(tailDir) * 10, 4, 0, -4);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }

    // 2. Articulated Martial Legs & Boots (1:3.6 heroic stance with animated stride!)
    const stride = moving ? Math.sin(time * 14) * 5.2 : 0;
    const legCol = player.equipment.legs ? secondaryCloth : '#3b2b20';
    const bootCol = player.equipment.feet ? shadeHex(secondaryCloth, -20) : '#281d16';
    ctx.strokeStyle = INK_WARM;
    ctx.lineWidth = 1.6;
    // Left leg + boot
    ctx.fillStyle = legCol;
    ctx.beginPath();
    ctx.roundRect(-7.5 + stride * 0.65, 6, 6, 10, 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = bootCol;
    ctx.beginPath();
    ctx.roundRect(-8.2 + stride * 0.85, 13, 7, 5.5, 2.2);
    ctx.fill();
    ctx.stroke();
    // Right leg + boot
    ctx.fillStyle = legCol;
    ctx.beginPath();
    ctx.roundRect(1.5 - stride * 0.65, 6, 6, 10, 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = bootCol;
    ctx.beginPath();
    ctx.roundRect(1.2 - stride * 0.85, 13, 7, 5.5, 2.2);
    ctx.fill();
    ctx.stroke();

    // 3. Heroic Broad-Shouldered Torso & Split Robe Tails (3-Tone Wuxia Shading!)
    ctx.strokeStyle = INK_WARM;
    ctx.lineWidth = 1.9;
    if (armorClass === 'garment' || avStyle === 'dragon' || avStyle === 'angel') {
      // 2-Layer Taoist / Mage Flowing Split Robe with wide sleeves & embroidered hem
      const hemWave = moving ? Math.sin(time * 12) * 2.5 : 0;
      ctx.fillStyle = primaryCloth;
      ctx.beginPath();
      ctx.moveTo(-12.5, -14.5);
      ctx.lineTo(12.5, -14.5);
      ctx.lineTo(10, 1);
      ctx.lineTo(15.5 + hemWave, 15.5);
      ctx.lineTo(2, 13.5);
      ctx.lineTo(0, 7);
      ctx.lineTo(-2, 13.5);
      ctx.lineTo(-15.5 - hemWave, 15.5);
      ctx.lineTo(-10, 1);
      ctx.closePath();
      ctx.fill();
      // 3-Tone Sunlit Left & Shaded Right
      ctx.fillStyle = clothLight;
      ctx.beginPath();
      ctx.moveTo(-11.5, -13.5);
      ctx.lineTo(-1, -13.5);
      ctx.lineTo(-3, 12.5);
      ctx.lineTo(-13.5 - hemWave, 14.5);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = clothDark;
      ctx.beginPath();
      ctx.moveTo(5, -13.5);
      ctx.lineTo(11.5, -13.5);
      ctx.lineTo(14 + hemWave, 14.5);
      ctx.lineTo(6, 12.5);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      // Embroidered golden cloud hem + crossed collar V-lapel
      ctx.strokeStyle = trimGold;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(-13.5 - hemWave, 12.5);
      ctx.lineTo(-3, 11.5);
      ctx.moveTo(3, 11.5);
      ctx.lineTo(13.5 + hemWave, 12.5);
      ctx.moveTo(-5.5, -14);
      ctx.lineTo(1, -4);
      ctx.lineTo(5.5, -14);
      ctx.stroke();
    } else if (armorClass === 'armor') {
      // Heavy Plate Cuirass with Dragon-Scale Embossing & Segmented Tassets
      ctx.fillStyle = primaryCloth;
      ctx.beginPath();
      ctx.moveTo(-13.5, -15);
      ctx.lineTo(13.5, -15);
      ctx.lineTo(10, 2);
      ctx.lineTo(12.5, 13);
      ctx.lineTo(-12.5, 13);
      ctx.lineTo(-10, 2);
      ctx.closePath();
      ctx.fill();
      // 3-Tone metallic specular left / deep shadow right
      ctx.fillStyle = clothLight;
      ctx.beginPath();
      ctx.moveTo(-12.5, -14);
      ctx.lineTo(-1, -14);
      ctx.lineTo(-2, 11);
      ctx.lineTo(-11, 11);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = clothDark;
      ctx.beginPath();
      ctx.moveTo(4, -14);
      ctx.lineTo(12.5, -14);
      ctx.lineTo(11, 11);
      ctx.lineTo(4, 11);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      // Embossed breastplate ridge & dragon-scale horizontal bands
      ctx.strokeStyle = pal.metal;
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(0, -14);
      ctx.lineTo(0, 1);
      ctx.moveTo(-9, -7);
      ctx.lineTo(9, -7);
      ctx.moveTo(-8, -2);
      ctx.lineTo(8, -2);
      ctx.stroke();
    } else if (armorClass === 'protector') {
      // Fitted Wuxia Leather Battle Tunic with Crossed Martial Straps & Split Skirt
      ctx.fillStyle = primaryCloth;
      ctx.beginPath();
      ctx.moveTo(-12.5, -14.5);
      ctx.lineTo(12.5, -14.5);
      ctx.lineTo(9.5, 1.5);
      ctx.lineTo(13, 13.5);
      ctx.lineTo(1, 11.5);
      ctx.lineTo(-1, 11.5);
      ctx.lineTo(-13, 13.5);
      ctx.lineTo(-9.5, 1.5);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = clothLight;
      ctx.beginPath();
      ctx.moveTo(-11.5, -13.5);
      ctx.lineTo(-1, -13.5);
      ctx.lineTo(-2, 11);
      ctx.lineTo(-11.5, 12.5);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.strokeStyle = secondaryCloth;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(-9, -13);
      ctx.lineTo(8.5, 0.5);
      ctx.moveTo(9, -13);
      ctx.lineTo(-8.5, 0.5);
      ctx.stroke();
    } else {
      // Simple Linen Martial Tunic
      ctx.fillStyle = primaryCloth;
      ctx.beginPath();
      ctx.moveTo(-11, -14);
      ctx.lineTo(11, -14);
      ctx.lineTo(9.5, 11);
      ctx.lineTo(-9.5, 11);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }

    // Broad Layered Pauldrons with Brass/Gold Rivets (Heavy Armor or Shoulder Equipment)
    if (armorClass === 'armor' || shoulderEq) {
      const pCol = shoulderEq ? getDegreeArmorPalette(shoulderEq.degree || 1, shoulderEq.armorClass || 'armor').metal : pal.metal;
      ctx.fillStyle = pCol;
      ctx.strokeStyle = INK_WARM;
      ctx.lineWidth = 1.7;
      const pRx = armorClass === 'armor' ? 6.8 : 5.4;
      const pRy = armorClass === 'armor' ? 5.2 : 4.2;
      ctx.beginPath();
      ctx.ellipse(-12.5, -11, pRx, pRy, -0.3, 0, Math.PI * 2);
      ctx.ellipse(12.5, -11, pRx, pRy, 0.3, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = trimGold;
      ctx.beginPath();
      ctx.arc(-12.5, -11, 2, 0, Math.PI * 2);
      ctx.arc(12.5, -11, 2, 0, Math.PI * 2);
      ctx.fill();
    }

    // Jade-Buckled Heroic Waist Sash
    ctx.fillStyle = armorClass === 'none' ? '#8c6d46' : trimGold;
    ctx.fillRect(-10, -0.5, 20, 3.6);
    ctx.strokeStyle = INK_WARM;
    ctx.lineWidth = 1.2;
    ctx.strokeRect(-10, -0.5, 20, 3.6);
    ctx.fillStyle = '#34d399';
    ctx.fillRect(-2.4, -1, 4.8, 4.6);
    ctx.strokeRect(-2.4, -1, 4.8, 4.6);

    // 4. Refined Non-Chibi Heroic Head (Small proportioned oval 1:3.6, crisp jaw, angled eyes & hair/helm!)
    // Neck
    ctx.fillStyle = '#d9b18c';
    ctx.fillRect(-2.6, -18, 5.2, 4.5);
    // Oval Face with 3-tone shading
    ctx.fillStyle = '#f4d2b2';
    ctx.strokeStyle = INK_WARM;
    ctx.lineWidth = 1.7;
    ctx.beginPath();
    ctx.ellipse(0, -24, 6.4, 7.6, 0, 0, Math.PI * 2);
    ctx.fill();
    // Subtle cheek shadow on right side
    ctx.fillStyle = 'rgba(155, 102, 72, 0.24)';
    ctx.beginPath();
    ctx.ellipse(2.6, -23.5, 3.2, 6, 0, -Math.PI * 0.45, Math.PI * 0.45);
    ctx.fill();
    ctx.stroke();

    // Expressive Wuxia Eyes & Angled Eyebrows (NO 2 chibi dots!)
    const lookX = Math.cos(facing) * 1.9;
    ctx.strokeStyle = INK_WARM;
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    // Left eyebrow & sharp eye slit
    ctx.moveTo(-4.2 + lookX, -25.8);
    ctx.lineTo(-1.3 + lookX, -25.1);
    ctx.moveTo(1.3 + lookX, -25.1);
    ctx.lineTo(4.2 + lookX, -25.8);
    ctx.stroke();
    ctx.fillStyle = '#1f1612';
    ctx.fillRect(-3.6 + lookX, -24.2, 2.2, 1.3);
    ctx.fillRect(1.4 + lookX, -24.2, 2.2, 1.3);

    // Thief mask if Thief Suit equipped
    if (jobSuit && player.job === 'thief' && showAvatar) {
      ctx.fillStyle = '#2b1e1b';
      ctx.fillRect(-5.8, -22, 11.6, 4.8);
    }

    // Headgear Priority: Avatar Hat (if not hidden) -> Real Equipped Head -> Traditional Topknot / Hairpin
    if (showAvatar && ((jobSuit && player.job === 'trader') || avStyle === 'wuxia')) {
      // Classic Wuxia Bamboo Rain Hat (Nón lá kiếm hiệp)
      ctx.fillStyle = avStyle === 'wuxia' ? '#7a5832' : '#d6ae63';
      ctx.beginPath();
      ctx.moveTo(-17, -27);
      ctx.quadraticCurveTo(0, -39, 17, -27);
      ctx.quadraticCurveTo(0, -24, -17, -27);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    } else if (showAvatar && avStyle === 'angel') {
      ctx.fillStyle = '#3b2c20';
      ctx.beginPath();
      ctx.arc(0, -26.5, 6.8, Math.PI, 0);
      ctx.fill();
      ctx.strokeStyle = '#fef08a';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.ellipse(0, -37.5, 9.5, 2.8, 0, 0, Math.PI * 2);
      ctx.stroke();
    } else if (showAvatar && avStyle === 'dragon') {
      ctx.fillStyle = '#eab308';
      ctx.fillRect(-8, -34, 16, 6.5);
      ctx.strokeRect(-8, -34, 16, 6.5);
      ctx.fillStyle = '#dc2626';
      ctx.fillRect(-3, -36, 6, 4.5);
    } else if (showAvatar && avStyle === 'demon') {
      ctx.fillStyle = '#1c121a';
      ctx.beginPath();
      ctx.arc(0, -26.5, 7.6, Math.PI, 0);
      ctx.fill();
      ctx.stroke();
      ctx.strokeStyle = '#ef4444';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(-5, -31);
      ctx.lineTo(-10, -39);
      ctx.moveTo(5, -31);
      ctx.lineTo(10, -39);
      ctx.stroke();
    } else if (showAvatar && avStyle === 'persian') {
      ctx.fillStyle = '#0f766e';
      ctx.beginPath();
      ctx.ellipse(0, -29.5, 9.5, 6, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#fbbf24';
      ctx.beginPath();
      ctx.arc(0, -30.5, 2.5, 0, Math.PI * 2);
      ctx.fill();
    } else if (headEq) {
      const hClass = headEq.armorClass || 'protector';
      const hPal = getDegreeArmorPalette(headEq.degree || 1, hClass);
      if (hClass === 'armor') {
        // War Helmet + Cheek Guards + Flowing Crimson Plume
        ctx.fillStyle = hPal.metal;
        ctx.beginPath();
        ctx.arc(0, -26.5, 7.8, Math.PI * 0.9, Math.PI * 0.1);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = hPal.trim;
        ctx.fillRect(-7.5, -28.5, 15, 2.4);
        ctx.fillStyle = '#dc2626';
        ctx.beginPath();
        ctx.moveTo(0, -34);
        ctx.quadraticCurveTo(-7, -40, -11, -33);
        ctx.quadraticCurveTo(-4, -34, 0, -31);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      } else if (hClass === 'garment') {
        // Ancient Wuxia Scholar / Taoist Crown + Jade Pin
        ctx.fillStyle = '#1f1612';
        ctx.beginPath();
        ctx.arc(0, -26.5, 6.8, Math.PI, 0);
        ctx.fill();
        ctx.fillStyle = hPal.main;
        ctx.beginPath();
        ctx.roundRect(-5, -36.5, 10, 7, 2);
        ctx.fill();
        ctx.stroke();
        ctx.strokeStyle = hPal.trim;
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(-9, -33);
        ctx.lineTo(9, -33);
        ctx.stroke();
      } else {
        // Protector Martial Headband + Hair Bun + Fluttering Ribbon
        ctx.fillStyle = player.race === 'chinese' ? '#1f1612' : '#965c29';
        ctx.beginPath();
        ctx.arc(0, -26.5, 6.8, Math.PI, 0);
        ctx.fill();
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(0, -33.5, 3.2, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = hPal.trim;
        ctx.fillRect(-6.8, -29.2, 13.6, 2.8);
        ctx.strokeRect(-6.8, -29.2, 13.6, 2.8);
        ctx.strokeStyle = '#dc2626';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(-6.5, -28);
        ctx.quadraticCurveTo(-13, -26 + Math.sin(time * 8) * 3, -17, -21);
        ctx.stroke();
      }
    } else {
      // Natural Heroic Hair + Ancient Topknot with Jade Hairpin (Chinese) / Swept Locks (European)
      ctx.fillStyle = player.race === 'chinese' ? '#1f1612' : '#965c29';
      ctx.beginPath();
      ctx.arc(0, -26.5, 6.8, Math.PI, 0);
      ctx.fill();
      ctx.stroke();
      if (player.race === 'chinese') {
        ctx.beginPath();
        ctx.arc(0, -33.5, 3.4, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        // Jade hairpin through topknot!
        ctx.strokeStyle = '#5eead4';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(-7, -33.5);
        ctx.lineTo(7, -33.5);
        ctx.stroke();
      }
    }

    // 5. Offhand Painted Shield (ONLY when shield is equipped!)
    if (player.equipment.shield) {
      const sx = Math.cos(facing - 1.25) * 14.5;
      const sy = Math.sin(facing - 1.25) * 9.5;
      drawHeroShield(ctx, sx, sy, player.equipment.shield.degree || 1, player.equipment.shield.plus || 0, trimGold);
    }

    // 6. Build Class Cast / Release Weapon Pose + Articulated Casting Arms!
    let castWeaponPose: CastWeaponPose | undefined;
    if (cast && cast.style !== 'instant') {
      const p = Math.max(0, Math.min(1, cast.progress));
      if (cast.style === 'sword_qi') {
        castWeaponPose = { handX: dir * 11, handY: -4, angle: -Math.PI * 0.5, bladeCharge: p };
      } else if (cast.style === 'polearm_spin') {
        castWeaponPose = { handX: 0, handY: -5, angle: time * (10 + p * 18), spinBlur: p };
      } else if (cast.style === 'bow_draw') {
        const imbCol =
          player.activeImbue === 'fire'
            ? '#ff7a1a'
            : player.activeImbue === 'cold'
            ? '#38bdf8'
            : player.activeImbue === 'lightning'
            ? '#c084fc'
            : player.activeImbue === 'poison'
            ? '#4ade80'
            : '#bef264';
        castWeaponPose = { bowDrawPull: 3 + p * 13, arrowColor: imbCol };
      } else if (cast.style === 'bard_play') {
        castWeaponPose = { handX: dir * 4, handY: -6, angle: dir > 0 ? -0.35 : Math.PI + 0.35 };
      } else {
        castWeaponPose = { tuckSide: true };
      }
    } else if (release && release.style !== 'instant') {
      const r = release.progress;
      if (release.style === 'sword_qi') {
        castWeaponPose = { handX: dir * 14, handY: -3, angle: facing - 1.25 + r * 2.75, bladeCharge: 1 - r };
      } else if (release.style === 'polearm_spin') {
        castWeaponPose = { handX: Math.cos(facing) * (14 + (1 - r) * 8), handY: Math.sin(facing) * 8 - 4, angle: facing };
      } else if (release.style === 'bow_draw') {
        castWeaponPose = { bowDrawPull: 0 };
      } else if (release.style === 'bard_play') {
        castWeaponPose = { handX: dir * 4, handY: -6, angle: dir > 0 ? -0.2 : Math.PI + 0.2 };
      } else {
        castWeaponPose = { tuckSide: true };
      }
    }

    // Distinct Hand-Painted Weapon + Degree Palette + 6-Tier Blade-Hugging Glow + Imbue!
    drawHeroWeapon(ctx, player, facing, attackAnim, time, castWeaponPose);

    // Articulated Class Casting / Release Arms (clearly visible above torso!)
    if (cast && cast.style !== 'instant') {
      drawCastPoseArms(ctx, cast.style, 'cast', cast.progress, dir, time, primaryCloth, trimGold);
    } else if (release && release.style !== 'instant') {
      drawCastPoseArms(ctx, release.style, 'release', release.progress, dir, time, primaryCloth, trimGold);
    }

    ctx.restore();
  }

  // Front layer of Class-Specific Converging Energy + Chinese Coiling Dragon OR Release Flash (ZERO cast progress ring/bar!)
  if (cast) {
    drawCastStyleFront(ctx, x + poseOffX, y + rideY + poseOffY, footY, facing, cast, time);
    if (cast.dragonElement) {
      drawCoilingChineseDragon(
        ctx,
        x + poseOffX,
        y + rideY + poseOffY,
        footY,
        facing,
        cast.progress,
        cast.dragonElement,
        time,
        'front'
      );
    }
  } else if (release) {
    drawCastReleaseFront(ctx, x + poseOffX, y + rideY + poseOffY, release);
  }

  // Return scroll cast bar
  if (!options?.overridePos && player.returnCastTimer > 0) {
    const pct = 1 - player.returnCastTimer / 5;
    ctx.fillStyle = 'rgba(28,19,14,0.85)';
    ctx.fillRect(x - 32, y + 25, 64, 7);
    ctx.fillStyle = '#5cc2e8';
    ctx.fillRect(x - 31, y + 26, 62 * pct, 5);
  }

  // Name & Hwan Title
  if (!options?.hideName) {
    const hwan = HWAN_TITLES[player.hwanTitle] || HWAN_TITLES[0];
    ctx.font = '700 12px "Noto Serif", Georgia, serif';
    ctx.textAlign = 'center';
    ctx.fillStyle = INK_WARM;
    ctx.fillText(player.name, x + 1, y - 37 + rideY);
    ctx.fillStyle = '#fff9ec';
    ctx.fillText(player.name, x, y - 38 + rideY);

    if (player.hwanTitle > 0) {
      ctx.font = '700 10px "Noto Serif", Georgia, serif';
      ctx.fillStyle = hwan.color;
      ctx.fillText(`«${hwan.name}»`, x, y - 50 + rideY);
    }
  }

  ctx.restore();
}


/**
 * Live Paper Doll Preview Renderer for InventoryModal (I).
 * Renders the EXACT same hand-painted hero (Weapon, Shield, Armor, Hat, Avatar, Devil Spirit, +Glow) at 2.35x zoom!
 */
export function renderHeroPaperDoll(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  player: PlayerState,
  time: number
) {
  ctx.clearRect(0, 0, width, height);

  // Atmospheric dark parchment-amber sanctuary backdrop
  const bg = ctx.createRadialGradient(width * 0.5, height * 0.45, 10, width * 0.5, height * 0.5, width * 0.68);
  bg.addColorStop(0, '#3a2a1a');
  bg.addColorStop(0.55, '#1d140e');
  bg.addColorStop(1, '#0f0a07');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, width, height);

  // Ornamental stone pedestal under hero's feet
  const pedY = height * 0.72;
  ctx.fillStyle = 'rgba(196, 152, 72, 0.14)';
  ctx.strokeStyle = 'rgba(214, 168, 86, 0.55)';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.ellipse(width * 0.5, pedY, width * 0.34, 15, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  ctx.strokeStyle = 'rgba(214, 168, 86, 0.28)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.ellipse(width * 0.5, pedY, width * 0.25, 10, 0, 0, Math.PI * 2);
  ctx.stroke();

  // Render live hero scaled up cleanly!
  ctx.save();
  const scale = Math.min(width, height) / 96;
  ctx.translate(width * 0.5, height * 0.58);
  ctx.scale(scale, scale);
  drawWuxiaPlayer(ctx, player, false, 0, time, {
    overridePos: { x: 0, y: 0, facing: 0.28 },
    hideName: true,
    hideMount: true,
  });
  ctx.restore();
}


// ==================== GROUND DECALS (SCORCH / FROST / ELECTRIC / CAST SEAL) ====================
function drawGroundDecals(
  ctx: CanvasRenderingContext2D,
  vfx: VFXSystem,
  minX: number,
  maxX: number,
  minY: number,
  maxY: number,
  time: number
) {
  for (let i = 0; i < vfx.decals.length; i++) {
    const d = vfx.decals[i];
    if (!d.active) continue;
    if (d.x < minX || d.x > maxX || d.y < minY || d.y > maxY) continue;
    const alpha = Math.min(1, (d.life / d.maxLife) * 1.4);
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.translate(d.x, d.y);

    if (d.kind === 'cast_seal') {
      // Soft painterly elemental ground mist under feet (ZERO hard stroked circles!)
      ctx.scale(1, 0.55);
      const glowKey: GlowKey =
        d.color === '#ff6a1a' || d.color === '#ff5500'
          ? 'fire'
          : d.color === '#42c8f5' || d.color === '#38bdf8' || d.color === '#7dd3fc'
          ? 'cold'
          : d.color === '#c084fc' || d.color === '#e879f9'
          ? 'lightning'
          : d.color === '#4ade80' || d.color === '#5eead4'
          ? 'jade'
          : 'gold';
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = alpha * 0.65;
      ctx.drawImage(spriteBakery.getGlow(glowKey), -d.radius * 1.25, -d.radius * 1.25, d.radius * 2.5, d.radius * 2.5);
    } else if (d.kind === 'scorch_fire') {
      // Natural faded soot scorch mark + glowing embers (ZERO hard ring!)
      ctx.scale(1, 0.62);
      const scorchGrad = ctx.createRadialGradient(0, 0, d.radius * 0.1, 0, 0, d.radius);
      scorchGrad.addColorStop(0, 'rgba(24, 10, 6, 0.72)');
      scorchGrad.addColorStop(0.55, 'rgba(38, 16, 10, 0.42)');
      scorchGrad.addColorStop(1, 'rgba(24, 10, 6, 0)');
      ctx.fillStyle = scorchGrad;
      ctx.beginPath();
      ctx.arc(0, 0, d.radius, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = alpha * 0.75;
      ctx.drawImage(spriteBakery.getGlow('fire'), -d.radius * 0.9, -d.radius * 0.9, d.radius * 1.8, d.radius * 1.8);
    } else if (d.kind === 'frost_patch') {
      // Soft feathered frost mist + scattered ice crystals (ZERO hard polygon outline!)
      ctx.scale(1, 0.62);
      const frostGrad = ctx.createRadialGradient(0, 0, d.radius * 0.08, 0, 0, d.radius);
      frostGrad.addColorStop(0, 'rgba(186, 240, 255, 0.48)');
      frostGrad.addColorStop(0.6, 'rgba(100, 200, 245, 0.22)');
      frostGrad.addColorStop(1, 'rgba(100, 200, 245, 0)');
      ctx.fillStyle = frostGrad;
      ctx.beginPath();
      ctx.arc(0, 0, d.radius, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(232, 250, 255, 0.78)';
      for (let k = 0; k < 6; k++) {
        const a = (k * Math.PI) / 3 + 0.3;
        const px = Math.cos(a) * d.radius * 0.55;
        const py = Math.sin(a) * d.radius * 0.55;
        ctx.beginPath();
        ctx.moveTo(px, py - 7);
        ctx.lineTo(px + 4, py);
        ctx.lineTo(px, py + 7);
        ctx.lineTo(px - 4, py);
        ctx.closePath();
        ctx.fill();
      }
    } else if (d.kind === 'electric_ring') {
      // Natural branching crackling lightning arcs on ground + soft violet glow (ZERO circle outline!)
      ctx.scale(1, 0.62);
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = alpha * 0.65;
      ctx.drawImage(spriteBakery.getGlow('lightning'), -d.radius, -d.radius, d.radius * 2, d.radius * 2);
      ctx.globalCompositeOperation = 'source-over';
      ctx.globalAlpha = alpha;
      for (let k = 0; k < 6; k++) {
        const a = (k * Math.PI) / 3 + Math.sin(time * 12 + k) * 0.18;
        const midR = d.radius * 0.48;
        const mx = Math.cos(a + 0.22) * midR;
        const my = Math.sin(a + 0.22) * midR;
        const ex = Math.cos(a - 0.12) * d.radius * 0.92;
        const ey = Math.sin(a - 0.12) * d.radius * 0.92;
        ctx.strokeStyle = '#c084fc';
        ctx.lineWidth = 3.2;
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(mx, my);
        ctx.lineTo(ex, ey);
        ctx.stroke();
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 1.3;
        ctx.stroke();
      }
    } else if (d.kind === 'earth_crack') {
      ctx.strokeStyle = '#d99b43';
      ctx.lineWidth = 3.5;
      for (let k = 0; k < 7; k++) {
        const a = (k * Math.PI * 2) / 7;
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(Math.cos(a) * d.radius * 0.55 + 6, Math.sin(a) * d.radius * 0.45 - 4);
        ctx.lineTo(Math.cos(a) * d.radius, Math.sin(a) * d.radius * 0.7);
        ctx.stroke();
      }
    }
    ctx.restore();
  }
}

// ==================== PAINTERLY CALLIGRAPHY SLASH ARCS, FLYING PROJECTILES & TOP-LAYER VFX ====================
function drawVfxWorld(
  ctx: CanvasRenderingContext2D,
  vfx: VFXSystem,
  minX: number,
  maxX: number,
  minY: number,
  maxY: number,
  time: number
) {
  // 0A. VIỆC E: LAUNCHING CHINESE ENERGY DRAGONS LEADING THE SPELL TOWARD TARGET!
  drawLaunchingDragons(ctx, vfx, time, minX, maxX, minY, maxY);

  // 0B. REAL FLYING SPELL & WEAPON PROJECTILES (ULTRA-VISIBLE, BRIGHT ADDITIVE CORES!)
  for (let i = 0; i < vfx.projectiles.length; i++) {
    const pr = vfx.projectiles[i];
    if (!pr.active) continue;
    if (pr.x < minX - 100 || pr.x > maxX + 100 || pr.y < minY - 100 || pr.y > maxY + 100) continue;

    ctx.save();
    if (pr.style === 'fireball') {
      // Giant Blazing Fireball with comet tail!
      const tailX = pr.x - Math.cos(pr.angle) * 58;
      const tailY = pr.y - Math.sin(pr.angle) * 58;
      ctx.strokeStyle = '#ff6a1a';
      ctx.lineWidth = 18;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(tailX, tailY);
      ctx.lineTo(pr.x, pr.y);
      ctx.stroke();

      ctx.globalCompositeOperation = 'lighter';
      ctx.drawImage(spriteBakery.getGlow('fire'), pr.x - 46, pr.y - 46, 92, 92);
      ctx.drawImage(spriteBakery.getGlow('amber'), pr.x - 26, pr.y - 26, 52, 52);
      ctx.globalCompositeOperation = 'source-over';
      ctx.fillStyle = '#fff9d6';
      ctx.beginPath();
      ctx.arc(pr.x, pr.y, 11, 0, Math.PI * 2);
      ctx.fill();
    } else if (pr.style === 'fire_dragon') {
      // Undulating Fiery Dragon Body + Glowing Head!
      const perpX = -Math.sin(pr.angle);
      const perpY = Math.cos(pr.angle);
      ctx.globalCompositeOperation = 'lighter';
      for (let seg = 0; seg < 7; seg++) {
        const back = seg * 16;
        const wave = Math.sin(pr.life * 22 + seg * 0.9) * 16;
        const sx = pr.x - Math.cos(pr.angle) * back + perpX * wave;
        const sy = pr.y - Math.sin(pr.angle) * back + perpY * wave;
        const sr = Math.max(16, 48 - seg * 4.5);
        ctx.drawImage(spriteBakery.getGlow(seg <= 1 ? 'amber' : 'fire'), sx - sr, sy - sr, sr * 2, sr * 2);
      }
      ctx.globalCompositeOperation = 'source-over';
      ctx.fillStyle = '#fff7cc';
      ctx.beginPath();
      ctx.arc(pr.x, pr.y, 14, 0, Math.PI * 2);
      ctx.fill();
    } else if (pr.style === 'lightning_bolt' || pr.style === 'lightning_serpent') {
      // Crackling Electric Bolt / Serpent Beam!
      const tailLen = pr.style === 'lightning_serpent' ? 120 : 84;
      const tailX = pr.x - Math.cos(pr.angle) * tailLen;
      const tailY = pr.y - Math.sin(pr.angle) * tailLen;
      ctx.globalCompositeOperation = 'lighter';
      ctx.drawImage(spriteBakery.getGlow('lightning'), pr.x - 42, pr.y - 42, 84, 84);
      ctx.globalCompositeOperation = 'source-over';

      // Jagged multi-segment electric bolt
      ctx.strokeStyle = '#c084fc';
      ctx.lineWidth = pr.style === 'lightning_serpent' ? 11 : 8;
      ctx.beginPath();
      ctx.moveTo(tailX, tailY);
      for (let s = 1; s <= 4; s++) {
        const frac = s / 5;
        const jx = tailX + (pr.x - tailX) * frac + (Math.random() - 0.5) * 24;
        const jy = tailY + (pr.y - tailY) * frac + (Math.random() - 0.5) * 24;
        ctx.lineTo(jx, jy);
      }
      ctx.lineTo(pr.x, pr.y);
      ctx.stroke();

      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 3.5;
      ctx.stroke();
    } else if (pr.style === 'ice_bolt') {
      // Crystal Ice Lance with frost halo
      ctx.globalCompositeOperation = 'lighter';
      ctx.drawImage(spriteBakery.getGlow('cold'), pr.x - 38, pr.y - 38, 76, 76);
      ctx.globalCompositeOperation = 'source-over';
      ctx.translate(pr.x, pr.y);
      ctx.rotate(pr.angle);
      ctx.fillStyle = '#bae6fd';
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.moveTo(28, 0);
      ctx.lineTo(-18, -9);
      ctx.lineTo(-10, 0);
      ctx.lineTo(-18, 9);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    } else if (pr.style === 'ice_orb') {
      // Giant Spinning Snow Storm Orb
      ctx.globalCompositeOperation = 'lighter';
      ctx.drawImage(spriteBakery.getGlow('cold'), pr.x - 52, pr.y - 52, 104, 104);
      ctx.globalCompositeOperation = 'source-over';
      ctx.fillStyle = 'rgba(186, 240, 255, 0.85)';
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(pr.x, pr.y, 18, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    } else if (pr.style === 'fly_sword') {
      // Glowing Flying Qi Sword
      const tailX = pr.x - Math.cos(pr.angle) * 65;
      const tailY = pr.y - Math.sin(pr.angle) * 65;
      ctx.strokeStyle = '#7dd3fc';
      ctx.lineWidth = 9;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(tailX, tailY);
      ctx.lineTo(pr.x, pr.y);
      ctx.stroke();
      ctx.globalCompositeOperation = 'lighter';
      ctx.drawImage(spriteBakery.getGlow('cold'), pr.x - 34, pr.y - 34, 68, 68);
      ctx.globalCompositeOperation = 'source-over';
      ctx.translate(pr.x, pr.y);
      ctx.rotate(pr.angle);
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.moveTo(26, 0);
      ctx.lineTo(-14, -6);
      ctx.lineTo(-14, 6);
      ctx.closePath();
      ctx.fill();
    } else if (pr.style === 'dragon_wave') {
      ctx.globalCompositeOperation = 'lighter';
      ctx.drawImage(spriteBakery.getGlow('cold'), pr.x - 46, pr.y - 46, 92, 92);
      ctx.globalCompositeOperation = 'source-over';
      ctx.translate(pr.x, pr.y);
      ctx.rotate(pr.angle);
      ctx.fillStyle = '#172554';
      ctx.strokeStyle = '#60a5fa';
      ctx.lineWidth = 3.5;
      ctx.beginPath();
      ctx.moveTo(36, 0);
      ctx.lineTo(-18, -22);
      ctx.lineTo(-6, 0);
      ctx.lineTo(-18, 22);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    } else if (pr.style === 'thunder_arrow' || pr.style === 'arrow') {
      const tailX = pr.x - Math.cos(pr.angle) * 48;
      const tailY = pr.y - Math.sin(pr.angle) * 48;
      if (pr.style === 'thunder_arrow') {
        ctx.globalCompositeOperation = 'lighter';
        ctx.drawImage(spriteBakery.getGlow('gold'), pr.x - 32, pr.y - 32, 64, 64);
        ctx.globalCompositeOperation = 'source-over';
      }
      ctx.strokeStyle = pr.color;
      ctx.lineWidth = pr.style === 'thunder_arrow' ? 5.5 : 3.5;
      ctx.beginPath();
      ctx.moveTo(tailX, tailY);
      ctx.lineTo(pr.x, pr.y);
      ctx.stroke();
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 1.8;
      ctx.stroke();
    } else {
      ctx.globalCompositeOperation = 'lighter';
      ctx.drawImage(spriteBakery.getGlow('violet'), pr.x - 38, pr.y - 38, 76, 76);
    }
    ctx.restore();
  }

  // 1. Brush-Stroke Calligraphy Slash Arcs (Painterly Sweeping Arcs — ZERO Rigid Closed Circles!)
  for (let i = 0; i < vfx.slashes.length; i++) {
    const s = vfx.slashes[i];
    if (!s.active || s.delay > 0) continue;
    const alpha = s.life / s.maxLife;
    ctx.save();
    ctx.translate(s.x, s.y);
    ctx.globalAlpha = alpha;
    ctx.lineCap = 'round';

    if (s.isCircle) {
      // Three overlapping calligraphic crescent brush strokes instead of a hard closed ring
      const spin = (1 - alpha) * 2.4;
      for (let seg = 0; seg < 3; seg++) {
        const a0 = s.angle + spin + (seg * Math.PI * 2) / 3;
        const r = s.radius * (0.78 + (1 - alpha) * 0.25 - seg * 0.08);
        ctx.strokeStyle = s.color;
        ctx.lineWidth = 14 * alpha + 4;
        ctx.beginPath();
        ctx.arc(0, 0, r, a0, a0 + 1.35);
        ctx.stroke();
        ctx.strokeStyle = s.coreColor;
        ctx.lineWidth = 5 * alpha + 1.5;
        ctx.beginPath();
        ctx.arc(0, 0, r, a0 + 0.12, a0 + 1.2);
        ctx.stroke();
      }
    } else {
      ctx.strokeStyle = s.color;
      ctx.lineWidth = 16 * alpha + 5;
      ctx.beginPath();
      ctx.arc(0, 0, s.radius, s.angle - s.arcHalf, s.angle + s.arcHalf);
      ctx.stroke();

      ctx.strokeStyle = s.coreColor;
      ctx.lineWidth = 6 * alpha + 2;
      ctx.beginPath();
      ctx.arc(0, 0, s.radius, s.angle - s.arcHalf * 0.88, s.angle + s.arcHalf * 0.88);
      ctx.stroke();
    }
    ctx.restore();
  }

  // 2. Signature Per-Skill Nukes & Impact Explosions (100% Organic Hand-Painted — ZERO Hard AoE Outline Circles!)
  for (let i = 0; i < vfx.nukes.length; i++) {
    const n = vfx.nukes[i];
    if (!n.active) continue;
    const progress = 1 - n.life / n.maxLife;
    const alpha = Math.min(1, (n.life / n.maxLife) * 1.5);
    ctx.save();
    ctx.globalAlpha = alpha;

    if (n.kind === 'impact_explosion') {
      // Multi-layered soft painterly bloom + fluttering radial energy plumes (NO outline ring!)
      const r = n.radius * (0.48 + progress * 0.85);
      const gKey: GlowKey =
        n.color === '#ff6a1a' || n.color === '#ff5500' || n.color === '#ff4400'
          ? 'fire'
          : n.color === '#42c8f5' || n.color === '#38bdf8' || n.color === '#7dd3fc'
          ? 'cold'
          : n.color === '#c084fc' || n.color === '#e879f9' || n.color === '#a855f7'
          ? 'lightning'
          : n.color === '#4ade80' || n.color === '#22c55e'
          ? 'jade'
          : 'gold';
      ctx.globalCompositeOperation = 'lighter';
      ctx.drawImage(spriteBakery.getGlow(gKey), n.tx - r * 1.1, n.ty - r * 1.1, r * 2.2, r * 2.2);
      const coreR = r * 0.55 * (1 - progress * 0.5);
      ctx.drawImage(spriteBakery.getGlow('amber'), n.tx - coreR, n.ty - coreR, coreR * 2, coreR * 2);
      ctx.globalCompositeOperation = 'source-over';
      // Organic radiating flame/mist wisps
      for (let k = 0; k < 6; k++) {
        const a = (k * Math.PI) / 3 + progress * 0.9;
        const dist = r * (0.3 + progress * 0.52);
        const wx = n.tx + Math.cos(a) * dist;
        const wy = n.ty + Math.sin(a) * dist * 0.72;
        ctx.globalAlpha = alpha * 0.55;
        ctx.fillStyle = n.color;
        ctx.beginPath();
        ctx.arc(wx, wy, Math.max(3, (1 - progress) * 14), 0, Math.PI * 2);
        ctx.fill();
      }
    } else if (n.kind === 'meteor_shower') {
      // NO red circle outline! Soft warm heat-glow below, then 5 blazing diagonal sky meteors erupting into multi-layered fire & smoke plumes!
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = alpha * 0.55;
      ctx.drawImage(spriteBakery.getGlow('fire'), n.tx - n.radius * 0.9, n.ty - n.radius * 0.58, n.radius * 1.8, n.radius * 1.16);
      ctx.globalCompositeOperation = 'source-over';
      ctx.globalAlpha = alpha;

      const mp = Math.min(1, progress / 0.58);
      for (let m = 0; m < 5; m++) {
        const ox = (m - 2) * (n.radius * 0.26);
        const oy = ((m % 2) - 0.5) * (n.radius * 0.28);
        const mx = n.tx + ox + (1 - mp) * 230;
        const my = n.ty + oy - (1 - mp) * 380;

        if (mp < 0.98) {
          // Fiery meteor comet streak
          ctx.strokeStyle = 'rgba(255, 110, 30, 0.88)';
          ctx.lineWidth = 12;
          ctx.lineCap = 'round';
          ctx.beginPath();
          ctx.moveTo(mx + 62, my - 104);
          ctx.lineTo(mx, my);
          ctx.stroke();
          ctx.strokeStyle = '#fff3b0';
          ctx.lineWidth = 4.5;
          ctx.stroke();
          // Glowing meteor rock core
          ctx.globalCompositeOperation = 'lighter';
          ctx.drawImage(spriteBakery.getGlow('fire'), mx - 46, my - 46, 92, 92);
          ctx.globalCompositeOperation = 'source-over';
          ctx.fillStyle = '#3d1c14';
          ctx.beginPath();
          ctx.arc(mx, my, 11, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      if (progress > 0.42) {
        // Multi-layered natural fireburst + billowing warm smoke clouds!
        const ep = Math.min(1, (progress - 0.42) / 0.58);
        const er = n.radius * (0.55 + ep * 0.65);
        // Soft smoke clouds
        for (let k = 0; k < 6; k++) {
          const a = (k * Math.PI) / 3 + 0.4;
          const sx = n.tx + Math.cos(a) * er * 0.45;
          const sy = n.ty + Math.sin(a) * er * 0.32 - ep * 28;
          ctx.globalAlpha = alpha * 0.34;
          ctx.fillStyle = '#3b2b25';
          ctx.beginPath();
          ctx.arc(sx, sy, 26 + ep * 22, 0, Math.PI * 2);
          ctx.fill();
        }
        // Layered roaring flame glow
        ctx.globalCompositeOperation = 'lighter';
        ctx.globalAlpha = alpha * 0.9;
        ctx.drawImage(spriteBakery.getGlow('fire'), n.tx - er, n.ty - er * 0.82, er * 2, er * 1.64);
        ctx.drawImage(spriteBakery.getGlow('amber'), n.tx - er * 0.55, n.ty - er * 0.55, er * 1.1, er * 1.1);
        ctx.globalCompositeOperation = 'source-over';
      }
    } else if (n.kind === 'flame_cone') {
      // Wizard Salamander Blow: Layered roaring cone of flames & glowing embers (NO hard outline!)
      ctx.translate(n.x, n.y);
      ctx.rotate(n.angle);
      ctx.globalCompositeOperation = 'lighter';
      for (let k = 0; k < 7; k++) {
        const frac = (k + 0.4) / 7;
        const dist = n.radius * frac * (0.55 + progress * 0.55);
        const spread = (Math.sin(k * 2.1 + progress * 9) * 0.32) * dist;
        const plumeR = 24 + frac * 42;
        ctx.globalAlpha = alpha * (0.85 - frac * 0.25);
        ctx.drawImage(spriteBakery.getGlow(k < 3 ? 'amber' : 'fire'), dist - plumeR, spread - plumeR, plumeR * 2, plumeR * 2);
      }
      ctx.globalCompositeOperation = 'source-over';
    } else if (n.kind === 'earth_quake') {
      // Wizard Earth Quake: Cracking ground fissures + flying stone chunks + dust plumes (NO circle!)
      ctx.translate(n.x, n.y);
      ctx.strokeStyle = '#b47a38';
      ctx.lineWidth = 4;
      for (let k = 0; k < 8; k++) {
        const a = (k * Math.PI * 2) / 8 + 0.15;
        const reach = n.radius * (0.35 + progress * 0.65);
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(Math.cos(a + 0.12) * reach * 0.5, Math.sin(a + 0.12) * reach * 0.35);
        ctx.lineTo(Math.cos(a) * reach, Math.sin(a) * reach * 0.68);
        ctx.stroke();
        // Flying rock chunk
        const rx = Math.cos(a) * reach * 0.72;
        const ry = Math.sin(a) * reach * 0.48 - Math.sin(progress * Math.PI) * 36;
        ctx.fillStyle = '#785a3c';
        ctx.strokeStyle = INK_WARM;
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.arc(rx, ry, 7 * (1 - progress * 0.35), 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }
    } else if (n.kind === 'holy_nova') {
      // Cleric Offering / Trial Cross: Radiant golden sky pillar + starburst rays (NO hard ring!)
      ctx.globalCompositeOperation = 'lighter';
      const r = n.radius * (0.65 + progress * 0.55);
      ctx.drawImage(spriteBakery.getGlow('beam_sun'), n.tx - 58, n.ty - 320, 116, 340);
      ctx.drawImage(spriteBakery.getGlow('gold'), n.tx - r, n.ty - r * 0.8, r * 2, r * 1.6);
      ctx.globalCompositeOperation = 'source-over';
      ctx.strokeStyle = '#fef9c3';
      ctx.lineWidth = 3 * (1 - progress) + 1;
      for (let k = 0; k < 8; k++) {
        const a = (k * Math.PI) / 4 + progress * 0.6;
        ctx.beginPath();
        ctx.moveTo(n.tx, n.ty);
        ctx.lineTo(n.tx + Math.cos(a) * r * 0.8, n.ty + Math.sin(a) * r * 0.55);
        ctx.stroke();
      }
    } else if (n.kind === 'snow_storm') {
      // Soft swirling frost mist clouds + erupting crystalline ice spikes (ZERO hard circular outlines!)
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = alpha * 0.85;
      ctx.drawImage(spriteBakery.getGlow('cold'), n.x - n.radius, n.y - n.radius * 0.75, n.radius * 2, n.radius * 1.5);
      // Swirling translucent mist puffs
      for (let k = 0; k < 5; k++) {
        const a = progress * 4.5 + (k * Math.PI * 2) / 5;
        const mx = n.x + Math.cos(a) * n.radius * 0.45;
        const my = n.y + Math.sin(a) * n.radius * 0.32;
        ctx.globalAlpha = alpha * 0.45;
        ctx.drawImage(spriteBakery.getGlow('cold'), mx - 58, my - 46, 116, 92);
      }
      ctx.globalCompositeOperation = 'source-over';
      ctx.globalAlpha = alpha;
      ctx.fillStyle = 'rgba(196, 240, 255, 0.9)';
      ctx.strokeStyle = '#0284c7';
      ctx.lineWidth = 1.8;
      const spikeH = Math.sin(Math.min(1, progress * 1.3) * Math.PI) * 58;
      for (let k = 0; k < 12; k++) {
        const a = (k * Math.PI * 2) / 12 + (k % 2) * 0.2;
        const dist = n.radius * (k % 2 === 0 ? 0.62 : 0.34);
        const sx = n.x + Math.cos(a) * dist;
        const sy = n.y + Math.sin(a) * dist * 0.68;
        ctx.beginPath();
        ctx.moveTo(sx - 9, sy + 7);
        ctx.lineTo(sx, sy - spikeH * (k % 2 === 0 ? 1 : 0.78));
        ctx.lineTo(sx + 9, sy + 7);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      }
    } else if (n.kind === 'chain_lightning' && n.chainPoints.length > 0) {
      const p0 = n.chainPoints[0];
      ctx.strokeStyle = '#c084fc';
      ctx.lineWidth = 14;
      ctx.beginPath();
      ctx.moveTo(p0.x, p0.y - 460);
      ctx.lineTo(p0.x + (Math.random() - 0.5) * 44, p0.y - 230);
      ctx.lineTo(p0.x, p0.y);
      ctx.stroke();
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 5;
      ctx.stroke();

      ctx.globalCompositeOperation = 'lighter';
      ctx.drawImage(spriteBakery.getGlow('lightning'), p0.x - 75, p0.y - 75, 150, 150);
      ctx.globalCompositeOperation = 'source-over';

      for (let k = 0; k < n.chainPoints.length - 1; k++) {
        const a = n.chainPoints[k];
        const b = n.chainPoints[k + 1];
        const mx = (a.x + b.x) / 2 + (Math.random() - 0.5) * 34;
        const my = (a.y + b.y) / 2 + (Math.random() - 0.5) * 34;
        ctx.strokeStyle = '#d8b4fe';
        ctx.lineWidth = 7;
        ctx.beginPath();
        ctx.moveTo(a.x, a.y);
        ctx.lineTo(mx, my);
        ctx.lineTo(b.x, b.y);
        ctx.stroke();
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 2.6;
        ctx.stroke();
      }
    } else if (n.kind === 'stab_beam') {
      ctx.strokeStyle = '#ef4444';
      ctx.lineWidth = 16 * (1 - progress) + 3;
      ctx.beginPath();
      ctx.moveTo(n.x, n.y);
      ctx.lineTo(n.tx + Math.cos(n.angle) * 68, n.ty + Math.sin(n.angle) * 68);
      ctx.stroke();
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 6 * (1 - progress) + 1.5;
      ctx.stroke();
    } else if (n.kind === 'lotus_bloom') {
      ctx.translate(n.x, n.y);
      ctx.rotate(progress * 4.5);
      const rad = n.radius * (0.45 + progress * 0.85);
      for (let k = 0; k < 8; k++) {
        ctx.rotate(Math.PI / 4);
        ctx.fillStyle = k % 2 === 0 ? 'rgba(92, 206, 255, 0.78)' : 'rgba(232, 250, 255, 0.9)';
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.quadraticCurveTo(22, -rad * 0.55, 0, -rad);
        ctx.quadraticCurveTo(-22, -rad * 0.55, 0, 0);
        ctx.fill();
      }
    } else if (n.kind === 'bagua_flash') {
      ctx.translate(n.x, n.y);
      ctx.rotate(progress * 2.4);
      const s = n.radius * (1.35 + progress * 0.5);
      ctx.drawImage(spriteBakery.getRune('unique'), -s / 2, -s / 2, s, s);
    } else if (n.kind === 'spear_thrust') {
      ctx.translate(n.x, n.y);
      ctx.rotate(n.angle);
      for (const off of [-0.22, 0, 0.22]) {
        ctx.save();
        ctx.rotate(off);
        const len = n.radius * (0.7 + progress * 0.85);
        ctx.strokeStyle = '#1f1114';
        ctx.lineWidth = 11;
        ctx.beginPath();
        ctx.moveTo(14, 0);
        ctx.lineTo(len, 0);
        ctx.stroke();
        ctx.strokeStyle = '#f87171';
        ctx.lineWidth = 5.5;
        ctx.stroke();
        ctx.strokeStyle = '#fff5f5';
        ctx.lineWidth = 2;
        ctx.stroke();
        ctx.restore();
      }
    } else if (n.kind === 'dark_cyclone') {
      ctx.translate(n.x, n.y);
      ctx.rotate(progress * 8.5);
      for (let k = 0; k < 3; k++) {
        ctx.strokeStyle = k === 0 ? '#1c0f12' : '#ef4444';
        ctx.lineWidth = 12 - k * 2.5;
        ctx.beginPath();
        ctx.arc(0, 0, n.radius * (0.48 + k * 0.28), k * 2, k * 2 + Math.PI * 1.45);
        ctx.stroke();
      }
    } else if (n.kind === 'glaive_fan') {
      ctx.translate(n.x, n.y);
      ctx.fillStyle = 'rgba(244, 63, 94, 0.34)';
      ctx.strokeStyle = '#fb7185';
      ctx.lineWidth = 7;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.arc(0, 0, n.radius * 1.25, n.angle - 1.25, n.angle + 1.25);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    } else if (n.kind === 'heal_lotus') {
      ctx.translate(n.x, n.y + 8);
      ctx.scale(1, 0.55);
      ctx.rotate(progress * 1.6);
      const r = n.radius * (0.75 + progress * 0.55);
      for (let k = 0; k < 8; k++) {
        ctx.rotate(Math.PI / 4);
        ctx.fillStyle = 'rgba(74, 222, 128, 0.58)';
        ctx.strokeStyle = '#dcfce7';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.quadraticCurveTo(18, -r * 0.5, 0, -r);
        ctx.quadraticCurveTo(-18, -r * 0.5, 0, 0);
        ctx.fill();
        ctx.stroke();
      }
    } else if (n.kind === 'dash_ghost') {
      ctx.fillStyle = 'rgba(216, 180, 254, 0.55)';
      ctx.beginPath();
      ctx.arc(n.x, n.y - 16, 11, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.roundRect(n.x - 11, n.y - 6, 22, 24, 5);
      ctx.fill();
    } else if (n.kind === 'music_wave') {
      // Soft teal-gold harmonic aura bloom (ZERO hard stroked circles!)
      const r = n.radius * (0.35 + progress * 0.72);
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = alpha * 0.72;
      ctx.drawImage(spriteBakery.getGlow('jade'), n.x - r, n.y - r * 0.75, r * 2, r * 1.5);
      ctx.drawImage(spriteBakery.getGlow('gold'), n.x - r * 0.55, n.y - r * 0.45, r * 1.1, r * 0.9);
      ctx.globalCompositeOperation = 'source-over';
    } else if (n.kind === 'holy_beam') {
      ctx.globalCompositeOperation = 'lighter';
      ctx.drawImage(spriteBakery.getGlow('beam_sun'), n.x - 34, n.y - 240, 68, 250);
    } else if (n.kind === 'snow_flash') {
      ctx.globalCompositeOperation = 'lighter';
      ctx.drawImage(spriteBakery.getGlow('cold'), n.x - 54, n.y - 54, 108, 108);
    } else if (n.kind === 'armor_break') {
      ctx.strokeStyle = '#fb923c';
      ctx.lineWidth = 4.5;
      ctx.beginPath();
      ctx.moveTo(n.tx - 24, n.ty - 26);
      ctx.lineTo(n.tx + 24, n.ty + 22);
      ctx.moveTo(n.tx + 24, n.ty - 26);
      ctx.lineTo(n.tx - 24, n.ty + 22);
      ctx.stroke();
    } else if (n.kind === 'ring_burst') {
      // Soft radial aura bloom instead of hard outline circle!
      const r = n.radius * (0.45 + progress * 0.65);
      const gk: GlowKey =
        n.color === '#ff6a1a' || n.color === '#f97316' || n.color === '#ef4444'
          ? 'fire'
          : n.color === '#38bdf8' || n.color === '#7dd3fc' || n.color === '#42c8f5'
          ? 'cold'
          : n.color === '#c084fc' || n.color === '#a855f7' || n.color === '#e879f9'
          ? 'lightning'
          : n.color === '#4ade80' || n.color === '#5eead4'
          ? 'jade'
          : 'gold';
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = alpha * 0.78;
      ctx.drawImage(spriteBakery.getGlow(gk), n.x - r, n.y - r * 0.8, r * 2, r * 1.6);
      ctx.globalCompositeOperation = 'source-over';
    } else if (n.kind === 'cast_converge') {
      // Crisp convergence starburst flash right when rising cast stream hits top of head (ZERO hard circles!)
      const glowKey: GlowKey =
        n.color === '#ff6a1a' || n.color === '#ff5500' || n.color === '#ff4400'
          ? 'fire'
          : n.color === '#42c8f5' || n.color === '#7dd3fc' || n.color === '#38bdf8'
          ? 'cold'
          : n.color === '#c084fc' || n.color === '#e879f9' || n.color === '#d8b4fe'
          ? 'lightning'
          : n.color === '#4ade80' || n.color === '#34d399' || n.color === '#5eead4'
          ? 'jade'
          : n.color === '#a855f7' || n.color === '#a3e635'
          ? 'violet'
          : 'gold';
      const fade = 1 - progress;
      ctx.globalCompositeOperation = 'lighter';
      const gr = n.radius * (0.75 + progress * 0.85);
      ctx.globalAlpha = fade * 0.95;
      ctx.drawImage(spriteBakery.getGlow(glowKey), n.x - gr, n.y - gr, gr * 2, gr * 2);
      // 4-point crisp light flare cross
      const fl = n.radius * (0.55 + progress * 0.6);
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 2.6 * fade + 0.6;
      ctx.beginPath();
      ctx.moveTo(n.x - fl, n.y);
      ctx.lineTo(n.x + fl, n.y);
      ctx.moveTo(n.x, n.y - fl);
      ctx.lineTo(n.x, n.y + fl);
      ctx.stroke();
      ctx.globalCompositeOperation = 'source-over';
    }
    ctx.restore();
  }

  // 3. Pooled Particles
  for (let i = 0; i < vfx.particles.length; i++) {
    const p = vfx.particles[i];
    if (!p.active) continue;
    if (p.x < minX || p.x > maxX || p.y < minY || p.y > maxY) continue;
    ctx.globalAlpha = Math.max(0, p.life / p.maxLife);
    ctx.fillStyle = p.color;
    if (p.kind === 'shard') {
      ctx.beginPath();
      ctx.moveTo(p.x, p.y - p.size * 1.3);
      ctx.lineTo(p.x + p.size, p.y);
      ctx.lineTo(p.x, p.y + p.size * 1.3);
      ctx.lineTo(p.x - p.size, p.y);
      ctx.closePath();
      ctx.fill();
    } else if (p.kind === 'note') {
      ctx.font = `bold ${Math.round(p.size)}px sans-serif`;
      ctx.textAlign = 'center';
      ctx.fillText(i % 2 === 0 ? '♪' : '♫', p.x, p.y);
    } else if (p.kind === 'footstep') {
      ctx.beginPath();
      ctx.ellipse(p.x, p.y, p.size * 1.3, p.size * 0.6, 0, 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.globalAlpha = 1;
}
