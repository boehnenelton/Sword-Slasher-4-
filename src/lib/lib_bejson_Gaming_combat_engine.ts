/**
 * Library:         lib_bejson_Gaming_combat_engine.ts
 * Family:          Gaming
 * Module Purpose:  100% BEJSON-Driven Sword Slasher 2 Combat Formula, Equipment Registry & Quarter-Heart Engine
 * Architecture:    BEJSON 105 / 105a O(1) Field Map Cache evaluation over items, actor_stats & weapons_combat_registry
 * Version:         1.0.0
 * Release_Version: 300
 * Date:            2026-12-08
 * Author:          Elton Boehnen · boehnenelton2024@gmail.com · boehnenelton2024.pages.dev · github.com/boehnenelton
 * Format_Creator:  Elton Boehnen
 * RELATIONAL_ID:   e8a9c421-3f7b-4d19-9c24-7b1e6f03d518
 */

import { bejsonCore, BejsonDocument } from './lib_bejson_Gaming_core_adapter';

export type CombatAffinity = 'DARK' | 'HOLY' | 'NEUTRAL';
export type ChargeAttackMode = 'NORMAL' | 'HELD_2S' | 'SPIN';
export type EquipmentTier = 'COMMON' | 'UNCOMMON' | 'RARE' | 'LEGENDARY' | 'SYSTEM';

export interface SwordCombatSpec {
  slug: string;
  displayName: string;
  tier: EquipmentTier;
  sortOrder: number;
  isDefaultStart: boolean;
  attackBonus: number;
  swingCadenceMs: number;
  reachPx: number;
  affinity: CombatAffinity;
  colorHex: string;
  description: string;
  notes: string;
}

export interface TunicCombatSpec {
  slug: string;
  displayName: string;
  tier: EquipmentTier;
  sortOrder: number;
  isDefaultStart: boolean;
  defenseBonus: number;
  affinity: CombatAffinity;
  colorHex: string;
  description: string;
  notes: string;
}

export interface ShieldCombatSpec {
  slug: string;
  displayName: string;
  tier: EquipmentTier;
  sortOrder: number;
  isDefaultStart: boolean;
  blockAbsorptionPct: number;
  knockbackResistPct: number;
  affinity: CombatAffinity;
  colorHex: string;
  description: string;
  notes: string;
}

export interface ActorCombatStats {
  archetypeSlug: string;
  displayRoleTitle: string;
  maxHp: number;
  baseAttack: number;
  baseDefense: number;
  affinity: CombatAffinity;
}

export interface CombatRulesSnapshot {
  hpPerHeart: number;
  heartContainerIncrementHp: number;
  defaultMaxHp: number;
  minUnblockedDamage: number;
  affinityAdvantageMult: number;
  affinityNeutralMult: number;
  chargeNormalMult: number;
  charge2sMult: number;
  charge2sHoldFrames: number;
  chargeSpinMult: number;
  perfectBlockAbsorption: number;
  perfectBlockWindowMs: number;
  perfectBlockStaggerChance: number;
  perfectBlockStaggerFrames: number;
  actorAffinities: Record<string, CombatAffinity>;
}

export interface CombatHitInput {
  attackerBaseAttack: number;
  swordBonus?: number;
  attackerAffinity: CombatAffinity;
  defenderAffinity: CombatAffinity;
  chargeMode?: ChargeAttackMode;
  targetBaseDefense: number;
  tunicDefense?: number;
  shieldBlocking?: boolean;
  shieldAbsorptionPct?: number;
  isPerfectBlock?: boolean;
  /** Optional deterministic [0..1) roll for unit verification of stagger proc */
  staggerRoll?: number;
}

export interface CombatHitResult {
  rawDamage: number;
  blockedDamage: number;
  finalDamage: number;
  heartsLost: number;
  affinityMult: number;
  chargeMult: number;
  effectiveAbsorption: number;
  isPerfectBlock: boolean;
  wasBlocked: boolean;
  didStagger: boolean;
  staggerFrames: number;
}

