import React, { useEffect, useRef, useState } from 'react';
import { getWeaponGlowStyle } from '../data/alchemyConfig';
import { RARITY_INFO, getElixirTargetForSlot } from '../data/itemsAndEquipment';
import { audioSys } from '../engine/AudioSynthesizer';
import { GameEngine, HudSnapshot } from '../engine/GameEngine';
import {
  applyMagicOrAttrStone,
  getEnhancePreview,
  performEnhance,
} from '../systems/AlchemySystem';
import { ItemInstance } from '../types/game';
import { bindItemTooltip } from './GameTooltip';

interface Props {
  engine: GameEngine;
  hud: HudSnapshot;
  onClose: () => void;
}

export const AlchemyModal: React.FC<Props> = ({ engine, hud, onClose }) => {
  const { player } = hud;
  const [tab, setTab] = useState<'enhance' | 'stones'>('enhance');
  const [selectedUid, setSelectedUid] = useState<string>('');
  const [usePowder, setUsePowder] = useState(true);
  const [useVipPowder, setUseVipPowder] = useState(false);
  const [forging, setForging] = useState(false);
  const [forgeProgress, setForgeProgress] = useState(0);
  const [resultMsg, setResultMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const forgeRafRef = useRef<number>(0);
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      if (forgeRafRef.current) cancelAnimationFrame(forgeRafRef.current);
    };
  }, []);

  const allEquips: ItemInstance[] = [
    ...Object.values(player.equipment).filter((e): e is ItemInstance => !!e),
    ...player.inventory.filter((i) => i.category === 'equipment'),
  ];
  const selectedItem = allEquips.find((e) => e.uid === selectedUid) || allEquips[0] || null;
  const isDevil = selectedItem?.slot === 'devil_spirit';
  const preview = selectedItem ? getEnhancePreview(player, selectedItem, usePowder, useVipPowder) : null;

  const countTpl = (id: string) => player.inventory.filter((i) => i.templateId === id).reduce((s, i) => s + i.quantity, 0);
  const neededElixirId = isDevil
    ? 'vip_devil_stone'
    : selectedItem
    ? `elixir_${getElixirTargetForSlot(selectedItem.slot)}`
    : 'elixir_weapon';

  const runForgeAnimation = (advElixirId: string | null) => {
    if (!selectedItem || forging) return;
    setForging(true);
    setResultMsg(null);
    setForgeProgress(0);
    audioSys.play('alchemy_forge');

    const start = performance.now();
    const duration = 1800; // 1.8s authentic SRO alchemy bar
    const step = (now: number) => {
      if (!mountedRef.current) return;
      const pct = Math.min(100, ((now - start) / duration) * 100);
      setForgeProgress(pct);
      if (pct < 100) {
        forgeRafRef.current = requestAnimationFrame(step);
      } else {
        forgeRafRef.current = 0;
        const res = performEnhance(engine.player, selectedItem.uid, usePowder, advElixirId, useVipPowder);
        setForging(false);
        setForgeProgress(0);
        setResultMsg({ ok: res.success, text: res.message });
        audioSys.play(res.success ? 'alchemy_success' : 'alchemy_fail');
        engine.addLog(res.message, res.success ? 'rare' : 'alchemy');
        if (res.success) engine.vfx.spawnBurst(engine.player.x, engine.player.y, '#fbbf24', 32, 210);
        else engine.vfx.spawnBurst(engine.player.x, engine.player.y, '#9ca3af', 18, 120);
        engine.saveNow();
        engine.emitHud();
      }
    };
    forgeRafRef.current = requestAnimationFrame(step);
  };

  const applyStone = (stoneTplId: string) => {
    if (!selectedItem) return;
    const res = applyMagicOrAttrStone(engine.player, selectedItem.uid, stoneTplId);
    setResultMsg({ ok: res.success, text: res.message });
    audioSys.play(res.success ? 'alchemy_success' : 'alchemy_fail');
    engine.addLog(res.message, 'alchemy');
    engine.saveNow();
    engine.emitHud();
  };

  const stonesInBag = player.inventory.filter((i) => i.category === 'magic_stone' || i.category === 'attr_stone');
  const glowStyle = selectedItem ? getWeaponGlowStyle(selectedItem.plus || 0) : null;

  return (
    <div className="fixed inset-0 z-40 bg-black/80 flex items-center justify-center p-3">
      <div className="sro-panel rounded-xl max-w-5xl w-full max-h-[90vh] flex flex-col overflow-hidden">
        <div className="flex items-center justify-between px-4 py-3 border-b border-[#7a5d2e]">
          <h2 className="text-lg font-extrabold text-amber-300">⚗️ GIẢ KIM THUẬT — ĐẬP ĐỒ & ÉP ĐÁ (Y)</h2>
          <button onClick={onClose} className="sro-btn px-3 py-1 rounded text-sm font-bold cursor-pointer">
            ✕ Đóng
          </button>
        </div>

        <div className="flex gap-2 px-4 pt-3 pb-2 border-b border-[#5a4525]/60 flex-wrap">
          <button onClick={() => setTab('enhance')} className={`px-3 py-1.5 rounded text-xs font-bold cursor-pointer ${tab === 'enhance' ? 'sro-btn-gold' : 'sro-btn'}`}>
            🔥 Cường Hóa (+0 → +15)
          </button>
          <button onClick={() => setTab('stones')} className={`px-3 py-1.5 rounded text-xs font-bold cursor-pointer ${tab === 'stones' ? 'sro-btn-gold' : 'sro-btn'}`}>
            💎 Ép Đá Giả Kim & Thuộc Tính
          </button>
        </div>

        <div className="p-4 overflow-y-auto grid grid-cols-1 lg:grid-cols-3 gap-4 flex-1">
          {/* Left: Equipment Picker */}
          <div className="sro-panel-light rounded-lg p-3 space-y-2 max-h-[60vh] overflow-y-auto">
            <div className="text-xs font-bold text-amber-300">Chọn Trang Bị (Đang mặc & Trong túi):</div>
            {allEquips.map((eq) => (
              <button
                key={eq.uid}
                {...bindItemTooltip(eq)}
                onClick={() => setSelectedUid(eq.uid)}
                className={`w-full text-left p-2 rounded border text-xs cursor-pointer flex items-center justify-between ${
                  selectedItem?.uid === eq.uid ? 'bg-amber-950/80 border-amber-400' : 'bg-black/40 border-[#4e3b20]'
                }`}
              >
                <div className="truncate">
                  <span style={{ color: (RARITY_INFO[eq.rarity] || RARITY_INFO.normal).color }} className="font-bold">
                    {eq.icon} {eq.name}
                  </span>
                  <div className="text-[10px] text-stone-400">
                    D{eq.degree} • Trắng {eq.whitePercent || 60}%{' '}
                    {eq.blueStats?.astral ? `• Astral(${eq.blueStats.astral})` : ''}{' '}
                    {eq.blueStats?.immortal ? `• Immortal(${eq.blueStats.immortal})` : ''}
                  </div>
                </div>
                <span className="font-black text-amber-300 text-sm shrink-0">+{eq.plus || 0}</span>
              </button>
            ))}
          </div>

          {/* Right: Active Alchemy Workbench */}
          <div className="lg:col-span-2 space-y-3">
            {tab === 'enhance' && selectedItem && preview && (
              <div className="sro-panel-light rounded-lg p-4 space-y-4">
                <div className="flex items-center justify-between border-b border-[#5a4525] pb-3">
                  <div>
                    <div className="text-base font-extrabold" style={{ color: (RARITY_INFO[selectedItem.rarity] || RARITY_INFO.normal).color }}>
                      {selectedItem.icon} {selectedItem.name} <span className="text-amber-300">+{selectedItem.plus || 0}</span>
                    </div>
                    <div className="text-xs text-stone-300 mt-0.5">
                      Hào quang vũ khí hiện tại:{' '}
                      <b style={{ color: glowStyle?.primaryColor || '#9ca3af' }}>
                        {glowStyle ? glowStyle.label : 'Chưa phát sáng (cần +3 trở lên)'}
                      </b>
                    </div>
                  </div>
                  <div className="text-right text-xs">
                    <div>Tỉ lệ thành công: <b className="text-emerald-400 text-base">{preview.chance}%</b></div>
                    <div className="text-[11px] text-red-400">
                      Nguy cơ vỡ đồ: {preview.destroyRisk}% {preview.immortalSafe ? '(Đá Bất Tử bảo vệ!)' : ''}
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-xs">
                  <div className="bg-black/40 p-2.5 rounded border border-[#5a4525]">
                    <div>{isDevil ? '😈 Nguyên liệu:' : '⚗️ Dược cần dùng:'} <b>{isDevil ? 'Đá Devil Spirit' : neededElixirId}</b></div>
                    <div className="text-amber-300">Đang có: {countTpl(neededElixirId)} {isDevil ? 'viên' : 'bình'}</div>
                  </div>
                  <label className="bg-black/40 p-2.5 rounded border border-[#5a4525] flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={usePowder && !useVipPowder}
                      onChange={(e) => {
                        setUsePowder(e.target.checked);
                        if (e.target.checked) setUseVipPowder(false);
                      }}
                    />
                    <div>
                      <div className="font-bold text-amber-200">✨ Bột Thường (+12%)</div>
                      <div className="text-[10px] text-stone-400">Có: {countTpl('lucky_powder')} gói</div>
                    </div>
                  </label>
                  <label className="bg-amber-950/40 p-2.5 rounded border border-amber-400/70 flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={useVipPowder}
                      onChange={(e) => {
                        setUseVipPowder(e.target.checked);
                        if (e.target.checked) setUsePowder(false);
                      }}
                    />
                    <div>
                      <div className="font-bold text-yellow-300">🌟 Bột Hoàng Kim (+15% VIP)</div>
                      <div className="text-[10px] text-amber-200/80">Có: {countTpl('vip_lucky_powder')} gói (F10)</div>
                    </div>
                  </label>
                </div>

                <div className="text-[11px] text-amber-100/80 bg-black/30 p-2.5 rounded space-y-0.5">
                  <div>• <b>Đá Tinh Tú (Astral):</b> {selectedItem.blueStats?.astral || 0} lần — Thất bại từ +4+ chỉ rớt về +4 thay vì +0.</div>
                  <div>• <b>Đá Bất Tử (Immortal):</b> {selectedItem.blueStats?.immortal || 0} lần — Bảo vệ không bị vỡ đồ khi đập +5+.</div>
                </div>

                {/* Forge Progress Bar */}
                {forging && (
                  <div className="space-y-1">
                    <div className="text-xs text-center text-amber-300 font-bold animate-pulse">
                      🔨 Đang luyện kim... ({Math.round(forgeProgress)}%)
                    </div>
                    <div className="h-4 bg-black rounded-full border border-amber-500 overflow-hidden">
                      <div
                        className="h-full bg-gradient-to-r from-orange-600 via-amber-400 to-yellow-200"
                        style={{ width: `${forgeProgress}%` }}
                      />
                    </div>
                  </div>
                )}

                <div className="flex flex-wrap gap-2">
                  <button
                    disabled={forging || !preview.canEnhance || countTpl(neededElixirId) < 1}
                    onClick={() => runForgeAnimation(null)}
                    className="sro-btn-gold flex-1 py-2.5 rounded-lg font-extrabold text-sm cursor-pointer"
                  >
                    ⚒️ CƯỜNG HÓA LÊN +{(selectedItem.plus || 0) + 1}
                  </button>
                  {countTpl('adv_elixir_a') > 0 && !selectedItem.advElixirUsed && (
                    <button
                      disabled={forging}
                      onClick={() => runForgeAnimation('adv_elixir_a')}
                      className="sro-btn px-3 py-2.5 rounded-lg text-xs font-bold cursor-pointer border-sky-400 text-sky-200"
                    >
                      🌟 Dược Bậc A (+1 Cố Định)
                    </button>
                  )}
                  {countTpl('adv_elixir_b') > 0 && !selectedItem.advElixirUsed && (
                    <button
                      disabled={forging}
                      onClick={() => runForgeAnimation('adv_elixir_b')}
                      className="sro-btn px-3 py-2.5 rounded-lg text-xs font-bold cursor-pointer border-amber-400 text-amber-200"
                    >
                      ☀️ Dược Bậc B (+2 Cố Định)
                    </button>
                  )}
                </div>
              </div>
            )}

            {tab === 'stones' && selectedItem && (
              <div className="sro-panel-light rounded-lg p-4 space-y-3">
                <div className="text-sm font-bold text-amber-200">
                  Ép Đá lên: {selectedItem.icon} {selectedItem.name} (+{selectedItem.plus || 0}) — Chỉ số trắng: {selectedItem.whitePercent || 60}%
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {stonesInBag.length === 0 && (
                    <div className="col-span-2 text-xs text-stone-400 italic">
                      Chưa có Đá Giả Kim trong túi — đánh Quái / Giant / Boss Unique sẽ rớt thẳng Đá Giả Kim hoàn chỉnh (STR, INT, HP, MP, Lucky, Steady, Astral, Immortal, Thuộc Tính) để ép ngay!
                    </div>
                  )}
                  {stonesInBag.map((st) => (
                    <div key={st.uid} {...bindItemTooltip(st)} className="bg-black/40 p-2.5 rounded border border-[#5a4525] flex items-center justify-between gap-2">
                      <div className="text-xs">
                        <div className="font-bold text-sky-300">{st.icon} {st.name} (×{st.quantity})</div>
                        <div className="text-[10px] text-stone-400">{st.description}</div>
                      </div>
                      <button onClick={() => applyStone(st.templateId)} className="sro-btn-gold px-2.5 py-1 rounded text-xs font-bold cursor-pointer">
                        Ép
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {resultMsg && (
              <div
                className={`p-3 rounded-lg border text-sm font-bold text-center ${
                  resultMsg.ok
                    ? 'bg-emerald-950/80 border-emerald-400 text-emerald-200'
                    : 'bg-red-950/80 border-red-500 text-red-200'
                }`}
              >
                {resultMsg.ok ? '🎉 ' : '💨 '}
                {resultMsg.text}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
