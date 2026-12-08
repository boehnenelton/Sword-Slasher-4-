/**
 * Library:         lib_bejson_Gaming_cutscene_vm.ts
 * Family:          Gaming
 * Module Purpose:  Cooperative Per-Frame Cutscene Bytecode VM, 3-Phase Conditional Trigger Dispatcher & A* Actor Director
 * Architecture:    SNES FF6/Chrono Trigger/SMRPG/ALttP hybrid — 100% BEJSON 105a Schema Driven, Zero Hardcoded Story Data
 * Version:         1.0.0
 * Release_Version: 300
 * Date:            2026-12-04
 * Author:          Elton Boehnen · boehnenelton2024@gmail.com · boehnenelton2024.pages.dev · github.com/boehnenelton
 * Format_Creator:  Elton Boehnen
 * RELATIONAL_ID:   7b41c92a-3f55-4b78-9d21-105a00000104
 */

import { bejsonCore, BejsonDocument } from './lib_bejson_Gaming_core_adapter';
import {
  E_GAMING_CUTSCENE_NOT_FOUND,
  E_GAMING_TRIGGER_INVALID
} from './lib_bejson_Gaming_bejson_errors';
import { GridPathfinder, WorldWaypoint } from './lib_bejson_Gaming_pathfinding';
import {
  ConditionAST,
  ConditionEvalContext,
  StateEffectOp,
  WorldStateManager
} from './lib_bejson_Gaming_world_state';
import { BejsonDialogEngine } from './lib_bejson_Gaming_dialog_engine';

export type TriggerHookType = 'ON_MAP_LOAD' | 'ON_TOUCH' | 'ON_INTERACT' | 'ON_STATE_CHANGE';

export interface TriggerBounds {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface ConditionalTriggerDef {
  uuid: string;
  hookType: TriggerHookType;
  slug: string;
  levelSlug: string;
  priority: number;
  bounds: TriggerBounds | null;
  condition: ConditionAST | null;
  actionType: 'RUN_CUTSCENE' | 'OPEN_DIALOG' | 'MUTATE_STATE' | 'WARP_LEVEL';
  targetSlug: string;
  onceFlagKey: string | null;
  cooldownFrames: number;
  enabled: boolean;
}

export interface CutsceneActorCastDef {
  actor_id: string;
  display_name: string;
  archetype: 'guard' | 'slime' | 'shadow' | 'herald';
  spawn_tile_x: number;
  spawn_tile_y: number;
  facing: 'UP' | 'DOWN' | 'LEFT' | 'RIGHT';
  color_hex?: string;
  despawn_on_end?: boolean;
}

export interface CutsceneOpcode {
  op: string;
  [key: string]: any;
}

export interface CutsceneDef {
  uuid: string;
  mode: 'LOCKING_CINEMATIC' | 'AMBIENT_PARALLEL' | 'MAP_INTRO';
  slug: string;
  title: string;
  levelSlug: string;
  skippable: boolean;
  letterbox: boolean;
  actorCast: CutsceneActorCastDef[];
  opcodes: CutsceneOpcode[];
}

export interface CutsceneActorInstance {
  actorId: string;
  displayName: string;
  archetype: string;
  x: number;
  y: number;
  facing: 'UP' | 'DOWN' | 'LEFT' | 'RIGHT';
  colorHex: string;
  despawnOnEnd: boolean;
  pathQueue: WorldWaypoint[];
  moveSpeedPx: number;
  emote: string | null;
  emoteTimer: number;
  isMoving: boolean;
  lastComputedPath: WorldWaypoint[];
}

export interface CutscenePPUState {
  fadeAlpha: number;
  fadeStartAlpha: number;
  fadeTargetAlpha: number;
  fadeColorHex: string;
  fadeFrame: number;
  fadeDuration: number;
  letterboxProgress: number; // 0..1
  irisActive: boolean;
  irisMode: 'OPEN' | 'CLOSE';
  irisProgress: number; // 0..1
  irisCenterX: number;
  irisCenterY: number;
  irisFrame: number;
  irisDuration: number;
  // SNES MOSAIC ($2106) block pixelation pulse (1..16)
  mosaicActive: boolean;
  mosaicBlockSize: number;
  mosaicMaxBlock: number;
  mosaicFrame: number;
  mosaicDuration: number;
  // SNES CGADSUB ($2131) Color Math atmospheric tint + drifting fog bands
  colorMathActive: boolean;
  colorMathColorHex: string;
  colorMathAlpha: number;
  colorMathStartAlpha: number;
  colorMathTargetAlpha: number;
  colorMathFrame: number;
  colorMathDuration: number;
  colorMathFogBands: boolean;
  // SNES HDMA scanline shimmer wave
  hdmaWaveActive: boolean;
  hdmaWaveAmplitude: number;
  hdmaWaveColorHex: string;
  hdmaWaveFrame: number;
  hdmaWaveDuration: number;
  // Curved Eyelid Awakening Wipe (0 = shut pitch black, 1 = fully open)
  eyelidOpen: number;
  eyelidStartOpen: number;
  eyelidTargetOpen: number;
  eyelidFrame: number;
  eyelidDuration: number;
  eyelidGlowEyes: boolean;
  // Dynamic World Ambient Darkness & Radial Point-Light Fade-In (0 = lit, 1 = pitch black)
  ambientDarkness: number;
  ambientStartDarkness: number;
  ambientTargetDarkness: number;
  ambientFrame: number;
  ambientDuration: number;
  ambientLitLights: number;
  ambientLightRadiusScale: number;
  // Full-Canvas Dream / Vision Overlay (e.g. BED_ILLUSION)
  sceneOverlayMode: 'NONE' | 'BED_ILLUSION';
  sceneOverlayAlpha: number;
  sceneOverlayStartAlpha: number;
  sceneOverlayTargetAlpha: number;
  sceneOverlayGlitch: number;
  sceneOverlayStartGlitch: number;
  sceneOverlayTargetGlitch: number;
  sceneOverlayFrame: number;
  sceneOverlayDuration: number;
  // World-Space Floor Ritual Sigil (e.g. PENTAGRAM)
  floorSigilStyle: 'NONE' | 'PENTAGRAM';
  floorSigilX: number;
  floorSigilY: number;
  floorSigilRadius: number;
  floorSigilGlow: number;
  floorSigilStartGlow: number;
  floorSigilTargetGlow: number;
  floorSigilFrame: number;
  floorSigilDuration: number;
  floorSigilLitCandles: number;
  floorSigilColorHex: string;
  // Spectral Voice Echo Presence (hovering crimson eyes / dark mist)
  echoAlpha: number;
  echoStartAlpha: number;
  echoTargetAlpha: number;
  echoColorHex: string;
  echoFrame: number;
  echoDuration: number;
  // Scripted Player Posture Override
  playerPose: 'STANDING' | 'SITTING_RITUAL' | 'RISING' | 'SLEEPING';
  banner: {
    title: string;
    subtitle: string;
    timer: number;
    maxTimer: number;
  } | null;
}

export interface CutsceneCameraOverride {
  active: boolean;
  x: number;
  y: number;
  startX: number;
  startY: number;
  targetX: number;
  targetY: number;
  frame: number;
  duration: number;
  returningToPlayer: boolean;
}

export interface CutsceneRuntimeBridge {
  getLevelSlug: () => string;
  getPlayerPos: () => { x: number; y: number };
  setPlayerPos: (x: number, y: number) => void;
  getPlayerFacing: () => 'UP' | 'DOWN' | 'LEFT' | 'RIGHT';
  setPlayerFacing: (dir: 'UP' | 'DOWN' | 'LEFT' | 'RIGHT') => void;
  getTileSizePx: () => number;
  isTileWalkable: (col: number, row: number) => boolean;
  getEvalContext: () => ConditionEvalContext;
  playSfx: (sfxName: string) => void;
  triggerShake: (intensity: number, durationSec: number) => void;
  triggerFlash: (colorHex: string, alpha: number, durationSec: number) => void;
  unlockItem?: (itemSlug: string) => void;
  warpLevel?: (levelSlug: string, spawnX: number, spawnY: number) => void;
}

export class CutsceneDirectorVM {
  private cutscenes: Map<string, CutsceneDef> = new Map();
  private triggers: ConditionalTriggerDef[] = [];
  private triggerCooldowns: Map<string, number> = new Map();

  // Active VM Execution State
  private activeCutscene: CutsceneDef | null = null;
  private pc: number = 0;
  private labels: Map<string, number> = new Map();
  private waitFrames: number = 0;
  private waitingMode:
    | 'NONE'
    | 'DIALOG'
    | 'ACTORS'
    | 'CAMERA'
    | 'FADE'
    | 'IRIS'
    | 'BANNER'
    | 'MOSAIC'
    | 'COLOR_MATH'
    | 'HDMA_WAVE'
    | 'EYELID'
    | 'AMBIENT_LIGHT'
    | 'SCENE_OVERLAY'
    | 'FLOOR_SIGIL'
    | 'ECHO' = 'NONE';
  private waitingActorId: string | null = null;
  private elapsedCutsceneFrames: number = 0;
  private playbackSpeed: 1 | 2 | 4 = 1;
  private queuedCutsceneSlug: string | null = null;
  private mosaicScratchCanvas: HTMLCanvasElement | null = null;
  private lightingScratchCanvas: HTMLCanvasElement | null = null;

  // Dynamic Cutscene Actor Packets & Player Path Queue
  private cutsceneActors: Map<string, CutsceneActorInstance> = new Map();
  private playerPathQueue: WorldWaypoint[] = [];
  private playerPathSpeed: number = 2.0;

  // Camera Override & SNES PPU State
  public camera: CutsceneCameraOverride = {
    active: false,
    x: 0,
    y: 0,
    startX: 0,
    startY: 0,
    targetX: 0,
    targetY: 0,
    frame: 0,
    duration: 0,
    returningToPlayer: false
  };

  public ppu: CutscenePPUState = {
    fadeAlpha: 0,
    fadeStartAlpha: 0,
    fadeTargetAlpha: 0,
    fadeColorHex: '#000000',
    fadeFrame: 0,
    fadeDuration: 0,
    letterboxProgress: 0,
    irisActive: false,
    irisMode: 'OPEN',
    irisProgress: 1,
    irisCenterX: 0,
    irisCenterY: 0,
    irisFrame: 0,
    irisDuration: 0,
    mosaicActive: false,
    mosaicBlockSize: 1,
    mosaicMaxBlock: 12,
    mosaicFrame: 0,
    mosaicDuration: 0,
    colorMathActive: false,
    colorMathColorHex: '#DE2626',
    colorMathAlpha: 0,
    colorMathStartAlpha: 0,
    colorMathTargetAlpha: 0,
    colorMathFrame: 0,
    colorMathDuration: 0,
    colorMathFogBands: false,
    hdmaWaveActive: false,
    hdmaWaveAmplitude: 4,
    hdmaWaveColorHex: '#38bdf8',
    hdmaWaveFrame: 0,
    hdmaWaveDuration: 0,
    eyelidOpen: 1,
    eyelidStartOpen: 1,
    eyelidTargetOpen: 1,
    eyelidFrame: 0,
    eyelidDuration: 0,
    eyelidGlowEyes: false,
    ambientDarkness: 0,
    ambientStartDarkness: 0,
    ambientTargetDarkness: 0,
    ambientFrame: 0,
    ambientDuration: 0,
    ambientLitLights: 9,
    ambientLightRadiusScale: 1,
    sceneOverlayMode: 'NONE',
    sceneOverlayAlpha: 0,
    sceneOverlayStartAlpha: 0,
    sceneOverlayTargetAlpha: 0,
    sceneOverlayGlitch: 0,
    sceneOverlayStartGlitch: 0,
    sceneOverlayTargetGlitch: 0,
    sceneOverlayFrame: 0,
    sceneOverlayDuration: 0,
    floorSigilStyle: 'NONE',
    floorSigilX: 256,
    floorSigilY: 256,
    floorSigilRadius: 52,
    floorSigilGlow: 0,
    floorSigilStartGlow: 0,
    floorSigilTargetGlow: 0,
    floorSigilFrame: 0,
    floorSigilDuration: 0,
    floorSigilLitCandles: 0,
    floorSigilColorHex: '#DE2626',
    echoAlpha: 0,
    echoStartAlpha: 0,
    echoTargetAlpha: 0,
    echoColorHex: '#DE2626',
    echoFrame: 0,
    echoDuration: 0,
    playerPose: 'STANDING',
    banner: null
  };

