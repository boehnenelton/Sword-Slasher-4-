/**
 * Library:         lib_bejson_Gaming_shadow_engine.ts
 * Family:          Gaming
 * Module Purpose:  Shadow Engine 105 Feature Parity & Sub Screen State Manager
 * Architecture:    BEJSON 105 Shadow Engine Sub-Screen & Item Selection Specification
 * Version:         200105
 * Release_Version: 300
 * Date:            2026-10-25
 * Author:          Elton Boehnen · boehnenelton2024@gmail.com · boehnenelton2024.pages.dev · github.com/boehnenelton
 * Format_Creator:  Elton Boehnen
 * RELATIONAL_ID:   fbb31187-7f51-4d63-85fe-320b9c179a56
 */

import { combatEngine } from './lib_bejson_Gaming_combat_engine';

export interface ShadowItemState {
  id: string;
  name: string;
  icon: string;
  category: 'Y_ITEM' | 'EQUIPMENT' | 'DUNGEON_KEY' | 'PENDANT';
  ammo?: number;
  maxAmmo?: number;
  unlocked: boolean;
  description: string;
}

export class ShadowEngineState {
  public rupees: number = 250;
  public maxRupees: number = 999;
  public bombs: number = 10;
  public maxBombs: number = 10;
  public arrows: number = 30;
  public maxArrows: number = 30;
  public smallKeys: number = 2;
  public heartPieces: number = 3;
  public activeYItemSlug: string = '';
  public doActionName: string = 'LIFT · TALK · PULL · DASH';

  // Combat Loadout State (Lowest-Tier Starting Defaults driven by BEJSON weapons_combat_registry)
  public equippedSwordSlug: string = 'shadow_short_sword';
  public equippedTunicSlug: string = 'shadow_tunic';
  public equippedShieldSlug: string = 'shadow_shield';
  public unlockedSwords: Set<string> = new Set(['shadow_short_sword']);
  public unlockedTunics: Set<string> = new Set(['shadow_tunic']);
  public unlockedShields: Set<string> = new Set(['shadow_shield']);

  public yItems: ShadowItemState[] = [
    { id: 'shadow_boomerang', name: 'Shadow Boomerang', icon: '🪃', category: 'Y_ITEM', unlocked: false, description: 'Homing boomerang — open the Boomerang Chest in NW Debug Arena to unlock.' },
    { id: 'shadow_crossbow', name: 'Shadow Crossbow', icon: '🎯', category: 'Y_ITEM', ammo: 30, maxAmmo: 30, unlocked: false, description: 'Heavy piercing crossbow — open the Crossbow Chest in NW Debug Arena to unlock.' },
    { id: 'dark_bow', name: 'Dark Bow & Arrows', icon: '🏹', category: 'Y_ITEM', ammo: 30, maxAmmo: 30, unlocked: false, description: 'Shadow piercing bow — claim from the Bow Pedestal in NW Debug Arena to unlock.' }
  ];

  private listeners: Set<() => void> = new Set();

