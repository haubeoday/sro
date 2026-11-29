// Unified 2.5D Town Geometry, Solid AABB Colliders, 4 Cardinal Gates & Shop Buildings
// Single source of truth shared by:
// - GameEngine.ts (Axis-separated Sliding Collision for player, mounts, allies & monsters)
// - Pathfinding.ts (Gate-aware A* obstacle grid — auto-routes cleanly through N/S/E/W gates!)
// - TerrainChunkCache.ts (Baked stone avenues, octagonal central plaza, lotus canals & moss ground)
// - ProceduralRenderer.ts (Strict 2.5D Y-sorted walls, gatehouses, corner towers, shops & guards!)

import { BiomeType, MapId, WorldZone } from '../types/game';
import { getMapScene } from './worldMap';

export interface SolidRect {
  x: number;
  y: number;
  w: number;
  h: number;
  kind: 'wall' | 'tower' | 'gate_pillar' | 'building' | 'pond';
  townId: string;
}

export type TownArchStyle = 'jangan' | 'donwhang' | 'hotan' | 'tomb' | 'thief';

export type ShopBuildingKind =
  | 'weapon_forge'
  | 'armor_shop'
  | 'potion_house'
  | 'grocery_market'
  | 'warehouse'
  | 'martial_hall'
  | 'trade_guild'
  | 'tavern_elder';

export interface TownWallSegment {
  x: number;
  y: number;
  w: number;
  h: number;
  orientation: 'north' | 'south' | 'west' | 'east';
  sortY: number;
  style: TownArchStyle;
}

export interface TownWatchtower {
  x: number; // center X
  y: number; // base ground Y
  style: TownArchStyle;
  sortY: number;
}

export interface TownGatehouse {
  cx: number;
  cy: number;
  dir: 'north' | 'south' | 'west' | 'east';
  gateHalf: number;
  townShortName: string;
  style: TownArchStyle;
  sortY: number;
}

export interface TownShopBuilding {
  id: string;
  kind: ShopBuildingKind;
  label: string;
  x: number; // center X
  y: number; // ground base Y (for 2.5D Y-sorting!)
  collider: SolidRect;
  style: TownArchStyle;
}

export interface TownPondFeature {
  x: number;
  y: number;
  w: number;
  h: number;
  style: TownArchStyle;
  collider: SolidRect;
}

export interface TownLayout {
  townId: string;
  mapId: MapId;
  zone: WorldZone;
  style: TownArchStyle;
  cx: number;
  cy: number;
  gateHalf: number;
  wallThickness: number;
  walls: TownWallSegment[];
  towers: TownWatchtower[];
  gates: TownGatehouse[];
  buildings: TownShopBuilding[];
  ponds: TownPondFeature[];
  colliders: SolidRect[];
  gateWaypoints: {
    dir: 'north' | 'south' | 'west' | 'east';
    inner: { x: number; y: number };
    outer: { x: number; y: number };
  }[];
}

export function getTownArchStyle(biome: BiomeType, townId: string): TownArchStyle {
  if (townId === 'THIEF' || biome === 'thief_town') return 'thief';
  if (townId === 'T5' || biome === 'town_qin_tomb') return 'tomb';
  if (townId === 'T3' || townId === 'T6' || biome === 'town_hotan') return 'hotan';
  if (townId === 'T2' || townId === 'T4' || biome === 'town_donwhang' || biome === 'town_taklamakan') return 'donwhang';
  return 'jangan';
}

const layoutCacheByMap = new Map<MapId, TownLayout[]>();

