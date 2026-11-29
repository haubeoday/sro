import React, { useEffect, useMemo, useState } from 'react';
import { CHINESE_MASTERIES, CHINESE_SKILLS } from '../data/skillsChinese';
import { EUROPEAN_MASTERIES, EUROPEAN_SKILLS } from '../data/skillsEuropean';
import { getSkillDef } from '../engine/CombatSystem';
import { GameEngine, HudSnapshot } from '../engine/GameEngine';
import { skillIconBakery } from '../engine/SkillIconBakery';
import { MasteryId, SkillDef } from '../types/game';
import { bindSkillTooltip, hideTooltip } from './GameTooltip';

interface Props {
  engine: GameEngine;
  hud: HudSnapshot;
  onClose: () => void;
}

type SkillCategory = 'weapon' | 'magic';

const SHORT_MASTERY_TABS: Record<
  MasteryId,
  { label: string; icon: string; weaponReq: string; category: SkillCategory }
> = {
  bicheon: { label: 'Kiếm/Đao', icon: '⚔️', weaponReq: 'Kiếm / Đao', category: 'weapon' },
  heuksal: { label: 'Thương/Đại Đao', icon: '🔱', weaponReq: 'Thương / Đại Đao', category: 'weapon' },
  pacheon: { label: 'Cung', icon: '🏹', weaponReq: 'Cung', category: 'weapon' },
  fire: { label: 'Hỏa', icon: '🔥', weaponReq: 'Tự do', category: 'magic' },
  cold: { label: 'Băng', icon: '❄️', weaponReq: 'Tự do', category: 'magic' },
  lightning: { label: 'Lôi', icon: '⚡', weaponReq: 'Tự do', category: 'magic' },
  force: { label: 'Nội Công', icon: '💚', weaponReq: 'Tự do', category: 'magic' },
  warrior: { label: 'Chiến Binh', icon: '🛡️', weaponReq: 'Đại Kiếm', category: 'weapon' },
  rogue: { label: 'Đạo Chích', icon: '🗡️', weaponReq: 'Dao / Nỏ', category: 'weapon' },
  wizard: { label: 'Pháp Sư', icon: '☄️', weaponReq: 'Trượng Phép', category: 'magic' },
  warlock: { label: 'Thuật Sĩ', icon: '☠️', weaponReq: 'Gậy Nguyền', category: 'magic' },
  cleric: { label: 'Mục Sư', icon: '✝️', weaponReq: 'Quyền Trượng', category: 'magic' },
  bard: { label: 'Nhạc Công', icon: '🎵', weaponReq: 'Đàn Hạc', category: 'magic' },
};

const WEAPON_ORDER_CN: MasteryId[] = ['bicheon', 'heuksal', 'pacheon'];
const MAGIC_ORDER_CN: MasteryId[] = ['fire', 'cold', 'lightning', 'force'];
const WEAPON_ORDER_EU: MasteryId[] = ['warrior', 'rogue'];
const MAGIC_ORDER_EU: MasteryId[] = ['wizard', 'warlock', 'cleric', 'bard'];

function shortSkillName(name: string): string {
  return name.replace(/^Nội Tại:\s*/i, '').split(' (')[0].trim();
}

function getHotbarItemLabel(id: string): { name: string; iconKey: string } {
  if (id.startsWith('hp_pot')) return { name: 'Bình HP', iconKey: 'hp_pot' };
  if (id.startsWith('mp_pot')) return { name: 'Bình MP', iconKey: 'mp_pot' };
  if (id === 'universal_pill') return { name: 'Giải Độc', iconKey: 'universal_pill' };
  if (id === 'return_scroll') return { name: 'Về Thành', iconKey: 'return_scroll' };
  return { name: id, iconKey: id };
}