  public subscribe(fn: () => void): () => void {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  public notify() {
    this.listeners.forEach(fn => fn());
  }

  public syncDefaultsFromCombatEngine(): void {
    if (!combatEngine.isLoaded()) return;
    const defSword = combatEngine.getDefaultSwordSlug();
    const defTunic = combatEngine.getDefaultTunicSlug();
    const defShield = combatEngine.getDefaultShieldSlug();
    this.unlockedSwords.add(defSword);
    this.unlockedTunics.add(defTunic);
    this.unlockedShields.add(defShield);
    if (!combatEngine.getSwordSpec(this.equippedSwordSlug)) this.equippedSwordSlug = defSword;
    if (!combatEngine.getTunicSpec(this.equippedTunicSlug)) this.equippedTunicSlug = defTunic;
    if (!combatEngine.getShieldSpec(this.equippedShieldSlug)) this.equippedShieldSlug = defShield;
    this.notify();
  }

  public isSwordUnlocked(slug: string): boolean {
    return this.unlockedSwords.has(slug);
  }

  public unlockSword(slug: string, autoEquip: boolean = true): boolean {
    if (!combatEngine.getSwordSpec(slug)) return false;
    this.unlockedSwords.add(slug);
    if (autoEquip) this.equippedSwordSlug = slug;
    this.notify();
    return true;
  }

  public equipSword(slug: string): boolean {
    if (!this.unlockedSwords.has(slug)) return false;
    this.equippedSwordSlug = slug;
    this.notify();
    return true;
  }

  public isTunicUnlocked(slug: string): boolean {
    return this.unlockedTunics.has(slug);
  }

  public unlockTunic(slug: string, autoEquip: boolean = true): boolean {
    if (!combatEngine.getTunicSpec(slug)) return false;
    this.unlockedTunics.add(slug);
    if (autoEquip) this.equippedTunicSlug = slug;
    this.notify();
    return true;
  }

  public equipTunic(slug: string): boolean {
    if (!this.unlockedTunics.has(slug)) return false;
    this.equippedTunicSlug = slug;
    this.notify();
    return true;
  }

  public isShieldUnlocked(slug: string): boolean {
    return this.unlockedShields.has(slug);
  }

  public unlockShield(slug: string, autoEquip: boolean = true): boolean {
    if (!combatEngine.getShieldSpec(slug)) return false;
    this.unlockedShields.add(slug);
    if (autoEquip) this.equippedShieldSlug = slug;
    this.notify();
    return true;
  }

  public equipShield(slug: string): boolean {
    if (!this.unlockedShields.has(slug)) return false;
    this.equippedShieldSlug = slug;
    this.notify();
    return true;
  }

  public unlockAllCombatGear(): void {
    combatEngine.getAllSwords().forEach(s => this.unlockedSwords.add(s.slug));
    combatEngine.getAllTunics().forEach(t => this.unlockedTunics.add(t.slug));
    combatEngine.getAllShields().forEach(sh => this.unlockedShields.add(sh.slug));
    this.notify();
  }

  public resetEquipmentToDefaults(): void {
    const defSword = combatEngine.getDefaultSwordSlug();
    const defTunic = combatEngine.getDefaultTunicSlug();
    const defShield = combatEngine.getDefaultShieldSlug();
    this.unlockedSwords = new Set([defSword]);
    this.unlockedTunics = new Set([defTunic]);
    this.unlockedShields = new Set([defShield]);
    this.equippedSwordSlug = defSword;
    this.equippedTunicSlug = defTunic;
    this.equippedShieldSlug = defShield;
    this.notify();
  }

  public isYItemUnlocked(slug: string): boolean {
    const item = this.yItems.find(i => i.id === slug);
    return Boolean(item && item.unlocked);
  }

  public unlockYItem(slug: string, autoEquip: boolean = true): ShadowItemState | undefined {
    const item = this.yItems.find(i => i.id === slug);
    if (!item) return undefined;
    item.unlocked = true;
    if (typeof item.maxAmmo === 'number' && (item.ammo ?? 0) <= 0) {
      item.ammo = item.maxAmmo;
    }
    if (autoEquip || !this.activeYItemSlug) {
      this.activeYItemSlug = item.id;
    }
    this.notify();
    return item;
  }

  public resetUnlockedYItems() {
    this.yItems.forEach(item => {
      item.unlocked = false;
      if (typeof item.maxAmmo === 'number') item.ammo = item.maxAmmo;
    });
    this.activeYItemSlug = '';
    this.resetEquipmentToDefaults();
  }

  public setSelectedYItem(slug: string) {
    const item = this.yItems.find(i => i.id === slug && i.unlocked);
    if (item) {
      this.activeYItemSlug = item.id;
      this.notify();
    }
  }

  public getActiveYItem(): ShadowItemState | undefined {
    if (!this.activeYItemSlug) return undefined;
    const item = this.yItems.find(i => i.id === this.activeYItemSlug);
    return item && item.unlocked ? item : undefined;
  }

  public refillAll() {
    this.rupees = Math.max(this.rupees, 250);
    this.bombs = this.maxBombs;
    this.arrows = this.maxArrows;
    this.smallKeys = Math.max(this.smallKeys, 2);
    this.yItems.forEach(item => {
      item.unlocked = true;
      if (typeof item.maxAmmo === 'number') item.ammo = item.maxAmmo;
    });
    if (!this.activeYItemSlug && this.yItems.length > 0) {
      this.activeYItemSlug = this.yItems[0].id;
    }
    this.unlockAllCombatGear();
  }
}

export const shadowEngine = new ShadowEngineState();
