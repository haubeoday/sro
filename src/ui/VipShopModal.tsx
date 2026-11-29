import React, { useEffect, useMemo, useRef, useState } from 'react';
import { RARITY_INFO } from '../data/itemsAndEquipment';
import { MagicPopReward, VIP_SHOP_CATALOG, VipShopListing, VipShopTab } from '../data/vipShopItems';
import { GameEngine, HudSnapshot } from '../engine/GameEngine';
import { ErrorBoundary } from './ErrorBoundary';
import { bindItemTooltip, hideTooltip } from './GameTooltip';

interface Props {
  engine: GameEngine;
  hud: HudSnapshot;
  onClose: () => void;
}

type ShopPage = VipShopTab | 'giftbox';

const F10_TABS: { id: VipShopTab; label: string; icon: string }[] = [
  { id: 'boosters', label: 'VIP', icon: '👑' },
  { id: 'avatar', label: 'Ngoại Trang', icon: '😈' },
  { id: 'pets', label: 'Thú Nuôi', icon: '🐉' },
  { id: 'alchemy', label: 'Giả Kim', icon: '⚗️' },
  { id: 'scrolls', label: 'Tiện Ích', icon: '🌀' },
  { id: 'magic_pop', label: 'Magic Pop', icon: '🎴' },
];

const SHORT_LISTING_NAMES: Record<string, string> = {
  list_premium: 'Vé Hoàng Kim 24h',
  list_exp100: 'Hồ Lô EXP +100%',
  list_exp150: 'Hồ Lô EXP +150%',
  list_dmg_inc: 'Bùa Công +20%',
  list_dmg_abs: 'Bùa Thủ +20%',
  list_hpmp20: 'Bùa HP/MP +20%',
  list_zerk_pot: 'Bình Zerk ×5',
  list_devil_s: 'Devil Spirit S',
  list_devil_a: 'Devil Spirit A',
  list_devil_stone: 'Đá Devil ×5',
  list_avt_dragon: 'Bộ Long Bào',
  list_avt_angel: 'Bộ Thiên Thần',
  list_avt_demon: 'Bộ Ác Quỷ',
  list_avt_wuxia: 'Bộ Hiệp Khách',
  list_avt_persian: 'Bộ Ba Tư',
  list_pet_gdragon: 'Tiểu Long 42 Ô',
  list_pet_gfox: 'Hồ Ly 42 Ô',
  list_pet_gpanda: 'Gấu Trúc 42 Ô',
  list_pet_grabbit: 'Thỏ Ngọc 42 Ô',
  list_pet_fphoenix: 'Phượng Hoàng',
  list_pet_ftiger: 'Bạch Hổ Thần',
  list_pet_fqilin: 'Kỳ Lân Thánh',
  list_pet_elixir: 'Đồng Hồ Pet ×5',
  list_immortal_pack: 'Đá Bất Tử ×5',
  list_astral_pack: 'Đá Tinh Tú ×5',
  list_vip_powder: 'Bột May +15% ×10',
  list_adv_a: 'Dược Bậc A (+1)',
  list_adv_b: 'Dược Bậc B (+2)',
  list_repair_hammer: 'Búa Sửa ×10',
  list_reverse: 'Giấy Ngược ×10',
  list_resurrect: 'Hồi Sinh ×5',
  list_inv_exp: 'Mở Túi +16 Ô',
  list_storage_exp: 'Mở Kho +30 Ô',
  list_stat_reset: 'Sách Tẩy Điểm',
  list_fgw_reset: 'Reset FGW + Đá',
  list_mpop_1: 'Thẻ Magic Pop ×1',
  list_mpop_10: 'Gói 10 Thẻ Pop',
};

function getShortName(l: VipShopListing): string {
  return SHORT_LISTING_NAMES[l.id] || l.name.split('(')[0].trim();
}

function formatCompactGold(gold: number): string {
  if (gold >= 1_000_000_000) return `${(gold / 1_000_000_000).toFixed(1)}B`;
  if (gold >= 1_000_000) return `${(gold / 1_000_000).toFixed(1)}M`;
  if (gold >= 10_000) return `${Math.floor(gold / 1_000)}k`;
  return gold.toLocaleString();
}