export interface HeartBreakdown {
  hp: number;
  maxHp: number;
  hpPerHeart: number;
  totalHearts: number;
  fullHearts: number;
  /** 0, 1 (¼), 2 (½), or 3 (¾) */
  quarterRemainder: number;
  exactHearts: number;
}

export class BejsonCombatEngine {
  private swords: Map<string, SwordCombatSpec> = new Map();
  private tunics: Map<string, TunicCombatSpec> = new Map();
  private shields: Map<string, ShieldCombatSpec> = new Map();
  private actorStats: Map<string, ActorCombatStats> = new Map();
  private loaded: boolean = false;

  private rules: CombatRulesSnapshot = {
    hpPerHeart: 4,
    heartContainerIncrementHp: 4,
    defaultMaxHp: 120,
    minUnblockedDamage: 1,
    affinityAdvantageMult: 1.3,
    affinityNeutralMult: 1.0,
    chargeNormalMult: 1.0,
    charge2sMult: 1.4,
    charge2sHoldFrames: 120,
    chargeSpinMult: 1.8,
    perfectBlockAbsorption: 1.0,
    perfectBlockWindowMs: 180,
    perfectBlockStaggerChance: 0.3,
    perfectBlockStaggerFrames: 45,
    actorAffinities: {
      player: 'DARK',
      ganon: 'DARK',
      slime: 'NEUTRAL',
      guard: 'HOLY',
      zelda: 'HOLY',
      villager: 'NEUTRAL'
    }
  };

  public isLoaded(): boolean {
    return this.loaded;
  }

