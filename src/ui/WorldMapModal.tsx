import React, { useState } from 'react';
import {
  MAP_BORDER,
  MAP_PORTALS,
  MAP_SCENES,
  MAP_SCENE_LIST,
  getMapScene,
  getPortalsOnMap,
  getTownZoneForMap,
} from '../data/worldMap';
import { GameEngine, HudSnapshot } from '../engine/GameEngine';

interface Props {
  engine: GameEngine;
  hud: HudSnapshot;
  onClose: () => void;
}

const ATLAS_CONNECTIONS: { from: keyof typeof MAP_SCENES; to: keyof typeof MAP_SCENES; label: string }[] = [
  { from: 'map_jangan', to: 'map_donwhang', label: '⛵ Bến Phà Hoàng Hà' },
  { from: 'map_donwhang', to: 'map_hotan', label: '⛰️ Hẻm Núi Tây Vực' },
  { from: 'map_hotan', to: 'map_taklamakan', label: '🐪 Cửa Ải Sa Mạc' },
  { from: 'map_taklamakan', to: 'map_samarkand', label: '⚓ Cửa Khẩu Tây Vực (Lv 95+)' },
  { from: 'map_jangan', to: 'map_qintomb', label: '⛩️ Lăng Cổ Tần (Lv 80+)' },
];