function buildTownLayout(z: WorldZone): TownLayout {
  const style = getTownArchStyle(z.biome, z.id);
  const cx = z.x + z.width / 2;
  const cy = z.y + z.height / 2;
  const gateHalf = 104; // 208px wide grand gateway (fits Trade Caravans cleanly!)
  const wallT = 40;

  const walls: TownWallSegment[] = [];
  const towers: TownWatchtower[] = [];
  const gates: TownGatehouse[] = [];
  const buildings: TownShopBuilding[] = [];
  const ponds: TownPondFeature[] = [];
  const colliders: SolidRect[] = [];

  const left = z.x;
  const right = z.x + z.width;
  const top = z.y;
  const bottom = z.y + z.height;

  // 1. CLOSED 4-SIDED CITY WALLS WITH EXACT 4 CARDINAL GATE OPENINGS (N / S / W / E)
  const addWall = (x: number, y: number, w: number, h: number, orientation: TownWallSegment['orientation']) => {
    if (w <= 4 || h <= 4) return;
    walls.push({
      x,
      y,
      w,
      h,
      orientation,
      sortY: orientation === 'north' ? y + h : y + h,
      style,
    });
    colliders.push({ x, y, w, h, kind: 'wall', townId: z.id });
  };

  // North Wall (left & right of North Gate)
  addWall(left, top, cx - gateHalf - left, wallT, 'north');
  addWall(cx + gateHalf, top, right - (cx + gateHalf), wallT, 'north');
  // South Wall (left & right of South Gate)
  addWall(left, bottom - wallT, cx - gateHalf - left, wallT, 'south');
  addWall(cx + gateHalf, bottom - wallT, right - (cx + gateHalf), wallT, 'south');
  // West Wall (top & bottom of West Gate)
  addWall(left, top + wallT, wallT, cy - gateHalf - (top + wallT), 'west');
  addWall(left, cy + gateHalf, wallT, bottom - wallT - (cy + gateHalf), 'west');
  // East Wall (top & bottom of East Gate)
  addWall(right - wallT, top + wallT, wallT, cy - gateHalf - (top + wallT), 'east');
  addWall(right - wallT, cy + gateHalf, wallT, bottom - wallT - (cy + gateHalf), 'east');

  // 2. 4 CORNER WATCHTOWERS CONNECTING THE WALLS
  const cornerCoords: [number, number][] = [
    [left + wallT * 0.5, top + wallT * 0.5],
    [right - wallT * 0.5, top + wallT * 0.5],
    [left + wallT * 0.5, bottom - wallT * 0.5],
    [right - wallT * 0.5, bottom - wallT * 0.5],
  ];
  for (const [tx, ty] of cornerCoords) {
    towers.push({ x: tx, y: ty + 18, style, sortY: ty + 24 });
    colliders.push({ x: tx - 36, y: ty - 30, w: 72, h: 60, kind: 'tower', townId: z.id });
  }

  // 3. 4 GRAND 2.5D GATEHOUSES (North, South, West, East)
  gates.push(
    { cx, cy: top + wallT * 0.5, dir: 'north', gateHalf, townShortName: z.shortName, style, sortY: top + wallT + 4 },
    { cx, cy: bottom - wallT * 0.5, dir: 'south', gateHalf, townShortName: z.shortName, style, sortY: bottom + 4 },
    { cx: left + wallT * 0.5, cy, dir: 'west', gateHalf, townShortName: z.shortName, style, sortY: cy + gateHalf + 4 },
    { cx: right - wallT * 0.5, cy, dir: 'east', gateHalf, townShortName: z.shortName, style, sortY: cy + gateHalf + 4 }
  );

  const gateWaypoints: TownLayout['gateWaypoints'] = [
    { dir: 'north', inner: { x: cx, y: top + wallT + 68 }, outer: { x: cx, y: top - 72 } },
    { dir: 'south', inner: { x: cx, y: bottom - wallT - 68 }, outer: { x: cx, y: bottom + 72 } },
    { dir: 'west', inner: { x: left + wallT + 68, y: cy }, outer: { x: left - 72, y: cy } },
    { dir: 'east', inner: { x: right - wallT - 68, y: cy }, outer: { x: right + 72, y: cy } },
  ];

  // 4. DEDICATED 2.5D NPC SHOP PAVILIONS (Strictly inside the 4 city blocks — zero overlap with NPCs or Avenues!)
  const addShop = (id: string, kind: ShopBuildingKind, label: string, bx: number, by: number, bw = 148, bh = 66) => {
    const collider: SolidRect = {
      x: bx - bw / 2,
      y: by - bh,
      w: bw,
      h: bh,
      kind: 'building',
      townId: z.id,
    };
    buildings.push({ id: `${z.id}_${id}`, kind, label, x: bx, y: by, collider, style });
    colliders.push(collider);
  };

  if (z.id === 'THIEF') {
    addShop('fence_hall', 'tavern_elder', 'Tụ Nghĩa Đường', cx, cy - 115, 168, 70);
    addShop('thief_pot', 'potion_house', 'Tiệm Độc Dược', cx - 230, cy + 190, 146, 64);
    addShop('thief_vault', 'warehouse', 'Kho Chiến Lợi', cx + 230, cy + 190, 146, 64);
  } else {
    // NW Quadrant: Weapon Forge + Armor Shop
    addShop('weapon_forge', 'weapon_forge', 'Tiệm Vũ Khí', cx - 340, cy - 220, 154, 68);
    addShop('armor_shop', 'armor_shop', 'Tiệm Giáp & Trang Sức', cx - 180, cy - 275, 146, 66);
    // NE Quadrant: Potion House + Grocery Market
    addShop('potion_house', 'potion_house', 'Tiệm Dược Phẩm', cx + 180, cy - 275, 146, 66);
    addShop('grocery_market', 'grocery_market', 'Tiệm Tạp Hóa', cx + 340, cy - 220, 154, 68);
    // SW Quadrant: Warehouse + Martial Hall
    addShop('warehouse', 'warehouse', 'Kho Đồ Bảo Quản', cx - 345, cy + 280, 154, 68);
    addShop('martial_hall', 'martial_hall', 'Võ Quán', cx - 180, cy + 335, 146, 66);
    // SE Quadrant: Trade Guild + Elder Tavern
    addShop('trade_guild', 'trade_guild', 'Thương Hội', cx + 180, cy + 335, 146, 66);
    addShop('tavern_elder', 'tavern_elder', 'Tửu Lầu & Phủ Trưởng Lão', cx + 345, cy + 280, 154, 68);

    // Ornamental Stone Lotus Ponds / Oasis Basins in the outer North corners of the town!
    const addPond = (px: number, py: number, pw: number, ph: number) => {
      const collider: SolidRect = { x: px, y: py, w: pw, h: ph, kind: 'pond', townId: z.id };
      ponds.push({ x: px, y: py, w: pw, h: ph, style, collider });
      colliders.push(collider);
    };
    addPond(cx - 480, cy - 475, 150, 82);
    addPond(cx + 330, cy - 475, 150, 82);
  }

  return {
    townId: z.id,
    mapId: z.mapId,
    zone: z,
    style,
    cx,
    cy,
    gateHalf,
    wallThickness: wallT,
    walls,
    towers,
    gates,
    buildings,
    ponds,
    colliders,
    gateWaypoints,
  };
}

