// Hand-Painted 2.5D Wuxia Terrain Offscreen Chunk Cache (JX1 / Võ Lâm Truyền Kỳ Style)
// Bakes 512x512 px chunks with LRU eviction per MapSceneDef:
// - Classic Wuxia earthy palette (mossy grass, alluvial soil, blue-grey town slate, glazed tiles)
// - Layered hand-painted grass tufts, wildflowers, mossy rocks, curving dirt trails
// - 2.5D city walls with vertical stone brick face, battlements (lỗ châu mai), 45° cast shadows & arched gates with town plaques
// - Yellow River stone embankments, multi-tier ripples, lotus pads, reeds & arched stone bridge details
// - ZERO ctx.shadowBlur (locked 60 FPS!)

import { getTownLayoutsOnMap } from '../data/townGeometry';
import { MAP_BORDER, getMapScene } from '../data/worldMap';
import { BiomeType, GraphicsQuality, MapId } from '../types/game';
import { INK_SOFT, INK_WARM, spriteBakery } from './SpriteBakery';

export const CHUNK_SIZE = 512;

interface ChunkEntry {
  key: string;
  cx: number;
  cy: number;
  canvas: HTMLCanvasElement;
  lastUsed: number;
}

// Classic Võ Lâm Truyền Kỳ (JX1) Earthy Wuxia Palette
const PAINTERLY_BIOME: Record<
  BiomeType,
  { base: string; wash1: string; wash2: string; accent: string; stroke: string; highlight: string }
> = {
  town_jangan: { base: '#8e887a', wash1: '#7a7568', wash2: '#a29b8b', accent: '#5a6e46', stroke: '#555046', highlight: '#b8b09e' },
  plains: { base: '#596e3d', wash1: '#485c31', wash2: '#6d824b', accent: '#998b5b', stroke: '#3a4c25', highlight: '#899f5c' },
  tomb_ruins: { base: '#555359', wash1: '#434147', wash2: '#68646b', accent: '#49634c', stroke: '#323036', highlight: '#7d7980' },
  town_donwhang: { base: '#b08f62', wash1: '#9b7b50', wash2: '#c2a274', accent: '#7f5734', stroke: '#735737', highlight: '#d4b78a' },
  desert: { base: '#ba8d52', wash1: '#a37841', wash2: '#cc9f62', accent: '#8e5d33', stroke: '#7d572c', highlight: '#deb67c' },
  cave_stone: { base: '#443c45', wash1: '#352e37', wash2: '#544a57', accent: '#655647', stroke: '#272129', highlight: '#6b606e' },
  town_hotan: { base: '#b39b74', wash1: '#9f8761', wash2: '#c4ae88', accent: '#317c70', stroke: '#786344', highlight: '#d9c6a0' },
  oasis_jungle: { base: '#436949', wash1: '#35573c', wash2: '#567e55', accent: '#2f7c72', stroke: '#27452d', highlight: '#719b65' },
  snow_mountain: { base: '#c4d5de', wash1: '#adc3d0', wash2: '#dce8ee', accent: '#7e9cb0', stroke: '#7c96a8', highlight: '#eff6fa' },
  town_taklamakan: { base: '#a67548', wash1: '#91633a', wash2: '#ba8858', accent: '#7e482b', stroke: '#6c4727', highlight: '#cfa070' },
  deep_desert: { base: '#a86c3b', wash1: '#925a2e', wash2: '#be804d', accent: '#7f4326', stroke: '#6d3f1d', highlight: '#d49863' },
  roc_mountain: { base: '#5d5569', wash1: '#4c4557', wash2: '#70677d', accent: '#7f6e58', stroke: '#3c3647', highlight: '#8a8096' },
  town_qin_tomb: { base: '#62565e', wash1: '#51474d', wash2: '#75686f', accent: '#426858', stroke: '#3a3238', highlight: '#8a7c84' },
  qin_tomb: { base: '#453947', wash1: '#372d39', wash2: '#554757', accent: '#366353', stroke: '#29212a', highlight: '#69586b' },
  samarkand: { base: '#6e7c4e', wash1: '#5d6b40', wash2: '#83915e', accent: '#ab925d', stroke: '#485430', highlight: '#9ca873' },
  thief_town: { base: '#63413a', wash1: '#51342e', wash2: '#755048', accent: '#82342b', stroke: '#3d2520', highlight: '#8c645a' },
};

