/**
 * Library:         GameViewport.tsx
 * Module Purpose:  Top-Down Pixel-Art Engine with AABB Bounding Box Physics, Vector Knockback, Y-Sorted Depth & In-Canvas HUD
 * Author:          Elton Boehnen · boehnenelton2024@gmail.com
 * Relational_ID:   105a0003-2026-1025-9999-000000000112
 * Version:         200113
 */

import React, { useEffect, useRef, useCallback, useState } from 'react';
import { bejsonEngine, GameEventData } from '../engine/bejsonEngine';
import { shadowEngine } from '../lib/lib_bejson_Gaming_shadow_engine';
import { bejsonGaming } from '../lib/lib_bejson_Gaming_engine';
import { projectilePhysics, DroppedItem, ObjectCollisionBox } from '../lib/lib_bejson_Gaming_projectile_physics';
import { soundEngine } from '../engine/soundEngine';
import { physicsEngine, KnockbackState } from '../engine/physicsEngine';
import { screenEffects } from '../lib/lib_bejson_Gaming_screen_effects';
import { spritePerspectiveEngine } from '../lib/lib_bejson_Viewport_sprites';
import { spatialWorldEngine, SpatialCoordinateMath } from '../lib/lib_bejson_Gaming_spatial_world_engine';
import { CutsceneActorInstance, CutsceneRuntimeBridge } from '../lib/lib_bejson_Gaming_cutscene_vm';
import { ActiveDialogSnapshot } from '../lib/lib_bejson_Gaming_dialog_engine';
import { combatEngine, CombatAffinity, ChargeAttackMode } from '../lib/lib_bejson_Gaming_combat_engine';
import { GamepadDeck } from './GamepadDeck';
import { DialogueOverlay } from './DialogueOverlay';

interface Props {
  onTriggerDialogue: (event: GameEventData) => void;
  crtEnabled: boolean;
  onOpenInventory: () => void;
  onOpenSettings: () => void;
  onOpenWorldMap: () => void;
  isDebugMode?: boolean;
  debugResetNonce?: number;
  activeDialogue?: GameEventData | null;
  schemaDialog?: ActiveDialogSnapshot | null;
  onAdvanceDialog?: () => void;
  onSelectChoice?: (idx: number) => void;
  onCloseDialogue?: () => void;
}

interface EnemyState {
  id: string;
  name: string;
  type: 'slime' | 'guard';
  x: number;
  y: number;
  hp: number;
  maxHp: number;
  attack: number;
  defense: number;
  affinity: CombatAffinity;
  facing: 'UP' | 'DOWN' | 'LEFT' | 'RIGHT';
  hurtTime: number;
  staggerTimer: number;
  knockback: KnockbackState;
}

interface FloatingCombatText {
  x: number;
  y: number;
  text: string;
  color: string;
  timer: number;
  maxTimer: number;
}

interface OtherProjectile {
  x: number;
  y: number;
  vx: number;
  vy: number;
  type: 'arrow' | 'bolt' | 'bomb';
  timer: number;
}

interface DestructibleProp {
  id: string;
  x: number;
  y: number;
  type: 'pot' | 'bush' | 'pedestal' | 'chest';
  destroyed: boolean;
  opened?: boolean;
  openAnimTimer?: number;
  worldFlag?: string;
  icon?: string;
  title?: string;
  itemId?: string;
}

// Y-Renderable interface for 2.5D Top-to-Bottom depth sorting
interface RenderableEntity {
  sortY: number;
  type: 'prop' | 'item' | 'portal' | 'ganon' | 'enemy' | 'cutscene_actor' | 'projectile' | 'player';
  data: any;
}

