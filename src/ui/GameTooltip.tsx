import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { RARITY_INFO } from '../data/itemsAndEquipment';
import { PotionCooldownState, getSkillCastProfile, getSkillMpCost } from '../engine/CombatSystem';
import { skillIconBakery } from '../engine/SkillIconBakery';
import { ItemInstance, SkillDef } from '../types/game';

export interface BuffTooltipData {
  title: string;
  categoryLabel: string;
  categoryColor: string;
  icon?: string;
  iconUrl?: string;
  remaining?: string;
  lines: string[];
  desc?: string;
}

export type TooltipPayload =
  | { kind: 'skill'; skill: SkillDef; rank?: number; playerLevel?: number; mpCostMult?: number }
  | { kind: 'item'; item: ItemInstance; priceSilk?: number }
  | { kind: 'buff'; buff: BuffTooltipData };

interface TooltipState {
  payload: TooltipPayload;
  x: number;
  y: number;
}

type Listener = (state: TooltipState | null) => void;
const listeners = new Set<Listener>();
let currentState: TooltipState | null = null;
let activeTriggerEl: HTMLElement | null = null;
let longPressTimer: number | null = null;
let livePotionCooldowns: PotionCooldownState | null = null;

function broadcast(next: TooltipState | null) {
  currentState = next;
  if (!next) activeTriggerEl = null;
  listeners.forEach((fn) => fn(next));
}

export function updateTooltipPotionCooldowns(cds: PotionCooldownState) {
  livePotionCooldowns = cds;
  if (currentState && activeTriggerEl && !activeTriggerEl.isConnected) {
    hideTooltip();
    return;
  }
  if (
    currentState &&
    currentState.payload.kind === 'item' &&
    (currentState.payload.item.category === 'potion_hp' ||
      currentState.payload.item.category === 'potion_mp' ||
      currentState.payload.item.category === 'universal_pill')
  ) {
    // Trigger lightweight refresh so open potion tooltip ticks down live
    broadcast({ ...currentState });
  }
}

export function showTooltip(payload: TooltipPayload, x: number, y: number, triggerEl?: HTMLElement | null) {
  activeTriggerEl = triggerEl || null;
  broadcast({ payload, x, y });
}

export function moveTooltip(x: number, y: number) {
  if (!currentState) return;
  if (activeTriggerEl && !activeTriggerEl.isConnected) {
    hideTooltip();
    return;
  }
  broadcast({ ...currentState, x, y });
}

export function hideTooltip() {
  if (longPressTimer !== null) {
    window.clearTimeout(longPressTimer);
    longPressTimer = null;
  }
  activeTriggerEl = null;
  if (currentState) broadcast(null);
}

function makeBinders(payload: TooltipPayload | null) {
  if (!payload) return {};
  return {
    onMouseEnter: (e: React.MouseEvent) => showTooltip(payload, e.clientX, e.clientY, e.currentTarget as HTMLElement),
    onMouseMove: (e: React.MouseEvent) => {
      if (!currentState) {
        showTooltip(payload, e.clientX, e.clientY, e.currentTarget as HTMLElement);
      } else {
        moveTooltip(e.clientX, e.clientY);
      }
    },
    onMouseLeave: () => hideTooltip(),
    onPointerLeave: () => hideTooltip(),
    onMouseDown: () => hideTooltip(),
    onTouchStart: (e: React.TouchEvent) => {
      const t = e.touches[0];
      if (!t) return;
      const cx = t.clientX;
      const cy = t.clientY;
      const el = e.currentTarget as HTMLElement;
      if (longPressTimer !== null) window.clearTimeout(longPressTimer);
      longPressTimer = window.setTimeout(() => {
        showTooltip(payload, cx, cy, el);
      }, 360);
    },
    onTouchEnd: () => hideTooltip(),
    onTouchCancel: () => hideTooltip(),
  };
}

export function bindSkillTooltip(skill: SkillDef | null | undefined, rank = 0, playerLevel = 1, mpCostMult = 1) {
  return makeBinders(skill ? { kind: 'skill', skill, rank, playerLevel, mpCostMult } : null);
}

export function bindItemTooltip(item: ItemInstance | null | undefined, priceSilk?: number) {
  return makeBinders(item ? { kind: 'item', item, priceSilk } : null);
}

export function bindBuffTooltip(buff: BuffTooltipData | null | undefined) {
  return makeBinders(buff ? { kind: 'buff', buff } : null);
}