interface GiftNoticeState {
  icon: string;
  itemName: string;
  source: 'buy' | 'magic_pop';
  isJackpot?: boolean;
}

export const VipShopModal: React.FC<Props> = ({ engine, hud, onClose }) => {
  const { player } = hud;
  const [page, setPage] = useState<ShopPage>('boosters');
  const [qtys, setQtys] = useState<Record<string, number>>({});
  const [statusBar, setStatusBar] = useState<{ ok: boolean; text: string } | null>(null);
  const [giftNotice, setGiftNotice] = useState<GiftNoticeState | null>(null);

  // Magic Pop animation state & anti-double-buy lock (with safe unmount cleanup!)
  const [spinning, setSpinning] = useState(false);
  const [popResult, setPopResult] = useState<MagicPopReward | null>(null);
  const [buyingId, setBuyingId] = useState<string | null>(null);
  const buyingLockRef = useRef(false);
  const buyTimerRef = useRef<number | null>(null);
  const spinTimerRef = useRef<number | null>(null);
  const statusTimerRef = useRef<number | null>(null);
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      if (spinTimerRef.current !== null) window.clearTimeout(spinTimerRef.current);
      if (buyTimerRef.current !== null) window.clearTimeout(buyTimerRef.current);
      if (statusTimerRef.current !== null) window.clearTimeout(statusTimerRef.current);
      hideTooltip();
    };
  }, []);

  const listings = useMemo(
    () => (page === 'giftbox' ? [] : VIP_SHOP_CATALOG.filter((l) => l.tab === page)),
    [page]
  );

  const previewItemMap = useMemo(() => {
    const m: Record<string, ReturnType<VipShopListing['buildItems']>[number]> = {};
    for (const l of VIP_SHOP_CATALOG) {
      const built = l.buildItems(1, player.level);
      if (built[0]) m[l.id] = built[0];
    }
    return m;
  }, [player.level]);

  const safeInventory = Array.isArray(player.inventory) ? player.inventory : [];
  const safeVipStorage = Array.isArray(player.vipStorage) ? player.vipStorage : [];
  const giftCount = safeVipStorage.length;
  const popCardsInBag = safeInventory
    .filter((i) => i && i.templateId === 'magic_pop_card')
    .reduce((s, i) => s + (i.quantity || 0), 0);

  const flashStatus = (ok: boolean, text: string) => {
    if (!mountedRef.current) return;
    setStatusBar({ ok, text });
    if (statusTimerRef.current !== null) window.clearTimeout(statusTimerRef.current);
    statusTimerRef.current = window.setTimeout(() => {
      if (mountedRef.current) setStatusBar(null);
    }, 3500);
  };

  const switchPage = (next: ShopPage) => {
    hideTooltip();
    setPage(next);
  };

  const handleBuy = (l: VipShopListing) => {
    if (buyingLockRef.current) return;
    buyingLockRef.current = true;
    setBuyingId(l.id);
    hideTooltip();
    const q = l.allowQuantity ? qtys[l.id] || 1 : 1;
    const res = engine.buyVipListing(l.id, q);
    if (res.ok) {
      setGiftNotice({
        icon: l.icon,
        itemName: q > 1 ? `${getShortName(l)} ×${q}` : getShortName(l),
        source: 'buy',
      });
    } else {
      flashStatus(false, res.msg);
    }
    if (buyTimerRef.current !== null) window.clearTimeout(buyTimerRef.current);
    buyTimerRef.current = window.setTimeout(() => {
      buyingLockRef.current = false;
      if (mountedRef.current) setBuyingId(null);
      buyTimerRef.current = null;
    }, 220);
  };

  const handleExchange = (silkAmt: number) => {
    const res = engine.exchangeGoldToSilk(silkAmt);
    flashStatus(res.ok, res.msg);
  };

  const handleClaimNow = () => {
    const r = engine.claimAllVipStorage();
    setGiftNotice(null);
    flashStatus(r.ok, r.msg);
  };

  const handleSpinMagicPop = () => {
    if (spinning) return;
    if (popCardsInBag < 1) {
      flashStatus(false, 'Cần 1 Thẻ Magic Pop trong Túi (mua bên dưới rồi bấm Nhận Ngay)!');
      return;
    }
    setSpinning(true);
    setPopResult(null);
    if (spinTimerRef.current !== null) window.clearTimeout(spinTimerRef.current);
    spinTimerRef.current = window.setTimeout(() => {
      spinTimerRef.current = null;
      const res = engine.playMagicPop();
      if (!mountedRef.current) return;
      setSpinning(false);
      if (res.ok && res.reward) {
        setPopResult(res.reward);
        setGiftNotice({
          icon: res.reward.items?.[0]?.icon || '🎁',
          itemName: res.reward.label,
          source: 'magic_pop',
          isJackpot: res.reward.isJackpot,
        });
      } else {
        flashStatus(false, res.msg);
      }
    }, 600);
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-1 sm:p-2">
      <div
        data-f10-modal="true"
        className="sro-panel rounded-xl w-[98vw] h-[95vh] max-w-[1840px] flex flex-col overflow-hidden border-2 border-amber-400/80 shadow-[0_0_32px_rgba(245,158,11,0.3)] relative"
      >
        {/* ==================== 1. ULTRA-COMPACT TOP BAR + CORNER GOLD->SILK + PINNED GIFT BOX ==================== */}
        <div className="px-2.5 sm:px-4 py-2 border-b border-amber-500/50 bg-gradient-to-r from-[#24160b] via-[#311f0e] to-[#24160b] flex flex-wrap items-center justify-between gap-1.5 sm:gap-2 shrink-0">
          <div className="flex items-center gap-2 min-w-0">
            <h2 className="font-wuxia text-sm sm:text-lg font-black text-amber-300 tracking-wide whitespace-nowrap">
              💎 SHOP F10
            </h2>
            <span className="bg-black/65 border border-sky-400/70 px-2 py-0.5 rounded-md text-xs font-extrabold text-sky-300 whitespace-nowrap">
              💎 {player.silk.toLocaleString()}
            </span>
            <span className="bg-black/65 border border-amber-500/60 px-2 py-0.5 rounded-md text-xs font-bold text-amber-300 whitespace-nowrap">
              💰 {formatCompactGold(player.gold)}
            </span>
          </div>

          {/* Single Compact Corner Strip: Gold -> Silk (3 buttons) + Pinned Gift Box + Close */}
          <div className="flex items-center gap-1 sm:gap-1.5 flex-wrap">
            <div
              className="flex items-center gap-1 bg-black/45 border border-[#5a4525]/80 rounded-lg px-1.5 py-0.5"
              title="Đổi Vàng → Silk (50k Vàng = 10 Silk)"
            >
              <span className="text-[10px] text-amber-200/80 font-bold hidden md:inline">Đổi Silk:</span>
              {[
                { silk: 10, label: '+10', cost: '50k Vàng' },
                { silk: 100, label: '+100', cost: '500k Vàng' },
                { silk: 500, label: '+500', cost: '2.5M Vàng' },
              ].map((ex) => (
                <button
                  key={ex.silk}
                  type="button"
                  title={`Đổi ${ex.cost} lấy ${ex.silk} Silk`}
                  onClick={() => handleExchange(ex.silk)}
                  className="sro-btn px-1.5 sm:px-2 py-0.5 rounded text-[10px] sm:text-[11px] font-bold text-sky-200 border-sky-500/50 hover:border-sky-300 cursor-pointer whitespace-nowrap"
                >
                  💎{ex.label}
                </button>
              ))}
            </div>

            {/* PINNED GIFT BOX BUTTON WITH RED COUNT BADGE */}
            <button
              type="button"
              onClick={() => switchPage(page === 'giftbox' ? 'boosters' : 'giftbox')}
              className={`relative px-2.5 sm:px-3 py-1 rounded-lg text-xs font-extrabold cursor-pointer flex items-center gap-1 whitespace-nowrap ${
                page === 'giftbox'
                  ? 'sro-btn-gold ring-2 ring-amber-300'
                  : giftCount > 0
                  ? 'bg-amber-900/90 border border-amber-400 text-amber-100 hover:bg-amber-800'
                  : 'sro-btn text-amber-200'
              }`}
            >
              <span>🎁</span>
              <span>Hộp Quà</span>
              <span
                data-f10-gift-badge="true"
                className={`ml-0.5 min-w-[20px] h-5 px-1.5 rounded-full text-[11px] font-black inline-flex items-center justify-center leading-none ${
                  giftCount > 0
                    ? 'bg-red-600 text-white shadow-[0_0_8px_rgba(239,68,68,0.9)]'
                    : 'bg-black/60 text-stone-400'
                }`}
              >
                {giftCount}
              </span>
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

        {/* ==================== 2. UNIFORM SHORT 1-2 WORD TAB BAR (1 TAB = 1 FULL PAGE) ==================== */}
        <div className="px-2.5 sm:px-4 py-1.5 grid grid-cols-3 sm:grid-cols-6 gap-1.5 border-b border-[#5a4525]/70 bg-[#1a120b] shrink-0">
          {F10_TABS.map((t) => {
            const active = page === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => switchPage(t.id)}
                className={`py-1.5 px-2 rounded-lg text-xs sm:text-sm font-extrabold cursor-pointer flex items-center justify-center gap-1.5 whitespace-nowrap transition ${
                  active ? 'sro-btn-gold shadow' : 'sro-btn text-amber-100/85'
                }`}
              >
                <span>{t.icon}</span>
                <span className="truncate">{t.label}</span>
              </button>
            );
          })}
        </div>

        {/* Optional slim status bar for exchange / error / claim feedback */}
        {statusBar && (
          <div
            className={`px-3 py-1 text-xs font-bold text-center shrink-0 border-b ${
              statusBar.ok
                ? 'bg-emerald-950/90 border-emerald-500/60 text-emerald-200'
                : 'bg-red-950/90 border-red-500/60 text-red-200'
            }`}
          >
            {statusBar.text}
          </div>
        )}

        {/* ==================== 3. FULL-WIDTH SINGLE-PAGE CONTENT AREA ==================== */}
        <div className="flex-1 overflow-y-auto p-2.5 sm:p-4 bg-[#120d09]">
          {/* PAGE A: DEDICATED GIFT BOX PAGE */}
          {page === 'giftbox' && (
            <div className="max-w-5xl mx-auto space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-[#5a4525]/70">
                <div className="flex items-center gap-2">
                  <h3 className="font-wuxia text-base sm:text-lg font-black text-amber-300">
                    🎁 HỘP QUÀ F10 ({giftCount} món chờ nhận)
                  </h3>
                  <span className="text-xs text-stone-300 bg-black/50 px-2 py-0.5 rounded border border-[#5a4525]">
                    Túi đồ: {safeInventory.length}/{player.inventoryCapacity}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={handleClaimNow}
                  disabled={giftCount === 0}
                  className={`px-4 py-2 rounded-lg text-xs sm:text-sm font-black ${
                    giftCount > 0 ? 'sro-btn-gold cursor-pointer' : 'sro-btn opacity-45 cursor-not-allowed'
                  }`}
                >
                  ✅ Nhận Tất Cả Vào Túi
                </button>
              </div>

              {giftCount === 0 ? (
                <div className="text-center text-sm text-stone-400 py-16 border border-dashed border-[#5a4525] rounded-xl">
                  Hộp Quà đang trống. Chọn một mục trên thanh tab để mua vật phẩm!
                </div>
              ) : (
                <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3">
                  {safeVipStorage.map((it) => (
                    <div
                      key={it.uid}
                      {...bindItemTooltip(it)}
                      className="sro-panel-light rounded-xl p-3 flex flex-col items-center justify-between gap-2.5 border border-amber-500/50 text-center"
                    >
                      <div className="w-16 h-16 rounded-xl sro-slot flex items-center justify-center text-4xl">
                        {it.icon}
                      </div>
                      <div
                        className="text-xs sm:text-sm font-extrabold leading-tight line-clamp-2 min-h-[2.25rem] flex items-center"
                        style={{ color: (RARITY_INFO[it.rarity] || RARITY_INFO.normal).color }}
                      >
                        {it.name} {it.plus ? `+${it.plus}` : ''} {it.quantity > 1 ? `×${it.quantity}` : ''}
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          const r = engine.claimVipStorageItem(it.uid);
                          flashStatus(r.ok, r.msg);
                        }}
                        className="sro-btn-gold w-full py-1.5 rounded-lg text-xs font-extrabold cursor-pointer"
                      >
                        Nhận Vào Túi
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* PAGE B: DEDICATED MAGIC POP PAGE */}
          {page === 'magic_pop' && (
            <ErrorBoundary scope="modal" title="Magic Pop (F10)" resetKey={page} onClose={() => switchPage('boosters')}>
              <div className="max-w-5xl mx-auto space-y-4">
                <div className="rounded-xl p-3.5 sm:p-4 border-2 border-amber-400/70 bg-gradient-to-b from-[#2b1724] via-[#1c1018] to-[#140d0a] space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="font-wuxia text-base sm:text-lg font-black text-amber-300">
                      🎴 MAGIC POP • Pity {player.magicPopPity || 0}/20
                    </div>
                    <div className="bg-black/60 border border-amber-400/70 px-3 py-1 rounded-lg text-xs font-bold text-amber-200">
                      🎴 Thẻ có sẵn: <b className="text-amber-300 text-sm">{popCardsInBag}</b>
                    </div>
                  </div>

                  <div className="h-3 bg-black/80 rounded-full border border-fuchsia-500/60 overflow-hidden">
                    <div
                      className="h-full bg-gradient-to-r from-fuchsia-600 via-amber-400 to-yellow-200 transition-all duration-300"
                      style={{ width: `${Math.min(100, ((player.magicPopPity || 0) / 20) * 100)}%` }}
                    />
                  </div>

                  <div className="grid grid-cols-3 gap-2.5">
                    {[0, 1, 2].map((idx) => (
                      <div
                        key={idx}
                        className={`h-24 sm:h-28 rounded-xl border-2 flex flex-col items-center justify-center transition-all duration-300 ${
                          spinning
                            ? 'bg-gradient-to-b from-amber-700 to-fuchsia-900 border-yellow-300 animate-pulse scale-95'
                            : popResult && idx === 1
                            ? popResult.isJackpot
                              ? 'bg-gradient-to-b from-amber-600 via-yellow-500/40 to-amber-900 border-yellow-200 shadow-[0_0_24px_rgba(251,191,36,0.9)] scale-105'
                              : 'bg-gradient-to-b from-sky-900/80 to-indigo-950 border-sky-300'
                            : 'bg-black/50 border-amber-600/50'
                        }`}
                      >
                        {spinning ? (
                          <div className="text-4xl animate-spin">✨</div>
                        ) : popResult && idx === 1 ? (
                          <div className="text-center px-2">
                            <div className="text-3xl">{popResult.items?.[0]?.icon || '🎁'}</div>
                            <div className="text-xs font-black text-amber-200 line-clamp-2">{popResult.label}</div>
                          </div>
                        ) : (
                          <div className="text-3xl">{idx === 1 ? '🎴' : '✨'}</div>
                        )}
                      </div>
                    ))}
                  </div>

                  <div className="flex justify-center">
                    <button
                      type="button"
                      disabled={spinning}
                      onClick={handleSpinMagicPop}
                      className="sro-btn-gold px-7 py-2.5 rounded-lg text-sm font-black cursor-pointer shadow-lg"
                    >
                      {spinning ? '✨ ĐANG LẬT THẺ...' : '🎴 QUAY NGAY (1 Thẻ)'}
                    </button>
                  </div>
                </div>

                {/* Magic Pop Card Packs — Strictly 4-element clean cards */}
                <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3">
                  {listings.map((l) => {
                    const q = l.allowQuantity ? qtys[l.id] || 1 : 1;
                    const total = l.priceSilk * q;
                    const canAfford = player.silk >= total;
                    const tipBind = bindItemTooltip(previewItemMap[l.id], l.priceSilk);
                    return (
                      <div
                        key={l.id}
                        data-f10-card="true"
                        {...tipBind}
                        className="sro-panel-light rounded-xl p-3 flex flex-col items-center justify-between gap-2 border border-[#6b532c]/85 hover:border-amber-400 transition text-center"
                      >
                        <div className="w-16 h-16 sm:w-20 sm:h-20 rounded-xl sro-slot flex items-center justify-center text-4xl sm:text-5xl">
                          {l.icon}
                        </div>
                        <div
                          className="font-extrabold text-xs sm:text-sm leading-tight line-clamp-2 min-h-[2.25rem] flex items-center justify-center px-1"
                          style={{ color: (RARITY_INFO[l.rarity] || RARITY_INFO.normal).color }}
                        >
                          {getShortName(l)}
                        </div>
                        <div className="flex items-center justify-center gap-2 w-full">
                          <span className="text-xs sm:text-sm font-black text-sky-300 whitespace-nowrap">
                            💎 {total.toLocaleString()}
                          </span>
                          {l.allowQuantity && (
                            <div className="flex items-center bg-black/55 rounded border border-[#5a4525] text-xs">
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setQtys((p) => ({ ...p, [l.id]: Math.max(1, (p[l.id] || 1) - 1) }));
                                }}
                                className="px-1.5 py-0.5 text-amber-200 cursor-pointer"
                              >
                                -
                              </button>
                              <span className="px-1.5 font-bold text-white">{q}</span>
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setQtys((p) => ({ ...p, [l.id]: Math.min(20, (p[l.id] || 1) + 1) }));
                                }}
                                className="px-1.5 py-0.5 text-amber-200 cursor-pointer"
                              >
                                +
                              </button>
                            </div>
                          )}
                        </div>
                        <button
                          type="button"
                          data-f10-buy="true"
                          onMouseDown={(e) => e.stopPropagation()}
                          onClick={(e) => {
                            e.stopPropagation();
                            handleBuy(l);
                          }}
                          disabled={!canAfford || buyingId === l.id}
                          className={`w-full py-1.5 rounded-lg text-xs sm:text-sm font-extrabold ${
                            canAfford && buyingId !== l.id
                              ? 'sro-btn-gold cursor-pointer'
                              : 'bg-stone-800 text-stone-500 border border-stone-700 cursor-not-allowed'
                          }`}
                        >
                          {buyingId === l.id ? '...' : 'Mua'}
                        </button>
                      </div>
                    );
                  })}
                </div>
              </div>
            </ErrorBoundary>
          )}

          {/* PAGE C: ALL 5 REGULAR SHOP TABS — FULL-SCREEN CLEAN 4-ELEMENT ITEM GRID */}
          {page !== 'giftbox' && page !== 'magic_pop' && (
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-2.5 sm:gap-3.5 max-w-[1720px] mx-auto">
              {listings.map((l) => {
                const q = l.allowQuantity ? qtys[l.id] || 1 : 1;
                const total = l.priceSilk * q;
                const canAfford = player.silk >= total;
                const tipItem = previewItemMap[l.id];
                const tipBind = bindItemTooltip(tipItem, l.priceSilk);
                return (
                  <div
                    key={l.id}
                    data-f10-card="true"
                    {...tipBind}
                    className="sro-panel-light rounded-xl p-2 sm:p-4 flex flex-col items-center justify-between gap-1.5 sm:gap-3 border border-[#6b532c]/85 hover:border-amber-400 transition text-center"
                  >
                    {/* 1. LARGE ICON */}
                    <div className="w-14 h-14 sm:w-20 sm:h-20 rounded-xl sro-slot flex items-center justify-center text-3xl sm:text-5xl shrink-0">
                      {l.icon}
                    </div>

                    {/* 2. SHORT NAME ONLY (Detailed description lives strictly in hover/tap tooltip!) */}
                    <div
                      className="font-extrabold text-xs sm:text-base leading-tight line-clamp-2 min-h-[1.8rem] sm:min-h-[2.6rem] flex items-center justify-center w-full px-1"
                      style={{ color: (RARITY_INFO[l.rarity] || RARITY_INFO.normal).color }}
                    >
                      {getShortName(l)}
                    </div>

                    {/* 3. PRICE (+ compact qty stepper if stackable) */}
                    <div className="flex items-center justify-center gap-1.5 sm:gap-2 w-full">
                      <span className="text-xs sm:text-sm font-black text-sky-300 whitespace-nowrap">
                        💎 {total.toLocaleString()} Silk
                      </span>
                      {l.allowQuantity && (
                        <div className="flex items-center bg-black/55 rounded border border-[#5a4525] text-xs shrink-0">
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setQtys((p) => ({ ...p, [l.id]: Math.max(1, (p[l.id] || 1) - 1) }));
                            }}
                            className="px-1.5 py-0.5 text-amber-200 cursor-pointer"
                          >
                            -
                          </button>
                          <span className="px-1.5 font-bold text-white">{q}</span>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setQtys((p) => ({ ...p, [l.id]: Math.min(20, (p[l.id] || 1) + 1) }));
                            }}
                            className="px-1.5 py-0.5 text-amber-200 cursor-pointer"
                          >
                            +
                          </button>
                        </div>
                      )}
                    </div>

                    {/* 4. PROMINENT SINGLE-CLICK BUY BUTTON */}
                    <button
                      type="button"
                      data-f10-buy="true"
                      onMouseDown={(e) => e.stopPropagation()}
                      onClick={(e) => {
                        e.stopPropagation();
                        handleBuy(l);
                      }}
                      disabled={!canAfford || buyingId === l.id}
                      className={`w-full py-1.5 sm:py-2 rounded-lg text-xs sm:text-sm font-extrabold tracking-wide ${
                        canAfford && buyingId !== l.id
                          ? 'sro-btn-gold cursor-pointer'
                          : 'bg-stone-800 text-stone-500 border border-stone-700 cursor-not-allowed'
                      }`}
                    >
                      {buyingId === l.id ? '...' : 'Mua'}
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* ==================== 4. UNMISSABLE CENTERED GIFT BOX NOTICE + INSTANT CLAIM BUTTON ==================== */}
        {giftNotice && (
          <div className="absolute inset-0 z-30 bg-black/70 flex items-center justify-center p-4">
            <div
              data-f10-gift-notice="true"
              className="sro-panel rounded-2xl max-w-md w-full p-5 sm:p-6 border-2 border-amber-400 shadow-[0_0_40px_rgba(251,191,36,0.55)] text-center space-y-4"
            >
              <div className="w-20 h-20 mx-auto rounded-2xl sro-slot flex items-center justify-center text-5xl border-2 border-amber-300">
                {giftNotice.icon}
              </div>
              <div className="space-y-1">
                <div className="font-wuxia text-base sm:text-lg font-black text-amber-300">
                  {giftNotice.source === 'magic_pop'
                    ? giftNotice.isJackpot
                      ? '🌟 NỔ HŨ MAGIC POP — ĐỒ ĐÃ VÀO HỘP QUÀ!'
                      : '🎴 TRÚNG QUÀ MAGIC POP!'
                    : '🎁 ĐỒ ĐÃ VÀO HỘP QUÀ — BẤM ĐỂ NHẬN!'}
                </div>
                <div className="text-sm font-bold text-amber-100">{giftNotice.itemName}</div>
                {giftNotice.source === 'magic_pop' && (
                  <div className="text-xs text-amber-200/80">Đồ đã vào Hộp Quà — bấm Nhận Ngay để đưa vào Túi!</div>
                )}
              </div>

              <div className="flex flex-col sm:flex-row gap-2 pt-1">
                <button
                  type="button"
                  data-f10-claim-now="true"
                  onClick={handleClaimNow}
                  className="sro-btn-gold flex-1 py-2.5 px-4 rounded-xl text-sm font-black cursor-pointer"
                >
                  ✅ Nhận Ngay ({giftCount})
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setGiftNotice(null);
                    switchPage('giftbox');
                  }}
                  className="sro-btn py-2.5 px-3 rounded-xl text-xs font-bold cursor-pointer"
                >
                  🎁 Mở Hộp Quà
                </button>
                <button
                  type="button"
                  onClick={() => setGiftNotice(null)}
                  className="sro-btn py-2.5 px-3 rounded-xl text-xs font-bold cursor-pointer"
                >
                  Mua tiếp
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