  /**
   * Hydrate all swords, tunics, shields, actor base stats, and formula constants
   * strictly from BEJSON 105 / 105a documents via O(1) Field Map Cache.
   */
  public loadFromDocuments(
    registryDoc?: BejsonDocument,
    itemsDoc?: BejsonDocument,
    actorStatsDoc?: BejsonDocument
  ): void {
    this.swords.clear();
    this.tunics.clear();
    this.shields.clear();
    this.actorStats.clear();

    // Index items.105.bejson by item_slug_code using O(1) field lookup
    const itemsBySlug = new Map<
      string,
      {
        displayName: string;
        attackBonus: number;
        defenseBonus: number;
        colorHex: string;
        description: string;
        tier: EquipmentTier;
      }
    >();

    if (itemsDoc && Array.isArray(itemsDoc.Values)) {
      bejsonCore.buildFieldMapCache('items', itemsDoc.Fields);
      for (const row of itemsDoc.Values) {
        const slug = String(bejsonCore.getFieldValue('items', row, 'item_slug_code') || '').trim();
        if (!slug) continue;
        itemsBySlug.set(slug, {
          displayName: String(bejsonCore.getFieldValue('items', row, 'item_display_name') || slug).trim(),
          attackBonus: Number(bejsonCore.getFieldValue('items', row, 'item_attack_bonus_metric') || 0),
          defenseBonus: Number(bejsonCore.getFieldValue('items', row, 'item_defense_bonus_metric') || 0),
          colorHex: String(bejsonCore.getFieldValue('items', row, 'item_color_badge_hex') || '#FFFFFF').trim(),
          description: String(bejsonCore.getFieldValue('items', row, 'item_description_text') || '').trim(),
          tier: (String(bejsonCore.getFieldValue('items', row, 'item_rarity_tier_type') || 'COMMON').trim() as EquipmentTier)
        });
      }
    }

    // Parse weapons_combat_registry.105a.bejson
    if (registryDoc && Array.isArray(registryDoc.Values)) {
      bejsonCore.buildFieldMapCache('weapons_combat_registry', registryDoc.Fields);

      // First pass: load COMBAT_RULES so actor affinities are populated
      for (const row of registryDoc.Values) {
        const eqClass = String(bejsonCore.getFieldValue('weapons_combat_registry', row, 'wcr_equipment_class_type') || '').trim();
        if (eqClass !== 'COMBAT_RULES') continue;
        const rawJson = String(bejsonCore.getFieldValue('weapons_combat_registry', row, 'wcr_rules_config_json') || '{}').trim();
        try {
          const parsed = JSON.parse(rawJson);
          this.rules = {
            hpPerHeart: Number(parsed.hp_per_heart ?? 4),
            heartContainerIncrementHp: Number(parsed.heart_container_increment_hp ?? 4),
            defaultMaxHp: Number(parsed.default_max_hp ?? 120),
            minUnblockedDamage: Number(parsed.min_unblocked_damage ?? 1),
            affinityAdvantageMult: Number(parsed.affinity_advantage_mult ?? 1.3),
            affinityNeutralMult: Number(parsed.affinity_neutral_mult ?? 1.0),
            chargeNormalMult: Number(parsed.charge_normal_mult ?? 1.0),
            charge2sMult: Number(parsed.charge_2s_mult ?? 1.4),
            charge2sHoldFrames: Number(parsed.charge_2s_hold_frames ?? 120),
            chargeSpinMult: Number(parsed.charge_spin_mult ?? 1.8),
            perfectBlockAbsorption: Number(parsed.perfect_block_absorption ?? 1.0),
            perfectBlockWindowMs: Number(parsed.perfect_block_window_ms ?? 180),
            perfectBlockStaggerChance: Number(parsed.perfect_block_stagger_chance ?? 0.3),
            perfectBlockStaggerFrames: Number(parsed.perfect_block_stagger_frames ?? 45),
            actorAffinities: parsed.actor_affinities || this.rules.actorAffinities
          };
        } catch (err) {
          console.warn('[CombatEngine] Failed parsing wcr_rules_config_json:', err);
        }
      }

      // Second pass: register SWORD, TUNIC, and SHIELD equipment specs joined with items.105.bejson
      for (const row of registryDoc.Values) {
        const eqClass = String(bejsonCore.getFieldValue('weapons_combat_registry', row, 'wcr_equipment_class_type') || '').trim();
        const slug = String(bejsonCore.getFieldValue('weapons_combat_registry', row, 'wcr_item_slug_code') || '').trim();
        if (!slug || eqClass === 'COMBAT_RULES') continue;

        const itemMeta = itemsBySlug.get(slug);
        const tier = (String(bejsonCore.getFieldValue('weapons_combat_registry', row, 'wcr_tier_rank_type') || itemMeta?.tier || 'COMMON').trim() as EquipmentTier);
        const sortOrder = Number(bejsonCore.getFieldValue('weapons_combat_registry', row, 'wcr_sort_order_index') || 0);
        const isDefaultStart = Boolean(bejsonCore.getFieldValue('weapons_combat_registry', row, 'wcr_is_default_start_flag'));
        const affinity = (String(bejsonCore.getFieldValue('weapons_combat_registry', row, 'wcr_affinity_element_type') || 'NEUTRAL').trim() as CombatAffinity);
        const notes = String(bejsonCore.getFieldValue('weapons_combat_registry', row, 'wcr_notes_text') || '').trim();

        if (eqClass === 'SWORD') {
          this.swords.set(slug, {
            slug,
            displayName: itemMeta?.displayName || slug,
            tier,
            sortOrder,
            isDefaultStart,
            attackBonus: itemMeta?.attackBonus ?? 0,
            swingCadenceMs: Number(bejsonCore.getFieldValue('weapons_combat_registry', row, 'wcr_swing_cadence_ms') || 320),
            reachPx: Number(bejsonCore.getFieldValue('weapons_combat_registry', row, 'wcr_reach_px') || 22),
            affinity,
            colorHex: itemMeta?.colorHex || '#FFFFFF',
            description: itemMeta?.description || notes,
            notes
          });
        } else if (eqClass === 'TUNIC') {
          this.tunics.set(slug, {
            slug,
            displayName: itemMeta?.displayName || slug,
            tier,
            sortOrder,
            isDefaultStart,
            defenseBonus: itemMeta?.defenseBonus ?? 0,
            affinity,
            colorHex: itemMeta?.colorHex || '#111111',
            description: itemMeta?.description || notes,
            notes
          });
        } else if (eqClass === 'SHIELD') {
          this.shields.set(slug, {
            slug,
            displayName: itemMeta?.displayName || slug,
            tier,
            sortOrder,
            isDefaultStart,
            blockAbsorptionPct: Number(bejsonCore.getFieldValue('weapons_combat_registry', row, 'block_absorption_pct') || 0),
            knockbackResistPct: Number(bejsonCore.getFieldValue('weapons_combat_registry', row, 'wcr_knockback_resist_pct') || 0),
            affinity,
            colorHex: itemMeta?.colorHex || '#52525b',
            description: itemMeta?.description || notes,
            notes
          });
        }
      }
    }

    // Parse actor_stats.105.bejson via O(1) Field Map Cache
    if (actorStatsDoc && Array.isArray(actorStatsDoc.Values)) {
      bejsonCore.buildFieldMapCache('actor_stats', actorStatsDoc.Fields);
      for (const row of actorStatsDoc.Values) {
        const slug = String(bejsonCore.getFieldValue('actor_stats', row, 'stat_archetype_slug_code') || '').trim();
        if (!slug) continue;
        this.actorStats.set(slug, {
          archetypeSlug: slug,
          displayRoleTitle: String(bejsonCore.getFieldValue('actor_stats', row, 'stat_display_role_title') || slug).trim(),
          maxHp: Number(bejsonCore.getFieldValue('actor_stats', row, 'stat_max_health_points_count') || 100),
          baseAttack: Number(bejsonCore.getFieldValue('actor_stats', row, 'stat_base_attack_power_metric') || 10),
          baseDefense: Number(bejsonCore.getFieldValue('actor_stats', row, 'stat_base_defense_rating_metric') || 0),
          affinity: this.rules.actorAffinities[slug] || 'NEUTRAL'
        });
      }
    }

    this.loaded = true;
  }