const SLOT_VN: Record<string, string> = {
  weapon: 'Vũ Khí',
  shield: 'Khiên',
  head: 'Mũ',
  chest: 'Áo Giáp',
  shoulder: 'Hộ Vai',
  legs: 'Quần',
  hands: 'Găng Tay',
  feet: 'Giày',
  ring1: 'Nhẫn',
  ring2: 'Nhẫn',
  necklace: 'Dây Chuyền',
  earring: 'Hoa Tai',
  talisman: 'Hộ Phù',
  avatar_hat: 'Mũ Thời Trang',
  avatar_dress: 'Y Phục Thời Trang',
  avatar_attach: 'Phụ Kiện Thời Trang',
  devil_spirit: 'Linh Hồn Ác Quỷ (Devil Spirit)',
  job_suit: 'Áo Nghề Nghiệp',
};

const ARMOR_CLASS_VN: Record<string, string> = {
  armor: 'Giáp Nặng (Armor)',
  protector: 'Giáp Nhẹ (Protector)',
  garment: 'Giáp Vải (Garment)',
};

const BLUE_STAT_LABELS: Record<string, string> = {
  str: 'Sức mạnh (STR)',
  int: 'Trí tuệ (INT)',
  hp: 'Máu tối đa (HP)',
  mp: 'Nội lực (MP)',
  lucky: 'May mắn (Lucky %)',
  steady: 'Bền bỉ (Steady)',
  astral: 'Đá Tinh Tú (Astral)',
  immortal: 'Đá Bất Tử (Immortal)',
  critBonus: 'Chí mạng (%)',
  damagePct: 'Sát thương (%)',
};

function getSkillTypeMeta(sk: SkillDef): { label: string; cls: string } {
  if (sk.kind === 'passive') return { label: 'Nội tại', cls: 'bg-stone-800 text-stone-200 border-stone-500' };
  if (sk.kind === 'imbue') return { label: 'Ấn Vũ Khí (Imbue)', cls: 'bg-orange-950 text-orange-300 border-orange-400' };
  if (sk.kind === 'buff' || sk.kind === 'heal' || sk.kind === 'debuff' || sk.kind === 'summon' || sk.kind === 'dash') {
    return { label: 'Hỗ trợ / Khống chế', cls: 'bg-emerald-950 text-emerald-300 border-emerald-400' };
  }
  if (sk.damageType === 'magical') return { label: 'Phép thuật', cls: 'bg-sky-950 text-sky-300 border-sky-400' };
  if (sk.damageType === 'hybrid') return { label: 'Vật lý & Phép', cls: 'bg-amber-950 text-amber-300 border-amber-400' };
  return { label: 'Vật lý', cls: 'bg-red-950 text-orange-300 border-orange-500' };
}

function getItemCategoryLabel(item: ItemInstance): string {
  if (item.category === 'equipment') {
    const base = item.slot ? SLOT_VN[item.slot] || 'Trang bị' : 'Trang bị';
    if (item.armorClass) return `${base} — ${ARMOR_CLASS_VN[item.armorClass]}`;
    return base;
  }
  const map: Record<string, string> = {
    potion_hp: 'Dược phẩm Hồi HP',
    potion_mp: 'Dược phẩm Hồi MP',
    universal_pill: 'Thuốc Giải Độc',
    return_scroll: 'Cuộn Giấy Về Thành',
    reverse_scroll: 'Cuộn Dịch Chuyển Ngược (VIP)',
    resurrect_scroll: 'Cuộn Hồi Sinh Tại Chỗ (VIP)',
    vip_buff: 'Vật phẩm Buff VIP F10',
    vip_lucky_powder: 'Bột May Mắn Hoàng Kim (VIP)',
    lucky_powder: 'Bột May Mắn',
    elixir: 'Luyện Kim Dược (Elixir)',
    adv_elixir: 'Dược Nâng Cao (Advanced Elixir)',
    magic_stone: 'Đá Ma Thuật Giả Kim',
    attr_stone: 'Đá Thuộc Tính',
    devil_stone: 'Đá Nâng Cấp Devil Spirit',
    repair_hammer: 'Búa Sửa Chữa Hoàng Kim',
    zerk_potion: 'Bình Cuồng Nộ (Zerk)',
    magic_pop_card: 'Thẻ Quay Magic Pop',
    vip_pet_egg: 'Trứng Thú Nuôi VIP',
    inv_expand_card: 'Thẻ Mở Rộng Túi Đồ',
    storage_expand_card: 'Thẻ Mở Rộng Kho Đồ',
    fgw_reset_scroll: 'Thẻ Reset Phó Bản FGW',
    pet_revive_elixir: 'Dược Hồi Sinh Thú Nuôi',
    stat_reset: 'Sách Tẩy Điểm Tiềm Năng',
    pet_food: 'Thức Ăn Thú Nuôi',
    pet_potion: 'Thuốc Hồi HP Thú',
    dimension_hole: 'Đá Không Gian (FGW)',
    fgw_talisman: 'Bùa Cổ Thế Giới Lãng Quên',
    tablet: 'Phiến Đá Giả Kim',
    element: 'Nguyên Tố Giả Kim',
  };
  return map[item.category] || 'Vật phẩm Tiêu hao';
}