export function getTownLayoutsOnMap(mapId: MapId): TownLayout[] {
  const hit = layoutCacheByMap.get(mapId);
  if (hit) return hit;
  const scene = getMapScene(mapId);
  const layouts = scene.zones.filter((z) => z.isTown).map((z) => buildTownLayout(z));
  layoutCacheByMap.set(mapId, layouts);
  return layouts;
}

export function getSolidCollidersOnMap(mapId: MapId): SolidRect[] {
  const layouts = getTownLayoutsOnMap(mapId);
  const all: SolidRect[] = [];
  for (const l of layouts) {
    for (const c of l.colliders) all.push(c);
  }
  return all;
}

export function pointInRectInflated(x: number, y: number, r: SolidRect, pad: number): boolean {
  return x > r.x - pad && x < r.x + r.w + pad && y > r.y - pad && y < r.y + r.h + pad;
}

export function isPointBlocked(mapId: MapId, x: number, y: number, radius = 14): boolean {
  const layouts = getTownLayoutsOnMap(mapId);
  for (let i = 0; i < layouts.length; i++) {
    const l = layouts[i];
    const z = l.zone;
    // Fast town bounding box reject
    if (x < z.x - 60 || x > z.x + z.width + 60 || y < z.y - 60 || y > z.y + z.height + 60) continue;
    for (let j = 0; j < l.colliders.length; j++) {
      if (pointInRectInflated(x, y, l.colliders[j], radius)) return true;
    }
  }
  return false;
}