  private lastMapLoadLevel: string | null = null;

  public queueCutscene(slug: string): void {
    this.queuedCutsceneSlug = slug;
  }

  public getPlaybackSpeed(): 1 | 2 | 4 {
    return this.playbackSpeed;
  }

  public cyclePlaybackSpeed(): 1 | 2 | 4 {
    this.playbackSpeed = this.playbackSpeed === 1 ? 2 : this.playbackSpeed === 2 ? 4 : 1;
    return this.playbackSpeed;
  }

  public getDebugTelemetry(): {
    slug: string;
    title: string;
    pc: number;
    totalOps: number;
    activeOp: string;
    elapsedFrames: number;
    waitingMode: string;
    speed: 1 | 2 | 4;
    actorCount: number;
  } | null {
    if (!this.activeCutscene) return null;
    const opIdx = Math.max(0, Math.min(this.activeCutscene.opcodes.length - 1, this.pc - 1));
    return {
      slug: this.activeCutscene.slug,
      title: this.activeCutscene.title,
      pc: this.pc,
      totalOps: this.activeCutscene.opcodes.length,
      activeOp: this.activeCutscene.opcodes[opIdx]?.op || 'IDLE',
      elapsedFrames: this.elapsedCutsceneFrames,
      waitingMode: this.waitingMode,
      speed: this.playbackSpeed,
      actorCount: this.cutsceneActors.size
    };
  }

  /**
   * Load cutscenes and triggers BEJSON 105a documents using O(1) Field Map Cache.
   */
  public loadFromDocuments(cutscenesDoc?: BejsonDocument, triggersDoc?: BejsonDocument): void {
    this.cutscenes.clear();
    this.triggers = [];
    this.triggerCooldowns.clear();

    if (cutscenesDoc && cutscenesDoc.Values) {
      for (const row of cutscenesDoc.Values) {
        const slug = String(bejsonCore.getFieldValue('cutscenes', row, 'cs_slug_code') || '').trim();
        if (!slug) continue;

        let cast: CutsceneActorCastDef[] = [];
        try {
          const rawCast = bejsonCore.getFieldValue('cutscenes', row, 'cs_actor_cast_json');
          cast = rawCast ? JSON.parse(String(rawCast)) : [];
        } catch (_) {}

        let opcodes: CutsceneOpcode[] = [];
        try {
          const rawOps = bejsonCore.getFieldValue('cutscenes', row, 'cs_script_opcodes_json');
          opcodes = rawOps ? JSON.parse(String(rawOps)) : [];
        } catch (_) {}

        this.cutscenes.set(slug, {
          uuid: String(bejsonCore.getFieldValue('cutscenes', row, 'cs_uuid') || ''),
          mode: String(bejsonCore.getFieldValue('cutscenes', row, 'cs_mode_type') || 'LOCKING_CINEMATIC') as CutsceneDef['mode'],
          slug,
          title: String(bejsonCore.getFieldValue('cutscenes', row, 'cs_display_title') || slug),
          levelSlug: String(bejsonCore.getFieldValue('cutscenes', row, 'cs_lvl_slug_code') || ''),
          skippable: Boolean(bejsonCore.getFieldValue('cutscenes', row, 'cs_skippable_flag')),
          letterbox: Boolean(bejsonCore.getFieldValue('cutscenes', row, 'cs_letterbox_flag')),
          actorCast: cast,
          opcodes
        });
      }
    }

    if (triggersDoc && triggersDoc.Values) {
      for (const row of triggersDoc.Values) {
        const slug = String(bejsonCore.getFieldValue('triggers', row, 'trg_slug_code') || '').trim();
        if (!slug) continue;

        let bounds: TriggerBounds | null = null;
        try {
          const rawB = bejsonCore.getFieldValue('triggers', row, 'trg_bounds_json');
          bounds = rawB ? JSON.parse(String(rawB)) : null;
        } catch (_) {}

        let condition: ConditionAST | null = null;
        try {
          const rawC = bejsonCore.getFieldValue('triggers', row, 'trg_condition_json');
          condition = rawC ? JSON.parse(String(rawC)) : null;
        } catch (_) {}

        const rawOnce = bejsonCore.getFieldValue('triggers', row, 'trg_once_flag_key');

        this.triggers.push({
          uuid: String(bejsonCore.getFieldValue('triggers', row, 'trg_uuid') || ''),
          hookType: String(bejsonCore.getFieldValue('triggers', row, 'trg_hook_type') || 'ON_TOUCH') as TriggerHookType,
          slug,
          levelSlug: String(bejsonCore.getFieldValue('triggers', row, 'trg_lvl_slug_code') || ''),
          priority: Number(bejsonCore.getFieldValue('triggers', row, 'trg_priority_int') || 0),
          bounds,
          condition,
          actionType: String(bejsonCore.getFieldValue('triggers', row, 'trg_action_type') || 'RUN_CUTSCENE') as ConditionalTriggerDef['actionType'],
          targetSlug: String(bejsonCore.getFieldValue('triggers', row, 'trg_target_slug_code') || ''),
          onceFlagKey: rawOnce ? String(rawOnce).trim() : null,
          cooldownFrames: Number(bejsonCore.getFieldValue('triggers', row, 'trg_cooldown_frames') || 0),
          enabled: Boolean(bejsonCore.getFieldValue('triggers', row, 'trg_is_enabled_flag'))
        });
      }
      // Sort descending by priority so high-priority story triggers evaluate first
      this.triggers.sort((a, b) => b.priority - a.priority);
    }
  }

  public isInputLocked(): boolean {
    return this.activeCutscene !== null && this.activeCutscene.mode !== 'AMBIENT_PARALLEL';
  }

  public isCutsceneActive(): boolean {
    return this.activeCutscene !== null;
  }

  public getActiveCutsceneInfo(): { slug: string; title: string; skippable: boolean } | null {
    if (!this.activeCutscene) return null;
    return {
      slug: this.activeCutscene.slug,
      title: this.activeCutscene.title,
      skippable: this.activeCutscene.skippable
    };
  }

  public getCutsceneActors(): CutsceneActorInstance[] {
    return Array.from(this.cutsceneActors.values());
  }

  public getTriggersForLevel(levelSlug: string): ConditionalTriggerDef[] {
    return this.triggers.filter(t => t.enabled && t.levelSlug === levelSlug);
  }

  public notifyLevelChanged(levelSlug: string): void {
    if (this.lastMapLoadLevel !== levelSlug) {
      this.lastMapLoadLevel = null;
    }
  }

  public resetSession(): void {
    this.activeCutscene = null;
    this.pc = 0;
    this.waitFrames = 0;
    this.waitingMode = 'NONE';
    this.waitingActorId = null;
    this.cutsceneActors.clear();
    this.playerPathQueue = [];
    this.camera.active = false;
    this.ppu.fadeAlpha = 0;
    this.ppu.fadeDuration = 0;
    this.ppu.letterboxProgress = 0;
    this.ppu.irisActive = false;
    this.ppu.mosaicActive = false;
    this.ppu.mosaicBlockSize = 1;
    this.ppu.colorMathActive = false;
    this.ppu.colorMathAlpha = 0;
    this.ppu.hdmaWaveActive = false;
    this.ppu.eyelidOpen = 1;
    this.ppu.eyelidDuration = 0;
    this.ppu.eyelidGlowEyes = false;
    this.ppu.ambientDarkness = 0;
    this.ppu.ambientDuration = 0;
    this.ppu.ambientLitLights = 9;
    this.ppu.ambientLightRadiusScale = 1;
    this.ppu.sceneOverlayMode = 'NONE';
    this.ppu.sceneOverlayAlpha = 0;
    this.ppu.sceneOverlayGlitch = 0;
    this.ppu.sceneOverlayDuration = 0;
    this.ppu.floorSigilStyle = 'NONE';
    this.ppu.floorSigilGlow = 0;
    this.ppu.floorSigilDuration = 0;
    this.ppu.floorSigilLitCandles = 0;
    this.ppu.echoAlpha = 0;
    this.ppu.echoDuration = 0;
    this.ppu.playerPose = 'STANDING';
    this.ppu.banner = null;
    this.queuedCutsceneSlug = null;
    this.elapsedCutsceneFrames = 0;
    this.playbackSpeed = 1;
    this.triggerCooldowns.clear();
    this.lastMapLoadLevel = null;
  }

  // ---- 3-Phase Trigger Evaluation (Startup / Touch / Interact) ----

  public evaluateMapLoadTriggers(
    worldState: WorldStateManager,
    dialogEngine: BejsonDialogEngine,
    bridge: CutsceneRuntimeBridge
  ): boolean {
    const levelSlug = bridge.getLevelSlug();
    if (this.lastMapLoadLevel === levelSlug) return false;
    this.lastMapLoadLevel = levelSlug;

    if (this.activeCutscene || dialogEngine.isOpen()) return false;
    const ctx = bridge.getEvalContext();
    worldState.reconcileQuests(ctx);

    for (const trg of this.triggers) {
      if (!trg.enabled || trg.hookType !== 'ON_MAP_LOAD' || trg.levelSlug !== levelSlug) continue;
      if (!this.canFireTrigger(trg, worldState, ctx)) continue;
      this.fireTrigger(trg, worldState, dialogEngine, bridge);
      return true;
    }
    return false;
  }

  public evaluateTouchTriggers(
    worldState: WorldStateManager,
    dialogEngine: BejsonDialogEngine,
    bridge: CutsceneRuntimeBridge
  ): boolean {
    if (this.activeCutscene || dialogEngine.isOpen()) return false;
    const levelSlug = bridge.getLevelSlug();
    const { x: px, y: py } = bridge.getPlayerPos();
    const ctx = bridge.getEvalContext();

    for (const trg of this.triggers) {
      if (!trg.enabled || trg.hookType !== 'ON_TOUCH' || trg.levelSlug !== levelSlug) continue;
      if (!trg.bounds) continue;
      if (!this.pointInBounds(px, py, trg.bounds)) continue;
      if (!this.canFireTrigger(trg, worldState, ctx)) continue;
      this.fireTrigger(trg, worldState, dialogEngine, bridge);
      return true;
    }
    return false;
  }

  public evaluateInteractTriggers(
    worldState: WorldStateManager,
    dialogEngine: BejsonDialogEngine,
    bridge: CutsceneRuntimeBridge
  ): boolean {
    if (this.activeCutscene || dialogEngine.isOpen()) return false;
    const levelSlug = bridge.getLevelSlug();
    const { x: px, y: py } = bridge.getPlayerPos();
    const facing = bridge.getPlayerFacing();
    const ctx = bridge.getEvalContext();

    // Probe point 14px in front of player + player center
    const probeX = px + (facing === 'RIGHT' ? 14 : facing === 'LEFT' ? -14 : 0);
    const probeY = py + (facing === 'DOWN' ? 14 : facing === 'UP' ? -14 : 0);

    for (const trg of this.triggers) {
      if (!trg.enabled || trg.hookType !== 'ON_INTERACT' || trg.levelSlug !== levelSlug) continue;
      if (!trg.bounds) continue;
      if (!this.pointInBounds(px, py, trg.bounds) && !this.pointInBounds(probeX, probeY, trg.bounds)) continue;
      if (!this.canFireTrigger(trg, worldState, ctx)) continue;
      this.fireTrigger(trg, worldState, dialogEngine, bridge);
      return true;
    }
    return false;
  }

  /**
   * Returns an active nearby ON_INTERACT trigger so the viewport can draw an unobtrusive [A/E] prompt.
   */
  public getNearbyInteractTrigger(
    worldState: WorldStateManager,
    bridge: CutsceneRuntimeBridge
  ): ConditionalTriggerDef | null {
    if (this.activeCutscene) return null;
    const levelSlug = bridge.getLevelSlug();
    const { x: px, y: py } = bridge.getPlayerPos();
    const facing = bridge.getPlayerFacing();
    const ctx = bridge.getEvalContext();
    const probeX = px + (facing === 'RIGHT' ? 14 : facing === 'LEFT' ? -14 : 0);
    const probeY = py + (facing === 'DOWN' ? 14 : facing === 'UP' ? -14 : 0);

    for (const trg of this.triggers) {
      if (!trg.enabled || trg.hookType !== 'ON_INTERACT' || trg.levelSlug !== levelSlug) continue;
      if (!trg.bounds) continue;
      if (!this.pointInBounds(px, py, trg.bounds) && !this.pointInBounds(probeX, probeY, trg.bounds)) continue;
      if (!this.canFireTrigger(trg, worldState, ctx)) continue;
      return trg;
    }
    return null;
  }