  public getRules(): CombatRulesSnapshot {
    return this.rules;
  }

  public getAllSwords(): SwordCombatSpec[] {
    return Array.from(this.swords.values()).sort((a, b) => a.sortOrder - b.sortOrder);
  }

  public getAllTunics(): TunicCombatSpec[] {
    return Array.from(this.tunics.values()).sort((a, b) => a.sortOrder - b.sortOrder);
  }

  public getAllShields(): ShieldCombatSpec[] {
    return Array.from(this.shields.values()).sort((a, b) => a.sortOrder - b.sortOrder);
  }

  public getDefaultSwordSlug(): string {
    const def = this.getAllSwords().find(s => s.isDefaultStart);
    return def?.slug || 'shadow_short_sword';
  }

  public getDefaultTunicSlug(): string {
    const def = this.getAllTunics().find(t => t.isDefaultStart);
    return def?.slug || 'shadow_tunic';
  }

  public getDefaultShieldSlug(): string {
    const def = this.getAllShields().find(s => s.isDefaultStart);
    return def?.slug || 'shadow_shield';
  }

  public getSwordSpec(slug: string): SwordCombatSpec | undefined {
    return this.swords.get(slug) || this.swords.get(this.getDefaultSwordSlug());
  }

  public getTunicSpec(slug: string): TunicCombatSpec | undefined {
    return this.tunics.get(slug) || this.tunics.get(this.getDefaultTunicSlug());
  }

  public getShieldSpec(slug: string): ShieldCombatSpec | undefined {
    return this.shields.get(slug) || this.shields.get(this.getDefaultShieldSlug());
  }

  public getActorStats(archetypeSlug: string): ActorCombatStats | undefined {
    return this.actorStats.get(archetypeSlug);
  }

  public getAffinityMultiplier(attacker: CombatAffinity, defender: CombatAffinity): number {
    if ((attacker === 'DARK' && defender === 'HOLY') || (attacker === 'HOLY' && defender === 'DARK')) {
      return this.rules.affinityAdvantageMult;
    }
    return this.rules.affinityNeutralMult;
  }

  public getChargeMultiplier(mode: ChargeAttackMode): number {
    if (mode === 'SPIN') return this.rules.chargeSpinMult;
    if (mode === 'HELD_2S') return this.rules.charge2sMult;
    return this.rules.chargeNormalMult;
  }