export const GameViewport: React.FC<Props> = ({
  onTriggerDialogue,
  crtEnabled,
  onOpenInventory,
  onOpenSettings,
  onOpenWorldMap,
  isDebugMode = false,
  debugResetNonce = 0,
  activeDialogue = null,
  schemaDialog = null,
  onAdvanceDialog,
  onSelectChoice,
  onCloseDialogue
}) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const keysRef = useRef<{ [key: string]: boolean }>({});
  const joystickVectorRef = useRef({ x: 0, y: 0 });

  // Player Knockback Vector & Invincibility State
  const playerKnockbackRef = useRef<KnockbackState>({ vx: 0, vy: 0 });
  const playerHurtRef = useRef<number>(0);

  // Sword Charge State (Holding B / J / Z Button)
  const bHeldTimeRef = useRef<number>(0);
  const isChargingRef = useRef<boolean>(false);

  // Active Non-Boomerang Projectiles & Props
  const otherProjectilesRef = useRef<OtherProjectile[]>([]);
  const propsRef = useRef<DestructibleProp[]>([
    { id: 'sc_pot_nw', x: 144, y: 160, type: 'pot', destroyed: false },
    { id: 'sc_pot_ne', x: 368, y: 160, type: 'pot', destroyed: false },
    { id: 'sc_pot_sw', x: 144, y: 352, type: 'pot', destroyed: false },
    { id: 'sc_pot_se', x: 368, y: 352, type: 'pot', destroyed: false }
  ]);

  // Dynamic Level Enemy States & Combat Animation State
  const enemiesRef = useRef<EnemyState[]>([]);
  const combatPopupsRef = useRef<FloatingCombatText[]>([]);
  const slashAnimRef = useRef<{
    x: number;
    y: number;
    dir: string;
    timer: number;
    maxTimer: number;
    variation: number;
    reachPx: number;
    colorHex: string;
    chargeMode: ChargeAttackMode;
  } | null>(null);
  const swordVariationRef = useRef<number>(0);
  const spinAnimRef = useRef<{ x: number; y: number; timer: number; maxTimer: number; reachPx: number; colorHex: string } | null>(null);
  const swordCooldownRef = useRef<number>(0);
  const bowCooldownRef = useRef<number>(0);
  const isSheathedRef = useRef<boolean>(false);
  const isShieldBlockingRef = useRef<boolean>(false);
  const perfectBlockTimerRef = useRef<number>(0);
  const openingTriggeredRef = useRef(false);
  const [activeCutsceneSkip, setActiveCutsceneSkip] = useState<{ title: string; skippable: boolean } | null>(null);
  const [cutsceneSpeed, setCutsceneSpeed] = useState<1 | 2 | 4>(1);
  const lastCutsceneSlugRef = useRef<string | null>(null);
  const lastOverworldSectorRef = useRef<number>(-1);
  const sectorBannerRef = useRef<{ title: string; subtitle: string; timer: number; maxTimer: number } | null>(null);

  const pushCombatPopup = useCallback((x: number, y: number, text: string, color: string = '#ffffff', duration: number = 42) => {
    combatPopupsRef.current.push({ x, y, text, color, timer: duration, maxTimer: duration });
    if (combatPopupsRef.current.length > 24) {
      combatPopupsRef.current.shift();
    }
  }, []);

  const buildCutsceneBridge = useCallback((): CutsceneRuntimeBridge => ({
    getLevelSlug: () => bejsonEngine.currentLevelSlug,
    getPlayerPos: () => ({ x: bejsonEngine.playerX, y: bejsonEngine.playerY }),
    setPlayerPos: (x, y) => {
      bejsonEngine.playerX = x;
      bejsonEngine.playerY = y;
    },
    getPlayerFacing: () => bejsonEngine.playerFacing,
    setPlayerFacing: (dir) => {
      bejsonEngine.playerFacing = dir;
    },
    getTileSizePx: () => 16,
    isTileWalkable: (col, row) => bejsonEngine.isTileWalkable(col, row),
    getEvalContext: () => bejsonEngine.getEvalContext(shadowEngine.rupees),
    playSfx: (sfxName) => {
      if (sfxName === 'dark_aura') soundEngine.playDarkAuraSFX();
      else if (sfxName === 'ganon_call') soundEngine.playGanonCallSFX();
      else if (sfxName === 'heartbeat') soundEngine.playHeartbeatSFX();
      else if (sfxName === 'torch_ignite') soundEngine.playTorchIgniteSFX();
      else if (sfxName === 'illusion_shatter') soundEngine.playIllusionShatterSFX();
      else if (sfxName === 'hit') soundEngine.playHitSFX();
      else if (sfxName === 'rupee') soundEngine.playRupeePickupSFX();
      else if (sfxName === 'heart') soundEngine.playHeartPickupSFX();
      else soundEngine.playChimeSFX();
    },
    triggerShake: (intensity, durationSec) => screenEffects.triggerShake(intensity, durationSec),
    triggerFlash: (colorHex, alpha, durationSec) => screenEffects.triggerFlash(colorHex, alpha, durationSec),
    unlockItem: (itemSlug) => {
      shadowEngine.unlockYItem(itemSlug, true);
      soundEngine.playChimeSFX();
    },
    warpLevel: (levelSlug, spawnX, spawnY) => {
      bejsonEngine.currentLevelSlug = levelSlug;
      bejsonEngine.playerX = spawnX;
      bejsonEngine.playerY = spawnY;
      bejsonEngine.cutsceneVM.notifyLevelChanged(levelSlug);
    }
  }), []);

  // Item pickup handler callback
  const handleItemPickup = useCallback((item: DroppedItem) => {
    if (item.type === 'rupee') {
      soundEngine.playRupeePickupSFX();
      shadowEngine.rupees = Math.min(shadowEngine.maxRupees, shadowEngine.rupees + item.value);
    } else if (item.type === 'heart') {
      soundEngine.playHeartPickupSFX();
      bejsonEngine.playerHp = Math.min(bejsonEngine.playerMaxHp, bejsonEngine.playerHp + item.value);
    } else if (item.type === 'bomb') {
      soundEngine.playChimeSFX();
      shadowEngine.bombs = Math.min(shadowEngine.maxBombs, shadowEngine.bombs + item.value);
    } else if (item.type === 'arrow') {
      soundEngine.playChimeSFX();
      shadowEngine.arrows = Math.min(shadowEngine.maxArrows, shadowEngine.arrows + item.value);
    } else {
      soundEngine.playChimeSFX();
    }
  }, []);

  // Initialize level actors strictly from BEJSON actor_stats & actors tables
  const syncEnemiesForLevel = useCallback((levelSlug: string) => {
    const actorInstances = bejsonEngine.getActorsForLevel(levelSlug);
    const enemyList: EnemyState[] = actorInstances
      .filter(a => a.role === 'ENEMY_MOB')
      .map(a => {
        const stat = combatEngine.getActorStats(a.archetypeSlug);
        const maxHp = stat?.maxHp ?? (a.hp || 35);
        return {
          id: a.uuid,
          name: a.displayName,
          type: a.archetypeSlug === 'guard' ? 'guard' : 'slime',
          x: a.x,
          y: a.y,
          hp: a.hp || maxHp,
          maxHp,
          attack: a.attack || stat?.baseAttack || 10,
          defense: stat?.baseDefense ?? a.defense ?? 2,
          affinity: stat?.affinity ?? 'NEUTRAL',
          facing: 'DOWN',
          hurtTime: 0,
          staggerTimer: 0,
          knockback: { vx: 0, vy: 0 }
        };
      });
    enemiesRef.current = enemyList;
  }, []);

  const openChestProp = useCallback((prop: DestructibleProp): DestructibleProp => {
    if (prop.opened) return prop;
    soundEngine.playChimeSFX();
    screenEffects.triggerFlash('#FFFFFF', 0.35, 0.22);

    let unlockedLabel = prop.title || 'TREASURE';
    let subtitle = 'EQUIPPED TO [Y] SLOT · PRESS [Y] TO USE';

    const tunicChestMap: Record<string, string> = {
      chest_tunic_t1: 'shadow_tunic',
      chest_tunic_t2: 'cobalt_mail_tunic',
      chest_tunic_t3: 'crimson_blood_mail',
      chest_tunic_t4: 'void_sovereign_mail'
    };

    if (prop.itemId && (prop.itemId === 'shadow_boomerang' || prop.itemId === 'shadow_crossbow' || prop.itemId === 'dark_bow')) {
      const item = shadowEngine.unlockYItem(prop.itemId, true);
      if (item) unlockedLabel = item.name.toUpperCase();
    } else if (prop.itemId && tunicChestMap[prop.itemId]) {
      const tunicSlug = tunicChestMap[prop.itemId];
      shadowEngine.unlockTunic(tunicSlug, true);
      const spec = combatEngine.getTunicSpec(tunicSlug);
      unlockedLabel = (spec?.displayName || tunicSlug).toUpperCase();
      subtitle = `+${spec?.defenseBonus ?? 0} DEF · EQUIPPED IN PACK -> GEAR`;
    } else if (prop.itemId === 'chest_debug_weapons') {
      shadowEngine.unlockAllCombatGear();
      unlockedLabel = 'FULL COMBAT ARSENAL';
      subtitle = 'ALL 4 SWORDS, 4 TUNICS & 3 SHIELDS UNLOCKED IN GEAR';
    }

    if (prop.worldFlag) {
      bejsonEngine.worldState.setFlag(prop.worldFlag, true);
      bejsonEngine.worldState.reconcileQuests(bejsonEngine.getEvalContext(shadowEngine.rupees));
    }

    bejsonEngine.cutsceneVM.ppu.banner = {
      title: `GOT ${unlockedLabel}!`,
      subtitle,
      timer: 85,
      maxTimer: 85
    };

    return { ...prop, opened: true, openAnimTimer: 55 };
  }, []);

  const syncPropsForLevel = useCallback((levelSlug: string) => {
    if (levelSlug === 'debug_chamber') {
      const cx = 512;
      const cy = 512;
      const loadedProps: DestructibleProp[] = [
        // NW Arsenal Pedestal (Dark Bow) & Breakable Combat Targets
        { id: 'ped_bow', x: 320, y: 384, type: 'pedestal', destroyed: false, itemId: 'dark_bow', icon: '🏹', title: 'DARK BOW' },
        { id: 'p1', x: cx - 180, y: cy - 60, type: 'pot', destroyed: false },
        { id: 'p2', x: cx - 220, y: cy - 60, type: 'bush', destroyed: false },
        { id: 'p3', x: cx - 140, y: cy - 60, type: 'pot', destroyed: false },
        { id: 'p4', x: cx - 260, y: cy - 60, type: 'bush', destroyed: false }
      ];
      let hasBoomerangChest = false;
      let hasCrossbowChest = false;

      const objDoc = (bejsonEngine as any).getDocument?.('objects');
      if (objDoc && Array.isArray(objDoc.Fields) && Array.isArray(objDoc.Values)) {
        const slugI = objDoc.Fields.findIndex((f: any) => f.name === 'obj_slug_code');
        const nameI = objDoc.Fields.findIndex((f: any) => f.name === 'obj_display_name');
        const xI = objDoc.Fields.findIndex((f: any) => f.name === 'obj_tile_coord_x_index');
        const yI = objDoc.Fields.findIndex((f: any) => f.name === 'obj_tile_coord_y_index');
        for (const row of objDoc.Values) {
          const oSlug = String(row[slugI] || '');
          if (oSlug === 'chest_boomerang') {
            hasBoomerangChest = true;
            loadedProps.push({
              id: oSlug,
              x: (Number(row[xI]) || 24) * 16,
              y: (Number(row[yI]) || 24) * 16,
              type: 'chest',
              destroyed: false,
              opened: shadowEngine.isYItemUnlocked('shadow_boomerang'),
              itemId: 'shadow_boomerang',
              worldFlag: 'dbg_chest_boomerang_opened',
              icon: '🪃',
              title: 'BOOMERANG'
            });
          } else if (oSlug === 'chest_crossbow') {
            hasCrossbowChest = true;
            loadedProps.push({
              id: oSlug,
              x: (Number(row[xI]) || 28) * 16,
              y: (Number(row[yI]) || 24) * 16,
              type: 'chest',
              destroyed: false,
              opened: shadowEngine.isYItemUnlocked('shadow_crossbow'),
              itemId: 'shadow_crossbow',
              worldFlag: 'dbg_chest_crossbow_opened',
              icon: '🎯',
              title: 'CROSSBOW'
            });
          } else if (oSlug === 'chest_debug_weapons') {
            loadedProps.push({
              id: oSlug,
              x: (Number(row[xI]) || 6) * 16,
              y: (Number(row[yI]) || 6) * 16,
              type: 'chest',
              destroyed: false,
              opened: shadowEngine.isSwordUnlocked('ganon_doom_blade'),
              itemId: 'chest_debug_weapons',
              icon: '⚔️',
              title: 'ARSENAL CHEST'
            });
          } else if (oSlug.startsWith('chest_tunic_')) {
            loadedProps.push({
              id: oSlug,
              x: (Number(row[xI]) || 26) * 16,
              y: (Number(row[yI]) || 26) * 16,
              type: 'chest',
              destroyed: false,
              opened: false,
              itemId: oSlug,
              icon: '🛡️',
              title: String(row[nameI] || oSlug).replace(' Chest', '')
            });
          }
        }
      }

      if (!hasBoomerangChest) {
        loadedProps.push({
          id: 'chest_boomerang',
          x: 384,
          y: 384,
          type: 'chest',
          destroyed: false,
          opened: shadowEngine.isYItemUnlocked('shadow_boomerang'),
          itemId: 'shadow_boomerang',
          worldFlag: 'dbg_chest_boomerang_opened',
          icon: '🪃',
          title: 'BOOMERANG'
        });
      }
      if (!hasCrossbowChest) {
        loadedProps.push({
          id: 'chest_crossbow',
          x: 448,
          y: 384,
          type: 'chest',
          destroyed: false,
          opened: shadowEngine.isYItemUnlocked('shadow_crossbow'),
          itemId: 'shadow_crossbow',
          worldFlag: 'dbg_chest_crossbow_opened',
          icon: '🎯',
          title: 'CROSSBOW'
        });
      }
      propsRef.current = loadedProps;
    } else if (levelSlug === 'shadow_cave') {
      // Shadow Cave Alcove Supply Urns (tucked neatly into West/East Ritual Alcoves)
      propsRef.current = [
        { id: 'sc_pot_nw', x: 88, y: 220, type: 'pot', destroyed: false },
        { id: 'sc_pot_ne', x: 424, y: 220, type: 'pot', destroyed: false },
        { id: 'sc_pot_sw', x: 88, y: 292, type: 'pot', destroyed: false },
        { id: 'sc_pot_se', x: 424, y: 292, type: 'pot', destroyed: false }
      ];
    } else {
      // Empty 8x8 Overworld Grid has 0 pre-populated location props
      propsRef.current = [];
    }
  }, []);

  useEffect(() => {
    syncEnemiesForLevel(bejsonEngine.currentLevelSlug);
    syncPropsForLevel(bejsonEngine.currentLevelSlug);
  }, [syncEnemiesForLevel, syncPropsForLevel, isDebugMode, debugResetNonce]);

  // Execute Sword Slash (BEJSON-Driven Swing Cadence, Reach, Attack Bonus, Affinity & Charge Multipliers)
  const executeSwordSlash = useCallback(
    (chargeMode: ChargeAttackMode = 'NORMAL') => {
      if (bejsonEngine.cutsceneVM.isInputLocked() || bejsonEngine.dialogEngine.isOpen()) return;
      if (isSheathedRef.current) {
        isSheathedRef.current = false;
        soundEngine.playChimeSFX();
        bHeldTimeRef.current = 0;
        return;
      }

      if (chargeMode === 'NORMAL' && (swordCooldownRef.current > 0 || (slashAnimRef.current && slashAnimRef.current.timer > 0))) {
        return;
      }

      const swordSpec = combatEngine.getSwordSpec(shadowEngine.equippedSwordSlug);
      const playerStat = combatEngine.getActorStats('player');
      const cooldownFrames = combatEngine.getSwingCooldownFrames(shadowEngine.equippedSwordSlug);
      const swingFrames = Math.max(12, Math.min(24, Math.round(cooldownFrames * 0.8)));
      const reach = swordSpec?.reachPx ?? 22;
      const bladeColor = swordSpec?.colorHex ?? '#DE2626';

      soundEngine.playSlashSFX();
      if (chargeMode === 'HELD_2S') {
        screenEffects.triggerFlash('#FFFFFF', 0.25, 0.14);
      }
      const px = bejsonEngine.playerX;
      const py = bejsonEngine.playerY;
      const dir = bejsonEngine.playerFacing;

      const varIdx = swordVariationRef.current % 3;
      swordVariationRef.current = (swordVariationRef.current + 1) % 3;

      slashAnimRef.current = {
        x: px,
        y: py,
        dir,
        timer: swingFrames,
        maxTimer: swingFrames,
        variation: varIdx,
        reachPx: reach,
        colorHex: bladeColor,
        chargeMode
      };
      swordCooldownRef.current = chargeMode === 'HELD_2S' ? cooldownFrames + 6 : cooldownFrames;

      let hitX = px;
      let hitY = py;
      const strikeDist = reach + 8;
      if (dir === 'UP') hitY -= strikeDist;
      if (dir === 'DOWN') hitY += strikeDist;
      if (dir === 'LEFT') hitX -= strikeDist;
      if (dir === 'RIGHT') hitX += strikeDist;

      const boxHalf = Math.round(14 + reach * 0.25);

      // Cut bushes / break pots / open chests / activate pedestals with AABB check
      propsRef.current = propsRef.current.map(prop => {
        if (!prop.destroyed && physicsEngine.checkAABBRaw(hitX - boxHalf, hitY - boxHalf, boxHalf * 2, boxHalf * 2, prop.x - 10, prop.y - 10, 20, 20)) {
          if (prop.type === 'chest') {
            return openChestProp(prop);
          }
          if (prop.type === 'pedestal') {
            if (prop.itemId) {
              shadowEngine.unlockYItem(prop.itemId, true);
              soundEngine.playChimeSFX();
              screenEffects.triggerFlash('#FFFFFF', 0.3, 0.2);
            }
            return prop;
          }
          if (prop.type === 'pot') {
            soundEngine.playPotBreakSFX();
          } else {
            soundEngine.playBushCutSFX();
          }
          projectilePhysics.spawnDrop(prop.x, prop.y);
          return { ...prop, destroyed: true };
        }
        return prop;
      });

      // Evaluate BEJSON Combat Damage Formula & Vector Knockback against Enemies
      const attackerBase = playerStat?.baseAttack ?? 20;
      const swordBonus = swordSpec?.attackBonus ?? 15;
      const attackerAffinity: CombatAffinity = swordSpec?.affinity ?? playerStat?.affinity ?? 'DARK';

      enemiesRef.current = enemiesRef.current.map(enemy => {
        if (enemy.hp <= 0) return enemy;
        const isHit = physicsEngine.checkAABBRaw(
          hitX - boxHalf - 2,
          hitY - boxHalf - 2,
          (boxHalf + 2) * 2,
          (boxHalf + 2) * 2,
          enemy.x - 12,
          enemy.y - 12,
          24,
          24
        );
        if (isHit) {
          const hit = combatEngine.calculateCombatHit({
            attackerBaseAttack: attackerBase,
            swordBonus,
            attackerAffinity,
            defenderAffinity: enemy.affinity,
            chargeMode,
            targetBaseDefense: enemy.defense,
            tunicDefense: 0,
            shieldBlocking: false
          });

          screenEffects.triggerShake(chargeMode === 'HELD_2S' ? 8 : 6, 0.22);
          const newHp = Math.max(0, enemy.hp - hit.finalDamage);
          const tag =
            chargeMode === 'HELD_2S'
              ? `-${hit.finalDamage} CHG!`
              : hit.affinityMult > 1
              ? `-${hit.finalDamage} ★`
              : `-${hit.finalDamage}`;
          pushCombatPopup(enemy.x, enemy.y - 16, tag, hit.affinityMult > 1 ? '#fde047' : '#ffffff');

          if (newHp === 0) {
            soundEngine.playEnemyDeathSFX();
            projectilePhysics.spawnDrop(enemy.x, enemy.y);
          } else {
            soundEngine.playHitSFX();
          }

          const kbForce = chargeMode === 'HELD_2S' ? 11.5 : 8.5;
          const kb = physicsEngine.calculateKnockbackVector(px, py, enemy.x, enemy.y, kbForce);
          return {
            ...enemy,
            hp: newHp,
            hurtTime: 14,
            knockback: kb
          };
        }
        return enemy;
      });
    },
    [openChestProp, pushCombatPopup]
  );

  // Whirling Blade (Full 360° Spin Attack — BEJSON ChargeMult 1.80x + High-Risk Recovery)
  const executeWhirlingBlade = useCallback(() => {
    if (bejsonEngine.cutsceneVM.isInputLocked() || bejsonEngine.dialogEngine.isOpen()) return;
    const swordSpec = combatEngine.getSwordSpec(shadowEngine.equippedSwordSlug);
    const playerStat = combatEngine.getActorStats('player');
    const reach = swordSpec?.reachPx ?? 22;
    const bladeColor = swordSpec?.colorHex ?? '#DE2626';
    const spinRadius = reach + 18;

    soundEngine.playSpinAttackSFX();
    screenEffects.triggerShake(12, 0.4);
    screenEffects.triggerFlash('#DE2626', 0.35, 0.2);
    const px = bejsonEngine.playerX;
    const py = bejsonEngine.playerY;

    spinAnimRef.current = { x: px, y: py, timer: 22, maxTimer: 22, reachPx: reach, colorHex: bladeColor };
    // High-risk / high-reward spin recovery window scaled from weapon cadence
    swordCooldownRef.current = combatEngine.getSwingCooldownFrames(shadowEngine.equippedSwordSlug) + 16;

    const attackerBase = playerStat?.baseAttack ?? 20;
    const swordBonus = swordSpec?.attackBonus ?? 15;
    const attackerAffinity: CombatAffinity = swordSpec?.affinity ?? playerStat?.affinity ?? 'DARK';

    // Damage surrounding enemies with 360° Vector Knockback using BEJSON 1.80x Spin Multiplier
    enemiesRef.current = enemiesRef.current.map(enemy => {
      if (enemy.hp <= 0) return enemy;
      const isHit = physicsEngine.checkAABBRaw(
        px - spinRadius,
        py - spinRadius,
        spinRadius * 2,
        spinRadius * 2,
        enemy.x - 12,
        enemy.y - 12,
        24,
        24
      );
      if (isHit) {
        const hit = combatEngine.calculateCombatHit({
          attackerBaseAttack: attackerBase,
          swordBonus,
          attackerAffinity,
          defenderAffinity: enemy.affinity,
          chargeMode: 'SPIN',
          targetBaseDefense: enemy.defense,
          tunicDefense: 0,
          shieldBlocking: false
        });
        const newHp = Math.max(0, enemy.hp - hit.finalDamage);
        pushCombatPopup(enemy.x, enemy.y - 18, `-${hit.finalDamage} SPIN!`, '#DE2626', 50);

        if (newHp === 0) {
          soundEngine.playEnemyDeathSFX();
          projectilePhysics.spawnDrop(enemy.x, enemy.y);
        } else {
          soundEngine.playHitSFX();
        }

        const kb = physicsEngine.calculateKnockbackVector(px, py, enemy.x, enemy.y, 14.0);
        return {
          ...enemy,
          hp: newHp,
          hurtTime: 16,
          knockback: kb
        };
      }
      return enemy;
    });

    // Cut all surrounding bushes & pots
    propsRef.current = propsRef.current.map(prop => {
      if (!prop.destroyed && physicsEngine.checkAABBRaw(px - spinRadius, py - spinRadius, spinRadius * 2, spinRadius * 2, prop.x - 10, prop.y - 10, 20, 20)) {
        if (prop.type === 'pot') {
          soundEngine.playPotBreakSFX();
        } else {
          soundEngine.playBushCutSFX();
        }
        projectilePhysics.spawnDrop(prop.x, prop.y);
        return { ...prop, destroyed: true };
      }
      return prop;
    });
  }, [pushCombatPopup]);

  // Activate Currently Selected Y-Button Item
  const executeYItem = useCallback(() => {
    if (bejsonEngine.cutsceneVM.isInputLocked() || bejsonEngine.dialogEngine.isOpen()) return;
    isSheathedRef.current = false;
    const activeItem = shadowEngine.getActiveYItem();
    if (!activeItem || !activeItem.unlocked) return;

    const px = bejsonEngine.playerX;
    const py = bejsonEngine.playerY;
    const dir = bejsonEngine.playerFacing;

    if (activeItem.id === 'shadow_boomerang') {
      if (projectilePhysics.boomerangs.length > 0) return;
      soundEngine.playBoomerangSFX();
      projectilePhysics.spawnBoomerang(px, py, dir, 0);
    } else if (activeItem.id === 'dark_bow') {
      if (bowCooldownRef.current > 0) return; // Controlled reciprocation speed limit!
      if (shadowEngine.arrows <= 0) return;
      shadowEngine.arrows--;
      bowCooldownRef.current = 26; // ~0.43s reloading cooldown between shots

      soundEngine.playSlashSFX();

      let vx = 0;
      let vy = 0;
      const arrowSpeed = 5.2; // Controlled, realistic arrow velocity
      if (dir === 'UP') vy = -arrowSpeed;
      if (dir === 'DOWN') vy = arrowSpeed;
      if (dir === 'LEFT') vx = -arrowSpeed;
      if (dir === 'RIGHT') vx = arrowSpeed;

      otherProjectilesRef.current.push({ x: px, y: py, vx, vy, type: 'arrow', timer: 55 });
    } else if (activeItem.id === 'shadow_crossbow') {
      if (bowCooldownRef.current > 0) return;
      if (shadowEngine.arrows <= 0) return;
      shadowEngine.arrows--;
      bowCooldownRef.current = 38;
      soundEngine.playSlashSFX();
      let vx = 0;
      let vy = 0;
      const boltSpeed = 6.2;
      if (dir === 'UP') vy = -boltSpeed;
      if (dir === 'DOWN') vy = boltSpeed;
      if (dir === 'LEFT') vx = -boltSpeed;
      if (dir === 'RIGHT') vx = boltSpeed;
      otherProjectilesRef.current.push({ x: px, y: py, vx, vy, type: 'bolt', timer: 65 });
    } else if (activeItem.id === 'dark_bombs') {
      if (shadowEngine.bombs <= 0) return;
      shadowEngine.bombs--;
      soundEngine.playDarkAuraSFX();

      otherProjectilesRef.current.push({ x: px, y: py, vx: 0, vy: 0, type: 'bomb', timer: 60 });
    } else if (activeItem.id === 'dark_elixir') {
      if (bejsonEngine.playerHp < bejsonEngine.playerMaxHp) {
        bejsonEngine.playerHp = Math.min(bejsonEngine.playerMaxHp, bejsonEngine.playerHp + 50);
        bejsonEngine.magicPoints = Math.min(bejsonEngine.maxMagicPoints, bejsonEngine.magicPoints + 50);
        soundEngine.playChimeSFX();
      }
    }
  }, []);

  // Context Action A-Button (DO Window + BEJSON 105a Conditional ON_INTERACT Triggers)
  const executeInteract = useCallback(() => {
    // 1. If a BEJSON dialog graph is open, A/E advances it seamlessly on mobile & desktop
    if (bejsonEngine.dialogEngine.isOpen()) {
      bejsonEngine.dialogEngine.advance(
        bejsonEngine.worldState,
        bejsonEngine.getEvalContext(shadowEngine.rupees)
      );
      soundEngine.playChimeSFX();
      return;
    }

    // 2. Ignore world interaction while a locking cutscene controls actors
    if (bejsonEngine.cutsceneVM.isInputLocked()) return;

    // 3. Evaluate BEJSON 105a Conditional ON_INTERACT Triggers (e.g., Castle Door, Cave Altar)
    const bridge = buildCutsceneBridge();
    if (
      bejsonEngine.cutsceneVM.evaluateInteractTriggers(
        bejsonEngine.worldState,
        bejsonEngine.dialogEngine,
        bridge
      )
    ) {
      soundEngine.playChimeSFX();
      return;
    }

    const px = bejsonEngine.playerX;
    const py = bejsonEngine.playerY;

    let interactedProp = false;
    propsRef.current = propsRef.current.map(prop => {
      if (!prop.destroyed && physicsEngine.checkAABBRaw(px - 22, py - 22, 44, 44, prop.x - 12, prop.y - 12, 24, 24)) {
        if (prop.type === 'chest') {
          interactedProp = true;
          if (!prop.opened) {
            return openChestProp(prop);
          }
          soundEngine.playTextBeepSFX();
          return prop;
        }
        if (prop.type === 'pedestal') {
          if (prop.itemId) {
            shadowEngine.unlockYItem(prop.itemId, true);
            soundEngine.playChimeSFX();
            screenEffects.triggerFlash('#FFFFFF', 0.3, 0.2);
            bejsonEngine.cutsceneVM.ppu.banner = {
              title: `EQUIPPED ${prop.title || 'ITEM'}`,
              subtitle: 'PRESS [Y] TO USE',
              timer: 65,
              maxTimer: 65
            };
            interactedProp = true;
          }
          return prop;
        }
        soundEngine.playChimeSFX();
        interactedProp = true;
        projectilePhysics.spawnDrop(prop.x, prop.y);
        return { ...prop, destroyed: true };
      }
      return prop;
    });

    if (interactedProp) return;

    // Ganon interaction in Ganon Sanctuary
    if (bejsonEngine.currentLevelSlug === 'ganon_sanctuary' && Math.hypot(px - 512, py - 200) < 60) {
      const evt = bejsonEngine.triggerOpeningCutscene();
      if (evt) {
        soundEngine.playDarkAuraSFX();
        onTriggerDialogue(evt);
        openingTriggeredRef.current = true;
      }
    }

    // Princess Zelda interaction in Princess Tower
    if (bejsonEngine.currentLevelSlug === 'princess_tower' && Math.hypot(px - 256, py - 180) < 50) {
      const evt = bejsonEngine.getEventByUuid('994b1b9c-42b1-415f-8d21-6233d9672392');
      if (evt) {
        soundEngine.playChimeSFX();
        onTriggerDialogue(evt);
      }
    }
  }, [onTriggerDialogue, buildCutsceneBridge, openChestProp]);

  const handleJoystickMove = useCallback((x: number, y: number) => {
    joystickVectorRef.current = { x, y };
  }, []);

  // Keyboard Listeners (including Shield Guard / Perfect Block on Shift/L and Sheath on F)
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      const key = e.key.toLowerCase();
      const wasDown = Boolean(keysRef.current[key]);
      keysRef.current[key] = true;

      if ((key === 'shift' || key === 'l') && !wasDown) {
        if (!isSheathedRef.current) {
          isShieldBlockingRef.current = true;
          perfectBlockTimerRef.current = combatEngine.getPerfectBlockWindowFrames();
        }
      }
      if (key === 'f' && !wasDown) {
        isSheathedRef.current = !isSheathedRef.current;
        if (isSheathedRef.current) isShieldBlockingRef.current = false;
        soundEngine.playChimeSFX();
      }
      if ((key === 'j' || key === 'z' || key === 'b') && !wasDown) {
        executeSwordSlash('NORMAL');
      }
      if (key === 'k' || key === 'x') {
        if (bejsonEngine.cutsceneVM.isInputLocked() || bejsonEngine.dialogEngine.isOpen()) return;
        soundEngine.playChimeSFX();
        onOpenWorldMap();
      }
      if (key === 'y' || key === 'i') {
        executeYItem();
      }
      if (key === 'e' || key === 'a' || e.key === ' ') {
        executeInteract();
      }
    };

    const handleKeyUp = (e: KeyboardEvent) => {
      const key = e.key.toLowerCase();
      keysRef.current[key] = false;
      if (key === 'shift' || key === 'l') {
        if (!keysRef.current['shift'] && !keysRef.current['l']) {
          isShieldBlockingRef.current = false;
          perfectBlockTimerRef.current = 0;
        }
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('keyup', handleKeyUp);

    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('keyup', handleKeyUp);
    };
  }, [executeSwordSlash, executeYItem, executeInteract, onOpenWorldMap]);

  // Main Render & AABB Physics Game Loop (60 FPS)
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let animId: number;
    let tick = 0;

    const gameLoop = () => {
      tick++;

      // Current Level Map Specs
      const currentLvl = bejsonEngine.getCurrentLevelData();
      const tilesW = currentLvl?.width || 64;
      const tilesH = currentLvl?.height || 64;
      const tileUnitPx = 16;
      const mapWorldWidth = tilesW * tileUnitPx;
      const mapWorldHeight = tilesH * tileUnitPx;

      // Update Player Input & Velocity
      const speed = 2.8;
      let dx = 0;
      let dy = 0;

      if (keysRef.current['w'] || keysRef.current['arrowup']) {
        dy -= speed;
        bejsonEngine.playerFacing = 'UP';
      }
      if (keysRef.current['s'] || keysRef.current['arrowdown']) {
        dy += speed;
        bejsonEngine.playerFacing = 'DOWN';
      }
      if (keysRef.current['a'] || keysRef.current['arrowleft']) {
        dx -= speed;
        bejsonEngine.playerFacing = 'LEFT';
      }
      if (keysRef.current['d'] || keysRef.current['arrowright']) {
        dx += speed;
        bejsonEngine.playerFacing = 'RIGHT';
      }

      // Analog Joystick Input
      const jx = joystickVectorRef.current.x;
      const jy = joystickVectorRef.current.y;
      if (Math.hypot(jx, jy) > 0.15) {
        dx = jx * speed;
        dy = jy * speed;
        if (Math.abs(jx) > Math.abs(jy)) {
          bejsonEngine.playerFacing = jx > 0 ? 'RIGHT' : 'LEFT';
        } else {
          bejsonEngine.playerFacing = jy > 0 ? 'DOWN' : 'UP';
        }
      }

      const isMoving = Math.hypot(dx, dy) > 0.1;

      // Active Biome Audio Profile Calculation & Environmental Synth Dispatch
      let activeBiomeSlug = 'dark_grass';
      if (currentLvl?.slug === 'debug_chamber') {
        const pTileX = Math.floor(bejsonEngine.playerX / tileUnitPx);
        const pTileY = Math.floor(bejsonEngine.playerY / tileUnitPx);
        if (pTileX < 32 && pTileY < 32) activeBiomeSlug = 'dark_grass';
        else if (pTileX >= 32 && pTileY < 32) activeBiomeSlug = 'sanctuary_obsidian';
        else if (pTileX < 32 && pTileY >= 32) activeBiomeSlug = 'subterranean_cave';
        else activeBiomeSlug = 'desert_sand';
      } else if (currentLvl?.slug === 'ganon_sanctuary') {
        activeBiomeSlug = 'sanctuary_obsidian';
      } else if (currentLvl?.slug === 'forgotten_cavern') {
        activeBiomeSlug = 'subterranean_cave';
      }

      const activeAudioProf = bejsonGaming.getAudioProfileForBiome(activeBiomeSlug);

      if (isMoving && tick % 16 === 0) {
        soundEngine.playBiomeFootstep(activeAudioProf);
      }

      if (tick % 30 === 0) {
        soundEngine.updateAmbientBiomeDrone(activeAudioProf);
      }

      // Sword B Button Charging (Monotonic: Held 2s [120f] = 1.40x Heavy Charge Slash; Full Charge [160f] = 1.80x Spin Attack)
      const hold2sFrames = combatEngine.getRules().charge2sHoldFrames || 120;
      const fullSpinFrames = hold2sFrames + 40;
      if (keysRef.current['b'] || keysRef.current['j'] || keysRef.current['z']) {
        bHeldTimeRef.current++;
        if (bHeldTimeRef.current > 25 && !isSheathedRef.current) {
          isChargingRef.current = true;
          if (bHeldTimeRef.current === hold2sFrames || bHeldTimeRef.current === fullSpinFrames) {
            soundEngine.playChimeSFX();
          }
        }
      } else {
        if (isChargingRef.current && !isSheathedRef.current) {
          if (bHeldTimeRef.current >= fullSpinFrames) {
            executeWhirlingBlade();
          } else if (bHeldTimeRef.current >= hold2sFrames) {
            executeSwordSlash('HELD_2S');
          }
        }
        bHeldTimeRef.current = 0;
        isChargingRef.current = false;
      }

      if (perfectBlockTimerRef.current > 0) {
        perfectBlockTimerRef.current--;
      }

      // Apply Player Knockback Physics & Friction Decay
      const pKb = playerKnockbackRef.current;
      dx += pKb.vx;
      dy += pKb.vy;
      physicsEngine.applyFriction(pKb, 0.82);

      if (swordCooldownRef.current > 0) swordCooldownRef.current--;
      if (bowCooldownRef.current > 0) bowCooldownRef.current--;

      if (playerHurtRef.current > 0) {
        playerHurtRef.current--;
      }

      // Step BEJSON 105a Cooperative Cutscene VM & 3-Phase Conditional Triggers
      const cutsceneBridge = buildCutsceneBridge();
      bejsonEngine.cutsceneVM.tick(bejsonEngine.worldState, bejsonEngine.dialogEngine, cutsceneBridge);

      const activeCsInfo = bejsonEngine.cutsceneVM.getActiveCutsceneInfo();
      const activeCsSlug = activeCsInfo ? activeCsInfo.slug : null;
      if (activeCsSlug !== lastCutsceneSlugRef.current) {
        lastCutsceneSlugRef.current = activeCsSlug;
        setActiveCutsceneSkip(activeCsInfo ? { title: activeCsInfo.title, skippable: activeCsInfo.skippable } : null);
        setCutsceneSpeed(bejsonEngine.cutsceneVM.getPlaybackSpeed());
      }

      // Freeze player movement when Game Over, Locking Cutscene, or Branching Dialog is active
      if (bejsonEngine.isGameOver || bejsonEngine.cutsceneVM.isInputLocked() || bejsonEngine.dialogEngine.isOpen()) {
        dx = 0;
        dy = 0;
      }

      // BEJSON-Driven Solid Tile Collision Check (Shadow Cave Lair + All Crafted Overworld Sectors + Debug Chamber NE A* Pillars)
      const shadowCaveWorldObjs = bejsonEngine.currentLevelSlug === 'shadow_cave'
        ? bejsonEngine.getLevelWorldObjects('shadow_cave')
        : [];
      const overworldWorldObjs = bejsonEngine.currentLevelSlug === 'overworld_grid'
        ? bejsonEngine.getLevelWorldObjects('overworld_grid')
        : [];
      const isOverworldSolidAt = (testX: number, testY: number, halfW = 6, topOff = 2, botOff = 7): boolean => {
        const lvlSlug = bejsonEngine.currentLevelSlug;
        if (lvlSlug !== 'overworld_grid' && lvlSlug !== 'debug_chamber' && lvlSlug !== 'shadow_cave') return false;
        const minC = Math.floor((testX - halfW) / tileUnitPx);
        const maxC = Math.floor((testX + halfW) / tileUnitPx);
        const minR = Math.floor((testY - topOff) / tileUnitPx);
        const maxR = Math.floor((testY + botOff) / tileUnitPx);
        for (let rr = minR; rr <= maxR; rr++) {
          for (let cc = minC; cc <= maxC; cc++) {
            if (lvlSlug === 'overworld_grid') {
              const tile = bejsonEngine.getOverworldTile(cc, rr);
              if (tile && tile.solid) return true;
            } else if (lvlSlug === 'shadow_cave') {
              const sc = bejsonEngine.getShadowCaveTile(cc, rr);
              if (sc && sc.solid) return true;
            } else if (lvlSlug === 'debug_chamber') {
              if (bejsonEngine.isDebugChamberPillarTile(cc, rr)) return true;
            }
          }
        }
        // Solid BEJSON WorldObject footprints in Shadow Cave & Overworld Landmarks
        const activeObjs = lvlSlug === 'shadow_cave' ? shadowCaveWorldObjs : lvlSlug === 'overworld_grid' ? overworldWorldObjs : [];
        if (activeObjs.length > 0) {
          for (const obj of activeObjs) {
            if (!obj.solid) continue;
            const ox = obj.tileX * tileUnitPx + 8;
            const oy = obj.tileY * tileUnitPx + 8;
            const radX = obj.slug === 'svg_obsidian_throne_altar' ? 26 : obj.slug === 'svg_ow_harbor_beacon' ? 11 : 8;
            const radY = obj.slug === 'svg_obsidian_throne_altar' ? 14 : 8;
            if (
              testX + halfW > ox - radX &&
              testX - halfW < ox + radX &&
              testY + botOff > oy - radY &&
              testY - topOff < oy + radY
            ) {
              return true;
            }
          }
        }
        return false;
      };

      // AABB Bounding Box Collision Check for Player against Map Boundaries, Solid BEJSON Tiles & Props
      const moveSteps = Math.max(1, Math.ceil(Math.max(Math.abs(dx), Math.abs(dy)) / 4));
      const stepDx = dx / moveSteps;
      const stepDy = dy / moveSteps;
      let nextPx = bejsonEngine.playerX;
      let nextPy = bejsonEngine.playerY;

      for (let s = 0; s < moveSteps; s++) {
        // Axis-separated X resolution
        const candX = Math.max(24, Math.min(mapWorldWidth - 24, nextPx + stepDx));
        let blockedX = isOverworldSolidAt(candX, nextPy);
        if (!blockedX) {
          for (const pr of propsRef.current) {
            if (!pr.destroyed && physicsEngine.checkAABBRaw(candX - 8, nextPy - 8, 16, 16, pr.x - 9, pr.y - 9, 18, 18)) {
              blockedX = true;
              break;
            }
          }
        }
        if (!blockedX) nextPx = candX;

        // Axis-separated Y resolution
        const candY = Math.max(24, Math.min(mapWorldHeight - 24, nextPy + stepDy));
        let blockedY = isOverworldSolidAt(nextPx, candY);
        if (!blockedY) {
          for (const pr of propsRef.current) {
            if (!pr.destroyed && physicsEngine.checkAABBRaw(nextPx - 8, candY - 8, 16, 16, pr.x - 9, pr.y - 9, 18, 18)) {
              blockedY = true;
              break;
            }
          }
        }
        if (!blockedY) nextPy = candY;
      }

      bejsonEngine.playerX = nextPx;
      bejsonEngine.playerY = nextPy;

      const px = bejsonEngine.playerX;
      const py = bejsonEngine.playerY;

      screenEffects.update(1 / 60);

      // Dynamic Camera Viewport Follow System with $0600 Sector / Supertile Clamping
      const zoomScale = 1.25;
      const viewportWorldW = canvas.width / zoomScale;
      const viewportWorldH = canvas.height / zoomScale;

      if (bejsonEngine.currentLevelSlug === 'overworld_grid') {
        spatialWorldEngine.activeDomain = 'OVERWORLD';
        spatialWorldEngine.updateOverworldCameraClamps(px, py);
      } else if (bejsonEngine.currentLevelSlug === 'shadow_cave') {
        spatialWorldEngine.activeDomain = 'UNDERWORLD';
        spatialWorldEngine.updateUnderworldCameraClamps(px, py);
      } else {
        spatialWorldEngine.activeDomain = 'DEBUG';
        spatialWorldEngine.cameraClamps = {
          minX: 0,
          minY: 0,
          maxX: mapWorldWidth,
          maxY: mapWorldHeight
        };
      }

      const clampMinX = spatialWorldEngine.cameraClamps.minX;
      const clampMinY = spatialWorldEngine.cameraClamps.minY;
      const clampMaxX = Math.max(clampMinX, spatialWorldEngine.cameraClamps.maxX - viewportWorldW);
      const clampMaxY = Math.max(clampMinY, spatialWorldEngine.cameraClamps.maxY - viewportWorldH);

      const focusX = bejsonEngine.cutsceneVM.camera.active ? bejsonEngine.cutsceneVM.camera.x : px;
      const focusY = bejsonEngine.cutsceneVM.camera.active ? bejsonEngine.cutsceneVM.camera.y : py;

      let camX = focusX - viewportWorldW / 2 + screenEffects.shake.offsetX;
      let camY = focusY - viewportWorldH / 2 + screenEffects.shake.offsetY;

      camX = Math.max(clampMinX, Math.min(clampMaxX, camX));
      camY = Math.max(clampMinY, Math.min(clampMaxY, camY));

      // Frustum Culling bounds
      const minCol = Math.max(0, Math.floor(camX / tileUnitPx) - 1);
      const maxCol = Math.min(tilesW - 1, Math.ceil((camX + viewportWorldW) / tileUnitPx) + 1);
      const minRow = Math.max(0, Math.floor(camY / tileUnitPx) - 1);
      const maxRow = Math.min(tilesH - 1, Math.ceil((camY + viewportWorldH) / tileUnitPx) + 1);

      // Update Projectiles & Pickups
      projectilePhysics.updateBoomerangs(px, py, handleItemPickup);
      projectilePhysics.updateDroppedItems(px, py, handleItemPickup);

      // Build active object collision boxes (Props & World Wall Boundaries)
      const activeObjectCollisionBoxes: ObjectCollisionBox[] = [
        ...propsRef.current
          .filter(pr => !pr.destroyed)
          .map(pr => ({
            id: pr.id,
            x: pr.x,
            y: pr.y,
            width: 18,
            height: 18,
            isSolid: true,
            isBreakable: true,
            causesBoomerangReturn: false,
            boomerangCrushThrough: true
          })),
        {
          id: 'bound_top',
          x: mapWorldWidth / 2,
          y: 12,
          width: mapWorldWidth,
          height: 24,
          isSolid: true,
          isBreakable: false,
          causesBoomerangReturn: true,
          boomerangCrushThrough: false
        },
        {
          id: 'bound_bottom',
          x: mapWorldWidth / 2,
          y: mapWorldHeight - 12,
          width: mapWorldWidth,
          height: 24,
          isSolid: true,
          isBreakable: false,
          causesBoomerangReturn: true,
          boomerangCrushThrough: false
        },
        {
          id: 'bound_left',
          x: 12,
          y: mapWorldHeight / 2,
          width: 24,
          height: mapWorldHeight,
          isSolid: true,
          isBreakable: false,
          causesBoomerangReturn: true,
          boomerangCrushThrough: false
        },
        {
          id: 'bound_right',
          x: mapWorldWidth - 12,
          y: mapWorldHeight / 2,
          width: 24,
          height: mapWorldHeight,
          isSolid: true,
          isBreakable: false,
          causesBoomerangReturn: true,
          boomerangCrushThrough: false
        }
      ];

      // Check Boomerang collision with world objects & solid walls
      projectilePhysics.checkBoomerangObjectCollisions(
        activeObjectCollisionBoxes,
        (hitObj) => {
          // Breakable object hit: crush through & destroy prop, spawn drop
          const hitProp = propsRef.current.find(pr => pr.id === hitObj.id);
          if (hitProp && !hitProp.destroyed) {
            hitProp.destroyed = true;
            soundEngine.playHitSFX();
            screenEffects.triggerShake(4, 0.15);
            projectilePhysics.spawnDrop(hitProp.x, hitProp.y);
          }
        },
        (_b) => {
          // Solid non-breakable obstacle or boundary wall hit: bounce & return early!
          soundEngine.playHitSFX();
          screenEffects.triggerShake(3, 0.1);
        }
      );

      // Boomerang collision against solid BEJSON terrain tiles (castle walls, towers, moat)
      projectilePhysics.boomerangs.forEach(b => {
        if (b.outwardTimer > 0 && isOverworldSolidAt(b.x, b.y, 4, 4, 4)) {
          b.outwardTimer = 0;
          soundEngine.playHitSFX();
          screenEffects.triggerShake(3, 0.1);
        }
      });

      // Check Boomerang hit against enemies
      projectilePhysics.boomerangs.forEach(b => {
        enemiesRef.current = enemiesRef.current.map(e => {
          if (e.hp > 0 && physicsEngine.checkAABBRaw(b.x - 8, b.y - 8, 16, 16, e.x - 10, e.y - 10, 20, 20)) {
            soundEngine.playHitSFX();
            const newHp = Math.max(0, e.hp - 15);
            if (newHp === 0) projectilePhysics.spawnDrop(e.x, e.y);
            const kb = physicsEngine.calculateKnockbackVector(b.x, b.y, e.x, e.y, 6.0);
            return { ...e, hp: newHp, hurtTime: 10, knockback: kb };
          }
          return e;
        });
      });

      // Auto-trigger opening dialogue when walking up to Ganon
      if (
        bejsonEngine.currentLevelSlug === 'ganon_sanctuary' &&
        !openingTriggeredRef.current &&
        bejsonEngine.playerY <= 300
      ) {
        openingTriggeredRef.current = true;
        const evt = bejsonEngine.triggerOpeningCutscene();
        if (evt) {
          soundEngine.playDarkAuraSFX();
          onTriggerDialogue(evt);
        }
      }

      // Check level transition portals (Shadow Cave <-> Empty 8x8 Overworld Grid)
      const portals = bejsonEngine.getPortalsForLevel(bejsonEngine.currentLevelSlug);
      portals.forEach(port => {
        const portPxX = port.sourceX * tileUnitPx;
        const portPxY = port.sourceY * tileUnitPx;
        if (physicsEngine.checkAABBRaw(px - 10, py - 10, 20, 20, portPxX - 14, portPxY - 14, 28, 28)) {
          if (bejsonEngine.currentLevelSlug === 'overworld_grid') {
            spatialWorldEngine.enterShadowCaveFromOverworld(px, py);
          } else if (bejsonEngine.currentLevelSlug === 'shadow_cave') {
            spatialWorldEngine.exitShadowCaveToOverworld();
          }
          bejsonEngine.switchLevelByUuid(port.targetLvlUuid, port.targetX, port.targetY);
          bejsonEngine.cutsceneVM.notifyLevelChanged(bejsonEngine.currentLevelSlug);
          syncEnemiesForLevel(bejsonEngine.currentLevelSlug);
          syncPropsForLevel(bejsonEngine.currentLevelSlug);
          soundEngine.playChimeSFX();
        }
      });

      // Update Other Projectiles
      otherProjectilesRef.current = otherProjectilesRef.current
        .map(p => {
          const nx = p.x + p.vx;
          const ny = p.y + p.vy;
          const nt = p.timer - 1;

          if (p.type === 'bomb' && nt === 0) {
            soundEngine.playHitSFX();
            enemiesRef.current = enemiesRef.current.map(e => {
              if (physicsEngine.checkAABBRaw(p.x - 30, p.y - 30, 60, 60, e.x - 10, e.y - 10, 20, 20)) {
                const newHp = Math.max(0, e.hp - 50);
                if (newHp === 0) projectilePhysics.spawnDrop(e.x, e.y);
                const kb = physicsEngine.calculateKnockbackVector(p.x, p.y, e.x, e.y, 16.0);
                return { ...e, hp: newHp, hurtTime: 15, knockback: kb };
              }
              return e;
            });
            propsRef.current = propsRef.current.map(pr => {
              if (physicsEngine.checkAABBRaw(p.x - 30, p.y - 30, 60, 60, pr.x - 10, pr.y - 10, 20, 20)) {
                projectilePhysics.spawnDrop(pr.x, pr.y);
                return { ...pr, destroyed: true };
              }
              return pr;
            });
          }

          if (p.type === 'arrow' || p.type === 'bolt') {
            if (isOverworldSolidAt(nx, ny, 3, 3, 3)) {
              soundEngine.playHitSFX();
              return { ...p, x: nx, y: ny, timer: 0 };
            }
            const isBolt = p.type === 'bolt';
            const dmg = isBolt ? 35 : 20;
            const kbForce = isBolt ? 12.0 : 8.0;
            enemiesRef.current = enemiesRef.current.map(e => {
              if (e.hp > 0 && physicsEngine.checkAABBRaw(nx - 4, ny - 4, 8, 8, e.x - 10, e.y - 10, 20, 20)) {
                soundEngine.playHitSFX();
                const newHp = Math.max(0, e.hp - dmg);
                if (newHp === 0) projectilePhysics.spawnDrop(e.x, e.y);
                const kb = physicsEngine.calculateKnockbackVector(p.x, p.y, e.x, e.y, kbForce);
                return { ...e, hp: newHp, hurtTime: isBolt ? 16 : 10, knockback: kb };
              }
              return e;
            });
          }

          return { ...p, x: nx, y: ny, timer: nt };
        })
        .filter(p => p.timer > 0);

      // Update Enemy AI, Stagger States & BEJSON Combat Contact Resolution (frozen on Game Over)
      const isSwingingNow = Boolean((slashAnimRef.current && slashAnimRef.current.timer > 0) || (spinAnimRef.current && spinAnimRef.current.timer > 0));
      const equippedTunicSpec = combatEngine.getTunicSpec(shadowEngine.equippedTunicSlug);
      const equippedShieldSpec = combatEngine.getShieldSpec(shadowEngine.equippedShieldSlug);
      const playerBaseStat = combatEngine.getActorStats('player');

      enemiesRef.current = bejsonEngine.isGameOver ? enemiesRef.current : enemiesRef.current.map(e => {
        if (e.hp <= 0) return e;

        // Apply Enemy Knockback & Friction
        let targetEx = e.x + e.knockback.vx;
        let targetEy = e.y + e.knockback.vy;
        physicsEngine.applyFriction(e.knockback, 0.82);

        const nextStagger = Math.max(0, e.staggerTimer - 1);

        // AI Chasing logic when not heavily knocked back and not staggered
        const dist = Math.hypot(bejsonEngine.playerX - targetEx, bejsonEngine.playerY - targetEy);
        if (nextStagger <= 0 && Math.hypot(e.knockback.vx, e.knockback.vy) < 0.5 && dist < 180 && dist > 18) {
          const eSpeed = e.type === 'guard' ? 1.4 : 0.9;
          targetEx += ((bejsonEngine.playerX - targetEx) / dist) * eSpeed;
          targetEy += ((bejsonEngine.playerY - targetEy) / dist) * eSpeed;
        }

        // Axis-separated BEJSON solid tile collision for enemies
        let ex = e.x;
        let ey = e.y;
        const clampedEx = Math.max(20, Math.min(mapWorldWidth - 20, targetEx));
        if (!isOverworldSolidAt(clampedEx, ey, 7, 4, 7)) ex = clampedEx;
        const clampedEy = Math.max(20, Math.min(mapWorldHeight - 20, targetEy));
        if (!isOverworldSolidAt(ex, clampedEy, 7, 4, 7)) ey = clampedEy;

        let updatedStagger = nextStagger;
        let updatedKnockback = e.knockback;

        // Check AABB collision with player (skipped while enemy is staggered)
        const hitPlayer = updatedStagger <= 0 && physicsEngine.checkAABBRaw(ex - 8, ey - 8, 16, 16, px - 8, py - 8, 16, 16);
        if (hitPlayer && playerHurtRef.current <= 0 && !bejsonEngine.isGameOver) {
          const relX = ex - px;
          const relY = ey - py;
          const facingDir = bejsonEngine.playerFacing;
          const isFacingEnemy =
            (facingDir === 'UP' && relY <= 4) ||
            (facingDir === 'DOWN' && relY >= -4) ||
            (facingDir === 'LEFT' && relX <= 4) ||
            (facingDir === 'RIGHT' && relX >= -4);

          const isActiveGuard = isShieldBlockingRef.current && !isSheathedRef.current;
          const isFrontalShield = !isSheathedRef.current && !isSwingingNow && isFacingEnemy;
          const shieldBlocking = isActiveGuard || isFrontalShield;
          const isPerfectBlock = isActiveGuard && perfectBlockTimerRef.current > 0;

          const hit = combatEngine.calculateCombatHit({
            attackerBaseAttack: e.attack,
            swordBonus: 0,
            attackerAffinity: e.affinity,
            defenderAffinity: playerBaseStat?.affinity ?? 'DARK',
            chargeMode: 'NORMAL',
            targetBaseDefense: playerBaseStat?.baseDefense ?? 8,
            tunicDefense: equippedTunicSpec?.defenseBonus ?? 5,
            shieldBlocking,
            shieldAbsorptionPct: equippedShieldSpec?.blockAbsorptionPct ?? 0.6,
            isPerfectBlock
          });

          if (!bejsonEngine.isGodMode && hit.finalDamage > 0) {
            bejsonEngine.playerHp = Math.max(0, bejsonEngine.playerHp - hit.finalDamage);
            if (bejsonEngine.playerHp <= 0) {
              bejsonEngine.isGameOver = true;
            }
          }

          if (hit.isPerfectBlock) {
            soundEngine.playShieldBlockSFX(true);
            screenEffects.triggerFlash('#FFFFFF', 0.42, 0.16);
            screenEffects.triggerShake(4, 0.12);
            pushCombatPopup(px, py - 24, 'PERFECT BLOCK!', '#fde047', 48);
            if (hit.didStagger) {
              updatedStagger = hit.staggerFrames;
              updatedKnockback = physicsEngine.calculateKnockbackVector(px, py, ex, ey, 9.5);
              pushCombatPopup(ex, ey - 22, 'STAGGERED!', '#38bdf8', 52);
            }
          } else if (hit.wasBlocked) {
            soundEngine.playShieldBlockSFX(false);
            screenEffects.triggerShake(4, 0.16);
            screenEffects.triggerFlash('#94a3b8', 0.22, 0.12);
            pushCombatPopup(
              px,
              py - 22,
              hit.finalDamage === 0 ? 'BLOCKED!' : `BLK -${hit.finalDamage}`,
              hit.finalDamage === 0 ? '#34d399' : '#e2e8f0',
              42
            );
          } else {
            soundEngine.playPlayerHurtSFX();
            screenEffects.triggerShake(10, 0.35);
            screenEffects.triggerFlash('#DE2626', 0.55, 0.25);
            pushCombatPopup(px, py - 22, `-${hit.finalDamage} HP`, '#DE2626', 44);
          }

          playerHurtRef.current = 24; // Invincibility frames

          // Knockback resistance from equipped BEJSON shield when blocking
          const kbResist = shieldBlocking ? equippedShieldSpec?.knockbackResistPct ?? 0 : 0;
          const kbForce = 9.0 * (1 - kbResist);
          playerKnockbackRef.current = physicsEngine.calculateKnockbackVector(ex, ey, px, py, kbForce);
        }

        return {
          ...e,
          x: ex,
          y: ey,
          hurtTime: Math.max(0, e.hurtTime - 1),
          staggerTimer: updatedStagger,
          knockback: updatedKnockback
        };
      });

      // Update floating combat popups
      combatPopupsRef.current = combatPopupsRef.current
        .map(pop => ({ ...pop, y: pop.y - 0.35, timer: pop.timer - 1 }))
        .filter(pop => pop.timer > 0);

      // Clear Canvas Background
      ctx.fillStyle = '#050505';
      ctx.fillRect(0, 0, canvas.width, canvas.height);

      // BEGIN WORLD TRANSFORM (CAMERA VIEWPORT CONTEXT)
      ctx.save();
      ctx.scale(zoomScale, zoomScale);
      ctx.translate(-camX, -camY);

      const isShadowCave = bejsonEngine.currentLevelSlug === 'shadow_cave';

      // 1. PASS 1 (BG1): TERRAIN BACKGROUND METATILE GRID RENDERING
      for (let r = minRow; r <= maxRow; r++) {
        for (let c = minCol; c <= maxCol; c++) {
          const tx = c * tileUnitPx;
          const ty = r * tileUnitPx;
          const isBoundary = r === 0 || r === tilesH - 1 || c === 0 || c === tilesW - 1;
          const isSouthExitGap = isShadowCave && r === tilesH - 1 && c >= 15 && c <= 17;

          if (isBoundary && !isSouthExitGap && !isShadowCave) {
            ctx.fillStyle = '#1c281e';
            ctx.fillRect(tx, ty, tileUnitPx, tileUnitPx);

            ctx.fillStyle = '#2d4232';
            ctx.fillRect(tx + 2, ty + 2, tileUnitPx - 4, 12);

            ctx.strokeStyle = '#0f1710';
            ctx.lineWidth = 1;
            ctx.strokeRect(tx, ty, tileUnitPx, tileUnitPx);
          } else if (bejsonEngine.currentLevelSlug === 'debug_chamber') {
            if (bejsonEngine.isDebugChamberPillarTile(c, r)) {
              // Solid Stone A* Obstacle Pillar (NE Quadrant)
              ctx.fillStyle = '#52525b';
              ctx.fillRect(tx, ty, tileUnitPx, tileUnitPx);
              ctx.fillStyle = '#71717a';
              ctx.fillRect(tx + 1, ty + 1, tileUnitPx - 2, 5);
              ctx.fillStyle = '#DE2626';
              ctx.fillRect(tx + 2, ty + 2, tileUnitPx - 4, 2);
              ctx.strokeStyle = '#09090b';
              ctx.lineWidth = 1;
              ctx.strokeRect(tx + 0.5, ty + 0.5, tileUnitPx - 1, tileUnitPx - 1);
            } else {
              const isHallway = (c >= 30 && c <= 33) || (r >= 30 && r <= 33);
              if (isHallway) {
                const altWay = (r + c) % 2 === 0;
                ctx.fillStyle = altWay ? '#52525b' : '#3f3f46';
                ctx.fillRect(tx, ty, tileUnitPx, tileUnitPx);
                ctx.strokeStyle = '#27272a';
                ctx.lineWidth = 0.5;
                ctx.strokeRect(tx, ty, tileUnitPx, tileUnitPx);
              } else if (c < 30 && r < 30) {
                const alt = (r + c) % 2 === 0;
                ctx.fillStyle = alt ? '#2e7d32' : '#256628';
                ctx.fillRect(tx, ty, tileUnitPx, tileUnitPx);
              } else if (c > 33 && r < 30) {
                const alt = (r + c) % 2 === 0;
                ctx.fillStyle = alt ? '#26262a' : '#1e1e22';
                ctx.fillRect(tx, ty, tileUnitPx, tileUnitPx);
                ctx.strokeStyle = '#333338';
                ctx.lineWidth = 0.5;
                ctx.strokeRect(tx + 1, ty + 1, tileUnitPx - 2, tileUnitPx - 2);
              } else if (c < 30 && r > 33) {
                const alt = (r + c) % 2 === 0;
                ctx.fillStyle = alt ? '#3f3f46' : '#27272a';
                ctx.fillRect(tx, ty, tileUnitPx, tileUnitPx);
              } else {
                const alt = (r + c) % 2 === 0;
                ctx.fillStyle = alt ? '#b45309' : '#92400e';
                ctx.fillRect(tx, ty, tileUnitPx, tileUnitPx);
              }
            }
          } else if (isShadowCave) {
            // Supertile 0x00: Full Tri-Color Gothic Obsidian Lair (Driven by BEJSON cave_chunk_0_0.105.bejson)
            const scTile = bejsonEngine.getShadowCaveTile(c, r);
            const g = scTile ? scTile.ground : 1;
            const alt = (r + c) % 2 === 0;
            if (g === 0) {
              // Abyssal Void Chasm (Pure Black with subtle dark fissure specks)
              ctx.fillStyle = '#000000';
              ctx.fillRect(tx, ty, tileUnitPx, tileUnitPx);
              if (((c * 13 + r * 7) % 11) === 0) {
                ctx.fillStyle = '#18181b';
                ctx.fillRect(tx + 4, ty + 6, 4, 1);
              }
            } else if (g === 2) {
              // Jagged Obsidian Cavern Wall with White Bevel & Crimson Vein Cracks
              ctx.fillStyle = '#050507';
              ctx.fillRect(tx, ty, tileUnitPx, tileUnitPx);
              ctx.fillStyle = '#141418';
              ctx.fillRect(tx + 1, ty + 1, tileUnitPx - 2, 11);
              ctx.fillStyle = 'rgba(255, 255, 255, 0.16)';
              ctx.fillRect(tx + 1, ty + 1, tileUnitPx - 2, 1.5);
              ctx.strokeStyle = '#000000';
              ctx.lineWidth = 1;
              ctx.strokeRect(tx + 0.5, ty + 0.5, tileUnitPx - 1, tileUnitPx - 1);
              if ((c + r * 3) % 5 === 0) {
                const veinPulse = 0.5 + 0.5 * Math.sin(tick * 0.05 + c + r);
                ctx.fillStyle = `rgba(222, 38, 38, ${(0.35 + veinPulse * 0.45).toFixed(2)})`;
                ctx.fillRect(tx + 4, ty + 5, 6, 1.5);
                ctx.fillRect(tx + 8, ty + 6, 1.5, 5);
              }
            } else if (g === 3) {
              // Raised Ritual Dais Stone (Dark Obsidian Slab with subtle white bevel)
              ctx.fillStyle = alt ? '#15151a' : '#111116';
              ctx.fillRect(tx, ty, tileUnitPx, tileUnitPx);
              ctx.strokeStyle = 'rgba(255, 255, 255, 0.07)';
              ctx.lineWidth = 0.75;
              ctx.strokeRect(tx + 0.5, ty + 0.5, tileUnitPx - 1, tileUnitPx - 1);
              if ((c === 11 || c === 20 || r === 11 || r === 20) && (c >= 11 && c <= 20 && r >= 11 && r <= 20)) {
                ctx.fillStyle = 'rgba(222, 38, 38, 0.25)';
                ctx.fillRect(tx + 7, ty + 7, 2, 2);
              }
            } else if (g === 4) {
              // Crimson Blood-Cloth Carpet Runner (Tri-Color: #DE2626 + #FFFFFF trim + #000000 seam)
              ctx.fillStyle = '#09090b';
              ctx.fillRect(tx, ty, tileUnitPx, tileUnitPx);
              ctx.fillStyle = '#991b1b';
              ctx.fillRect(tx + 1, ty, tileUnitPx - 2, tileUnitPx);
              ctx.fillStyle = '#DE2626';
              ctx.fillRect(tx + 3, ty, tileUnitPx - 6, tileUnitPx);
              // Crisp white woven border on outer carpet edge
              ctx.fillStyle = '#ffffff';
              if (c === 15) ctx.fillRect(tx + 1, ty, 1.5, tileUnitPx);
              if (c === 16) ctx.fillRect(tx + tileUnitPx - 2.5, ty, 1.5, tileUnitPx);
              if (r % 2 === 0) {
                ctx.fillStyle = 'rgba(0, 0, 0, 0.28)';
                ctx.fillRect(tx + 4, ty + 7, tileUnitPx - 8, 2);
              }
            } else if (g === 5) {
              // Recessed Glowing Crimson Blood-Channel Conduit
              ctx.fillStyle = '#0a0a0e';
              ctx.fillRect(tx, ty, tileUnitPx, tileUnitPx);
              const pulse = 0.55 + 0.45 * Math.sin(tick * 0.08 - (Math.abs(c - 16) + Math.abs(r - 16)) * 0.6);
              ctx.fillStyle = `rgba(222, 38, 38, ${(0.45 + pulse * 0.55).toFixed(2)})`;
              ctx.fillRect(tx + 4, ty + 4, 8, 8);
              ctx.fillStyle = `rgba(255, 255, 255, ${(pulse * 0.55).toFixed(2)})`;
              ctx.fillRect(tx + 7, ty + 7, 2, 2);
              ctx.strokeStyle = '#1f1f26';
              ctx.lineWidth = 1;
              ctx.strokeRect(tx + 0.5, ty + 0.5, tileUnitPx - 1, tileUnitPx - 1);
            } else if (g === 6) {
              // Carved Obsidian Pillar Plinth Base (Solid)
              ctx.fillStyle = '#09090b';
              ctx.fillRect(tx, ty, tileUnitPx, tileUnitPx);
              ctx.strokeStyle = 'rgba(255,255,255,0.28)';
              ctx.lineWidth = 1;
              ctx.strokeRect(tx + 1.5, ty + 1.5, tileUnitPx - 3, tileUnitPx - 3);
              ctx.fillStyle = '#DE2626';
              ctx.fillRect(tx + 5, ty + 5, 6, 6);
            } else {
              // Tile 1: Carved Obsidian Flagstone Floor
              ctx.fillStyle = alt ? '#0d0d11' : '#09090d';
              ctx.fillRect(tx, ty, tileUnitPx, tileUnitPx);
              ctx.strokeStyle = '#18181f';
              ctx.lineWidth = 0.75;
              ctx.strokeRect(tx + 0.5, ty + 0.5, tileUnitPx - 1, tileUnitPx - 1);
              if (((c * 5 + r * 11) % 13) === 0) {
                ctx.fillStyle = '#1e1e26';
                ctx.fillRect(tx + 3, ty + 4, 5, 2);
              }
            }
          } else {
            // Empty 8x8 Overworld Grid (4096x4096 px, 64 Sectors of 32x32 metatiles = 512x512 px)
            const altGrass = (r + c) % 2 === 0;
            const owTile = bejsonEngine.getOverworldTile(c, r);
            if (owTile) {
              const g = owTile.ground;
              const tileHash = (c * 31 + r * 17) & 15;
              if (g === 1) {
                // Cobblestone Courtyard / Royal Highway
                ctx.fillStyle = altGrass ? '#4a4a54' : '#41414a';
                ctx.fillRect(tx, ty, tileUnitPx, tileUnitPx);
                ctx.fillStyle = '#5c5c68';
                ctx.fillRect(tx + 1, ty + 1, tileUnitPx - 2, 1);
                ctx.strokeStyle = '#27272a';
                ctx.lineWidth = 0.75;
                ctx.strokeRect(tx + 0.5, ty + 0.5, tileUnitPx - 1, tileUnitPx - 1);
              } else if (g === 2) {
                // Packed Dirt Trail / Country Road
                ctx.fillStyle = altGrass ? '#523b28' : '#4a3423';
                ctx.fillRect(tx, ty, tileUnitPx, tileUnitPx);
                if (tileHash % 3 === 0) {
                  ctx.fillStyle = '#684c35';
                  ctx.fillRect(tx + 3, ty + 4, 3, 2);
                  ctx.fillRect(tx + 10, ty + 11, 2, 2);
                } else if (tileHash % 5 === 0) {
                  ctx.fillStyle = '#3a2719';
                  ctx.fillRect(tx + 6, ty + 8, 3, 2);
                }
              } else if (g === 3) {
                // Shallow Ford / Marsh Puddle / Surf Edge (Walkable)
                const isMarsh = owTile.biomeSlug === 'weeping_marsh';
                ctx.fillStyle = isMarsh ? '#17383b' : '#1e3a5f';
                ctx.fillRect(tx, ty, tileUnitPx, tileUnitPx);
                ctx.fillStyle = isMarsh ? '#225054' : '#2563eb';
                ctx.globalAlpha = 0.55;
                ctx.fillRect(tx + 1, ty + 1, tileUnitPx - 2, tileUnitPx - 2);
                ctx.globalAlpha = 1;
                const glint = (Math.floor(tick / 24) + c + r) % 4;
                ctx.fillStyle = isMarsh ? '#5eead4' : '#93c5fd';
                ctx.fillRect(tx + 2 + glint * 2, ty + 6, 4, 1);
              } else if (g === 4) {
                // Deep River / Castle Moat / Swamp Water (Solid, animated ripples)
                const isMarsh = owTile.biomeSlug === 'weeping_marsh';
                ctx.fillStyle = isMarsh ? '#0b2224' : '#172554';
                ctx.fillRect(tx, ty, tileUnitPx, tileUnitPx);
                ctx.fillStyle = isMarsh ? '#12383b' : '#1d4ed8';
                ctx.fillRect(tx, ty + 1, tileUnitPx, tileUnitPx - 2);
                const waveShift = (Math.floor(tick / 18) + c + r) % 4;
                ctx.fillStyle = isMarsh ? '#2dd4bf' : '#60a5fa';
                ctx.fillRect(tx + 2 + waveShift * 2, ty + 4, 5, 1.5);
                ctx.fillRect(tx + ((10 - waveShift * 2) % 10), ty + 11, 5, 1.5);
              } else if (g === 5) {
                // Stone Bridge Deck & Side Curb
                ctx.fillStyle = '#52525b';
                ctx.fillRect(tx, ty, tileUnitPx, tileUnitPx);
                ctx.fillStyle = '#71717a';
                ctx.fillRect(tx + 1, ty + 1, tileUnitPx - 2, 3);
                ctx.fillStyle = '#3f3f46';
                ctx.fillRect(tx, ty + 7, tileUnitPx, 1);
                ctx.fillRect(tx, ty + 14, tileUnitPx, 2);
                ctx.strokeStyle = '#18181b';
                ctx.lineWidth = 1;
                ctx.strokeRect(tx + 0.5, ty + 0.5, tileUnitPx - 1, tileUnitPx - 1);
              } else if (g === 6) {
                // Weathered Timber Boardwalk / Wharf Pier (Walkable)
                ctx.fillStyle = '#3b2414';
                ctx.fillRect(tx, ty, tileUnitPx, tileUnitPx);
                ctx.fillStyle = '#5c3a21';
                ctx.fillRect(tx + 1, ty + 1, tileUnitPx - 2, 4);
                ctx.fillRect(tx + 1, ty + 6, tileUnitPx - 2, 4);
                ctx.fillRect(tx + 1, ty + 11, tileUnitPx - 2, 4);
                ctx.fillStyle = '#241409';
                ctx.fillRect(tx, ty + 5, tileUnitPx, 1);
                ctx.fillRect(tx, ty + 10, tileUnitPx, 1);
                ctx.fillRect(tx, ty + 15, tileUnitPx, 1);
                ctx.fillStyle = '#a1a1aa';
                ctx.fillRect(tx + 2, ty + 2, 1, 1);
                ctx.fillRect(tx + 13, ty + 7, 1, 1);
                ctx.fillRect(tx + 2, ty + 12, 1, 1);
              } else if (g === 7) {
                // Royal Crimson Carpet with Gold Trim
                ctx.fillStyle = '#7f1d1d';
                ctx.fillRect(tx, ty, tileUnitPx, tileUnitPx);
                ctx.fillStyle = '#DE2626';
                ctx.fillRect(tx + 2, ty, tileUnitPx - 4, tileUnitPx);
                ctx.fillStyle = '#f59e0b';
                ctx.fillRect(tx + 1, ty, 1, tileUnitPx);
                ctx.fillRect(tx + tileUnitPx - 2, ty, 1, tileUnitPx);
              } else if (g === 9) {
                // Obsidian Highland Flagstone
                ctx.fillStyle = altGrass ? '#1c1920' : '#16141a';
                ctx.fillRect(tx, ty, tileUnitPx, tileUnitPx);
                ctx.fillStyle = '#2c2733';
                ctx.fillRect(tx + 1, ty + 1, tileUnitPx - 2, 1);
                ctx.strokeStyle = '#09090b';
                ctx.lineWidth = 0.8;
                ctx.strokeRect(tx + 0.5, ty + 0.5, tileUnitPx - 1, tileUnitPx - 1);
                if (tileHash === 0) {
                  ctx.fillStyle = 'rgba(222, 38, 38, 0.35)';
                  ctx.fillRect(tx + 6, ty + 7, 4, 1);
                }
              } else if (g === 11) {
                // Gloomwood Mossy Forest Floor
                ctx.fillStyle = altGrass ? '#122e22' : '#0e261c';
                ctx.fillRect(tx, ty, tileUnitPx, tileUnitPx);
                if (tileHash % 4 === 0) {
                  ctx.fillStyle = '#1c4734';
                  ctx.fillRect(tx + 3, ty + 5, 3, 2);
                  ctx.fillRect(tx + 9, ty + 11, 2, 2);
                }
              } else if (g === 12) {
                // Whispering Moor Heather Grass
                ctx.fillStyle = altGrass ? '#2b2c22' : '#24251d';
                ctx.fillRect(tx, ty, tileUnitPx, tileUnitPx);
                if (tileHash % 3 === 0) {
                  ctx.fillStyle = '#434031';
                  ctx.fillRect(tx + 4, ty + 4, 2, 3);
                  ctx.fillRect(tx + 10, ty + 10, 2, 2);
                }
                if (tileHash === 7) {
                  ctx.fillStyle = '#6d4c7d';
                  ctx.fillRect(tx + 7, ty + 6, 2, 2);
                }
              } else if (g === 13) {
                // Weeping Marsh Peat / Bog Turf
                ctx.fillStyle = altGrass ? '#1d2922' : '#17221c';
                ctx.fillRect(tx, ty, tileUnitPx, tileUnitPx);
                if (tileHash % 3 === 0) {
                  ctx.fillStyle = '#293d32';
                  ctx.fillRect(tx + 2, ty + 7, 4, 2);
                } else if (tileHash % 5 === 0) {
                  ctx.fillStyle = '#0f1814';
                  ctx.fillRect(tx + 8, ty + 4, 4, 3);
                }
              } else if (g === 14) {
                // Basalt Black Sand & Tide Shore
                ctx.fillStyle = altGrass ? '#2a2826' : '#232120';
                ctx.fillRect(tx, ty, tileUnitPx, tileUnitPx);
                if (tileHash % 3 === 0) {
                  ctx.fillStyle = '#3f3b37';
                  ctx.fillRect(tx + 4, ty + 5, 2, 1);
                  ctx.fillRect(tx + 11, ty + 12, 2, 1);
                }
                if (tileHash === 2) {
                  ctx.fillStyle = '#a1a1aa';
                  ctx.fillRect(tx + 9, ty + 6, 1, 1);
                }
              } else if (g === 17) {
                // Basalt Cliff Wall Ridge (Solid)
                ctx.fillStyle = '#18181b';
                ctx.fillRect(tx, ty, tileUnitPx, tileUnitPx);
                ctx.fillStyle = '#2d2a32';
                ctx.fillRect(tx, ty, tileUnitPx, 4);
                ctx.fillStyle = '#3f3a46';
                ctx.fillRect(tx + 1, ty + 4, 6, 5);
                ctx.fillRect(tx + 8, ty + 4, 7, 6);
                ctx.fillStyle = '#27242c';
                ctx.fillRect(tx + 2, ty + 10, 12, 5);
                ctx.fillStyle = '#09090b';
                ctx.fillRect(tx, ty + 14, tileUnitPx, 2);
                ctx.fillRect(tx + 7, ty + 4, 1, 10);
              } else if (g === 18) {
                // Abyssal Coastal Ocean (Solid, animated whitecaps)
                ctx.fillStyle = '#09152b';
                ctx.fillRect(tx, ty, tileUnitPx, tileUnitPx);
                ctx.fillStyle = '#0f2242';
                ctx.fillRect(tx, ty + 2, tileUnitPx, tileUnitPx - 4);
                const surfShift = (Math.floor(tick / 16) + c * 2 + r) % 6;
                if ((c + r) % 2 === 0) {
                  ctx.fillStyle = '#38bdf8';
                  ctx.fillRect(tx + surfShift * 2, ty + 5, 5, 1.5);
                }
                if (tileHash % 4 === 0) {
                  ctx.fillStyle = 'rgba(255,255,255,0.55)';
                  ctx.fillRect(tx + ((11 - surfShift) % 11), ty + 11, 4, 1);
                }
              } else if (g === 20) {
                // Castle Masonry Stone Wall (Solid)
                ctx.fillStyle = '#3f3f46';
                ctx.fillRect(tx, ty, tileUnitPx, tileUnitPx);
                ctx.fillStyle = '#52525b';
                ctx.fillRect(tx + 1, ty + 1, 6, 6);
                ctx.fillRect(tx + 9, ty + 1, 6, 6);
                ctx.fillRect(tx + 1, ty + 9, 10, 6);
                ctx.fillRect(tx + 13, ty + 9, 2, 6);
                ctx.fillStyle = '#71717a';
                ctx.fillRect(tx + 1, ty + 1, 6, 1);
                ctx.fillRect(tx + 9, ty + 1, 6, 1);
                ctx.fillRect(tx + 1, ty + 9, 10, 1);
                ctx.fillStyle = '#18181b';
                ctx.fillRect(tx, ty + 7, tileUnitPx, 1);
                ctx.fillRect(tx, ty + 15, tileUnitPx, 1);
                ctx.fillRect(tx + 7, ty, 1, 8);
                ctx.fillRect(tx + 11, ty + 8, 1, 8);
              } else if (g === 21) {
                // Crenellated Castle Battlements / Parapet (Solid)
                ctx.fillStyle = '#18181b';
                ctx.fillRect(tx, ty, tileUnitPx, tileUnitPx);
                ctx.fillStyle = '#52525b';
                ctx.fillRect(tx + 1, ty + 1, 6, 9);
                ctx.fillRect(tx + 9, ty + 1, 6, 9);
                ctx.fillStyle = '#a1a1aa';
                ctx.fillRect(tx + 1, ty + 1, 6, 2);
                ctx.fillRect(tx + 9, ty + 1, 6, 2);
                ctx.fillStyle = '#3f3f46';
                ctx.fillRect(tx, ty + 10, tileUnitPx, 6);
                ctx.fillStyle = '#DE2626';
                ctx.fillRect(tx, ty + 12, tileUnitPx, 2);
              } else if (g === 22) {
                // Grand Castle Door (Solid Upper Oak/Iron Panel vs Walkable Shadowed Entry)
                ctx.fillStyle = '#18181b';
                ctx.fillRect(tx, ty, tileUnitPx, tileUnitPx);
                if (owTile.solid) {
                  ctx.fillStyle = '#451a03';
                  ctx.fillRect(tx + 1, ty + 2, tileUnitPx - 2, tileUnitPx - 2);
                  ctx.fillStyle = '#291002';
                  ctx.fillRect(tx + 5, ty + 2, 1, tileUnitPx - 2);
                  ctx.fillRect(tx + 10, ty + 2, 1, tileUnitPx - 2);
                  ctx.fillStyle = '#71717a';
                  ctx.fillRect(tx + 1, ty + 6, tileUnitPx - 2, 2);
                  ctx.fillRect(tx + 1, ty + 12, tileUnitPx - 2, 2);
                  ctx.fillStyle = '#DE2626';
                  ctx.fillRect(tx, ty, tileUnitPx, 2);
                } else {
                  ctx.fillStyle = '#09090b';
                  ctx.fillRect(tx + 1, ty, tileUnitPx - 2, tileUnitPx);
                  ctx.fillStyle = '#7f1d1d';
                  ctx.fillRect(tx + 3, ty + 6, tileUnitPx - 6, tileUnitPx - 6);
                  ctx.fillStyle = '#451a03';
                  ctx.fillRect(tx, ty, 1, tileUnitPx);
                  ctx.fillRect(tx + tileUnitPx - 1, ty, 1, tileUnitPx);
                }
              } else if (g === 23) {
                // Dark Slate Keep / Watchtower Roof (Solid)
                ctx.fillStyle = '#1e1b2e';
                ctx.fillRect(tx, ty, tileUnitPx, tileUnitPx);
                ctx.fillStyle = '#2e2942';
                ctx.fillRect(tx + 1, ty + 1, tileUnitPx - 2, 5);
                ctx.fillRect(tx + 1, ty + 8, tileUnitPx - 2, 5);
                ctx.fillStyle = '#0f0d1a';
                ctx.fillRect(tx, ty + 6, tileUnitPx, 1);
                ctx.fillRect(tx, ty + 14, tileUnitPx, 2);
              } else if (g === 24) {
                // Crumbled Mossy Ruin Masonry Wall (Solid)
                ctx.fillStyle = '#2c2c34';
                ctx.fillRect(tx, ty, tileUnitPx, tileUnitPx);
                ctx.fillStyle = '#474752';
                ctx.fillRect(tx + 1, ty + 1, 7, 6);
                ctx.fillRect(tx + 10, ty + 2, 5, 5);
                ctx.fillRect(tx + 1, ty + 9, 5, 6);
                ctx.fillRect(tx + 8, ty + 9, 7, 5);
                ctx.fillStyle = '#166534';
                ctx.fillRect(tx + 2, ty + 1, 4, 2);
                ctx.fillRect(tx + 9, ty + 8, 5, 2);
                ctx.fillStyle = '#18181b';
                ctx.fillRect(tx, ty + 7, tileUnitPx, 1);
                ctx.fillRect(tx, ty + 15, tileUnitPx, 1);
              } else if (g === 25) {
                // Cracked Ancient Ruin Mosaic Flagstone
                ctx.fillStyle = altGrass ? '#34343d' : '#2d2d36';
                ctx.fillRect(tx, ty, tileUnitPx, tileUnitPx);
                ctx.strokeStyle = '#1f1f26';
                ctx.lineWidth = 0.8;
                ctx.strokeRect(tx + 1.5, ty + 1.5, tileUnitPx - 3, tileUnitPx - 3);
                if (tileHash % 3 === 0) {
                  ctx.fillStyle = '#15803d';
                  ctx.fillRect(tx + 2, ty + 12, 3, 2);
                }
              } else if (g === 26) {
                // Cursed Blood-Moss Highland Turf
                ctx.fillStyle = altGrass ? '#1c241d' : '#171f18';
                ctx.fillRect(tx, ty, tileUnitPx, tileUnitPx);
                if (tileHash % 3 === 0) {
                  ctx.fillStyle = '#451218';
                  ctx.fillRect(tx + 3, ty + 5, 4, 2);
                  ctx.fillRect(tx + 9, ty + 11, 3, 2);
                }
                if (tileHash === 4) {
                  ctx.fillStyle = '#DE2626';
                  ctx.fillRect(tx + 7, ty + 7, 2, 1);
                }
              } else if (g === 27) {
                // Wildflower Meadow (Crimson Poppies & White Blossoms)
                ctx.fillStyle = altGrass ? '#1e3c24' : '#19331f';
                ctx.fillRect(tx, ty, tileUnitPx, tileUnitPx);
                ctx.fillStyle = '#DE2626';
                ctx.fillRect(tx + 3, ty + 4, 2, 2);
                ctx.fillRect(tx + 11, ty + 10, 2, 2);
                ctx.fillStyle = '#ffffff';
                ctx.fillRect(tx + 9, ty + 4, 2, 2);
                if (tileHash % 2 === 0) {
                  ctx.fillStyle = '#22c55e';
                  ctx.fillRect(tx + 4, ty + 6, 1, 3);
                }
              } else {
                // Dark Castle Grass (10) or fallback
                ctx.fillStyle = altGrass ? '#1c3822' : '#17301d';
                ctx.fillRect(tx, ty, tileUnitPx, tileUnitPx);
                if ((c * 7 + r * 13) % 5 === 0) {
                  ctx.fillStyle = '#264d2e';
                  ctx.fillRect(tx + 4, ty + 6, 2, 2);
                  ctx.fillRect(tx + 10, ty + 11, 2, 2);
                }
              }

              // Overworld Decor Overlays (All Handcrafted Biomes + Sector 0x38)
              const dec = owTile.decor;
              if (dec === 8) {
                // Flaming Brazier (Solid)
                ctx.fillStyle = '#18181b';
                ctx.fillRect(tx + 3, ty + 9, 10, 6);
                ctx.fillStyle = '#52525b';
                ctx.fillRect(tx + 2, ty + 7, 12, 3);
                const flicker = (tick + c * 3) % 10 < 5;
                ctx.fillStyle = '#DE2626';
                ctx.fillRect(tx + 4, ty + (flicker ? 2 : 3), 8, 5);
                ctx.fillStyle = '#f97316';
                ctx.fillRect(tx + 5, ty + (flicker ? 3 : 2), 6, 4);
                ctx.fillStyle = '#fde047';
                ctx.fillRect(tx + 7, ty + 4, 2, 3);
              } else if (dec === 16) {
                // Dark Pine Tree (Solid)
                ctx.fillStyle = 'rgba(0,0,0,0.3)';
                ctx.fillRect(tx + 2, ty + 13, 12, 3);
                ctx.fillStyle = '#3f2310';
                ctx.fillRect(tx + 6, ty + 11, 4, 5);
                ctx.fillStyle = '#052e16';
                ctx.fillRect(tx + 2, ty + 8, 12, 5);
                ctx.fillStyle = '#064e3b';
                ctx.fillRect(tx + 3, ty + 4, 10, 5);
                ctx.fillStyle = '#065f46';
                ctx.fillRect(tx + 5, ty + 1, 6, 4);
              } else if (dec === 39) {
                // Crimson-Tipped Shadow Pine (Solid)
                ctx.fillStyle = 'rgba(0,0,0,0.35)';
                ctx.fillRect(tx + 2, ty + 13, 12, 3);
                ctx.fillStyle = '#27130c';
                ctx.fillRect(tx + 6, ty + 11, 4, 5);
                ctx.fillStyle = '#1c1014';
                ctx.fillRect(tx + 2, ty + 8, 12, 5);
                ctx.fillStyle = '#451218';
                ctx.fillRect(tx + 3, ty + 4, 10, 5);
                ctx.fillStyle = '#991b1b';
                ctx.fillRect(tx + 5, ty + 1, 6, 4);
                ctx.fillStyle = '#DE2626';
                ctx.fillRect(tx + 7, ty + 1, 2, 2);
              } else if (dec === 15) {
                // Courtyard Hedge Bush (Solid)
                ctx.fillStyle = '#052e16';
                ctx.fillRect(tx + 2, ty + 3, 12, 11);
                ctx.fillStyle = '#166534';
                ctx.fillRect(tx + 3, ty + 2, 10, 9);
                ctx.fillStyle = '#22c55e';
                ctx.fillRect(tx + 5, ty + 4, 3, 2);
                ctx.fillRect(tx + 9, ty + 6, 2, 2);
              } else if (dec === 19) {
                // Golden Royal Emblem / Crest Inlay (Walkable)
                ctx.fillStyle = '#b45309';
                ctx.fillRect(tx + 5, ty + 5, 6, 6);
                ctx.fillStyle = '#f59e0b';
                ctx.fillRect(tx + 6, ty + 4, 4, 8);
                ctx.fillRect(tx + 4, ty + 6, 8, 4);
                ctx.fillStyle = '#fde047';
                ctx.fillRect(tx + 7, ty + 7, 2, 2);
              } else if (dec === 28) {
                // Gnarled Dead Tree (Solid)
                ctx.fillStyle = 'rgba(0,0,0,0.35)';
                ctx.fillRect(tx + 3, ty + 13, 10, 2);
                ctx.fillStyle = '#27272a';
                ctx.fillRect(tx + 6, ty + 5, 4, 10);
                ctx.fillStyle = '#3f3f46';
                ctx.fillRect(tx + 3, ty + 3, 4, 2);
                ctx.fillRect(tx + 9, ty + 2, 5, 2);
                ctx.fillRect(tx + 2, ty + 6, 4, 2);
                ctx.fillRect(tx + 10, ty + 6, 3, 2);
              } else if (dec === 29) {
                // Mossy Ruin Pillar / Broken Column (Solid)
                ctx.fillStyle = 'rgba(0,0,0,0.35)';
                ctx.fillRect(tx + 3, ty + 13, 10, 3);
                ctx.fillStyle = '#52525b';
                ctx.fillRect(tx + 4, ty + 3, 8, 12);
                ctx.fillStyle = '#71717a';
                ctx.fillRect(tx + 3, ty + 2, 10, 3);
                ctx.fillRect(tx + 3, ty + 12, 10, 3);
                ctx.fillStyle = '#166534';
                ctx.fillRect(tx + 5, ty + 5, 3, 4);
              } else if (dec === 30) {
                // Bramble Thorn Hedge (Solid)
                ctx.fillStyle = '#1f161a';
                ctx.fillRect(tx + 1, ty + 3, 14, 11);
                ctx.fillStyle = '#3b242b';
                ctx.fillRect(tx + 2, ty + 4, 12, 8);
                ctx.fillStyle = '#DE2626';
                ctx.fillRect(tx + 4, ty + 5, 2, 2);
                ctx.fillRect(tx + 10, ty + 8, 2, 2);
                ctx.fillRect(tx + 7, ty + 10, 1, 1);
              } else if (dec === 31) {
                // Marsh Reeds & Cattails (Walkable, gentle wind sway)
                const sway = Math.floor((tick + c * 9) / 28) % 2;
                ctx.fillStyle = '#166534';
                ctx.fillRect(tx + 3 + sway, ty + 5, 1, 9);
                ctx.fillRect(tx + 8, ty + 4, 1, 10);
                ctx.fillRect(tx + 12 - sway, ty + 6, 1, 8);
                ctx.fillStyle = '#78350f';
                ctx.fillRect(tx + 3 + sway, ty + 4, 2, 3);
                ctx.fillRect(tx + 12 - sway, ty + 5, 2, 3);
              } else if (dec === 32) {
                // Weathered Basalt Boulder (Solid)
                ctx.fillStyle = 'rgba(0,0,0,0.35)';
                ctx.fillRect(tx + 2, ty + 12, 12, 3);
                ctx.fillStyle = '#3f3f46';
                ctx.fillRect(tx + 2, ty + 5, 12, 9);
                ctx.fillStyle = '#52525b';
                ctx.fillRect(tx + 3, ty + 4, 9, 6);
                ctx.fillStyle = '#71717a';
                ctx.fillRect(tx + 4, ty + 4, 4, 2);
              } else if (dec === 33) {
                // Crimson Iron Lantern Post (Solid + Live Glow!)
                ctx.fillStyle = '#18181b';
                ctx.fillRect(tx + 7, ty + 5, 2, 10);
                ctx.fillRect(tx + 5, ty + 13, 6, 2);
                ctx.fillRect(tx + 5, ty + 3, 6, 2);
                const flick = (tick + c * 5 + r * 3) % 12 < 6;
                ctx.fillStyle = 'rgba(222, 38, 38, 0.28)';
                ctx.beginPath();
                ctx.arc(tx + 8, ty + 5, flick ? 11 : 9, 0, Math.PI * 2);
                ctx.fill();
                ctx.fillStyle = '#DE2626';
                ctx.fillRect(tx + 6, ty + 4, 4, 4);
                ctx.fillStyle = '#ffffff';
                ctx.fillRect(tx + 7, ty + 5, 2, 2);
              } else if (dec === 34) {
                // Ancient Rune Waystone / Standing Dolmen (Solid)
                ctx.fillStyle = 'rgba(0,0,0,0.4)';
                ctx.fillRect(tx + 3, ty + 13, 10, 3);
                ctx.fillStyle = '#27272a';
                ctx.fillRect(tx + 4, ty + 2, 8, 12);
                ctx.fillStyle = '#52525b';
                ctx.fillRect(tx + 5, ty + 1, 6, 2);
                const pulse = Math.sin(tick * 0.08 + c) > 0;
                ctx.fillStyle = pulse ? '#DE2626' : '#991b1b';
                ctx.fillRect(tx + 7, ty + 4, 2, 7);
                ctx.fillStyle = '#ffffff';
                ctx.fillRect(tx + 7, ty + 5, 2, 2);
              } else if (dec === 35) {
                // Wooden Fence / Guard Barricade (Solid)
                ctx.fillStyle = '#451a03';
                ctx.fillRect(tx + 2, ty + 4, 3, 11);
                ctx.fillRect(tx + 11, ty + 4, 3, 11);
                ctx.fillStyle = '#78350f';
                ctx.fillRect(tx, ty + 6, tileUnitPx, 2);
                ctx.fillRect(tx, ty + 11, tileUnitPx, 2);
                ctx.fillStyle = '#a1a1aa';
                ctx.fillRect(tx + 3, ty + 6, 1, 2);
                ctx.fillRect(tx + 12, ty + 11, 1, 2);
              } else if (dec === 36) {
                // Floating Lily Pads & Blood Lotus
                const bob = Math.floor((tick + c * 11) / 30) % 2;
                ctx.fillStyle = '#15803d';
                ctx.fillRect(tx + 3, ty + 5 + bob, 6, 5);
                ctx.fillRect(tx + 9, ty + 9 - bob, 5, 4);
                ctx.fillStyle = '#DE2626';
                ctx.fillRect(tx + 5, ty + 6 + bob, 2, 2);
                ctx.fillStyle = '#ffffff';
                ctx.fillRect(tx + 11, ty + 10 - bob, 1, 1);
              } else if (dec === 37) {
                // Ruin Rubble / Mossy Gravestone (Solid)
                ctx.fillStyle = 'rgba(0,0,0,0.3)';
                ctx.fillRect(tx + 3, ty + 12, 10, 3);
                ctx.fillStyle = '#52525b';
                ctx.fillRect(tx + 4, ty + 4, 8, 9);
                ctx.fillStyle = '#71717a';
                ctx.fillRect(tx + 5, ty + 3, 6, 2);
                ctx.fillStyle = '#27272a';
                ctx.fillRect(tx + 6, ty + 6, 4, 1);
                ctx.fillRect(tx + 6, ty + 9, 3, 1);
              } else if (dec === 38) {
                // Wooden Crossroads Signpost (Solid)
                ctx.fillStyle = '#451a03';
                ctx.fillRect(tx + 7, ty + 6, 2, 9);
                ctx.fillStyle = '#78350f';
                ctx.fillRect(tx + 2, ty + 3, 12, 5);
                ctx.fillStyle = '#fde047';
                ctx.fillRect(tx + 4, ty + 5, 8, 1);
              } else if (dec === 40) {
                // Coastal Basalt Sea Stack (Solid + surf foam)
                ctx.fillStyle = 'rgba(255,255,255,0.35)';
                ctx.fillRect(tx + 1, ty + 12, 14, 3);
                ctx.fillStyle = '#18181b';
                ctx.fillRect(tx + 2, ty + 4, 12, 10);
                ctx.fillStyle = '#27272a';
                ctx.fillRect(tx + 4, ty + 1, 8, 11);
                ctx.fillStyle = '#52525b';
                ctx.fillRect(tx + 5, ty + 2, 3, 4);
              }
            } else {
              ctx.fillStyle = altGrass ? '#1e3a24' : '#19311e';
              ctx.fillRect(tx, ty, tileUnitPx, tileUnitPx);
              // Faint 512px Sector Boundary Grid Marker only on unpopulated empty sectors
              if (c % 32 === 0 || r % 32 === 0) {
                ctx.strokeStyle = 'rgba(52, 211, 153, 0.18)';
                ctx.lineWidth = 1;
                ctx.strokeRect(tx, ty, tileUnitPx, tileUnitPx);
              }
            }
          }
        }
      }

      // Render Shadow Cave Floor Decals, Central Summoning Pentagram & Wall Hangings (100% BEJSON SVG Assets)
      if (isShadowCave) {
        const ppuState = bejsonEngine.cutsceneVM.ppu;
        const inCutsceneSigil = bejsonEngine.cutsceneVM.isCutsceneActive() && ppuState.floorSigilStyle === 'PENTAGRAM';
        const sigilGlow = inCutsceneSigil ? ppuState.floorSigilGlow : 0.88;
        const sigilCandles = inCutsceneSigil ? ppuState.floorSigilLitCandles : 5;

        // 1. Reusable BEJSON SVG Small Alcove Pentagrams & Wall Hangings (below actors)
        for (const obj of shadowCaveWorldObjs) {
          if (obj.slug === 'svg_small_pentagram' || obj.slug === 'svg_crimson_banner' || obj.slug === 'svg_bone_chains') {
            const img = bejsonEngine.getSvgSpriteImage(obj.slug);
            const ox = obj.tileX * tileUnitPx + 8;
            const oy = obj.tileY * tileUnitPx + 8;
            if (img) {
              const w = img.naturalWidth || 32;
              const h = img.naturalHeight || 32;
              ctx.save();
              if (obj.slug === 'svg_small_pentagram') {
                ctx.globalAlpha = Math.max(0.25, sigilGlow * 0.9);
              }
              ctx.drawImage(img, Math.round(ox - w / 2), Math.round(oy - h / 2), w, h);
              ctx.restore();
            }
          }
        }

        // 2. Reusable BEJSON Central Ritual Pentagram SVG + Dynamic Engraved Glow & 5 Vertex Candles
        const bigPentSvg = bejsonEngine.getSvgSpriteImage('svg_ritual_pentagram');
        if (bigPentSvg && sigilGlow > 0.05) {
          ctx.save();
          ctx.globalAlpha = Math.min(0.85, sigilGlow * 0.78);
          ctx.drawImage(bigPentSvg, 256 - 64, 256 - 64, 128, 128);
          ctx.restore();
        }
        bejsonEngine.cutsceneVM.renderFloorPentagram(
          ctx,
          256,
          256,
          62,
          sigilGlow,
          sigilCandles,
          '#DE2626',
          tick
        );
      } else if (bejsonEngine.currentLevelSlug === 'overworld_grid') {
        // Render Shadow Cave Exterior Entrance using Reusable BEJSON SVG Arch (fallback if not loaded)
        const caveX = 112 * tileUnitPx + 8;
        const caveY = 112 * tileUnitPx + 8;
        const caveSvg = bejsonEngine.getSvgSpriteImage('svg_ow_cave_arch');
        if (caveSvg) {
          ctx.drawImage(caveSvg, Math.round(caveX - 36), Math.round(caveY - 38), 72, 52);
        } else {
          ctx.fillStyle = '#18181b';
          ctx.fillRect(caveX - 32, caveY - 28, 64, 40);
          ctx.fillStyle = '#09090b';
          ctx.fillRect(caveX - 14, caveY - 8, 28, 22);
        }
      }

      // 2. CONSTRUCT Y-SORTED DRAW QUEUE (2.5D DEPTH SORTING FROM TOP TO BOTTOM)
      const renderQueue: RenderableEntity[] = [];

      // Add Shadow Cave BEJSON Reusable SVG Props (Altar, Skull Braziers, Candelabras, Pillars, Candle Clusters)
      if (isShadowCave) {
        let lightIdx = 0;
        for (const obj of shadowCaveWorldObjs) {
          if (
            obj.slug === 'svg_small_pentagram' ||
            obj.slug === 'svg_crimson_banner' ||
            obj.slug === 'svg_bone_chains' ||
            obj.slug === 'svg_dark_mirror_portal'
          ) {
            continue;
          }
          const ox = obj.tileX * tileUnitPx + 8;
          const oy = obj.tileY * tileUnitPx + 8;
          const isLight = obj.category === 'LIGHT_SOURCE';
          const thisLightIdx = isLight ? lightIdx++ : -1;
          renderQueue.push({
            sortY: oy + 6,
            type: 'prop',
            data: {
              id: obj.uuid,
              x: ox,
              y: oy,
              type: 'svg_lair_prop',
              svgSlug: obj.slug,
              isLight,
              lightIndex: thisLightIdx,
              destroyed: false
            } as any
          });
        }
      } else if (bejsonEngine.currentLevelSlug === 'overworld_grid') {
        // Add Overworld BEJSON Reusable SVG Landmark Props (Obelisks, Crimson Banners, Harbor Beacons, Mileposts)
        let owLightIdx = 0;
        for (const obj of overworldWorldObjs) {
          if (obj.slug === 'svg_ow_cave_arch' || obj.slug === 'svg_ow_ruin_archway') continue;
          const ox = obj.tileX * tileUnitPx + 8;
          const oy = obj.tileY * tileUnitPx + 8;
          if (ox < camX - 64 || ox > camX + viewportWorldW + 64 || oy < camY - 64 || oy > camY + viewportWorldH + 64) {
            continue;
          }
          const isLight = obj.category === 'LIGHT_SOURCE';
          renderQueue.push({
            sortY: oy + 6,
            type: 'prop',
            data: {
              id: obj.uuid,
              x: ox,
              y: oy,
              type: 'svg_lair_prop',
              svgSlug: obj.slug,
              isLight,
              lightIndex: isLight ? owLightIdx++ : -1,
              destroyed: false
            } as any
          });
        }
      }

      // Add Props
      propsRef.current.forEach(pr => {
        if (!pr.destroyed) {
          renderQueue.push({ sortY: pr.y + 6, type: 'prop', data: pr });
        }
      });

      // Add Dropped Items
      projectilePhysics.droppedItems.forEach(item => {
        renderQueue.push({ sortY: item.y, type: 'item', data: item });
      });

      // Add Portals
      const levelPortals = bejsonEngine.getPortalsForLevel(bejsonEngine.currentLevelSlug);
      levelPortals.forEach(port => {
        renderQueue.push({ sortY: port.sourceY * tileUnitPx, type: 'portal', data: port });
      });

      // Add Enemies
      enemiesRef.current.forEach(e => {
        if (e.hp > 0) {
          renderQueue.push({ sortY: e.y + 10, type: 'enemy', data: e });
        }
      });

      // Add Dynamic Cutscene Actor Packets (SMRPG / Chrono Trigger A* Pathfinding Actors)
      bejsonEngine.cutsceneVM.getCutsceneActors().forEach(act => {
        renderQueue.push({ sortY: act.y + 10, type: 'cutscene_actor', data: act });
      });

      // Add Projectiles
      otherProjectilesRef.current.forEach(p => {
        renderQueue.push({ sortY: p.y, type: 'projectile', data: p });
      });

      // Add Player (Shadow Link)
      renderQueue.push({ sortY: py + 8, type: 'player', data: null });

      // SORT DRAW QUEUE BY Y COORDINATE (Top-to-Bottom Render Order)
      renderQueue.sort((a, b) => a.sortY - b.sortY);

      // 3. EXECUTE Y-SORTED RENDERING
      renderQueue.forEach(item => {
        if (item.type === 'prop') {
          const pr: any = item.data;
          if (pr.x < camX - 48 || pr.x > camX + viewportWorldW + 48 || pr.y < camY - 48 || pr.y > camY + viewportWorldH + 48) return;

          if (pr.type === 'svg_lair_prop') {
            const img = bejsonEngine.getSvgSpriteImage(pr.svgSlug);
            if (img) {
              const w = img.naturalWidth || 32;
              const h = img.naturalHeight || 32;
              ctx.drawImage(img, Math.round(pr.x - w / 2), Math.round(pr.y - h + 10), w, h);
            }
            // Live flickering crimson/white flame topper on lit BEJSON light props
            if (pr.isLight) {
              const csActive = bejsonEngine.cutsceneVM.isCutsceneActive();
              const isLit = !csActive || (pr.lightIndex + 5) < bejsonEngine.cutsceneVM.ppu.ambientLitLights;
              if (isLit) {
                const flick = ((tick + pr.lightIndex * 7) % 10) < 5;
                const fy =
                  pr.svgSlug === 'svg_ow_harbor_beacon'
                    ? pr.y - 34
                    : pr.svgSlug === 'svg_crimson_candelabra'
                    ? pr.y - 26
                    : pr.svgSlug === 'svg_candle_cluster'
                    ? pr.y - 10
                    : pr.y - 16;
                const haloR = pr.svgSlug === 'svg_ow_harbor_beacon' ? 28 : 18;
                ctx.save();
                const g = ctx.createRadialGradient(pr.x, fy, 1, pr.x, fy, haloR);
                g.addColorStop(0, 'rgba(255, 255, 255, 0.45)');
                g.addColorStop(0.45, 'rgba(222, 38, 38, 0.30)');
                g.addColorStop(1, 'rgba(0, 0, 0, 0)');
                ctx.fillStyle = g;
                ctx.beginPath();
                ctx.arc(pr.x, fy, haloR, 0, Math.PI * 2);
                ctx.fill();
                ctx.fillStyle = '#DE2626';
                ctx.fillRect(Math.round(pr.x - 2), Math.round(fy - (flick ? 5 : 4)), 4, 5);
                ctx.fillStyle = '#ffffff';
                ctx.fillRect(Math.round(pr.x - 1), Math.round(fy - (flick ? 3 : 2)), 2, 2);
                ctx.restore();
              }
            }
          } else if (pr.type === 'chest') {
            // Authentic SNES Pixel Treasure Chest (Closed vs Opened + Rising Pickup Animation)
            const isOpen = Boolean(pr.opened);
            if (pr.openAnimTimer && pr.openAnimTimer > 0) {
              pr.openAnimTimer--;
            }
            // Shadow
            ctx.fillStyle = 'rgba(0,0,0,0.45)';
            ctx.fillRect(pr.x - 12, pr.y + 5, 24, 5);
            // Chest Body
            ctx.fillStyle = '#78350f';
            ctx.fillRect(pr.x - 11, pr.y - 6, 22, 13);
            ctx.strokeStyle = '#f59e0b';
            ctx.lineWidth = 1.5;
            ctx.strokeRect(pr.x - 11, pr.y - 6, 22, 13);
            if (isOpen) {
              // Raised Lid + Dark Open Interior
              ctx.fillStyle = '#09090b';
              ctx.fillRect(pr.x - 9, pr.y - 5, 18, 6);
              ctx.fillStyle = '#92400e';
              ctx.fillRect(pr.x - 11, pr.y - 12, 22, 6);
              ctx.strokeStyle = '#f59e0b';
              ctx.strokeRect(pr.x - 11, pr.y - 12, 22, 6);
            } else {
              // Closed Domed Lid + Gold Lock Clasp
              ctx.fillStyle = '#b45309';
              ctx.fillRect(pr.x - 11, pr.y - 8, 22, 5);
              ctx.fillStyle = '#DE2626';
              ctx.fillRect(pr.x - 3, pr.y - 4, 6, 5);
              ctx.fillStyle = '#fde047';
              ctx.fillRect(pr.x - 1.5, pr.y - 2.5, 3, 2);
            }
            // Rising Item Icon when newly opened
            if (pr.openAnimTimer && pr.openAnimTimer > 0) {
              const lift = (55 - pr.openAnimTimer) * 0.35;
              ctx.font = '15px sans-serif';
              ctx.textAlign = 'center';
              ctx.fillText(pr.icon || '★', pr.x, pr.y - 14 - lift);
            }
            // Crisp Label below chest
            ctx.fillStyle = isOpen ? '#a1a1aa' : '#ffffff';
            ctx.font = 'bold 7px monospace';
            ctx.textAlign = 'center';
            ctx.fillText(isOpen ? `${pr.title || 'CHEST'} [OPEN]` : `${pr.title || 'CHEST'}`, pr.x, pr.y + 16);
            ctx.textAlign = 'left';
          } else if (pr.type === 'pedestal') {
            // Golden Item Testing Pedestal Base
            ctx.fillStyle = '#09090b';
            ctx.fillRect(pr.x - 14, pr.y - 2, 28, 12);
            ctx.fillStyle = '#f59e0b';
            ctx.fillRect(pr.x - 12, pr.y - 12, 24, 10);
            ctx.strokeStyle = '#DE2626';
            ctx.lineWidth = 1.5;
            ctx.strokeRect(pr.x - 12, pr.y - 12, 24, 10);

            // Floating Item Icon
            ctx.font = '16px sans-serif';
            ctx.textAlign = 'center';
            ctx.fillText(pr.icon || '🪃', pr.x, pr.y - 16);
            ctx.fillStyle = '#ffffff';
            ctx.font = 'bold 8px monospace';
            ctx.fillText(pr.title || 'ITEM', pr.x, pr.y + 18);
            ctx.textAlign = 'left';
          } else if (pr.type === 'pot') {
            ctx.fillStyle = '#b45309';
            ctx.beginPath();
            ctx.arc(pr.x, pr.y + 1, 9, 0, Math.PI * 2);
            ctx.fill();

            ctx.fillStyle = '#d97706';
            ctx.beginPath();
            ctx.arc(pr.x - 2, pr.y - 1, 7, 0, Math.PI * 2);
            ctx.fill();

            ctx.fillStyle = '#78350f';
            ctx.fillRect(pr.x - 7, pr.y - 7, 14, 3);
            ctx.fillStyle = '#fef3c7';
            ctx.fillRect(pr.x - 4, pr.y - 6, 3, 2);
          } else {
            ctx.fillStyle = '#14532d';
            ctx.beginPath();
            ctx.arc(pr.x, pr.y + 2, 11, 0, Math.PI * 2);
            ctx.fill();

            ctx.fillStyle = '#15803d';
            ctx.beginPath();
            ctx.arc(pr.x - 2, pr.y - 1, 9, 0, Math.PI * 2);
            ctx.fill();

            ctx.fillStyle = '#22c55e';
            ctx.beginPath();
            ctx.arc(pr.x - 4, pr.y - 3, 5, 0, Math.PI * 2);
            ctx.fill();

            ctx.fillStyle = '#ef4444';
            ctx.fillRect(pr.x + 3, pr.y - 2, 2, 2);
            ctx.fillRect(pr.x - 5, pr.y + 3, 2, 2);
          }
        } else if (item.type === 'item') {
          const drop: DroppedItem = item.data;
          if (drop.x < camX - 20 || drop.x > camX + viewportWorldW + 20 || drop.y < camY - 20 || drop.y > camY + viewportWorldH + 20) return;

          if (drop.type === 'rupee') {
            ctx.fillStyle = '#10b981';
            ctx.beginPath();
            ctx.moveTo(drop.x, drop.y - 7);
            ctx.lineTo(drop.x + 5, drop.y);
            ctx.lineTo(drop.x, drop.y + 7);
            ctx.lineTo(drop.x - 5, drop.y);
            ctx.closePath();
            ctx.fill();
            ctx.fillStyle = '#a7f3d0';
            ctx.fillRect(drop.x - 1, drop.y - 4, 2, 4);
          } else if (drop.type === 'heart') {
            ctx.fillStyle = '#DE2626';
            ctx.beginPath();
            ctx.arc(drop.x - 3, drop.y - 2, 3, 0, Math.PI * 2);
            ctx.arc(drop.x + 3, drop.y - 2, 3, 0, Math.PI * 2);
            ctx.fill();
            ctx.beginPath();
            ctx.moveTo(drop.x - 6, drop.y - 1);
            ctx.lineTo(drop.x, drop.y + 6);
            ctx.lineTo(drop.x + 6, drop.y - 1);
            ctx.fill();
          } else if (drop.type === 'bomb') {
            ctx.fillStyle = '#38bdf8';
            ctx.beginPath();
            ctx.arc(drop.x, drop.y, 5, 0, Math.PI * 2);
            ctx.fill();
          } else {
            ctx.fillStyle = '#f59e0b';
            ctx.fillRect(drop.x - 2, drop.y - 5, 4, 10);
          }
        } else if (item.type === 'portal') {
          const port = item.data;
          const portPx = port.sourceX * tileUnitPx;
          const portPy = port.sourceY * tileUnitPx;
          ctx.fillStyle = '#DE2626';
          ctx.beginPath();
          ctx.arc(portPx, portPy, 10 + Math.sin(tick * 0.2) * 2, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = '#ffffff';
          ctx.font = '8px Source Code Pro';
          ctx.fillText('PORTAL', portPx - 18, portPy - 14);
        } else if (item.type === 'ganon') {
          // Throne Platform
          ctx.fillStyle = '#7f1d1d';
          ctx.fillRect(470, 110, 84, 50);
          ctx.fillStyle = '#f59e0b';
          ctx.strokeRect(470, 110, 84, 50);

          // Torch Flames
          [440, 584].forEach(torchX => {
            ctx.fillStyle = '#334155';
            ctx.fillRect(torchX - 6, 120, 12, 24);
            ctx.fillStyle = tick % 10 < 5 ? '#f97316' : '#ef4444';
            ctx.beginPath();
            ctx.arc(torchX, 114, 6, 0, Math.PI * 2);
            ctx.fill();
          });

          // GANON Demon Pig King
          const gx = 512;
          const gy = 135;

          ctx.fillStyle = '#991b1b';
          ctx.fillRect(gx - 20, gy - 10, 40, 30);
          ctx.fillStyle = '#312e81';
          ctx.fillRect(gx - 14, gy - 8, 28, 24);

          ctx.fillStyle = '#f59e0b';
          ctx.fillRect(gx - 18, gy - 12, 8, 8);
          ctx.fillRect(gx + 10, gy - 12, 8, 8);

          ctx.fillStyle = '#1e1b4b';
          ctx.beginPath();
          ctx.arc(gx, gy - 16, 12, 0, Math.PI * 2);
          ctx.fill();

          ctx.fillStyle = '#4338ca';
          ctx.fillRect(gx - 5, gy - 14, 10, 6);

          ctx.fillStyle = '#ef4444';
          ctx.fillRect(gx - 7, gy - 19, 4, 3);
          ctx.fillRect(gx + 3, gy - 19, 4, 3);

          ctx.fillStyle = '#f59e0b';
          ctx.fillRect(gx - 22, gy - 26, 3, 42);
        } else if (item.type === 'enemy') {
          const e: EnemyState = item.data;
          if (e.x < camX - 20 || e.x > camX + viewportWorldW + 20 || e.y < camY - 20 || e.y > camY + viewportWorldH + 20) return;

          if (e.type === 'slime') {
            const squish = Math.sin(tick * 0.2) * 2;
            ctx.fillStyle = e.hurtTime > 0 ? '#ffffff' : '#16a34a';
            ctx.beginPath();
            ctx.ellipse(e.x, e.y, 11 + squish, 9 - squish, 0, 0, Math.PI * 2);
            ctx.fill();

            ctx.fillStyle = '#86efac';
            ctx.fillRect(e.x - 4, e.y - 5, 3, 3);

            ctx.fillStyle = '#000000';
            ctx.fillRect(e.x - 5, e.y - 1, 3, 3);
            ctx.fillRect(e.x + 2, e.y - 1, 3, 3);
          } else {
            ctx.fillStyle = e.hurtTime > 0 ? '#ffffff' : '#2563eb';
            ctx.fillRect(e.x - 10, e.y - 10, 20, 20);

            ctx.fillStyle = '#94a3b8';
            ctx.fillRect(e.x - 8, e.y - 14, 16, 8);
            ctx.fillStyle = '#0f172a';
            ctx.fillRect(e.x - 6, e.y - 11, 12, 2);

            ctx.fillStyle = '#cbd5e1';
            ctx.fillRect(e.x + 10, e.y - 16, 2, 28);
          }

          // HP Bar
          ctx.fillStyle = '#18181b';
          ctx.fillRect(e.x - 12, e.y - 20, 24, 3);
          ctx.fillStyle = '#DE2626';
          ctx.fillRect(e.x - 12, e.y - 20, (e.hp / e.maxHp) * 24, 3);

          // Stagger Stun Stars (when staggered by Perfect Block)
          if (e.staggerTimer > 0) {
            const orbit = tick * 0.28;
            for (let si = 0; si < 3; si++) {
              const ang = orbit + (si * Math.PI * 2) / 3;
              const sx = e.x + Math.cos(ang) * 9;
              const sy = e.y - 24 + Math.sin(ang) * 3;
              ctx.fillStyle = si % 2 === 0 ? '#fde047' : '#ffffff';
              ctx.fillRect(sx - 1.5, sy - 1.5, 3, 3);
            }
          }
        } else if (item.type === 'projectile') {
          const p: OtherProjectile = item.data;
          if (p.type === 'arrow') {
            ctx.fillStyle = '#ffffff';
            ctx.fillRect(p.x - 2, p.y - 2, 5, 5);
          } else if (p.type === 'bolt') {
            ctx.fillStyle = '#DE2626';
            ctx.fillRect(p.x - 3, p.y - 3, 7, 7);
            ctx.fillStyle = '#ffffff';
            ctx.fillRect(p.x - 1, p.y - 1, 3, 3);
          } else if (p.type === 'bomb') {
            ctx.fillStyle = tick % 10 < 5 ? '#DE2626' : '#18181b';
            ctx.beginPath();
            ctx.arc(p.x, p.y, 7, 0, Math.PI * 2);
            ctx.fill();
          }
        } else if (item.type === 'player') {
          // =========================================================================
          // SHADOW LINK SPRITE RENDERING (STRICT PALETTE: #000000, #FFFFFF, #DE2626)
          // =========================================================================
          const isSlashing = slashAnimRef.current && slashAnimRef.current.timer > 0;
          const isSpinning = spinAnimRef.current && spinAnimRef.current.timer > 0;
          const isSwordActive = isSlashing || isChargingRef.current || isSpinning;

          // =========================================================================
          // SHADOW LINK DIRECTIONAL LAYER ORDER (SWORD OVER BODY WHEN FACING RIGHT/DOWN)
          // =========================================================================
          const facing = bejsonEngine.playerFacing;
          const isSheathed = isSheathedRef.current;
          const isSwordOverBody = facing === 'RIGHT' || facing === 'DOWN';

          // Helper: Render Sword Slash Arc
          const renderSwordSlash = () => {
            if (slashAnimRef.current && slashAnimRef.current.timer > 0) {
              const anim = slashAnimRef.current;
              const maxT = anim.maxTimer || 14;
              const progress = 1 - anim.timer / maxT;
              const varIdx = anim.variation ?? 0;

              let baseAngle = Math.PI / 2;
              if (anim.dir === 'UP') baseAngle = -Math.PI / 2;
              if (anim.dir === 'LEFT') baseAngle = Math.PI;
              if (anim.dir === 'RIGHT') baseAngle = 0;

              // 3 Variations of Sweep Angle and Blade Extension
              let sweepSpan = Math.PI * 1.15;
              let extensionBonus = 3;
              if (varIdx === 1) {
                sweepSpan = Math.PI * 0.9;
                extensionBonus = 5;
              } else if (varIdx === 2) {
                sweepSpan = Math.PI * 1.3;
                extensionBonus = 2;
              }

              const startAngle = baseAngle - sweepSpan * 0.5;
              const currentSweep = (progress - 0.5) * sweepSpan;
              const currentBladeAngle = baseAngle + currentSweep;

              const bladeLength = (anim.reachPx || 22) + extensionBonus;
              const bladeX = px + Math.cos(currentBladeAngle) * bladeLength;
              const bladeY = py + Math.sin(currentBladeAngle) * bladeLength;
              const edgeColor = anim.chargeMode === 'HELD_2S' ? '#fde047' : anim.colorHex || '#DE2626';

              // 1. Dynamic Crescent Trail
              const trailStartAngle = Math.max(startAngle, currentBladeAngle - Math.PI * 0.55);
              ctx.fillStyle = anim.chargeMode === 'HELD_2S'
                ? 'rgba(253, 224, 71, 0.48)'
                : varIdx === 1
                ? 'rgba(255, 255, 255, 0.45)'
                : 'rgba(222, 38, 38, 0.4)';
              ctx.beginPath();
              ctx.arc(px, py, bladeLength + 2, trailStartAngle, currentBladeAngle);
              ctx.lineTo(px, py);
              ctx.closePath();
              ctx.fill();

              // 2. White Blade Core
              ctx.strokeStyle = '#ffffff';
              ctx.lineWidth = 3;
              ctx.beginPath();
              ctx.moveTo(px, py);
              ctx.lineTo(bladeX, bladeY);
              ctx.stroke();

              // 3. Weapon Edge Aura (driven by BEJSON sword badge color)
              ctx.strokeStyle = edgeColor;
              ctx.lineWidth = anim.chargeMode === 'HELD_2S' ? 6 : 5;
              ctx.beginPath();
              ctx.moveTo(px + Math.cos(currentBladeAngle) * 5, py + Math.sin(currentBladeAngle) * 5);
              ctx.lineTo(bladeX, bladeY);
              ctx.stroke();

              // 4. Blade Tip Spark
              ctx.fillStyle = '#ffffff';
              ctx.fillRect(bladeX - 1.5, bladeY - 1.5, 3, 3);
            }
          };

          // Helper: Render Equipped BEJSON Shield (Shadow Shield / Royal Kite Shield / Obsidian Shield)
          const renderObsidianShield = () => {
            const shieldAccent = equippedShieldSpec?.colorHex || '#52525b';
            const guardOffset = isShieldBlockingRef.current && !isSheathed ? 2 : 0;
            if (isSheathed) {
              // SHEATHED: Shield is mounted on Link's back
              if (facing === 'UP') {
                const sW = 12;
                const sH = 15;
                const sX = px - 6;
                const sY = py - 8;

                ctx.fillStyle = '#000000';
                ctx.beginPath();
                ctx.moveTo(sX, sY);
                ctx.lineTo(sX + sW, sY);
                ctx.lineTo(sX + sW, sY + sH - 4);
                ctx.lineTo(sX + sW / 2, sY + sH);
                ctx.lineTo(sX, sY + sH - 4);
                ctx.closePath();
                ctx.fill();

                ctx.strokeStyle = '#ffffff';
                ctx.lineWidth = 1.5;
                ctx.stroke();

                ctx.fillStyle = shieldAccent;
                ctx.beginPath();
                ctx.moveTo(sX + 2, sY + 3);
                ctx.lineTo(sX + sW - 2, sY + 3);
                ctx.lineTo(sX + sW / 2, sY + sH - 3);
                ctx.closePath();
                ctx.fill();

                ctx.fillStyle = '#ffffff';
                ctx.beginPath();
                ctx.moveTo(sX + 4, sY + 5);
                ctx.lineTo(sX + sW - 4, sY + 5);
                ctx.lineTo(sX + sW / 2, sY + sH - 5);
                ctx.closePath();
                ctx.fill();
              } else if (facing === 'LEFT' || facing === 'RIGHT') {
                const sX = facing === 'LEFT' ? px - 10 : px + 2;
                const sY = py - 7;
                const sW = 4;
                const sH = 14;

                ctx.fillStyle = '#000000';
                ctx.fillRect(sX, sY, sW, sH);

                ctx.fillStyle = '#ffffff';
                ctx.fillRect(sX, sY, 1.5, sH);

                ctx.fillStyle = shieldAccent;
                ctx.fillRect(sX + 1, sY + 3, 2, sH - 6);
              }
            } else {
              // UNSHEATHED: Shield is held in Link's hand
              if (facing === 'UP') {
                const sW = 10;
                const sH = 14;
                const sX = px - 14;
                const sY = py - 4 - guardOffset;

                ctx.fillStyle = '#000000';
                ctx.beginPath();
                ctx.moveTo(sX, sY);
                ctx.lineTo(sX + sW, sY);
                ctx.lineTo(sX + sW, sY + sH - 3);
                ctx.lineTo(sX + sW / 2, sY + sH);
                ctx.lineTo(sX, sY + sH - 3);
                ctx.closePath();
                ctx.fill();

                ctx.strokeStyle = '#ffffff';
                ctx.lineWidth = 1.2;
                ctx.stroke();

                ctx.fillStyle = '#27272a';
                ctx.fillRect(sX + 2, sY + 3, sW - 4, 3);
                ctx.fillRect(sX + 2, sY + 8, sW - 4, 2);

                ctx.fillStyle = shieldAccent;
                ctx.fillRect(sX + sW / 2 - 1, sY + 3, 2, 3);
              } else if (facing === 'LEFT' || facing === 'RIGHT') {
                const sX = facing === 'LEFT' ? px - 11 - guardOffset : px + 7 + guardOffset;
                const sY = py - 4;
                const sW = 4;
                const sH = 14;

                ctx.fillStyle = '#000000';
                ctx.fillRect(sX, sY, sW, sH);

                ctx.fillStyle = '#ffffff';
                if (facing === 'LEFT') {
                  ctx.fillRect(sX, sY, 1.5, sH);
                } else {
                  ctx.fillRect(sX + sW - 1.5, sY, 1.5, sH);
                }

                ctx.fillStyle = shieldAccent;
                ctx.fillRect(sX + 1, sY + 3, 2, sH - 6);

                ctx.fillStyle = '#ffffff';
                ctx.fillRect(sX + 1, sY + 6, 2, 2);
              } else {
                const sW = 12;
                const sH = 15;
                const sX = px - 14;
                const sY = py - 3 + guardOffset;

                ctx.fillStyle = '#000000';
                ctx.beginPath();
                ctx.moveTo(sX, sY);
                ctx.lineTo(sX + sW, sY);
                ctx.lineTo(sX + sW, sY + sH - 4);
                ctx.lineTo(sX + sW / 2, sY + sH);
                ctx.lineTo(sX, sY + sH - 4);
                ctx.closePath();
                ctx.fill();

                ctx.strokeStyle = '#ffffff';
                ctx.lineWidth = 1.5;
                ctx.stroke();

                ctx.fillStyle = shieldAccent;
                ctx.beginPath();
                ctx.moveTo(sX + 2, sY + 3);
                ctx.lineTo(sX + sW - 2, sY + 3);
                ctx.lineTo(sX + sW / 2, sY + sH - 3);
                ctx.closePath();
                ctx.fill();

                ctx.fillStyle = '#ffffff';
                ctx.beginPath();
                ctx.moveTo(sX + 4, sY + 5);
                ctx.lineTo(sX + sW - 4, sY + 5);
                ctx.lineTo(sX + sW / 2, sY + sH - 5);
                ctx.closePath();
                ctx.fill();
              }
            }
          };

          const shieldSlot = isSheathed ? 'BACK_MOUNT' : 'LEFT_HAND';
          const shieldLayerOrder = spritePerspectiveEngine.determineEquipmentLayer(facing, shieldSlot, isSheathed);

          const activePose = bejsonEngine.cutsceneVM.ppu.playerPose;
          if (activePose === 'SITTING_RITUAL' || activePose === 'RISING') {
            // Shadow Link Seated Cross-Legged in the Pentagram (or Rising in Crimson Aura)
            const riseLift = activePose === 'RISING' ? 4 + Math.sin(tick * 0.25) * 2 : 0;
            const pyPose = py - riseLift;

            // Ground shadow
            ctx.fillStyle = 'rgba(0, 0, 0, 0.65)';
            ctx.beginPath();
            ctx.ellipse(px, py + 9, 13, 5, 0, 0, Math.PI * 2);
            ctx.fill();

            if (activePose === 'RISING') {
              // Swirling crimson & white awakening bands
              ctx.save();
              ctx.strokeStyle = '#DE2626';
              ctx.lineWidth = 2;
              ctx.beginPath();
              ctx.ellipse(px, py + 4, 16 + Math.sin(tick * 0.3) * 3, 6, 0, 0, Math.PI * 2);
              ctx.stroke();
              ctx.strokeStyle = '#ffffff';
              ctx.lineWidth = 1;
              ctx.beginPath();
              ctx.ellipse(px, py - 4, 12, 4, 0, 0, Math.PI * 2);
              ctx.stroke();
              ctx.restore();
            }

            // Crossed legs & dark boots
            ctx.fillStyle = '#000000';
            ctx.fillRect(px - 11, pyPose + 4, 22, 6);
            ctx.strokeStyle = '#ffffff';
            ctx.lineWidth = 0.8;
            ctx.strokeRect(px - 11, pyPose + 4, 22, 6);
            // Torso & crimson sash
            ctx.fillStyle = '#000000';
            ctx.fillRect(px - 8, pyPose - 8, 16, 13);
            ctx.fillStyle = '#DE2626';
            ctx.fillRect(px - 8, pyPose + 1, 16, 3);
            // Shadow hood/cap
            ctx.fillStyle = '#000000';
            ctx.fillRect(px - 9, pyPose - 15, 18, 8);
            ctx.fillStyle = '#DE2626';
            ctx.fillRect(px - 4, pyPose - 17, 8, 3);
            // Glowing crimson eyes with white pupils
            ctx.fillStyle = '#DE2626';
            ctx.fillRect(px - 6, pyPose - 8, 4, 3);
            ctx.fillRect(px + 2, pyPose - 8, 4, 3);
            ctx.fillStyle = '#ffffff';
            ctx.fillRect(px - 5, pyPose - 7, 2, 1);
            ctx.fillRect(px + 3, pyPose - 7, 2, 1);
          } else {
            // 1. IF BEHIND BODY: Render Shield FIRST so Player Body is rendered OVER the Shield
            if (shieldLayerOrder === 'BEHIND_BODY') {
              renderObsidianShield();
            }

            // 2. IF FACING LEFT OR UP: Render Sword BEHIND Body
            if (!isSwordOverBody) {
              renderSwordSlash();
            }

            // 3. RENDER SHADOW LINK BODY (Boots, Tunic, Belt, Sheath, Cap, Face)
            const isHurt = playerHurtRef.current > 0 && Math.floor(playerHurtRef.current / 3) % 2 === 0;
            const legBob = isMoving ? Math.sin(tick * 0.4) * 2.5 : 0;

            // Dark Boots (#000000)
            ctx.fillStyle = isHurt ? '#ffffff' : '#000000';
            ctx.fillRect(px - 7 + legBob, py + 10, 5, 5);
            ctx.fillRect(px + 2 - legBob, py + 10, 5, 5);

            // Dark Tunic & Belt (Color driven by equipped BEJSON Tunic)
            const tunicColor = equippedTunicSpec?.colorHex || '#000000';
            ctx.fillStyle = isHurt ? '#ffffff' : tunicColor === '#111111' ? '#000000' : tunicColor;
            ctx.fillRect(px - 9, py - 10, 18, 20);
            if (tunicColor !== '#111111' && !isHurt) {
              ctx.strokeStyle = '#000000';
              ctx.lineWidth = 1;
              ctx.strokeRect(px - 8.5, py - 9.5, 17, 19);
            }

            ctx.fillStyle = '#000000';
            ctx.fillRect(px - 9, py, 18, 4);
            ctx.fillStyle = '#DE2626'; // Subtle red buckle
            ctx.fillRect(px - 3, py, 6, 4);

            // Active Shield Guard Aura Ring (flashes bright white/gold during Perfect Block timing window)
            if (isShieldBlockingRef.current && !isSheathed) {
              const inPerfectWindow = perfectBlockTimerRef.current > 0;
              ctx.save();
              ctx.strokeStyle = inPerfectWindow ? '#fde047' : equippedShieldSpec?.colorHex || '#ffffff';
              ctx.lineWidth = inPerfectWindow ? 2.2 : 1.3;
              ctx.globalAlpha = inPerfectWindow ? 0.92 : 0.55;
              ctx.beginPath();
              ctx.arc(px, py - 1, 15, 0, Math.PI * 2);
              ctx.stroke();
              ctx.restore();
            }

            // Dark Sheath & Sword Hilt on back (ONLY visible when sheathed & sword is NOT active)
            if (!isSwordActive && isSheathed) {
              ctx.fillStyle = '#000000';
              ctx.beginPath();
              if (facing === 'RIGHT') {
                ctx.moveTo(px - 4, py - 18);
                ctx.lineTo(px - 14, py + 4);
                ctx.lineTo(px - 11, py + 5);
                ctx.lineTo(px - 1, py - 17);
              } else {
                ctx.moveTo(px + 4, py - 18);
                ctx.lineTo(px + 14, py + 4);
                ctx.lineTo(px + 11, py + 5);
                ctx.lineTo(px + 1, py - 17);
              }
              ctx.closePath();
              ctx.fill();

              ctx.strokeStyle = '#DE2626';
              ctx.lineWidth = 1;
              ctx.stroke();

              // Sword Hilt Poking Out Above Shoulder
              ctx.fillStyle = '#ffffff';
              if (facing === 'RIGHT') {
                ctx.fillRect(px - 8, py - 22, 6, 3);
                ctx.fillRect(px - 6, py - 25, 2, 4);
                ctx.fillStyle = '#DE2626';
                ctx.fillRect(px - 7, py - 21, 4, 2);
              } else {
                ctx.fillRect(px + 2, py - 22, 6, 3);
                ctx.fillRect(px + 4, py - 25, 2, 4);
                ctx.fillStyle = '#DE2626';
                ctx.fillRect(px + 3, py - 21, 4, 2);
              }
            }

            // Shadow Cap (#000000 pure black with subtle #DE2626 red fold)
            ctx.fillStyle = isHurt ? '#ffffff' : '#000000';
            ctx.fillRect(px - 10, py - 16, 20, 8);
            ctx.fillStyle = '#DE2626';
            if (facing === 'LEFT') {
              ctx.fillRect(px + 2, py - 18, 8, 4);
            } else if (facing === 'RIGHT') {
              ctx.fillRect(px - 10, py - 18, 8, 4);
            } else {
              ctx.fillRect(px - 4, py - 19, 8, 4);
            }

            // Dark Face & Crimson Eyes with White Pupil Highlight Speck
            ctx.fillStyle = '#000000';
            ctx.fillRect(px - 8, py - 9, 16, 7);

            ctx.fillStyle = '#DE2626';
            if (facing === 'DOWN') {
              ctx.fillRect(px - 6, py - 7, 4, 3);
              ctx.fillRect(px + 2, py - 7, 4, 3);
              ctx.fillStyle = '#ffffff';
              ctx.fillRect(px - 5, py - 6, 2, 1);
              ctx.fillRect(px + 3, py - 6, 2, 1);
            } else if (facing === 'LEFT') {
              ctx.fillRect(px - 7, py - 7, 4, 3);
              ctx.fillStyle = '#ffffff';
              ctx.fillRect(px - 6, py - 6, 2, 1);
            } else if (facing === 'RIGHT') {
              ctx.fillRect(px + 3, py - 7, 4, 3);
              ctx.fillStyle = '#ffffff';
              ctx.fillRect(px + 4, py - 6, 2, 1);
            }

            // 4. IF IN FRONT BODY: Render Shield AFTER Body
            if (shieldLayerOrder === 'IN_FRONT_BODY') {
              renderObsidianShield();
            }

            // 5. IF FACING RIGHT OR DOWN: Render Sword ON TOP / OVER Body
            if (isSwordOverBody) {
              renderSwordSlash();
            }
          }

          // Decrement slash timer
          if (slashAnimRef.current && slashAnimRef.current.timer > 0) {
            slashAnimRef.current.timer--;
          }

          // Spin Attack Animation (Scaled from equipped BEJSON sword reach & color)
          if (spinAnimRef.current && spinAnimRef.current.timer > 0) {
            const anim = spinAnimRef.current;
            const maxT = anim.maxTimer || 22;
            const progress = 1 - anim.timer / maxT;

            const spinAngle = progress * Math.PI * 4;
            const bladeLength = (anim.reachPx || 22) + 8;
            const bladeX = px + Math.cos(spinAngle) * bladeLength;
            const bladeY = py + Math.sin(spinAngle) * bladeLength;

            ctx.strokeStyle = '#ffffff';
            ctx.lineWidth = 3;
            ctx.beginPath();
            ctx.moveTo(px, py);
            ctx.lineTo(bladeX, bladeY);
            ctx.stroke();

            ctx.strokeStyle = anim.colorHex || '#DE2626';
            ctx.lineWidth = 6;
            ctx.beginPath();
            ctx.arc(px, py, bladeLength + 6 + progress * 14, 0, Math.PI * 2);
            ctx.stroke();

            spinAnimRef.current.timer--;
          }

          // Charging Sparks (2s Charge Glow -> Full Spin Golden Aura)
          if (isChargingRef.current && !isSlashing && !isSpinning) {
            const holdFrames = bHeldTimeRef.current;
            const isFullSpinReady = holdFrames >= (combatEngine.getRules().charge2sHoldFrames || 120) + 40;
            const is2sReady = holdFrames >= (combatEngine.getRules().charge2sHoldFrames || 120);
            ctx.fillStyle = isFullSpinReady ? '#fde047' : '#ffffff';
            ctx.fillRect(px + Math.sin(tick * 0.5) * 14, py + Math.cos(tick * 0.5) * 14, 4, 4);
            ctx.fillStyle = is2sReady ? '#fde047' : '#DE2626';
            ctx.fillRect(px - Math.sin(tick * 0.5) * 14, py - Math.cos(tick * 0.5) * 14, 4, 4);
          }
        } else if (item.type === 'cutscene_actor') {
          const act: CutsceneActorInstance = item.data;
          // Ground shadow
          ctx.fillStyle = 'rgba(0, 0, 0, 0.45)';
          ctx.beginPath();
          ctx.ellipse(act.x, act.y + 9, 8, 4, 0, 0, Math.PI * 2);
          ctx.fill();

          // Walking bob
          const bob = act.isMoving ? Math.sin(tick * 0.45) * 1.5 : 0;
          const ay = act.y + bob;

          // Royal Cape & Tunic
          ctx.fillStyle = '#18181b';
          ctx.fillRect(act.x - 8, ay - 9, 16, 18);
          ctx.fillStyle = act.colorHex || '#2563eb';
          ctx.fillRect(act.x - 7, ay - 6, 14, 13);
          ctx.fillStyle = '#f59e0b';
          ctx.fillRect(act.x - 7, ay - 1, 14, 2);

          // Helmet & Plume
          ctx.fillStyle = '#a1a1aa';
          ctx.fillRect(act.x - 6, ay - 12, 12, 7);
          ctx.fillStyle = '#DE2626';
          ctx.fillRect(act.x - 2, ay - 15, 4, 4);
          ctx.fillStyle = '#ffffff';
          if (act.facing === 'DOWN') {
            ctx.fillRect(act.x - 4, ay - 8, 2, 2);
            ctx.fillRect(act.x + 2, ay - 8, 2, 2);
          } else if (act.facing === 'LEFT') {
            ctx.fillRect(act.x - 5, ay - 8, 2, 2);
          } else if (act.facing === 'RIGHT') {
            ctx.fillRect(act.x + 3, ay - 8, 2, 2);
          }

          // Emote Bubble (!, ?, ...)
          if (act.emote) {
            ctx.fillStyle = '#ffffff';
            ctx.fillRect(act.x - 6, ay - 28, 12, 11);
            ctx.strokeStyle = '#DE2626';
            ctx.lineWidth = 1;
            ctx.strokeRect(act.x - 6, ay - 28, 12, 11);
            ctx.fillStyle = '#DE2626';
            ctx.font = 'bold 9px monospace';
            ctx.textAlign = 'center';
            ctx.fillText(act.emote, act.x, ay - 19);
            ctx.textAlign = 'left';
          }
        }
      });

      // Debug Chamber Floor Test Pads & Live A* Pathfinding Route Visualization
      if (bejsonEngine.currentLevelSlug === 'debug_chamber') {
        const dbgTriggers = bejsonEngine.cutsceneVM.getTriggersForLevel('debug_chamber');
        for (const t of dbgTriggers) {
          if (!t.bounds) continue;
          const b = t.bounds;
          const pulse = 0.55 + Math.sin(tick * 0.1) * 0.25;
          const padColor =
            t.slug === 'trg_debug_pathfind_pad'
              ? '#38bdf8'
              : t.slug === 'trg_debug_ppu_console'
              ? '#a855f7'
              : '#DE2626';
          ctx.save();
          ctx.fillStyle = 'rgba(0,0,0,0.65)';
          ctx.fillRect(b.x, b.y, b.width, b.height);
          ctx.strokeStyle = padColor;
          ctx.globalAlpha = pulse;
          ctx.lineWidth = 2;
          ctx.strokeRect(b.x + 2, b.y + 2, b.width - 4, b.height - 4);
          ctx.globalAlpha = 1;
          ctx.fillStyle = '#ffffff';
          ctx.font = 'bold 7px monospace';
          ctx.textAlign = 'center';
          const lbl =
            t.slug === 'trg_debug_pathfind_pad'
              ? 'A* CUTSCENE'
              : t.slug === 'trg_debug_ppu_console'
              ? 'PPU FX LAB'
              : 'QUEST ORACLE';
          ctx.fillText(lbl, b.x + b.width / 2, b.y + b.height / 2 - 2);
          ctx.fillStyle = padColor;
          ctx.fillText('[PRESS A/E]', b.x + b.width / 2, b.y + b.height / 2 + 9);
          ctx.restore();
        }

        // Render NW Arsenal Header Sign on Floor
        ctx.save();
        ctx.fillStyle = 'rgba(0,0,0,0.75)';
        ctx.fillRect(310, 336, 152, 16);
        ctx.strokeStyle = '#f59e0b';
        ctx.lineWidth = 1;
        ctx.strokeRect(310, 336, 152, 16);
        ctx.fillStyle = '#fde047';
        ctx.font = 'bold 7px monospace';
        ctx.textAlign = 'center';
        ctx.fillText('NW: LOOT CHESTS [PRESS A/E]', 386, 347);
        ctx.restore();

        // Render Live Computed A* Waypoint Trails for Cutscene Actors
        for (const act of bejsonEngine.cutsceneVM.getCutsceneActors()) {
          if (act.lastComputedPath && act.lastComputedPath.length > 1) {
            ctx.save();
            ctx.strokeStyle = act.colorHex || '#38bdf8';
            ctx.lineWidth = 1.5;
            ctx.setLineDash([4, 3]);
            ctx.beginPath();
            act.lastComputedPath.forEach((wp, idx) => {
              if (idx === 0) ctx.moveTo(wp.x, wp.y);
              else ctx.lineTo(wp.x, wp.y);
            });
            ctx.stroke();
            ctx.setLineDash([]);
            ctx.fillStyle = '#ffffff';
            act.lastComputedPath.forEach(wp => {
              ctx.fillRect(wp.x - 1.5, wp.y - 1.5, 3, 3);
            });
            ctx.restore();
          }
        }
      }

      // Context Prompt above Player when standing near an active BEJSON ON_INTERACT trigger OR unopened Chest
      if (!bejsonEngine.cutsceneVM.isInputLocked() && !bejsonEngine.dialogEngine.isOpen()) {
        const nearbyInteract = bejsonEngine.cutsceneVM.getNearbyInteractTrigger(
          bejsonEngine.worldState,
          cutsceneBridge
        );
        const nearbyClosedChest = propsRef.current.find(
          pr =>
            !pr.destroyed &&
            pr.type === 'chest' &&
            !pr.opened &&
            physicsEngine.checkAABBRaw(px - 22, py - 22, 44, 44, pr.x - 12, pr.y - 12, 24, 24)
        );
        if (nearbyInteract || nearbyClosedChest) {
          const pulseY = Math.sin(tick * 0.15) * 1.5;
          const promptTxt = nearbyClosedChest ? 'A: OPEN' : 'A / E';
          ctx.fillStyle = 'rgba(0, 0, 0, 0.9)';
          ctx.fillRect(px - 20, py - 29 + pulseY, 40, 12);
          ctx.strokeStyle = nearbyClosedChest ? '#f59e0b' : '#DE2626';
          ctx.lineWidth = 1;
          ctx.strokeRect(px - 20, py - 29 + pulseY, 40, 12);
          ctx.fillStyle = '#ffffff';
          ctx.font = 'bold 8px monospace';
          ctx.textAlign = 'center';
          ctx.fillText(promptTxt, px, py - 20 + pulseY);
          ctx.textAlign = 'left';
        }
      }

      // Render Boomerang on top
      projectilePhysics.boomerangs.forEach(b => {
        ctx.save();
        ctx.translate(b.x, b.y);
        ctx.rotate(b.angle);
        ctx.fillStyle = '#f59e0b';
        ctx.beginPath();
        ctx.arc(0, 0, 8, 0, Math.PI * 1.5);
        ctx.lineWidth = 3;
        ctx.strokeStyle = '#DE2626';
        ctx.stroke();
        ctx.restore();
      });

      // PASS 3 (BG2): PRIORITY OCCLUSION LAYER (Overhead Arches & Lintels render above elevationLayer == 0 actors)
      if (isShadowCave) {
        // Gothic Obsidian Exit Archway SVG above South Exit Doorway (tile 16, 30 -> 256, 480)
        const portalArchImg = bejsonEngine.getSvgSpriteImage('svg_dark_mirror_portal');
        if (portalArchImg) {
          ctx.drawImage(portalArchImg, 256 - 24, 444, 48, 56);
        } else {
          ctx.fillStyle = '#09090b';
          ctx.fillRect(256 - 26, 464, 52, 12);
          ctx.strokeStyle = '#DE2626';
          ctx.lineWidth = 1.5;
          ctx.strokeRect(256 - 26, 464, 52, 12);
        }
      } else if (bejsonEngine.currentLevelSlug === 'overworld_grid') {
        // Overhead Ruined Outpost Archway & Overhead Pass Landmarks (BG2)
        for (const obj of overworldWorldObjs) {
          if (obj.slug === 'svg_ow_ruin_archway') {
            const ox = obj.tileX * tileUnitPx + 8;
            const oy = obj.tileY * tileUnitPx + 8;
            const archImg = bejsonEngine.getSvgSpriteImage('svg_ow_ruin_archway');
            if (archImg) {
              ctx.drawImage(archImg, Math.round(ox - 28), Math.round(oy - 32), 56, 44);
            }
          }
        }

        // Overhead Castle Gatehouse Arch in Sector 0x38 (cols 14..17, localRow 13 -> x=224..288, y=3792)
        const gateX = 14 * tileUnitPx;
        const gateY = (224 + 13) * tileUnitPx;
        ctx.fillStyle = '#52525b';
        ctx.fillRect(gateX + 10, gateY + 6, 44, 10);
        ctx.fillStyle = '#18181b';
        ctx.fillRect(gateX + 10, gateY + 15, 44, 2);
        ctx.strokeStyle = '#a1a1aa';
        ctx.lineWidth = 1;
        ctx.strokeRect(gateX + 10.5, gateY + 6.5, 43, 9);
        ctx.fillStyle = '#DE2626';
        ctx.fillRect(gateX + 28, gateY + 7, 8, 7);
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(gateX + 31, gateY + 9, 2, 3);
      }

      // Floating World-Space Combat Popups (-dmg, BLOCK, PERFECT BLOCK!, STAGGERED!)
      for (const pop of combatPopupsRef.current) {
        const alpha = Math.min(1, pop.timer / 16);
        ctx.save();
        ctx.globalAlpha = alpha;
        ctx.font = 'bold 8px monospace';
        ctx.textAlign = 'center';
        ctx.fillStyle = '#000000';
        ctx.fillText(pop.text, pop.x + 1, pop.y + 1);
        ctx.fillStyle = pop.color;
        ctx.fillText(pop.text, pop.x, pop.y);
        ctx.restore();
      }

      ctx.restore(); // END WORLD TRANSFORM

      // =========================================================================
      // PASS 4: DYNAMIC DARKNESS & CANDLELIGHT VEIL (Shadow Cave Lair + Awakening Cutscene)
      // =========================================================================
      const cW = canvas.width;
      const cH = canvas.height;
      if (isShadowCave || bejsonEngine.cutsceneVM.ppu.ambientDarkness > 0.01) {
        const csActive = bejsonEngine.cutsceneVM.isCutsceneActive();
        const litLights: Array<{ x: number; y: number; radius: number; colorHex?: string }> = [];
        if (isShadowCave) {
          const verts = bejsonEngine.cutsceneVM.getPentagramVertices(256, 256, 62);
          const litCandles = csActive ? bejsonEngine.cutsceneVM.ppu.floorSigilLitCandles : 5;
          verts.forEach((v, idx) => {
            if (idx < litCandles) {
              litLights.push({ x: v.x, y: v.y - 6, radius: 58, colorHex: '#DE2626' });
            }
          });
          let lightPropIdx = 0;
          for (const obj of shadowCaveWorldObjs) {
            if (obj.category !== 'LIGHT_SOURCE') continue;
            const isLit = !csActive || (lightPropIdx + 5) < bejsonEngine.cutsceneVM.ppu.ambientLitLights;
            lightPropIdx++;
            if (isLit) {
              litLights.push({
                x: obj.tileX * tileUnitPx + 8,
                y: obj.tileY * tileUnitPx - 4,
                radius: obj.slug === 'svg_skull_brazier' ? 86 : 64,
                colorHex: '#DE2626'
              });
            }
          }
          // Subtle crimson lantern aura around Shadow Link during exploration
          if (!csActive) {
            litLights.push({ x: px, y: py, radius: 74, colorHex: '#DE2626' });
          }
        }
        const darknessAlpha = csActive
          ? bejsonEngine.cutsceneVM.ppu.ambientDarkness
          : isShadowCave
          ? 0.44
          : 0;
        bejsonEngine.cutsceneVM.renderDynamicLightingMask(
          ctx,
          cW,
          cH,
          camX,
          camY,
          zoomScale,
          litLights,
          { x: px, y: py },
          tick,
          darknessAlpha
        );
      }

      // Subtle Overworld Biome Atmospheric Mist & Floating Area Nameplate Banner
      const hideHud = bejsonEngine.cutsceneVM.shouldHideHud();
      const spatialSnap = spatialWorldEngine.getTelemetrySnapshot(Math.round(px), Math.round(py));
      const activeSectorMeta =
        spatialSnap.domain === 'OVERWORLD'
          ? bejsonEngine.getOverworldSectorMeta(spatialSnap.sectorId)
          : null;

      if (spatialSnap.domain === 'OVERWORLD' && activeSectorMeta) {
        if (lastOverworldSectorRef.current !== spatialSnap.sectorId) {
          lastOverworldSectorRef.current = spatialSnap.sectorId;
          sectorBannerRef.current = {
            title: activeSectorMeta.title.toUpperCase(),
            subtitle: `SECTOR ${spatialSnap.sectorHex} · ${activeSectorMeta.biomeSlug.replace(/_/g, ' ').toUpperCase()}`,
            timer: 165,
            maxTimer: 165
          };
        }
        // Subtle Biome Atmospheric Glaze
        ctx.save();
        if (activeSectorMeta.biomeSlug === 'weeping_marsh') {
          ctx.fillStyle = 'rgba(20, 62, 66, 0.14)';
          ctx.fillRect(0, 0, cW, cH);
          const fogX = ((tick * 0.45) % (cW + 180)) - 90;
          const fogGrad = ctx.createRadialGradient(fogX, cH * 0.55, 10, fogX, cH * 0.55, 160);
          fogGrad.addColorStop(0, 'rgba(94, 234, 212, 0.09)');
          fogGrad.addColorStop(1, 'rgba(0, 0, 0, 0)');
          ctx.fillStyle = fogGrad;
          ctx.fillRect(0, 0, cW, cH);
        } else if (activeSectorMeta.biomeSlug === 'shadow_highlands') {
          const vig = ctx.createRadialGradient(cW / 2, cH / 2, cH * 0.25, cW / 2, cH / 2, cW * 0.72);
          vig.addColorStop(0, 'rgba(0,0,0,0)');
          vig.addColorStop(1, 'rgba(38, 6, 10, 0.28)');
          ctx.fillStyle = vig;
          ctx.fillRect(0, 0, cW, cH);
        } else if (activeSectorMeta.biomeSlug === 'basalt_coast') {
          const mist = ctx.createLinearGradient(0, cH * 0.58, 0, cH);
          mist.addColorStop(0, 'rgba(0,0,0,0)');
          mist.addColorStop(1, 'rgba(14, 42, 74, 0.22)');
          ctx.fillStyle = mist;
          ctx.fillRect(0, cH * 0.58, cW, cH * 0.42);
        } else if (activeSectorMeta.biomeSlug === 'whispering_moor') {
          ctx.fillStyle = 'rgba(30, 22, 52, 0.11)';
          ctx.fillRect(0, 0, cW, cH);
        }
        ctx.restore();
      } else if (spatialSnap.domain !== 'OVERWORLD') {
        lastOverworldSectorRef.current = -1;
      }

      // =========================================================================
      // PASS 5 (BG3): OVERLAID CANVAS HUD & SPATIAL COORDINATE TELEMETRY
      // =========================================================================
      if (!hideHud) {
      // Floating Gothic Area Nameplate on Overworld Biome Entry
      if (sectorBannerRef.current && sectorBannerRef.current.timer > 0) {
        sectorBannerRef.current.timer--;
        const b = sectorBannerRef.current;
        const fadeIn = Math.min(1, (b.maxTimer - b.timer) / 18);
        const fadeOut = Math.min(1, b.timer / 26);
        const alpha = Math.min(fadeIn, fadeOut);
        ctx.save();
        ctx.globalAlpha = alpha;
        const bw = Math.min(cW - 24, 240);
        const bx = Math.round((cW - bw) / 2);
        const by = 46;
        ctx.fillStyle = 'rgba(0, 0, 0, 0.86)';
        ctx.fillRect(bx, by, bw, 34);
        ctx.strokeStyle = '#DE2626';
        ctx.lineWidth = 1.5;
        ctx.strokeRect(bx + 0.5, by + 0.5, bw - 1, 33);
        ctx.fillStyle = '#ffffff';
        ctx.font = 'bold 10px monospace';
        ctx.textAlign = 'center';
        ctx.fillText(b.title, cW / 2, by + 14);
        ctx.fillStyle = '#fca5a5';
        ctx.font = 'bold 7.5px monospace';
        ctx.fillText(b.subtitle, cW / 2, by + 26);
        ctx.textAlign = 'left';
        ctx.restore();
      }

      ctx.fillStyle = 'rgba(9, 9, 11, 0.85)';
      ctx.fillRect(8, cH - 26, 304, 20);
      ctx.strokeStyle = '#3f3f46';
      ctx.lineWidth = 1;
      ctx.strokeRect(8, cH - 26, 304, 20);
      ctx.fillStyle = '#34d399';
      ctx.font = 'bold 9px monospace';
      if (spatialSnap.domain === 'OVERWORLD') {
        const areaTag = activeSectorMeta ? activeSectorMeta.title.toUpperCase() : `SEC ${spatialSnap.sectorHex}`;
        ctx.fillText(
          `${areaTag} [${spatialSnap.sectorHex}] · XY(${Math.round(px)},${Math.round(py)})`,
          14,
          cH - 13
        );
      } else if (spatialSnap.domain === 'UNDERWORLD') {
        ctx.fillText(
          `SHADOW CAVE [ST ${spatialSnap.supertileHex} · Q:${spatialSnap.quadrantLabel}] · XY(${Math.round(px)},${Math.round(py)})`,
          14,
          cH - 13
        );
      } else {
        ctx.fillText(`DEBUG DOMAIN · XY(${Math.round(px)},${Math.round(py)})`, 14, cH - 13);
      }

      ctx.fillStyle = 'rgba(9, 9, 11, 0.88)';
      ctx.fillRect(0, 0, cW, 38);
      ctx.strokeStyle = '#27272a';
      ctx.lineWidth = 1.5;
      ctx.strokeRect(0, 0, cW, 38);

      // 1. Active Y-Item Box (Blank until looted from chest/pedestal)
      const activeItem = shadowEngine.getActiveYItem();
      ctx.fillStyle = '#000000';
      ctx.fillRect(8, 4, 30, 30);
      ctx.strokeStyle = activeItem ? '#f59e0b' : '#52525b';
      ctx.lineWidth = 2;
      ctx.strokeRect(8, 4, 30, 30);

      if (activeItem) {
        ctx.fillStyle = '#ffffff';
        ctx.font = '16px monospace';
        ctx.fillText(activeItem.icon, 13, 25);
      } else {
        ctx.fillStyle = '#71717a';
        ctx.font = 'bold 8px monospace';
        ctx.fillText('Y:--', 12, 22);
      }

      // 2. Magic Meter
      ctx.fillStyle = '#000000';
      ctx.fillRect(44, 4, 8, 30);
      ctx.strokeStyle = '#10b981';
      ctx.lineWidth = 1;
      ctx.strokeRect(44, 4, 8, 30);

      const magicFillRatio = bejsonEngine.magicPoints / bejsonEngine.maxMagicPoints;
      const fillH = Math.max(0, Math.floor(28 * magicFillRatio));
      ctx.fillStyle = '#10b981';
      ctx.fillRect(45, 33 - fillH, 6, fillH);

      // 3. Numbers & Counters
      ctx.font = '9px Press Start 2P, monospace';

      // Rupees
      ctx.fillStyle = '#10b981';
      ctx.fillText(`💎${shadowEngine.rupees}`, 58, 16);

      // Bombs
      ctx.fillStyle = '#38bdf8';
      ctx.fillText(`💣${shadowEngine.bombs}`, 125, 16);

      // Arrows
      ctx.fillStyle = '#f59e0b';
      ctx.fillText(`🏹${shadowEngine.arrows}`, 58, 30);

      // Keys
      ctx.fillStyle = '#eab308';
      ctx.fillText(`🔑${shadowEngine.smallKeys}`, 125, 30);

      // 4. Life Hearts Header & Quarter-Heart Containers (1 Heart = 4 HP; 120 HP = 30 Hearts; ¼, ½, ¾ supported)
      const hearts = combatEngine.hpToHeartBreakdown(bejsonEngine.playerHp, bejsonEngine.playerMaxHp);
      const quarterSym = hearts.quarterRemainder === 1 ? '¼' : hearts.quarterRemainder === 2 ? '½' : hearts.quarterRemainder === 3 ? '¾' : '';

      ctx.fillStyle = '#DE2626';
      ctx.font = 'bold 8px Press Start 2P, monospace';
      ctx.fillText(`-LIFE- ${hearts.fullHearts}${quarterSym}/${hearts.totalHearts}`, cW - 156, 11);

      const heartStartX = cW - 156;
      const heartStartY = 14;
      const heartsPerRow = 15;
      const hPitchX = 10;
      const hPitchY = 10;

      const drawQuarterHeart = (hx: number, hy: number, quarters: number) => {
        // Empty heart silhouette (8x7 crisp pixel shape)
        ctx.fillStyle = '#18181b';
        ctx.fillRect(hx + 1, hy, 2, 1);
        ctx.fillRect(hx + 5, hy, 2, 1);
        ctx.fillRect(hx, hy + 1, 8, 3);
        ctx.fillRect(hx + 1, hy + 4, 6, 1);
        ctx.fillRect(hx + 2, hy + 5, 4, 1);
        ctx.fillRect(hx + 3, hy + 6, 2, 1);

        if (quarters <= 0) {
          // Subtle red outline pixel dots for empty heart container
          ctx.fillStyle = '#450a0a';
          ctx.fillRect(hx + 1, hy + 1, 6, 2);
          ctx.fillRect(hx + 2, hy + 3, 4, 2);
          return;
        }

        ctx.fillStyle = '#DE2626';
        if (quarters >= 4) {
          // Full heart (4/4)
          ctx.fillRect(hx + 1, hy, 2, 1);
          ctx.fillRect(hx + 5, hy, 2, 1);
          ctx.fillRect(hx, hy + 1, 8, 3);
          ctx.fillRect(hx + 1, hy + 4, 6, 1);
          ctx.fillRect(hx + 2, hy + 5, 4, 1);
          ctx.fillRect(hx + 3, hy + 6, 2, 1);
          // Crisp white shine speck
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(hx + 1, hy + 1, 1, 1);
        } else if (quarters === 3) {
          // 3/4 heart: full left half + lower right quadrant
          ctx.fillRect(hx + 1, hy, 2, 1);
          ctx.fillRect(hx, hy + 1, 4, 3);
          ctx.fillRect(hx + 1, hy + 4, 6, 1);
          ctx.fillRect(hx + 4, hy + 3, 4, 1);
          ctx.fillRect(hx + 2, hy + 5, 4, 1);
          ctx.fillRect(hx + 3, hy + 6, 2, 1);
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(hx + 1, hy + 1, 1, 1);
        } else if (quarters === 2) {
          // 2/4 (half) heart: left half filled
          ctx.fillRect(hx + 1, hy, 2, 1);
          ctx.fillRect(hx, hy + 1, 4, 3);
          ctx.fillRect(hx + 1, hy + 4, 3, 1);
          ctx.fillRect(hx + 2, hy + 5, 2, 1);
          ctx.fillRect(hx + 3, hy + 6, 1, 1);
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(hx + 1, hy + 1, 1, 1);
        } else {
          // 1/4 heart: bottom-left quarter filled
          ctx.fillRect(hx, hy + 3, 4, 1);
          ctx.fillRect(hx + 1, hy + 4, 3, 1);
          ctx.fillRect(hx + 2, hy + 5, 2, 1);
          ctx.fillRect(hx + 3, hy + 6, 1, 1);
        }
      };

      const maxVisibleHearts = Math.min(hearts.totalHearts, 30);
      for (let i = 0; i < maxVisibleHearts; i++) {
        const hX = heartStartX + (i % heartsPerRow) * hPitchX;
        const hY = heartStartY + Math.floor(i / heartsPerRow) * hPitchY;
        const quarters =
          i < hearts.fullHearts ? 4 : i === hearts.fullHearts ? hearts.quarterRemainder : 0;
        drawQuarterHeart(hX, hY, quarters);
      }
      } // end !hideHud

      // Render Game Over Overlay when HP reaches 0
      if (bejsonEngine.isGameOver) {
        ctx.fillStyle = 'rgba(0, 0, 0, 0.82)';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        ctx.fillStyle = '#DE2626';
        ctx.font = 'bold 24px monospace';
        ctx.textAlign = 'center';
        ctx.fillText('GAME OVER', canvas.width / 2, canvas.height / 2 - 14);
        ctx.fillStyle = '#FFFFFF';
        ctx.font = '12px monospace';
        ctx.fillText('PRESS START OR SELECT -> FULL HEAL TO RESPAWN', canvas.width / 2, canvas.height / 2 + 16);
        ctx.textAlign = 'left';
      }

      // Active BEJSON Quest Objective Bar (Scoped to current domain — Debug Trial shows only in Debug Chamber)
      const trackedQuest = bejsonEngine.worldState.getTrackedQuestSummary(bejsonEngine.currentLevelSlug);
      if (trackedQuest && bejsonEngine.currentLevelSlug === 'debug_chamber' && !bejsonEngine.cutsceneVM.isCutsceneActive() && !bejsonEngine.isGameOver) {
        const qText = trackedQuest.status === 'COMPLETED'
          ? `★ ${trackedQuest.title.toUpperCase()} [COMPLETE]`
          : `◆ ${trackedQuest.stageTitle.toUpperCase()} (${trackedQuest.stageNum}/${trackedQuest.stageTotal})`;
        ctx.fillStyle = 'rgba(0, 0, 0, 0.86)';
        ctx.fillRect(8, cH - 46, Math.min(cW - 16, 290), 16);
        ctx.strokeStyle = trackedQuest.status === 'COMPLETED' ? '#34d399' : '#DE2626';
        ctx.lineWidth = 1;
        ctx.strokeRect(8, cH - 46, Math.min(cW - 16, 290), 16);
        ctx.fillStyle = trackedQuest.status === 'COMPLETED' ? '#34d399' : '#ffffff';
        ctx.font = 'bold 8px monospace';
        ctx.fillText(qText, 14, cH - 35);
      }

      // Live Cutscene VM Timing Telemetry Strip (Debug Chamber Only)
      const csTelem = bejsonEngine.currentLevelSlug === 'debug_chamber' ? bejsonEngine.cutsceneVM.getDebugTelemetry() : null;
      if (csTelem) {
        ctx.fillStyle = 'rgba(0, 0, 0, 0.88)';
        ctx.fillRect(8, 42, cW - 16, 15);
        ctx.strokeStyle = '#DE2626';
        ctx.lineWidth = 1;
        ctx.strokeRect(8, 42, cW - 16, 15);
        ctx.fillStyle = '#fde047';
        ctx.font = 'bold 8px monospace';
        ctx.fillText(
          `VM ${csTelem.speed}x · F:${csTelem.elapsedFrames} · PC:${csTelem.pc}/${csTelem.totalOps} · ${csTelem.activeOp} · WAIT:${csTelem.waitingMode}`,
          13,
          52
        );
      }

      // Render SNES-Style Cutscene PPU Layer (MOSAIC $2106, CGADSUB Color Math, HDMA Wave, INIDISP Fade, Iris Wipe, Letterbox & Banner)
      bejsonEngine.cutsceneVM.renderPPUOverlay(ctx, canvas.width, canvas.height);

      // Render Screen Effects (Flash, Fade, Letterboxing overlays)
      screenEffects.renderCanvasOverlay(ctx, canvas.width, canvas.height);

      animId = requestAnimationFrame(gameLoop);
    };

    gameLoop();

    return () => {
      cancelAnimationFrame(animId);
    };
  }, [syncEnemiesForLevel, onTriggerDialogue, executeSwordSlash, executeWhirlingBlade, handleItemPickup, buildCutsceneBridge, pushCombatPopup]);

  const hasDialogOpen = Boolean(schemaDialog || activeDialogue);

  return (
    <div className="relative w-full h-full bg-zinc-950 flex flex-col items-center justify-center p-2 overflow-y-auto">
      {/* HTML5 Pixel Canvas with Overlaid HUD - Maximized Viewport */}
      <div className="relative border-4 border-zinc-800 rounded-lg overflow-hidden shadow-[0_0_30px_rgba(222,38,38,0.4)] bg-black w-full max-w-[min(100%,62vh,36rem)] aspect-square flex items-center justify-center max-h-[62vh]">
        <canvas
          ref={canvasRef}
          width={448}
          height={448}
          className="w-full h-full image-rendering-pixelated cursor-crosshair"
        />

        {/* CRT Scanline Overlay */}
        {crtEnabled && (
          <div className="absolute inset-0 pointer-events-none bg-[linear-gradient(rgba(18,16,16,0)_50%,_rgba(0,0,0,0.25)_50%)] bg-[length:100%_4px]" />
        )}

        {/* Debug Domain Indicator Badge */}
        {isDebugMode && (
          <div className="absolute top-2 left-2 pointer-events-none bg-amber-500/20 border border-amber-500/60 text-amber-300 text-[9px] font-mono font-bold px-2 py-0.5 rounded shadow-lg backdrop-blur-sm flex items-center gap-1.5 z-20">
            <span className="w-1.5 h-1.5 rounded-full bg-amber-400 animate-pulse" />
            DEBUG DOMAIN
          </div>
        )}

        {/* Cutscene Fast-Forward (1x/2x/4x) & Skip Controls */}
        {activeCutsceneSkip?.skippable && (
          <div className="absolute top-2 right-2 z-30 flex items-center gap-1">
            <button
              onClick={() => {
                const next = bejsonEngine.cutsceneVM.cyclePlaybackSpeed();
                setCutsceneSpeed(next);
                soundEngine.playTextBeepSFX();
              }}
              className="px-2 py-1 bg-black/90 hover:bg-zinc-800 text-white text-[9px] font-mono font-bold uppercase border border-white/40 rounded cursor-pointer transition-colors"
              title="Fast-Forward Cutscene Speed"
            >
              {cutsceneSpeed}x ⏩
            </button>
            <button
              onClick={() => {
                bejsonEngine.cutsceneVM.skipActiveCutscene(
                  bejsonEngine.worldState,
                  bejsonEngine.dialogEngine,
                  buildCutsceneBridge()
                );
                soundEngine.playChimeSFX();
              }}
              className="px-2 py-1 bg-black/90 hover:bg-[#DE2626] text-white text-[9px] font-mono font-bold uppercase border border-[#DE2626] rounded cursor-pointer transition-colors"
            >
              SKIP ⏭
            </button>
          </div>
        )}
      </div>

      {/* Retro Gamepad Deck + Input-Overlaying Dialogue Box (Matched Width to Canvas, Centered!) */}
      <div className="relative w-full max-w-[min(100%,62vh,36rem)] mx-auto">
        <GamepadDeck
          onJoystickMove={handleJoystickMove}
          onButtonPressA={executeInteract}
          onButtonPressB={() => executeSwordSlash('NORMAL')}
          onButtonDownB={() => {
            keysRef.current['b'] = true;
            executeSwordSlash('NORMAL');
          }}
          onButtonUpB={() => {
            keysRef.current['b'] = false;
          }}
          onButtonPressY={executeYItem}
          onButtonPressX={onOpenWorldMap}
          onStartPress={onOpenInventory}
          onSelectPress={onOpenSettings}
        />

        {hasDialogOpen && (
          <div className="absolute inset-x-0 top-2 bottom-1 z-40">
            <DialogueOverlay
              event={activeDialogue}
              dialogSnapshot={schemaDialog}
              onAdvanceDialog={onAdvanceDialog}
              onSelectChoice={onSelectChoice}
              onClose={() => onCloseDialogue?.()}
            />
          </div>
        )}
      </div>
    </div>
  );
};