  private pointInBounds(x: number, y: number, b: TriggerBounds): boolean {
    return x >= b.x && x <= b.x + b.width && y >= b.y && y <= b.y + b.height;
  }

  private canFireTrigger(
    trg: ConditionalTriggerDef,
    worldState: WorldStateManager,
    ctx: ConditionEvalContext
  ): boolean {
    const cd = this.triggerCooldowns.get(trg.slug) || 0;
    if (cd > 0) return false;
    if (trg.onceFlagKey && worldState.getFlag(trg.onceFlagKey)) return false;
    return worldState.evaluateCondition(trg.condition, ctx);
  }

  private fireTrigger(
    trg: ConditionalTriggerDef,
    worldState: WorldStateManager,
    dialogEngine: BejsonDialogEngine,
    bridge: CutsceneRuntimeBridge
  ): void {
    if (trg.cooldownFrames > 0) {
      this.triggerCooldowns.set(trg.slug, trg.cooldownFrames);
    }

    const ctx = bridge.getEvalContext();
    if (trg.actionType === 'RUN_CUTSCENE') {
      const ok = this.startCutscene(trg.targetSlug, bridge);
      if (ok && trg.onceFlagKey) {
        // Also ensure flag is marked when cutscene finishes or skips; pre-mark only if cutscene itself doesn't set it
      }
    } else if (trg.actionType === 'OPEN_DIALOG') {
      if (trg.onceFlagKey) worldState.setFlag(trg.onceFlagKey, true);
      dialogEngine.openDialog(trg.targetSlug, worldState, ctx);
    } else {
      console.warn(`[${E_GAMING_TRIGGER_INVALID}] Unsupported trigger action '${trg.actionType}'`);
    }
  }

  // ---- Cutscene Lifecycle ----

  public startCutscene(slug: string, bridge: CutsceneRuntimeBridge): boolean {
    const def = this.cutscenes.get(slug);
    if (!def) {
      console.warn(`[${E_GAMING_CUTSCENE_NOT_FOUND}] Cutscene '${slug}' not found`);
      return false;
    }

    this.activeCutscene = def;
    this.pc = 0;
    this.waitFrames = 0;
    this.waitingMode = 'NONE';
    this.waitingActorId = null;
    this.playerPathQueue = [];
    this.cutsceneActors.clear();
    this.labels.clear();

    // Index LABEL opcodes for O(1) BRANCH_IF / JUMP
    def.opcodes.forEach((op, idx) => {
      if (op.op === 'LABEL' && op.name) {
        this.labels.set(String(op.name), idx);
      }
    });

    // Spawn dynamic cutscene actor packets (SMRPG style)
    const tilePx = bridge.getTileSizePx();
    for (const cast of def.actorCast) {
      this.cutsceneActors.set(cast.actor_id, {
        actorId: cast.actor_id,
        displayName: cast.display_name,
        archetype: cast.archetype,
        x: cast.spawn_tile_x * tilePx + tilePx / 2,
        y: cast.spawn_tile_y * tilePx + tilePx / 2,
        facing: cast.facing || 'DOWN',
        colorHex: cast.color_hex || '#2563eb',
        despawnOnEnd: cast.despawn_on_end !== false,
        pathQueue: [],
        moveSpeedPx: 1.6,
        emote: null,
        emoteTimer: 0,
        isMoving: false,
        lastComputedPath: []
      });
    }

    return true;
  }

  /**
   * Safely skips an active skippable cutscene by executing only pure state-mutation opcodes
   * (SET_FLAG, CLEAR_FLAG, SET_STORYLINE, ADVANCE_STORYLINE, SET_ROOM_BIT, START_QUEST, COMPLETE_QUEST)
   * so quests and triggers can NEVER softlock.
   */
  public skipActiveCutscene(
    worldState: WorldStateManager,
    dialogEngine: BejsonDialogEngine,
    bridge: CutsceneRuntimeBridge
  ): void {
    if (!this.activeCutscene || !this.activeCutscene.skippable) return;
    const ctx = bridge.getEvalContext();
    const stateOps = new Set([
      'SET_FLAG',
      'CLEAR_FLAG',
      'SET_STORYLINE',
      'ADVANCE_STORYLINE',
      'SET_ROOM_BIT',
      'CLEAR_ROOM_BIT',
      'START_QUEST',
      'COMPLETE_QUEST'
    ]);

    for (let i = this.pc; i < this.activeCutscene.opcodes.length; i++) {
      const op = this.activeCutscene.opcodes[i];
      if (stateOps.has(op.op)) {
        worldState.applyEffect(op as StateEffectOp, ctx);
      }
    }

    dialogEngine.close();
    this.finishCutscene(worldState, ctx);
  }

  private finishCutscene(worldState: WorldStateManager, ctx: ConditionEvalContext): void {
    for (const [id, act] of this.cutsceneActors.entries()) {
      if (act.despawnOnEnd) {
        this.cutsceneActors.delete(id);
      }
    }
    this.activeCutscene = null;
    this.pc = 0;
    this.waitFrames = 0;
    this.waitingMode = 'NONE';
    this.waitingActorId = null;
    this.elapsedCutsceneFrames = 0;
    this.playbackSpeed = 1;
    this.playerPathQueue = [];
    this.camera.active = false;
    this.ppu.fadeAlpha = 0;
    this.ppu.fadeDuration = 0;
    this.ppu.irisActive = false;
    this.ppu.mosaicActive = false;
    this.ppu.mosaicBlockSize = 1;
    this.ppu.colorMathActive = false;
    this.ppu.colorMathAlpha = 0;
    this.ppu.hdmaWaveActive = false;
    this.ppu.eyelidOpen = 1;
    this.ppu.eyelidDuration = 0;
    this.ppu.eyelidGlowEyes = false;
    this.ppu.ambientDarkness = 0;
    this.ppu.ambientDuration = 0;
    this.ppu.ambientLitLights = 9;
    this.ppu.ambientLightRadiusScale = 1;
    this.ppu.sceneOverlayMode = 'NONE';
    this.ppu.sceneOverlayAlpha = 0;
    this.ppu.sceneOverlayGlitch = 0;
    this.ppu.sceneOverlayDuration = 0;
    this.ppu.floorSigilStyle = 'NONE';
    this.ppu.floorSigilDuration = 0;
    this.ppu.echoAlpha = 0;
    this.ppu.echoDuration = 0;
    this.ppu.playerPose = 'STANDING';
    worldState.reconcileQuests(ctx);
  }

  // ---- Per-Frame Cooperative Tick ----

  public tick(
    worldState: WorldStateManager,
    dialogEngine: BejsonDialogEngine,
    bridge: CutsceneRuntimeBridge
  ): void {
    // Launch any cutscene queued by a branching dialog choice once dialog closes
    if (!this.activeCutscene && this.queuedCutsceneSlug && !dialogEngine.isOpen()) {
      const nextSlug = this.queuedCutsceneSlug;
      this.queuedCutsceneSlug = null;
      this.elapsedCutsceneFrames = 0;
      this.startCutscene(nextSlug, bridge);
    }

    const steps = this.activeCutscene && this.waitingMode !== 'DIALOG' ? this.playbackSpeed : 1;
    for (let s = 0; s < steps; s++) {
      this.tickSingleFrame(worldState, dialogEngine, bridge);
      if (!this.activeCutscene || this.waitingMode === 'DIALOG') break;
    }
  }

  private tickSingleFrame(
    worldState: WorldStateManager,
    dialogEngine: BejsonDialogEngine,
    bridge: CutsceneRuntimeBridge
  ): void {
    // 1. Decay trigger cooldowns
    for (const [slug, cd] of this.triggerCooldowns.entries()) {
      if (cd > 1) this.triggerCooldowns.set(slug, cd - 1);
      else this.triggerCooldowns.delete(slug);
    }

    // 2. Step SNES PPU visual effects (fade, iris, mosaic, color math, hdma wave, letterbox, banner)
    this.stepPPU(bridge);

    // 3. Step dynamic cutscene actors & player scripted path queues
    this.stepActorQueues(bridge);

    // 4. Step camera pan/return interpolation
    this.stepCamera(bridge);

    // 5. Evaluate startup & touch triggers if idle
    if (!this.activeCutscene) {
      this.evaluateMapLoadTriggers(worldState, dialogEngine, bridge);
      if (!this.activeCutscene) {
        this.evaluateTouchTriggers(worldState, dialogEngine, bridge);
      }
      return;
    }

    this.elapsedCutsceneFrames++;

    // 6. Cooperative Bytecode VM step
    if (this.waitFrames > 0) {
      this.waitFrames--;
      return;
    }

    if (this.waitingMode !== 'NONE') {
      if (!this.checkWaitSatisfied(dialogEngine)) return;
      this.waitingMode = 'NONE';
      this.waitingActorId = null;
    }

    let opGuard = 0;
    const ctx = bridge.getEvalContext();
    while (this.activeCutscene && this.pc < this.activeCutscene.opcodes.length && opGuard < 32) {
      opGuard++;
      const cmd = this.activeCutscene.opcodes[this.pc];
      this.pc++;
      const yielded = this.dispatchOpcode(cmd, worldState, dialogEngine, bridge, ctx);
      if (yielded) return;
    }

    if (this.activeCutscene && this.pc >= this.activeCutscene.opcodes.length) {
      this.finishCutscene(worldState, ctx);
    }
  }

  private checkWaitSatisfied(dialogEngine: BejsonDialogEngine): boolean {
    switch (this.waitingMode) {
      case 'DIALOG':
        return !dialogEngine.isOpen();
      case 'ACTORS':
        if (this.waitingActorId === 'player') {
          return this.playerPathQueue.length === 0;
        }
        if (this.waitingActorId) {
          const act = this.cutsceneActors.get(this.waitingActorId);
          return !act || act.pathQueue.length === 0;
        }
        if (this.playerPathQueue.length > 0) return false;
        for (const act of this.cutsceneActors.values()) {
          if (act.pathQueue.length > 0) return false;
        }
        return true;
      case 'CAMERA':
        return !this.camera.active || this.camera.frame >= this.camera.duration;
      case 'FADE':
        return this.ppu.fadeDuration === 0 || this.ppu.fadeFrame >= this.ppu.fadeDuration;
      case 'IRIS':
        return !this.ppu.irisActive || this.ppu.irisFrame >= this.ppu.irisDuration;
      case 'MOSAIC':
        return !this.ppu.mosaicActive || this.ppu.mosaicFrame >= this.ppu.mosaicDuration;
      case 'COLOR_MATH':
        return this.ppu.colorMathDuration === 0 || this.ppu.colorMathFrame >= this.ppu.colorMathDuration;
      case 'HDMA_WAVE':
        return !this.ppu.hdmaWaveActive || this.ppu.hdmaWaveFrame >= this.ppu.hdmaWaveDuration;
      case 'EYELID':
        return this.ppu.eyelidDuration === 0 || this.ppu.eyelidFrame >= this.ppu.eyelidDuration;
      case 'AMBIENT_LIGHT':
        return this.ppu.ambientDuration === 0 || this.ppu.ambientFrame >= this.ppu.ambientDuration;
      case 'SCENE_OVERLAY':
        return this.ppu.sceneOverlayDuration === 0 || this.ppu.sceneOverlayFrame >= this.ppu.sceneOverlayDuration;
      case 'FLOOR_SIGIL':
        return this.ppu.floorSigilDuration === 0 || this.ppu.floorSigilFrame >= this.ppu.floorSigilDuration;
      case 'ECHO':
        return this.ppu.echoDuration === 0 || this.ppu.echoFrame >= this.ppu.echoDuration;
      case 'BANNER':
        return this.ppu.banner === null;
      default:
        return true;
    }
  }

