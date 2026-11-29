import React, { useEffect, useState } from 'react';
import { ARENA_MODES, FGW_DUNGEONS, FORTRESS_LIST } from '../data/dungeons';
import { FGW_TALISMAN_NAMES, createConsumable, generateEquipmentItem, getDegreeForLevel } from '../data/itemsAndEquipment';
import { formatRespawnDuration } from '../data/monstersAndBosses';
import { GameEngine, HudSnapshot } from '../engine/GameEngine';
import { addItemToInventory } from '../systems/AlchemySystem';
import { computeAvailableFortressTax } from '../systems/FortressWarSystem';

interface Props {
  engine: GameEngine;
  hud: HudSnapshot;
  onClose: () => void;
}

export const EndgameModal: React.FC<Props> = ({ engine, hud, onClose }) => {
  const { player, uniqueStatuses } = hud;
  const [tab, setTab] = useState<'boss' | 'fgw' | 'arena' | 'fortress'>('boss');
  const [guildInput, setGuildInput] = useState(player.fortress.guildName || 'Thiên Long Bang');
  const [msg, setMsg] = useState('');
  const [nowMs, setNowMs] = useState(() => Date.now());

  useEffect(() => {
    if (tab !== 'boss') return;
    setNowMs(Date.now());
    const id = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, [tab]);

  const availableTax = computeAvailableFortressTax(player);

  const buyArenaItem = (cost: number, kind: 'som_weapon' | 'adv_b') => {
    if (player.arenaCoins < cost) {
      setMsg(`Cần ${cost} Xu Đấu Trường!`);
      return;
    }
    engine.player.arenaCoins -= cost;
    if (kind === 'som_weapon') {
      const wt = player.equipment.weapon?.weaponType || 'blade';
      addItemToInventory(
        engine.player,
        generateEquipmentItem({ degree: getDegreeForLevel(player.level), slot: 'weapon', weaponType: wt, rarity: 'som' })
      );
      setMsg('Đổi thành công Vũ Khí Ấn Nguyệt Quang (SOM)!');
    } else {
      addItemToInventory(engine.player, createConsumable('adv_elixir_b', 1));
      setMsg('Đổi thành công Dược Nâng Cao Bậc B (+2 Cố Định)!');
    }
    engine.emitHud();
  };

  return (
    <div className="fixed inset-0 z-40 bg-black/80 flex items-center justify-center p-3">
      <div className="sro-panel rounded-xl max-w-5xl w-full max-h-[90vh] flex flex-col overflow-hidden">
        <div className="flex items-center justify-between px-4 py-3 border-b border-[#7a5d2e]">
          <h2 className="text-lg font-extrabold text-amber-300">👑 BOSS RADAR & HOẠT ĐỘNG ENDGAME OFFLINE</h2>
          <button onClick={onClose} className="sro-btn px-3 py-1 rounded text-sm font-bold cursor-pointer">
            ✕ Đóng
          </button>
        </div>

        <div className="flex gap-1.5 px-4 pt-3 pb-2 border-b border-[#5a4525]/60 flex-wrap">
          {[
            { id: 'boss', label: '💀 Boss Unique Radar (10 Boss)' },
            { id: 'fgw', label: '🌀 Thế Giới Lãng Quên (FGW 1★–4★)' },
            { id: 'arena', label: `⚔️ Đấu Trường Tỷ Võ (${player.arenaCoins} Xu)` },
            { id: 'fortress', label: '🏰 Công Thành Chiến (Fortress War)' },
          ].map((t) => (
            <button
              key={t.id}
              onClick={() => setTab(t.id as typeof tab)}
              className={`px-3 py-1.5 rounded text-xs font-bold cursor-pointer ${tab === t.id ? 'sro-btn-gold' : 'sro-btn'}`}
            >
              {t.label}
            </button>
          ))}
        </div>

        <div className="p-4 overflow-y-auto flex-1 space-y-3">
          {/* 1. BOSS RADAR & UNIQUE KILL LOG */}
          {tab === 'boss' && (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2.5">
              {uniqueStatuses.map((b) => {
                const remainSec = Math.max(0, Math.ceil((b.respawnAt - nowMs) / 1000));
                const timeLabel = formatRespawnDuration(remainSec);
                const isEndgameBoss = b.level >= 100;
                return (
                  <div key={b.templateId} className="sro-panel-light rounded-lg p-3 space-y-1.5 text-xs">
                    <div className="flex justify-between items-center">
                      <span className="font-bold text-amber-200">{b.name}</span>
                      <span className="text-amber-400 font-bold">Lv.{b.level}</span>
                    </div>
                    <div className="text-[11px] text-stone-300">Vị trí: {b.zoneName}</div>
                    {isEndgameBoss && (
                      <div className="text-[10px] text-sky-300/90 bg-sky-950/40 border border-sky-700/40 rounded px-1.5 py-0.5">
                        🛡️ Khuyên: Đủ cấp {b.level >= 115 ? 'D12' : 'D10–D11'} (full Giáp + bình máu/trị liệu)
                      </div>
                    )}
                    <div className="flex justify-between items-center text-[11px]">
                      <span className={b.alive ? 'text-emerald-400 font-bold' : 'text-amber-400'}>
                        {b.alive
                          ? '🟢 ĐANG XUẤT HIỆN'
                          : b.killCount > 0
                          ? `⏳ Hồi sinh sau ${timeLabel}`
                          : `⏳ Xuất hiện sau ${timeLabel}`}
                      </span>
                      <span className="text-amber-300 font-semibold">Đã hạ: {b.killCount} lần</span>
                    </div>
                    {b.alive && (
                      <button
                        onClick={() => {
                          if (b.mapId === player.currentMapId) engine.navigateTo(b.x, b.y);
                          else engine.navigateToZone(b.zoneId);
                          onClose();
                        }}
                        className="sro-btn-gold w-full py-1.5 rounded text-xs font-bold cursor-pointer mt-1"
                      >
                        {b.mapId === player.currentMapId ? '🧭 Tự Chạy Tới Săn Boss' : '⛵ Dẫn Tới Bến Phà / Cửa Ải'}
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          )}

          {/* 2. FORGOTTEN WORLD (FGW) */}
          {tab === 'fgw' && (
            <div className="space-y-4">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {FGW_DUNGEONS.map((d) => (
                  <div key={d.star} className="sro-panel-light rounded-lg p-3 flex flex-col justify-between gap-2 text-xs">
                    <div>
                      <div className="font-extrabold text-purple-300 text-sm">{d.name}</div>
                      <div className="text-stone-300 mt-0.5">{d.description}</div>
                      <div className="text-[11px] text-amber-300 mt-1">
                        Yêu cầu: Lv.{d.reqLevel}+ & 1 Đá Không Gian {d.star}★ • Boss cuối: {d.bossName}
                      </div>
                    </div>
                    <button
                      onClick={() => {
                        const r = engine.launchFgw(d.star);
                        setMsg(r.msg);
                        if (r.ok) onClose();
                      }}
                      className="sro-btn-gold py-1.5 rounded font-bold cursor-pointer"
                    >
                      🌀 Mở Cổng Phó Bản {d.star}★
                    </button>
                  </div>
                ))}
              </div>

              <div className="sro-panel-light rounded-lg p-3">
                <div className="text-xs font-bold text-amber-300 mb-2">
                  🧧 Bộ Sưu Tập 8 Lá Bùa Cổ ({player.fgwTalismans.filter(Boolean).length}/8 — Đủ 8 lá trả nhiệm vụ Q để nhận Vũ Khí SUN!)
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-[11px]">
                  {FGW_TALISMAN_NAMES.map((name, i) => (
                    <div
                      key={i}
                      className={`p-2 rounded border ${
                        player.fgwTalismans[i]
                          ? 'bg-amber-950/70 border-amber-400 text-amber-200 font-bold'
                          : 'bg-black/40 border-[#4a3921] text-stone-500'
                      }`}
                    >
                      {player.fgwTalismans[i] ? '✅ ' : '⬜ '}
                      {name}
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* 3. BATTLE ARENA VS AI */}
          {tab === 'arena' && (
            <div className="space-y-4">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {ARENA_MODES.map((m) => (
                  <div key={m.id} className="sro-panel-light rounded-lg p-4 space-y-2 text-xs">
                    <div className="font-extrabold text-amber-300 text-base">{m.name}</div>
                    <p className="text-stone-300">{m.desc}</p>
                    <div className="text-amber-200">
                      Thưởng thắng: <b>+{m.coinReward} Xu Đấu Trường</b> & <b>+{m.goldReward.toLocaleString()} Vàng</b>
                    </div>
                    <button
                      onClick={() => {
                        engine.launchArena(m.id);
                        onClose();
                      }}
                      className="sro-btn-gold w-full py-2 rounded font-bold cursor-pointer"
                    >
                      ⚔️ Vào Đấu Trường ({m.id.toUpperCase()})
                    </button>
                  </div>
                ))}
              </div>

              <div className="sro-panel-light rounded-lg p-3 space-y-2 text-xs">
                <div className="font-bold text-sky-300">🏆 Cửa Hàng Xu Đấu Trường (Đang có: {player.arenaCoins} Xu)</div>
                <div className="flex flex-wrap gap-2">
                  <button onClick={() => buyArenaItem(60, 'som_weapon')} className="sro-btn-gold px-3 py-1.5 rounded font-bold cursor-pointer">
                    ✨ Đổi Vũ Khí SOM theo cấp (60 Xu)
                  </button>
                  <button onClick={() => buyArenaItem(80, 'adv_b')} className="sro-btn-gold px-3 py-1.5 rounded font-bold cursor-pointer">
                    ☀️ Đổi Dược Nâng Cao Bậc B +2 (80 Xu)
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* 4. FORTRESS WAR */}
          {tab === 'fortress' && (
            <div className="space-y-4 text-xs">
              <div className="sro-panel-light rounded-lg p-3 flex flex-col md:flex-row md:items-center justify-between gap-3">
                {!player.fortress.guildName ? (
                  <div className="flex items-center gap-2 flex-wrap">
                    <input
                      value={guildInput}
                      onChange={(e) => setGuildInput(e.target.value)}
                      className="bg-black/60 border border-amber-700 rounded px-2.5 py-1.5 text-amber-100"
                      placeholder="Tên Bang Hội..."
                    />
                    <button
                      onClick={() => {
                        if (player.gold < 20000) {
                          setMsg('Cần 20,000 Vàng để lập Bang Hội!');
                          return;
                        }
                        engine.player.gold -= 20000;
                        engine.player.fortress.guildName = guildInput.trim() || 'Thiên Long Bang';
                        setMsg(`Đã thành lập Bang Hội [${engine.player.fortress.guildName}]!`);
                        engine.emitHud();
                      }}
                      className="sro-btn-gold px-4 py-1.5 rounded font-bold cursor-pointer"
                    >
                      🏰 Lập Bang Hội (20,000 Vàng)
                    </button>
                  </div>
                ) : (
                  <>
                    <div>
                      <div className="text-sm font-extrabold text-amber-300">
                        🚩 Bang Hội: [{player.fortress.guildName}] — Thành viên AI: {player.fortress.aiMembers}/8 (Cấp sức mạnh: {player.fortress.aiMemberPower})
                      </div>
                      <div className="text-stone-300">
                        Pháo Đài đang chiếm giữ: {player.fortress.ownedFortresses.length > 0 ? player.fortress.ownedFortresses.join(', ') : 'Chưa có'}
                      </div>
                    </div>
                    <div className="flex gap-2 flex-wrap">
                      <button
                        onClick={() => {
                          if (player.fortress.aiMembers >= 8 || player.gold < 25000) {
                            setMsg('Đã đủ 8 thành viên AI hoặc thiếu 25,000 Vàng!');
                            return;
                          }
                          engine.player.gold -= 25000;
                          engine.player.fortress.aiMembers += 1;
                          engine.emitHud();
                        }}
                        className="sro-btn px-2.5 py-1.5 rounded font-bold cursor-pointer"
                      >
                        +1 Thành Viên AI (25k)
                      </button>
                      <button
                        onClick={() => {
                          const cost = 30000 * player.fortress.aiMemberPower;
                          if (player.gold < cost) {
                            setMsg(`Thiếu ${cost.toLocaleString()} Vàng để nâng cấp Bang!`);
                            return;
                          }
                          engine.player.gold -= cost;
                          engine.player.fortress.aiMemberPower += 1;
                          engine.emitHud();
                        }}
                        className="sro-btn px-2.5 py-1.5 rounded font-bold cursor-pointer"
                      >
                        ⬆️ Nâng Sức Mạnh AI ({(30000 * player.fortress.aiMemberPower).toLocaleString()} Vàng)
                      </button>
                      {availableTax > 0 && (
                        <button
                          onClick={() => {
                            const got = engine.claimFortressTax();
                            setMsg(`Đã thu thuế Pháo Đài: +${got.toLocaleString()} Vàng!`);
                          }}
                          className="sro-btn-gold px-3 py-1.5 rounded font-bold cursor-pointer animate-pulse"
                        >
                          💰 Thu Thuế (+{availableTax.toLocaleString()} Vàng)
                        </button>
                      )}
                    </div>
                  </>
                )}
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                {FORTRESS_LIST.map((f) => {
                  const owned = player.fortress.ownedFortresses.includes(f.townId);
                  return (
                    <div key={f.townId} className="sro-panel-light rounded-lg p-3 space-y-2">
                      <div className="font-bold text-amber-200 text-sm">{f.name}</div>
                      <div className="text-[11px] text-stone-300">
                        Đề xuất: Lv.{f.recLevel}+ • Thuế ngày: {f.dailyTaxGold.toLocaleString()} Vàng
                      </div>
                      <div className="text-[11px] text-emerald-400 font-bold">
                        {owned ? '👑 ĐANG THUỘC QUYỀN BANG BẠN' : '⚔️ Chưa chiếm giữ'}
                      </div>
                      <button
                        onClick={() => {
                          const r = engine.launchFortress(f.townId);
                          setMsg(r.msg);
                          if (r.ok) onClose();
                        }}
                        className="sro-btn-gold w-full py-1.5 rounded font-bold cursor-pointer"
                      >
                        🏰 Phát Động Công Thành
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {msg && <div className="text-center text-xs font-bold text-amber-300 bg-black/50 p-2 rounded">{msg}</div>}
        </div>
      </div>
    </div>
  );
};
