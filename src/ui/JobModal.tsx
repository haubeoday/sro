import React, { useState } from 'react';
import { JOB_LABELS, TRADE_STAR_CONFIGS, getJobRankTitle } from '../data/jobsAndTrade';
import { generateEquipmentItem, getDegreeForLevel } from '../data/itemsAndEquipment';
import { GameEngine, HudSnapshot } from '../engine/GameEngine';
import { addItemToInventory } from '../systems/AlchemySystem';
import { JobType } from '../types/game';

interface Props {
  engine: GameEngine;
  hud: HudSnapshot;
  onClose: () => void;
}

export const JobModal: React.FC<Props> = ({ engine, hud, onClose }) => {
  const { player, caravan } = hud;
  const [origin, setOrigin] = useState('T1');
  const [dest, setDest] = useState('T2');
  const [stars, setStars] = useState(2);
  const [hunters, setHunters] = useState(2);
  const [msg, setMsg] = useState('');

  const curJobInfo = JOB_LABELS[player.job];

  const exchangeMedalSuit = () => {
    if (player.hunterMedals < 15) {
      setMsg('Cần 15 Huy Chương Bảo Tiêu để đổi Áo Nghề Cao Cấp (SOS)!');
      return;
    }
    engine.player.hunterMedals -= 15;
    const suit = generateEquipmentItem({
      degree: Math.max(4, getDegreeForLevel(player.level)),
      slot: 'job_suit',
      rarity: 'sos',
      customName: 'Chiến Bào Bảo Tiêu Hoàng Kim [SOS]',
    });
    addItemToInventory(engine.player, suit);
    setMsg('Đổi thành công [Chiến Bào Bảo Tiêu Hoàng Kim [SOS]]!');
    engine.emitHud();
  };

  return (
    <div className="fixed inset-0 z-40 bg-black/75 flex items-center justify-center p-3">
      <div className="sro-panel rounded-xl max-w-4xl w-full max-h-[90vh] flex flex-col overflow-hidden">
        <div className="flex items-center justify-between px-4 py-3 border-b border-[#7a5d2e]">
          <h2 className="text-lg font-extrabold text-amber-300">🐪 HỆ THỐNG 3 NGHỀ NGHIỆP (TRADER • HUNTER • THIEF — J)</h2>
          <button onClick={onClose} className="sro-btn px-3 py-1 rounded text-sm font-bold cursor-pointer">
            ✕ Đóng
          </button>
        </div>

        <div className="p-4 overflow-y-auto space-y-4">
          {/* Job Status & Switch */}
          <div className="sro-panel-light rounded-lg p-3 flex flex-col md:flex-row md:items-center justify-between gap-3">
            <div>
              <div className="text-sm font-extrabold" style={{ color: curJobInfo.color }}>
                {curJobInfo.icon} Nghề hiện tại: {curJobInfo.name} — {getJobRankTitle(player.job, player.jobLevel)}
              </div>
              <div className="text-xs text-stone-300">
                Job EXP: {player.jobExp}/{player.jobExpToNext} • Huy Chương Bảo Tiêu: <b className="text-sky-300">{player.hunterMedals}</b> • Yêu cầu mở khóa: Lv.20
              </div>
            </div>
            <div className="flex gap-1.5 flex-wrap">
              {(['trader', 'hunter', 'thief'] as JobType[]).map((j) => (
                <button
                  key={j}
                  onClick={() => {
                    const r = engine.handleJoinJob(j);
                    setMsg(r.msg);
                  }}
                  className={`px-2.5 py-1.5 rounded text-xs font-bold cursor-pointer ${player.job === j ? 'sro-btn-gold' : 'sro-btn'}`}
                >
                  {JOB_LABELS[j].icon} Gia nhập {j === 'trader' ? 'Thương Nhân' : j === 'hunter' ? 'Bảo Tiêu' : 'Đạo Tặc'}
                </button>
              ))}
            </div>
          </div>

          {caravan && !caravan.completed && !caravan.failed && (
            <div className="p-3 rounded-lg bg-amber-950/70 border border-amber-400 text-xs text-amber-100">
              🚚 Đang có chuyến hàng <b>{caravan.stars}★</b> hướng về <b>{caravan.destTownId}</b>! HP Thú thồ: {Math.round(caravan.hp)}/{caravan.maxHp}. Hãy hộ tống an toàn tới đích!
            </div>
          )}

          {/* 3 Job Action Cards */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            {/* Trader */}
            <div className="sro-panel-light rounded-lg p-3 space-y-2.5">
              <div className="font-extrabold text-amber-300 text-sm">🐪 Đi Buôn (Trader 1★–5★)</div>
              <p className="text-[11px] text-stone-300">Mua đặc sản giao liên thành, lãi 200%–500% Vàng! Có thể thuê 1–3 Bảo Tiêu AI hộ tống.</p>
              <div className="grid grid-cols-2 gap-1.5 text-xs">
                <select value={origin} onChange={(e) => setOrigin(e.target.value)} className="bg-black/60 border border-[#6c5228] rounded p-1">
                  <option value="T1">Từ: Trường An</option>
                  <option value="T2">Từ: Đôn Hoàng</option>
                  <option value="T3">Từ: Hòa Điền</option>
                </select>
                <select value={dest} onChange={(e) => setDest(e.target.value)} className="bg-black/60 border border-[#6c5228] rounded p-1">
                  <option value="T2">Đến: Đôn Hoàng</option>
                  <option value="T3">Đến: Hòa Điền</option>
                  <option value="T4">Đến: Taklamakan</option>
                  <option value="T1">Đến: Trường An</option>
                </select>
              </div>
              <div className="text-xs space-y-1">
                <label className="block">Mức sao: <b>{TRADE_STAR_CONFIGS[stars - 1]?.label}</b></label>
                <input type="range" min={1} max={5} value={stars} onChange={(e) => setStars(Number(e.target.value))} className="w-full" />
                <label className="block">Thuê Bảo Tiêu AI: <b>{hunters} người</b></label>
                <input type="range" min={0} max={3} value={hunters} onChange={(e) => setHunters(Number(e.target.value))} className="w-full" />
              </div>
              <button
                onClick={() => {
                  const r = engine.launchTraderCaravan(origin, dest, stars, hunters);
                  setMsg(r.msg);
                  if (r.ok) onClose();
                }}
                className="sro-btn-gold w-full py-2 rounded text-xs font-bold cursor-pointer"
              >
                🐪 Khởi Hành Chuyến Buôn
              </button>
            </div>

            {/* Hunter */}
            <div className="sro-panel-light rounded-lg p-3 space-y-2.5 flex flex-col justify-between">
              <div className="space-y-2">
                <div className="font-extrabold text-sky-300 text-sm">🛡️ Bảo Tiêu Hộ Tống (Hunter)</div>
                <p className="text-[11px] text-stone-300">
                  Nhận hợp đồng hộ tống đoàn Thương Nhân AI giữa các thành, diệt Đạo Tặc AI nhận Vàng, Job EXP & Huy Chương Bảo Tiêu!
                </p>
                <div className="text-xs text-sky-200">Huy Chương hiện có: <b>{player.hunterMedals}</b></div>
              </div>
              <div className="space-y-2">
                <button
                  onClick={() => {
                    const r = engine.launchHunterEscort(origin, dest === origin ? 'T2' : dest, stars);
                    setMsg(r.msg);
                    if (r.ok) onClose();
                  }}
                  className="sro-btn-gold w-full py-2 rounded text-xs font-bold cursor-pointer"
                >
                  🛡️ Nhận Hợp Đồng Hộ Tống ({stars}★)
                </button>
                <button onClick={exchangeMedalSuit} className="sro-btn w-full py-1.5 rounded text-xs font-bold cursor-pointer">
                  🏅 Đổi Áo Nghề SOS (15 Huy Chương)
                </button>
              </div>
            </div>

            {/* Thief */}
            <div className="sro-panel-light rounded-lg p-3 space-y-2.5 flex flex-col justify-between">
              <div className="space-y-2">
                <div className="font-extrabold text-red-400 text-sm">🗡️ Đạo Tặc Cướp Hàng (Thief)</div>
                <p className="text-[11px] text-stone-300">
                  Phục kích đoàn Thương Nhân AI trên đường thương lộ, hạ Bảo Tiêu AI rồi áp giải chiến lợi phẩm chạy về Hang Ổ Đạo Tặc (THIEF) bán lấy siêu lợi nhuận!
                </p>
              </div>
              <button
                onClick={() => {
                  const r = engine.launchThiefRaid(stars);
                  setMsg(r.msg);
                  if (r.ok) onClose();
                }}
                className="bg-red-900/90 hover:bg-red-800 border border-red-400 text-red-100 w-full py-2 rounded text-xs font-bold cursor-pointer"
              >
                🗡️ Phục Kích Đoàn Hàng ({stars}★)
              </button>
            </div>
          </div>

          {msg && <div className="text-center text-xs font-bold text-amber-300 bg-black/50 p-2 rounded">{msg}</div>}
        </div>
      </div>
    </div>
  );
};