  private dispatchOpcode(
    cmd: CutsceneOpcode,
    worldState: WorldStateManager,
    dialogEngine: BejsonDialogEngine,
    bridge: CutsceneRuntimeBridge,
    ctx: ConditionEvalContext
  ): boolean {
    switch (cmd.op) {
      case 'LABEL':
        return false;

      case 'JUMP': {
        const target = this.labels.get(String(cmd.target_label));
        if (target !== undefined) this.pc = target;
        return false;
      }

      case 'BRANCH_IF': {
        if (worldState.evaluateCondition(cmd.condition as ConditionAST, ctx)) {
          const target = this.labels.get(String(cmd.target_label));
          if (target !== undefined) this.pc = target;
        }
        return false;
      }

      case 'WAIT_FRAMES':
        this.waitFrames = Math.max(1, Number(cmd.frames) || 1);
        return true;

      case 'WAIT_ALL_ACTORS':
        this.waitingMode = 'ACTORS';
        this.waitingActorId = null;
        return true;

      case 'SET_FLAG':
      case 'CLEAR_FLAG':
      case 'SET_STORYLINE':
      case 'ADVANCE_STORYLINE':
      case 'SET_ROOM_BIT':
      case 'CLEAR_ROOM_BIT':
      case 'SET_VAR':
      case 'GRANT_RUPEES':
      case 'START_QUEST':
      case 'COMPLETE_QUEST':
        worldState.applyEffect(cmd as StateEffectOp, ctx);
        return false;

      case 'OPEN_DIALOG': {
        const opened = dialogEngine.openDialog(String(cmd.dialog_slug || ''), worldState, ctx);
        if (opened && cmd.wait !== false) {
          this.waitingMode = 'DIALOG';
          return true;
        }
        return false;
      }

      case 'FACE_ACTOR': {
        const dir = (cmd.facing || 'DOWN') as 'UP' | 'DOWN' | 'LEFT' | 'RIGHT';
        if (cmd.actor_id === 'player') {
          bridge.setPlayerFacing(dir);
        } else {
          const act = this.cutsceneActors.get(String(cmd.actor_id));
          if (act) act.facing = dir;
        }
        return false;
      }

      case 'EMOTE_ACTOR': {
        const act = this.cutsceneActors.get(String(cmd.actor_id));
        if (act) {
          act.emote = String(cmd.emote || '!');
          act.emoteTimer = Number(cmd.frames) || 30;
        }
        return false;
      }

      case 'PATHFIND_MOVE_ACTOR': {
        const tilePx = bridge.getTileSizePx();
        const actorId = String(cmd.actor_id || 'player');
        const speed = Number(cmd.speed_px) || 1.8;
        const allowDiag = Boolean(cmd.allow_diagonal);
        const targetCol = Number(cmd.target_tile_x);
        const targetRow = Number(cmd.target_tile_y);

        let startX = 0;
        let startY = 0;
        if (actorId === 'player') {
          const pos = bridge.getPlayerPos();
          startX = pos.x;
          startY = pos.y;
        } else {
          const act = this.cutsceneActors.get(actorId);
          if (!act) return false;
          startX = act.x;
          startY = act.y;
        }

        const startCol = Math.floor(startX / tilePx);
        const startRow = Math.floor(startY / tilePx);
        const res = GridPathfinder.findPath(
          startCol,
          startRow,
          targetCol,
          targetRow,
          bridge.isTileWalkable,
          { allowDiagonal: allowDiag, tileSizePx: tilePx, simplifyCollinear: true }
        );

        const queue = res.waypoints.slice(1); // Skip starting tile center
        if (actorId === 'player') {
          this.playerPathQueue = queue;
          this.playerPathSpeed = speed;
        } else {
          const act = this.cutsceneActors.get(actorId)!;
          act.pathQueue = queue;
          act.moveSpeedPx = speed;
          act.lastComputedPath = res.waypoints;
        }

        if (cmd.wait !== false && queue.length > 0) {
          this.waitingMode = 'ACTORS';
          this.waitingActorId = actorId;
          return true;
        }
        return false;
      }

      case 'MOVE_ACTOR_STEPS': {
        const actorId = String(cmd.actor_id || 'player');
        const speed = Number(cmd.speed_px) || 1.8;
        const tilePx = bridge.getTileSizePx();
        const wps: WorldWaypoint[] = (cmd.waypoints || []).map((w: any) => ({
          x: Number(w.x),
          y: Number(w.y),
          col: Math.floor(Number(w.x) / tilePx),
          row: Math.floor(Number(w.y) / tilePx)
        }));
        if (actorId === 'player') {
          this.playerPathQueue = wps;
          this.playerPathSpeed = speed;
        } else {
          const act = this.cutsceneActors.get(actorId);
          if (act) {
            act.pathQueue = wps;
            act.moveSpeedPx = speed;
          }
        }
        if (cmd.wait !== false && wps.length > 0) {
          this.waitingMode = 'ACTORS';
          this.waitingActorId = actorId;
          return true;
        }
        return false;
      }

      case 'CAMERA_PAN_TO': {
        const p = bridge.getPlayerPos();
        const startX = this.camera.active ? this.camera.x : p.x;
        const startY = this.camera.active ? this.camera.y : p.y;
        this.camera = {
          active: true,
          x: startX,
          y: startY,
          startX,
          startY,
          targetX: Number(cmd.x),
          targetY: Number(cmd.y),
          frame: 0,
          duration: Math.max(1, Number(cmd.duration_frames) || 30),
          returningToPlayer: false
        };
        if (cmd.wait !== false) {
          this.waitingMode = 'CAMERA';
          return true;
        }
        return false;
      }

      case 'CAMERA_RESET': {
        const p = bridge.getPlayerPos();
        if (!this.camera.active) return false;
        this.camera = {
          active: true,
          x: this.camera.x,
          y: this.camera.y,
          startX: this.camera.x,
          startY: this.camera.y,
          targetX: p.x,
          targetY: p.y,
          frame: 0,
          duration: Math.max(1, Number(cmd.duration_frames) || 20),
          returningToPlayer: true
        };
        if (cmd.wait !== false) {
          this.waitingMode = 'CAMERA';
          return true;
        }
        return false;
      }

      case 'SCREEN_FADE': {
        const dur = Math.max(1, Number(cmd.frames) || 20);
        this.ppu.fadeStartAlpha = this.ppu.fadeAlpha;
        this.ppu.fadeTargetAlpha = Math.max(0, Math.min(1, Number(cmd.target_alpha ?? 0)));
        this.ppu.fadeColorHex = String(cmd.color_hex || '#000000');
        this.ppu.fadeFrame = 0;
        this.ppu.fadeDuration = dur;
        if (dur === 1) {
          this.ppu.fadeAlpha = this.ppu.fadeTargetAlpha;
          this.ppu.fadeFrame = 1;
          return false;
        }
        if (cmd.wait !== false) {
          this.waitingMode = 'FADE';
          return true;
        }
        return false;
      }

      case 'IRIS_WIPE': {
        const p = bridge.getPlayerPos();
        const mode = (cmd.mode === 'CLOSE' ? 'CLOSE' : 'OPEN') as 'OPEN' | 'CLOSE';
        this.ppu.irisActive = true;
        this.ppu.irisMode = mode;
        this.ppu.irisProgress = mode === 'CLOSE' ? 1 : 0;
        this.ppu.irisCenterX = cmd.center_x !== undefined ? Number(cmd.center_x) : p.x;
        this.ppu.irisCenterY = cmd.center_y !== undefined ? Number(cmd.center_y) : p.y;
        this.ppu.irisFrame = 0;
        this.ppu.irisDuration = Math.max(1, Number(cmd.frames) || 30);
        if (cmd.wait !== false) {
          this.waitingMode = 'IRIS';
          return true;
        }
        return false;
      }

      case 'SHOW_BANNER': {
        const frames = Math.max(15, Number(cmd.frames) || 75);
        this.ppu.banner = {
          title: String(cmd.title || ''),
          subtitle: String(cmd.subtitle || ''),
          timer: frames,
          maxTimer: frames
        };
        if (cmd.wait === true) {
          this.waitingMode = 'BANNER';
          return true;
        }
        return false;
      }

      case 'PLAY_SFX':
        bridge.playSfx(String(cmd.sfx || 'chime'));
        return false;

      case 'SCREEN_SHAKE':
        bridge.triggerShake(Number(cmd.intensity) || 6, Number(cmd.duration_sec) || 0.25);
        return false;

      case 'SCREEN_FLASH':
        bridge.triggerFlash(String(cmd.color_hex || '#DE2626'), Number(cmd.alpha) || 0.5, Number(cmd.duration_sec) || 0.2);
        return false;

      case 'MOSAIC_PULSE': {
        this.ppu.mosaicActive = true;
        this.ppu.mosaicMaxBlock = Math.max(2, Math.min(16, Number(cmd.max_block) || 12));
        this.ppu.mosaicBlockSize = 1;
        this.ppu.mosaicFrame = 0;
        this.ppu.mosaicDuration = Math.max(8, Number(cmd.frames) || 40);
        if (cmd.wait !== false) {
          this.waitingMode = 'MOSAIC';
          return true;
        }
        return false;
      }

      case 'COLOR_MATH_TINT': {
        const dur = Math.max(1, Number(cmd.frames) || 24);
        this.ppu.colorMathActive = true;
        this.ppu.colorMathColorHex = String(cmd.color_hex || '#DE2626');
        this.ppu.colorMathStartAlpha = this.ppu.colorMathAlpha;
        this.ppu.colorMathTargetAlpha = Math.max(0, Math.min(0.85, Number(cmd.target_alpha ?? 0)));
        this.ppu.colorMathFrame = 0;
        this.ppu.colorMathDuration = dur;
        this.ppu.colorMathFogBands = cmd.fog_bands !== undefined ? Boolean(cmd.fog_bands) : this.ppu.colorMathTargetAlpha > 0;
        if (dur === 1) {
          this.ppu.colorMathAlpha = this.ppu.colorMathTargetAlpha;
          if (this.ppu.colorMathAlpha <= 0.01) this.ppu.colorMathActive = false;
          return false;
        }
        if (cmd.wait !== false) {
          this.waitingMode = 'COLOR_MATH';
          return true;
        }
        return false;
      }

      case 'HDMA_WAVE': {
        this.ppu.hdmaWaveActive = true;
        this.ppu.hdmaWaveAmplitude = Math.max(2, Math.min(16, Number(cmd.amplitude_px) || 6));
        this.ppu.hdmaWaveColorHex = String(cmd.color_hex || '#DE2626');
        this.ppu.hdmaWaveFrame = 0;
        this.ppu.hdmaWaveDuration = Math.max(10, Number(cmd.frames) || 45);
        if (cmd.wait !== false) {
          this.waitingMode = 'HDMA_WAVE';
          return true;
        }
        return false;
      }

      case 'EYELID_WIPE': {
        const dur = Math.max(1, Number(cmd.frames) || 24);
        this.ppu.eyelidStartOpen = this.ppu.eyelidOpen;
        this.ppu.eyelidTargetOpen = Math.max(0, Math.min(1, Number(cmd.target_open ?? 1)));
        this.ppu.eyelidFrame = 0;
        this.ppu.eyelidDuration = dur;
        if (cmd.glow_eyes !== undefined) {
          this.ppu.eyelidGlowEyes = Boolean(cmd.glow_eyes);
        }
        if (dur === 1) {
          this.ppu.eyelidOpen = this.ppu.eyelidTargetOpen;
          this.ppu.eyelidFrame = 1;
          return false;
        }
        if (cmd.wait !== false) {
          this.waitingMode = 'EYELID';
          return true;
        }
        return false;
      }

      case 'AMBIENT_LIGHT': {
        const dur = Math.max(1, Number(cmd.frames) || 24);
        this.ppu.ambientStartDarkness = this.ppu.ambientDarkness;
        this.ppu.ambientTargetDarkness = Math.max(0, Math.min(1, Number(cmd.target_darkness ?? 0)));
        this.ppu.ambientFrame = 0;
        this.ppu.ambientDuration = dur;
        if (cmd.lit_lights !== undefined) {
          this.ppu.ambientLitLights = Math.max(0, Number(cmd.lit_lights) || 0);
        }
        if (cmd.light_radius_scale !== undefined) {
          this.ppu.ambientLightRadiusScale = Math.max(0.2, Number(cmd.light_radius_scale) || 1);
        }
        if (dur === 1) {
          this.ppu.ambientDarkness = this.ppu.ambientTargetDarkness;
          this.ppu.ambientFrame = 1;
          return false;
        }
        if (cmd.wait !== false) {
          this.waitingMode = 'AMBIENT_LIGHT';
          return true;
        }
        return false;
      }

      case 'SCENE_OVERLAY': {
        const dur = Math.max(1, Number(cmd.frames) || 20);
        const mode = (cmd.mode === 'BED_ILLUSION' ? 'BED_ILLUSION' : 'NONE') as 'NONE' | 'BED_ILLUSION';
        if (mode !== 'NONE') {
          this.ppu.sceneOverlayMode = mode;
        }
        this.ppu.sceneOverlayStartAlpha = this.ppu.sceneOverlayAlpha;
        this.ppu.sceneOverlayTargetAlpha = mode === 'NONE' ? 0 : Math.max(0, Math.min(1, Number(cmd.target_alpha ?? 1)));
        this.ppu.sceneOverlayStartGlitch = this.ppu.sceneOverlayGlitch;
        this.ppu.sceneOverlayTargetGlitch =
          cmd.glitch_intensity !== undefined ? Math.max(0, Math.min(1, Number(cmd.glitch_intensity))) : this.ppu.sceneOverlayGlitch;
        this.ppu.sceneOverlayFrame = 0;
        this.ppu.sceneOverlayDuration = dur;
        if (dur === 1) {
          this.ppu.sceneOverlayAlpha = this.ppu.sceneOverlayTargetAlpha;
          this.ppu.sceneOverlayGlitch = this.ppu.sceneOverlayTargetGlitch;
          this.ppu.sceneOverlayFrame = 1;
          if (mode === 'NONE' || this.ppu.sceneOverlayAlpha <= 0.01) {
            this.ppu.sceneOverlayMode = 'NONE';
          }
          return false;
        }
        if (cmd.wait !== false) {
          this.waitingMode = 'SCENE_OVERLAY';
          return true;
        }
        return false;
      }

      case 'FLOOR_SIGIL': {
        const dur = Math.max(1, Number(cmd.frames) || 24);
        const style = (cmd.style === 'PENTAGRAM' ? 'PENTAGRAM' : 'NONE') as 'NONE' | 'PENTAGRAM';
        this.ppu.floorSigilStyle = style;
        if (cmd.world_x !== undefined) this.ppu.floorSigilX = Number(cmd.world_x);
        if (cmd.world_y !== undefined) this.ppu.floorSigilY = Number(cmd.world_y);
        if (cmd.radius !== undefined) this.ppu.floorSigilRadius = Math.max(16, Number(cmd.radius));
        if (cmd.color_hex) this.ppu.floorSigilColorHex = String(cmd.color_hex);
        if (cmd.lit_candles !== undefined) this.ppu.floorSigilLitCandles = Math.max(0, Math.min(5, Number(cmd.lit_candles)));
        this.ppu.floorSigilStartGlow = this.ppu.floorSigilGlow;
        this.ppu.floorSigilTargetGlow = style === 'NONE' ? 0 : Math.max(0, Math.min(1, Number(cmd.target_glow ?? 1)));
        this.ppu.floorSigilFrame = 0;
        this.ppu.floorSigilDuration = dur;
        if (dur === 1) {
          this.ppu.floorSigilGlow = this.ppu.floorSigilTargetGlow;
          this.ppu.floorSigilFrame = 1;
          return false;
        }
        if (cmd.wait !== false) {
          this.waitingMode = 'FLOOR_SIGIL';
          return true;
        }
        return false;
      }

      case 'SHOW_ECHO': {
        const dur = Math.max(1, Number(cmd.frames) || 20);
        this.ppu.echoStartAlpha = this.ppu.echoAlpha;
        this.ppu.echoTargetAlpha = Math.max(0, Math.min(1, Number(cmd.target_alpha ?? 0)));
        if (cmd.color_hex) this.ppu.echoColorHex = String(cmd.color_hex);
        this.ppu.echoFrame = 0;
        this.ppu.echoDuration = dur;
        if (dur === 1) {
          this.ppu.echoAlpha = this.ppu.echoTargetAlpha;
          this.ppu.echoFrame = 1;
          return false;
        }
        if (cmd.wait === true) {
          this.waitingMode = 'ECHO';
          return true;
        }
        return false;
      }

      case 'SET_PLAYER_POSE': {
        const pose = String(cmd.pose || 'STANDING').toUpperCase();
        if (pose === 'SITTING_RITUAL' || pose === 'RISING' || pose === 'SLEEPING' || pose === 'STANDING') {
          this.ppu.playerPose = pose;
        }
        return false;
      }

      case 'UNLOCK_ITEM':
        if (bridge.unlockItem && cmd.item_slug) {
          bridge.unlockItem(String(cmd.item_slug));
        }
        return false;

      case 'WARP_LEVEL':
        if (bridge.warpLevel && cmd.level_slug) {
          bridge.warpLevel(String(cmd.level_slug), Number(cmd.spawn_x || 256), Number(cmd.spawn_y || 256));
        }
        return false;

      default:
        return false;
    }
  }

