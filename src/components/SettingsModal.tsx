/**
 * Library:         SettingsModal.tsx
 * Module Purpose:  Full-Screen Overlay Engine Settings & Gemini API Key Governance Modal
 * Author:          Elton Boehnen · boehnenelton2024@gmail.com
 * Relational_ID:   105a0008-2026-1025-9999-000000000112
 * Version:         300102
 */

import React, { useState, useEffect } from 'react';
import { X, Key, Tv, Volume2, ShieldCheck, Lock, Wrench } from 'lucide-react';
import { soundEngine } from '../engine/soundEngine';
import { bejsonEngine } from '../engine/bejsonEngine';
import { shadowEngine } from '../lib/lib_bejson_Gaming_shadow_engine';

interface Props {
  isOpen: boolean;
  onClose: () => void;
  crtEnabled: boolean;
  onToggleCrt: () => void;
  isDebugMode?: boolean;
  onToggleDebugMode?: (enabled: boolean) => void;
}

export const SettingsModal: React.FC<Props> = ({
  isOpen,
  onClose,
  crtEnabled,
  onToggleCrt,
  isDebugMode = false,
  onToggleDebugMode
}) => {
  const [activeTab, setActiveTab] = useState<'debug' | 'display' | 'keys'>(
    onToggleDebugMode ? 'debug' : 'display'
  );
  const [enableExternalKeys, setEnableExternalKeys] = useState(false);
  const [customApiKey, setCustomApiKey] = useState('');
  const [isMuted, setIsMuted] = useState(soundEngine.getIsMuted());
  const [isGodMode, setIsGodMode] = useState(bejsonEngine.isGodMode);
  const [debugStatusMsg, setDebugStatusMsg] = useState('');

  useEffect(() => {
    if (isOpen) {
      setIsGodMode(bejsonEngine.isGodMode);
      setDebugStatusMsg('');
      setActiveTab(onToggleDebugMode ? 'debug' : 'display');
    }
  }, [isOpen, onToggleDebugMode]);

  if (!isOpen) return null;

  const toggleMute = () => {
    const next = !isMuted;
    setIsMuted(next);
    soundEngine.setMute(next);
  };

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-50 w-full h-[100dvh] bg-black/95 backdrop-blur-xl flex items-center justify-center p-2 sm:p-4 md:p-8 font-mono text-white select-none overflow-hidden"
    >
      {/* Tabbed Dark Floating Modal Box with Sticky Header/Tabs/Footer & Scrollable Body */}
      <div
        onClick={e => e.stopPropagation()}
        className="bg-black border-2 border-[#DE2626]/80 rounded-2xl max-w-xl w-full max-h-[90dvh] shadow-[0_0_32px_rgba(222,38,38,0.35)] flex flex-col overflow-hidden"
      >
        {/* Pinned Header Bar */}
        <div className="shrink-0 flex items-center justify-between border-b border-white/10 px-4 py-3 sm:px-5 sm:py-3.5 bg-zinc-950">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 bg-[#DE2626]/15 border border-[#DE2626]/40 rounded-lg flex items-center justify-center shrink-0">
              <ShieldCheck className="w-4 h-4 text-[#DE2626]" />
            </div>
            <div className="min-w-0">
              <h2 className="text-xs sm:text-sm font-bold uppercase text-white tracking-wider truncate">
                SYSTEM & DEBUG MENU
              </h2>
              <p className="text-[10px] text-zinc-400 font-sans truncate">
                Sword Slasher 2 · BEJSON 105 Runtime Controls
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 bg-zinc-900 hover:bg-zinc-800 text-zinc-300 hover:text-white rounded-lg border border-white/10 transition-colors cursor-pointer shrink-0 ml-2"
            title="Close Settings"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Pinned 3-Tab Switcher Bar */}
        <div className="shrink-0 grid grid-cols-3 bg-zinc-950 border-b border-white/10 p-1.5 gap-1.5">
          <button
            onClick={() => {
              soundEngine.playChimeSFX();
              setActiveTab('debug');
            }}
            className={`py-2 px-2 rounded-lg text-[10px] sm:text-xs font-bold uppercase flex items-center justify-center gap-1.5 transition-colors cursor-pointer border ${
              activeTab === 'debug'
                ? 'bg-[#DE2626] text-white border-[#DE2626]'
                : 'bg-zinc-900 text-zinc-400 border-white/5 hover:text-white hover:border-white/20'
            }`}
          >
            <Wrench className="w-3.5 h-3.5 shrink-0" />
            <span>DEBUG</span>
          </button>
          <button
            onClick={() => {
              soundEngine.playChimeSFX();
              setActiveTab('display');
            }}
            className={`py-2 px-2 rounded-lg text-[10px] sm:text-xs font-bold uppercase flex items-center justify-center gap-1.5 transition-colors cursor-pointer border ${
              activeTab === 'display'
                ? 'bg-[#DE2626] text-white border-[#DE2626]'
                : 'bg-zinc-900 text-zinc-400 border-white/5 hover:text-white hover:border-white/20'
            }`}
          >
            <Tv className="w-3.5 h-3.5 shrink-0" />
            <span>DISPLAY</span>
          </button>
          <button
            onClick={() => {
              soundEngine.playChimeSFX();
              setActiveTab('keys');
            }}
            className={`py-2 px-2 rounded-lg text-[10px] sm:text-xs font-bold uppercase flex items-center justify-center gap-1.5 transition-colors cursor-pointer border ${
              activeTab === 'keys'
                ? 'bg-[#DE2626] text-white border-[#DE2626]'
                : 'bg-zinc-900 text-zinc-400 border-white/5 hover:text-white hover:border-white/20'
            }`}
          >
            <Key className="w-3.5 h-3.5 shrink-0" />
            <span>API KEYS</span>
          </button>
        </div>

        {/* Vertically Scrollable Active Tab Body */}
        <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain touch-pan-y p-4 sm:p-5 bg-black">
          {/* TAB 1: DEBUG WORLD, WARPS & STORY STATE */}
          {activeTab === 'debug' && (
            <div className="space-y-3.5">
              <div className="bg-zinc-950 p-3.5 border border-white/10 rounded-xl space-y-3">
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2 text-xs font-bold text-white uppercase tracking-wider">
                      <Wrench className="w-4 h-4 text-[#DE2626] shrink-0" /> DEBUG MODE SWITCH
                    </div>
                    <p className="text-[11px] text-zinc-400 font-sans mt-0.5">
                      Isolate debug testing chamber from Main World campaign.
                    </p>
                  </div>
                  <button
                    onClick={() => onToggleDebugMode && onToggleDebugMode(!isDebugMode)}
                    disabled={!onToggleDebugMode}
                    className={`px-3.5 py-2 text-xs font-bold rounded-lg transition-all border font-mono shrink-0 ${
                      !onToggleDebugMode
                        ? 'bg-zinc-900 text-zinc-600 border-white/5 cursor-not-allowed'
                        : isDebugMode
                        ? 'bg-[#DE2626] text-white border-[#DE2626] cursor-pointer'
                        : 'bg-zinc-900 text-white border-white/20 hover:border-white cursor-pointer'
                    }`}
                  >
                    {isDebugMode ? 'DEBUG: ON' : 'DEBUG: OFF'}
                  </button>
                </div>

                <div className="bg-black p-2.5 rounded-lg border border-white/10 flex flex-wrap items-center justify-between gap-2 text-[11px]">
                  <span className="text-zinc-400 font-mono">ACTIVE REALM:</span>
                  <span className={`font-bold font-mono ${isDebugMode ? 'text-[#DE2626]' : 'text-white'}`}>
                    {isDebugMode ? '[DEBUG WORLD] TEST CHAMBER' : '[MAIN WORLD] CAMPAIGN REALM'}
                  </span>
                </div>
              </div>

              {/* Cheats & Refills */}
              <div className="bg-zinc-950 p-3.5 border border-white/10 rounded-xl space-y-2.5">
                <div className="text-[10px] font-bold text-zinc-400 uppercase tracking-wider">
                  PLAYER OVERRIDES
                </div>
                <div className="grid grid-cols-3 gap-2">
                  <button
                    onClick={() => {
                      const next = !isGodMode;
                      bejsonEngine.isGodMode = next;
                      setIsGodMode(next);
                      setDebugStatusMsg(next ? 'GOD MODE ENABLED' : 'GOD MODE DISABLED');
                      soundEngine.playChimeSFX();
                    }}
                    className={`px-2 py-2.5 text-[10px] font-bold rounded-lg border font-mono cursor-pointer transition-all ${
                      isGodMode
                        ? 'bg-[#DE2626] text-white border-[#DE2626]'
                        : 'bg-black text-white border-white/15 hover:border-white/40'
                    }`}
                  >
                    {isGodMode ? 'GOD: ON' : 'GOD: OFF'}
                  </button>
                  <button
                    onClick={() => {
                      bejsonEngine.fullHeal();
                      setDebugStatusMsg('HP 120/120 · MP 100/100 RESTORED');
                      soundEngine.playHeartPickupSFX();
                    }}
                    className="px-2 py-2.5 text-[10px] font-bold rounded-lg border border-white/15 hover:border-white/40 bg-black text-white font-mono cursor-pointer"
                  >
                    FULL HEAL
                  </button>
                  <button
                    onClick={() => {
                      shadowEngine.refillAll();
                      setDebugStatusMsg('AMMO, BOMBS & RUPEES REFILLED');
                      soundEngine.playChimeSFX();
                    }}
                    className="px-2 py-2.5 text-[10px] font-bold rounded-lg border border-white/15 hover:border-white/40 bg-black text-white font-mono cursor-pointer"
                  >
                    REFILL AMMO
                  </button>
                </div>
              </div>

              {/* Realm Warps */}
              <div className="bg-zinc-950 p-3.5 border border-white/10 rounded-xl space-y-2.5">
                <div className="text-[10px] font-bold text-zinc-400 uppercase tracking-wider">
                  QUICK WARP LOCATIONS
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    onClick={() => {
                      if (onToggleDebugMode) onToggleDebugMode(true);
                      setDebugStatusMsg('WARPED -> DEBUG CHAMBER');
                    }}
                    className="px-3 py-2 text-[10px] font-bold font-mono bg-black text-zinc-200 border border-white/15 hover:border-white/40 rounded-lg cursor-pointer"
                  >
                    DEBUG ROOM
                  </button>
                  <button
                    onClick={() => {
                      if (isDebugMode && onToggleDebugMode) onToggleDebugMode(false);
                      bejsonEngine.currentLevelSlug = 'shadow_cave';
                      bejsonEngine.playerX = 256;
                      bejsonEngine.playerY = 256;
                      bejsonEngine.cutsceneVM.notifyLevelChanged('shadow_cave');
                      setDebugStatusMsg('WARPED -> SHADOW CAVE');
                      soundEngine.playChimeSFX();
                    }}
                    className="px-3 py-2 text-[10px] font-bold font-mono bg-black text-zinc-200 border border-white/15 hover:border-white/40 rounded-lg cursor-pointer"
                  >
                    SHADOW CAVE
                  </button>
                  <button
                    onClick={() => {
                      if (isDebugMode && onToggleDebugMode) onToggleDebugMode(false);
                      bejsonEngine.currentLevelSlug = 'overworld_grid';
                      bejsonEngine.playerX = 1792;
                      bejsonEngine.playerY = 1808;
                      bejsonEngine.cutsceneVM.notifyLevelChanged('overworld_grid');
                      setDebugStatusMsg('WARPED -> OVERWORLD 8x8');
                      soundEngine.playChimeSFX();
                    }}
                    className="px-3 py-2 text-[10px] font-bold font-mono bg-black text-zinc-200 border border-white/15 hover:border-white/40 rounded-lg cursor-pointer"
                  >
                    OVERWORLD
                  </button>
                  <button
                    onClick={() => {
                      if (isDebugMode && onToggleDebugMode) onToggleDebugMode(false);
                      bejsonEngine.currentLevelSlug = 'overworld_grid';
                      bejsonEngine.playerX = 256;
                      bejsonEngine.playerY = 3912;
                      bejsonEngine.cutsceneVM.notifyLevelChanged('overworld_grid');
                      setDebugStatusMsg('WARPED -> CASTLE EXT. (0x38)');
                      soundEngine.playChimeSFX();
                    }}
                    className="px-3 py-2 text-[10px] font-bold font-mono bg-black text-white border border-[#DE2626] hover:bg-[#DE2626] rounded-lg cursor-pointer transition-colors"
                  >
                    CASTLE 0x38
                  </button>
                </div>
              </div>

              {/* Story State & Intro Replay */}
              <div className="bg-zinc-950 p-3.5 border border-white/10 rounded-xl space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2 text-[10px] font-mono">
                  <span className="text-zinc-400">
                    STORYLINE: <strong className="text-white">{bejsonEngine.worldState.getStorylineStep()}</strong> · FLAGS:{' '}
                    <strong className="text-white">
                      {Object.values(bejsonEngine.worldState.getAllFlags()).filter(Boolean).length}
                    </strong>
                  </span>
                  <div className="flex items-center gap-1.5">
                    <button
                      onClick={() => {
                        if (isDebugMode && onToggleDebugMode) onToggleDebugMode(false);
                        bejsonEngine.worldState.setFlag('intro_cave_awakening_done', false);
                        bejsonEngine.cutsceneVM.resetSession();
                        bejsonEngine.dialogEngine.close();
                        bejsonEngine.currentLevelSlug = 'shadow_cave';
                        bejsonEngine.playerX = 256;
                        bejsonEngine.playerY = 256;
                        bejsonEngine.cutsceneVM.notifyLevelChanged('shadow_cave');
                        bejsonEngine.cutsceneVM.queueCutscene('cs_shadow_awakening');
                        soundEngine.playGanonCallSFX();
                        onClose();
                      }}
                      className="px-2.5 py-1.5 text-[9px] font-mono font-bold uppercase bg-[#DE2626] hover:bg-red-700 text-white border border-[#DE2626] rounded cursor-pointer transition-colors"
                    >
                      REPLAY INTRO
                    </button>
                    <button
                      onClick={() => {
                        bejsonEngine.worldState.resetToDefaults();
                        bejsonEngine.cutsceneVM.resetSession();
                        bejsonEngine.dialogEngine.close();
                        shadowEngine.resetUnlockedYItems();
                        setDebugStatusMsg('WORLD STATE, CHESTS & CUTSCENE TRIGGERS RESET');
                        soundEngine.playChimeSFX();
                      }}
                      className="px-2.5 py-1.5 text-[9px] font-mono font-bold uppercase bg-black text-white border border-[#DE2626]/70 hover:bg-[#DE2626] rounded cursor-pointer transition-colors"
                    >
                      RESET STORY
                    </button>
                  </div>
                </div>
                {bejsonEngine.worldState.getTrackedQuestSummary(bejsonEngine.currentLevelSlug) && (
                  <div className="text-[10px] font-mono text-zinc-300 bg-black border border-white/10 rounded px-2.5 py-2">
                    <span className="text-[#DE2626] font-bold">QUEST:</span>{' '}
                    {bejsonEngine.worldState.getTrackedQuestSummary(bejsonEngine.currentLevelSlug)?.title} —{' '}
                    <span className="text-zinc-400">
                      {bejsonEngine.worldState.getTrackedQuestSummary(bejsonEngine.currentLevelSlug)?.objectiveText}
                    </span>
                  </div>
                )}
              </div>

              {debugStatusMsg && (
                <div className="text-[10px] font-mono text-white bg-zinc-950 border border-[#DE2626] px-3 py-2 rounded-lg">
                  {debugStatusMsg}
                </div>
              )}
            </div>
          )}

          {/* TAB 2: DISPLAY & AUDIO CONFIGURATION */}
          {activeTab === 'display' && (
            <div className="space-y-4 bg-zinc-950 p-4 sm:p-5 border border-white/10 rounded-xl">
              <h3 className="text-xs font-bold text-zinc-400 uppercase tracking-wider">
                DISPLAY & AUDIO CONFIGURATION
              </h3>

              <div className="flex items-center justify-between gap-3 py-2">
                <span className="text-xs text-zinc-200 flex items-center gap-2">
                  <Tv className="w-4 h-4 text-[#DE2626] shrink-0" /> RETRO CRT SCANLINES
                </span>
                <button
                  onClick={onToggleCrt}
                  className={`px-4 py-2 text-xs font-bold rounded-lg cursor-pointer transition-colors border shrink-0 ${
                    crtEnabled
                      ? 'bg-[#DE2626] text-white border-[#DE2626]'
                      : 'bg-black text-zinc-400 border-white/15 hover:text-white'
                  }`}
                >
                  {crtEnabled ? 'ENABLED' : 'DISABLED'}
                </button>
              </div>

              <div className="flex items-center justify-between gap-3 pt-4 border-t border-white/10">
                <span className="text-xs text-zinc-200 flex items-center gap-2">
                  <Volume2 className="w-4 h-4 text-[#DE2626] shrink-0" /> CHIPTUNE SOUNDTRACK
                </span>
                <button
                  onClick={toggleMute}
                  className={`px-4 py-2 text-xs font-bold rounded-lg cursor-pointer transition-colors border shrink-0 ${
                    !isMuted
                      ? 'bg-emerald-600 text-white border-emerald-500'
                      : 'bg-black text-zinc-400 border-white/15 hover:text-white'
                  }`}
                >
                  {!isMuted ? 'AUDIO ON' : 'MUTED'}
                </button>
              </div>
            </div>
          )}

          {/* TAB 3: GEMINI API KEY GOVERNANCE (§11.2 Policy Standard) */}
          {activeTab === 'keys' && (
            <div className="space-y-4 bg-zinc-950 p-4 sm:p-5 border border-white/10 rounded-xl">
              <div className="flex items-center gap-2 text-xs font-bold text-white uppercase">
                <Key className="w-4 h-4 text-[#DE2626]" /> GEMINI API KEY GOVERNANCE
              </div>

              <p className="text-[11px] text-zinc-400 leading-relaxed font-sans bg-black p-3 rounded-lg border border-white/10">
                Default runtime utilizes built-in Google AI Studio credentials. Custom external API key slots remain locked by default.
              </p>

              {/* Policy Mandatory Checkbox */}
              <label className="flex items-center gap-3 text-xs text-zinc-200 cursor-pointer pt-1">
                <input
                  type="checkbox"
                  checked={enableExternalKeys}
                  onChange={e => setEnableExternalKeys(e.target.checked)}
                  className="w-4 h-4 accent-[#DE2626] rounded cursor-pointer"
                />
                <span className="font-bold text-white">[ ] Enable External Custom Keys</span>
              </label>

              {enableExternalKeys ? (
                <div className="space-y-2 pt-2">
                  <label className="text-[11px] text-zinc-400 block font-mono">Custom Gemini API Key Slot 1:</label>
                  <input
                    type="password"
                    placeholder="AIzaSy..."
                    value={customApiKey}
                    onChange={e => setCustomApiKey(e.target.value)}
                    className="w-full bg-black border border-white/15 text-xs px-3 py-2.5 rounded-lg text-white font-mono focus:outline-none focus:border-[#DE2626]"
                  />
                </div>
              ) : (
                <div className="flex items-center gap-2 text-[11px] text-emerald-400 bg-emerald-950/30 p-3 rounded-lg border border-emerald-800/40">
                  <Lock className="w-3.5 h-3.5 shrink-0" /> Using Default Google AI Studio Credentials
                </div>
              )}
            </div>
          )}
        </div>

        {/* Pinned Footer Close Button */}
        <div className="shrink-0 flex justify-end px-4 py-3 sm:px-5 border-t border-white/10 bg-zinc-950">
          <button
            onClick={onClose}
            className="px-6 py-2 bg-[#DE2626] hover:bg-red-700 text-white font-mono text-xs font-bold uppercase rounded-xl cursor-pointer transition-colors shadow-lg"
          >
            SAVE & CLOSE
          </button>
        </div>
      </div>
    </div>
  );
};