/**
 * Axis-Separated Sliding Collision Resolution:
 * Guarantees 100% solid walls & buildings (impossible to walk through), while allowing silky-smooth sliding
 * along wall edges when moving diagonally!
 */
export function resolveSlidingCollision(
  mapId: MapId,
  oldX: number,
  oldY: number,
  targetX: number,
  targetY: number,
  radius = 15,
  blockTownSafeInterior = false
): { x: number; y: number; collided: boolean } {
  const layouts = getTownLayoutsOnMap(mapId);
  const totalDist = Math.hypot(targetX - oldX, targetY - oldY);
  const subSteps = Math.max(1, Math.ceil(totalDist / 16)); // Swept sub-stepping prevents tunneling even at 4x speed!

  let curX = oldX;
  let curY = oldY;
  let anyCollided = false;

  const stepDx = (targetX - oldX) / subSteps;
  const stepDy = (targetY - oldY) / subSteps;

  for (let s = 0; s < subSteps; s++) {
    const wantX = curX + stepDx;
    const wantY = curY + stepDy;

    // 1. Resolve X axis independently
    let nextX = wantX;
    for (let i = 0; i < layouts.length; i++) {
      const l = layouts[i];
      const z = l.zone;
      if (
        Math.max(curX, nextX) < z.x - 70 ||
        Math.min(curX, nextX) > z.x + z.width + 70 ||
        curY < z.y - 70 ||
        curY > z.y + z.height + 70
      ) {
        continue;
      }
      if (
        blockTownSafeInterior &&
        pointInRectInflated(nextX, curY, { x: z.x, y: z.y, w: z.width, h: z.height, kind: 'wall', townId: z.id }, radius)
      ) {
        anyCollided = true;
        nextX = curX;
        continue;
      }
      for (let j = 0; j < l.colliders.length; j++) {
        const c = l.colliders[j];
        if (pointInRectInflated(nextX, curY, c, radius)) {
          anyCollided = true;
          if (curX <= c.x - radius) nextX = c.x - radius;
          else if (curX >= c.x + c.w + radius) nextX = c.x + c.w + radius;
          else nextX = curX;
        }
      }
    }
    curX = nextX;

    // 2. Resolve Y axis independently with updated curX (smooth wall sliding!)
    let nextY = wantY;
    for (let i = 0; i < layouts.length; i++) {
      const l = layouts[i];
      const z = l.zone;
      if (
        curX < z.x - 70 ||
        curX > z.x + z.width + 70 ||
        Math.max(curY, nextY) < z.y - 70 ||
        Math.min(curY, nextY) > z.y + z.height + 70
      ) {
        continue;
      }
      if (
        blockTownSafeInterior &&
        pointInRectInflated(curX, nextY, { x: z.x, y: z.y, w: z.width, h: z.height, kind: 'wall', townId: z.id }, radius)
      ) {
        anyCollided = true;
        nextY = curY;
        continue;
      }
      for (let j = 0; j < l.colliders.length; j++) {
        const c = l.colliders[j];
        if (pointInRectInflated(curX, nextY, c, radius)) {
          anyCollided = true;
          if (curY <= c.y - radius) nextY = c.y - radius;
          else if (curY >= c.y + c.h + radius) nextY = c.y + c.h + radius;
          else nextY = curY;
        }
      }
    }
    curY = nextY;
  }

  return { x: curX, y: curY, collided: anyCollided };
}

/**
 * Checks whether a straight line segment (ax,ay)->(bx,by) hits any solid town collider on mapId.
 */
export function segmentHitsTownObstacle(
  mapId: MapId,
  ax: number,
  ay: number,
  bx: number,
  by: number,
  pad = 16
): boolean {
  const dist = Math.hypot(bx - ax, by - ay);
  const steps = Math.max(2, Math.ceil(dist / 24));
  for (let s = 1; s < steps; s++) {
    const t = s / steps;
    if (isPointBlocked(mapId, ax + (bx - ax) * t, ay + (by - ay) * t, pad)) return true;
  }
  return false;
}
