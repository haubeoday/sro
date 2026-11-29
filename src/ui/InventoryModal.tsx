import React, { useEffect, useMemo, useRef, useState } from 'react';
import { getWeaponGlowStyle } from '../data/alchemyConfig';
import { RARITY_INFO, getTownShopItems } from '../data/itemsAndEquipment';
import { GameEngine, HudSnapshot } from '../engine/GameEngine';
import { renderHeroPaperDoll } from '../engine/ProceduralRenderer';
import { addItemToInventory } from '../systems/AlchemySystem';
import { EquipSlot, ItemInstance, NpcDef, PlayerState } from '../types/game';
import { bindItemTooltip, hideTooltip } from './GameTooltip';

interface Props {
  engine: GameEngine;
  hud: HudSnapshot;
  activeNpc: NpcDef | null;
  onClose: () => void;
}

type BagFilter = 'all' | 'weapon' | 'armor_acc' | 'consumable' | 'alchemy' | 'misc';

const BAG_FILTER_TABS: { id: BagFilter; label: string }[] = [
  { id: 'all', label: 'Tất cả' },
  { id: 'weapon', label: '⚔️ Vũ khí' },
  { id: 'armor_acc', label: '🛡️ Giáp & TS' },
  { id: 'consumable', label: '🧪 Tiêu hao' },
  { id: 'alchemy', label: '✨ Giả kim' },
  { id: 'misc', label: '📜 NV & Khác' },
];

const LEFT_COMBAT_SLOTS: { slot: EquipSlot; label: string; icon: string }[] = [
  { slot: 'head', label: 'Mũ', icon: '🪖' },
  { slot: 'shoulder', label: 'Vai', icon: '🦾' },
  { slot: 'chest', label: 'Áo Giáp', icon: '🥋' },
  { slot: 'hands', label: 'Găng', icon: '🧤' },
  { slot: 'legs', label: 'Quần', icon: '👖' },
  { slot: 'feet', label: 'Giày', icon: '🥾' },
];

const RIGHT_COMBAT_SLOTS: { slot: EquipSlot; label: string; icon: string }[] = [
  { slot: 'weapon', label: 'Vũ Khí', icon: '⚔️' },
  { slot: 'shield', label: 'Khiên', icon: '🛡️' },
  { slot: 'necklace', label: 'Dây Chuyền', icon: '📿' },
  { slot: 'earring', label: 'Hoa Tai', icon: '💎' },
  { slot: 'ring1', label: 'Nhẫn 1', icon: '💍' },
  { slot: 'ring2', label: 'Nhẫn 2', icon: '💍' },
];

const BOTTOM_COMBAT_SLOTS: { slot: EquipSlot; label: string; icon: string }[] = [
  { slot: 'talisman', label: 'Hộ Phù', icon: '🧿' },
  { slot: 'devil_spirit', label: 'Devil Spirit', icon: '😈' },
];

const AVATAR_JOB_SLOTS: { slot: EquipSlot; label: string; icon: string }[] = [
  { slot: 'avatar_hat', label: 'Mũ Thời Trang', icon: '👑' },
  { slot: 'avatar_dress', label: 'Y Phục Avatar', icon: '👘' },
  { slot: 'avatar_attach', label: 'Phụ Kiện / Cánh', icon: '🪽' },
  { slot: 'job_suit', label: 'Áo Nghề (Job)', icon: '🎭' },
  { slot: 'devil_spirit', label: 'Devil Spirit', icon: '😈' },
];

function matchesBagFilter(item: ItemInstance, filter: BagFilter): boolean {
  if (filter === 'all') return true;
  if (filter === 'weapon') {
    return item.category === 'equipment' && (item.slot === 'weapon' || item.slot === 'shield');
  }
  if (filter === 'armor_acc') {
    return item.category === 'equipment' && item.slot !== 'weapon' && item.slot !== 'shield';
  }
  if (filter === 'consumable') {
    return [
      'potion_hp',
      'potion_mp',
      'universal_pill',
      'return_scroll',
      'reverse_scroll',
      'resurrect_scroll',
      'vip_buff',
      'zerk_potion',
      'repair_hammer',
      'pet_food',
      'pet_potion',
      'pet_revive_elixir',
      'stat_reset',
      'inv_expand_card',
      'storage_expand_card',
      'fgw_reset_scroll',
    ].includes(item.category);
  }
  if (filter === 'alchemy') {
    return [
      'elixir',
      'lucky_powder',
      'vip_lucky_powder',
      'adv_elixir',
      'magic_stone',
      'attr_stone',
      'tablet',
      'element',
      'devil_stone',
    ].includes(item.category);
  }
  return ![
    'equipment',
    'potion_hp',
    'potion_mp',
    'universal_pill',
    'return_scroll',
    'reverse_scroll',
    'resurrect_scroll',
    'vip_buff',
    'zerk_potion',
    'repair_hammer',
    'pet_food',
    'pet_potion',
    'pet_revive_elixir',
    'stat_reset',
    'inv_expand_card',
    'storage_expand_card',
    'fgw_reset_scroll',
    'elixir',
    'lucky_powder',
    'vip_lucky_powder',
    'adv_elixir',
    'magic_stone',
    'attr_stone',
    'tablet',
    'element',
    'devil_stone',
  ].includes(item.category);
}