  private stepActorQueues(bridge: CutsceneRuntimeBridge): void {
    // Player scripted queue
    if (this.playerPathQueue.length > 0) {
      const target = this.playerPathQueue[0];
      const pos = bridge.getPlayerPos();
      const dx = target.x - pos.x;
      const dy = target.y - pos.y;
      const dist = Math.hypot(dx, dy);
      if (Math.abs(dx) >= Math.abs(dy)) {
        bridge.setPlayerFacing(dx >= 0 ? 'RIGHT' : 'LEFT');
      } else {
        bridge.setPlayerFacing(dy >= 0 ? 'DOWN' : 'UP');
      }
      if (dist <= this.playerPathSpeed) {
        bridge.setPlayerPos(target.x, target.y);
        this.playerPathQueue.shift();
      } else {
        bridge.setPlayerPos(
          pos.x + (dx / dist) * this.playerPathSpeed,
          pos.y + (dy / dist) * this.playerPathSpeed
        );
      }
    }

    // Cutscene actor packet queues
    for (const act of this.cutsceneActors.values()) {
      if (act.emoteTimer > 0) {
        act.emoteTimer--;
        if (act.emoteTimer === 0) act.emote = null;
      }
      if (act.pathQueue.length > 0) {
        act.isMoving = true;
        const target = act.pathQueue[0];
        const dx = target.x - act.x;
        const dy = target.y - act.y;
        const dist = Math.hypot(dx, dy);
        if (Math.abs(dx) >= Math.abs(dy)) {
          act.facing = dx >= 0 ? 'RIGHT' : 'LEFT';
        } else {
          act.facing = dy >= 0 ? 'DOWN' : 'UP';
        }
        if (dist <= act.moveSpeedPx) {
          act.x = target.x;
          act.y = target.y;
          act.pathQueue.shift();
        } else {
          act.x += (dx / dist) * act.moveSpeedPx;
          act.y += (dy / dist) * act.moveSpeedPx;
        }
      } else {
        act.isMoving = false;
      }
    }
  }

  private stepCamera(bridge: CutsceneRuntimeBridge): void {
    if (!this.camera.active) return;
    if (this.camera.returningToPlayer) {
      const p = bridge.getPlayerPos();
      this.camera.targetX = p.x;
      this.camera.targetY = p.y;
    }
    if (this.camera.frame < this.camera.duration) {
      this.camera.frame++;
      const t = this.camera.frame / this.camera.duration;
      // Smoothstep easing for SNES cinematic camera pan
      const eased = t * t * (3 - 2 * t);
      this.camera.x = this.camera.startX + (this.camera.targetX - this.camera.startX) * eased;
      this.camera.y = this.camera.startY + (this.camera.targetY - this.camera.startY) * eased;
    } else if (this.camera.returningToPlayer) {
      this.camera.active = false;
      this.camera.returningToPlayer = false;
    }
  }

  private stepPPU(_bridge: CutsceneRuntimeBridge): void {
    // Letterbox bars glide smoothly in/out
    const wantLetterbox = this.activeCutscene !== null && this.activeCutscene.letterbox;
    if (wantLetterbox && this.ppu.letterboxProgress < 1) {
      this.ppu.letterboxProgress = Math.min(1, this.ppu.letterboxProgress + 0.08);
    } else if (!wantLetterbox && this.ppu.letterboxProgress > 0) {
      this.ppu.letterboxProgress = Math.max(0, this.ppu.letterboxProgress - 0.1);
    }

    // SNES 16-step quantized INIDISP brightness fade
    if (this.ppu.fadeDuration > 0 && this.ppu.fadeFrame < this.ppu.fadeDuration) {
      this.ppu.fadeFrame++;
      const t = this.ppu.fadeFrame / this.ppu.fadeDuration;
      const raw = this.ppu.fadeStartAlpha + (this.ppu.fadeTargetAlpha - this.ppu.fadeStartAlpha) * t;
      this.ppu.fadeAlpha = Math.round(raw * 15) / 15;
    }

    // SNES HDMA iris wipe
    if (this.ppu.irisActive && this.ppu.irisFrame < this.ppu.irisDuration) {
      this.ppu.irisFrame++;
      const t = this.ppu.irisFrame / this.ppu.irisDuration;
      this.ppu.irisProgress = this.ppu.irisMode === 'CLOSE' ? 1 - t : t;
      if (this.ppu.irisFrame >= this.ppu.irisDuration && this.ppu.irisMode === 'OPEN') {
        this.ppu.irisActive = false;
      }
    }

    // SNES MOSAIC ($2106) triangle pulse ramp (1x1 -> maxBlock x maxBlock -> 1x1)
    if (this.ppu.mosaicActive && this.ppu.mosaicFrame < this.ppu.mosaicDuration) {
      this.ppu.mosaicFrame++;
      const t = this.ppu.mosaicFrame / this.ppu.mosaicDuration;
      const tri = t <= 0.5 ? t * 2 : (1 - t) * 2;
      this.ppu.mosaicBlockSize = Math.max(1, Math.round(1 + (this.ppu.mosaicMaxBlock - 1) * tri));
      if (this.ppu.mosaicFrame >= this.ppu.mosaicDuration) {
        this.ppu.mosaicActive = false;
        this.ppu.mosaicBlockSize = 1;
      }
    }

    // SNES CGADSUB ($2131) Color Math atmospheric tint & fog
    if (this.ppu.colorMathActive && this.ppu.colorMathDuration > 0 && this.ppu.colorMathFrame < this.ppu.colorMathDuration) {
      this.ppu.colorMathFrame++;
      const t = this.ppu.colorMathFrame / this.ppu.colorMathDuration;
      this.ppu.colorMathAlpha =
        this.ppu.colorMathStartAlpha + (this.ppu.colorMathTargetAlpha - this.ppu.colorMathStartAlpha) * t;
      if (this.ppu.colorMathFrame >= this.ppu.colorMathDuration && this.ppu.colorMathTargetAlpha <= 0.01) {
        this.ppu.colorMathActive = false;
        this.ppu.colorMathAlpha = 0;
      }
    }

    // SNES HDMA scanline shimmer wave
    if (this.ppu.hdmaWaveActive && this.ppu.hdmaWaveFrame < this.ppu.hdmaWaveDuration) {
      this.ppu.hdmaWaveFrame++;
      if (this.ppu.hdmaWaveFrame >= this.ppu.hdmaWaveDuration) {
        this.ppu.hdmaWaveActive = false;
      }
    }

    // Curved Eyelid Awakening Wipe interpolation
    if (this.ppu.eyelidDuration > 0 && this.ppu.eyelidFrame < this.ppu.eyelidDuration) {
      this.ppu.eyelidFrame++;
      const t = this.ppu.eyelidFrame / this.ppu.eyelidDuration;
      const eased = t * t * (3 - 2 * t);
      this.ppu.eyelidOpen = this.ppu.eyelidStartOpen + (this.ppu.eyelidTargetOpen - this.ppu.eyelidStartOpen) * eased;
    }

    // Dynamic World Ambient Darkness Ramp
    if (this.ppu.ambientDuration > 0 && this.ppu.ambientFrame < this.ppu.ambientDuration) {
      this.ppu.ambientFrame++;
      const t = this.ppu.ambientFrame / this.ppu.ambientDuration;
      const eased = t * t * (3 - 2 * t);
      this.ppu.ambientDarkness =
        this.ppu.ambientStartDarkness + (this.ppu.ambientTargetDarkness - this.ppu.ambientStartDarkness) * eased;
    }

    // Dream / Vision Scene Overlay Ramp
    if (this.ppu.sceneOverlayDuration > 0 && this.ppu.sceneOverlayFrame < this.ppu.sceneOverlayDuration) {
      this.ppu.sceneOverlayFrame++;
      const t = this.ppu.sceneOverlayFrame / this.ppu.sceneOverlayDuration;
      this.ppu.sceneOverlayAlpha =
        this.ppu.sceneOverlayStartAlpha + (this.ppu.sceneOverlayTargetAlpha - this.ppu.sceneOverlayStartAlpha) * t;
      this.ppu.sceneOverlayGlitch =
        this.ppu.sceneOverlayStartGlitch + (this.ppu.sceneOverlayTargetGlitch - this.ppu.sceneOverlayStartGlitch) * t;
      if (this.ppu.sceneOverlayFrame >= this.ppu.sceneOverlayDuration && this.ppu.sceneOverlayTargetAlpha <= 0.01) {
        this.ppu.sceneOverlayMode = 'NONE';
        this.ppu.sceneOverlayAlpha = 0;
      }
    }

    // World Floor Ritual Sigil Glow Ramp
    if (this.ppu.floorSigilDuration > 0 && this.ppu.floorSigilFrame < this.ppu.floorSigilDuration) {
      this.ppu.floorSigilFrame++;
      const t = this.ppu.floorSigilFrame / this.ppu.floorSigilDuration;
      this.ppu.floorSigilGlow =
        this.ppu.floorSigilStartGlow + (this.ppu.floorSigilTargetGlow - this.ppu.floorSigilStartGlow) * t;
    }

    // Spectral Voice Echo Presence Ramp
    if (this.ppu.echoDuration > 0 && this.ppu.echoFrame < this.ppu.echoDuration) {
      this.ppu.echoFrame++;
      const t = this.ppu.echoFrame / this.ppu.echoDuration;
      this.ppu.echoAlpha = this.ppu.echoStartAlpha + (this.ppu.echoTargetAlpha - this.ppu.echoStartAlpha) * t;
    }

    // Location / Story Banner
    if (this.ppu.banner) {
      this.ppu.banner.timer--;
      if (this.ppu.banner.timer <= 0) {
        this.ppu.banner = null;
      }
    }
  }