export const GameTooltipLayer: React.FC = () => {
  const [tip, setTip] = useState<TooltipState | null>(null);
  const boxRef = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState<{ left: number; top: number }>({ left: -9999, top: -9999 });

  useEffect(() => {
    const fn: Listener = (next) => setTip(next);
    listeners.add(fn);
    const onHide = () => hideTooltip();
    const onDocPointerMove = (e: PointerEvent | MouseEvent) => {
      if (!currentState || !activeTriggerEl) return;
      if (!activeTriggerEl.isConnected) {
        hideTooltip();
        return;
      }
      const rect = activeTriggerEl.getBoundingClientRect();
      if (
        rect.width === 0 ||
        rect.height === 0 ||
        e.clientX < rect.left - 1 ||
        e.clientX > rect.right + 1 ||
        e.clientY < rect.top - 1 ||
        e.clientY > rect.bottom + 1
      ) {
        hideTooltip();
      }
    };
    window.addEventListener('blur', onHide);
    window.addEventListener('scroll', onHide, true);
    window.addEventListener('wheel', onHide, { capture: true, passive: true });
    window.addEventListener('keydown', onHide);
    document.addEventListener('pointerdown', onHide, true);
    document.addEventListener('pointermove', onDocPointerMove, { passive: true });
    document.addEventListener('mousemove', onDocPointerMove, { passive: true });
    return () => {
      listeners.delete(fn);
      window.removeEventListener('blur', onHide);
      window.removeEventListener('scroll', onHide, true);
      window.removeEventListener('wheel', onHide, true);
      window.removeEventListener('keydown', onHide);
      document.removeEventListener('pointerdown', onHide, true);
      document.removeEventListener('pointermove', onDocPointerMove);
      document.removeEventListener('mousemove', onDocPointerMove);
    };
  }, []);

  // Watchdog: while a tooltip is visible, immediately hide it if its trigger DOM node unmounts/rerenders away
  useEffect(() => {
    if (!tip) return;
    const id = window.setInterval(() => {
      if (activeTriggerEl && !activeTriggerEl.isConnected) {
        hideTooltip();
      }
    }, 140);
    return () => window.clearInterval(id);
  }, [tip]);

  useLayoutEffect(() => {
    if (!tip || !boxRef.current) return;
    const rect = boxRef.current.getBoundingClientRect();
    const pad = 12;
    const vw = window.innerWidth;
    const vh = window.innerHeight;

    let left = tip.x + 16;
    let top = tip.y + 16;

    if (left + rect.width + pad > vw) {
      left = Math.max(pad, tip.x - rect.width - 14);
    }
    if (top + rect.height + pad > vh) {
      top = Math.max(pad, tip.y - rect.height - 14);
    }
    left = Math.max(pad, Math.min(vw - rect.width - pad, left));
    top = Math.max(pad, Math.min(vh - rect.height - pad, top));
    setPos({ left, top });
  }, [tip]);

  if (!tip) return null;

  return createPortal(
    <div
      ref={boxRef}
      style={{ left: pos.left, top: pos.top }}
      className="fixed z-[9999] pointer-events-none max-w-[310px] w-max min-w-[230px]"
    >
      {tip.payload.kind === 'skill' && (
        <SkillTooltipCard
          skill={tip.payload.skill}
          rank={tip.payload.rank || 0}
          playerLevel={tip.payload.playerLevel || 1}
          mpCostMult={tip.payload.mpCostMult || 1}
        />
      )}
      {tip.payload.kind === 'item' && <ItemTooltipCard item={tip.payload.item} priceSilk={tip.payload.priceSilk} />}
      {tip.payload.kind === 'buff' && <BuffTooltipCard buff={tip.payload.buff} />}
    </div>,
    document.body
  );
};