// ==================== LIVE PAPER DOLL CANVAS PREVIEW ====================
const HeroPaperDollCanvas: React.FC<{ player: PlayerState }> = ({ player }) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const playerRef = useRef(player);
  playerRef.current = player;

  useEffect(() => {
    let raf = 0;
    const start = performance.now();
    let lastDraw = 0;
    const render = (now: number) => {
      // Throttle small Paper Doll idle preview to ~15 FPS so it never competes with main 60 FPS canvas
      if (now - lastDraw >= 66) {
        lastDraw = now;
        const cv = canvasRef.current;
        if (cv) {
          const ctx = cv.getContext('2d');
          if (ctx) {
            renderHeroPaperDoll(ctx, cv.width, cv.height, playerRef.current, (now - start) / 1000);
          }
        }
      }
      raf = requestAnimationFrame(render);
    };
    raf = requestAnimationFrame(render);
    return () => cancelAnimationFrame(raf);
  }, []);

  return (
    <canvas
      ref={canvasRef}
      width={180}
      height={240}
      className="w-full h-full object-contain rounded-lg border border-[#7a5d2e]/80 bg-[#0f0a07]"
    />
  );
};

export const InventoryModal: React.FC<Props> = ({ engine, hud, activeNpc, onClose }) => {
  const { player, potionCooldowns } = hud;

  const getItemCooldown = (item: ItemInstance): { rem: number; max: number } => {
    if (item.category === 'potion_hp') {
      return { rem: potionCooldowns.hpPotionCooldownRemaining, max: potionCooldowns.hpPotionCooldownMax || 1.0 };
    }
    if (item.category === 'potion_mp') {
      return { rem: potionCooldowns.mpPotionCooldownRemaining, max: potionCooldowns.mpPotionCooldownMax || 1.0 };
    }
    if (item.category === 'universal_pill') {
      return { rem: potionCooldowns.pillCooldownRemaining, max: potionCooldowns.pillCooldownMax || 2.0 };
    }
    return { rem: 0, max: 1 };
  };
  const [tab, setTab] = useState<'bag' | 'storage' | 'pet' | 'shop'>(
    activeNpc && ['weapon', 'armor', 'potion', 'grocery'].includes(activeNpc.role)
      ? 'shop'
      : activeNpc?.role === 'storage'
      ? 'storage'
      : 'bag'
  );
  const [dollTab, setDollTab] = useState<'combat' | 'avatar'>('combat');
  const [bagFilter, setBagFilter] = useState<BagFilter>('all');
  const [selectedUid, setSelectedUid] = useState<string | null>(null);
  const [confirmJunkSell, setConfirmJunkSell] = useState(false);
  const [shopNotice, setShopNotice] = useState<string | null>(null);
  const [shopRole, setShopRole] = useState<'potion' | 'grocery' | 'weapon' | 'armor'>(
    activeNpc && ['weapon', 'armor', 'potion', 'grocery'].includes(activeNpc.role)
      ? (activeNpc.role as 'potion' | 'grocery' | 'weapon' | 'armor')
      : 'potion'
  );
  const [buyingKey, setBuyingKey] = useState<string | null>(null);
  const buyingLockRef = useRef(false);
  const buyTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (buyTimerRef.current !== null) window.clearTimeout(buyTimerRef.current);
      hideTooltip();
    };
  }, []);

  const selected = player.inventory.find((i) => i.uid === selectedUid) || null;
  const filteredBag = player.inventory.filter((it) => matchesBagFilter(it, bagFilter));

  const shopTownId = activeNpc?.townId || player.homeTownId || 'T1';
  const shopItems = useMemo(() => getTownShopItems(shopRole, shopTownId), [shopRole, shopTownId]);
  const hasVipGrabPet = player.pets.some((p) => p.active && p.defId.startsWith('grab_vip_'));
  const petStorageMax = hasVipGrabPet ? 42 : 28;
  const storageCap = player.storageCapacity || 60;

  const normalPreview = engine.getQuickSellNormalPreview();
  const junkPreview = engine.getQuickSellJunkPreview();

  const flashNotice = (msg: string) => {
    setShopNotice(msg);
    window.setTimeout(() => setShopNotice((cur) => (cur === msg ? null : cur)), 2800);
  };

  const buyItem = (item: ItemInstance, itemKey: string) => {
    if (buyingLockRef.current) return;
    buyingLockRef.current = true;
    setBuyingKey(itemKey);
    hideTooltip();

    const releaseLock = () => {
      if (buyTimerRef.current !== null) window.clearTimeout(buyTimerRef.current);
      buyTimerRef.current = window.setTimeout(() => {
        buyingLockRef.current = false;
        setBuyingKey(null);
        buyTimerRef.current = null;
      }, 220);
    };

    const total = item.buyPrice * item.quantity;
    if (engine.player.gold < total) {
      flashNotice(`Không đủ Vàng! Cần ${total.toLocaleString()} Vàng.`);
      engine.addLog(`Không đủ Vàng! Cần ${total.toLocaleString()} Vàng.`, 'info');
      releaseLock();
      return;
    }
    const clone: ItemInstance = { ...item, uid: `${item.templateId}_${Date.now()}_${Math.random().toString(36).slice(2, 7)}` };
    if (!addItemToInventory(engine.player, clone)) {
      flashNotice('Túi đồ đã đầy!');
      engine.addLog('Túi đồ đã đầy!', 'info');
      releaseLock();
      return;
    }
    engine.player.gold -= total;
    engine.addLog(`Đã mua ${item.quantity}x [${item.name}] (-${total.toLocaleString()} Vàng).`, 'loot');
    flashNotice(`Đã mua ${item.quantity > 1 ? `${item.quantity}× ` : ''}${item.name} (-${total.toLocaleString()} Vàng)!`);
    engine.saveNow();
    engine.emitHud(true);
    releaseLock();
  };

  const handleSellSingle = (uid: string) => {
    hideTooltip();
    const res = engine.sellSingleItem(uid);
    if (res.ok) {
      if (selectedUid === uid) setSelectedUid(null);
      flashNotice(`💰 Đã bán nhanh: ${res.msg}`);
    } else {
      flashNotice(res.msg);
    }
  };

  const handleQuickSellNormal = () => {
    setConfirmJunkSell(false);
    const res = engine.quickSellNormalItems();
    if (res.count > 0) {
      flashNotice(`💰 Đã bán ${res.count} đồ Trắng (+${res.totalGold.toLocaleString()} Vàng)!`);
    } else {
      flashNotice('Không có trang bị Thường (Trắng) nào trong túi!');
    }
  };

  const handleQuickSellJunk = () => {
    if (!confirmJunkSell) {
      if (junkPreview.count === 0) {
        flashNotice('Không có đồ rác (Trắng / Xanh thấp hơn ≥10 cấp) trong túi!');
        return;
      }
      setConfirmJunkSell(true);
      return;
    }
    setConfirmJunkSell(false);
    const res = engine.quickSellJunkItems();
    if (res.count > 0) {
      flashNotice(`🧹 Đã dọn ${res.count} đồ Rác (+${res.totalGold.toLocaleString()} Vàng)!`);
    }
  };

  const repairAll = () => {
    let cost = 0;
    for (const eq of Object.values(engine.player.equipment)) {
      if (eq && eq.maxDurability && eq.durability !== undefined && eq.durability < eq.maxDurability) {
        cost += (eq.maxDurability - eq.durability) * (2 + eq.degree * 3);
        eq.durability = eq.maxDurability;
      }
    }
    if (cost <= 0) {
      flashNotice('Tất cả trang bị đang 100% độ bền!');
      return;
    }
    engine.player.gold = Math.max(0, engine.player.gold - cost);
    engine.addLog(`Đã sửa toàn bộ trang bị (-${cost.toLocaleString()} Vàng).`, 'system');
    flashNotice(`🔧 Đã sửa toàn bộ (-${cost.toLocaleString()} Vàng)`);
    engine.emitHud();
  };

  const moveToStorage = (uid: string) => {
    if (engine.player.storage.length >= storageCap) {
      engine.addLog(`Kho Đồ đã đầy (${storageCap} ô)! Bạn có thể mua Thẻ Mở Rộng Kho tại F10.`, 'info');
      return;
    }
    const idx = engine.player.inventory.findIndex((i) => i.uid === uid);
    if (idx === -1) return;
    const [it] = engine.player.inventory.splice(idx, 1);
    engine.player.storage.push(it);
    setSelectedUid(null);
    engine.emitHud();
  };

  const takeFromStorage = (uid: string) => {
    const idx = engine.player.storage.findIndex((i) => i.uid === uid);
    if (idx === -1) return;
    const it = engine.player.storage[idx];
    if (!addItemToInventory(engine.player, it)) {
      engine.addLog('Túi đồ đã đầy!', 'info');
      return;
    }
    engine.player.storage.splice(idx, 1);
    engine.emitHud();
  };

  const takeFromPetStorage = (uid: string) => {
    const idx = engine.player.petStorage.findIndex((i) => i.uid === uid);
    if (idx === -1) return;
    const it = engine.player.petStorage[idx];
    if (!addItemToInventory(engine.player, it)) return;
    engine.player.petStorage.splice(idx, 1);
    engine.emitHud();
  };

  const renderEquipSlotBox = (slotDef: { slot: EquipSlot; label: string; icon: string }, compact = false) => {
    const eq = player.equipment[slotDef.slot];
    const wGlow = eq && slotDef.slot === 'weapon' ? getWeaponGlowStyle(eq.plus || 0) : null;
    const sealCls =
      eq?.rarity === 'sun'
        ? 'seal-sun'
        : eq?.rarity === 'som'
        ? 'seal-som'
        : eq?.rarity === 'sos'
        ? 'seal-sos'
        : '';
    return (
      <button
        key={slotDef.slot}
        {...bindItemTooltip(eq)}
        onClick={() => {
          if (eq) {
            hideTooltip();
            engine.unequipSlot(slotDef.slot);
          }
        }}
        title={eq ? `Nhấn để tháo [${eq.name}]` : `Ô ${slotDef.label} (Trống)`}
        style={
          wGlow
            ? {
                borderColor: wGlow.primaryColor,
                boxShadow: `0 0 12px ${wGlow.primaryColor}80, inset 0 0 8px ${wGlow.secondaryColor}45`,
              }
            : undefined
        }
        className={`sro-slot ${sealCls} rounded-lg relative flex flex-col items-center justify-center cursor-pointer transition hover:brightness-110 ${
          compact ? 'h-12 px-1.5' : 'h-14 w-full px-1'
        }`}
      >
        {eq ? (
          <>
            <span className="text-lg leading-none">{eq.icon}</span>
            <span
              className="text-[9px] font-bold truncate w-full text-center mt-0.5 leading-tight"
              style={{ color: (RARITY_INFO[eq.rarity] || RARITY_INFO.normal).color }}
            >
              {eq.plus ? `+${eq.plus} ` : ''}
              {eq.name}
            </span>
            <span className="absolute top-0.5 left-1 text-[8px] text-amber-200/75 font-bold">D{eq.degree}</span>
          </>
        ) : (
          <>
            <span className="text-base opacity-25 leading-none">{slotDef.icon}</span>
            <span className="text-[9px] text-stone-500 mt-0.5 leading-tight">{slotDef.label}</span>
          </>
        )}
      </button>
    );
  };

  return (
    <div className="fixed inset-0 z-40 bg-black/75 flex items-center justify-center p-2 sm:p-3">
      <div className="sro-panel rounded-xl max-w-6xl w-full max-h-[92vh] flex flex-col overflow-hidden">
        {/* Top Header */}
        <div className="flex items-center justify-between px-4 py-2.5 border-b border-[#7a5d2e] gap-2 flex-wrap">
          <div className="flex items-center gap-3 flex-wrap">
            <h2 className="font-wuxia text-base sm:text-lg font-extrabold text-amber-300">
              🎒 TRANG BỊ, TÚI ĐỒ & CỬA HÀNG (I)
            </h2>
            <span className="text-xs text-amber-200 bg-black/50 px-2.5 py-1 rounded border border-[#5a4525]">
              💰 <b>{player.gold.toLocaleString()}</b> Vàng |{' '}
              <span className="text-sky-300 font-bold">💎 {player.silk.toLocaleString()} Silk</span> | Ô túi:{' '}
              <b>
                {player.inventory.length}/{player.inventoryCapacity}
              </b>
            </span>
          </div>
          <button onClick={onClose} className="sro-btn px-3 py-1 rounded text-sm font-bold cursor-pointer">
            ✕ Đóng
          </button>
        </div>

        {/* Main Navigation Tabs */}
        <div className="flex gap-1.5 px-4 pt-2.5 border-b border-[#5a4525]/60 pb-2 flex-wrap items-center">
          {[
            { id: 'bag', label: `🎒 Trang Bị & Túi (${player.inventory.length}/${player.inventoryCapacity})` },
            { id: 'shop', label: '🏪 Cửa Hàng NPC' },
            { id: 'storage', label: `📦 Kho Đồ (${player.storage.length}/${storageCap})` },
            { id: 'pet', label: `🐒 Kho Thú (${player.petStorage.length}/${petStorageMax})` },
          ].map((t) => (
            <button
              key={t.id}
              onClick={() => {
                setTab(t.id as typeof tab);
                setConfirmJunkSell(false);
              }}
              className={`px-3 py-1.5 rounded text-xs font-bold cursor-pointer ${
                tab === t.id ? 'sro-btn-gold' : 'sro-btn'
              }`}
            >
              {t.label}
            </button>
          ))}

          {shopNotice && (
            <span className="text-xs font-bold text-emerald-300 bg-emerald-950/80 border border-emerald-500/60 px-2.5 py-1 rounded">
              {shopNotice}
            </span>
          )}

          <button onClick={repairAll} className="ml-auto sro-btn px-3 py-1.5 rounded text-xs font-bold cursor-pointer">
            🔧 Sửa Toàn Bộ Đồ
          </button>
        </div>

        {/* ==================== TAB 1: CLASSIC 2-COLUMN PAPER DOLL + FILTERABLE BAG ==================== */}
        {tab === 'bag' && (
          <div className="p-3 sm:p-4 overflow-y-auto grid grid-cols-1 lg:grid-cols-12 gap-4 flex-1">
            {/* LEFT COLUMN: LIVE PAPER DOLL & EQUIPMENT SLOTS */}
            <div className="lg:col-span-5 sro-panel-light rounded-xl p-3 flex flex-col gap-2.5">
              <div className="flex items-center justify-between gap-1.5 flex-wrap">
                <div className="flex gap-1">
                  <button
                    onClick={() => setDollTab('combat')}
                    className={`px-2.5 py-1 rounded text-[11px] font-bold cursor-pointer ${
                      dollTab === 'combat' ? 'sro-btn-gold' : 'sro-btn'
                    }`}
                  >
                    ⚔️ Chiến đấu
                  </button>
                  <button
                    onClick={() => setDollTab('avatar')}
                    className={`px-2.5 py-1 rounded text-[11px] font-bold cursor-pointer ${
                      dollTab === 'avatar' ? 'sro-btn-gold' : 'sro-btn'
                    }`}
                  >
                    🎭 Thời trang & Nghề
                  </button>
                </div>

                <button
                  onClick={() => engine.toggleHideAvatar()}
                  title="Ẩn trang phục Thời trang (Avatar) để ngắm bộ Giáp & Mũ thật đang mặc"
                  className={`px-2 py-1 rounded text-[10px] font-bold border cursor-pointer ${
                    player.hideAvatar
                      ? 'bg-amber-900/90 border-amber-400 text-amber-200'
                      : 'sro-btn text-stone-300'
                  }`}
                >
                  {player.hideAvatar ? '👁️ Đang Ẩn Avatar' : '👁️ Hiện Avatar'}
                </button>
              </div>

              {dollTab === 'combat' ? (
                <>
                  {/* Left Slots | Center Live Canvas | Right Slots */}
                  <div className="grid grid-cols-[78px_1fr_78px] sm:grid-cols-[88px_1fr_88px] gap-2 items-stretch">
                    <div className="flex flex-col gap-1.5 justify-between">
                      {LEFT_COMBAT_SLOTS.map((s) => renderEquipSlotBox(s))}
                    </div>

                    <div className="relative flex flex-col items-center justify-between min-h-[270px]">
                      <HeroPaperDollCanvas player={player} />
                      <div className="absolute top-1.5 inset-x-1.5 text-center pointer-events-none">
                        <div className="text-[11px] font-wuxia font-black text-amber-200 drop-shadow-[0_1px_3px_rgba(0,0,0,1)]">
                          {player.name} (Lv.{player.level})
                        </div>
                      </div>
                      <div className="absolute bottom-1.5 inset-x-1.5 text-center pointer-events-none">
                        <div className="inline-block bg-black/70 px-2 py-0.5 rounded text-[9px] text-amber-100/90 border border-[#7a5d2e]/60">
                          {player.equipment.weapon
                            ? `${player.equipment.weapon.icon} ${player.equipment.weapon.name}${
                                player.equipment.weapon.plus ? ` +${player.equipment.weapon.plus}` : ''
                              }`
                            : 'Tay không'}
                        </div>
                      </div>
                    </div>

                    <div className="flex flex-col gap-1.5 justify-between">
                      {RIGHT_COMBAT_SLOTS.map((s) => renderEquipSlotBox(s))}
                    </div>
                  </div>

                  {/* Bottom extra slots: Talisman & Devil Spirit */}
                  <div className="grid grid-cols-2 gap-2 pt-0.5">
                    {BOTTOM_COMBAT_SLOTS.map((s) => renderEquipSlotBox(s, true))}
                  </div>
                </>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-[1fr_140px] gap-3 items-center flex-1">
                  <div className="h-[260px] relative">
                    <HeroPaperDollCanvas player={player} />
                    {player.hideAvatar && (
                      <div className="absolute bottom-2 inset-x-2 text-center bg-amber-950/90 border border-amber-500/70 rounded px-2 py-1 text-[10px] text-amber-200 font-bold">
                        Đang ẩn hình Thời trang (chỉ số Avatar vẫn giữ nguyên!)
                      </div>
                    )}
                  </div>
                  <div className="flex flex-col gap-2">
                    {AVATAR_JOB_SLOTS.map((s) => renderEquipSlotBox(s))}
                  </div>
                </div>
              )}

              <div className="text-[10px] text-stone-400 text-center">
                Nhấn vào ô đang mặc để tháo • Nhấp đúp hoặc Chuột phải vào món trong túi để mặc ngay!
              </div>
            </div>

            {/* RIGHT COLUMN: FILTERABLE INVENTORY + SORT + COMPACT ACTION BAR */}
            <div className="lg:col-span-7 flex flex-col gap-2.5 min-h-[340px]">
              {/* Filter Tabs + Sort Button */}
              <div className="flex items-center gap-1 flex-wrap">
                {BAG_FILTER_TABS.map((ft) => {
                  const cnt = player.inventory.filter((it) => matchesBagFilter(it, ft.id)).length;
                  return (
                    <button
                      key={ft.id}
                      onClick={() => setBagFilter(ft.id)}
                      className={`px-2 py-1 rounded text-[11px] font-bold cursor-pointer border ${
                        bagFilter === ft.id
                          ? 'bg-amber-600/90 border-amber-300 text-black'
                          : 'sro-btn text-amber-100/85'
                      }`}
                    >
                      {ft.label} <span className="opacity-75">({cnt})</span>
                    </button>
                  );
                })}
                <button
                  onClick={() => engine.sortInventory()}
                  title="Gộp vật phẩm xếp chồng và sắp xếp trang bị theo độ hiếm (SUN → SOM → SOS → Xanh → Trắng)"
                  className="ml-auto sro-btn-gold px-2.5 py-1 rounded text-[11px] font-bold cursor-pointer"
                >
                  ⇅ Sắp xếp gọn
                </button>
              </div>

              {/* Bag Grid */}
              <div className="sro-panel-light rounded-xl p-2.5 flex-1 overflow-y-auto max-h-[44vh]">
                {filteredBag.length === 0 ? (
                  <div className="text-xs text-stone-400 italic text-center py-12">
                    Không có vật phẩm nào trong mục này.
                  </div>
                ) : (
                  <div className="grid grid-cols-4 sm:grid-cols-6 gap-2">
                    {filteredBag.map((it) => {
                      const sealCls =
                        it.rarity === 'sun'
                          ? 'seal-sun'
                          : it.rarity === 'som'
                          ? 'seal-som'
                          : it.rarity === 'sos'
                          ? 'seal-sos'
                          : '';
                      const { rem: potCd, max: potMax } = getItemCooldown(it);
                      const potPct = potCd > 0 ? Math.min(100, (potCd / Math.max(0.05, potMax)) * 100) : 0;
                      return (
                        <button
                          key={it.uid}
                          {...bindItemTooltip(it)}
                          onClick={() => setSelectedUid(it.uid)}
                          onDoubleClick={() => {
                            hideTooltip();
                            engine.useItemByUid(it.uid);
                          }}
                          onContextMenu={(e) => {
                            e.preventDefault();
                            hideTooltip();
                            engine.useItemByUid(it.uid);
                          }}
                          className={`sro-slot ${sealCls} rounded-lg p-1.5 relative h-16 overflow-hidden flex flex-col items-center justify-center cursor-pointer ${
                            selected?.uid === it.uid ? 'ring-2 ring-amber-400' : ''
                          }`}
                        >
                          <span className="text-xl leading-none">{it.icon}</span>
                          <span
                            className="text-[9px] truncate w-full text-center mt-1"
                            style={{ color: (RARITY_INFO[it.rarity] || RARITY_INFO.normal).color }}
                          >
                            {it.plus ? `+${it.plus} ` : ''}
                            {it.name}
                          </span>
                          {it.quantity > 1 && (
                            <span className="absolute top-0.5 right-1 text-[10px] font-bold text-amber-200">
                              {it.quantity}
                            </span>
                          )}
                          {it.category === 'equipment' && (
                            <span className="absolute top-0.5 left-1 text-[8px] text-stone-400 font-bold">
                              D{it.degree}
                            </span>
                          )}
                          {potCd > 0 && (
                            <div
                              className="absolute inset-0 flex items-center justify-center pointer-events-none"
                              style={{
                                background: `conic-gradient(rgba(8, 6, 4, 0.84) ${potPct * 3.6}deg, rgba(8, 6, 4, 0.22) 0deg)`,
                              }}
                            >
                              <span className="text-xs font-black text-yellow-200 [text-shadow:0_1px_2px_#000,0_0_4px_#000,-1px_-1px_0_#000,1px_-1px_0_#000,-1px_1px_0_#000,1px_1px_0_#000]">
                                {potCd.toFixed(1)}s
                              </span>
                            </div>
                          )}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Compact Selected Item Action Strip */}
              <div className="sro-panel-light rounded-xl p-2.5 flex items-center justify-between gap-3 flex-wrap min-h-[58px]">
                {selected ? (
                  <>
                    <div className="flex items-center gap-2 min-w-0 flex-1">
                      <span className="text-2xl shrink-0">{selected.icon}</span>
                      <div className="min-w-0">
                        <div
                          className="text-xs font-extrabold truncate"
                          style={{ color: (RARITY_INFO[selected.rarity] || RARITY_INFO.normal).color }}
                        >
                          {selected.name} {selected.plus ? `+${selected.plus}` : ''}
                          {selected.quantity > 1 ? ` ×${selected.quantity}` : ''}
                        </div>
                        <div className="text-[10px] text-stone-300 truncate">
                          Bậc D{selected.degree} • Lv.{selected.levelReq} • Giá bán:{' '}
                          <b className="text-amber-300">
                            {(selected.sellPrice * selected.quantity).toLocaleString()} Vàng
                          </b>
                        </div>
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        onClick={() => {
                          engine.useItemByUid(selected.uid);
                          setSelectedUid(null);
                        }}
                        className="sro-btn-gold px-3 py-1.5 rounded text-xs font-bold cursor-pointer"
                      >
                        {selected.category === 'equipment' ? '⚔️ Trang Bị' : '✨ Dùng'}
                      </button>
                      <button
                        onClick={() => moveToStorage(selected.uid)}
                        className="sro-btn px-2.5 py-1.5 rounded text-xs font-bold cursor-pointer"
                      >
                        📦 Cất Kho
                      </button>
                      <button
                        onClick={() => handleSellSingle(selected.uid)}
                        className="bg-red-950/85 border border-red-600/80 text-red-200 px-2.5 py-1.5 rounded text-xs font-bold cursor-pointer hover:bg-red-900"
                      >
                        💰 Bán
                      </button>
                    </div>
                  </>
                ) : (
                  <div className="text-[11px] text-stone-400 mx-auto">
                    Di chuột vào vật phẩm để xem Tooltip • Nhấp đúp hoặc Chuột phải để Trang bị / Sử dụng nhanh.
                  </div>
                )}
              </div>
            </div>
          </div>
        )}

        {/* ==================== TAB 2: NPC SHOPS + QUICK SELL BAR + 1-TOUCH BAG SELL ==================== */}
        {tab === 'shop' && (
          <div className="p-3 sm:p-4 overflow-y-auto grid grid-cols-1 lg:grid-cols-12 gap-4 flex-1">
            {/* Left: Traditional Gold NPC Shop Catalog (100% Preserved!) */}
            <div className="lg:col-span-7 flex flex-col gap-2.5">
              <div className="flex gap-1.5 flex-wrap">
                {[
                  { id: 'potion', label: '🧪 Dược Phẩm' },
                  { id: 'grocery', label: '✨ Tạp Hóa & Giả Kim' },
                  { id: 'weapon', label: '⚔️ Tiệm Vũ Khí' },
                  { id: 'armor', label: '🛡️ Tiệm Giáp & Trang Sức' },
                ].map((s) => (
                  <button
                    key={s.id}
                    onClick={() => {
                      hideTooltip();
                      setShopRole(s.id as typeof shopRole);
                    }}
                    className={`px-2.5 py-1 rounded text-xs font-bold cursor-pointer ${
                      shopRole === s.id ? 'bg-amber-600 text-black' : 'sro-btn'
                    }`}
                  >
                    {s.label}
                  </button>
                ))}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 overflow-y-auto max-h-[58vh] pr-1">
                {shopItems.map((it, idx) => {
                  const itemKey = `${shopRole}_${shopTownId}_${it.templateId}_${idx}`;
                  const totalCost = it.buyPrice * it.quantity;
                  const isBusy = buyingKey === itemKey;
                  const canAfford = player.gold >= totalCost;
                  return (
                    <div
                      key={itemKey}
                      {...bindItemTooltip(it)}
                      className="sro-panel-light rounded-lg p-2 flex items-center justify-between gap-2"
                    >
                      <div className="min-w-0">
                        <div className="text-xs font-bold truncate" style={{ color: (RARITY_INFO[it.rarity] || RARITY_INFO.normal).color }}>
                          {it.icon} {it.name} {it.quantity > 1 ? `(×${it.quantity})` : ''}
                        </div>
                        <div className="text-[10px] text-stone-300 truncate">{it.description}</div>
                        <div className="text-[10px] text-amber-300">
                          Giá: {totalCost.toLocaleString()} Vàng • Lv.{it.levelReq}
                        </div>
                      </div>
                      <button
                        type="button"
                        disabled={isBusy || !canAfford}
                        onMouseDown={(e) => e.stopPropagation()}
                        onClick={(e) => {
                          e.stopPropagation();
                          buyItem(it, itemKey);
                        }}
                        className={`px-2.5 py-1.5 rounded text-xs font-bold shrink-0 ${
                          isBusy || !canAfford
                            ? 'bg-stone-800 text-stone-500 border border-stone-700 cursor-not-allowed'
                            : 'sro-btn-gold cursor-pointer'
                        }`}
                      >
                        {isBusy ? '...' : 'Mua'}
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Right: Bag + QUICK SELL BAR (Bán Nhanh Đồ Trắng / Đồ Rác / Chuột phải bán 1 chạm!) */}
            <div className="lg:col-span-5 sro-panel-light rounded-xl p-3 flex flex-col gap-2.5">
              <div className="flex items-center justify-between border-b border-[#5a4525]/70 pb-1.5">
                <span className="font-wuxia font-bold text-amber-300 text-sm">
                  💰 Túi Đồ & Bán Nhanh ({player.inventory.length}/{player.inventoryCapacity})
                </span>
                <span className="text-[10px] text-emerald-300 font-semibold">Chuột phải = Bán 1 chạm</span>
              </div>

              {/* Quick Sell Action Bar */}
              <div className="space-y-1.5 bg-black/40 p-2 rounded-lg border border-amber-700/40">
                <button
                  disabled={normalPreview.count === 0}
                  onClick={handleQuickSellNormal}
                  className="w-full py-1.5 px-2.5 rounded text-xs font-extrabold cursor-pointer bg-amber-900/80 hover:bg-amber-800 border border-amber-400/80 text-amber-100 disabled:opacity-40 flex items-center justify-between"
                >
                  <span>🪙 Bán nhanh đồ Thường (Trắng)</span>
                  <span className="text-amber-300">
                    {normalPreview.count > 0
                      ? `${normalPreview.count} món (+${normalPreview.totalGold.toLocaleString()} Vàng)`
                      : '0 món'}
                  </span>
                </button>

                <button
                  disabled={junkPreview.count === 0}
                  onClick={handleQuickSellJunk}
                  className={`w-full py-1.5 px-2.5 rounded text-xs font-bold cursor-pointer border disabled:opacity-40 flex items-center justify-between ${
                    confirmJunkSell
                      ? 'bg-red-800 border-red-300 text-white animate-pulse'
                      : 'bg-stone-900/90 hover:bg-stone-800 border-amber-700/60 text-stone-200'
                  }`}
                >
                  <span>
                    {confirmJunkSell
                      ? '⚠️ Nhấn lần nữa để XÁC NHẬN bán!'
                      : '🧹 Bán đồ Rác (Trắng + Xanh bậc thấp)'}
                  </span>
                  <span className="text-amber-300">
                    {junkPreview.count > 0
                      ? `${junkPreview.count} món (+${junkPreview.totalGold.toLocaleString()} Vàng)`
                      : '0 món'}
                  </span>
                </button>
                <div className="text-[9px] text-stone-400 leading-tight">
                  An toàn 100%: Không bao giờ bán đồ đang mặc, Ấn SOS/SOM/SUN, Luyện Kim Dược, Đá, Máu/Mana hay đồ NV!
                </div>
              </div>

              {/* Bag Grid for 1-touch Selling */}
              <div className="grid grid-cols-4 sm:grid-cols-5 gap-1.5 overflow-y-auto max-h-[38vh] pr-0.5">
                {player.inventory.map((it) => {
                  const sealCls =
                    it.rarity === 'sun'
                      ? 'seal-sun'
                      : it.rarity === 'som'
                      ? 'seal-som'
                      : it.rarity === 'sos'
                      ? 'seal-sos'
                      : '';
                  const { rem: potCd, max: potMax } = getItemCooldown(it);
                  const potPct = potCd > 0 ? Math.min(100, (potCd / Math.max(0.05, potMax)) * 100) : 0;
                  return (
                    <button
                      key={it.uid}
                      {...bindItemTooltip(it)}
                      onClick={() => setSelectedUid(it.uid)}
                      onContextMenu={(e) => {
                        e.preventDefault();
                        handleSellSingle(it.uid);
                      }}
                      title="Chuột phải để Bán ngay"
                      className={`sro-slot ${sealCls} rounded-lg p-1 relative h-14 overflow-hidden flex flex-col items-center justify-center cursor-pointer ${
                        selected?.uid === it.uid ? 'ring-2 ring-amber-400' : ''
                      }`}
                    >
                      <span className="text-lg leading-none">{it.icon}</span>
                      <span
                        className="text-[8px] truncate w-full text-center mt-0.5"
                        style={{ color: (RARITY_INFO[it.rarity] || RARITY_INFO.normal).color }}
                      >
                        {it.plus ? `+${it.plus} ` : ''}
                        {it.name}
                      </span>
                      {it.quantity > 1 && (
                        <span className="absolute top-0.5 right-0.5 text-[9px] font-bold text-amber-200">
                          {it.quantity}
                        </span>
                      )}
                      {potCd > 0 && (
                        <div
                          className="absolute inset-0 flex items-center justify-center pointer-events-none"
                          style={{
                            background: `conic-gradient(rgba(8, 6, 4, 0.84) ${potPct * 3.6}deg, rgba(8, 6, 4, 0.22) 0deg)`,
                          }}
                        >
                          <span className="text-[10px] font-black text-yellow-200 [text-shadow:0_1px_2px_#000,0_0_4px_#000,-1px_-1px_0_#000,1px_-1px_0_#000,-1px_1px_0_#000,1px_1px_0_#000]">
                            {potCd.toFixed(1)}s
                          </span>
                        </div>
                      )}
                    </button>
                  );
                })}
              </div>

              {selected && (
                <button
                  onClick={() => handleSellSingle(selected.uid)}
                  className="mt-auto w-full bg-red-950/90 hover:bg-red-900 border border-red-500/80 text-red-100 py-1.5 rounded text-xs font-bold cursor-pointer"
                >
                  💰 Bán [{selected.name}] (+{(selected.sellPrice * selected.quantity).toLocaleString()} Vàng)
                </button>
              )}
            </div>
          </div>
        )}

        {/* ==================== TAB 3: STORAGE ==================== */}
        {tab === 'storage' && (
          <div className="p-4 overflow-y-auto flex-1 space-y-2.5">
            <div className="text-xs text-amber-200/85">
              Nhấn vào vật phẩm trong Kho Đồ ({player.storage.length}/{storageCap}) để rút về Túi đồ:
            </div>
            <div className="grid grid-cols-4 sm:grid-cols-7 md:grid-cols-8 gap-2">
              {player.storage.length === 0 && (
                <div className="col-span-full text-xs text-stone-400 italic py-8 text-center">
                  Kho đồ đang trống.
                </div>
              )}
              {player.storage.map((it) => (
                <button
                  key={it.uid}
                  {...bindItemTooltip(it)}
                  onClick={() => {
                    hideTooltip();
                    takeFromStorage(it.uid);
                  }}
                  className="sro-slot rounded-lg p-2 text-center cursor-pointer relative h-16 flex flex-col items-center justify-center"
                >
                  <div className="text-xl">{it.icon}</div>
                  <div className="text-[9px] truncate w-full" style={{ color: (RARITY_INFO[it.rarity] || RARITY_INFO.normal).color }}>
                    {it.plus ? `+${it.plus} ` : ''}
                    {it.name}
                  </div>
                  {it.quantity > 1 && (
                    <span className="absolute top-0.5 right-1 text-[9px] font-bold text-amber-200">{it.quantity}</span>
                  )}
                </button>
              ))}
            </div>
          </div>
        )}

        {/* ==================== TAB 4: PET STORAGE ==================== */}
        {tab === 'pet' && (
          <div className="p-4 overflow-y-auto flex-1 space-y-2.5">
            <div className="text-xs text-amber-200/85">
              Kho phụ {petStorageMax} ô của Thú Nhặt Đồ (Nhấn để chuyển về Túi chính):
            </div>
            <div className="grid grid-cols-4 sm:grid-cols-7 md:grid-cols-8 gap-2">
              {player.petStorage.length === 0 && (
                <div className="col-span-full text-xs text-stone-400 italic py-8 text-center">
                  Kho thú nuôi đang trống.
                </div>
              )}
              {player.petStorage.map((it) => (
                <button
                  key={it.uid}
                  {...bindItemTooltip(it)}
                  onClick={() => {
                    hideTooltip();
                    takeFromPetStorage(it.uid);
                  }}
                  className="sro-slot rounded-lg p-2 text-center cursor-pointer relative h-16 flex flex-col items-center justify-center"
                >
                  <div className="text-xl">{it.icon}</div>
                  <div className="text-[9px] truncate w-full" style={{ color: (RARITY_INFO[it.rarity] || RARITY_INFO.normal).color }}>
                    {it.name}
                  </div>
                  {it.quantity > 1 && (
                    <span className="absolute top-0.5 right-1 text-[9px] font-bold text-amber-200">{it.quantity}</span>
                  )}
                </button>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
