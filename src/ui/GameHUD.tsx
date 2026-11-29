import React, { useEffect, useRef, useState } from 'react';
import { createConsumable } from '../data/itemsAndEquipment';
import { DIFFICULTY_CONFIG, MONSTER_GRADE_CONFIG } from '../data/monstersAndBosses';
import { HWAN_TITLES, QUEST_LIST } from '../data/quests';
import { getMapScene, getPortalsOnMap } from '../data/worldMap';
import { audioSys } from '../engine/AudioSynthesizer';
import { PotionCooldownState, getSkillDef } from '../engine/CombatSystem';
import { GameEngine, HudSnapshot } from '../engine/GameEngine';
import { skillIconBakery } from '../engine/SkillIconBakery';
import { ItemInstance, MapId, MonsterEntity, UniqueBossStatus } from '../types/game';
import { BuffTooltipData, bindBuffTooltip, bindItemTooltip, bindSkillTooltip, updateTooltipPotionCooldowns } from './GameTooltip';

interface Props {
  engine: GameEngine;
  hud: HudSnapshot;
  devUnlocked?: boolean;
  onOpenModal: (modal: string) => void;
}

const WEATHER_LABELS: Record<string, string> = {
  clear: '☀️ Quang',
  rain: '🌧️ Mưa',
  sandstorm: '🌪️ Cát',
  snow: '❄️ Tuyết',
  purple_mist: '🌫️ Sương',
};

function formatShortTime(sec: number): string {
  const s = Math.max(0, Math.ceil(sec));
  if (s >= 3600) return `${Math.floor(s / 3600)}h`;
  if (s >= 120) return `${Math.ceil(s / 60)}m`;
  return `${s}s`;
}