export const SkillTreeModal: React.FC<Props> = ({ engine, hud, onClose }) => {
  const { player, stats } = hud;
  const masteries = player.race === 'chinese' ? CHINESE_MASTERIES : EUROPEAN_MASTERIES;
  const allSkills = player.race === 'chinese' ? CHINESE_SKILLS : EUROPEAN_SKILLS;

  const weaponIds = player.race === 'chinese' ? WEAPON_ORDER_CN : WEAPON_ORDER_EU;
  const magicIds = player.race === 'chinese' ? MAGIC_ORDER_CN : MAGIC_ORDER_EU;

  const [activeCategory, setActiveCategory] = useState<SkillCategory>('weapon');
  const [selectedByCat, setSelectedByCat] = useState<Record<SkillCategory, MasteryId>>({
    weapon: weaponIds[0],
    magic: magicIds[0],
  });
  const [pickingSkill, setPickingSkill] = useState<SkillDef | null>(null);
  const [pickerPage, setPickerPage] = useState<number>(player.activeHotbarPage);
  const [toast, setToast] = useState<string>('');

  useEffect(() => {
    return () => hideTooltip();
  }, []);

  // Ensure selected sub-trees stay valid when switching race
  useEffect(() => {
    setSelectedByCat((prev) => ({
      weapon: weaponIds.includes(prev.weapon) ? prev.weapon : weaponIds[0],
      magic: magicIds.includes(prev.magic) ? prev.magic : magicIds[0],
    }));
    setPickingSkill(null);
  }, [player.race]);

  const activeSideIds = activeCategory === 'weapon' ? weaponIds : magicIds;
  const activeMasteryId: MasteryId = activeSideIds.includes(selectedByCat[activeCategory])
    ? selectedByCat[activeCategory]
    : activeSideIds[0];
  const activeMeta = SHORT_MASTERY_TABS[activeMasteryId];
  const activeMasteryLv = player.masteries[activeMasteryId] || 0;
  const remainingMastery = Math.max(0, stats.maxMasterySum - stats.currentMasterySum);

  const weaponPtsSum = weaponIds.reduce((s, id) => s + (player.masteries[id] || 0), 0);
  const magicPtsSum = magicIds.reduce((s, id) => s + (player.masteries[id] || 0), 0);
  const activeSideMasteries = activeSideIds
    .map((id) => masteries.find((m) => m.id === id))
    .filter((m): m is NonNullable<typeof m> => !!m);

  const treeSkills = useMemo(() => {
    return allSkills
      .filter((s) => s.mastery === activeMasteryId)
      .sort((a, b) => {
        if (a.kind === 'passive' && b.kind !== 'passive') return 1;
        if (b.kind === 'passive' && a.kind !== 'passive') return -1;
        return a.reqMasteryLevel - b.reqMasteryLevel;
      });
  }, [allSkills, activeMasteryId]);

  const handleAssign = (page: number, slotIdx: number, sk: SkillDef) => {
    engine.assignHotbarSlotOnPage(page, slotIdx, 'skill', sk.id);
    const keyLabel = slotIdx === 9 ? '0' : String(slotIdx + 1);
    setToast(`✅ Đã gán [${shortSkillName(sk.name)}] vào F${page + 1} — Phím ${keyLabel}`);
    setPickingSkill(null);
  };

  const canUpgradeBranch = activeMasteryLv < player.level && remainingMastery > 0;

  return (
    <div className="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-1 sm:p-2">
      <div
        data-skill-modal="true"
        className="sro-panel rounded-xl w-[98vw] h-[95vh] max-w-[1840px] flex flex-col overflow-hidden border-2 border-amber-400/80 relative"
      >
        {/* ==================== 1. COMPACT TOP HEADER WITH SINGLE POINTS DISPLAY ==================== */}
        <div className="px-2.5 sm:px-4 py-2 border-b border-amber-500/50 bg-gradient-to-r from-[#24160b] via-[#311f0e] to-[#24160b] flex flex-wrap items-center justify-between gap-2 shrink-0">
          <div className="flex items-center gap-2 min-w-0">
            <h2 className="font-wuxia text-sm sm:text-lg font-black text-amber-300 tracking-wide whitespace-nowrap">
              ⚔️ KỸ NĂNG [S]
            </h2>
            <div
              data-skill-points="true"
              className="bg-black/65 border border-emerald-400/70 px-2.5 py-0.5 rounded-lg text-xs font-extrabold text-emerald-300 whitespace-nowrap"
              title={`Đã dùng ${stats.currentMasterySum} / ${stats.maxMasterySum} điểm Mastery`}
            >
              Điểm còn lại: <span className="text-amber-300 text-sm">{remainingMastery}</span>
              <span className="text-stone-400 font-normal ml-1 hidden sm:inline">
                ({stats.currentMasterySum}/{stats.maxMasterySum})
              </span>
            </div>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => {
                engine.resetAllMasteries();
                setPickingSkill(null);
                setToast('↺ Đã đặt lại toàn bộ điểm kỹ năng!');
              }}
              className="sro-btn px-2.5 py-1 rounded-lg text-xs font-bold text-sky-200 border-sky-400/60 cursor-pointer whitespace-nowrap"
            >
              ↺ Đặt lại
            </button>
            <button
              type="button"
              onClick={onClose}
              className="sro-btn px-2.5 py-1 rounded-lg text-xs font-bold cursor-pointer whitespace-nowrap"
            >
              ✕
            </button>
          </div>
        </div>

        {/* ==================== 2A. TIER 1 SPLIT: STRICTLY 2 SIDES (⚔️ VŨ KHÍ | 🔮 MA PHÁP) ==================== */}
        <div
          data-skill-category-bar="true"
          className="px-2.5 sm:px-4 pt-2 pb-1.5 grid grid-cols-2 gap-2 border-b border-[#5a4525]/70 bg-[#1a120b] shrink-0"
        >
          <button
            type="button"
            data-skill-category="weapon"
            onClick={() => {
              hideTooltip();
              setActiveCategory('weapon');
              setPickingSkill(null);
            }}
            className={`py-2 px-3 rounded-xl font-wuxia font-black text-sm sm:text-base cursor-pointer flex items-center justify-center gap-2 transition border-2 ${
              activeCategory === 'weapon'
                ? 'bg-gradient-to-b from-amber-700/90 to-amber-900/95 border-amber-300 text-amber-50 shadow-[0_0_16px_rgba(251,191,36,0.28)]'
                : 'bg-[#20160e] border-[#5c4527]/80 text-amber-200/75 hover:border-amber-400/60'
            }`}
          >
            <span>⚔️ VŨ KHÍ</span>
            <span className="text-[11px] font-sans font-extrabold px-1.5 py-0.5 rounded bg-black/45 text-amber-200">
              {weaponPtsSum}
            </span>
          </button>

          <button
            type="button"
            data-skill-category="magic"
            onClick={() => {
              hideTooltip();
              setActiveCategory('magic');
              setPickingSkill(null);
            }}
            className={`py-2 px-3 rounded-xl font-wuxia font-black text-sm sm:text-base cursor-pointer flex items-center justify-center gap-2 transition border-2 ${
              activeCategory === 'magic'
                ? 'bg-gradient-to-b from-violet-700/90 to-indigo-950/95 border-violet-300 text-violet-50 shadow-[0_0_16px_rgba(167,139,250,0.3)]'
                : 'bg-[#17121e] border-[#4f3d6b]/80 text-violet-200/75 hover:border-violet-400/60'
            }`}
          >
            <span>🔮 MA PHÁP</span>
            <span className="text-[11px] font-sans font-extrabold px-1.5 py-0.5 rounded bg-black/45 text-violet-200">
              {magicPtsSum}
            </span>
          </button>
        </div>

        {/* ==================== 2B. TIER 2 SUB-TREES INSIDE ACTIVE SIDE ==================== */}
        <div
          data-skill-subtree-bar="true"
          className={`px-2.5 sm:px-4 py-1.5 grid gap-1.5 border-b border-[#5a4525]/70 bg-[#150f0a] shrink-0 ${
            activeSideMasteries.length === 2
              ? 'grid-cols-2'
              : activeSideMasteries.length === 3
              ? 'grid-cols-3'
              : 'grid-cols-2 sm:grid-cols-4'
          }`}
        >
          {activeSideMasteries.map((m) => {
            const meta = SHORT_MASTERY_TABS[m.id];
            const lv = player.masteries[m.id] || 0;
            const active = m.id === activeMasteryId;
            return (
              <button
                key={m.id}
                type="button"
                data-skill-tab={m.id}
                onClick={() => {
                  hideTooltip();
                  setSelectedByCat((prev) => ({ ...prev, [activeCategory]: m.id }));
                  setPickingSkill(null);
                }}
                className={`py-1.5 px-1 sm:px-2 rounded-lg text-[11px] sm:text-sm font-extrabold cursor-pointer flex items-center justify-center gap-1 whitespace-nowrap transition ${
                  active ? 'sro-btn-gold shadow' : 'sro-btn text-amber-100/85'
                }`}
              >
                <span>{meta.icon}</span>
                <span className="sm:hidden">{m.id === 'heuksal' ? 'Thương/Đao' : meta.label}</span>
                <span className="hidden sm:inline">{meta.label}</span>
                <span className="text-[10px] opacity-85 font-black">.{lv}</span>
              </button>
            );
          })}
        </div>

        {/* ==================== 3. SLIM ACTIVE-TREE UPGRADE BAR ==================== */}
        <div className="px-2.5 sm:px-4 py-1.5 border-b border-[#5a4525]/60 bg-[#150f0a] flex flex-wrap items-center justify-between gap-2 shrink-0 text-xs">
          <div className="flex items-center gap-2 min-w-0">
            <span className="font-wuxia font-black text-amber-200 text-sm">
              {activeMeta.icon} {activeMeta.label} — Cấp {activeMasteryLv}/{player.level}
            </span>
            <span className="text-[11px] text-stone-400 hidden sm:inline">({activeMeta.weaponReq})</span>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              disabled={activeMasteryLv <= 0}
              onClick={() => engine.upgradeMastery(activeMasteryId, -1)}
              className="sro-btn px-2.5 py-1 rounded text-xs font-bold cursor-pointer disabled:opacity-40"
            >
              -1
            </button>
            <button
              type="button"
              data-skill-upgrade="1"
              disabled={!canUpgradeBranch}
              onClick={() => engine.upgradeMastery(activeMasteryId, 1)}
              className="sro-btn-gold px-3 py-1 rounded text-xs font-extrabold cursor-pointer disabled:opacity-40"
            >
              +1 Cấp
            </button>
            <button
              type="button"
              data-skill-upgrade="10"
              disabled={!canUpgradeBranch}
              onClick={() => engine.upgradeMastery(activeMasteryId, 10)}
              className="sro-btn-gold px-3 py-1 rounded text-xs font-extrabold cursor-pointer disabled:opacity-40"
            >
              +10
            </button>
          </div>
        </div>

        {toast && (
          <div className="bg-emerald-950/90 border-b border-emerald-500/60 px-3 py-1 text-xs font-bold text-emerald-200 text-center shrink-0">
            {toast}
          </div>
        )}

        {/* ==================== 4. FULL-WIDTH CLEAN 4-ELEMENT SKILL CARDS GRID ==================== */}
        <div className="flex-1 overflow-y-auto p-2.5 sm:p-4 bg-[#120d09]">
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-2.5 sm:gap-3 max-w-[1720px] mx-auto">
            {treeSkills.map((sk) => {
              const rank = player.skills[sk.id] || 0;
              const unlocked = rank > 0;
              const iconUrl = skillIconBakery.getIconUrl(sk.id, sk.mastery, sk.kind);
              const tipBind = bindSkillTooltip(sk, Math.max(1, rank), player.level, stats.mpCostMult);
              const needPts = Math.max(1, sk.reqMasteryLevel - activeMasteryLv);
              const canLearnNow = !unlocked && player.level >= sk.reqMasteryLevel && remainingMastery >= needPts;
              const isPassive = sk.kind === 'passive';

              return (
                <div
                  key={sk.id}
                  data-skill-card="true"
                  {...tipBind}
                  className={`sro-panel-light rounded-xl p-2.5 sm:p-3.5 flex flex-col items-center justify-between gap-2 border transition text-center ${
                    unlocked
                      ? 'border-amber-500/75 hover:border-amber-300'
                      : 'border-[#4a3921]/80 opacity-85 hover:opacity-100'
                  }`}
                >
                  {/* 1. LARGE ICON */}
                  <div className="relative w-14 h-14 sm:w-16 sm:h-16 rounded-xl sro-slot overflow-hidden shrink-0 border border-amber-500/60">
                    <img
                      src={iconUrl}
                      alt={sk.name}
                      className={`w-full h-full object-cover ${unlocked ? '' : 'grayscale opacity-55'}`}
                      draggable={false}
                    />
                    {!unlocked && (
                      <div className="absolute inset-0 bg-black/45 flex items-center justify-center text-lg">🔒</div>
                    )}
                  </div>

                  {/* 2. SHORT NAME ONLY (Detailed stats & cast profile live cleanly in tooltip!) */}
                  <div className="font-extrabold text-xs sm:text-sm text-amber-100 leading-tight line-clamp-2 min-h-[2rem] sm:min-h-[2.3rem] flex items-center justify-center w-full px-0.5">
                    {shortSkillName(sk.name)}
                  </div>

                  {/* 3. LEVEL / RANK BADGE */}
                  <div className="text-[11px] font-bold">
                    {unlocked ? (
                      <span className="text-emerald-300">
                        Cấp {rank}/{sk.maxRank}
                      </span>
                    ) : (
                      <span className="text-amber-300/90">Mở ở Lv.{sk.reqMasteryLevel}</span>
                    )}
                  </div>

                  {/* 4. SINGLE CLEAR ACTION BUTTON */}
                  {unlocked ? (
                    isPassive ? (
                      <button
                        type="button"
                        disabled={!canUpgradeBranch}
                        onClick={(e) => {
                          e.stopPropagation();
                          engine.upgradeMastery(activeMasteryId, 1);
                        }}
                        className={`w-full py-1.5 rounded-lg text-xs font-extrabold ${
                          canUpgradeBranch ? 'sro-btn cursor-pointer text-sky-200' : 'bg-stone-800/80 text-stone-400 border border-stone-700'
                        }`}
                      >
                        {canUpgradeBranch ? 'Nâng +1' : 'Nội tại'}
                      </button>
                    ) : (
                      <div className="flex gap-1.5 w-full">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            hideTooltip();
                            setPickerPage(player.activeHotbarPage);
                            setPickingSkill(sk);
                          }}
                          className="sro-btn-gold flex-1 py-1.5 rounded-lg text-xs font-extrabold cursor-pointer"
                        >
                          Gán phím
                        </button>
                        {canUpgradeBranch && (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              engine.upgradeMastery(activeMasteryId, 1);
                            }}
                            title="Nâng nhánh +1 cấp"
                            className="sro-btn px-2 py-1.5 rounded-lg text-xs font-extrabold text-emerald-300 cursor-pointer"
                          >
                            +1
                          </button>
                        )}
                      </div>
                    )
                  ) : (
                    <button
                      type="button"
                      disabled={!canLearnNow}
                      onClick={(e) => {
                        e.stopPropagation();
                        engine.upgradeMastery(activeMasteryId, needPts);
                        setToast(`✨ Đã học [${shortSkillName(sk.name)}]!`);
                      }}
                      className={`w-full py-1.5 rounded-lg text-xs font-extrabold ${
                        canLearnNow
                          ? 'sro-btn-gold cursor-pointer'
                          : 'bg-stone-800/85 text-stone-500 border border-stone-700 cursor-not-allowed'
                      }`}
                    >
                      {canLearnNow ? `Học (+${needPts})` : `Cần Lv.${sk.reqMasteryLevel}`}
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        </div>

        {/* ==================== 5. COMPACT HOTBAR SLOT PICKER OVERLAY ==================== */}
        {pickingSkill && (
          <div className="absolute inset-0 z-30 bg-black/75 flex items-center justify-center p-3">
            <div className="sro-panel rounded-xl max-w-md w-full p-4 border-2 border-amber-400 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div className="font-wuxia font-black text-amber-300 text-sm truncate">
                  ⚡ Gán [{shortSkillName(pickingSkill.name)}] vào phím
                </div>
                <button
                  type="button"
                  onClick={() => setPickingSkill(null)}
                  className="sro-btn px-2 py-0.5 rounded text-xs font-bold cursor-pointer"
                >
                  ✕
                </button>
              </div>

              <div className="flex gap-1.5 justify-center">
                {[0, 1, 2, 3].map((pIdx) => (
                  <button
                    key={pIdx}
                    type="button"
                    onClick={() => setPickerPage(pIdx)}
                    className={`px-3 py-1 rounded text-xs font-bold cursor-pointer ${
                      pickerPage === pIdx ? 'sro-btn-gold' : 'sro-btn'
                    }`}
                  >
                    F{pIdx + 1}
                  </button>
                ))}
              </div>

              <div className="grid grid-cols-5 gap-2">
                {player.hotbars[pickerPage].map((slot, idx) => {
                  const keyLabel = idx === 9 ? '0' : String(idx + 1);
                  const existSkill = slot.type === 'skill' ? getSkillDef(slot.id) : null;
                  const existItem = slot.type === 'item' ? getHotbarItemLabel(slot.id) : null;
                  const iconUrl = existSkill
                    ? skillIconBakery.getIconUrl(existSkill.id, existSkill.mastery, existSkill.kind)
                    : existItem
                    ? skillIconBakery.getIconUrl(existItem.iconKey, 'item', 'item')
                    : null;
                  return (
                    <button
                      key={idx}
                      type="button"
                      onClick={() => handleAssign(pickerPage, idx, pickingSkill)}
                      className="sro-slot relative h-14 rounded-lg border border-amber-500/60 hover:border-amber-300 flex flex-col items-center justify-center cursor-pointer overflow-hidden"
                    >
                      {iconUrl ? (
                        <img src={iconUrl} alt="" className="w-full h-full object-cover opacity-80" />
                      ) : (
                        <span className="text-[10px] text-stone-400">Trống</span>
                      )}
                      <span className="absolute top-0.5 left-1 text-[10px] font-black text-amber-200 [text-shadow:0_1px_2px_#000]">
                        {keyLabel}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