  /**
   * Core Sword Slasher 2 Combat Formula (pure BEJSON-driven):
   *   Raw = (BaseAttack + SwordBonus) × AffinityMult × ChargeMult
   *   Blocked = Raw × (1 − ShieldAbsorption)
   *   FinalDamage = (effectiveAbsorption >= 1.0) ? 0 : max(1, round(Blocked − (TargetDefense + TunicDefense)))
   *   HeartsLost = FinalDamage / hpPerHeart
   */
  public calculateCombatHit(input: CombatHitInput): CombatHitResult {
    const swordBonus = input.swordBonus ?? 0;
    const tunicDefense = input.tunicDefense ?? 0;
    const chargeMode = input.chargeMode ?? 'NORMAL';

    const affinityMult = this.getAffinityMultiplier(input.attackerAffinity, input.defenderAffinity);
    const chargeMult = this.getChargeMultiplier(chargeMode);

    const rawDamage = (input.attackerBaseAttack + swordBonus) * affinityMult * chargeMult;

    const isPerfectBlock = Boolean(input.isPerfectBlock);
    const wasBlocked = Boolean(input.shieldBlocking || isPerfectBlock);
    const rawAbsorption = isPerfectBlock
      ? this.rules.perfectBlockAbsorption
      : wasBlocked
      ? Math.max(0, Math.min(1, input.shieldAbsorptionPct ?? 0))
      : 0;

    const blockedDamage = rawDamage * (1 - rawAbsorption);

    let finalDamage = 0;
    if (rawAbsorption >= 1.0) {
      finalDamage = 0;
    } else {
      const reduced = blockedDamage - (input.targetBaseDefense + tunicDefense);
      finalDamage = Math.max(this.rules.minUnblockedDamage, Math.round(reduced));
    }

    const hpPerHeart = Math.max(1, this.rules.hpPerHeart);
    const heartsLost = finalDamage / hpPerHeart;

    let didStagger = false;
    if (isPerfectBlock) {
      const roll = typeof input.staggerRoll === 'number' ? input.staggerRoll : Math.random();
      didStagger = roll < this.rules.perfectBlockStaggerChance;
    }

    return {
      rawDamage,
      blockedDamage,
      finalDamage,
      heartsLost,
      affinityMult,
      chargeMult,
      effectiveAbsorption: rawAbsorption,
      isPerfectBlock,
      wasBlocked,
      didStagger,
      staggerFrames: didStagger ? this.rules.perfectBlockStaggerFrames : 0
    };
  }

  /**
   * Convert swing cadence (ms) to 60 FPS cooldown frames.
   */
  public getSwingCooldownFrames(swordSlug: string): number {
    const spec = this.getSwordSpec(swordSlug);
    const ms = spec?.swingCadenceMs ?? 260;
    return Math.max(8, Math.round((ms / 1000) * 60));
  }

  /**
   * Convert perfect block window (ms) to 60 FPS frames.
   */
  public getPerfectBlockWindowFrames(): number {
    return Math.max(4, Math.round((this.rules.perfectBlockWindowMs / 1000) * 60));
  }

  /**
   * Heart Translation Rules (1 Heart = 4 HP; fractional ¼, ½, ¾ hearts supported).
   */
  public hpToHeartBreakdown(hp: number, maxHp: number): HeartBreakdown {
    const hpPerHeart = Math.max(1, this.rules.hpPerHeart);
    const clampedHp = Math.max(0, Math.min(maxHp, hp));
    const totalHearts = Math.ceil(maxHp / hpPerHeart);
    const fullHearts = Math.floor(clampedHp / hpPerHeart);
    const quarterRemainder = Math.floor(((clampedHp % hpPerHeart) / hpPerHeart) * 4);
    return {
      hp: clampedHp,
      maxHp,
      hpPerHeart,
      totalHearts,
      fullHearts,
      quarterRemainder,
      exactHearts: clampedHp / hpPerHeart
    };
  }
}

export const combatEngine = new BejsonCombatEngine();
