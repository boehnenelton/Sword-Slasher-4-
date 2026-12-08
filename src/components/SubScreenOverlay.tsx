/**
 * Library:         SubScreenOverlay.tsx
 * Module Purpose:  Tightened, High-Density SNES Inventory, Gear & Quest Sub-Screen Overlay
 * Author:          Elton Boehnen · boehnenelton2024@gmail.com
 * Relational_ID:   bb62575c-3aad-4d9b-8b31-82c56d97bc9e
 * Version:         200400
 */

import React, { useEffect, useState, useCallback, useRef } from 'react';
import { shadowEngine } from '../lib/lib_bejson_Gaming_shadow_engine';
import { combatEngine } from '../lib/lib_bejson_Gaming_combat_engine';
import { bejsonEngine } from '../engine/bejsonEngine';
import { soundEngine } from '../engine/soundEngine';
import { X, Key, Heart, Gem, Compass, Lock, Shield, Sword } from 'lucide-react';

interface Props {
  isOpen: boolean;
  onClose: () => void;
  onExitToTitle?: () => void;
  onWarpToDebug?: () => void;
  isDebugMode?: boolean;
}

export const SubScreenOverlay: React.FC<Props> = ({
  isOpen,
  onClose,
  onExitToTitle,
  onWarpToDebug,
  isDebugMode = false
}) => {
  const [activeTab, setActiveTab] = useState<'yItems' | 'gear' | 'quests'>('yItems');
  const [selectedIndex, setSelectedIndex] = useState(0);
  const [, setTick] = useState(0);
  const openedAtRef = useRef<number>(0);

  const safeClose = useCallback(() => {
    if (Date.now() - openedAtRef.current < 400) return;
    onClose();
  }, [onClose]);

  useEffect(() => {
    return shadowEngine.subscribe(() => setTick(t => t + 1));
  }, []);

  const items = shadowEngine.yItems;
  const totalSlots = 10; // Compact 5x2 grid (zero wasted vertical space)
  const gridSlots = Array.from({ length: totalSlots }).map((_, idx) => {
    if (idx < items.length) {
      return { ...items[idx], isItem: true };
    }
    return {
      id: `empty_${idx}`,
      name: 'Empty Slot',
      icon: '',
      isItem: false,
      unlocked: false,
      ammo: undefined as number | undefined,
      maxAmmo: undefined as number | undefined,
      description: 'Empty inventory slot.'
    };
  });

  useEffect(() => {
    if (isOpen) {
      openedAtRef.current = Date.now();
      const idx = items.findIndex(i => i.id === shadowEngine.activeYItemSlug && i.unlocked);
      setSelectedIndex(idx >= 0 ? idx : 0);
    }
  }, [isOpen, items]);

  const handleSelectItem = useCallback(
    (idx: number) => {
      if (idx < 0 || idx >= items.length) return;
      setSelectedIndex(idx);
      if (items[idx].unlocked) {
        soundEngine.playChimeSFX();
        shadowEngine.setSelectedYItem(items[idx].id);
      } else {
        soundEngine.playTextBeepSFX();
      }
    },
    [items]
  );

  // Keyboard navigation
  useEffect(() => {
    if (!isOpen) return;
    const tabs: Array<'yItems' | 'gear' | 'quests'> = ['yItems', 'gear', 'quests'];

    const handleKeyDown = (e: KeyboardEvent) => {
      const k = e.key;
      if (k === 'Q' || k === 'q' || k === 'PageUp') {
        e.preventDefault();
        soundEngine.playChimeSFX();
        setActiveTab(prev => tabs[(tabs.indexOf(prev) - 1 + tabs.length) % tabs.length]);
      } else if (k === 'E' || k === 'e' || k === 'PageDown' || k === 'Tab') {
        e.preventDefault();
        soundEngine.playChimeSFX();
        setActiveTab(prev => tabs[(tabs.indexOf(prev) + 1) % tabs.length]);
      } else if (activeTab === 'yItems') {
        if (k === 'ArrowRight' || k === 'd' || k === 'D') {
          e.preventDefault();
          handleSelectItem((selectedIndex + 1) % items.length);
        } else if (k === 'ArrowLeft' || k === 'a' || k === 'A') {
          e.preventDefault();
          handleSelectItem((selectedIndex - 1 + items.length) % items.length);
        } else if (k === 'Enter' || k === ' ' || k === 'Escape') {
          e.preventDefault();
          soundEngine.playChimeSFX();
          onClose();
        }
      } else if (k === 'Enter' || k === ' ' || k === 'Escape') {
        e.preventDefault();
        soundEngine.playChimeSFX();
        onClose();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, activeTab, selectedIndex, items.length, handleSelectItem, onClose]);

  if (!isOpen) return null;

  const activeYItem = shadowEngine.getActiveYItem();
  const selectedSlot = gridSlots[selectedIndex] || gridSlots[0];
  const quests = bejsonEngine.worldState.getAllQuestsWithState();

  const allSwords = combatEngine.getAllSwords();
  const allTunics = combatEngine.getAllTunics();
  const allShields = combatEngine.getAllShields();
  const equippedSword = combatEngine.getSwordSpec(shadowEngine.equippedSwordSlug);
  const equippedTunic = combatEngine.getTunicSpec(shadowEngine.equippedTunicSlug);
  const equippedShield = combatEngine.getShieldSpec(shadowEngine.equippedShieldSlug);
  const playerStat = combatEngine.getActorStats('player');
  const totalAtk = (playerStat?.baseAttack ?? 20) + (equippedSword?.attackBonus ?? 15);
  const totalDef = (playerStat?.baseDefense ?? 8) + (equippedTunic?.defenseBonus ?? 5);
  const blockPct = Math.round((equippedShield?.blockAbsorptionPct ?? 0.6) * 100);
  const hearts = combatEngine.hpToHeartBreakdown(bejsonEngine.playerHp, bejsonEngine.playerMaxHp);

  return (
    <div
      onClick={safeClose}
      className="fixed inset-0 z-50 w-full h-[100dvh] bg-black/85 backdrop-blur-sm flex items-center justify-center p-2 font-mono text-white select-none overflow-hidden"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="bg-black border-2 border-[#DE2626] rounded-lg max-w-md w-full max-h-[92dvh] overflow-y-auto overscroll-contain touch-pan-y p-2.5 shadow-[0_0_24px_rgba(222,38,38,0.5)] flex flex-col gap-1.5 relative"
      >
        {/* Ultra-Tight Header Bar */}
        <div className="flex items-center justify-between border-b border-zinc-800 pb-1.5 gap-1">
          <div className="flex items-center gap-1.5">
            <span className="px-1.5 py-0.5 bg-[#DE2626] text-white font-['Press_Start_2P'] text-[8px] uppercase rounded">
              PACK
            </span>
            <div className="flex bg-zinc-950 rounded p-0.5 border border-zinc-800 gap-0.5">
              {(['yItems', 'gear', 'quests'] as const).map(tab => (
                <button
                  key={tab}
                  onClick={() => {
                    soundEngine.playChimeSFX();
                    setActiveTab(tab);
                  }}
                  className={`px-2 py-0.5 text-[8px] font-['Press_Start_2P'] uppercase rounded cursor-pointer transition-colors ${
                    activeTab === tab
                      ? 'bg-[#DE2626] text-white font-bold'
                      : 'text-zinc-400 hover:text-white'
                  }`}
                >
                  {tab === 'yItems' ? 'ITEMS' : tab === 'gear' ? 'GEAR' : 'QUESTS'}
                </button>
              ))}
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1 bg-zinc-950 hover:bg-zinc-800 text-zinc-400 hover:text-white rounded border border-zinc-800 cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>

        {/* Tight 1-Row Equipped + Counters Strip */}
        <div className="bg-zinc-950 border border-zinc-800 rounded px-2 py-1 flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 min-w-0">
            <div className="w-7 h-7 bg-black border border-[#DE2626] rounded flex items-center justify-center text-base shrink-0">
              {activeYItem ? activeYItem.icon : <span className="text-[9px] text-zinc-600">--</span>}
            </div>
            <div className="flex flex-col leading-tight min-w-0">
              <span className="text-[9px] font-bold text-white uppercase truncate">
                {activeYItem ? activeYItem.name : 'NO Y-ITEM (LOOT CHEST)'}
              </span>
              <span className="text-[8px] text-zinc-400">
                {activeYItem?.ammo !== undefined
                  ? `AMMO ${activeYItem.ammo}/${activeYItem.maxAmmo}`
                  : activeYItem
                  ? 'EQUIPPED [Y]'
                  : 'OPEN CHEST TO UNLOCK'}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2 text-[10px] font-bold shrink-0">
            <span className="text-emerald-400 flex items-center gap-0.5">
              <Gem className="w-3 h-3" />
              {shadowEngine.rupees}
            </span>
            <span className="text-amber-400 flex items-center gap-0.5">
              <Key className="w-3 h-3" />
              {shadowEngine.smallKeys}
            </span>
            <span className="text-[#DE2626] flex items-center gap-0.5">
              <Heart className="w-3 h-3 fill-current" />
              {shadowEngine.heartPieces}/4
            </span>
          </div>
        </div>

        {/* TAB 1: TIGHT 5x2 Y-ITEMS GRID */}
        {activeTab === 'yItems' && (
          <div className="space-y-1.5">
            <div className="bg-zinc-950 border border-zinc-800 rounded p-1.5">
              <div className="grid grid-cols-5 gap-1">
                {gridSlots.map((slot, idx) => {
                  const isSelected = idx === selectedIndex && slot.isItem;
                  const isUnlocked = slot.isItem && slot.unlocked;
                  return (
                    <button
                      key={slot.id}
                      disabled={!slot.isItem}
                      onClick={() => slot.isItem && handleSelectItem(idx)}
                      className={`relative h-10 rounded border flex items-center justify-center transition-all ${
                        slot.isItem
                          ? isUnlocked
                            ? isSelected
                              ? 'bg-[#DE2626]/30 border-[#DE2626] ring-1 ring-white cursor-pointer'
                              : 'bg-black border-zinc-700 hover:border-white cursor-pointer'
                            : isSelected
                            ? 'bg-zinc-900 border-amber-500 cursor-pointer'
                            : 'bg-zinc-950 border-zinc-800 opacity-70 cursor-pointer'
                          : 'bg-black/40 border-zinc-900 opacity-35 cursor-default'
                      }`}
                    >
                      {slot.isItem ? (
                        isUnlocked ? (
                          <>
                            <span className="text-lg leading-none">{slot.icon}</span>
                            {slot.ammo !== undefined && (
                              <span className="absolute bottom-0.5 right-1 text-[7px] font-bold text-emerald-400 leading-none">
                                {slot.ammo}
                              </span>
                            )}
                          </>
                        ) : (
                          <div className="flex flex-col items-center leading-none">
                            <Lock className="w-3 h-3 text-amber-500" />
                            <span className="text-[6px] text-zinc-400 uppercase mt-0.5">CHEST</span>
                          </div>
                        )
                      ) : (
                        <span className="text-[9px] text-zinc-800">·</span>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Compact 1-Line Item Info */}
            <div className="bg-zinc-950 border border-zinc-800 rounded px-2 py-1 flex items-center justify-between gap-2 text-[9px]">
              <span className="font-bold text-white uppercase shrink-0">
                {selectedSlot.isItem && !selectedSlot.unlocked ? `🔒 ${selectedSlot.name}` : selectedSlot.name}
              </span>
              <span className="text-zinc-400 truncate">{selectedSlot.description}</span>
            </div>
          </div>
        )}

        {/* TAB 2: LIVE BEJSON COMBAT GEAR MATRIX (4 SWORDS · 4 TUNICS · 3 SHIELDS) */}
        {activeTab === 'gear' && (
          <div className="space-y-1.5">
            {/* Live Computed Combat Stats Bar */}
            <div className="bg-zinc-950 border border-zinc-800 rounded px-2 py-1 flex items-center justify-between gap-1 text-[8px]">
              <div className="flex items-center gap-2 font-bold">
                <span className="text-white flex items-center gap-0.5">
                  <Sword className="w-2.5 h-2.5 text-[#DE2626]" />
                  ATK {totalAtk}
                </span>
                <span className="text-white flex items-center gap-0.5">
                  <Shield className="w-2.5 h-2.5 text-[#DE2626]" />
                  DEF {totalDef}
                </span>
                <span className="text-zinc-300">BLK {blockPct}%</span>
                <span className="text-zinc-400">{hearts.exactHearts.toFixed(2).replace(/\.00$/, '')}/{hearts.totalHearts}♥</span>
              </div>
              {isDebugMode && (
                <button
                  onClick={() => {
                    shadowEngine.unlockAllCombatGear();
                    soundEngine.playChimeSFX();
                  }}
                  className="px-1.5 py-0.5 bg-[#DE2626] hover:bg-red-700 text-white rounded text-[7px] font-bold uppercase cursor-pointer"
                >
                  UNLOCK ALL
                </button>
              )}
            </div>

            {/* 4 Swords */}
            <div className="bg-zinc-950 border border-zinc-800 rounded p-1.5 space-y-1">
              <div className="flex items-center justify-between text-[7px] font-bold uppercase text-zinc-400 px-0.5">
                <span>SWORDS ({equippedSword?.swingCadenceMs ?? 260}ms · {equippedSword?.reachPx ?? 22}px)</span>
                <span className="text-white">{equippedSword?.displayName}</span>
              </div>
              <div className="grid grid-cols-2 gap-1">
                {allSwords.map(sw => {
                  const unlocked = shadowEngine.isSwordUnlocked(sw.slug);
                  const equipped = shadowEngine.equippedSwordSlug === sw.slug;
                  return (
                    <button
                      key={sw.slug}
                      onClick={() => {
                        if (unlocked) {
                          shadowEngine.equipSword(sw.slug);
                          soundEngine.playChimeSFX();
                        } else {
                          soundEngine.playTextBeepSFX();
                        }
                      }}
                      className={`p-1.5 rounded border text-left transition-colors ${
                        equipped
                          ? 'bg-[#DE2626]/25 border-[#DE2626] text-white cursor-pointer'
                          : unlocked
                          ? 'bg-black border-zinc-700 hover:border-white text-white cursor-pointer'
                          : 'bg-black/40 border-zinc-900 text-zinc-500 opacity-60 cursor-pointer'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-1">
                        <span className="text-[8px] font-bold uppercase truncate">{sw.displayName}</span>
                        <span className="text-[7px] font-bold text-[#DE2626] shrink-0">+{sw.attackBonus}</span>
                      </div>
                      <div className="flex items-center justify-between text-[7px] text-zinc-400 mt-0.5">
                        <span>{sw.swingCadenceMs}ms · {sw.reachPx}px</span>
                        <span className={equipped ? 'text-white font-bold' : unlocked ? 'text-zinc-300' : 'text-zinc-600'}>
                          {equipped ? 'EQUIP' : unlocked ? sw.tier : 'LOCKED'}
                        </span>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* 4 Tunics */}
            <div className="bg-zinc-950 border border-zinc-800 rounded p-1.5 space-y-1">
              <div className="flex items-center justify-between text-[7px] font-bold uppercase text-zinc-400 px-0.5">
                <span>TUNICS (ARMOR LAYER)</span>
                <span className="text-white">{equippedTunic?.displayName}</span>
              </div>
              <div className="grid grid-cols-2 gap-1">
                {allTunics.map(tu => {
                  const unlocked = shadowEngine.isTunicUnlocked(tu.slug);
                  const equipped = shadowEngine.equippedTunicSlug === tu.slug;
                  return (
                    <button
                      key={tu.slug}
                      onClick={() => {
                        if (unlocked) {
                          shadowEngine.equipTunic(tu.slug);
                          soundEngine.playChimeSFX();
                        } else {
                          soundEngine.playTextBeepSFX();
                        }
                      }}
                      className={`p-1.5 rounded border text-left transition-colors ${
                        equipped
                          ? 'bg-[#DE2626]/25 border-[#DE2626] text-white cursor-pointer'
                          : unlocked
                          ? 'bg-black border-zinc-700 hover:border-white text-white cursor-pointer'
                          : 'bg-black/40 border-zinc-900 text-zinc-500 opacity-60 cursor-pointer'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-1">
                        <span className="text-[8px] font-bold uppercase truncate">{tu.displayName}</span>
                        <span className="text-[7px] font-bold text-emerald-400 shrink-0">+{tu.defenseBonus}</span>
                      </div>
                      <div className="flex items-center justify-between text-[7px] text-zinc-400 mt-0.5">
                        <span>{tu.tier}</span>
                        <span className={equipped ? 'text-white font-bold' : unlocked ? 'text-zinc-300' : 'text-zinc-600'}>
                          {equipped ? 'EQUIP' : unlocked ? 'OWNED' : 'LOCKED'}
                        </span>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* 3 Shields */}
            <div className="bg-zinc-950 border border-zinc-800 rounded p-1.5 space-y-1">
              <div className="flex items-center justify-between text-[7px] font-bold uppercase text-zinc-400 px-0.5">
                <span>SHIELDS ([SHIFT/L] PERFECT BLOCK)</span>
                <span className="text-white">{equippedShield?.displayName}</span>
              </div>
              <div className="grid grid-cols-3 gap-1">
                {allShields.map(sh => {
                  const unlocked = shadowEngine.isShieldUnlocked(sh.slug);
                  const equipped = shadowEngine.equippedShieldSlug === sh.slug;
                  return (
                    <button
                      key={sh.slug}
                      onClick={() => {
                        if (unlocked) {
                          shadowEngine.equipShield(sh.slug);
                          soundEngine.playChimeSFX();
                        } else {
                          soundEngine.playTextBeepSFX();
                        }
                      }}
                      className={`p-1.5 rounded border text-left transition-colors ${
                        equipped
                          ? 'bg-[#DE2626]/25 border-[#DE2626] text-white cursor-pointer'
                          : unlocked
                          ? 'bg-black border-zinc-700 hover:border-white text-white cursor-pointer'
                          : 'bg-black/40 border-zinc-900 text-zinc-500 opacity-60 cursor-pointer'
                      }`}
                    >
                      <div className="text-[8px] font-bold uppercase truncate">{sh.displayName}</div>
                      <div className="flex items-center justify-between text-[7px] text-zinc-400 mt-0.5">
                        <span className="text-white font-bold">{Math.round(sh.blockAbsorptionPct * 100)}%</span>
                        <span className={equipped ? 'text-[#DE2626] font-bold' : 'text-zinc-500'}>
                          {equipped ? 'EQ' : unlocked ? 'OK' : '🔒'}
                        </span>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        )}

        {/* TAB 3: COMPACT BEJSON QUEST LOG */}
        {activeTab === 'quests' && (
          <div className="bg-zinc-950 border border-zinc-800 rounded p-1.5 space-y-1 max-h-36 overflow-y-auto">
            {quests.map(({ def, state }) => {
              const stage = def.stages[Math.min(state.currentStageIndex, Math.max(0, def.stages.length - 1))];
              return (
                <div key={def.slug} className="bg-black border border-zinc-800 rounded px-2 py-1 flex items-center justify-between gap-2 text-[9px]">
                  <div className="min-w-0">
                    <div className="font-bold text-white truncate">{def.title}</div>
                    <div className="text-zinc-400 truncate">
                      {state.status === 'COMPLETED' ? 'Completed' : stage?.objective_text || def.summary}
                    </div>
                  </div>
                  <span
                    className={`px-1.5 py-0.5 rounded text-[8px] font-bold uppercase shrink-0 ${
                      state.status === 'COMPLETED'
                        ? 'bg-emerald-700 text-white'
                        : state.status === 'ACTIVE'
                        ? 'bg-[#DE2626] text-white'
                        : 'bg-zinc-800 text-zinc-400'
                    }`}
                  >
                    {state.status}
                  </span>
                </div>
              );
            })}
          </div>
        )}

        {/* Compact Footer Actions */}
        <div className="flex justify-between items-center pt-1 border-t border-zinc-800 text-[8px] text-zinc-500">
          <span>[Q/E] TAB · [ENTER] CLOSE</span>
          <div className="flex items-center gap-1">
            {onWarpToDebug && isDebugMode && (
              <button
                onClick={() => {
                  soundEngine.playChimeSFX();
                  onWarpToDebug();
                }}
                className="px-2 py-1 bg-zinc-950 hover:bg-zinc-800 text-amber-400 border border-amber-600/50 text-[8px] font-bold uppercase rounded cursor-pointer flex items-center gap-1"
              >
                <Compass className="w-2.5 h-2.5" /> DEBUG
              </button>
            )}
            {onExitToTitle && (
              <button
                onClick={onExitToTitle}
                className="px-2 py-1 bg-zinc-950 hover:bg-zinc-800 text-white border border-[#DE2626] text-[8px] font-bold uppercase rounded cursor-pointer"
              >
                EXIT
              </button>
            )}
            <button
              onClick={onClose}
              className="px-3 py-1 bg-[#DE2626] hover:bg-red-700 text-white text-[8px] font-bold uppercase rounded cursor-pointer"
            >
              CLOSE
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
