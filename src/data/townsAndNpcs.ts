import { MapId, NpcDef } from '../types/game';
import { MAP_PORTALS, WORLD_ZONES } from './worldMap';

function createTownNpcs(mapId: MapId, townId: string, cx: number, cy: number, prefix: string): NpcDef[] {
  return [
    {
      id: `${townId}_weapon`,
      mapId,
      name: `Thợ Rèn ${prefix}`,
      title: 'Tiệm Vũ Khí & Sửa Đồ',
      townId,
      role: 'weapon',
      x: cx - 340,
      y: cy - 184,
      color: '#c95c3c',
      greeting: 'Vũ khí tốt tạo nên anh hùng! Ngươi cần rèn đúc hay sửa trang bị?',
    },
    {
      id: `${townId}_armor`,
      mapId,
      name: `Chủ Tiệm Giáp ${prefix}`,
      title: 'Tiệm Giáp & Trang Sức',
      townId,
      role: 'armor',
      x: cx - 180,
      y: cy - 238,
      color: '#4e8a6f',
      greeting: 'Giáp Nặng, Giáp Nhẹ hay Giáp Vải? Hãy chọn bộ phù hợp đường build của ngươi.',
    },
    {
      id: `${townId}_potion`,
      mapId,
      name: `Dược Sư ${prefix}`,
      title: 'Tiệm Dược Phẩm & Tẩy Điểm',
      townId,
      role: 'potion',
      x: cx + 180,
      y: cy - 238,
      color: '#c9383e',
      greeting: 'Đi xa chớ quên mang đủ Bình Máu, Nội Lực, Giải Độc và Giấy Về Thành!',
    },
    {
      id: `${townId}_grocery`,
      mapId,
      name: `Chủ Tạp Hóa ${prefix}`,
      title: 'Tạp Hóa, Thú Nuôi & Giả Kim',
      townId,
      role: 'grocery',
      x: cx + 340,
      y: cy - 184,
      color: '#d68238',
      greeting: 'Bột May Mắn, Thức Ăn Thú Nuôi, Đá Không Gian — ở đây không thiếu thứ gì!',
    },
    {
      id: `${townId}_storage`,
      mapId,
      name: `Quản Kho ${prefix}`,
      title: 'Kho Đồ & Bảo Quản',
      townId,
      role: 'storage',
      x: cx - 345,
      y: cy + 178,
      color: '#b88f24',
      greeting: 'Cất giữ bảo vật SOS, SOM, SUN tại đây an toàn tuyệt đối.',
    },
    {
      id: `${townId}_skill`,
      mapId,
      name: `Võ Sư ${prefix}`,
      title: 'Tẩy Điểm Mastery & Rèn Luyện',
      townId,
      role: 'skill_master',
      x: cx - 180,
      y: cy + 234,
      color: '#6d597a',
      greeting: 'Mỗi cấp nhận 3 điểm Mastery (Châu Á) hoặc 2 điểm (Châu Âu). Ngươi muốn đổi bảng võ học miễn phí chăng?',
    },
    {
      id: `${townId}_teleport`,
      mapId,
      name: `Cổng Dịch Chuyển ${prefix}`,
      title: 'Dịch Chuyển Liên Thành',
      townId,
      role: 'teleport',
      x: cx,
      y: cy,
      color: '#38bdf8',
      greeting: 'Bước vào trận pháp để dịch chuyển tức thì giữa các vùng đất đã mở khóa.',
    },
    {
      id: `${townId}_job`,
      mapId,
      name: `Hội Trưởng Thương Hội ${prefix}`,
      title: 'Nghề Thương Nhân / Bảo Tiêu / Đạo Tặc',
      townId,
      role: 'job_guild',
      x: cx + 180,
      y: cy + 234,
      color: '#c9941e',
      greeting: 'Con Đường Tơ Lụa đầy vàng bạc lẫn hiểm nguy. Ngươi chọn đi Buôn, Bảo Tiêu hay Đạo Tặc?',
    },
    {
      id: `${townId}_quest`,
      mapId,
      name: `Trưởng Lão ${prefix}`,
      title: 'Giao & Trả Nhiệm Vụ',
      townId,
      role: 'quest',
      x: cx + 345,
      y: cy + 178,
      color: '#d9a426',
      greeting: 'Hiệp khách hãy nhận lấy sứ mệnh dẹp yên yêu ma dọc Con Đường Tơ Lụa!',
    },
    {
      id: `${townId}_endgame`,
      mapId,
      name: `Sứ Giả Tỷ Võ & Công Thành`,
      title: 'Thế Giới Lãng Quên / Đấu Trường / Công Thành',
      townId,
      role: 'endgame',
      x: cx,
      y: cy - 355,
      color: '#8b4bc9',
      greeting: 'Ngươi đủ bản lĩnh bước vào Thế Giới Lãng Quên, Đấu Trường Tỷ Võ hay Công Thành Chiến?',
    },
  ];
}