  /**
   * Returns whether an immersive blackout/dream intro is active (viewport can hide gameplay HUD bars cleanly).
   */
  public shouldHideHud(): boolean {
    return (
      this.ppu.eyelidOpen < 0.96 ||
      this.ppu.sceneOverlayAlpha > 0.04 ||
      this.ppu.ambientDarkness > 0.35
    );
  }

  /**
   * Computes the 5 ritual vertex positions of a floor pentagram centered at (cx, cy).
   */
  public getPentagramVertices(cx: number, cy: number, radius: number): Array<{ x: number; y: number }> {
    const verts: Array<{ x: number; y: number }> = [];
    // Inverted 5-pointed star orientation (top two points flank north, bottom point faces south)
    for (let i = 0; i < 5; i++) {
      const angle = Math.PI / 2 + (i * 2 * Math.PI) / 5;
      verts.push({
        x: cx + Math.cos(angle) * radius,
        y: cy + Math.sin(angle) * radius
      });
    }
    return verts;
  }

  /**
   * Renders an engraved glowing ritual pentagram & vertex candles in World Space (above BG1, below Y-sorted actors).
   */
  public renderFloorPentagram(
    ctx: CanvasRenderingContext2D,
    cx: number,
    cy: number,
    radius: number,
    glow: number,
    litCandles: number,
    colorHex: string,
    tick: number
  ): void {
    const verts = this.getPentagramVertices(cx, cy, radius);
    const pulse = 0.78 + Math.sin(tick * 0.09) * 0.22;
    const effectiveGlow = Math.max(0.08, glow);

    ctx.save();

    // 1. Dark Scorched Stone Medallion Base
    ctx.fillStyle = 'rgba(7, 4, 8, 0.72)';
    ctx.beginPath();
    ctx.arc(cx, cy, radius + 7, 0, Math.PI * 2);
    ctx.fill();

    // 2. Crimson Outer Energy Halo when glowing
    if (glow > 0.05) {
      const auraGrad = ctx.createRadialGradient(cx, cy, radius * 0.2, cx, cy, radius + 16);
      auraGrad.addColorStop(0, `rgba(222, 38, 38, ${(0.28 * glow * pulse).toFixed(3)})`);
      auraGrad.addColorStop(0.65, `rgba(153, 27, 27, ${(0.18 * glow * pulse).toFixed(3)})`);
      auraGrad.addColorStop(1, 'rgba(0, 0, 0, 0)');
      ctx.fillStyle = auraGrad;
      ctx.beginPath();
      ctx.arc(cx, cy, radius + 16, 0, Math.PI * 2);
      ctx.fill();
    }

    // 3. Double Concentric Engraved Circles
    ctx.strokeStyle = glow > 0.12 ? colorHex : '#450a0a';
    ctx.globalAlpha = Math.min(1, 0.25 + effectiveGlow * 0.75 * pulse);
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.arc(cx, cy, radius, 0, Math.PI * 2);
    ctx.stroke();

    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.arc(cx, cy, radius - 6, 0, Math.PI * 2);
    ctx.stroke();

    // 4. Orbiting Runic Glyph Marks between concentric rings
    const runeCount = 10;
    const runeSpin = tick * 0.008 * (glow > 0.4 ? 1.5 : 0.4);
    ctx.fillStyle = glow > 0.4 ? '#fca5a5' : '#991b1b';
    for (let r = 0; r < runeCount; r++) {
      const a = runeSpin + (r * Math.PI * 2) / runeCount;
      const rx = cx + Math.cos(a) * (radius - 3);
      const ry = cy + Math.sin(a) * (radius - 3);
      ctx.fillRect(Math.round(rx - 1), Math.round(ry - 1), 2, 2);
    }

    // 5. Crisp 5-Pointed Star Geometry (vertices 0 -> 2 -> 4 -> 1 -> 3 -> 0)
    const starOrder = [0, 2, 4, 1, 3, 0];
    if (glow > 0.05) {
      // Soft crimson glow stroke underneath
      ctx.strokeStyle = colorHex;
      ctx.globalAlpha = Math.min(0.65, glow * 0.6 * pulse);
      ctx.lineWidth = 4.5;
      ctx.beginPath();
      starOrder.forEach((vIdx, idx) => {
        const pt = verts[vIdx];
        if (idx === 0) ctx.moveTo(pt.x, pt.y);
        else ctx.lineTo(pt.x, pt.y);
      });
      ctx.stroke();
    }

    // Sharp engraved star lines
    ctx.strokeStyle = glow > 0.55 ? '#ffffff' : glow > 0.15 ? colorHex : '#521010';
    ctx.globalAlpha = Math.min(1, 0.35 + glow * 0.65);
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    starOrder.forEach((vIdx, idx) => {
      const pt = verts[vIdx];
      if (idx === 0) ctx.moveTo(pt.x, pt.y);
      else ctx.lineTo(pt.x, pt.y);
    });
    ctx.stroke();

    // 6. Rising Crimson Ritual Embers when intensely lit
    if (glow > 0.35) {
      ctx.globalAlpha = Math.min(0.85, glow);
      for (let e = 0; e < 8; e++) {
        const phase = ((tick * 0.9 + e * 13) % 40) / 40;
        const ang = e * 1.15 + tick * 0.02;
        const dist = (radius * 0.25) + (e % 3) * (radius * 0.24);
        const ex = cx + Math.cos(ang) * dist;
        const ey = cy + Math.sin(ang) * dist - phase * 18;
        ctx.fillStyle = e % 2 === 0 ? '#DE2626' : '#fde047';
        ctx.fillRect(Math.round(ex), Math.round(ey), 2, 2);
      }
    }

    ctx.globalAlpha = 1;

    // 7. 5 Vertex Ritual Candles (Unlit wax vs Ignited flickering flames)
    verts.forEach((pt, idx) => {
      const isLit = idx < litCandles;
      // Candle stone saucer
      ctx.fillStyle = '#18181b';
      ctx.fillRect(Math.round(pt.x - 4), Math.round(pt.y - 1), 8, 5);
      // White/cream wax pillar
      ctx.fillStyle = isLit ? '#fef3c7' : '#71717a';
      ctx.fillRect(Math.round(pt.x - 2), Math.round(pt.y - 7), 4, 7);
      // Crimson wax drip
      ctx.fillStyle = '#DE2626';
      ctx.fillRect(Math.round(pt.x - 2), Math.round(pt.y - 5), 1, 3);

      if (isLit) {
        const flick = (tick + idx * 5) % 10 < 5;
        // Warm glow pool on floor
        const cGrad = ctx.createRadialGradient(pt.x, pt.y - 8, 1, pt.x, pt.y - 8, 18);
        cGrad.addColorStop(0, 'rgba(253, 224, 71, 0.45)');
        cGrad.addColorStop(0.5, 'rgba(222, 38, 38, 0.22)');
        cGrad.addColorStop(1, 'rgba(0, 0, 0, 0)');
        ctx.fillStyle = cGrad;
        ctx.beginPath();
        ctx.arc(pt.x, pt.y - 8, 18, 0, Math.PI * 2);
        ctx.fill();

        // Pixel flame
        ctx.fillStyle = '#DE2626';
        ctx.fillRect(Math.round(pt.x - 2), Math.round(pt.y - (flick ? 13 : 12)), 4, 5);
        ctx.fillStyle = '#f97316';
        ctx.fillRect(Math.round(pt.x - 1.5), Math.round(pt.y - (flick ? 12 : 11)), 3, 4);
        ctx.fillStyle = '#fde047';
        ctx.fillRect(Math.round(pt.x - 1), Math.round(pt.y - 10), 2, 2);
      }
    });

    ctx.restore();
  }

