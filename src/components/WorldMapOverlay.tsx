/**
 * Library:         WorldMapOverlay.tsx
 * Module Purpose:  Context-Sensitive X-Button Spatial Map (Mode 7 8x8 Overworld Sector Map & Underworld 16x16 Supertile/Quadrant Map)
 * Author:          Elton Boehnen · boehnenelton2024@gmail.com · boehnenelton2024.pages.dev · github.com/boehnenelton
 * License:         PolyForm-Noncommercial-1.0.0
 * Relational_ID:   105a0035-2026-1123-9999-000000000316
 * Version:         200102
 */

import React, { useState, useEffect } from 'react';
import { bejsonEngine } from '../engine/bejsonEngine';
import { soundEngine } from '../engine/soundEngine';
import { spatialWorldEngine, SpatialCoordinateMath, SPATIAL_CONSTANTS } from '../lib/lib_bejson_Gaming_spatial_world_engine';
import { X, MapPin, Compass, Layers, Home } from 'lucide-react';

interface Props {
  isOpen: boolean;
  onClose: () => void;
}

export const WorldMapOverlay: React.FC<Props> = ({ isOpen, onClose }) => {
  const isCurrentlyOverworld = bejsonEngine.currentLevelSlug === 'overworld_grid';
  const [viewMode, setViewMode] = useState<'OVERWORLD' | 'UNDERWORLD'>(
    isCurrentlyOverworld ? 'OVERWORLD' : 'UNDERWORLD'
  );
  const [perspectiveTilt, setPerspectiveTilt] = useState<boolean>(false);
  const [selectedSectorId, setSelectedSectorId] = useState<number | null>(null);

  useEffect(() => {
    if (isOpen) {
      setViewMode(bejsonEngine.currentLevelSlug === 'overworld_grid' ? 'OVERWORLD' : 'UNDERWORLD');
      setSelectedSectorId(null);
    }
  }, [isOpen]);

  if (!isOpen) return null;

  const populatedMap = new Map(
    bejsonEngine.getAllPopulatedOverworldSectors().map(s => [s.sectorId, s])
  );

  const getBiomeCellStyle = (biomeSlug: string): string => {
    switch (biomeSlug) {
      case 'shadow_highlands':
        return 'bg-red-950/60 border-red-600/80 text-red-200';
      case 'gloomwood_forest':
        return 'bg-emerald-950/75 border-emerald-600/80 text-emerald-200';
      case 'weeping_marsh':
        return 'bg-teal-950/75 border-teal-500/80 text-teal-200';
      case 'whispering_moor':
        return 'bg-violet-950/70 border-violet-500/75 text-violet-200';
      case 'crimson_river_valley':
        return 'bg-sky-950/75 border-sky-500/80 text-sky-200';
      case 'basalt_coast':
        return 'bg-blue-950/80 border-cyan-500/75 text-cyan-200';
      case 'citadel_grounds':
        return 'bg-zinc-900 border-[#DE2626] text-white';
      case 'dark_grass':
        return 'bg-lime-950/65 border-amber-500/80 text-amber-200';
      default:
        return 'bg-zinc-900/70 border-zinc-700 text-zinc-300';
    }
  };

  const warpToOverworldSector = (sectorId: number) => {
    const col = sectorId & 0x07;
    const row = (sectorId >> 3) & 0x07;
    const baseC = col * 32;
    const baseR = row * 32;

    // Locate safe walkable road/ground tile near center (special safe points for Home & Castle)
    let targetC = baseC + 15;
    let targetR = baseR + 15;
    if (sectorId === SPATIAL_CONSTANTS.HOME_OVERWORLD_SECTOR_ID) {
      targetC = 112;
      targetR = 114;
    } else if (sectorId === 0x38) {
      targetC = 16;
      targetR = 247;
    } else {
      let found = false;
      for (let rad = 0; rad <= 12 && !found; rad++) {
        for (let dy = -rad; dy <= rad && !found; dy++) {
          for (let dx = -rad; dx <= rad && !found; dx++) {
            const tc = baseC + 15 + dx;
            const tr = baseR + 15 + dy;
            if (tc < baseC + 2 || tc > baseC + 29 || tr < baseR + 2 || tr > baseR + 29) continue;
            const t = bejsonEngine.getOverworldTile(tc, tr);
            if (t && !t.solid && (t.ground === 1 || t.ground === 2 || t.ground === 5 || t.ground === 6 || t.ground === 9 || t.ground === 25)) {
              targetC = tc;
              targetR = tr;
              found = true;
            }
          }
        }
      }
    }

    soundEngine.playChimeSFX();
    bejsonEngine.currentLevelSlug = 'overworld_grid';
    bejsonEngine.playerX = targetC * 16 + 8;
    bejsonEngine.playerY = targetR * 16 + 8;
    spatialWorldEngine.activeDomain = 'OVERWORLD';
    spatialWorldEngine.activeSectorId = sectorId;
    spatialWorldEngine.markOverworldSectorVisited(sectorId);
    onClose();
  };

  const px = Math.round(bejsonEngine.playerX);
  const py = Math.round(bejsonEngine.playerY);
  const activeSectorId = isCurrentlyOverworld
    ? SpatialCoordinateMath.toOverworldSectorId(px, py)
    : SPATIAL_CONSTANTS.HOME_OVERWORLD_SECTOR_ID;
  const activeQuadrantId = !isCurrentlyOverworld
    ? SpatialCoordinateMath.toSupertileQuadrant(px, py)
    : 0;
  const mode7Coords = SpatialCoordinateMath.projectToMode7MapSpace(
    isCurrentlyOverworld ? px : SPATIAL_CONSTANTS.HOME_THRESHOLD_WORLD_X,
    isCurrentlyOverworld ? py : SPATIAL_CONSTANTS.HOME_THRESHOLD_WORLD_Y
  );
  const selectedMeta = selectedSectorId !== null ? populatedMap.get(selectedSectorId) ?? null : null;

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-50 w-full h-[100dvh] bg-black/90 backdrop-blur-md flex items-center justify-center p-2 sm:p-4 font-mono text-white select-none overflow-hidden"
    >
      <div
        onClick={e => e.stopPropagation()}
        className="bg-zinc-950 border-4 border-[#DE2626] rounded-xl max-w-2xl w-full max-h-[92dvh] shadow-[0_0_35px_rgba(222,38,38,0.7)] flex flex-col overflow-hidden"
      >
        {/* Header */}
        <div className="shrink-0 flex flex-wrap items-center justify-between gap-2 border-b-2 border-zinc-800 p-3 sm:px-5 sm:py-3.5">
          <div className="flex items-center gap-2 min-w-0">
            <span className="px-2.5 py-0.5 bg-[#DE2626] text-white font-['Press_Start_2P'] text-[9px] sm:text-[10px] uppercase rounded shrink-0">
              {viewMode === 'OVERWORLD' ? 'FIELD MAP (8x8)' : 'SUPERTILE MAP'}
            </span>
            <span className="text-[10px] sm:text-xs text-zinc-400 font-bold truncate">
              {viewMode === 'OVERWORLD'
                ? `4096x4096 PX · ${populatedMap.size}/64 CRAFTED SECTORS`
                : 'SUPERTILE 0x00 · SHADOW CAVE'}
            </span>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              onClick={() => {
                soundEngine.playChimeSFX();
                setViewMode(viewMode === 'OVERWORLD' ? 'UNDERWORLD' : 'OVERWORLD');
              }}
              className="px-2.5 py-1 bg-zinc-900 hover:bg-zinc-800 text-amber-400 rounded border border-amber-700/60 text-[10px] font-bold flex items-center gap-1 cursor-pointer"
            >
              <Layers className="w-3.5 h-3.5" />
              {viewMode === 'OVERWORLD' ? 'HOME CAVE' : '8x8 MAP'}
            </button>
            <button
              onClick={() => {
                soundEngine.playChimeSFX();
                onClose();
              }}
              className="p-1 bg-zinc-800 hover:bg-zinc-700 text-zinc-300 rounded border border-zinc-700 transition-colors cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain touch-pan-y p-3 sm:p-5">

        {viewMode === 'OVERWORLD' ? (
          <div className="flex flex-col gap-3">
            {/* Sub-Toolbar for Mode 7 Affine Perspective vs 2D Ortho */}
            <div className="flex flex-wrap items-center justify-between gap-2 bg-zinc-900/90 border border-zinc-800 px-3 py-1.5 rounded text-[10px]">
              <div className="flex flex-wrap items-center gap-3">
                <span className="text-zinc-400">
                  ACTIVE:{' '}
                  <strong className="text-emerald-400">
                    {populatedMap.get(activeSectorId)?.title || `0x${activeSectorId.toString(16).toUpperCase().padStart(2, '0')}`}
                  </strong>
                </span>
                <span className="text-zinc-400">
                  MODE 7: <strong className="text-amber-400">({mode7Coords.mapX}, {mode7Coords.mapY})</strong>
                </span>
              </div>
              <button
                onClick={() => {
                  soundEngine.playChimeSFX();
                  setPerspectiveTilt(!perspectiveTilt);
                }}
                className="px-2 py-0.5 bg-zinc-950 border border-zinc-700 hover:border-red-500 rounded text-[9px] font-bold text-zinc-200 cursor-pointer"
              >
                {perspectiveTilt ? 'VIEW: MODE 7 TILT' : 'VIEW: 2D ORTHO'}
              </button>
            </div>

            {/* 8x8 Sector Grid (64 Sectors: 0x00..0x3F) */}
            <div className="bg-zinc-900 border-2 border-zinc-800 rounded-lg p-3 sm:p-4 flex flex-col items-center justify-center overflow-hidden gap-3">
              <div
                className="grid grid-cols-8 gap-1 w-full max-w-[490px] transition-transform duration-300"
                style={{
                  transform: perspectiveTilt ? 'perspective(620px) rotateX(22deg) scale(0.95)' : 'none'
                }}
              >
                {spatialWorldEngine.overworldSectors.map(sec => {
                  const isPlayerHere = isCurrentlyOverworld && sec.sectorId === activeSectorId;
                  const isHomeSector = sec.sectorId === SPATIAL_CONSTANTS.HOME_OVERWORLD_SECTOR_ID;
                  const isVisited = spatialWorldEngine.isOverworldSectorVisited(sec.sectorId);
                  const crafted = populatedMap.get(sec.sectorId);
                  const isSelected = selectedSectorId === sec.sectorId;
                  const hexId = sec.sectorId.toString(16).toUpperCase().padStart(2, '0');
                  const shortLabel = crafted
                    ? crafted.title
                        .replace('SW Citadel Exterior', 'CITADEL')
                        .replace('Shadow Cave Highlands', 'CAVE')
                        .replace('Obsidian Watchpath', 'WATCHPATH')
                        .replace('Gloomwood Highlands', 'GLOOMWOOD')
                        .replace('Ruined Outpost & Crypt', 'OUTPOST')
                        .replace('Weeping Marsh', 'MARSH')
                        .replace('Cursed Crossroads', 'CROSSRDS')
                        .replace('Castle North Approach', 'N. ROAD')
                        .replace('Whispering Moorland', 'MOOR')
                        .replace('Crimson Fen & River Ford', 'RIVER FEN')
                        .replace('Sunless Orchard', 'ORCHARD')
                        .replace('Citadel East Bridge', 'E. BRIDGE')
                        .replace('Sunken Harbor & Delta', 'HARBOR')
                        .replace('Southern Basalt Coast', 'COAST')
                    : '—';

                  return (
                    <button
                      type="button"
                      key={sec.sectorId}
                      onClick={() => {
                        if (crafted) {
                          soundEngine.playChimeSFX();
                          setSelectedSectorId(sec.sectorId);
                        }
                      }}
                      className={`h-11 rounded border flex flex-col items-center justify-between p-1 text-[8px] relative transition-all ${
                        crafted ? 'cursor-pointer hover:brightness-125' : 'cursor-default'
                      } ${
                        isSelected
                          ? 'ring-2 ring-white scale-105 z-10'
                          : ''
                      } ${
                        isPlayerHere
                          ? 'bg-[#DE2626]/40 border-[#DE2626] ring-1 ring-[#DE2626]'
                          : crafted
                          ? getBiomeCellStyle(crafted.biomeSlug)
                          : isVisited
                          ? 'bg-emerald-950/30 border-emerald-700/50'
                          : 'bg-zinc-950/70 border-zinc-800/60 opacity-45'
                      }`}
                      title={crafted ? `${crafted.title} (${crafted.biomeSlug})` : sec.title}
                    >
                      <div className="w-full flex justify-between items-center text-[6.5px] opacity-80">
                        <span>{hexId}</span>
                        <span>{sec.col},{sec.row}</span>
                      </div>

                      {/* Decoupled OAM Sprite Markers */}
                      <div className="flex items-center justify-center gap-0.5">
                        {isHomeSector && (
                          <span title="Shadow Cave (Home Base Threshold)" className="text-amber-300">
                            <Home className="w-2.5 h-2.5" />
                          </span>
                        )}
                        {isPlayerHere && (
                          <span className="w-2 h-2 rounded-full bg-white border border-[#DE2626] animate-ping" />
                        )}
                      </div>

                      <div className="text-[6px] font-bold truncate w-full text-center leading-none">
                        {shortLabel}
                      </div>
                    </button>
                  );
                })}
              </div>

              {/* Selected Sector Inspector & Tour Warp Bar */}
              {selectedMeta ? (
                <div className="w-full bg-black/80 border border-[#DE2626] rounded px-3 py-2 flex flex-wrap items-center justify-between gap-2 text-[10px]">
                  <div className="flex flex-col">
                    <span className="text-white font-bold uppercase">
                      {selectedMeta.title} [0x{selectedMeta.sectorId.toString(16).toUpperCase().padStart(2, '0')}]
                    </span>
                    <span className="text-zinc-400 text-[9px] uppercase">
                      BIOME: {selectedMeta.biomeSlug.replace(/_/g, ' ')} · GRID ({selectedMeta.col}, {selectedMeta.row})
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => warpToOverworldSector(selectedMeta.sectorId)}
                    className="px-3 py-1 bg-[#DE2626] hover:bg-red-700 text-white font-bold rounded text-[9px] cursor-pointer"
                  >
                    TRAVEL TO AREA
                  </button>
                </div>
              ) : (
                <div className="w-full flex flex-wrap items-center justify-between gap-2 text-[9px] text-zinc-400 px-1">
                  <span>Tap any crafted Lower Southwest sector to inspect or travel directly.</span>
                  <div className="flex flex-wrap gap-1.5 text-[8px]">
                    <span className="px-1.5 py-0.5 rounded bg-red-950/70 border border-red-600/80 text-red-200">HIGHLANDS</span>
                    <span className="px-1.5 py-0.5 rounded bg-emerald-950/80 border border-emerald-600/80 text-emerald-200">GLOOMWOOD</span>
                    <span className="px-1.5 py-0.5 rounded bg-teal-950/80 border border-teal-500/80 text-teal-200">MARSH</span>
                    <span className="px-1.5 py-0.5 rounded bg-violet-950/75 border border-violet-500/80 text-violet-200">MOOR</span>
                    <span className="px-1.5 py-0.5 rounded bg-blue-950/80 border border-cyan-500/80 text-cyan-200">COAST</span>
                    <span className="px-1.5 py-0.5 rounded bg-zinc-900 border border-[#DE2626] text-white">CITADEL</span>
                  </div>
                </div>
              )}
            </div>
          </div>
        ) : (
          /* UNDERWORLD SUPERTILE 0x00 (SHADOW CAVE HOME BASE) 4-QUADRANT VIEW */
          <div className="flex flex-col gap-3">
            <div className="flex items-center justify-between bg-zinc-900/90 border border-zinc-800 px-3 py-1.5 rounded text-[10px]">
              <span className="text-zinc-400">
                SUPERTILE: <strong className="text-amber-400">0x00 (SHADOW CAVE · HOME BASE)</strong>
              </span>
              <span className="text-zinc-400">
                FLOOR: <strong className="text-emerald-400">1F (FULL_4Q · 512x512 PX)</strong>
              </span>
              <span className="text-zinc-400">
                QUADRANT: <strong className="text-white">{['NW (Q0)', 'NE (Q1)', 'SW (Q2)', 'SE (Q3)'][activeQuadrantId]}</strong>
              </span>
            </div>

            <div className="bg-zinc-900 border-2 border-zinc-800 rounded-lg p-5 flex flex-col items-center justify-center gap-3">
              <div className="grid grid-cols-2 gap-2 w-64 h-64 p-2 bg-zinc-950 border-2 border-amber-500/80 rounded-lg relative">
                {(['NW (Q0)', 'NE (Q1)', 'SW (Q2)', 'SE (Q3)'] as const).map((qLabel, qIdx) => {
                  const isActiveQuad = !isCurrentlyOverworld && activeQuadrantId === qIdx;
                  return (
                    <div
                      key={qLabel}
                      className={`rounded border border-dashed flex flex-col items-center justify-between p-2 ${
                        isActiveQuad
                          ? 'bg-[#DE2626]/25 border-[#DE2626]'
                          : 'bg-zinc-900/60 border-zinc-700'
                      }`}
                    >
                      <span className="text-[9px] font-bold text-zinc-300">{qLabel}</span>
                      {isActiveQuad ? (
                        <div className="flex flex-col items-center gap-1">
                          <MapPin className="w-4 h-4 text-[#DE2626] animate-bounce" />
                          <span className="text-[8px] text-white font-bold">SHADOW LINK</span>
                        </div>
                      ) : (
                        <span className="text-[8px] text-zinc-500">256x256 PX</span>
                      )}
                      <span className="text-[7px] text-zinc-500">16x16 METATILES</span>
                    </div>
                  );
                })}
              </div>
              <div className="text-[10px] text-amber-400 font-bold flex items-center gap-2">
                <Compass className="w-3.5 h-3.5" />
                SOUTH EXIT DOORWAY (TILE 16,30) ➔ OVERWORLD SECTOR 0x1B (1792, 1808)
              </div>
            </div>
          </div>
        )}

        </div>

        {/* Footer Quick Travel & Close */}
        <div className="shrink-0 flex flex-wrap justify-between items-center gap-2 p-3 sm:px-5 border-t border-zinc-800 text-[10px] text-zinc-400">
          <span>
            WORLD POS: ({px}, {py}) · METATILE: ({px >> 4}, {py >> 4})
          </span>
          <div className="flex items-center gap-2">
            <button
              onClick={() => {
                soundEngine.playChimeSFX();
                bejsonEngine.currentLevelSlug = 'shadow_cave';
                bejsonEngine.playerX = 256;
                bejsonEngine.playerY = 256;
                spatialWorldEngine.activeDomain = 'UNDERWORLD';
                onClose();
              }}
              className="px-3 py-1.5 bg-zinc-900 hover:bg-zinc-800 border border-amber-500/70 text-amber-400 rounded font-bold text-[9px] cursor-pointer"
            >
              WARP: SHADOW CAVE (HOME)
            </button>
            <button
              onClick={() => {
                soundEngine.playChimeSFX();
                onClose();
              }}
              className="px-3 py-1.5 bg-[#DE2626] hover:bg-red-700 text-white rounded font-bold text-[9px] cursor-pointer"
            >
              CLOSE [X]
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
