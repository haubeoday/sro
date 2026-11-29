import React, { useState } from 'react';
import { PET_CATALOG } from '../data/pets';
import { GameEngine, HudSnapshot } from '../engine/GameEngine';
import { PetType } from '../types/game';

interface Props {
  engine: GameEngine;
  hud: HudSnapshot;
  onClose: () => void;
}

const PET_TABS: { type: PetType; label: string }[] = [
  { type: 'mount', label: '🐎 Thú Cưỡi (Mount)' },
  { type: 'transport', label: '🐪 Thú Thồ Hàng' },
  { type: 'grab', label: '🐒 Thú Nhặt Đồ (28 Ô)' },
  { type: 'attack', label: '🐺 Thú Chiến Đấu (Fellow)' },
];

export const PetModal: React.FC<Props> = ({ engine, hud, onClose }) => {
  const { player } = hud;
  const [tab, setTab] = useState<PetType>('mount');
  const [msg, setMsg] = useState('');

  const list = PET_CATALOG.filter((p) => p.type === tab);

  return (
    <div className="fixed inset-0 z-40 bg-black/75 flex items-center justify-center p-3">
      <div className="sro-panel rounded-xl max-w-4xl w-full max-h-[90vh] flex flex-col overflow-hidden">
        <div className="flex items-center justify-between px-4 py-3 border-b border-[#7a5d2e]">
          <div>
            <h2 className="text-lg font-extrabold text-amber-300">🐾 THÚ NUÔI & THÚ CƯỠI (P)</h2>
            <div className="text-xs text-amber-200/80">💰 Vàng: {player.gold.toLocaleString()}</div>
          </div>
          <button onClick={onClose} className="sro-btn px-3 py-1 rounded text-sm font-bold cursor-pointer">
            ✕ Đóng
          </button>
        </div>

        <div className="flex gap-1.5 px-4 pt-3 pb-2 border-b border-[#5a4525]/60 flex-wrap">
          {PET_TABS.map((t) => (
            <button
              key={t.type}
              onClick={() => setTab(t.type)}
              className={`px-3 py-1.5 rounded text-xs font-bold cursor-pointer ${tab === t.type ? 'sro-btn-gold' : 'sro-btn'}`}
            >
              {t.label}
            </button>
          ))}
        </div>

        <div className="p-4 overflow-y-auto grid grid-cols-1 md:grid-cols-2 gap-3 flex-1">
          {list.map((def) => {
            const owned = player.pets.find((p) => p.defId === def.id);
            return (
              <div key={def.id} className="sro-panel-light rounded-lg p-3 flex flex-col justify-between gap-2">
                <div>
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-sm" style={{ color: def.color === '#f8fafc' ? '#f8fafc' : '#fde68a' }}>
                      {def.name}
                    </span>
                    <span className="text-xs text-stone-400">Lv.{def.levelReq}+</span>
                  </div>
                  <p className="text-xs text-stone-300 mt-1">{def.description}</p>
                  <div className="text-[11px] text-amber-200/80 mt-1.5 space-y-0.5">
                    <div>HP: {def.hp.toLocaleString()} {def.speedBonus ? `• Tốc chạy: +${Math.round(def.speedBonus * 100)}%` : ''} {def.baseAtk ? `• Công cơ bản: ${def.baseAtk}` : ''}</div>
                    {def.skillName && <div className="text-sky-300">Kỹ năng thú: {def.skillName}</div>}
                  </div>

                  {owned && (
                    <div className="mt-2 bg-black/40 p-2 rounded text-[11px] text-emerald-300 space-y-0.5">
                      <div>Trạng thái: <b>{owned.active ? '🟢 ĐANG TRIỆU HỒI' : '⚪ Đang cất'}</b> • Cấp {owned.level}</div>
                      {owned.type === 'attack' && (
                        <div>HP: {Math.round(owned.hp)}/{owned.maxHp} • Độ no: {Math.round(owned.hunger)}%</div>
                      )}
                    </div>
                  )}
                </div>

                <div className="flex gap-2 pt-1">
                  {!owned ? (
                    def.price <= 0 ? (
                      <div className="flex-1 py-1.5 rounded text-xs font-bold text-center bg-amber-950/60 border border-amber-500/70 text-amber-300">
                        💎 Thú Độc Quyền — Mua tại Siêu Thị F10
                      </div>
                    ) : (
                      <button
                        onClick={() => {
                          const r = engine.buyPet(def.id);
                          setMsg(r.msg);
                        }}
                        className="sro-btn-gold flex-1 py-1.5 rounded text-xs font-bold cursor-pointer"
                      >
                        💰 Mua ({def.price.toLocaleString()} Vàng)
                      </button>
                    )
                  ) : (
                    <>
                      <button
                        onClick={() => engine.togglePetActive(def.id)}
                        className={`flex-1 py-1.5 rounded text-xs font-bold cursor-pointer ${owned.active ? 'sro-btn' : 'sro-btn-gold'}`}
                      >
                        {owned.active ? 'Cất Thú' : '✨ Triệu Hồi / Cưỡi'}
                      </button>
                      {owned.type === 'attack' && (
                        <button
                          onClick={() => engine.useItemByTemplate('pet_food')}
                          className="sro-btn px-2.5 py-1.5 rounded text-xs font-bold cursor-pointer"
                        >
                          🍖 Cho Ăn
                        </button>
                      )}
                    </>
                  )}
                </div>
              </div>
            );
          })}
        </div>

        {msg && <div className="px-4 py-2 text-center text-xs font-bold text-amber-300 border-t border-[#5a4525]">{msg}</div>}
      </div>
    </div>
  );
};
