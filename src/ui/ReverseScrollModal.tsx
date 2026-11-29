import React, { useState } from 'react';
import { GameEngine, HudSnapshot } from '../engine/GameEngine';

interface ReverseProps {
  engine: GameEngine;
  hud: HudSnapshot;
  onClose: () => void;
}

export const ReverseScrollModal: React.FC<ReverseProps> = ({ engine, hud, onClose }) => {
  const { player, zone } = hud;
  const [wpName, setWpName] = useState('');
  const [msg, setMsg] = useState('');
  const reverseCount = player.inventory
    .filter((i) => i.templateId === 'vip_reverse_scroll')
    .reduce((s, i) => s + i.quantity, 0);

  const handleGo = (mode: 'death' | 'recall' | 'waypoint', idx?: number) => {
    const res = engine.useReverseScrollTo(mode, idx);
    if (res.ok) {
      onClose();
    } else {
      setMsg(res.msg);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-3">
      <div className="sro-panel rounded-xl max-w-lg w-full overflow-hidden border-2 border-fuchsia-400/80">
        <div className="px-4 py-3 border-b border-fuchsia-700/50 bg-[#1e1024] flex items-center justify-between">
          <div>
            <h2 className="font-wuxia text-base font-black text-fuchsia-300">
              🌀 GIẤY DỊCH CHUYỂN NGƯỢC — REVERSE RETURN SCROLL
            </h2>
            <div className="text-[11px] text-fuchsia-100/75">
              Dịch chuyển 0 giây tức thì! Còn lại: <b className="text-amber-300">{reverseCount}</b> cuộn
            </div>
          </div>
          <button onClick={onClose} className="sro-btn px-3 py-1 rounded text-xs font-bold cursor-pointer">
            ✕ Đóng
          </button>
        </div>

        <div className="p-4 space-y-3 text-xs">
          {/* 1. Last Death Point */}
          <div className="sro-panel-light rounded-lg p-3 flex items-center justify-between gap-2">
            <div>
              <div className="font-bold text-red-300">💀 1. Trở Về Nơi Vừa Tử Trận (Last Death)</div>
              <div className="text-[11px] text-stone-300">
                {player.lastDeathPos
                  ? `${player.lastDeathPos.zoneName} (${Math.round(player.lastDeathPos.x)}, ${Math.round(player.lastDeathPos.y)})`
                  : 'Chưa có tọa độ tử trận nào.'}
              </div>
            </div>
            <button
              disabled={!player.lastDeathPos || reverseCount < 1}
              onClick={() => handleGo('death')}
              className={`px-3 py-1.5 rounded font-bold cursor-pointer ${
                player.lastDeathPos && reverseCount > 0 ? 'sro-btn-gold' : 'sro-btn opacity-40 cursor-not-allowed'
              }`}
            >
              Dịch Chuyển
            </button>
          </div>

          {/* 2. Last Recall Point */}
          <div className="sro-panel-light rounded-lg p-3 flex items-center justify-between gap-2">
            <div>
              <div className="font-bold text-sky-300">📜 2. Trở Về Nơi Dùng Giấy Về Thành (Last Recall)</div>
              <div className="text-[11px] text-stone-300">
                {player.lastRecallPos
                  ? `${player.lastRecallPos.zoneName} (${Math.round(player.lastRecallPos.x)}, ${Math.round(player.lastRecallPos.y)})`
                  : 'Chưa dùng Giấy Về Thành ngoài bãi quái.'}
              </div>
            </div>
            <button
              disabled={!player.lastRecallPos || reverseCount < 1}
              onClick={() => handleGo('recall')}
              className={`px-3 py-1.5 rounded font-bold cursor-pointer ${
                player.lastRecallPos && reverseCount > 0 ? 'sro-btn-gold' : 'sro-btn opacity-40 cursor-not-allowed'
              }`}
            >
              Dịch Chuyển
            </button>
          </div>

          {/* 3. Custom 5 Waypoints */}
          <div className="sro-panel-light rounded-lg p-3 space-y-2">
            <div className="font-bold text-amber-300">
              📍 3. Điểm Đánh Dấu Tùy Chọn ({player.customWaypoints.length}/5)
            </div>
            <div className="flex gap-1.5">
              <input
                value={wpName}
                onChange={(e) => setWpName(e.target.value)}
                placeholder={`Tên tọa độ tại ${zone.shortName}...`}
                className="flex-1 bg-black/60 border border-[#6c5228] rounded px-2.5 py-1.5 text-amber-100"
              />
              <button
                onClick={() => {
                  const r = engine.saveCustomWaypoint(wpName);
                  setMsg(r.msg);
                  if (r.ok) setWpName('');
                }}
                className="sro-btn-gold px-3 py-1.5 rounded font-bold cursor-pointer shrink-0"
              >
                + Lưu Vị Trí Này
              </button>
            </div>

            <div className="space-y-1.5 max-h-44 overflow-y-auto">
              {player.customWaypoints.length === 0 && (
                <div className="text-[11px] text-stone-400 italic">Chưa lưu tọa độ bãi train / bãi Boss nào.</div>
              )}
              {player.customWaypoints.map((wp, idx) => (
                <div key={`${wp.name}_${idx}`} className="bg-black/45 p-2 rounded flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <div className="font-bold text-amber-200 truncate">{wp.name}</div>
                    <div className="text-[10px] text-stone-400">
                      {wp.zoneName} ({wp.x}, {wp.y})
                    </div>
                  </div>
                  <div className="flex gap-1 shrink-0">
                    <button
                      disabled={reverseCount < 1}
                      onClick={() => handleGo('waypoint', idx)}
                      className="sro-btn-gold px-2.5 py-1 rounded text-[11px] font-bold cursor-pointer"
                    >
                      Bay Tới
                    </button>
                    <button
                      onClick={() => engine.deleteCustomWaypoint(idx)}
                      className="bg-red-950/90 border border-red-600 text-red-200 px-2 py-1 rounded text-[11px] cursor-pointer"
                    >
                      Xóa
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {msg && <div className="text-center text-amber-300 font-bold">{msg}</div>}
        </div>
      </div>
    </div>
  );
};

interface ResurrectProps {
  engine: GameEngine;
  hud: HudSnapshot;
}

export const ResurrectModal: React.FC<ResurrectProps> = ({ engine, hud }) => {
  const scrollCount = hud.player.inventory
    .filter((i) => i.templateId === 'vip_resurrect_scroll')
    .reduce((s, i) => s + i.quantity, 0);

  return (
    <div className="fixed inset-0 z-50 bg-black/85 flex items-center justify-center p-3">
      <div className="sro-panel rounded-xl max-w-md w-full p-5 border-2 border-amber-400 text-center space-y-4">
        <div className="text-4xl">🪽</div>
        <h2 className="font-wuxia text-xl font-black text-red-400">BẠN ĐÃ TỬ TRẬN!</h2>
        <p className="text-xs text-amber-100/90 leading-relaxed">
          Bạn đang mang theo <b className="text-amber-300">{scrollCount} Giấy Hồi Sinh Tại Chỗ (Instant Resurrect Scroll)</b>!
          <br />
          Bạn muốn hồi sinh ngay lập tức với <b>100% HP & MP</b> tại đây, hay trở về thành?
        </p>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1">
          <button
            onClick={() => engine.confirmInstantResurrect()}
            className="sro-btn-gold py-2.5 px-3 rounded-lg text-xs font-black cursor-pointer"
          >
            🪽 Hồi Sinh Tại Chỗ (100% HP/MP)
          </button>
          <button
            onClick={() => engine.declineResurrectToTown()}
            className="sro-btn py-2.5 px-3 rounded-lg text-xs font-bold cursor-pointer"
          >
            📜 Trở Về Thành
          </button>
        </div>
      </div>
    </div>
  );
};