function buildAllNpcs(): NpcDef[] {
  const list: NpcDef[] = [];
  const townPrefixes: Record<string, string> = {
    T1: 'Trường An',
    T2: 'Đôn Hoàng',
    T3: 'Hòa Điền',
    T4: 'Taklamakan',
    T5: 'Lăng Mộ',
    T6: 'Samarkand',
  };

  for (const zone of WORLD_ZONES) {
    if (!zone.isTown) continue;
    const cx = zone.x + zone.width / 2;
    const cy = zone.y + zone.height / 2;
    if (zone.id === 'THIEF') {
      list.push(
        {
          id: 'THIEF_fence',
          mapId: zone.mapId,
          name: 'Lão Trùm Tiêu Thụ',
          title: 'Thu Mua Hàng Cướp (Hang Đạo Tặc)',
          townId: 'THIEF',
          role: 'thief_fence',
          x: cx,
          y: cy - 45,
          color: '#dc2626',
          greeting: 'Haha! Hàng cướp từ đoàn buôn cứ đưa đây, ta trả Vàng và Job EXP hậu hĩnh!',
        },
        {
          id: 'THIEF_teleport',
          mapId: zone.mapId,
          name: 'Cổng Bí Mật Đạo Tặc',
          title: 'Dịch Chuyển Ra Ngoài',
          townId: 'THIEF',
          role: 'teleport',
          x: cx + 160,
          y: cy + 65,
          color: '#38bdf8',
          greeting: 'Lối thoát bí mật nối về các thành lớn.',
        },
        {
          id: 'THIEF_potion',
          mapId: zone.mapId,
          name: 'Dược Sư Hắc Ám',
          title: 'Bán Máu / Mana',
          townId: 'THIEF',
          role: 'potion',
          x: cx - 160,
          y: cy + 65,
          color: '#ef4444',
          greeting: 'Mua thuốc hồi phục trước khi ra đường chặn cướp tiếp!',
        }
      );
    } else {
      list.push(...createTownNpcs(zone.mapId, zone.id, cx, cy, townPrefixes[zone.id] || zone.shortName));
    }
  }

  // Add all Inter-Region Transfer NPCs at Ferry Docks, Mountain Gates & Tomb Entrances!
  for (const p of MAP_PORTALS) {
    list.push({
      id: `npc_${p.id}`,
      mapId: p.fromMapId,
      name: p.npcName,
      title: p.npcTitle,
      townId: p.fromMapId,
      role: 'transfer',
      x: p.x,
      y: p.y + 42,
      color: p.structureKind === 'ferry_dock' ? '#38bdf8' : p.structureKind === 'tomb_gate' ? '#a855f7' : '#f59e0b',
      greeting: `${p.travelTitle} — Phí: ${p.costGold > 0 ? `${p.costGold.toLocaleString()} Vàng` : 'Miễn phí'}${p.reqLevel > 1 ? ` (Yêu cầu Lv.${p.reqLevel}+)` : ''}.`,
      transferPortalId: p.id,
    });
  }

  return list;
}

export const WORLD_NPCS: NpcDef[] = buildAllNpcs();

export function getNpcsOnMap(mapId: MapId): NpcDef[] {
  return WORLD_NPCS.filter((n) => n.mapId === mapId);
}

export function getNpcsInTown(townId: string): NpcDef[] {
  return WORLD_NPCS.filter((n) => n.townId === townId);
}

export function getNearestNpc(x: number, y: number, maxDist = 135, mapId?: MapId): NpcDef | null {
  let best: NpcDef | null = null;
  let bestD = maxDist;
  for (const n of WORLD_NPCS) {
    if (mapId && n.mapId !== mapId) continue;
    const d = Math.hypot(n.x - x, n.y - y);
    if (d < bestD) {
      bestD = d;
      best = n;
    }
  }
  return best;
}