export const WorldMapModal: React.FC<Props> = ({ engine, hud, onClose }) => {
  const { player, uniqueStatuses } = hud;
  const [tab, setTab] = useState<'local' | 'atlas'>('local');
  const [msg, setMsg] = useState('');

  const scene = getMapScene(player.currentMapId);
  const localPortals = getPortalsOnMap(player.currentMapId);
  const localBosses = uniqueStatuses.filter((b) => b.mapId === player.currentMapId);

  const handleLocalClick = (e: React.MouseEvent<SVGSVGElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const wx = ((e.clientX - rect.left) / rect.width) * scene.width;
    const wy = ((e.clientY - rect.top) / rect.height) * scene.height;
    const clampedX = Math.max(MAP_BORDER + 30, Math.min(scene.width - MAP_BORDER - 30, wx));
    const clampedY = Math.max(MAP_BORDER + 30, Math.min(scene.height - MAP_BORDER - 30, wy));
    engine.navigateTo(clampedX, clampedY);
    onClose();
  };

  return (
    <div className="fixed inset-0 z-40 bg-black/80 flex items-center justify-center p-2 sm:p-3">
      <div className="sro-panel rounded-xl max-w-6xl w-full max-h-[93vh] flex flex-col overflow-hidden">
        {/* Header + 2 Mode Tabs */}
        <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 border-b border-[#7a5d2e] bg-[#16100b]">
          <div className="flex items-center gap-2 flex-wrap">
            <h2 className="font-wuxia text-base sm:text-lg font-extrabold text-amber-300">
              🗺️ BẢN ĐỒ — {scene.name} ({scene.levelRange})
            </h2>
            <div className="flex gap-1.5 ml-1">
              <button
                onClick={() => setTab('local')}
                className={`px-3 py-1 rounded-lg text-xs font-extrabold cursor-pointer ${
                  tab === 'local' ? 'sro-btn-gold' : 'sro-btn'
                }`}
              >
                📍 Bản Đồ Khu Vực (7000×7000)
              </button>
              <button
                onClick={() => setTab('atlas')}
                className={`px-3 py-1 rounded-lg text-xs font-extrabold cursor-pointer ${
                  tab === 'atlas' ? 'sro-btn-gold' : 'sro-btn'
                }`}
              >
                🌏 Bản Đồ Thế Giới (6 Vùng Đất)
              </button>
            </div>
          </div>
          <button onClick={onClose} className="sro-btn px-3 py-1 rounded text-xs font-bold cursor-pointer">
            ✕ Đóng [M]
          </button>
        </div>

        {/* ==================== TAB 1: LOCAL REGION MAP (7000x7000) ==================== */}
        {tab === 'local' && (
          <div className="p-3 overflow-auto flex-1 grid grid-cols-1 lg:grid-cols-12 gap-3">
            {/* Local Interactive 7000x7000 SVG */}
            <div className="lg:col-span-8 bg-[#120e0a] rounded-xl border border-[#6c5228] overflow-hidden relative flex items-center justify-center">
              <svg
                viewBox={`0 0 ${scene.width} ${scene.height}`}
                onClick={handleLocalClick}
                className="w-full max-h-[72vh] h-auto cursor-crosshair block"
              >
                {/* Impassable natural border background */}
                <rect width={scene.width} height={scene.height} fill="#1f1812" />
                <rect
                  x={MAP_BORDER}
                  y={MAP_BORDER}
                  width={scene.width - MAP_BORDER * 2}
                  height={scene.height - MAP_BORDER * 2}
                  fill={scene.baseColor}
                  fillOpacity={0.28}
                  stroke="#8f6e38"
                  strokeWidth={28}
                  rx={60}
                />

                {/* West / East Yellow River Indicator for Jangan & Donwhang */}
                {scene.borderStyle === 'river_forest' && (
                  <rect x={0} y={0} width={MAP_BORDER} height={scene.height} fill="#2d6e75" fillOpacity={0.75} />
                )}
                {scene.borderStyle === 'desert_canyon' && (
                  <rect x={scene.width - MAP_BORDER} y={0} width={MAP_BORDER} height={scene.height} fill="#2d6e75" fillOpacity={0.75} />
                )}

                {/* Zones on this Map */}
                {scene.zones.map((z) => (
                  <g key={z.id}>
                    <rect
                      x={z.x}
                      y={z.y}
                      width={z.width}
                      height={z.height}
                      fill={z.color}
                      fillOpacity={z.isTown ? 0.6 : 0.32}
                      stroke={z.isTown ? '#fbbf24' : '#78623e'}
                      strokeWidth={z.isTown ? 32 : 14}
                      rx={44}
                    />
                    <text
                      x={z.x + z.width / 2}
                      y={z.y + z.height / 2 - 40}
                      textAnchor="middle"
                      fill={z.isTown ? '#fef08a' : '#f5e8cc'}
                      fontSize={z.isTown ? 190 : 175}
                      fontWeight="bold"
                    >
                      {z.shortName}
                    </text>
                    <text
                      x={z.x + z.width / 2}
                      y={z.y + z.height / 2 + 165}
                      textAnchor="middle"
                      fill="#e5d5b5"
                      fontSize={140}
                    >
                      {z.isTown ? 'Thành An Toàn' : `Lv.${z.minLevel}–${z.maxLevel}`}
                    </text>
                  </g>
                ))}

                {/* Roads */}
                {scene.roads.map((r, idx) => (
                  <line
                    key={idx}
                    x1={r.from.x}
                    y1={r.from.y}
                    x2={r.to.x}
                    y2={r.to.y}
                    stroke={r.isTradeRoute ? '#fbbf24' : '#a8926d'}
                    strokeWidth={r.isTradeRoute ? 48 : 26}
                    strokeDasharray={r.isTradeRoute ? '100 55' : undefined}
                    opacity={0.78}
                  />
                ))}

                {/* Transfer Portals (Ferry / Gate / Tomb) */}
                {localPortals.map((p) => (
                  <g key={p.id}>
                    <circle cx={p.x} cy={p.y} r={175} fill="#38bdf8" fillOpacity={0.28} />
                    <circle cx={p.x} cy={p.y} r={95} fill="#0284c7" stroke="#fef08a" strokeWidth={24} />
                    <text
                      x={p.x}
                      y={p.y + 42}
                      textAnchor="middle"
                      fill="#ffffff"
                      fontSize={125}
                      fontWeight="bold"
                    >
                      {p.structureKind === 'ferry_dock' ? '⚓' : p.structureKind === 'tomb_gate' ? '⛩' : '🚩'}
                    </text>
                    <text
                      x={Math.max(1050, Math.min(scene.width - 1050, p.x))}
                      y={p.y - 160}
                      textAnchor="middle"
                      fill="#7dd3fc"
                      fontSize={145}
                      fontWeight="bold"
                    >
                      {p.name}
                    </text>
                  </g>
                ))}

                {/* Boss Markers on this Map */}
                {localBosses.map((b) =>
                  b.alive ? (
                    <g key={b.templateId}>
                      <circle cx={b.x} cy={b.y} r={150} fill="#ef4444" fillOpacity={0.35} />
                      <circle cx={b.x} cy={b.y} r={75} fill="#ef4444" stroke="#fef08a" strokeWidth={22} />
                      <text x={b.x} y={b.y - 135} textAnchor="middle" fill="#fca5a5" fontSize={145} fontWeight="bold">
                        💀 {b.name.split(' (')[0]} (Lv.{b.level})
                      </text>
                    </g>
                  ) : null
                )}

                {/* Player Marker */}
                <circle cx={player.x} cy={player.y} r={130} fill="#38bdf8" fillOpacity={0.35} />
                <circle cx={player.x} cy={player.y} r={70} fill="#ffffff" stroke="#0284c7" strokeWidth={28} />
              </svg>
            </div>

            {/* Right Sidebar: Transfer Portals & Local Bosses */}
            <div className="lg:col-span-4 space-y-3">
              <div className="sro-panel-light rounded-lg p-3 space-y-2">
                <h3 className="text-xs font-extrabold text-sky-300 uppercase">
                  ⛵ Bến Phà & Cửa Ải Chuyển Vùng Trên Bản Đồ Này
                </h3>
                <p className="text-[10px] text-stone-300">
                  Các vùng đất bị ngăn cách bởi sông lớn & núi cao. Hãy chạy tới NPC Vận Chuyển bên dưới để sang Map mới!
                </p>
                <div className="space-y-1.5">
                  {localPortals.map((p) => (
                    <div key={p.id} className="bg-black/45 p-2 rounded border border-sky-700/50 text-xs space-y-1">
                      <div className="font-bold text-amber-200">{p.name}</div>
                      <div className="text-[10px] text-stone-300">
                        NPC: <b>{p.npcName}</b> • Phí: {p.costGold > 0 ? `${p.costGold.toLocaleString()} Vàng` : 'Miễn phí'}
                        {p.reqLevel > 1 ? ` • Lv.${p.reqLevel}+` : ''}
                      </div>
                      <button
                        onClick={() => {
                          engine.navigateTo(p.x, p.y);
                          onClose();
                        }}
                        className="sro-btn-gold w-full py-1 rounded text-[11px] font-bold cursor-pointer"
                      >
                        🧭 Tự Chạy Tới Điểm Vận Chuyển Này
                      </button>
                    </div>
                  ))}
                </div>
              </div>

              <div className="sro-panel-light rounded-lg p-3 space-y-1.5">
                <h3 className="text-xs font-extrabold text-red-400 uppercase">💀 Boss Unique Tại {scene.shortName}</h3>
                {localBosses.length === 0 ? (
                  <div className="text-xs text-stone-400 italic">Không có Boss Unique trên vùng này.</div>
                ) : (
                  localBosses.map((b) => (
                    <div key={b.templateId} className="flex items-center justify-between text-xs py-1 border-b border-[#4e3b20]/40">
                      <div>
                        <div className={b.alive ? 'text-amber-200 font-bold' : 'text-stone-500'}>
                          {b.alive ? '🔴' : '⚪'} {b.name.split(' (')[0]} (Lv.{b.level})
                        </div>
                        <div className="text-[10px] text-stone-400">{b.zoneName}</div>
                      </div>
                      {b.alive && (
                        <button
                          onClick={() => {
                            engine.navigateTo(b.x, b.y);
                            onClose();
                          }}
                          className="text-sky-300 underline text-[11px] font-bold cursor-pointer"
                        >
                          Chạy tới
                        </button>
                      )}
                    </div>
                  ))
                )}
              </div>

              <div className="text-[11px] text-amber-200/75 bg-black/40 p-2.5 rounded border border-[#5a4525]">
                💡 Nhấp trực tiếp vào bất kỳ điểm nào trên bản đồ bên trái để Tự Tìm Đường (A*) chạy tới!
              </div>
            </div>
          </div>
        )}

        {/* ==================== TAB 2: WORLD ATLAS (6 SEPARATE REGIONS) ==================== */}
        {tab === 'atlas' && (
          <div className="p-3 overflow-auto flex-1 grid grid-cols-1 lg:grid-cols-12 gap-3">
            {/* Wuxia Parchment World Atlas SVG */}
            <div className="lg:col-span-8 bg-[#18120c] rounded-xl border border-[#7a5d2e] overflow-hidden p-2">
              <svg viewBox="0 0 1000 520" className="w-full h-auto block rounded-lg">
                <defs>
                  <linearGradient id="atlasParchment" x1="0" y1="0" x2="1" y2="1">
                    <stop offset="0%" stopColor="#2a2016" />
                    <stop offset="50%" stopColor="#211912" />
                    <stop offset="100%" stopColor="#19130d" />
                  </linearGradient>
                </defs>
                <rect width="1000" height="520" fill="url(#atlasParchment)" />

                {/* Natural Barriers: Yellow River, Mountain Ridges & Desert Sea */}
                <path
                  d="M 740 30 Q 710 210 735 340 T 720 500"
                  fill="none"
                  stroke="#2f7e85"
                  strokeWidth="22"
                  opacity="0.65"
                />
                <text x="735" y="475" textAnchor="middle" fill="#7dd3fc" fontSize="13" fontWeight="bold">
                  Sông Hoàng Hà
                </text>

                {/* Mountain Range between Donwhang & Hotan */}
                <path d="M 555 90 L 545 450" stroke="#7c5d41" strokeWidth="14" strokeDasharray="10 12" opacity="0.55" />
                <text x="550" y="475" textAnchor="middle" fill="#d6b48a" fontSize="12">
                  Dãy Núi Tây Vực
                </text>

                {/* Dashed Hand-Drawn Trade/Ferry Connections */}
                {ATLAS_CONNECTIONS.map((conn, idx) => {
                  const a = MAP_SCENES[conn.from];
                  const b = MAP_SCENES[conn.to];
                  const mx = (a.atlasX + b.atlasX) / 2;
                  const my = (a.atlasY + b.atlasY) / 2 - 14;
                  return (
                    <g key={idx}>
                      <line
                        x1={a.atlasX}
                        y1={a.atlasY}
                        x2={b.atlasX}
                        y2={b.atlasY}
                        stroke="#fbbf24"
                        strokeWidth="3.5"
                        strokeDasharray="10 7"
                        opacity="0.85"
                      />
                      <text x={mx} y={my} textAnchor="middle" fill="#fde68a" fontSize="11" fontWeight="bold">
                        {conn.label}
                      </text>
                    </g>
                  );
                })}

                {/* 6 Separate Region Islands / Continents */}
                {MAP_SCENE_LIST.map((m) => {
                  const isCurrent = m.id === player.currentMapId;
                  const isUnlocked = player.unlockedMaps.includes(m.id);
                  return (
                    <g
                      key={m.id}
                      onClick={() => {
                        if (isUnlocked) {
                          const r = engine.teleportToTown(m.townId);
                          if (r.ok) onClose();
                          else setMsg(r.msg);
                        } else {
                          setMsg(`Vùng [${m.shortName}] chưa mở khóa! Hãy đi qua Bến Phà / Cửa Ải nối tới vùng này trước.`);
                        }
                      }}
                      className="cursor-pointer"
                    >
                      <ellipse
                        cx={m.atlasX}
                        cy={m.atlasY}
                        rx={76}
                        ry={48}
                        fill={m.baseColor}
                        fillOpacity={isUnlocked ? 0.78 : 0.25}
                        stroke={isCurrent ? '#38bdf8' : isUnlocked ? '#fbbf24' : '#574c3f'}
                        strokeWidth={isCurrent ? 5 : 2.5}
                      />
                      <text
                        x={m.atlasX}
                        y={m.atlasY - 6}
                        textAnchor="middle"
                        fill={isUnlocked ? '#fffbeb' : '#9ca3af'}
                        fontSize="14"
                        fontWeight="bold"
                      >
                        {isCurrent ? '📍 ' : isUnlocked ? '🏰 ' : '🔒 '}
                        {m.shortName}
                      </text>
                      <text x={m.atlasX} y={m.atlasY + 14} textAnchor="middle" fill="#fde68a" fontSize="12" fontWeight="bold">
                        {m.levelRange}
                      </text>
                      <text x={m.atlasX} y={m.atlasY + 30} textAnchor="middle" fill="#cbd5e1" fontSize="10">
                        {isCurrent ? 'Đang đứng tại đây' : isUnlocked ? 'Nhấn để Dịch chuyển' : 'Qua Cửa Ải để mở'}
                      </text>
                    </g>
                  );
                })}
              </svg>
            </div>

            {/* Right Sidebar: Teleport Gate List for all 6 Maps */}
            <div className="lg:col-span-4 space-y-2.5">
              <div className="sro-panel-light rounded-lg p-3 space-y-2">
                <h3 className="text-xs font-extrabold text-sky-300 uppercase">🌀 Cổng Dịch Chuyển 6 Vùng Đất</h3>
                <div className="space-y-1.5">
                  {MAP_SCENE_LIST.map((m) => {
                    const town = getTownZoneForMap(m.id);
                    const unlocked = player.unlockedMaps.includes(m.id);
                    const isHere = player.currentMapId === m.id;
                    const cost = town.teleportCost || 500;
                    const entryPortal = MAP_PORTALS.find((p) => p.toMapId === m.id);
                    return (
                      <div
                        key={m.id}
                        className={`p-2 rounded border text-xs flex items-center justify-between gap-2 ${
                          isHere
                            ? 'bg-sky-950/60 border-sky-400'
                            : unlocked
                            ? 'bg-black/45 border-[#6b532c]'
                            : 'bg-black/30 border-[#3d301d] opacity-75'
                        }`}
                      >
                        <div className="min-w-0">
                          <div className="font-bold text-amber-200 truncate">
                            {isHere ? '📍 ' : unlocked ? '✅ ' : '🔒 '}
                            {m.shortName} <span className="text-amber-400">({m.levelRange})</span>
                          </div>
                          <div className="text-[10px] text-stone-400 truncate">
                            {unlocked
                              ? `Phí dịch chuyển: ${cost.toLocaleString()} Vàng`
                              : `Mở bằng: ${entryPortal?.name || 'Cửa Ải'}`}
                          </div>
                        </div>
                        {unlocked ? (
                          <button
                            onClick={() => {
                              const r = engine.teleportToTown(m.townId);
                              if (r.ok) onClose();
                              else setMsg(r.msg);
                            }}
                            className="sro-btn-gold px-2.5 py-1 rounded text-[11px] font-bold shrink-0 cursor-pointer"
                          >
                            Bay tới
                          </button>
                        ) : (
                          <span className="text-[10px] text-stone-500 font-bold shrink-0">Chưa mở</span>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>

              {msg && (
                <div className="p-2.5 rounded-lg bg-amber-950/80 border border-amber-400 text-xs font-bold text-amber-200 text-center">
                  {msg}
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
