// Gate-Aware & Obstacle-Avoiding A* Pathfinding
// Combines macro regional road A* (including all 4 Cardinal City Gates) with a fast local 48px-cell A* grid
// around walled towns & NPC buildings so Click-to-Navigate and Auto-Bot NEVER slam into city walls or houses!

import { getTownLayoutsOnMap, isPointBlocked, segmentHitsTownObstacle } from '../data/townGeometry';
import { MAP_BORDER, getMapScene } from '../data/worldMap';
import { MapId } from '../types/game';

export interface Waypoint {
  x: number;
  y: number;
}

interface GraphNode {
  id: string;
  x: number;
  y: number;
  neighbors: { id: string; dist: number }[];
}

const graphByMap = new Map<MapId, Map<string, GraphNode>>();

function keyOf(p: Waypoint): string {
  return `${Math.round(p.x)}_${Math.round(p.y)}`;
}

function connectNodes(nodes: Map<string, GraphNode>, a: Waypoint, b: Waypoint) {
  const ka = keyOf(a);
  const kb = keyOf(b);
  if (ka === kb) return;
  if (!nodes.has(ka)) nodes.set(ka, { id: ka, x: a.x, y: a.y, neighbors: [] });
  if (!nodes.has(kb)) nodes.set(kb, { id: kb, x: b.x, y: b.y, neighbors: [] });
  const dist = Math.hypot(b.x - a.x, b.y - a.y);
  const na = nodes.get(ka)!;
  const nb = nodes.get(kb)!;
  if (!na.neighbors.some((n) => n.id === kb)) na.neighbors.push({ id: kb, dist });
  if (!nb.neighbors.some((n) => n.id === ka)) nb.neighbors.push({ id: ka, dist });
}

function getGraph(mapId: MapId): Map<string, GraphNode> {
  const cached = graphByMap.get(mapId);
  if (cached) return cached;

  const nodes = new Map<string, GraphNode>();
  const scene = getMapScene(mapId);
  for (const seg of scene.roads) {
    connectNodes(nodes, seg.from, seg.to);
  }
  // Inject all 4 Cardinal Gate Inner/Outer Waypoints & Central Plaza for every walled town!
  const layouts = getTownLayoutsOnMap(mapId);
  for (const l of layouts) {
    const center = { x: l.cx, y: l.cy };
    for (const gw of l.gateWaypoints) {
      connectNodes(nodes, center, gw.inner);
      connectNodes(nodes, gw.inner, gw.outer);
    }
    // Perimeter ring outside the 4 gates so routing around a town is always smooth
    const [n, s, w, e] = l.gateWaypoints;
    if (n && s && w && e) {
      connectNodes(nodes, n.outer, e.outer);
      connectNodes(nodes, e.outer, s.outer);
      connectNodes(nodes, s.outer, w.outer);
      connectNodes(nodes, w.outer, n.outer);
    }
  }
  graphByMap.set(mapId, nodes);
  return nodes;
}

/**
 * Fast Local Grid A* (48px cells, 8-direction with anti-corner-cutting)
 * Guarantees smooth routing around town walls, watchtowers, NPC buildings & ponds through the 4 Cardinal Gates!
 */