function seededRand(seed: number) {
  let s = Math.abs(seed) % 2147483647 || 1;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

export class TerrainChunkCache {
  private cache = new Map<string, ChunkEntry>();
  private maxChunks = 24;
  private quality: GraphicsQuality = 'medium';
  private activeMapId: MapId = 'map_jangan';

  public setMap(mapId: MapId) {
    if (this.activeMapId !== mapId) {
      this.activeMapId = mapId;
      this.cache.clear();
    }
  }

  public setQuality(q: GraphicsQuality) {
    if (this.quality !== q) {
      this.quality = q;
      this.cache.clear();
    }
  }

  public clear() {
    this.cache.clear();
  }

  public getChunk(cx: number, cy: number, now: number, mapId?: MapId): HTMLCanvasElement {
    if (mapId && mapId !== this.activeMapId) {
      this.setMap(mapId);
    }
    const key = `${this.activeMapId}:${cx},${cy}`;
    const hit = this.cache.get(key);
    if (hit) {
      hit.lastUsed = now;
      return hit.canvas;
    }

    const canvas = this.bakeChunk(cx, cy, this.activeMapId);
    this.cache.set(key, { key, cx, cy, canvas, lastUsed: now });

    if (this.cache.size > this.maxChunks) {
      let oldestKey = '';
      let oldestTime = Infinity;
      for (const [k, entry] of this.cache) {
        if (entry.lastUsed < oldestTime) {
          oldestTime = entry.lastUsed;
          oldestKey = k;
        }
      }
      if (oldestKey) this.cache.delete(oldestKey);
    }

    return canvas;
  }

  private bakeChunk(cx: number, cy: number, mapId: MapId): HTMLCanvasElement {
    const c = document.createElement('canvas');
    c.width = CHUNK_SIZE;
    c.height = CHUNK_SIZE;
    const ctx = c.getContext('2d')!;
    const scene = getMapScene(mapId);

    const worldX = cx * CHUNK_SIZE;
    const worldY = cy * CHUNK_SIZE;
    const rand = seededRand(cx * 73856093 ^ cy * 19349663 ^ mapId.length * 9187);

    // Base regional earth tone
    ctx.fillStyle = scene.baseColor;
    ctx.fillRect(0, 0, CHUNK_SIZE, CHUNK_SIZE);

    ctx.save();
    ctx.translate(-worldX, -worldY);

    // ==================== 1. PAINT OVERLAPPING ZONES (CLASSIC WUXIA BRUSHWORK) ====================
    for (const z of scene.zones) {
      if (
        z.x + z.width < worldX - 60 ||
        z.x > worldX + CHUNK_SIZE + 60 ||
        z.y + z.height < worldY - 60 ||
        z.y > worldY + CHUNK_SIZE + 60
      ) {
        continue;
      }

      const pal = PAINTERLY_BIOME[z.biome] || PAINTERLY_BIOME.plains;
      const ix = Math.max(z.x, worldX);
      const iy = Math.max(z.y, worldY);
      const iw = Math.min(z.x + z.width, worldX + CHUNK_SIZE) - ix;
      const ih = Math.min(z.y + z.height, worldY + CHUNK_SIZE) - iy;

      if (iw > 0 && ih > 0) {
        ctx.fillStyle = pal.base;
        ctx.fillRect(ix, iy, iw, ih);

        // Soft organic gouache terrain washes (3-tone earthy variation)
        const washCount = this.quality === 'low' ? 7 : 16;
        for (let i = 0; i < washCount; i++) {
          const bx = ix + rand() * iw;
          const by = iy + rand() * ih;
          const rx = 44 + rand() * 105;
          const ry = 26 + rand() * 68;
          ctx.fillStyle = i % 3 === 0 ? pal.wash1 : i % 3 === 1 ? pal.wash2 : pal.accent;
          ctx.globalAlpha = i % 3 === 2 ? 0.16 : 0.32;
          ctx.beginPath();
          ctx.ellipse(bx, by, rx, ry, rand() * Math.PI, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.globalAlpha = 1;
      }

      if (z.isTown) {
        // 1A. Classic JX1 Hand-Laid Blue-Grey Slate Courtyard Flagstones with moss crevices & cracks
        if (iw > 0 && ih > 0) {
          const tileW = 54;
          const tileH = 38;
          const sx = Math.floor(ix / tileW) * tileW - tileW;
          const sy = Math.floor(iy / tileH) * tileH - tileH;
          for (let ty = sy; ty < iy + ih + tileH; ty += tileH) {
            const rowIdx = Math.round(ty / tileH);
            const offX = (rowIdx & 1) * (tileW * 0.5);
            for (let tx = sx; tx < ix + iw + tileW; tx += tileW) {
              const px = tx + offX;
              const py = ty;
              if (px + tileW < z.x + 26 || px > z.x + z.width - 26 || py + tileH < z.y + 26 || py > z.y + z.height - 26) {
                continue;
              }
              const hSeed = Math.abs(Math.sin(px * 12.9898 + py * 78.233) * 43758.5453) % 1;
              // Stone slab 3-tone shading
              ctx.fillStyle = hSeed < 0.33 ? pal.wash1 : hSeed < 0.72 ? pal.base : pal.wash2;
              ctx.fillRect(px + 1.5, py + 1.5, tileW - 3, tileH - 3);
              // Top-left sunlit bevel
              ctx.strokeStyle = pal.highlight;
              ctx.globalAlpha = 0.42;
              ctx.lineWidth = 1;
              ctx.beginPath();
              ctx.moveTo(px + 2, py + tileH - 3);
              ctx.lineTo(px + 2, py + 2);
              ctx.lineTo(px + tileW - 3, py + 2);
              ctx.stroke();
              // Dark mortar seam
              ctx.strokeStyle = pal.stroke;
              ctx.globalAlpha = 0.55;
              ctx.strokeRect(px + 1, py + 1, tileW - 2, tileH - 2);
              // Occasional ancient stone crack or moss tuft in crevice
              if (hSeed > 0.84) {
                ctx.fillStyle = pal.accent;
                ctx.globalAlpha = 0.52;
                ctx.fillRect(px + 2, py + tileH - 5, 9, 3.5);
              } else if (hSeed < 0.12) {
                ctx.strokeStyle = INK_SOFT;
                ctx.globalAlpha = 0.38;
                ctx.beginPath();
                ctx.moveTo(px + 10, py + 10);
                ctx.lineTo(px + 22, py + 18);
                ctx.lineTo(px + 28, py + 15);
                ctx.stroke();
              }
            }
          }
          ctx.globalAlpha = 1;
        }

        // 1B. Grand Cross-Shaped Stone Avenues (Đại lộ chữ thập nối 4 Cổng) with White Stone Curbs!
        const tcx = z.x + z.width / 2;
        const tcy = z.y + z.height / 2;
        const aveHalf = 88;
        const curbCol = z.biome === 'town_hotan' ? '#ece4d0' : z.biome === 'town_donwhang' ? '#e5cfa3' : '#d5d0c3';
        const aveCol = z.biome === 'town_hotan' ? '#c8b896' : z.biome === 'town_donwhang' ? '#ba9563' : '#7b8285';
        const aveLight = z.biome === 'town_hotan' ? '#d8c9a8' : z.biome === 'town_donwhang' ? '#cca774' : '#949c9e';

        // North-South & East-West Grand Avenues
        ctx.fillStyle = aveCol;
        ctx.fillRect(tcx - aveHalf, z.y + 18, aveHalf * 2, z.height - 36);
        ctx.fillRect(z.x + 18, tcy - aveHalf, z.width - 36, aveHalf * 2);
        // Large center avenue paving slabs
        ctx.fillStyle = aveLight;
        ctx.globalAlpha = 0.35;
        ctx.fillRect(tcx - aveHalf + 22, z.y + 20, (aveHalf - 22) * 2, z.height - 40);
        ctx.fillRect(z.x + 20, tcy - aveHalf + 22, z.width - 40, (aveHalf - 22) * 2);
        ctx.globalAlpha = 1;
        // White Carved Stone Curbs flanking the 4 avenues
        ctx.fillStyle = curbCol;
        ctx.strokeStyle = INK_SOFT;
        ctx.lineWidth = 1.4;
        for (const side of [-1, 1]) {
          // N-S curbs (broken at central plaza)
          ctx.fillRect(tcx + side * aveHalf - 4, z.y + 28, 8, tcy - 185 - (z.y + 28));
          ctx.strokeRect(tcx + side * aveHalf - 4, z.y + 28, 8, tcy - 185 - (z.y + 28));
          ctx.fillRect(tcx + side * aveHalf - 4, tcy + 185, 8, z.y + z.height - 28 - (tcy + 185));
          ctx.strokeRect(tcx + side * aveHalf - 4, tcy + 185, 8, z.y + z.height - 28 - (tcy + 185));
          // E-W curbs (broken at central plaza)
          ctx.fillRect(z.x + 28, tcy + side * aveHalf - 4, tcx - 185 - (z.x + 28), 8);
          ctx.strokeRect(z.x + 28, tcy + side * aveHalf - 4, tcx - 185 - (z.x + 28), 8);
          ctx.fillRect(tcx + 185, tcy + side * aveHalf - 4, z.x + z.width - 28 - (tcx + 185), 8);
          ctx.strokeRect(tcx + 185, tcy + side * aveHalf - 4, z.x + z.width - 28 - (tcx + 185), 8);
        }

        // Hotan / Donwhang woven market carpets beside the avenues
        if (z.biome === 'town_hotan' || z.biome === 'town_donwhang') {
          const rugCol = z.biome === 'town_hotan' ? '#1f6e6a' : '#8c2d23';
          const rugTrim = '#e5be63';
          for (const [rx, ry] of [
            [tcx - 180, tcy - 220],
            [tcx + 180, tcy - 220],
            [tcx - 180, tcy + 215],
            [tcx + 180, tcy + 215],
          ]) {
            ctx.fillStyle = rugCol;
            ctx.strokeStyle = rugTrim;
            ctx.lineWidth = 2.2;
            ctx.fillRect(rx - 44, ry - 16, 88, 32);
            ctx.strokeRect(rx - 44, ry - 16, 88, 32);
            ctx.strokeRect(rx - 36, ry - 10, 72, 20);
          }
        }

        // 1C. Central Octagonal Imperial Plaza (Quảng Trường Bát Giác Trung Tâm) + Corner Planters!
        if (
          tcx + 250 >= worldX &&
          tcx - 250 <= worldX + CHUNK_SIZE &&
          tcy + 250 >= worldY &&
          tcy - 250 <= worldY + CHUNK_SIZE
        ) {
          const drawOctagon = (r: number) => {
            ctx.beginPath();
            for (let k = 0; k < 8; k++) {
              const a = (k * Math.PI) / 4 + Math.PI / 8;
              const px = tcx + Math.cos(a) * r;
              const py = tcy + Math.sin(a) * r;
              if (k === 0) ctx.moveTo(px, py);
              else ctx.lineTo(px, py);
            }
            ctx.closePath();
          };
          // Outer stepped stone octagon
          ctx.fillStyle = z.biome === 'town_hotan' ? '#d4c39e' : '#9c978b';
          drawOctagon(198);
          ctx.fill();
          ctx.strokeStyle = '#5c5244';
          ctx.lineWidth = 4;
          ctx.stroke();

          // Inner carved marble/bronze octagon
          ctx.fillStyle = z.biome === 'town_hotan' ? 'rgba(42, 138, 130, 0.22)' : 'rgba(206, 174, 108, 0.24)';
          drawOctagon(172);
          ctx.fill();
          ctx.strokeStyle = '#c8a45d';
          ctx.lineWidth = 2.4;
          ctx.stroke();

          // 8 Radial Flagstone Spokes
          ctx.strokeStyle = 'rgba(84, 68, 44, 0.44)';
          ctx.lineWidth = 2;
          for (let k = 0; k < 8; k++) {
            const a = (k * Math.PI) / 4;
            ctx.beginPath();
            ctx.moveTo(tcx + Math.cos(a) * 62, tcy + Math.sin(a) * 62);
            ctx.lineTo(tcx + Math.cos(a) * 172, tcy + Math.sin(a) * 172);
            ctx.stroke();
          }

          // Central Circular Carved Teleport Dais Base
          ctx.fillStyle = '#aba291';
          ctx.beginPath();
          ctx.arc(tcx, tcy, 62, 0, Math.PI * 2);
          ctx.fill();
          ctx.strokeStyle = '#a8823c';
          ctx.lineWidth = 3.2;
          ctx.stroke();
          ctx.fillStyle = 'rgba(56, 189, 248, 0.14)';
          ctx.beginPath();
          ctx.arc(tcx, tcy, 46, 0, Math.PI * 2);
          ctx.fill();

          // 4 Symmetric Stone Flower Planters at Plaza Corners
          for (const [dx, dy] of [
            [-132, -132],
            [132, -132],
            [-132, 132],
            [132, 132],
          ]) {
            const px = tcx + dx;
            const py = tcy + dy;
            ctx.fillStyle = 'rgba(22, 14, 11, 0.3)';
            ctx.beginPath();
            ctx.ellipse(px + 6, py + 6, 20, 14, 0, 0, Math.PI * 2);
            ctx.fill();
            ctx.fillStyle = '#8b8375';
            ctx.strokeStyle = INK_WARM;
            ctx.lineWidth = 1.8;
            ctx.beginPath();
            ctx.roundRect(px - 18, py - 14, 36, 28, 5);
            ctx.fill();
            ctx.stroke();
            ctx.fillStyle = '#476e36';
            ctx.beginPath();
            ctx.ellipse(px, py - 2, 13, 9, 0, 0, Math.PI * 2);
            ctx.fill();
            ctx.fillStyle = z.biome === 'town_jangan' ? '#f5b8c6' : '#fde047';
            ctx.beginPath();
            ctx.arc(px - 4, py - 4, 2.4, 0, Math.PI * 2);
            ctx.arc(px + 5, py - 1, 2.4, 0, Math.PI * 2);
            ctx.arc(px, py + 3, 2.2, 0, Math.PI * 2);
            ctx.fill();
          }
        }

        // 1D. Ornamental Stone Lotus Ponds / Oasis Basins inside Town (matched 1:1 with TownLayout.ponds!)
        const townLayout = getTownLayoutsOnMap(mapId).find((l) => l.townId === z.id);
        if (townLayout) {
          for (const pond of townLayout.ponds) {
            if (
              pond.x + pond.w + 20 < worldX ||
              pond.x - 20 > worldX + CHUNK_SIZE ||
              pond.y + pond.h + 20 < worldY ||
              pond.y - 20 > worldY + CHUNK_SIZE
            ) {
              continue;
            }
            // Carved stone embankment rim
            ctx.fillStyle = '#8a8274';
            ctx.strokeStyle = INK_WARM;
            ctx.lineWidth = 2.2;
            ctx.beginPath();
            ctx.roundRect(pond.x - 6, pond.y - 6, pond.w + 12, pond.h + 12, 12);
            ctx.fill();
            ctx.stroke();
            // Deep emerald / turquoise water fill
            ctx.fillStyle = pond.style === 'hotan' ? '#1c8085' : '#236368';
            ctx.beginPath();
            ctx.roundRect(pond.x, pond.y, pond.w, pond.h, 8);
            ctx.fill();
            ctx.stroke();
            // Sunlit inner water band & ripples
            ctx.fillStyle = pond.style === 'hotan' ? '#36a8ad' : '#35858a';
            ctx.beginPath();
            ctx.roundRect(pond.x + 8, pond.y + 8, pond.w - 16, pond.h - 16, 6);
            ctx.fill();
            ctx.strokeStyle = 'rgba(215, 245, 242, 0.45)';
            ctx.lineWidth = 1.5;
            for (let wy = pond.y + 18; wy < pond.y + pond.h - 12; wy += 16) {
              ctx.beginPath();
              ctx.moveTo(pond.x + 14, wy);
              ctx.quadraticCurveTo(pond.x + pond.w * 0.5, wy - 4, pond.x + pond.w - 14, wy + 2);
              ctx.stroke();
            }
            // Floating Lotus Pads & Pink Blossoms
            for (const [lx, ly, hasFlower] of [
              [pond.x + 32, pond.y + 26, true],
              [pond.x + 56, pond.y + 52, false],
              [pond.x + pond.w - 34, pond.y + 30, true],
              [pond.x + pond.w - 52, pond.y + 58, false],
            ] as [number, number, boolean][]) {
              ctx.fillStyle = '#387542';
              ctx.strokeStyle = INK_WARM;
              ctx.lineWidth = 1.2;
              ctx.beginPath();
              ctx.arc(lx, ly, 9, 0.25, Math.PI * 1.9);
              ctx.lineTo(lx, ly);
              ctx.closePath();
              ctx.fill();
              ctx.stroke();
              if (hasFlower) {
                ctx.fillStyle = '#f7a8b8';
                ctx.beginPath();
                ctx.arc(lx, ly - 1, 4.2, 0, Math.PI * 2);
                ctx.fill();
                ctx.fillStyle = '#fef08a';
                ctx.beginPath();
                ctx.arc(lx, ly - 1, 1.7, 0, Math.PI * 2);
                ctx.fill();
              }
            }
            // Miniature Arched Stone Footbridge across pond center
            const bx = pond.x + pond.w / 2 - 14;
            ctx.fillStyle = '#b4ab9a';
            ctx.strokeStyle = INK_WARM;
            ctx.lineWidth = 1.8;
            ctx.fillRect(bx, pond.y - 4, 28, pond.h + 8);
            ctx.strokeRect(bx, pond.y - 4, 28, pond.h + 8);
            ctx.fillStyle = '#d4cbb8';
            ctx.fillRect(bx - 3, pond.y - 4, 5, pond.h + 8);
            ctx.fillRect(bx + 26, pond.y - 4, 5, pond.h + 8);
          }
        }
      } else if (z.biome === 'desert' || z.biome === 'deep_desert') {
        // Layered wind-sculpted desert sand dunes & dry scrub
        if (iw > 0 && ih > 0) {
          for (let i = 0; i < 18; i++) {
            const rx = ix + rand() * iw;
            const ry = iy + rand() * ih;
            ctx.strokeStyle = pal.highlight;
            ctx.lineWidth = 2.8;
            ctx.globalAlpha = 0.45;
            ctx.beginPath();
            ctx.moveTo(rx - 44, ry);
            ctx.quadraticCurveTo(rx, ry - 14, rx + 48, ry + 4);
            ctx.stroke();
            ctx.strokeStyle = pal.stroke;
            ctx.lineWidth = 1.6;
            ctx.globalAlpha = 0.28;
            ctx.beginPath();
            ctx.moveTo(rx - 40, ry + 4);
            ctx.quadraticCurveTo(rx + 2, ry - 9, rx + 44, ry + 7);
            ctx.stroke();
          }
          ctx.globalAlpha = 1;
        }
      } else if (z.biome === 'snow_mountain') {
        if (iw > 0 && ih > 0) {
          for (let i = 0; i < 14; i++) {
            const rx = ix + rand() * iw;
            const ry = iy + rand() * ih;
            ctx.strokeStyle = pal.accent;
            ctx.lineWidth = 1.6;
            ctx.globalAlpha = 0.5;
            ctx.beginPath();
            ctx.moveTo(rx, ry);
            ctx.lineTo(rx + 26, ry + 11);
            ctx.lineTo(rx + 18, ry + 30);
            ctx.stroke();
            ctx.fillStyle = pal.highlight;
            ctx.globalAlpha = 0.55;
            ctx.beginPath();
            ctx.ellipse(rx + 10, ry - 6, 22, 8, -0.2, 0, Math.PI * 2);
            ctx.fill();
          }
          ctx.globalAlpha = 1;
        }
      } else if (z.biome === 'qin_tomb' || z.biome === 'cave_stone') {
        if (iw > 0 && ih > 0) {
          const tile = 64;
          const sx = Math.floor(ix / tile) * tile;
          const sy = Math.floor(iy / tile) * tile;
          for (let tx = sx; tx < ix + iw; tx += tile) {
            for (let ty = sy; ty < iy + ih; ty += tile) {
              ctx.strokeStyle = pal.stroke;
              ctx.lineWidth = 1.5;
              ctx.globalAlpha = 0.58;
              ctx.strokeRect(tx, ty, tile, tile);
              if (rand() < 0.25) {
                ctx.strokeStyle = pal.accent;
                ctx.globalAlpha = 0.35;
                ctx.beginPath();
                ctx.moveTo(tx + 12, ty + 14);
                ctx.lineTo(tx + 34, ty + 28);
                ctx.stroke();
              }
            }
          }
          ctx.globalAlpha = 1;
        }
      } else if (iw > 0 && ih > 0) {
        // Classic JX1 Hand-Painted Meadow: Multi-tone grass blade tufts, wildflowers & mossy rocks!
        const tufts = this.quality === 'low' ? 18 : this.quality === 'medium' ? 38 : 56;
        for (let i = 0; i < tufts; i++) {
          const gx = ix + rand() * iw;
          const gy = iy + rand() * ih;
          // Dark base blades
          ctx.strokeStyle = pal.stroke;
          ctx.lineWidth = 1.7;
          ctx.beginPath();
          ctx.moveTo(gx, gy);
          ctx.lineTo(gx - 5, gy - 8);
          ctx.moveTo(gx, gy);
          ctx.lineTo(gx + 1, gy - 11);
          ctx.moveTo(gx, gy);
          ctx.lineTo(gx + 6, gy - 7);
          ctx.stroke();
          // Sunlit tip blades
          ctx.strokeStyle = pal.highlight;
          ctx.lineWidth = 1.2;
          ctx.beginPath();
          ctx.moveTo(gx - 1, gy - 1);
          ctx.lineTo(gx - 3, gy - 9);
          ctx.moveTo(gx + 2, gy - 1);
          ctx.lineTo(gx + 5, gy - 8);
          ctx.stroke();

          // Tiny wildflowers
          if (rand() < 0.2) {
            const flowerCol = rand() < 0.4 ? '#f5d97e' : rand() < 0.7 ? '#f7b8c4' : '#f7f4e8';
            ctx.fillStyle = flowerCol;
            ctx.beginPath();
            ctx.arc(gx + 3, gy - 10, 2.2, 0, Math.PI * 2);
            ctx.arc(gx - 3, gy - 7, 1.8, 0, Math.PI * 2);
            ctx.fill();
          }
        }
        // Scattered small mossy boulders with 45° cast shadow
        const rocks = this.quality === 'low' ? 2 : 5;
        for (let r = 0; r < rocks; r++) {
          const rx = ix + rand() * iw;
          const ry = iy + rand() * ih;
          const rad = 7 + rand() * 8;
          ctx.fillStyle = 'rgba(24, 18, 14, 0.32)';
          ctx.beginPath();
          ctx.ellipse(rx + rad * 0.55, ry + rad * 0.45, rad * 1.1, rad * 0.55, 0.25, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = '#6f6c64';
          ctx.strokeStyle = INK_WARM;
          ctx.lineWidth = 1.4;
          ctx.beginPath();
          ctx.ellipse(rx, ry, rad, rad * 0.68, -0.1, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
          // Sunlit stone top + moss patch
          ctx.fillStyle = '#9a968b';
          ctx.beginPath();
          ctx.ellipse(rx - rad * 0.22, ry - rad * 0.2, rad * 0.55, rad * 0.32, -0.2, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = '#53733a';
          ctx.beginPath();
          ctx.ellipse(rx + rad * 0.25, ry - rad * 0.15, rad * 0.35, rad * 0.25, 0.1, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      // Soft zone calligraphy watermark
      if (z.y + 110 >= worldY && z.y <= worldY + CHUNK_SIZE) {
        ctx.fillStyle = 'rgba(34, 22, 16, 0.15)';
        ctx.font = 'bold 34px "Noto Serif", Georgia, serif';
        ctx.textAlign = 'center';
        ctx.fillText(z.shortName, z.x + z.width / 2, z.y + 84);
      }
    }

    // ==================== 2. CURVING ALLUVIAL DIRT & SILK ROAD HIGHWAYS ====================
    for (const r of scene.roads) {
      const minX = Math.min(r.from.x, r.to.x) - 70;
      const maxX = Math.max(r.from.x, r.to.x) + 70;
      const minY = Math.min(r.from.y, r.to.y) - 70;
      const maxY = Math.max(r.from.y, r.to.y) + 70;
      if (maxX < worldX || minX > worldX + CHUNK_SIZE || maxY < worldY || minY > worldY + CHUNK_SIZE) continue;

      ctx.lineCap = 'round';
      // Soft earthen bank shadow
      ctx.strokeStyle = '#54432e';
      ctx.globalAlpha = 0.42;
      ctx.lineWidth = r.isTradeRoute ? 66 : 38;
      ctx.beginPath();
      ctx.moveTo(r.from.x, r.from.y);
      ctx.lineTo(r.to.x, r.to.y);
      ctx.stroke();

      // Main packed alluvial earth road
      ctx.globalAlpha = 0.9;
      ctx.strokeStyle = r.isTradeRoute ? '#b89462' : '#9c8258';
      ctx.lineWidth = r.isTradeRoute ? 52 : 28;
      ctx.beginPath();
      ctx.moveTo(r.from.x, r.from.y);
      ctx.lineTo(r.to.x, r.to.y);
      ctx.stroke();

      // Sunlit center stone track / cart wheel ruts
      if (r.isTradeRoute) {
        ctx.strokeStyle = '#d4b887';
        ctx.lineWidth = 22;
        ctx.setLineDash([22, 14]);
        ctx.beginPath();
        ctx.moveTo(r.from.x, r.from.y);
        ctx.lineTo(r.to.x, r.to.y);
        ctx.stroke();
        ctx.setLineDash([]);
      }
      ctx.globalAlpha = 1;
    }

    // ==================== 3. IMPASSABLE NATURAL BORDERS (YELLOW RIVER QUAYS, LOTUS, REEDS, CLIFFS) ====================
    const W = scene.width;
    const H = scene.height;
    const B = MAP_BORDER;

    const paintRiverStrip = (rx: number, ry: number, rw: number, rh: number, shoreSide: 'east' | 'west') => {
      // Deep emerald-indigo river water
      ctx.fillStyle = '#235963';
      ctx.fillRect(rx, ry, rw, rh);
      // Mid river current
      ctx.fillStyle = '#31767e';
      ctx.fillRect(rx + 26, ry, Math.max(10, rw - 52), rh);
      // Sunlit current band
      ctx.fillStyle = '#3f8c91';
      ctx.fillRect(rx + rw * 0.34, ry, rw * 0.32, rh);

      // Ancient stone embankment wall (Bờ kè đá cổ) along inner shore
      const bankX = shoreSide === 'east' ? rx + rw - 24 : rx;
      ctx.fillStyle = '#7e7668';
      ctx.fillRect(bankX, ry, 24, rh);
      ctx.fillStyle = '#5a5347';
      ctx.fillRect(shoreSide === 'east' ? bankX - 6 : bankX + 24, ry, 6, rh);
      ctx.strokeStyle = INK_WARM;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(bankX, Math.max(ry, worldY));
      ctx.lineTo(bankX, Math.min(ry + rh, worldY + CHUNK_SIZE));
      ctx.moveTo(bankX + 24, Math.max(ry, worldY));
      ctx.lineTo(bankX + 24, Math.min(ry + rh, worldY + CHUNK_SIZE));
      ctx.stroke();

      // Stone embankment block seams
      const syStart = Math.max(ry, Math.floor(worldY / 32) * 32);
      const syEnd = Math.min(ry + rh, worldY + CHUNK_SIZE + 32);
      ctx.strokeStyle = '#474036';
      ctx.lineWidth = 1.2;
      for (let sy = syStart; sy < syEnd; sy += 32) {
        ctx.beginPath();
        ctx.moveTo(bankX, sy);
        ctx.lineTo(bankX + 24, sy);
        ctx.stroke();
      }

      // Multi-layered flowing water ripples
      ctx.strokeStyle = '#cdeee9';
      ctx.lineWidth = 2;
      ctx.globalAlpha = 0.42;
      for (let wy = syStart; wy < syEnd; wy += 36) {
        const waveShift = Math.sin(wy * 0.04) * 14;
        ctx.beginPath();
        ctx.moveTo(rx + 42 + waveShift, wy);
        ctx.quadraticCurveTo(rx + rw * 0.5, wy - 8, rx + rw - 44 + waveShift, wy + 5);
        ctx.stroke();
      }
      ctx.globalAlpha = 1;

      // Floating Lotus Pads, Pink Lotus Blossoms & Reeds along shoreline
      const reedX = shoreSide === 'east' ? bankX - 20 : bankX + 42;
      for (let ly = syStart; ly < syEnd; ly += 84) {
        const jitter = Math.sin(ly * 0.13) * 12;
        // Lotus pad
        ctx.fillStyle = '#387042';
        ctx.strokeStyle = INK_WARM;
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.arc(reedX + jitter, ly + 18, 10, 0.25, Math.PI * 1.9);
        ctx.lineTo(reedX + jitter, ly + 18);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        // Pink lotus blossom
        if (Math.sin(ly * 0.37) > 0.1) {
          ctx.fillStyle = '#f4a3b5';
          ctx.beginPath();
          ctx.arc(reedX + jitter, ly + 16, 4.2, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = '#fef08a';
          ctx.beginPath();
          ctx.arc(reedX + jitter, ly + 16, 1.8, 0, Math.PI * 2);
          ctx.fill();
        }
        // Shoreline reeds (lau sậy)
        ctx.strokeStyle = '#4c6e37';
        ctx.lineWidth = 1.8;
        const rxBase = shoreSide === 'east' ? bankX - 3 : bankX + 27;
        for (let k = -1; k <= 1; k++) {
          ctx.beginPath();
          ctx.moveTo(rxBase, ly + 42 + k * 5);
          ctx.quadraticCurveTo(rxBase + (shoreSide === 'east' ? -8 : 8), ly + 28 + k * 4, rxBase + (shoreSide === 'east' ? -4 : 4), ly + 18 + k * 3);
          ctx.stroke();
        }
      }

      // Ornate Arched Stone Bridge overlooking river near mid-height (y ≈ 3500)
      if (worldY < 3620 && worldY + CHUNK_SIZE > 3380) {
        const by = 3500;
        const bx1 = shoreSide === 'east' ? bankX - 110 : bankX;
        ctx.fillStyle = 'rgba(20, 14, 11, 0.35)';
        ctx.fillRect(bx1 + 8, by - 22, 134, 62);
        ctx.fillStyle = '#9c9484';
        ctx.strokeStyle = INK_WARM;
        ctx.lineWidth = 2.4;
        ctx.fillRect(bx1, by - 32, 134, 64);
        ctx.strokeRect(bx1, by - 32, 134, 64);
        // Carved stone bridge railings
        ctx.fillStyle = '#b8b09e';
        ctx.fillRect(bx1, by - 36, 134, 9);
        ctx.strokeRect(bx1, by - 36, 134, 9);
        ctx.fillRect(bx1, by + 27, 134, 9);
        ctx.strokeRect(bx1, by + 27, 134, 9);
        for (let px = bx1 + 14; px < bx1 + 128; px += 24) {
          ctx.fillStyle = '#d4cab6';
          ctx.fillRect(px - 4, by - 38, 8, 12);
          ctx.strokeRect(px - 4, by - 38, 8, 12);
          ctx.fillRect(px - 4, by + 26, 8, 12);
          ctx.strokeRect(px - 4, by + 26, 8, 12);
        }
      }
    };

    const paintCliffStrip = (rx: number, ry: number, rw: number, rh: number, fill: string, ridge: string, light: string) => {
      ctx.fillStyle = fill;
      ctx.fillRect(rx, ry, rw, rh);
      ctx.strokeStyle = INK_WARM;
      ctx.lineWidth = 3;
      ctx.strokeRect(rx, ry, rw, rh);
      const step = 96;
      const sx = Math.max(rx, Math.floor(worldX / step) * step);
      const sy = Math.max(ry, Math.floor(worldY / step) * step);
      for (let x = sx; x < Math.min(rx + rw, worldX + CHUNK_SIZE + step); x += step) {
        for (let y = sy; y < Math.min(ry + rh, worldY + CHUNK_SIZE + step); y += step) {
          // 45° Mountain shadow
          ctx.fillStyle = 'rgba(20, 14, 12, 0.34)';
          ctx.beginPath();
          ctx.moveTo(x + 22, y + 80);
          ctx.lineTo(x + 56, y + 22);
          ctx.lineTo(x + 94, y + 80);
          ctx.closePath();
          ctx.fill();
          // Shaded dark face
          ctx.fillStyle = ridge;
          ctx.strokeStyle = INK_WARM;
          ctx.lineWidth = 2.2;
          ctx.beginPath();
          ctx.moveTo(x + 10, y + 74);
          ctx.lineTo(x + 48, y + 12);
          ctx.lineTo(x + 86, y + 74);
          ctx.closePath();
          ctx.fill();
          ctx.stroke();
          // Sunlit left ridge face (3-tone shading)
          ctx.fillStyle = light;
          ctx.beginPath();
          ctx.moveTo(x + 12, y + 72);
          ctx.lineTo(x + 48, y + 14);
          ctx.lineTo(x + 44, y + 72);
          ctx.closePath();
          ctx.fill();
        }
      }
    };

    if (worldX < B) {
      if (scene.borderStyle === 'river_forest') paintRiverStrip(0, 0, B, H, 'east');
      else if (scene.borderStyle === 'tomb_walls') paintCliffStrip(0, 0, B, H, '#241c28', '#3c2e42', '#56445e');
      else paintCliffStrip(0, 0, B, H, '#623f28', '#7d5235', '#a36e49');
    }
    if (worldX + CHUNK_SIZE > W - B) {
      if (scene.borderStyle === 'desert_canyon') paintRiverStrip(W - B, 0, B, H, 'west');
      else if (scene.borderStyle === 'river_forest') paintCliffStrip(W - B, 0, B, H, '#2a4227', '#3f6139', '#5b824d');
      else if (scene.borderStyle === 'tomb_walls') paintCliffStrip(W - B, 0, B, H, '#241c28', '#3c2e42', '#56445e');
      else paintCliffStrip(W - B, 0, B, H, '#66432b', '#84593a', '#a8744e');
    }
    if (worldY < B) {
      if (scene.borderStyle === 'snow_peaks') paintCliffStrip(0, 0, W, B, '#7e9aab', '#b7cedb', '#ecf5fa');
      else if (scene.borderStyle === 'river_forest') paintCliffStrip(0, 0, W, B, '#334232', '#4c6049', '#6b8262');
      else if (scene.borderStyle === 'tomb_walls') paintCliffStrip(0, 0, W, B, '#241c28', '#3c2e42', '#56445e');
      else paintCliffStrip(0, 0, W, B, '#5e3d27', '#7b5236', '#9e6c49');
    }
    if (worldY + CHUNK_SIZE > H - B) {
      if (scene.borderStyle === 'river_forest') paintCliffStrip(0, H - B, W, B, '#284025', '#3d5c37', '#587c4b');
      else if (scene.borderStyle === 'tomb_walls') paintCliffStrip(0, H - B, W, B, '#241c28', '#3c2e42', '#56445e');
      else paintCliffStrip(0, H - B, W, B, '#614029', '#7f5639', '#a3704d');
    }

    ctx.restore();

    // ==================== 4. SUBTLE WUXIA RICE-PAPER GRAIN OVERLAY ====================
    if (this.quality !== 'low') {
      const grain = spriteBakery.getPaperGrain();
      ctx.globalAlpha = 0.45;
      for (let gx = 0; gx < CHUNK_SIZE; gx += grain.width) {
        for (let gy = 0; gy < CHUNK_SIZE; gy += grain.height) {
          ctx.drawImage(grain, gx, gy);
        }
      }
      ctx.globalAlpha = 1;
    }

    return c;
  }
}

export const terrainChunkCache = new TerrainChunkCache();