// ==================== MEMOIZED COMPACT MINIMAP (PER-MAP 7000x7000!) ====================
const MinimapWidget = React.memo<{
  currentMapId: MapId;
  playerX: number;
  playerY: number;
  uniqueStatuses: UniqueBossStatus[];
  zoneShortName: string;
  zoneIsTown: boolean;
  zoneMinLv: number;
  zoneMaxLv: number;
  hourStr: string;
  weather: string;
  fps: number;
  showFps: boolean;
  compactMobile?: boolean;
  onOpenMap: () => void;
}>(({ currentMapId, playerX, playerY, uniqueStatuses, zoneShortName, zoneIsTown, zoneMinLv, zoneMaxLv, hourStr, weather, fps, showFps, compactMobile, onOpenMap }) => {
  const miniRef = useRef<HTMLCanvasElement>(null);
  const lastDrawRef = useRef(0);

  useEffect(() => {
    const now = performance.now();
    if (now - lastDrawRef.current < 150) return;
    lastDrawRef.current = now;

    const canvas = miniRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const w = canvas.width;
    const h = canvas.height;
    const scene = getMapScene(currentMapId);
    ctx.fillStyle = '#18110c';
    ctx.fillRect(0, 0, w, h);

    const sx = w / scene.width;
    const sy = h / scene.height;

    for (const z of scene.zones) {
      ctx.fillStyle = z.isTown ? '#d4a750' : z.color;
      ctx.globalAlpha = z.isTown ? 0.88 : 0.48;
      ctx.fillRect(z.x * sx, z.y * sy, Math.max(2, z.width * sx), Math.max(2, z.height * sy));
    }
    ctx.globalAlpha = 1;

    // Cyan dots for Ferry / Gate Transfer Portals
    for (const p of getPortalsOnMap(currentMapId)) {
      ctx.fillStyle = '#38bdf8';
      ctx.beginPath();
      ctx.arc(p.x * sx, p.y * sy, 3.2, 0, Math.PI * 2);
      ctx.fill();
    }

    for (const b of uniqueStatuses) {
      if (!b.alive || b.mapId !== currentMapId) continue;
      ctx.fillStyle = '#e04f43';
      ctx.beginPath();
      ctx.arc(b.x * sx, b.y * sy, 2.8, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.fillStyle = '#fff9eb';
    ctx.strokeStyle = '#5cc2e8';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(playerX * sx, playerY * sy, 3.4, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }, [currentMapId, playerX, playerY, uniqueStatuses]);

  return (
    <div className={`sro-panel rounded-lg ${compactMobile ? 'p-1 w-[104px]' : 'p-1.5 w-40 md:w-44'}`}>
      <div className="flex items-center justify-between text-[9px] sm:text-[10px] mb-0.5 gap-1">
        <span className="font-wuxia font-bold text-amber-200 truncate">{zoneShortName}</span>
        {!compactMobile && (
          <span className="text-amber-300/80 shrink-0 text-[9px]">
            {zoneIsTown ? 'An Toàn' : `Lv.${zoneMinLv}-${zoneMaxLv}`}
          </span>
        )}
      </div>
      <div
        onClick={onOpenMap}
        className="relative rounded overflow-hidden border border-[#8f6e38] cursor-pointer"
        title="Nhấn để mở Bản Đồ Thế Giới (M)"
      >
        <canvas
          ref={miniRef}
          width={176}
          height={86}
          className={`w-full block ${compactMobile ? 'h-[56px]' : 'h-[70px] md:h-[80px]'}`}
        />
        <div className="absolute bottom-0.5 right-0.5 bg-black/70 px-1 py-0.5 rounded text-[8px] text-amber-200">
          [M]
        </div>
        {showFps && (
          <div
            className={`absolute top-0.5 left-0.5 px-1 py-0.5 rounded text-[8px] font-bold bg-black/75 ${
              fps >= 50 ? 'text-emerald-300' : fps >= 30 ? 'text-amber-300' : 'text-red-400'
            }`}
          >
            {fps} FPS
          </div>
        )}
      </div>
      {!compactMobile && (
        <div className="flex items-center justify-between text-[9px] text-amber-100/80 mt-0.5">
          <span>🕒 {hourStr}</span>
          <span>{WEATHER_LABELS[weather] || '☀️'}</span>
        </div>
      )}
    </div>
  );
});

// ==================== MEMOIZED TARGET BAR WITH TRAILING DAMAGE BAR ====================
const TargetBarWidget = React.memo<{ target: MonsterEntity | null }>(({ target }) => {
  const [trailPct, setTrailPct] = useState(100);
  const lastIdRef = useRef<string | null>(null);

  const pct = target ? Math.max(0, Math.min(100, (target.hp / Math.max(1, target.maxHp)) * 100)) : 0;

  useEffect(() => {
    if (!target) {
      lastIdRef.current = null;
      return;
    }
    if (lastIdRef.current !== target.id) {
      lastIdRef.current = target.id;
      setTrailPct(pct);
      return;
    }
    if (pct >= trailPct) {
      setTrailPct(pct);
      return;
    }
    const timer = window.setTimeout(() => {
      setTrailPct(pct);
    }, 140);
    return () => window.clearTimeout(timer);
  }, [target?.id, pct]);

  if (!target) return null;
  const gCfg = MONSTER_GRADE_CONFIG[target.grade] || MONSTER_GRADE_CONFIG.general;
  return (
    <div className="pointer-events-auto sro-panel rounded-lg px-3 py-1.5 w-full max-w-xs">
      <div className="flex items-center justify-between text-[11px] mb-0.5">
        <span className="font-wuxia font-bold truncate" style={{ color: gCfg.color }}>
          {gCfg.shortBadge ? `[${gCfg.shortBadge}] ` : ''}
          {target.name}
        </span>
        <span className="text-amber-300 font-bold shrink-0">Lv.{target.level}</span>
      </div>
      <div className="relative h-3.5 bg-black/85 rounded border border-red-900/80 overflow-hidden">
        {/* Trailing White/Gold Damage Chunk Bar */}
        <div
          className="absolute inset-y-0 left-0 bg-gradient-to-r from-amber-200 to-white/95 transition-all duration-300 ease-out"
          style={{ width: `${Math.max(pct, trailPct)}%` }}
        />
        {/* Instant Red HP Fill */}
        <div className="relative h-full wuxia-bar-hp transition-all duration-75" style={{ width: `${pct}%` }} />
        <div className="absolute inset-0 flex items-center justify-center text-[9px] font-bold text-white drop-shadow-[0_1px_2px_rgba(0,0,0,0.95)]">
          {Math.max(0, Math.round(target.hp)).toLocaleString()} / {target.maxHp.toLocaleString()}
        </div>
      </div>
      {target.statuses.length > 0 && (
        <div className="flex flex-wrap gap-1 mt-1">
          {target.statuses.map((s, idx) => (
            <span key={idx} className="text-[9px] px-1 rounded bg-purple-950/90 border border-purple-400 text-purple-200">
              {s.type} ({Math.ceil(s.duration)}s)
            </span>
          ))}
        </div>
      )}
    </div>
  );
});

function getHotbarItemIconKey(templateId: string): string {
  if (templateId.startsWith('hp_pot')) return 'hp_pot';
  if (templateId.startsWith('mp_pot')) return 'mp_pot';
  if (templateId === 'universal_pill') return 'universal_pill';
  if (templateId === 'return_scroll') return 'return_scroll';
  return templateId;
}

// ==================== MEMOIZED SLIM HOTBAR WITH HOVER TOOLTIPS & POTION RADIAL COOLDOWN ====================
const HotbarWidget = React.memo<{
  slots: HudSnapshot['player']['hotbars'][number];
  skills: Record<string, number>;
  playerLevel: number;
  mpCostMult: number;
  activePage: number;
  lastAssignedSlot: HudSnapshot['lastAssignedSlot'];
  cooldowns: Record<string, number>;
  potionCooldowns: PotionCooldownState;
  activeImbue: HudSnapshot['player']['activeImbue'];
  imbueTimer: number;
  buffs: HudSnapshot['player']['buffs'];
  inventory: ItemInstance[];
  compactMobile?: boolean;
  onTrigger: (idx: number) => void;
}>(({ slots, skills, playerLevel, mpCostMult, activePage, lastAssignedSlot, cooldowns, potionCooldowns, activeImbue, imbueTimer, buffs, inventory, compactMobile, onTrigger }) => (
  <div
    data-hotbar="true"
    className={`sro-panel rounded-lg ${
      compactMobile ? 'p-1 gap-1 grid grid-cols-10 w-full max-w-[460px]' : 'p-1.5 gap-1.5 grid grid-cols-10 w-full max-w-[500px]'
    } items-center`}
  >
    {slots?.map((slot, idx) => {
      const keyLabel = idx === 9 ? '0' : String(idx + 1);
      const skill = slot.type === 'skill' ? getSkillDef(slot.id) : null;
      const rank = skill ? skills[skill.id] || 0 : 0;

      const isHpPot = slot.type === 'item' && slot.id.startsWith('hp_pot');
      const isMpPot = slot.type === 'item' && slot.id.startsWith('mp_pot');
      const isPill = slot.type === 'item' && slot.id === 'universal_pill';
      const isPotionSlot = isHpPot || isMpPot || isPill;

      let cd = 0;
      let maxCd = 1;
      if (slot.type === 'skill') {
        cd = cooldowns[slot.id] || 0;
        maxCd = skill?.cooldown || 1;
      } else if (isHpPot) {
        cd = potionCooldowns.hpPotionCooldownRemaining;
        maxCd = potionCooldowns.hpPotionCooldownMax || 1.0;
      } else if (isMpPot) {
        cd = potionCooldowns.mpPotionCooldownRemaining;
        maxCd = potionCooldowns.mpPotionCooldownMax || 1.0;
      } else if (isPill) {
        cd = potionCooldowns.pillCooldownRemaining;
        maxCd = potionCooldowns.pillCooldownMax || 2.0;
      }
      const cdPct = cd > 0 ? Math.min(100, (cd / Math.max(0.05, maxCd)) * 100) : 0;

      const isActiveImbue = !!(skill?.kind === 'imbue' && skill.imbueElement && activeImbue === skill.imbueElement && imbueTimer > 0);
      const activeBuff = skill ? buffs.find((b) => b.skillId === skill.id) : undefined;
      const activeRem = isActiveImbue ? imbueTimer : activeBuff?.duration || 0;
      const justAssigned = !!(lastAssignedSlot && lastAssignedSlot.page === activePage && lastAssignedSlot.slotIdx === idx);

      let matchedItems = slot.type === 'item' ? inventory.filter((i) => i.templateId === slot.id) : [];
      if (matchedItems.length === 0 && isHpPot) {
        matchedItems = inventory.filter((i) => i.category === 'potion_hp').sort((a, b) => (b.healAmount || 0) - (a.healAmount || 0));
      } else if (matchedItems.length === 0 && isMpPot) {
        matchedItems = inventory.filter((i) => i.category === 'potion_mp').sort((a, b) => (b.healAmount || 0) - (a.healAmount || 0));
      }
      const itemQty = matchedItems.reduce((s, i) => s + i.quantity, 0);
      const tooltipItem =
        slot.type === 'item'
          ? matchedItems[0] || createConsumable(slot.id, 1)
          : null;

      const iconUrl =
        slot.type === 'skill' && skill
          ? skillIconBakery.getIconUrl(skill.id, skill.mastery, skill.kind)
          : slot.type === 'item'
          ? skillIconBakery.getIconUrl(getHotbarItemIconKey(slot.id), 'item', 'item')
          : null;

      const tipBind =
        slot.type === 'skill' && skill
          ? bindSkillTooltip(skill, rank, playerLevel, mpCostMult)
          : slot.type === 'item' && tooltipItem
          ? bindItemTooltip(tooltipItem)
          : {};

      return (
        <button
          key={idx}
          {...tipBind}
          onClick={() => {
            audioSys.unlock();
            onTrigger(idx);
          }}
          className={`sro-slot relative aspect-square w-full rounded overflow-hidden flex items-center justify-center cursor-pointer ${
            justAssigned
              ? 'ring-2 ring-emerald-300 shadow-[0_0_16px_rgba(52,211,153,0.95)] animate-pulse'
              : isActiveImbue || activeBuff
              ? 'ring-2 ring-amber-300 shadow-[0_0_10px_rgba(251,191,36,0.75)]'
              : ''
          }`}
        >
          {iconUrl && <img src={iconUrl} alt={skill?.name || slot.id} className="w-full h-full object-cover" draggable={false} />}
          <span className="absolute top-0 left-0.5 text-[9px] text-amber-200 font-extrabold drop-shadow-[0_1px_2px_rgba(0,0,0,0.95)] leading-none">
            {keyLabel}
          </span>
          {slot.type === 'item' && (
            <span className="absolute bottom-0 right-0 bg-black/80 px-0.5 rounded-tl text-[8px] sm:text-[9px] font-black text-white leading-tight">
              {itemQty}
            </span>
          )}
          {activeRem > 0 && cd <= 0 && (
            <span className="absolute bottom-0 inset-x-0 bg-black/75 text-[8px] font-bold text-amber-300 text-center leading-tight">
              {formatShortTime(activeRem)}
            </span>
          )}
          {cd > 0 && (
            <div
              className="absolute inset-0 flex items-center justify-center pointer-events-none"
              style={{
                background: `conic-gradient(rgba(8, 6, 4, 0.84) ${cdPct * 3.6}deg, rgba(8, 6, 4, 0.22) 0deg)`,
              }}
            >
              <span
                className={`${compactMobile ? 'text-[10px]' : 'text-[11px]'} font-black ${
                  isPotionSlot ? 'text-yellow-200' : 'text-amber-200'
                } [text-shadow:0_1px_2px_#000,0_0_4px_#000,-1px_-1px_0_#000,1px_-1px_0_#000,-1px_1px_0_#000,1px_1px_0_#000]`}
              >
                {isPotionSlot ? `${cd.toFixed(1)}s` : cd.toFixed(1)}
              </span>
            </div>
          )}
        </button>
      );
    })}
  </div>
));

// ==================== BUILD SEPARATE MINI BUFF TILES ====================
interface MiniBuffTile {
  key: string;
  icon?: string;
  iconUrl?: string;
  remainingSec: number;
  borderColor: string;
  bgClass: string;
  tooltip: BuffTooltipData;
}

function buildMiniBuffTiles(hud: HudSnapshot): MiniBuffTile[] {
  const { player } = hud;
  const tiles: MiniBuffTile[] = [];

  // 1. Zerk active
  if (player.zerkActive && player.zerkTimer > 0) {
    tiles.push({
      key: 'zerk_active',
      iconUrl: skillIconBakery.getIconUrl('zerk_flame', 'zerk', 'buff'),
      remainingSec: player.zerkTimer,
      borderColor: '#f59e0b',
      bgClass: 'bg-amber-950/90',
      tooltip: {
        title: 'Cuồng Nộ (Zerk / Hwan)',
        categoryLabel: 'Biến hình Hoàng Kim',
        categoryColor: '#fbbf24',
        iconUrl: skillIconBakery.getIconUrl('zerk_flame', 'zerk', 'buff'),
        remaining: formatShortTime(player.zerkTimer),
        lines: ['+100% Sát thương Vật lý & Phép', '+100% Tốc độ di chuyển', 'Giảm 50% thời gian hiệu ứng bất lợi'],
      },
    });
  }

  // 2. Devil Spirit active
  if (player.devilSpiritActive && player.devilSpiritTimer > 0) {
    const dev = player.equipment.devil_spirit;
    const plus = dev?.plus || 0;
    const isS = dev?.devilGrade === 'S';
    tiles.push({
      key: 'devil_spirit_active',
      icon: isS ? '🔥' : '😈',
      remainingSec: player.devilSpiritTimer,
      borderColor: '#c084fc',
      bgClass: 'bg-fuchsia-950/90',
      tooltip: {
        title: `Linh Hồn Ác Quỷ (${isS ? 'Grade S' : 'Grade A'} +${plus})`,
        categoryLabel: 'Devil Spirit',
        categoryColor: '#e879f9',
        icon: isS ? '🔥' : '😈',
        remaining: formatShortTime(player.devilSpiritTimer),
        lines: [`+${20 + plus * 2}% Sát thương Vật lý & Phép`, '+20% Tốc độ di chuyển', '+20% Tốc độ đánh (cộng dồn Zerk)'],
      },
    });
  }

  // 3. Active Imbue (Fire / Lightning / Cold / Rogue Poison)
  if (player.activeImbue && player.imbueTimer > 0) {
    const sid =
      player.activeImbue === 'fire'
        ? 'fi_imbue'
        : player.activeImbue === 'cold'
        ? 'co_imbue'
        : player.activeImbue === 'poison'
        ? 'eu_rog_poison'
        : 'lt_imbue';
    const def = getSkillDef(sid);
    const col =
      player.activeImbue === 'fire'
        ? '#ef4444'
        : player.activeImbue === 'cold'
        ? '#38bdf8'
        : player.activeImbue === 'poison'
        ? '#4ade80'
        : '#a855f7';
    const bg =
      player.activeImbue === 'fire'
        ? 'bg-red-950/90'
        : player.activeImbue === 'cold'
        ? 'bg-sky-950/90'
        : player.activeImbue === 'poison'
        ? 'bg-emerald-950/90'
        : 'bg-purple-950/90';
    const iconUrl = skillIconBakery.getIconUrl(sid, player.activeImbue === 'poison' ? 'rogue' : player.activeImbue, 'imbue');
    tiles.push({
      key: `imbue_${player.activeImbue}`,
      iconUrl,
      remainingSec: player.imbueTimer,
      borderColor: col,
      bgClass: bg,
      tooltip: {
        title: def?.name || 'Ấn Vũ Khí',
        categoryLabel: player.activeImbue === 'poison' ? 'Tẩm Độc Vũ Khí' : 'Ấn Nguyên Tố (Imbue)',
        categoryColor: col,
        iconUrl,
        remaining: formatShortTime(player.imbueTimer),
        lines: [
          player.activeImbue === 'fire'
            ? 'Cộng sát thương Hỏa cực đại & gây Thiêu Đốt'
            : player.activeImbue === 'cold'
            ? 'Cộng sát thương Băng & gây Làm chậm / Đóng băng'
            : player.activeImbue === 'poison'
            ? 'Cộng sát thương Độc & rút máu DoT liên tục mỗi đòn đánh'
            : 'Cộng sát thương Lôi & gây Tê liệt (Shock)',
        ],
        desc: def?.description,
      },
    });
  }

  // 4. Every VIP Buff (Gold Border)
  for (const vb of player.activeVipBuffs || []) {
    if (!vb || !vb.effects) continue;
    const lines: string[] = [];
    if (vb.effects.expPct) lines.push(`+${vb.effects.expPct}% EXP đánh quái`);
    if (vb.effects.phyAtkPct) lines.push(`+${vb.effects.phyAtkPct}% Sát thương Vật lý`);
    if (vb.effects.magAtkPct) lines.push(`+${vb.effects.magAtkPct}% Sát thương Phép`);
    if (vb.effects.phyDefPct) lines.push(`+${vb.effects.phyDefPct}% Phòng thủ Vật lý`);
    if (vb.effects.dmgReducePct) lines.push(`-${vb.effects.dmgReducePct}% Sát thương nhận vào`);
    if (vb.effects.hpMpPct) lines.push(`+${vb.effects.hpMpPct}% HP & MP tối đa`);
    if (vb.effects.strAdd) lines.push(`+${vb.effects.strAdd} STR / +${vb.effects.intAdd || 0} INT`);
    if (vb.effects.alchemyLuck) lines.push(`+${vb.effects.alchemyLuck}% May mắn Giả Kim`);
    if (vb.effects.zerkRatePct) lines.push(`+${vb.effects.zerkRatePct}% Tốc độ tích Zerk`);

    tiles.push({
      key: `vip_${vb.id}`,
      icon: vb.icon,
      remainingSec: vb.duration,
      borderColor: '#fbbf24',
      bgClass: 'bg-amber-950/90',
      tooltip: {
        title: vb.name,
        categoryLabel: 'Buff VIP F10',
        categoryColor: '#fbbf24',
        icon: vb.icon,
        remaining: formatShortTime(vb.duration),
        lines,
      },
    });
  }

  // 5. Every Skill Buff (Colored by mastery/role!)
  for (const b of player.buffs || []) {
    if (!b || !b.effects) continue;
    const def = getSkillDef(b.skillId);
    const iconUrl = def ? skillIconBakery.getIconUrl(def.id, def.mastery, def.kind) : undefined;
    let borderColor = '#38bdf8';
    let bgClass = 'bg-sky-950/90';
    let catLabel = 'Buff Phòng Thủ';
    if (def?.mastery === 'fire' || b.effects.phyAtkPct) {
      borderColor = '#ef4444';
      bgClass = 'bg-red-950/90';
      catLabel = 'Buff Tấn Công / Hỏa';
    } else if (def?.mastery === 'lightning' || b.effects.magAtkPct || b.effects.speedPct) {
      borderColor = '#a855f7';
      bgClass = 'bg-purple-950/90';
      catLabel = 'Buff Lôi / Tốc Độ';
    } else if (def?.mastery === 'force' || def?.mastery === 'cleric' || b.effects.hpRegenPerSec || b.effects.mpRegenPerSec) {
      borderColor = '#4ade80';
      bgClass = 'bg-emerald-950/90';
      catLabel = 'Buff Trị Liệu / Hỗ Trợ';
    } else if (def?.mastery === 'cold' || b.effects.snowShieldPct) {
      borderColor = '#38bdf8';
      bgClass = 'bg-sky-950/90';
      catLabel = 'Buff Băng / Hộ Giáp';
    }

    const lines: string[] = [];
    if (b.effects.phyAtkPct) lines.push(`+${b.effects.phyAtkPct}% Công Vật lý`);
    if (b.effects.magAtkPct) lines.push(`+${b.effects.magAtkPct}% Công Phép`);
    if (b.effects.phyDefAdd) lines.push(`+${b.effects.phyDefAdd} Thủ Vật lý`);
    if (b.effects.magDefAdd) lines.push(`+${b.effects.magDefAdd} Thủ Phép`);
    if (b.effects.magDmgReducePct) lines.push(`-${b.effects.magDmgReducePct}% Sát thương Phép nhận`);
    if (b.effects.allDmgReducePct) lines.push(`-${b.effects.allDmgReducePct}% Toàn bộ sát thương nhận`);
    if (b.effects.hpMaxPctMod) lines.push(`${b.effects.hpMaxPctMod > 0 ? '+' : ''}${b.effects.hpMaxPctMod}% HP tối đa`);
    if (b.effects.defPctMod) lines.push(`${b.effects.defPctMod > 0 ? '+' : ''}${b.effects.defPctMod}% Phòng thủ`);
    if (b.effects.reflectPct) lines.push(`Phản lại ${b.effects.reflectPct}% sát thương lên kẻ tấn công`);
    if (b.effects.blockAdd) lines.push(`+${b.effects.blockAdd}% Tỉ lệ Đỡ đòn`);
    if (b.effects.parryAdd) lines.push(`+${b.effects.parryAdd}% Né tránh`);
    if (b.effects.speedPct) lines.push(`+${b.effects.speedPct}% Tốc độ di chuyển`);
    if (b.effects.snowShieldPct) lines.push(`Tuyết Thuẫn hấp thụ ${b.effects.snowShieldPct}% sát thương bằng MP`);
    if (b.effects.statusResistPct) lines.push(`+${b.effects.statusResistPct}% Kháng trạng thái`);
    if (b.effects.critAdd) lines.push(`+${b.effects.critAdd}% Chí mạng`);
    if (b.effects.hpRegenPerSec) lines.push(`Hồi +${b.effects.hpRegenPerSec} HP/giây`);
    if (b.effects.mpRegenPerSec) lines.push(`Hồi +${b.effects.mpRegenPerSec} MP/giây`);
    if (b.effects.stealth) {
      lines.push(
        b.effects.stealthBonusPct
          ? `Đang Tàng Hình — đòn đầu phá ẩn +${b.effects.stealthBonusPct}% sát thương!`
          : 'Đang Tàng Hình — quái không phát hiện'
      );
    }
    if (b.effects.antiAggro) lines.push('Hòa Âm Tĩnh Lặng — quái thường không chủ động tấn công');

    tiles.push({
      key: `buff_${b.skillId}`,
      icon: b.icon,
      iconUrl,
      remainingSec: b.duration,
      borderColor,
      bgClass,
      tooltip: {
        title: b.name,
        categoryLabel: catLabel,
        categoryColor: borderColor,
        icon: b.icon,
        iconUrl,
        remaining: formatShortTime(b.duration),
        lines,
        desc: def?.description,
      },
    });
  }

  // 6. Active Debuffs on player
  player.statuses.forEach((s, idx) => {
    tiles.push({
      key: `status_${s.type}_${idx}`,
      icon: '☠️',
      remainingSec: s.duration,
      borderColor: '#dc2626',
      bgClass: 'bg-red-950/95',
      tooltip: {
        title: `Trạng thái bất lợi: ${s.type.toUpperCase()}`,
        categoryLabel: 'Debuff',
        categoryColor: '#f87171',
        icon: '☠️',
        remaining: formatShortTime(s.duration),
        lines: ['Hãy dùng Thuốc Giải Độc (Universal Pill) hoặc Tịnh Hóa Thuật để xóa!'],
      },
    });
  });

  return tiles;
}

export const GameHUD: React.FC<Props> = ({ engine, hud, devUnlocked = false, onOpenModal }) => {
  const { player, stats, zone, target, autoBot, botStage, logs, globalBanner, uniqueStatuses, timeOfDay, caravan, instance, nearbyNpc, fps, potionCooldowns, autoAttackTargetId } = hud;
  const [isTouchDevice, setIsTouchDevice] = useState(false);

  useEffect(() => {
    updateTooltipPotionCooldowns(potionCooldowns);
  }, [potionCooldowns]);
  const [winSize, setWinSize] = useState<{ w: number; h: number }>({
    w: typeof window !== 'undefined' ? window.innerWidth : 1280,
    h: typeof window !== 'undefined' ? window.innerHeight : 720,
  });
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [joyOffset, setJoyOffset] = useState({ x: 0, y: 0 });
  const joyOriginRef = useRef<{ x: number; y: number } | null>(null);

  // Collapsible HUD states (menu auto-collapsed on phones to keep viewport wide open!)
  const [playerExpanded, setPlayerExpanded] = useState(false);
  const [questExpanded, setQuestExpanded] = useState(false);
  const [menuExpanded, setMenuExpanded] = useState(() => (typeof window !== 'undefined' ? window.innerWidth >= 900 : true));

  const playerBoxRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const touch = 'ontouchstart' in window || navigator.maxTouchPoints > 0;
    setIsTouchDevice(touch);
    const updateSize = (force = false) => {
      const w = Math.round(window.innerWidth);
      const h = Math.round(window.innerHeight);
      setWinSize((prev) => {
        if (!force && Math.abs(w - prev.w) < 8 && Math.abs(h - prev.h) < 95) return prev;
        return { w, h };
      });
      if (Math.min(w, h) < 600) {
        setMenuExpanded(false);
      }
    };
    const onResize = () => updateSize(false);
    const onOrient = () => updateSize(true);
    const onFs = () => setIsFullscreen(!!document.fullscreenElement);
    updateSize(true);
    window.addEventListener('resize', onResize);
    window.addEventListener('orientationchange', onOrient);
    document.addEventListener('fullscreenchange', onFs);
    return () => {
      window.removeEventListener('resize', onResize);
      window.removeEventListener('orientationchange', onOrient);
      document.removeEventListener('fullscreenchange', onFs);
    };
  }, []);

  const toggleFullscreen = () => {
    try {
      if (!document.fullscreenElement) {
        document.documentElement.requestFullscreen?.().catch(() => {});
      } else {
        document.exitFullscreen?.().catch(() => {});
      }
    } catch {
      // Ignore on browsers without Fullscreen API (e.g. iOS Safari standalone)
    }
  };

  // Close player dropdown when clicking outside
  useEffect(() => {
    const onDocDown = (e: MouseEvent) => {
      const targetNode = e.target as Node;
      if (playerExpanded && playerBoxRef.current && !playerBoxRef.current.contains(targetNode)) {
        setPlayerExpanded(false);
      }
    };
    document.addEventListener('mousedown', onDocDown);
    return () => document.removeEventListener('mousedown', onDocDown);
  }, [playerExpanded]);

  const hpPct = Math.min(100, Math.max(0, (player.hp / Math.max(1, stats.maxHp)) * 100));
  const mpPct = Math.min(100, Math.max(0, (player.mp / Math.max(1, stats.maxMp)) * 100));
  const expPct = Math.min(100, Math.max(0, (player.exp / Math.max(1, player.expToNext)) * 100));
  const fullOrbs = Math.floor(player.zerkPoints / 100);
  const hwan = HWAN_TITLES[player.hwanTitle] || HWAN_TITLES[0];

  const activeQuests = QUEST_LIST.filter((q) => {
    const p = player.quests[q.id];
    return p && (p.status === 'active' || p.status === 'completed');
  });
  const hasReadyQuest = activeQuests.some((q) => (player.quests[q.id]?.progress || 0) >= q.requiredCount);

  const buffTiles = buildMiniBuffTiles(hud);
  const isSmallViewport = Math.min(winSize.w, winSize.h) < 600 || winSize.w < 768;
  const showMobileControls = isTouchDevice || engine.settings.forceMobileUI || isSmallViewport;
  const isMobilePortrait = showMobileControls && winSize.h > winSize.w && winSize.w < 768;
  const isMobileCompact = showMobileControls && isSmallViewport;
  const safeTod = Number.isFinite(timeOfDay) ? ((timeOfDay % 24) + 24) % 24 : 10.5;
  const hourStr = `${String(Math.floor(safeTod)).padStart(2, '0')}:${String(Math.floor((safeTod % 1) * 60)).padStart(2, '0')}`;

  const onJoyStart = (e: React.PointerEvent) => {
    (e.target as HTMLElement).setPointerCapture(e.pointerId);
    joyOriginRef.current = { x: e.clientX, y: e.clientY };
  };
  const onJoyMove = (e: React.PointerEvent) => {
    if (!joyOriginRef.current) return;
    const dx = e.clientX - joyOriginRef.current.x;
    const dy = e.clientY - joyOriginRef.current.y;
    const maxR = 36;
    const dist = Math.hypot(dx, dy);
    const clamped = dist > maxR ? maxR / dist : 1;
    const ox = dx * clamped;
    const oy = dy * clamped;
    setJoyOffset({ x: ox, y: oy });
    engine.setJoystick(ox / maxR, oy / maxR);
  };
  const onJoyEnd = () => {
    joyOriginRef.current = null;
    setJoyOffset({ x: 0, y: 0 });
    engine.setJoystick(0, 0);
  };

  // Reusable Compact Mobile Joystick (92px semi-transparent)
  const renderMobileJoystick = () => (
    <div className="pointer-events-auto relative w-[92px] h-[92px] flex items-center justify-center shrink-0">
      <div
        onPointerDown={onJoyStart}
        onPointerMove={onJoyMove}
        onPointerUp={onJoyEnd}
        onPointerCancel={onJoyEnd}
        className="w-[92px] h-[92px] rounded-full bg-black/35 border-2 border-amber-400/55 flex items-center justify-center touch-none backdrop-blur-[1px]"
      >
        <div
          className="w-9 h-9 rounded-full bg-amber-400/75 border-2 border-amber-100 shadow-md"
          style={{ transform: `translate(${joyOffset.x}px, ${joyOffset.y}px)` }}
        />
      </div>
    </div>
  );

  // Reusable Mobile Quick HP & MP Potion Buttons with Radial Clock Cooldown & 0.1s Countdown
  const renderMobileQuickPotions = (vertical = false) => {
    const hpPots = player.inventory.filter((i) => i.category === 'potion_hp').sort((a, b) => (b.healAmount || 0) - (a.healAmount || 0));
    const mpPots = player.inventory.filter((i) => i.category === 'potion_mp').sort((a, b) => (b.healAmount || 0) - (a.healAmount || 0));
    const hpCount = hpPots.reduce((s, i) => s + i.quantity, 0);
    const mpCount = mpPots.reduce((s, i) => s + i.quantity, 0);
    const hpCd = potionCooldowns.hpPotionCooldownRemaining;
    const hpMax = potionCooldowns.hpPotionCooldownMax || 1.0;
    const hpPctCd = hpCd > 0 ? Math.min(100, (hpCd / Math.max(0.05, hpMax)) * 100) : 0;
    const mpCd = potionCooldowns.mpPotionCooldownRemaining;
    const mpMax = potionCooldowns.mpPotionCooldownMax || 1.0;
    const mpPctCd = mpCd > 0 ? Math.min(100, (mpCd / Math.max(0.05, mpMax)) * 100) : 0;

    return (
      <div className={`pointer-events-auto flex ${vertical ? 'flex-col' : 'flex-row'} items-center gap-1.5 select-none`}>
        {/* Quick HP Potion */}
        <button
          {...bindItemTooltip(hpPots[0] || createConsumable('hp_pot_s', 1))}
          onClick={() => {
            audioSys.unlock();
            engine.useBestPotion('potion_hp');
          }}
          title="Uống nhanh Bình Máu (HP)"
          className="sro-slot relative w-[34px] h-[34px] rounded-full overflow-hidden border border-red-400/85 shadow-md active:scale-95 flex items-center justify-center"
        >
          <img src={skillIconBakery.getIconUrl('hp_pot', 'item', 'item')} alt="HP" className="w-full h-full object-cover" draggable={false} />
          <span className="absolute bottom-0 right-1 text-[8px] font-black text-white [text-shadow:0_1px_2px_#000]">
            {hpCount}
          </span>
          {hpCd > 0 && (
            <div
              className="absolute inset-0 flex items-center justify-center pointer-events-none"
              style={{
                background: `conic-gradient(rgba(8, 6, 4, 0.84) ${hpPctCd * 3.6}deg, rgba(8, 6, 4, 0.22) 0deg)`,
              }}
            >
              <span className="text-[9px] font-black text-yellow-200 [text-shadow:0_1px_2px_#000,0_0_4px_#000,-1px_-1px_0_#000,1px_-1px_0_#000,-1px_1px_0_#000,1px_1px_0_#000]">
                {hpCd.toFixed(1)}s
              </span>
            </div>
          )}
        </button>

        {/* Quick MP Potion */}
        <button
          {...bindItemTooltip(mpPots[0] || createConsumable('mp_pot_s', 1))}
          onClick={() => {
            audioSys.unlock();
            engine.useBestPotion('potion_mp');
          }}
          title="Uống nhanh Bình Mana (MP)"
          className="sro-slot relative w-[34px] h-[34px] rounded-full overflow-hidden border border-sky-400/85 shadow-md active:scale-95 flex items-center justify-center"
        >
          <img src={skillIconBakery.getIconUrl('mp_pot', 'item', 'item')} alt="MP" className="w-full h-full object-cover" draggable={false} />
          <span className="absolute bottom-0 right-1 text-[8px] font-black text-white [text-shadow:0_1px_2px_#000]">
            {mpCount}
          </span>
          {mpCd > 0 && (
            <div
              className="absolute inset-0 flex items-center justify-center pointer-events-none"
              style={{
                background: `conic-gradient(rgba(8, 6, 4, 0.84) ${mpPctCd * 3.6}deg, rgba(8, 6, 4, 0.22) 0deg)`,
              }}
            >
              <span className="text-[9px] font-black text-yellow-200 [text-shadow:0_1px_2px_#000,0_0_4px_#000,-1px_-1px_0_#000,1px_-1px_0_#000,-1px_1px_0_#000,1px_1px_0_#000]">
                {mpCd.toFixed(1)}s
              </span>
            </div>
          )}
        </button>
      </div>
    );
  };

  // Reusable Ergonomic Mobile Arc Action Cluster (Center Basic Attack + 4 Quick Skills + Zerk/Loot/Bot)
  const renderMobileActionCluster = () => {
    const arcPositions = [
      { left: 6, top: 64 },   // Skill 1 (left-lower)
      { left: 14, top: 20 },  // Skill 2 (upper-left)
      { left: 54, top: 0 },   // Skill 3 (top)
      { left: 96, top: 14 },  // Skill 4 (upper-right)
    ];
    return (
      <div className="pointer-events-auto relative w-[144px] h-[126px] shrink-0 select-none">
        {/* 4 Arc Quick Skill Buttons */}
        {[0, 1, 2, 3].map((slotIdx) => {
          const sl = player.hotbars[player.activeHotbarPage]?.[slotIdx];
          const sk = sl?.type === 'skill' ? getSkillDef(sl.id) : null;
          const cd = sk ? player.skillCooldowns[sk.id] || 0 : 0;
          const url = sk ? skillIconBakery.getIconUrl(sk.id, sk.mastery, sk.kind) : null;
          const pos = arcPositions[slotIdx];
          return (
            <button
              key={slotIdx}
              style={{ left: pos.left, top: pos.top }}
              onClick={() => {
                audioSys.unlock();
                engine.triggerHotbarSlot(slotIdx);
              }}
              className="sro-slot absolute w-[38px] h-[38px] rounded-full overflow-hidden flex items-center justify-center border border-amber-400/80 shadow-md active:scale-95"
            >
              {url ? (
                <img src={url} alt={sk?.name} className="w-full h-full object-cover" draggable={false} />
              ) : (
                <span className="text-[11px] font-bold text-amber-200">{slotIdx + 1}</span>
              )}
              {cd > 0 && (
                <div className="absolute inset-0 bg-black/75 flex items-center justify-center text-[9px] font-extrabold text-amber-200">
                  {cd.toFixed(1)}
                </div>
              )}
            </button>
          );
        })}

        {/* Central Basic Attack Button (54x54) -> Engages Continuous Auto-Attack Loop! */}
        <button
          style={{ right: 8, bottom: 10 }}
          onClick={() => {
            audioSys.unlock();
            engine.triggerManualBasicAttack();
          }}
          title="Đánh thường liên tục đến khi quái chết"
          className={`sro-btn-gold absolute w-[54px] h-[54px] rounded-full text-xl font-black flex items-center justify-center active:scale-95 ${
            autoAttackTargetId
              ? 'ring-2 ring-yellow-200 shadow-[0_0_22px_rgba(251,191,36,0.9)]'
              : 'shadow-[0_0_16px_rgba(245,158,11,0.55)]'
          }`}
        >
          ⚔️
        </button>

        {/* Small Zerk Button */}
        <button
          style={{ left: 32, bottom: 2 }}
          onClick={() => {
            audioSys.unlock();
            engine.activateZerk();
          }}
          title="Cuồng Nộ (Zerk)"
          className={`sro-slot absolute w-[30px] h-[30px] rounded-full overflow-hidden border ${
            fullOrbs >= 5 || player.zerkActive ? 'border-amber-300 ring-1 ring-amber-400 animate-pulse' : 'border-amber-600/60 opacity-80'
          }`}
        >
          <img src={skillIconBakery.getIconUrl('zerk_flame', 'zerk', 'buff')} alt="Zerk" className="w-full h-full object-cover" draggable={false} />
        </button>

        {/* Small Pickup Button */}
        <button
          style={{ left: 0, bottom: 2 }}
          onClick={() => {
            audioSys.unlock();
            engine.pickupNearestLoot();
          }}
          title="Nhặt đồ"
          className="sro-btn absolute w-[28px] h-[28px] rounded-full text-xs flex items-center justify-center"
        >
          ✋
        </button>
      </div>
    );
  };

  return (
    <div className="pointer-events-none fixed inset-0 z-10 flex flex-col justify-between hud-safe-inset md:p-2.5 overflow-hidden">
      {/* ==================== TOP ROW ==================== */}
      <div className="flex items-start justify-between gap-1.5 sm:gap-2 min-w-0">
        {/* TOP-LEFT: ULTRA-COMPACT PLAYER PLATE + EXPANDABLE DROPDOWN + SEPARATE MINI BUFF STRIP */}
        <div ref={playerBoxRef} className={`pointer-events-auto flex flex-col items-start gap-1 ${isMobileCompact ? 'max-w-[172px]' : 'max-w-[260px]'}`}>
          {/* Ultra-Compact Player Plate */}
          <div
            onClick={() => setPlayerExpanded((v) => !v)}
            title="Nhấn để xem thông tin chi tiết nhân vật, Vàng, Silk & Cuồng Nộ"
            className={`sro-panel rounded-lg cursor-pointer select-none hover:border-amber-400/90 transition ${
              isMobileCompact ? 'px-1.5 py-1 w-[158px] sm:w-[168px]' : 'px-2 py-1.5 w-[210px]'
            }`}
          >
            {/* Row 1: Lv + Name + Caret */}
            <div className="flex items-center justify-between gap-1 mb-0.5 sm:mb-1">
              <div className="flex items-center gap-1 min-w-0">
                <span className="bg-gradient-to-b from-amber-400 to-amber-700 text-[#1b120b] font-black text-[9px] sm:text-[10px] px-1 py-0.5 rounded leading-none shrink-0">
                  Lv.{player.level}
                </span>
                <span className="font-wuxia font-bold text-[11px] sm:text-xs text-amber-100 truncate leading-none">
                  {player.name}
                </span>
                {hud.isDevSession && (
                  <span className="bg-emerald-900/90 border border-emerald-400/80 text-emerald-200 font-black text-[8px] px-1 py-0.5 rounded leading-none shrink-0" title="Đang dùng ô Save DEV riêng — không ghi đè Save Chính">
                    SAVE TEST
                  </span>
                )}
              </div>
              <span className="text-[10px] text-amber-300/90 shrink-0">{playerExpanded ? '▴' : '▾'}</span>
            </div>

            {/* Row 2: Crisp Crimson HP Bar */}
            <div className={`relative ${isMobileCompact ? 'h-3' : 'h-3.5'} bg-black/85 rounded border border-[#7c352d] overflow-hidden mb-0.5 sm:mb-1`}>
              <div className="h-full wuxia-bar-hp transition-all duration-100" style={{ width: `${hpPct}%` }} />
              <div className="absolute inset-0 flex items-center justify-center text-[8px] sm:text-[9px] font-bold text-white drop-shadow leading-none">
                {Math.round(player.hp).toLocaleString()}/{stats.maxHp.toLocaleString()}
              </div>
            </div>

            {/* Row 3: Crisp Sapphire MP Bar */}
            <div className={`relative ${isMobileCompact ? 'h-3' : 'h-3.5'} bg-black/85 rounded border border-[#2c5c7a] overflow-hidden`}>
              <div className="h-full wuxia-bar-mp transition-all duration-100" style={{ width: `${mpPct}%` }} />
              <div className="absolute inset-0 flex items-center justify-center text-[8px] sm:text-[9px] font-bold text-white drop-shadow leading-none">
                {Math.round(player.mp).toLocaleString()}/{stats.maxMp.toLocaleString()}
              </div>
            </div>

            {/* Ultra-slim 6px Zerk 5-dot bar right under MP */}
            <div className="flex items-center justify-center gap-1.5 mt-1" title="Hạt Linh Hồn Cuồng Nộ (đủ 5 hạt nhấn Tab)">
              {[0, 1, 2, 3, 4].map((idx) => (
                <span
                  key={idx}
                  className={`w-1.5 h-1.5 rounded-full transition ${
                    player.zerkActive
                      ? 'bg-amber-300 shadow-[0_0_6px_#fbbf24] animate-pulse'
                      : fullOrbs >= 5
                      ? 'bg-amber-400 shadow-[0_0_5px_#fbbf24] animate-pulse'
                      : idx < fullOrbs
                      ? 'bg-sky-400'
                      : 'bg-[#2a2018] border border-[#5a4525]/70'
                  }`}
                />
              ))}
            </div>
          </div>

          {/* EXPANDED PLAYER DETAILS DROPDOWN (Only shown when clicked!) */}
          {playerExpanded && (
            <div className="sro-panel rounded-xl p-2.5 w-[245px] space-y-2 text-[11px] border-amber-400/80 shadow-[0_8px_24px_rgba(0,0,0,0.85)]">
              <div className="flex items-center justify-between border-b border-[#5a4525]/60 pb-1.5">
                <span className="font-bold" style={{ color: hwan.color }}>
                  👑 {player.hwanTitle > 0 ? hwan.name : player.race === 'chinese' ? 'Hiệp Khách Châu Á' : 'Chiến Binh Châu Âu'}
                </span>
                <span className="text-[10px] text-emerald-300 font-bold">EXP {expPct.toFixed(1)}%</span>
              </div>

              <div className="grid grid-cols-2 gap-1.5 bg-black/45 p-2 rounded-lg">
                <div className="text-amber-200 font-bold">💰 {player.gold.toLocaleString()}</div>
                <button
                  onClick={() => {
                    setPlayerExpanded(false);
                    onOpenModal('f10');
                  }}
                  className="text-sky-300 font-bold text-right hover:underline cursor-pointer"
                >
                  💎 {player.silk.toLocaleString()} Silk
                </button>
                <div className="col-span-2 text-amber-100/85 text-[10px] flex items-center justify-between gap-2">
                  <span>
                    ⚡ Mastery: <b className="text-amber-300">{stats.currentMasterySum}/{stats.maxMasterySum}</b>
                  </span>
                  {(() => {
                    const dc = DIFFICULTY_CONFIG[player.difficulty || 'normal'] || DIFFICULTY_CONFIG.normal;
                    return (
                      <span className="font-bold" style={{ color: dc.color }} title={dc.desc}>
                        {dc.icon} {dc.label}
                      </span>
                    );
                  })()}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-1.5">
                <button
                  onClick={() => engine.activateZerk()}
                  disabled={!player.zerkActive && fullOrbs < 5}
                  className={`py-1.5 px-2 rounded text-[11px] font-bold cursor-pointer ${
                    player.zerkActive
                      ? 'bg-amber-500 text-black animate-pulse'
                      : fullOrbs >= 5
                      ? 'sro-btn-gold'
                      : 'bg-[#221a13] text-amber-200/40 border border-[#4a3921]'
                  }`}
                >
                  {player.zerkActive ? `🔥 ZERK ${Math.ceil(player.zerkTimer)}s` : `🔥 Cuồng Nộ (${fullOrbs}/5)`}
                </button>

                {player.equipment.devil_spirit ? (
                  <button
                    onClick={() => engine.activateDevilSpirit()}
                    disabled={player.devilSpiritActive || player.devilSpiritCd > 0}
                    className={`py-1.5 px-2 rounded text-[11px] font-bold cursor-pointer ${
                      player.devilSpiritActive
                        ? 'bg-fuchsia-600 text-white animate-pulse'
                        : player.devilSpiritCd <= 0
                        ? 'bg-gradient-to-r from-red-700 to-fuchsia-700 text-amber-100 border border-fuchsia-300'
                        : 'bg-[#221a13] text-stone-400 border border-[#4a3921]'
                    }`}
                  >
                    {player.devilSpiritActive
                      ? `😈 QUỶ ${Math.ceil(player.devilSpiritTimer)}s`
                      : player.devilSpiritCd > 0
                      ? `😈 CD ${Math.ceil(player.devilSpiritCd)}s`
                      : '😈 Biến Quỷ'}
                  </button>
                ) : (
                  <button
                    onClick={() => {
                      setPlayerExpanded(false);
                      onOpenModal('char');
                    }}
                    className="sro-btn py-1.5 px-2 rounded text-[11px] font-bold cursor-pointer"
                  >
                    👤 Nhân Vật [C]
                  </button>
                )}
              </div>

              <div className="flex gap-1.5">
                <button
                  onClick={() => {
                    setPlayerExpanded(false);
                    onOpenModal('char');
                  }}
                  className="sro-btn flex-1 py-1.5 rounded text-[10px] font-bold text-amber-200 cursor-pointer"
                >
                  👤 Bảng Nhân Vật & Auto Bơm Máu [C]
                </button>
              </div>
            </div>
          )}

          {/* 5. SEPARATE MINI BUFF TILES ROW (22x22 mobile / 28x28 PC, auto-wrap, pulse <10s, hover tooltip!) */}
          {buffTiles.length > 0 && (
            <div className={`flex flex-wrap gap-1 ${isMobileCompact ? 'max-w-[168px]' : 'max-w-[230px]'}`}>
              {buffTiles.map((bt) => {
                const low = bt.remainingSec > 0 && bt.remainingSec < 10;
                return (
                  <div
                    key={bt.key}
                    {...bindBuffTooltip(bt.tooltip)}
                    style={{ borderColor: bt.borderColor }}
                    className={`relative ${isMobileCompact ? 'w-[22px] h-[22px]' : 'w-[28px] h-[28px]'} rounded border-[1.5px] overflow-hidden flex items-center justify-center cursor-help shadow-md ${bt.bgClass} ${
                      low ? 'animate-pulse ring-1 ring-white/80' : ''
                    }`}
                  >
                    {bt.iconUrl ? (
                      <img src={bt.iconUrl} alt={bt.tooltip.title} className="w-full h-full object-cover" draggable={false} />
                    ) : (
                      <span className={`${isMobileCompact ? 'text-[11px]' : 'text-sm'} leading-none -mt-0.5`}>{bt.icon}</span>
                    )}
                    <span className="absolute bottom-0 inset-x-0 bg-black/80 text-[7px] sm:text-[8px] font-black text-amber-200 text-center leading-tight py-[0.5px]">
                      {formatShortTime(bt.remainingSec)}
                    </span>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* TOP-CENTER: Target Bar + Global Banner + Instance Status */}
        <div className="flex-1 flex flex-col items-center gap-1 max-w-md mx-auto">
          {globalBanner && (
            <div
              className="sro-panel font-wuxia px-3.5 py-1 rounded-full text-xs font-extrabold text-center animate-pulse"
              style={{ color: globalBanner.color, borderColor: globalBanner.color }}
            >
              {globalBanner.text}
            </div>
          )}

          {instance.type !== 'world' && (
            <div className="pointer-events-auto sro-panel px-2.5 py-1 rounded-lg flex items-center gap-2 text-[11px]">
              <span className="font-bold text-purple-300">
                🌀 {instance.name} — Ải {instance.wave}/{instance.maxWaves} • ⏱️ {Math.ceil(instance.timer)}s
              </span>
              <button
                onClick={() => engine.exitInstance(false)}
                className="px-2 py-0.5 bg-red-900/80 border border-red-400 rounded text-red-100 cursor-pointer"
              >
                Thoát
              </button>
            </div>
          )}

          {caravan && !caravan.completed && !caravan.failed && (
            <div className="sro-panel px-2.5 py-0.5 rounded-lg text-[11px] text-amber-200 border-amber-400">
              🐪 Chuyến {caravan.stars}★ → <b>{caravan.destTownId}</b> | HP: {Math.round(caravan.hp)}/{caravan.maxHp}
            </div>
          )}

          <TargetBarWidget target={target} />
        </div>

        {/* TOP-RIGHT: Slimmer Minimap + Fullscreen Toggle + Collapsible Quick Menu */}
        <div className="pointer-events-auto flex flex-col items-end gap-1 shrink-0">
          <MinimapWidget
            currentMapId={hud.currentMapId}
            playerX={player.x}
            playerY={player.y}
            uniqueStatuses={uniqueStatuses}
            zoneShortName={zone.shortName}
            zoneIsTown={zone.isTown}
            zoneMinLv={zone.minLevel}
            zoneMaxLv={zone.maxLevel}
            hourStr={hourStr}
            weather={zone.weather}
            fps={fps}
            showFps={engine.settings.showFps}
            compactMobile={isMobileCompact}
            onOpenMap={() => onOpenModal('map')}
          />

          {/* Compact Toggle Bar + Fullscreen ⛶ + Menu Buttons */}
          <div className="flex items-center gap-1">
            {showMobileControls && (
              <button
                onClick={toggleFullscreen}
                title={isFullscreen ? 'Thoát Toàn màn hình' : 'Bật Toàn màn hình (ẩn thanh địa chỉ)'}
                className="sro-btn px-1.5 py-0.5 rounded text-[11px] font-black cursor-pointer"
              >
                {isFullscreen ? '🗗' : '⛶'}
              </button>
            )}
            <button
              onClick={() => onOpenModal('f10')}
              title="Cửa Hàng VIP — Siêu Thị F10 (Item Mall)"
              className="sro-btn-gold px-1.5 sm:px-2 py-0.5 rounded text-[10px] sm:text-[11px] font-black cursor-pointer flex items-center gap-0.5 shadow-[0_0_8px_rgba(251,191,36,0.45)]"
            >
              <span>💎</span>
              <span>F10</span>
            </button>
            <button
              onClick={() => setMenuExpanded((v) => !v)}
              title={menuExpanded ? 'Thu gọn thanh menu cho thoáng màn hình' : 'Mở rộng thanh menu chức năng'}
              className="sro-btn relative px-1.5 sm:px-2 py-0.5 rounded text-[10px] font-bold cursor-pointer"
            >
              {menuExpanded ? '▴ Ẩn' : '☰'}
              {!menuExpanded && stats.currentMasterySum === 0 && stats.maxMasterySum > 0 && (
                <span
                  aria-label="Có điểm Mastery chưa cộng"
                  className="absolute -top-0.5 -right-0.5 w-2 h-2 rounded-full bg-amber-300 shadow-[0_0_6px_#fbbf24] animate-pulse"
                />
              )}
            </button>
          </div>

          {menuExpanded && (
            <div className="flex flex-wrap justify-end gap-1 max-w-[184px]">
              {[
                { id: 'char', label: 'C', title: 'Nhân vật (C)', icon: '👤' },
                { id: 'inv', label: 'I', title: 'Túi đồ (I)', icon: '🎒' },
                {
                  id: 'skills',
                  label: 'S',
                  title:
                    stats.currentMasterySum === 0 && stats.maxMasterySum > 0
                      ? `Kỹ năng (S) — Bạn còn ${stats.maxMasterySum} điểm Mastery chưa cộng!`
                      : 'Kỹ năng (S)',
                  icon: '⚡',
                },
                { id: 'alchemy', label: 'Y', title: 'Giả kim (Y)', icon: '⚗️' },
                { id: 'quests', label: 'Q', title: 'Nhiệm vụ (Q)', icon: '📜' },
                { id: 'pets', label: 'P', title: 'Thú nuôi (P)', icon: '🐎' },
                { id: 'job', label: 'J', title: 'Nghề nghiệp (J)', icon: '🐪' },
                { id: 'bot', label: 'Z', title: 'Auto-Bot (Z)', icon: '🤖' },
                { id: 'endgame', label: 'Boss', title: 'Boss Radar / FGW / Đấu Trường / Công Thành', icon: '👑' },
                { id: 'settings', label: '', title: 'Cài đặt Đồ họa & Lưu Save', icon: '⚙️' },
                ...(devUnlocked && engine.settings.showDevButton
                  ? [{ id: 'dev', label: 'DEV', title: 'Bảng Công Cụ Dev Test Nhanh (F9)', icon: '🛠️' }]
                  : []),
              ].map((b) => {
                const showSkillDot = b.id === 'skills' && stats.currentMasterySum === 0 && stats.maxMasterySum > 0;
                return (
                  <button
                    key={b.id}
                    onClick={() => onOpenModal(b.id)}
                    title={b.title}
                    className={`sro-btn relative px-1.5 py-0.5 rounded text-[11px] font-bold cursor-pointer flex items-center gap-0.5 ${
                      b.id === 'bot' && autoBot.enabled
                        ? 'border-sky-400 text-sky-300'
                        : b.id === 'dev'
                        ? 'border-emerald-400 text-emerald-300'
                        : ''
                    }`}
                  >
                    <span>{b.icon}</span>
                    {b.label && <span className="hidden md:inline text-[9px]">{b.label}</span>}
                    {showSkillDot && (
                      <span
                        aria-label="Chưa cộng điểm Mastery"
                        className="absolute -top-0.5 -right-0.5 w-2 h-2 rounded-full bg-amber-300 shadow-[0_0_7px_#fbbf24] animate-pulse"
                      />
                    )}
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* ==================== 2. LEFT EDGE: COLLAPSED QUEST PILL + NPC PROMPT ==================== */}
      <div className="flex items-center justify-between my-auto pointer-events-none">
        <div className="flex flex-col items-start gap-1.5 pointer-events-auto">
          {/* Sleek Collapsed Quest Pill */}
          {!questExpanded ? (
            <button
              onClick={() => setQuestExpanded(true)}
              className="sro-panel px-2.5 py-1.5 rounded-r-lg border-l-0 text-xs font-bold text-amber-200 hover:border-amber-400 cursor-pointer flex items-center gap-1.5 shadow"
              title="Nhấn để xem tiến độ Nhiệm Vụ Đang Làm"
            >
              <span>📜 NV ({activeQuests.length})</span>
              {hasReadyQuest && (
                <span className="w-2 h-2 rounded-full bg-emerald-400 shadow-[0_0_6px_#34d399] animate-pulse" />
              )}
            </button>
          ) : (
            <div className="sro-panel rounded-lg p-2.5 w-60 space-y-1.5 shadow-[0_8px_24px_rgba(0,0,0,0.85)]">
              <div className="text-[11px] font-wuxia font-bold text-amber-300 flex items-center justify-between">
                <span>📜 Nhiệm Vụ ({activeQuests.length})</span>
                <div className="flex items-center gap-2 font-sans">
                  <button
                    onClick={() => {
                      setQuestExpanded(false);
                      onOpenModal('quests');
                    }}
                    className="text-[10px] underline text-amber-200 cursor-pointer"
                  >
                    Tất cả [Q]
                  </button>
                  <button
                    onClick={() => setQuestExpanded(false)}
                    className="text-xs text-stone-300 hover:text-white cursor-pointer px-1"
                    title="Thu gọn"
                  >
                    ×
                  </button>
                </div>
              </div>
              {activeQuests.length === 0 ? (
                <div className="text-[11px] text-stone-400 italic">Chưa nhận nhiệm vụ nào.</div>
              ) : (
                activeQuests.slice(0, 4).map((q) => {
                  const prog = player.quests[q.id];
                  if (!prog) return null;
                  const done = (prog.progress || 0) >= q.requiredCount;
                  return (
                    <div key={q.id} className="text-[11px] border-t border-[#6b532c]/40 pt-1">
                      <div className={`font-semibold ${done ? 'text-emerald-300' : 'text-amber-100'}`}>
                        {done ? '✅ ' : '• '}
                        {q.title}
                      </div>
                      <div className="flex items-center justify-between text-[10px] text-amber-200/75">
                        <span>
                          {q.targetName}: {prog.progress}/{q.requiredCount}
                        </span>
                        {done ? (
                          <button
                            onClick={() => engine.turnInQuest(q.id)}
                            className="text-emerald-300 font-bold underline cursor-pointer"
                          >
                            Nhận thưởng
                          </button>
                        ) : (
                          <button
                            onClick={() => engine.navigateToZone(q.targetZoneId)}
                            className="text-sky-300 underline cursor-pointer"
                          >
                            Dẫn đường
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          )}

          {nearbyNpc && (
            <button
              onClick={() => {
                if (nearbyNpc.role === 'transfer' && nearbyNpc.transferPortalId) {
                  const p = getPortalsOnMap(hud.currentMapId).find((pt) => pt.id === nearbyNpc.transferPortalId);
                  if (p) engine.onOpenTransferPortal?.(p);
                } else {
                  engine.onOpenNpc?.(nearbyNpc);
                }
              }}
              className="sro-btn-gold px-2.5 py-1.5 rounded-lg text-xs font-bold text-left cursor-pointer max-w-[215px]"
            >
              {nearbyNpc.role === 'transfer' ? '⛵ ' : '💬 '}
              {nearbyNpc.name}
              <div className="text-[10px] font-normal text-amber-100/90 truncate">{nearbyNpc.title}</div>
            </button>
          )}
        </div>
      </div>

      {/* ==================== BOTTOM ROW (RESPONSIVE PC / MOBILE LANDSCAPE / MOBILE PORTRAIT) ==================== */}
      {isMobilePortrait ? (
        /* MOBILE PORTRAIT: Elevated Joystick + Quick Potions + Arc Cluster ABOVE the bottom Hotbar so nothing ever overlaps! */
        <div className="flex flex-col gap-1.5 w-full min-w-0">
          {/* Upper mobile control row: Joystick (left) + Quick HP/MP & Auto/Bot (center) + Arc Action Cluster (right) */}
          <div className="flex items-end justify-between gap-2 px-0.5">
            {renderMobileJoystick()}
            <div className="flex-1 flex flex-col items-center gap-1.5 min-w-0">
              {renderMobileQuickPotions(false)}
              <div className="pointer-events-auto flex items-center gap-1">
                <button
                  onClick={() => engine.toggleAutoBot()}
                  className={`px-2 py-0.5 rounded text-[9px] font-bold border ${
                    autoBot.enabled ? 'bg-sky-700 border-sky-300 text-white' : 'sro-btn'
                  }`}
                >
                  🤖 {autoBot.enabled ? 'BOT: BẬT' : 'BOT'}
                </button>
              </div>
            </div>
            {renderMobileActionCluster()}
          </div>

          {/* Bottom Portrait Hotbar + Ultra-Thin EXP Bar (D1: ZERO cast bar on HUD!) */}
          <div className="pointer-events-auto w-full flex flex-col items-center gap-1 min-w-0 relative">
            <HotbarWidget
              slots={player.hotbars[player.activeHotbarPage]}
              skills={player.skills}
              playerLevel={player.level}
              mpCostMult={stats.mpCostMult}
              activePage={player.activeHotbarPage}
              lastAssignedSlot={hud.lastAssignedSlot}
              cooldowns={player.skillCooldowns}
              potionCooldowns={potionCooldowns}
              activeImbue={player.activeImbue}
              imbueTimer={player.imbueTimer}
              buffs={player.buffs}
              inventory={player.inventory}
              compactMobile
              onTrigger={(idx) => engine.triggerHotbarSlot(idx)}
            />
            <div className="w-full">
              <div className="relative h-2.5 bg-black/85 rounded border border-emerald-800/80 overflow-hidden">
                <div className="h-full bg-gradient-to-r from-emerald-700 to-green-400" style={{ width: `${expPct}%` }} />
                <div className="absolute inset-0 flex items-center justify-center text-[8px] font-bold text-white leading-none">
                  EXP {expPct.toFixed(1)}%
                </div>
              </div>
            </div>
          </div>
        </div>
      ) : (
        <div className="flex items-end justify-between gap-2 min-w-0">
          {showMobileControls ? (
            renderMobileJoystick()
          ) : (
            <div className="pointer-events-auto hidden lg:block sro-panel rounded-lg px-2 py-1.5 w-72 h-24 overflow-y-auto text-[10px] space-y-0.5 opacity-90 hover:opacity-100 transition">
              {logs.slice(0, 14).map((l) => (
                <div
                  key={l.id}
                  className={
                    l.type === 'rare'
                      ? 'text-amber-300 font-bold'
                      : l.type === 'boss'
                      ? 'text-red-400 font-bold'
                      : l.type === 'system'
                      ? 'text-sky-300'
                      : l.type === 'quest'
                      ? 'text-emerald-300'
                      : 'text-amber-100/80'
                  }
                >
                  <span className="text-amber-500/60 mr-1">[{l.time}]</span>
                  {l.text}
                </div>
              ))}
            </div>
          )}

          {/* Bottom-Center: Compact Controls + Clean Uniform Hotbar + EXP (D1: ZERO cast bar, C5: ZERO Auto pill!) */}
          <div className="pointer-events-auto flex-1 min-w-0 max-w-xl mx-auto flex flex-col items-center gap-1.5">
            <div className="flex items-center gap-1.5 text-[10px] flex-wrap justify-center">
              <button
                onClick={() => engine.toggleAutoBot()}
                className={`px-2 py-0.5 rounded font-bold border cursor-pointer ${
                  autoBot.enabled ? 'bg-sky-700 border-sky-300 text-white' : 'sro-btn'
                }`}
              >
                🤖 Bot{isMobileCompact ? '' : ' [Z]'}: {autoBot.enabled ? (botStage === 'grinding' ? 'BẬT' : 'Về Thành') : 'TẮT'}
              </button>
              {!isMobileCompact && (
                <>
                  <button onClick={() => engine.pickupNearestLoot()} className="sro-btn px-2 py-0.5 rounded font-semibold cursor-pointer">
                    ✋ Nhặt [Space]
                  </button>
                  <button onClick={() => engine.useReturnScroll()} className="sro-btn px-2 py-0.5 rounded font-semibold cursor-pointer">
                    📜 Về Thành
                  </button>
                </>
              )}
              <div className="hidden sm:flex items-center gap-0.5">
                {[0, 1, 2, 3].map((p) => (
                  <button
                    key={p}
                    onClick={() => engine.setHotbarPage(p)}
                    className={`px-1.5 py-0.5 rounded text-[9px] font-bold cursor-pointer ${
                      player.activeHotbarPage === p ? 'bg-amber-500 text-black' : 'bg-[#221a13] text-amber-200/70 border border-[#5a4525]'
                    }`}
                  >
                    F{p + 1}
                  </button>
                ))}
              </div>
            </div>

            <HotbarWidget
              slots={player.hotbars[player.activeHotbarPage]}
              skills={player.skills}
              playerLevel={player.level}
              mpCostMult={stats.mpCostMult}
              activePage={player.activeHotbarPage}
              lastAssignedSlot={hud.lastAssignedSlot}
              cooldowns={player.skillCooldowns}
              potionCooldowns={potionCooldowns}
              activeImbue={player.activeImbue}
              imbueTimer={player.imbueTimer}
              buffs={player.buffs}
              inventory={player.inventory}
              compactMobile={isMobileCompact}
              onTrigger={(idx) => engine.triggerHotbarSlot(idx)}
            />

            <div className="w-full">
              <div className={`relative ${isMobileCompact ? 'h-2.5' : 'h-3'} bg-black/85 rounded border border-emerald-800/80 overflow-hidden`}>
                <div className="h-full bg-gradient-to-r from-emerald-700 to-green-400" style={{ width: `${expPct}%` }} />
                <div className="absolute inset-0 flex items-center justify-center text-[8px] sm:text-[9px] font-bold text-white leading-none">
                  EXP {expPct.toFixed(1)}% {!isMobileCompact && `(${player.exp.toLocaleString()} / ${player.expToNext.toLocaleString()})`}
                </div>
              </div>
            </div>
          </div>

          {showMobileControls ? (
            <div className="flex items-end gap-1.5 shrink-0">
              {renderMobileQuickPotions(true)}
              {renderMobileActionCluster()}
            </div>
          ) : (
            <div className="hidden lg:block w-36 text-right text-[9px] text-amber-200/50 leading-tight">
              <div>Click Quái: Tự đánh</div>
              <div>1–0 / F1–F4: Chiêu thức</div>
              <div>Tab: Zerk • F10: VIP</div>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