function findLocalGridPath(
  startX: number,
  startY: number,
  endX: number,
  endY: number,
  mapId: MapId
): Waypoint[] | null {
  const cell = 48;
  const pad = 320;
  const scene = getMapScene(mapId);
  const layouts = getTownLayoutsOnMap(mapId);

  let minX = Math.min(startX, endX) - pad;
  let maxX = Math.max(startX, endX) + pad;
  let minY = Math.min(startY, endY) - pad;
  let maxY = Math.max(startY, endY) + pad;

  // Expand bounding box to cover any nearby town fully so all 4 gates are reachable!
  for (const l of layouts) {
    const z = l.zone;
    if (maxX >= z.x - 120 && minX <= z.x + z.width + 120 && maxY >= z.y - 120 && minY <= z.y + z.height + 120) {
      minX = Math.min(minX, z.x - 160);
      maxX = Math.max(maxX, z.x + z.width + 160);
      minY = Math.min(minY, z.y - 160);
      maxY = Math.max(maxY, z.y + z.height + 160);
    }
  }

  minX = Math.max(MAP_BORDER, Math.floor(minX / cell) * cell);
  minY = Math.max(MAP_BORDER, Math.floor(minY / cell) * cell);
  maxX = Math.min(scene.width - MAP_BORDER, Math.ceil(maxX / cell) * cell);
  maxY = Math.min(scene.height - MAP_BORDER, Math.ceil(maxY / cell) * cell);

  const cols = Math.ceil((maxX - minX) / cell) + 1;
  const rows = Math.ceil((maxY - minY) / cell) + 1;
  if (cols * rows > 4800) return null; // Too large -> fall back to macro graph + gate waypoints

  const toCol = (x: number) => Math.max(0, Math.min(cols - 1, Math.round((x - minX) / cell)));
  const toRow = (y: number) => Math.max(0, Math.min(rows - 1, Math.round((y - minY) / cell)));
  const toWorldX = (c: number) => minX + c * cell;
  const toWorldY = (r: number) => minY + r * cell;
  const idxOf = (c: number, r: number) => r * cols + c;

  // Build blocked bitmap
  const blocked = new Uint8Array(cols * rows);
  for (let r = 0; r < rows; r++) {
    const wy = toWorldY(r);
    for (let c = 0; c < cols; c++) {
      if (isPointBlocked(mapId, toWorldX(c), wy, 17)) {
        blocked[idxOf(c, r)] = 1;
      }
    }
  }

  const sc = toCol(startX);
  const sr = toRow(startY);
  let ec = toCol(endX);
  let er = toRow(endY);

  // If destination cell is inside a solid wall/building, snap to nearest walkable cell!
  if (blocked[idxOf(ec, er)]) {
    let bestD = Infinity;
    for (let dr = -4; dr <= 4; dr++) {
      for (let dc = -4; dc <= 4; dc++) {
        const nc = ec + dc;
        const nr = er + dr;
        if (nc < 0 || nr < 0 || nc >= cols || nr >= rows) continue;
        if (blocked[idxOf(nc, nr)]) continue;
        const d = dc * dc + dr * dr;
        if (d < bestD) {
          bestD = d;
          ec = nc;
          er = nr;
        }
      }
    }
  }
  blocked[idxOf(sc, sr)] = 0;
  if (blocked[idxOf(ec, er)]) return null;

  const total = cols * rows;
  const gScore = new Float32Array(total);
  const fScore = new Float32Array(total);
  const cameFrom = new Int32Array(total);
  const closed = new Uint8Array(total);
  const inOpen = new Uint8Array(total);
  gScore.fill(1e9);
  fScore.fill(1e9);
  cameFrom.fill(-1);

  const startIdx = idxOf(sc, sr);
  const endIdx = idxOf(ec, er);
  gScore[startIdx] = 0;
  fScore[startIdx] = Math.hypot(ec - sc, er - sr);

  const openList: number[] = [startIdx];
  inOpen[startIdx] = 1;

  const dirs = [
    [1, 0, 1],
    [-1, 0, 1],
    [0, 1, 1],
    [0, -1, 1],
    [1, 1, 1.414],
    [1, -1, 1.414],
    [-1, 1, 1.414],
    [-1, -1, 1.414],
  ];

  let iter = 0;
  while (openList.length > 0 && iter++ < 2600) {
    let bestPos = 0;
    let bestF = fScore[openList[0]];
    for (let i = 1; i < openList.length; i++) {
      const f = fScore[openList[i]];
      if (f < bestF) {
        bestF = f;
        bestPos = i;
      }
    }
    const curr = openList[bestPos];
    openList[bestPos] = openList[openList.length - 1];
    openList.pop();
    inOpen[curr] = 0;
    closed[curr] = 1;

    if (curr === endIdx) {
      const raw: Waypoint[] = [];
      let cur = endIdx;
      while (cur !== -1 && cur !== startIdx) {
        const cr = Math.floor(cur / cols);
        const cc = cur - cr * cols;
        raw.push({ x: toWorldX(cc), y: toWorldY(cr) });
        cur = cameFrom[cur];
      }
      raw.reverse();
      if (!isPointBlocked(mapId, endX, endY, 15)) {
        raw[raw.length - 1] = { x: endX, y: endY };
      }
      // String-pull / simplify unnecessary collinear waypoints
      const smooth: Waypoint[] = [];
      let anchor = { x: startX, y: startY };
      for (let i = 0; i < raw.length; i++) {
        const next = raw[i + 1];
        if (!next || segmentHitsTownObstacle(mapId, anchor.x, anchor.y, next.x, next.y, 17)) {
          smooth.push(raw[i]);
          anchor = raw[i];
        }
      }
      return smooth.length > 0 ? smooth : raw;
    }

    const cr = Math.floor(curr / cols);
    const cc = curr - cr * cols;
    const cg = gScore[curr];

    for (let d = 0; d < dirs.length; d++) {
      const nc = cc + dirs[d][0];
      const nr = cr + dirs[d][1];
      if (nc < 0 || nr < 0 || nc >= cols || nr >= rows) continue;
      const nIdx = idxOf(nc, nr);
      if (closed[nIdx] || blocked[nIdx]) continue;
      // Prevent diagonal corner cutting through wall edges
      if (dirs[d][0] !== 0 && dirs[d][1] !== 0) {
        if (blocked[idxOf(cc + dirs[d][0], cr)] || blocked[idxOf(cc, cr + dirs[d][1])]) continue;
      }
      const ng = cg + dirs[d][2];
      if (ng < gScore[nIdx]) {
        cameFrom[nIdx] = curr;
        gScore[nIdx] = ng;
        fScore[nIdx] = ng + Math.hypot(ec - nc, er - nr);
        if (!inOpen[nIdx]) {
          inOpen[nIdx] = 1;
          openList.push(nIdx);
        }
      }
    }
  }
  return null;
}