const SkillTooltipCard: React.FC<{ skill: SkillDef; rank: number; playerLevel: number; mpCostMult: number }> = ({
  skill,
  rank,
  playerLevel,
  mpCostMult,
}) => {
  const badge = getSkillTypeMeta(skill);
  const castProfile = getSkillCastProfile(skill);
  const effRank = Math.max(1, rank);
  const scaledPct = skill.powerPct ? Math.round(skill.powerPct * (1 + (effRank - 1) * 0.12)) : 0;
  const scaledFlat = skill.flatPower ? Math.round(skill.flatPower * (1 + (effRank - 1) * 0.25)) : 0;
  const scaledMp = getSkillMpCost(skill, effRank, playerLevel, mpCostMult);

  return (
    <div className="rounded-xl bg-[#140e0a]/95 border-2 border-[#a8823c] shadow-[0_10px_28px_rgba(0,0,0,0.88)] p-3 text-xs space-y-2">
      <div className="flex items-start gap-2.5 border-b border-[#5a4525]/80 pb-2">
        <img
          src={skillIconBakery.getIconUrl(skill.id, skill.mastery, skill.kind)}
          alt={skill.name}
          className="w-10 h-10 rounded-lg border border-amber-400/70 shrink-0"
        />
        <div className="min-w-0 flex-1">
          <div className="font-wuxia font-extrabold text-sm text-amber-200 leading-tight">{skill.name}</div>
          <div className="flex items-center gap-1.5 mt-1 flex-wrap">
            <span className={`px-1.5 py-0.5 rounded border text-[9px] font-bold ${badge.cls}`}>{badge.label}</span>
            {skill.kind !== 'passive' && (
              <span
                data-cast-style-icon={castProfile.castStyle}
                className="inline-flex items-center justify-center w-5 h-5 rounded bg-black/65 border border-amber-500/55 text-[11px] leading-none"
              >
                {castProfile.icon}
              </span>
            )}
            <span className={`text-[10px] font-bold ${rank > 0 ? 'text-emerald-300' : 'text-amber-400'}`}>
              {rank > 0 ? `Cấp ${rank}/${skill.maxRank}` : `Mở ở Mastery Lv.${skill.reqMasteryLevel}`}
            </span>
          </div>
        </div>
      </div>

      {/* Combat numbers & buffs */}
      <div className="grid grid-cols-2 gap-x-3 gap-y-1 text-[11px] bg-black/45 p-2 rounded-lg border border-[#4a3921]/70">
        {scaledPct > 0 && (
          <div className="col-span-2 text-amber-300 font-bold">
            ⚔️ Uy lực: {scaledPct}%{scaledFlat > 0 ? ` (+${scaledFlat})` : ''}
            {skill.hits && skill.hits > 1 ? ` × ${skill.hits} đòn` : ''}
          </div>
        )}
        <div>
          💧 Tiêu hao MP: <b className="text-sky-300">{scaledMp}</b>
        </div>
        <div>
          ⏱️ Hồi chiêu: <b className="text-amber-200">{skill.cooldown > 0 ? `${skill.cooldown}s` : '0s'}</b>
        </div>
        <div>
          🎯 Tầm đánh:{' '}
          <b className="text-stone-200">
            {skill.kind === 'passive' ? 'Bị động' : skill.range <= 0 ? 'Bản thân' : skill.range <= 135 ? 'Cận chiến' : `${skill.range}px`}
          </b>
        </div>
        {skill.duration && (
          <div>
            ⌛ Hiệu lực: <b className="text-emerald-300">{skill.duration}s</b>
          </div>
        )}
        {skill.aoeRadius && (
          <div className="col-span-2 text-orange-200">
            💥 Phạm vi AoE: <b>{skill.aoeRadius}px</b>
            {skill.chainCount ? ` (Nhảy ${skill.chainCount} mục tiêu)` : ''}
          </div>
        )}
      </div>

      <p className="text-[11px] text-amber-100/90 leading-relaxed">
        {skill.description
          .replace(/Vận\s*(?:khí|sức|chiêu|phép)?\s*\d+(?:[.,]\d+)?\s*(?:s|giây)\s*/gi, '')
          .replace(/^([a-zà-ỹ])/, (m) => m.toUpperCase())}
      </p>
    </div>
  );
};