  /**
   * Renders dynamic darkness veil with radial light cutouts centered on world point-lights.
   * Called in Screen Space right after the world camera transform restores.
   */
  public renderDynamicLightingMask(
    ctx: CanvasRenderingContext2D,
    canvasW: number,
    canvasH: number,
    camX: number,
    camY: number,
    zoomScale: number,
    lights: Array<{ x: number; y: number; radius: number; colorHex?: string }>,
    playerWorldPos: { x: number; y: number },
    tick: number,
    overrideDarkness?: number
  ): void {
    const darkness = overrideDarkness !== undefined ? overrideDarkness : this.ppu.ambientDarkness;
    if (darkness <= 0.01 || typeof document === 'undefined') return;

    if (!this.lightingScratchCanvas) {
      this.lightingScratchCanvas = document.createElement('canvas');
    }
    if (this.lightingScratchCanvas.width !== canvasW || this.lightingScratchCanvas.height !== canvasH) {
      this.lightingScratchCanvas.width = canvasW;
      this.lightingScratchCanvas.height = canvasH;
    }
    const lctx = this.lightingScratchCanvas.getContext('2d');
    if (!lctx) return;

    lctx.clearRect(0, 0, canvasW, canvasH);
    lctx.globalCompositeOperation = 'source-over';
    lctx.fillStyle = `rgba(2, 1, 4, ${darkness.toFixed(3)})`;
    lctx.fillRect(0, 0, canvasW, canvasH);

    // Punch warm flickering radial light cutouts out of the darkness mask
    lctx.globalCompositeOperation = 'destination-out';
    const scale = this.ppu.ambientLightRadiusScale;
    lights.forEach((lt, idx) => {
      const sx = (lt.x - camX) * zoomScale;
      const sy = (lt.y - camY) * zoomScale;
      const flicker = 1 + Math.sin(tick * 0.16 + idx * 1.7) * 0.05;
      const r = Math.max(12, lt.radius * zoomScale * scale * flicker);
      const grad = lctx.createRadialGradient(sx, sy, r * 0.12, sx, sy, r);
      grad.addColorStop(0, 'rgba(0, 0, 0, 1)');
      grad.addColorStop(0.55, 'rgba(0, 0, 0, 0.65)');
      grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
      lctx.fillStyle = grad;
      lctx.beginPath();
      lctx.arc(sx, sy, r, 0, Math.PI * 2);
      lctx.fill();
    });

    // Composite darkness mask onto viewport
    ctx.save();
    ctx.drawImage(this.lightingScratchCanvas, 0, 0);

    // Subtle warm additive glow halos around active torches in low light
    ctx.globalCompositeOperation = 'screen';
    lights.forEach((lt, idx) => {
      const sx = (lt.x - camX) * zoomScale;
      const sy = (lt.y - camY) * zoomScale;
      const flicker = 1 + Math.sin(tick * 0.16 + idx * 1.7) * 0.05;
      const r = Math.max(10, lt.radius * 0.65 * zoomScale * scale * flicker);
      const grad = ctx.createRadialGradient(sx, sy, 2, sx, sy, r);
      grad.addColorStop(0, `rgba(249, 115, 22, ${(0.22 * darkness).toFixed(3)})`);
      grad.addColorStop(0.5, `rgba(222, 38, 38, ${(0.14 * darkness).toFixed(3)})`);
      grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(sx, sy, r, 0, Math.PI * 2);
      ctx.fill();
    });
    ctx.restore();

    // When the room is still very dark, make Shadow Link's twin crimson eyes gleam eerily through the darkness!
    if (darkness > 0.45 && this.ppu.sceneOverlayAlpha < 0.35 && this.ppu.eyelidOpen > 0.35) {
      const psx = (playerWorldPos.x - camX) * zoomScale;
      const psy = (playerWorldPos.y - camY) * zoomScale;
      const eyeGlow = Math.min(1, (darkness - 0.35) * 1.6);
      ctx.save();
      ctx.globalAlpha = eyeGlow;
      ctx.fillStyle = '#DE2626';
      ctx.fillRect(Math.round(psx - 7), Math.round(psy - 8), 5, 3);
      ctx.fillRect(Math.round(psx + 2), Math.round(psy - 8), 5, 3);
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(Math.round(psx - 6), Math.round(psy - 7), 2, 1);
      ctx.fillRect(Math.round(psx + 3), Math.round(psy - 7), 2, 1);
      ctx.restore();
    }
  }

  /**
   * Renders the deceptive warm-lit cottage bedroom illusion ("Link waking up in bed")
   * with progressive shadow/crimson fracture glitches as Ganon breaks the dream.
   */
  private renderBedIllusionOverlay(ctx: CanvasRenderingContext2D, canvasW: number, canvasH: number): void {
    const alpha = this.ppu.sceneOverlayAlpha;
    if (alpha <= 0.01) return;
    const glitch = this.ppu.sceneOverlayGlitch;
    const nowTick = Math.floor(Date.now() / 45);
    const cx = Math.floor(canvasW / 2);
    const cy = Math.floor(canvasH / 2);

    ctx.save();
    ctx.globalAlpha = alpha;

    // 1. Cozy Timber Cottage Floorboards
    ctx.fillStyle = '#2b1b12';
    ctx.fillRect(0, 0, canvasW, canvasH);
    for (let y = 84; y < canvasH; y += 20) {
      ctx.fillStyle = (y / 20) % 2 === 0 ? '#4a2e1b' : '#3f2616';
      ctx.fillRect(0, y, canvasW, 19);
      ctx.fillStyle = '#24140b';
      ctx.fillRect(0, y + 19, canvasW, 1);
      for (let x = ((y * 3) % 64); x < canvasW; x += 64) {
        ctx.fillRect(x, y, 2, 19);
      }
    }

    // 2. North Timber Cabin Wall & Beam
    ctx.fillStyle = '#26170f';
    ctx.fillRect(0, 0, canvasW, 86);
    ctx.fillStyle = '#3b2416';
    ctx.fillRect(0, 20, canvasW, 56);
    ctx.fillStyle = '#1a0f09';
    ctx.fillRect(0, 76, canvasW, 10);

    // 3. Shuttered Cottage Window casting cool moonlight beam onto floorboards
    const wx = cx - 120;
    const wy = 24;
    ctx.fillStyle = '#1e293b';
    ctx.fillRect(wx, wy, 52, 40);
    ctx.fillStyle = '#38bdf8';
    ctx.globalAlpha = alpha * 0.38;
    ctx.fillRect(wx + 4, wy + 4, 20, 32);
    ctx.fillRect(wx + 28, wy + 4, 20, 32);
    // Angled moonlight shaft on floor
    ctx.beginPath();
    ctx.moveTo(wx + 2, wy + 40);
    ctx.lineTo(wx + 50, wy + 40);
    ctx.lineTo(wx + 88, wy + 132);
    ctx.lineTo(wx + 12, wy + 132);
    ctx.closePath();
    ctx.fillStyle = 'rgba(147, 197, 253, 0.14)';
    ctx.fill();
    ctx.globalAlpha = alpha;
    ctx.strokeStyle = '#18100a';
    ctx.lineWidth = 3;
    ctx.strokeRect(wx, wy, 52, 40);

    // 4. Woven Green & Gold Floor Rug beneath the bed
    ctx.fillStyle = '#14532d';
    ctx.fillRect(cx - 88, cy - 58, 176, 138);
    ctx.strokeStyle = '#ca8a04';
    ctx.lineWidth = 3;
    ctx.strokeRect(cx - 82, cy - 52, 164, 126);

    // 5. Nightstand & Warm Flickering Bedside Lantern (Right of Bed)
    const nx = cx + 64;
    const ny = cy - 44;
    ctx.fillStyle = '#5c341d';
    ctx.fillRect(nx, ny, 34, 34);
    ctx.strokeStyle = '#29150a';
    ctx.lineWidth = 2;
    ctx.strokeRect(nx, ny, 34, 34);
    // Lantern body
    ctx.fillStyle = '#18181b';
    ctx.fillRect(nx + 10, ny + 8, 14, 16);
    const lFlick = nowTick % 6 < 3;
    ctx.fillStyle = lFlick ? '#fde047' : '#f59e0b';
    ctx.fillRect(nx + 13, ny + 11, 8, 10);
    // Warm amber lantern glow pool
    const lGrad = ctx.createRadialGradient(nx + 17, ny + 16, 4, nx + 17, ny + 16, 86);
    lGrad.addColorStop(0, 'rgba(253, 224, 71, 0.34)');
    lGrad.addColorStop(0.5, 'rgba(245, 158, 11, 0.14)');
    lGrad.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = lGrad;
    ctx.beginPath();
    ctx.arc(nx + 17, ny + 16, 86, 0, Math.PI * 2);
    ctx.fill();

    // 6. Classic Wooden Cottage Bed (Headboard, Mattress, Pillow, Emerald Quilt)
    const bx = cx - 44;
    const by = cy - 54;
    const bw = 88;
    const bh = 116;
    // Drop shadow
    ctx.fillStyle = 'rgba(0, 0, 0, 0.48)';
    ctx.fillRect(bx + 6, by + 8, bw, bh);
    // Wooden bed frame & posts
    ctx.fillStyle = '#78350f';
    ctx.fillRect(bx, by, bw, bh);
    ctx.fillStyle = '#92400e';
    ctx.fillRect(bx + 3, by + 3, bw - 6, 16); // Headboard
    ctx.fillStyle = '#451a03';
    ctx.fillRect(bx - 3, by - 4, 10, 14);
    ctx.fillRect(bx + bw - 7, by - 4, 10, 14);
    ctx.fillRect(bx - 3, by + bh - 10, 10, 12);
    ctx.fillRect(bx + bw - 7, by + bh - 10, 10, 12);

    // White sheet & fluffy pillow
    ctx.fillStyle = '#f8fafc';
    ctx.fillRect(bx + 8, by + 20, bw - 16, 30);
    ctx.fillStyle = '#e2e8f0';
    ctx.fillRect(bx + 14, by + 23, bw - 28, 22);
    ctx.strokeStyle = '#94a3b8';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(bx + 14, by + 23, bw - 28, 22);

    // 7. Link Lying in Bed (Flickers into Shadow Link as glitch rises!)
    const shadowFlicker = glitch > 0.15 && ((nowTick % 4 === 0) || glitch > 0.58);
    // Hero's green cap (or Shadow Link's black cap with crimson fold during glitch!)
    ctx.fillStyle = shadowFlicker ? '#000000' : '#15803d';
    ctx.fillRect(cx - 16, by + 22, 32, 14);
    ctx.fillStyle = shadowFlicker ? '#DE2626' : '#22c55e';
    ctx.fillRect(cx - 24, by + 26, 12, 8);
    // Face
    ctx.fillStyle = shadowFlicker ? '#000000' : '#fed7aa';
    ctx.fillRect(cx - 12, by + 32, 24, 16);
    // Eyes (open wide — turning glowing crimson when glitching!)
    if (shadowFlicker) {
      ctx.fillStyle = '#DE2626';
      ctx.fillRect(cx - 8, by + 38, 5, 4);
      ctx.fillRect(cx + 3, by + 38, 5, 4);
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(cx - 7, by + 39, 2, 1.5);
      ctx.fillRect(cx + 4, by + 39, 2, 1.5);
    } else {
      ctx.fillStyle = '#1e293b';
      ctx.fillRect(cx - 7, by + 38, 4, 4);
      ctx.fillRect(cx + 3, by + 38, 4, 4);
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(cx - 6, by + 38, 1.5, 1.5);
      ctx.fillRect(cx + 4, by + 38, 1.5, 1.5);
    }

    // Folded Emerald Quilt / Blanket covering torso & legs (drains to dark crimson as glitch climbs)
    ctx.fillStyle = shadowFlicker ? '#450a0a' : '#16a34a';
    ctx.fillRect(bx + 8, by + 48, bw - 16, bh - 56);
    ctx.fillStyle = shadowFlicker ? '#DE2626' : '#facc15';
    ctx.fillRect(bx + 8, by + 48, bw - 16, 6);
    // Quilt stitch lines
    ctx.strokeStyle = shadowFlicker ? '#7f1d1d' : '#14532d';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(bx + 14, by + 58, bw - 28, bh - 72);

    // 8. Glitch Fracture Effect: Crimson Pentagram Bleed-Through & Horizontal Scanline Tears!
    if (glitch > 0.05) {
      // Ghostly crimson pentagram bleeding up through the wooden bed & floor!
      ctx.save();
      ctx.globalAlpha = alpha * Math.min(0.85, glitch * 0.95);
      this.renderFloorPentagram(ctx, cx, cy + 4, 72, glitch, 0, '#DE2626', nowTick);
      ctx.restore();

      // Horizontal chromatic glitch tear bars
      const tearCount = Math.floor(glitch * 14);
      for (let i = 0; i < tearCount; i++) {
        const ty = ((nowTick * 37 + i * 43) % canvasH);
        const th = 2 + (i % 5);
        ctx.fillStyle = i % 2 === 0 ? 'rgba(222, 38, 38, 0.5)' : 'rgba(0, 0, 0, 0.78)';
        ctx.fillRect(0, ty, canvasW, th);
      }
    }

    // Soft dream vignette around the edges of the cottage illusion
    const vig = ctx.createRadialGradient(cx, cy, canvasW * 0.25, cx, cy, canvasW * 0.65);
    vig.addColorStop(0, 'rgba(0, 0, 0, 0)');
    vig.addColorStop(1, 'rgba(0, 0, 0, 0.78)');
    ctx.fillStyle = vig;
    ctx.fillRect(0, 0, canvasW, canvasH);

    ctx.restore();
  }