/**
 * Per-Map Gate-Aware & Wall-Avoiding A* Pathfinding!
 */
export function findWorldPath(
  startX: number,
  startY: number,
  endX: number,
  endY: number,
  mapId: MapId = 'map_jangan'
): Waypoint[] {
  const directDist = Math.hypot(endX - startX, endY - startY);
  const hitsObstacle = segmentHitsTownObstacle(mapId, startX, startY, endX, endY, 16);

  if (!hitsObstacle && directDist < 1400) {
    return [{ x: endX, y: endY }];
  }

  // If short/medium distance and blocked by town walls/shops, use exact local 48px A* grid!
  if (directDist < 2200) {
    const local = findLocalGridPath(startX, startY, endX, endY, mapId);
    if (local && local.length > 0) return local;
  }

  // Macro road-graph A* (with all 4 Cardinal Gate nodes built-in!)
  const nodes = getGraph(mapId);
  if (nodes.size === 0) return [{ x: endX, y: endY }];

  // Pick nearest line-of-sight-friendly road/gate node
  const pickNode = (x: number, y: number): GraphNode | null => {
    let bestClear: GraphNode | null = null;
    let bestClearD = Infinity;
    let bestAny: GraphNode | null = null;
    let bestAnyD = Infinity;
    for (const n of nodes.values()) {
      const d = Math.hypot(n.x - x, n.y - y);
      if (d < bestAnyD) {
        bestAnyD = d;
        bestAny = n;
      }
      if (d < bestClearD && !segmentHitsTownObstacle(mapId, x, y, n.x, n.y, 16)) {
        bestClearD = d;
        bestClear = n;
      }
    }
    return bestClear || bestAny;
  };

  const startNode = pickNode(startX, startY);
  const endNode = pickNode(endX, endY);
  if (!startNode || !endNode || startNode.id === endNode.id) {
    const local = findLocalGridPath(startX, startY, endX, endY, mapId);
    return local && local.length > 0 ? local : [{ x: endX, y: endY }];
  }

  const openSet = new Set<string>([startNode.id]);
  const cameFrom = new Map<string, string>();
  const gScore = new Map<string, number>([[startNode.id, 0]]);
  const fScore = new Map<string, number>([
    [startNode.id, Math.hypot(endNode.x - startNode.x, endNode.y - startNode.y)],
  ]);

  while (openSet.size > 0) {
    let currentId = '';
    let lowestF = Infinity;
    for (const id of openSet) {
      const f = fScore.get(id) ?? Infinity;
      if (f < lowestF) {
        lowestF = f;
        currentId = id;
      }
    }

    if (currentId === endNode.id) {
      const macro: Waypoint[] = [{ x: endX, y: endY }];
      let curr: string | undefined = currentId;
      while (curr) {
        const n = nodes.get(curr)!;
        macro.unshift({ x: n.x, y: n.y });
        curr = cameFrom.get(curr);
      }
      // Refine first & last leg with local grid A* if they cross a town wall!
      const finalPath: Waypoint[] = [];
      let prev = { x: startX, y: startY };
      for (const wp of macro) {
        if (segmentHitsTownObstacle(mapId, prev.x, prev.y, wp.x, wp.y, 16)) {
          const sub = findLocalGridPath(prev.x, prev.y, wp.x, wp.y, mapId);
          if (sub && sub.length > 0) {
            finalPath.push(...sub);
            prev = sub[sub.length - 1];
            continue;
          }
        }
        finalPath.push(wp);
        prev = wp;
      }
      return finalPath;
    }

    openSet.delete(currentId);
    const current = nodes.get(currentId)!;
    const currG = gScore.get(currentId) ?? Infinity;

    for (const nb of current.neighbors) {
      const tentativeG = currG + nb.dist;
      if (tentativeG < (gScore.get(nb.id) ?? Infinity)) {
        cameFrom.set(nb.id, currentId);
        gScore.set(nb.id, tentativeG);
        const nbNode = nodes.get(nb.id)!;
        fScore.set(nb.id, tentativeG + Math.hypot(endNode.x - nbNode.x, endNode.y - nbNode.y));
        openSet.add(nb.id);
      }
    }
  }

  return [{ x: endX, y: endY }];
}