const ItemTooltipCard: React.FC<{ item: ItemInstance; priceSilk?: number }> = ({ item, priceSilk }) => {
  const rar = RARITY_INFO[item.rarity] || RARITY_INFO.normal;
  const borderCls =
    item.rarity === 'sun'
      ? 'border-amber-400 shadow-[0_0_24px_rgba(251,191,36,0.45)]'
      : item.rarity === 'som'
      ? 'border-slate-200 shadow-[0_0_20px_rgba(226,232,240,0.35)]'
      : item.rarity === 'sos'
      ? 'border-sky-400 shadow-[0_0_20px_rgba(56,189,248,0.4)]'
      : item.rarity === 'magic'
      ? 'border-blue-400/90'
      : 'border-[#8f6e38]';

  const blueEntries = item.blueStats ? Object.entries(item.blueStats).filter(([, v]) => typeof v === 'number' && v > 0) : [];

  return (
    <div className={`rounded-xl bg-[#130d09]/95 border-2 ${borderCls} p-3 text-xs space-y-2`}>
      {/* Header */}
      <div className="flex items-start gap-2.5 border-b border-[#5a4525]/80 pb-2">
        <div className="w-10 h-10 rounded-lg bg-black/60 border border-[#6b532c] flex items-center justify-center text-2xl shrink-0">
          {item.icon}
        </div>
        <div className="min-w-0 flex-1">
          <div className="font-wuxia font-extrabold text-sm leading-tight" style={{ color: rar.color }}>
            {item.name}{' '}
            {item.plus ? <span className="text-amber-300 font-black">+{item.plus}</span> : null}
          </div>
          <div className="text-[10px] text-stone-300 mt-0.5">
            <span style={{ color: rar.color }} className="font-bold">
              {rar.label}
            </span>{' '}
            • Bậc D{item.degree} • Cấp yêu cầu: <b className="text-amber-200">{item.levelReq}</b>
          </div>
          <div className="text-[10px] text-amber-200/80">{getItemCategoryLabel(item)}</div>
        </div>
      </div>

      {/* Potion / Antidote Recovery & Live Cooldown Details */}
      {(item.category === 'potion_hp' || item.category === 'potion_mp' || item.category === 'universal_pill') && (() => {
        const isHp = item.category === 'potion_hp';
        const isMp = item.category === 'potion_mp';
        const maxCd = isHp
          ? livePotionCooldowns?.hpPotionCooldownMax ?? 1.0
          : isMp
          ? livePotionCooldowns?.mpPotionCooldownMax ?? 1.0
          : livePotionCooldowns?.pillCooldownMax ?? 2.0;
        const remCd = isHp
          ? livePotionCooldowns?.hpPotionCooldownRemaining ?? 0
          : isMp
          ? livePotionCooldowns?.mpPotionCooldownRemaining ?? 0
          : livePotionCooldowns?.pillCooldownRemaining ?? 0;
        return (
          <div className="bg-black/50 p-2 rounded-lg border border-[#5a4525]/80 space-y-1 text-[11px]">
            <div className={isHp ? 'text-emerald-300 font-bold' : isMp ? 'text-sky-300 font-bold' : 'text-lime-300 font-bold'}>
              {isHp
                ? `❤️ Hồi +${(item.healAmount || 240).toLocaleString()} HP`
                : isMp
                ? `💧 Hồi +${(item.healAmount || 220).toLocaleString()} MP`
                : '💊 Xóa ngay mọi hiệu ứng bất lợi'}
            </div>
            <div className="text-stone-200">
              ⏱️ Thời gian hồi: <b className="text-amber-200">{maxCd.toFixed(1)}s</b> —{' '}
              {remCd > 0 ? (
                <b className="text-amber-300">còn {remCd.toFixed(1)}s</b>
              ) : (
                <b className="text-emerald-300">đang sẵn sàng</b>
              )}
            </div>
          </div>
        );
      })()}

      {/* Equipment White Stats */}
      {item.category === 'equipment' && (
        <div className="bg-black/45 p-2 rounded-lg border border-[#4a3921]/70 space-y-0.5 text-[11px] text-stone-100">
          {item.phyAtkMax ? (
            <div className="flex justify-between">
              <span className="text-stone-400">Công Vật lý:</span>
              <b className="text-amber-100">
                {item.phyAtkMin} ~ {item.phyAtkMax}
              </b>
            </div>
          ) : null}
          {item.magAtkMax ? (
            <div className="flex justify-between">
              <span className="text-stone-400">Công Phép thuật:</span>
              <b className="text-purple-200">
                {item.magAtkMin} ~ {item.magAtkMax}
              </b>
            </div>
          ) : null}
          {item.phyDef ? (
            <div className="flex justify-between">
              <span className="text-stone-400">Thủ Vật lý:</span>
              <b>{item.phyDef}</b>
            </div>
          ) : null}
          {item.magDef ? (
            <div className="flex justify-between">
              <span className="text-stone-400">Thủ Phép thuật:</span>
              <b>{item.magDef}</b>
            </div>
          ) : null}
          {item.critRate ? (
            <div className="flex justify-between">
              <span className="text-stone-400">Chí mạng (Crit):</span>
              <b className="text-yellow-300">+{item.critRate}%</b>
            </div>
          ) : null}
          {item.blockRate ? (
            <div className="flex justify-between">
              <span className="text-stone-400">Đỡ đòn (Block):</span>
              <b className="text-sky-300">+{item.blockRate}%</b>
            </div>
          ) : null}
          {item.whitePercent !== undefined && (
            <div className="flex justify-between">
              <span className="text-stone-400">Phẩm chất trắng:</span>
              <b className="text-amber-200">{item.whitePercent}%</b>
            </div>
          )}
          {item.maxDurability !== undefined && (
            <div className="flex justify-between">
              <span className="text-stone-400">Độ bền:</span>
              <b className={(item.durability || 0) / item.maxDurability < 0.25 ? 'text-red-400' : 'text-stone-200'}>
                {item.durability}/{item.maxDurability}
              </b>
            </div>
          )}
        </div>
      )}

      {/* Blue Stats */}
      {blueEntries.length > 0 && (
        <div className="bg-sky-950/40 p-2 rounded-lg border border-sky-700/50 space-y-0.5 text-[11px] text-sky-300">
          {blueEntries.map(([k, v]) => (
            <div key={k} className="font-semibold">
              ◆ {BLUE_STAT_LABELS[k] || k.toUpperCase()}: <span className="text-sky-100 font-bold">+{v}</span>
            </div>
          ))}
        </div>
      )}

      {/* Description */}
      <p className="text-[11px] text-amber-100/85 leading-relaxed">{item.description}</p>

      {/* Value Footer */}
      <div className="flex items-center justify-between text-[10px] pt-1 border-t border-[#5a4525]/60">
        {priceSilk !== undefined ? (
          <span className="text-sky-300 font-bold">💎 Giá F10: {priceSilk.toLocaleString()} Silk</span>
        ) : item.buyPrice > 0 ? (
          <span className="text-amber-300 font-bold">💰 Giá mua: {(item.buyPrice * item.quantity).toLocaleString()} Vàng</span>
        ) : (
          <span className="text-stone-400">Vật phẩm đặc biệt</span>
        )}
        {item.sellPrice > 0 && (
          <span className="text-stone-300">Bán NPC: {(item.sellPrice * item.quantity).toLocaleString()} Vàng</span>
        )}
      </div>
    </div>
  );
};