  /**
   * Renders Ganon's spectral crimson eyes & dark ethereal flame mist hovering at top of screen when he calls out.
   */
  private renderSpectralEchoOverlay(ctx: CanvasRenderingContext2D, canvasW: number, canvasH: number): void {
    const alpha = this.ppu.echoAlpha;
    if (alpha <= 0.01) return;
    const t = Date.now() * 0.004;
    const cx = canvasW / 2;
    const cy = Math.round(canvasH * 0.23);

    ctx.save();
    // Ethereal dark crimson nebula haze behind Ganon's eyes
    const haze = ctx.createRadialGradient(cx, cy, 8, cx, cy, 98);
    haze.addColorStop(0, `rgba(222, 38, 38, ${(0.36 * alpha).toFixed(3)})`);
    haze.addColorStop(0.55, `rgba(88, 12, 24, ${(0.24 * alpha).toFixed(3)})`);
    haze.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = haze;
    ctx.beginPath();
    ctx.arc(cx, cy, 98, 0, Math.PI * 2);
    ctx.fill();

    // Faint horned demon king silhouette wisps
    ctx.globalAlpha = alpha * 0.55;
    ctx.fillStyle = '#090205';
    ctx.beginPath();
    ctx.moveTo(cx - 46, cy + 16);
    ctx.lineTo(cx - 32, cy - 26 + Math.sin(t) * 2);
    ctx.lineTo(cx - 18, cy - 8);
    ctx.lineTo(cx + 18, cy - 8);
    ctx.lineTo(cx + 32, cy - 26 + Math.cos(t) * 2);
    ctx.lineTo(cx + 46, cy + 16);
    ctx.closePath();
    ctx.fill();

    // Piercing Glowing Demon Eyes (#DE2626 outer, #fde047 / #ffffff slit core)
    const eyePulse = 0.8 + Math.sin(t * 2.2) * 0.2;
    ctx.globalAlpha = Math.min(1, alpha * 1.15 * eyePulse);
    ctx.fillStyle = this.ppu.echoColorHex || '#DE2626';
    // Left angled demon eye
    ctx.beginPath();
    ctx.moveTo(cx - 26, cy - 5);
    ctx.lineTo(cx - 8, cy + 1);
    ctx.lineTo(cx - 12, cy + 8);
    ctx.lineTo(cx - 24, cy + 4);
    ctx.closePath();
    ctx.fill();
    // Right angled demon eye
    ctx.beginPath();
    ctx.moveTo(cx + 26, cy - 5);
    ctx.lineTo(cx + 8, cy + 1);
    ctx.lineTo(cx + 12, cy + 8);
    ctx.lineTo(cx + 24, cy + 4);
    ctx.closePath();
    ctx.fill();

    // Bright pupil glints
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(cx - 18, cy + 1, 4, 2);
    ctx.fillRect(cx + 14, cy + 1, 4, 2);

    ctx.restore();
  }

  /**
   * Renders authentic curved upper & lower dark eyelids parting open (with optional twin glowing eyes in pitch black).
   */
  private renderEyelidWipeOverlay(ctx: CanvasRenderingContext2D, canvasW: number, canvasH: number): void {
    const open = this.ppu.eyelidOpen;
    if (open >= 0.995) return;

    const halfH = canvasH / 2;
    const gapHalf = halfH * open * 1.15;
    const curveLift = Math.min(48, (1 - open) * 44 + 14);

    ctx.save();
    ctx.fillStyle = '#000000';

    if (open <= 0.01) {
      ctx.fillRect(0, 0, canvasW, canvasH);
    } else {
      // Upper curved eyelid
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(canvasW, 0);
      ctx.lineTo(canvasW, halfH - gapHalf + curveLift);
      ctx.quadraticCurveTo(canvasW / 2, halfH - gapHalf - curveLift, 0, halfH - gapHalf + curveLift);
      ctx.closePath();
      ctx.fill();

      // Lower curved eyelid
      ctx.beginPath();
      ctx.moveTo(0, canvasH);
      ctx.lineTo(canvasW, canvasH);
      ctx.lineTo(canvasW, halfH + gapHalf - curveLift);
      ctx.quadraticCurveTo(canvasW / 2, halfH + gapHalf + curveLift, 0, halfH + gapHalf - curveLift);
      ctx.closePath();
      ctx.fill();

      // Subtle drowsy edge vignette blur
      ctx.strokeStyle = 'rgba(0, 0, 0, 0.55)';
      ctx.lineWidth = 10;
      ctx.beginPath();
      ctx.moveTo(0, halfH - gapHalf + curveLift);
      ctx.quadraticCurveTo(canvasW / 2, halfH - gapHalf - curveLift, canvasW, halfH - gapHalf + curveLift);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(0, halfH + gapHalf - curveLift);
      ctx.quadraticCurveTo(canvasW / 2, halfH + gapHalf + curveLift, canvasW, halfH + gapHalf - curveLift);
      ctx.stroke();
    }

    // Twin faint crimson eyes pulsing in total darkness when Ganon calls his name
    if (this.ppu.eyelidGlowEyes && open < 0.25) {
      const pulse = 0.6 + Math.sin(Date.now() * 0.008) * 0.35;
      const cx = canvasW / 2;
      const cy = canvasH / 2;
      ctx.globalAlpha = pulse;
      ctx.fillStyle = '#DE2626';
      ctx.fillRect(cx - 26, cy - 3, 14, 5);
      ctx.fillRect(cx + 12, cy - 3, 14, 5);
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(cx - 22, cy - 2, 5, 2);
      ctx.fillRect(cx + 16, cy - 2, 5, 2);
    }

    ctx.restore();
  }

  /**
   * Render SNES-style Cutscene PPU Layer:
   * Scene Overlay (Bed Illusion), MOSAIC ($2106), CGADSUB Color Math + Fog ($2131), HDMA Scanline Wave,
   * Spectral Voice Echo, Curved Eyelid Wipe, 16-step INIDISP Fade, HDMA Window Iris Wipe, Letterbox Bars, and Location Banner.
   */
  public renderPPUOverlay(ctx: CanvasRenderingContext2D, canvasW: number, canvasH: number): void {
    // -1. Full-Canvas Dream / Vision Scene Overlay (e.g. Link Waking Up in Bed Illusion)
    if (this.ppu.sceneOverlayMode === 'BED_ILLUSION' && this.ppu.sceneOverlayAlpha > 0.01) {
      this.renderBedIllusionOverlay(ctx, canvasW, canvasH);
    }

    // 0. SNES MOSAIC ($2106) Block Pixelation Quantization
    if (this.ppu.mosaicActive && this.ppu.mosaicBlockSize > 1 && typeof document !== 'undefined') {
      const blk = this.ppu.mosaicBlockSize;
      const smallW = Math.max(8, Math.floor(canvasW / blk));
      const smallH = Math.max(8, Math.floor(canvasH / blk));
      if (!this.mosaicScratchCanvas) {
        this.mosaicScratchCanvas = document.createElement('canvas');
      }
      this.mosaicScratchCanvas.width = smallW;
      this.mosaicScratchCanvas.height = smallH;
      const sctx = this.mosaicScratchCanvas.getContext('2d');
      if (sctx) {
        sctx.imageSmoothingEnabled = false;
        sctx.drawImage(ctx.canvas, 0, 0, canvasW, canvasH, 0, 0, smallW, smallH);
        ctx.save();
        ctx.imageSmoothingEnabled = false;
        ctx.drawImage(this.mosaicScratchCanvas, 0, 0, smallW, smallH, 0, 0, canvasW, canvasH);
        ctx.restore();
      }
    }

    // 0b. SNES CGADSUB ($2131) Color Math Atmospheric Tint & Drifting BG3 Fog Bands
    if (this.ppu.colorMathActive && this.ppu.colorMathAlpha > 0.01) {
      ctx.save();
      ctx.globalCompositeOperation = 'screen';
      ctx.globalAlpha = this.ppu.colorMathAlpha;
      ctx.fillStyle = this.ppu.colorMathColorHex;
      ctx.fillRect(0, 0, canvasW, canvasH);

      if (this.ppu.colorMathFogBands) {
        const shift = (Date.now() * 0.06) % canvasW;
        ctx.globalAlpha = Math.min(0.42, this.ppu.colorMathAlpha * 1.15);
        for (let row = 0; row < 7; row++) {
          const bandY = Math.round((row / 7) * canvasH + Math.sin(shift * 0.02 + row) * 10);
          const bandH = 26 + (row % 3) * 12;
          const xOff = ((shift * (row % 2 === 0 ? 1 : -0.75)) % canvasW + canvasW) % canvasW;
          ctx.fillStyle = row % 2 === 0 ? '#ffffff' : this.ppu.colorMathColorHex;
          ctx.fillRect(xOff - canvasW, bandY, canvasW * 0.65, bandH);
          ctx.fillRect(xOff, bandY, canvasW * 0.65, bandH);
        }
      }
      ctx.restore();
    }

    // 0c. SNES HDMA Scanline Shimmer Wave
    if (this.ppu.hdmaWaveActive) {
      const phase = this.ppu.hdmaWaveFrame * 0.35;
      const amp = this.ppu.hdmaWaveAmplitude;
      ctx.save();
      ctx.globalAlpha = 0.32;
      ctx.fillStyle = this.ppu.hdmaWaveColorHex;
      for (let y = 0; y < canvasH; y += 6) {
        const shift = Math.sin(phase + y * 0.08) * amp;
        ctx.fillRect(shift, y, canvasW, 2);
      }
      ctx.restore();
    }

    // 1. 16-Step Quantized INIDISP Screen Fade
    if (this.ppu.fadeAlpha > 0.01) {
      ctx.save();
      ctx.globalAlpha = this.ppu.fadeAlpha;
      ctx.fillStyle = this.ppu.fadeColorHex;
      ctx.fillRect(0, 0, canvasW, canvasH);
      ctx.restore();
    }

    // 1b. Curved Eyelid Awakening Wipe (above scene overlay / fade, below spectral voice eyes)
    this.renderEyelidWipeOverlay(ctx, canvasW, canvasH);

    // 1c. Spectral Voice Echo Presence (Ganon calling in the dark & over the pentagram)
    if (this.ppu.echoAlpha > 0.01) {
      this.renderSpectralEchoOverlay(ctx, canvasW, canvasH);
    }

    // 2. SNES HDMA Window Iris Wipe
    if (this.ppu.irisActive) {
      const maxRad = Math.hypot(canvasW, canvasH) * 0.65;
      const radius = Math.max(0, maxRad * this.ppu.irisProgress);
      ctx.save();
      ctx.fillStyle = '#000000';
      ctx.beginPath();
      ctx.rect(0, 0, canvasW, canvasH);
      ctx.arc(canvasW / 2, canvasH / 2, radius, 0, Math.PI * 2, true);
      ctx.fill('evenodd');
      ctx.restore();
    }

    // 3. Cinematic Letterbox Bars (pure black with thin #DE2626 trim)
    if (this.ppu.letterboxProgress > 0.01) {
      const barH = Math.round(22 * this.ppu.letterboxProgress);
      ctx.fillStyle = '#000000';
      ctx.fillRect(0, 0, canvasW, barH);
      ctx.fillRect(0, canvasH - barH, canvasW, barH);
      ctx.fillStyle = '#DE2626';
      ctx.fillRect(0, barH - 1, canvasW, 1);
      ctx.fillRect(0, canvasH - barH, canvasW, 1);
    }

    // 4. Cinematic Story / Location Banner
    if (this.ppu.banner) {
      const b = this.ppu.banner;
      const fadeIn = Math.min(1, (b.maxTimer - b.timer) / 12);
      const fadeOut = Math.min(1, b.timer / 15);
      const alpha = Math.min(fadeIn, fadeOut);
      ctx.save();
      ctx.globalAlpha = alpha;
      const boxW = Math.min(canvasW - 24, 240);
      const boxH = 38;
      const bx = Math.round((canvasW - boxW) / 2);
      const by = 46;
      ctx.fillStyle = 'rgba(0, 0, 0, 0.9)';
      ctx.fillRect(bx, by, boxW, boxH);
      ctx.strokeStyle = '#DE2626';
      ctx.lineWidth = 1.5;
      ctx.strokeRect(bx, by, boxW, boxH);
      ctx.textAlign = 'center';
      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 11px monospace';
      ctx.fillText(b.title, canvasW / 2, by + 17);
      ctx.fillStyle = '#a1a1aa';
      ctx.font = '8px monospace';
      ctx.fillText(b.subtitle, canvasW / 2, by + 30);
      ctx.textAlign = 'left';
      ctx.restore();
    }
  }
}