const BuffTooltipCard: React.FC<{ buff: BuffTooltipData }> = ({ buff }) => (
  <div className="rounded-xl bg-[#130e0a]/95 border-2 shadow-[0_8px_24px_rgba(0,0,0,0.88)] p-2.5 text-xs space-y-1.5" style={{ borderColor: buff.categoryColor }}>
    <div className="flex items-center gap-2 border-b border-[#5a4525]/70 pb-1.5">
      {buff.iconUrl ? (
        <img src={buff.iconUrl} alt={buff.title} className="w-8 h-8 rounded border border-amber-400/60 shrink-0" />
      ) : (
        <span className="text-xl leading-none">{buff.icon}</span>
      )}
      <div className="min-w-0 flex-1">
        <div className="font-wuxia font-extrabold text-amber-200 leading-tight">{buff.title}</div>
        <div className="text-[10px] flex items-center gap-2">
          <span style={{ color: buff.categoryColor }} className="font-bold">
            {buff.categoryLabel}
          </span>
          {buff.remaining && <span className="text-amber-300 font-bold">⏱️ {buff.remaining}</span>}
        </div>
      </div>
    </div>
    {buff.lines.length > 0 && (
      <div className="space-y-0.5 text-[11px] text-emerald-300 font-semibold">
        {buff.lines.map((ln, idx) => (
          <div key={idx}>• {ln}</div>
        ))}
      </div>
    )}
    {buff.desc && <p className="text-[10px] text-stone-300 leading-snug">{buff.desc}</p>}
  </div>
);
