/**
 * Library:         bejsonEngine.ts
 * Module Purpose:  BEJSON 105 Simulation Engine Core & Gaming Family Integrator
 * Author:          Elton Boehnen · boehnenelton2024@gmail.com
 * Relational_ID:   105a0001-2026-1025-9999-000000000106
 * Version:         300100
 */

import { bejsonCore, BejsonDocument } from '../lib/lib_bejson_Gaming_core_adapter';
import { bejsonGaming, GamingLevelRecord, GamingActorRecord, GamingItemRecord, GamingPortalRecord } from '../lib/lib_bejson_Gaming_engine';
import { WorldStateManager, ConditionEvalContext } from '../lib/lib_bejson_Gaming_world_state';
import { BejsonDialogEngine } from '../lib/lib_bejson_Gaming_dialog_engine';
import { CutsceneDirectorVM } from '../lib/lib_bejson_Gaming_cutscene_vm';
import { combatEngine } from '../lib/lib_bejson_Gaming_combat_engine';
import { shadowEngine } from '../lib/lib_bejson_Gaming_shadow_engine';

export interface GameEventData {
  uuid: string;
  triggerType: string;
  slug: string;
  lvlUuid?: string;
  x?: number;
  y?: number;
  opcodes: { op: string; speaker?: string; text?: string; sound?: string; item_uuid?: string; objective?: string; message?: string }[];
}

export class Bejson105Engine {
  private loaded: boolean = false;

  // Schema-Driven Narrative, Quest, World State, Dialog & Cutscene VM Subsystems
  public readonly worldState: WorldStateManager = new WorldStateManager();
  public readonly dialogEngine: BejsonDialogEngine = new BejsonDialogEngine();
  public readonly cutsceneVM: CutsceneDirectorVM = new CutsceneDirectorVM();

  // Active Runtime State (Starts in Shadow Cave Home Base — Supertile 0x00)
  public currentLevelSlug: string = 'shadow_cave';
  public currentObjective: string = 'Shadow Cave (Home Base) — Step south to enter the 8x8 Overworld Grid';
  public playerHp: number = 120;
  public playerMaxHp: number = 120;
  public magicPoints: number = 100;
  public maxMagicPoints: number = 100;
  public playerX: number = 256;
  public playerY: number = 256;
  public playerFacing: 'UP' | 'DOWN' | 'LEFT' | 'RIGHT' = 'DOWN';
  public isOpeningWalkCompleted: boolean = false;
  public activeDialogue: { speaker: string; text: string }[] | null = null;
  public activeDialogueIdx: number = 0;
  public isGameOver: boolean = false;
  public isGodMode: boolean = false;
  public isVictory: boolean = false;

  public fullHeal() {
    this.playerHp = this.playerMaxHp;
    this.magicPoints = this.maxMagicPoints;
    this.isGameOver = false;
  }

  public addHeartContainer() {
    const inc = combatEngine.getRules().heartContainerIncrementHp || 4;
    this.playerMaxHp += inc;
    this.playerHp = this.playerMaxHp;
    this.isGameOver = false;
  }

  public respawnPlayer() {
    this.fullHeal();
    if (this.currentLevelSlug === 'overworld_grid') {
      this.playerX = 1792;
      this.playerY = 1808;
    } else if (this.currentLevelSlug === 'debug_chamber') {
      this.playerX = 320;
      this.playerY = 320;
    } else {
      this.playerX = 256;
      this.playerY = 256;
    }
  }
  public victoryMessage: string = '';
  public playerInventory: GamingItemRecord[] = [];
  public telemetry = {
    fps: 60,
    physicsDuration: 0.8,
    renderDuration: 2.1,
    bodiesCount: 14,
    collisionsCount: 8
  };

  /**
   * Validate BEJSON 105 Document according to Era 105 Spec
   */
  public validateDocument(doc: BejsonDocument): { valid: boolean; errors: string[] } {
    return bejsonCore.validateDocument(doc);
  }

  /**
   * Bootstraps and registers all BEJSON 105 documents into the lib_bejson_Gaming_ engine
   */
  public async bootEngine(): Promise<boolean> {
    const filesToLoad = [
      { key: 'manifest', url: '/data/manifest/105a.mfdb.bejson' },
      { key: 'schema_registry', url: '/data/schemas/schema_registry.105a.bejson' },
      { key: 'biomes', url: '/data/biomes/biomes.105.bejson' },
      { key: 'levels', url: '/data/levels/levels.105.bejson' },
      { key: 'cave_chunk', url: '/data/chunks/cave_chunk_0_0.105.bejson' },
      { key: 'overworld_chunk_0_2', url: '/data/chunks/overworld_grid_chunk_0_2.105a.bejson' },
      { key: 'overworld_chunk_1_2', url: '/data/chunks/overworld_grid_chunk_1_2.105a.bejson' },
      { key: 'overworld_chunk_0_3', url: '/data/chunks/overworld_grid_chunk_0_3.105a.bejson' },
      { key: 'overworld_chunk_1_3', url: '/data/chunks/overworld_grid_chunk_1_3.105a.bejson' },
      { key: 'overworld_sw_sectors', url: '/data/chunks/overworld_sw_sectors.105a.bejson' },
      { key: 'actor_stats', url: '/data/actor_stats/actor_stats.105.bejson' },
      { key: 'actors', url: '/data/actors/actors.105.bejson' },
      { key: 'items', url: '/data/items/items.105.bejson' },
      { key: 'weapons_combat_registry', url: '/data/items/weapons_combat_registry.105a.bejson' },
      { key: 'objects', url: '/data/objects/objects.105.bejson' },
      { key: 'object_rules', url: '/data/object_rules/object_rules.105.bejson' },
      { key: 'portals', url: '/data/portals/portals.105.bejson' },
      { key: 'events', url: '/data/events/events.105.bejson' },
      { key: 'world_state', url: '/data/world_state/world_state.105a.bejson' },
      { key: 'quests', url: '/data/quests/quests.105a.bejson' },
      { key: 'dialogs', url: '/data/dialogs/dialogs.105a.bejson' },
      { key: 'cutscenes', url: '/data/cutscenes/cutscenes.105a.bejson' },
      { key: 'triggers', url: '/data/triggers/triggers.105a.bejson' },
      { key: 'sprites', url: '/data/sprites/sprites_manifest.105a.bejson' },
      { key: 'tiles', url: '/data/tiles/tiles_manifest.105a.bejson' },
      { key: 'audio', url: '/data/audio/audio_manifest.105a.bejson' },
      { key: 'runtime_physics', url: '/data/runtime_physics/physics_world.105.bejson' },
      { key: 'runtime_assets', url: '/data/runtime_assets/asset_cache.105a.bejson' },
      { key: 'runtime_events', url: '/data/runtime_events/event_bus_log.105.bejson' },
      { key: 'runtime_grid', url: '/data/runtime_grid/grid_cells.105.bejson' },
      { key: 'runtime_telemetry', url: '/data/runtime_telemetry/frame_telemetry.105.bejson' },
      { key: 'engine_config', url: '/config/engine_config/engine_config.105a.bejson' },
      { key: 'project_meta', url: '/config/project_meta/bejson_project.105a.bejson' }
    ];

    for (const f of filesToLoad) {
      try {
        const resp = await fetch(f.url);
        if (resp.ok) {
          const doc: BejsonDocument = await resp.json();
          bejsonGaming.registerDocument(f.key, doc);
        }
      } catch (err) {
        console.warn(`Failed to fetch BEJSON file ${f.url}:`, err);
      }
    }

    this.loaded = true;

    // Initialize Schema-Driven World State, Quests, Dialogs, Cutscenes & Conditional Triggers
    this.worldState.loadFromDocuments(
      bejsonGaming.getDocument('world_state'),
      bejsonGaming.getDocument('quests')
    );
    this.dialogEngine.loadFromDocument(bejsonGaming.getDocument('dialogs'));
    this.cutsceneVM.loadFromDocuments(
      bejsonGaming.getDocument('cutscenes'),
      bejsonGaming.getDocument('triggers')
    );

    // Initialize BEJSON-Driven Combat Engine (Swords, Tunics, Shields, Actor Stats & Rules)
    combatEngine.loadFromDocuments(
      bejsonGaming.getDocument('weapons_combat_registry'),
      bejsonGaming.getDocument('items'),
      bejsonGaming.getDocument('actor_stats')
    );
    shadowEngine.syncDefaultsFromCombatEngine();

    const playerStat = combatEngine.getActorStats('player');
    this.playerMaxHp = playerStat?.maxHp ?? combatEngine.getRules().defaultMaxHp;
    this.playerHp = this.playerMaxHp;

    // Load initial lowest-tier starting loadout into playerInventory (Shadow Short Sword, Shadow Tunic, Shadow Shield)
    this.playerInventory = [];
    const starterSlugs = [
      combatEngine.getDefaultSwordSlug(),
      combatEngine.getDefaultTunicSlug(),
      combatEngine.getDefaultShieldSlug()
    ];
    for (const slug of starterSlugs) {
      try {
        const starterItem = bejsonGaming.getItemBySlug(slug);
        if (starterItem) this.playerInventory.push(starterItem);
      } catch (e) {
        console.warn(`Starter item load fallback (${slug}):`, e);
      }
    }

    // Preload reusable SVG Sprite Assets from BEJSON sprites_manifest.105a.bejson via O(1) Field Map Cache
    this.preloadSvgSpriteCache();

    const tracked = this.worldState.getTrackedQuestSummary();
    if (tracked) {
      this.currentObjective = `${tracked.title}: ${tracked.objectiveText}`;
    }

    return true;
  }

  private svgSpriteCache: Map<string, HTMLImageElement> = new Map();

  private preloadSvgSpriteCache(): void {
    if (typeof Image === 'undefined') return;
    const doc = bejsonGaming.getDocument('sprites');
    if (!doc || !Array.isArray(doc.Values)) return;
    for (const row of doc.Values) {
      const slug = String(bejsonCore.getFieldValue('sprites', row, 'spr_slug_code') || '').trim();
      const uri = String(bejsonCore.getFieldValue('sprites', row, 'spr_image_source_data_uri') || '').trim();
      if (!slug || !uri) continue;
      if (this.svgSpriteCache.has(slug)) continue;
      const img = new Image();
      img.src = uri;
      this.svgSpriteCache.set(slug, img);
    }
  }

  public getSvgSpriteImage(slug: string): HTMLImageElement | null {
    const img = this.svgSpriteCache.get(slug);
    if (!img || !img.complete || img.naturalWidth === 0) return null;
    return img;
  }

  public getLevelWorldObjects(levelSlug: string): Array<{
    uuid: string;
    category: string;
    slug: string;
    displayName: string;
    tileX: number;
    tileY: number;
    solid: boolean;
  }> {
    const lvl = this.getLevels().find(l => l.slug === levelSlug);
    const objDoc = bejsonGaming.getDocument('objects');
    if (!lvl || !objDoc || !Array.isArray(objDoc.Values)) return [];
    const results: Array<{
      uuid: string;
      category: string;
      slug: string;
      displayName: string;
      tileX: number;
      tileY: number;
      solid: boolean;
    }> = [];
    for (const row of objDoc.Values) {
      const lvlFk = String(bejsonCore.getFieldValue('objects', row, 'obj_lvl_uuid_fk') || '').trim();
      if (lvlFk !== lvl.uuid) continue;
      results.push({
        uuid: String(bejsonCore.getFieldValue('objects', row, 'obj_uuid') || ''),
        category: String(bejsonCore.getFieldValue('objects', row, 'obj_prop_category_type') || ''),
        slug: String(bejsonCore.getFieldValue('objects', row, 'obj_slug_code') || '').trim(),
        displayName: String(bejsonCore.getFieldValue('objects', row, 'obj_display_name') || '').trim(),
        tileX: Number(bejsonCore.getFieldValue('objects', row, 'obj_tile_coord_x_index') || 0),
        tileY: Number(bejsonCore.getFieldValue('objects', row, 'obj_tile_coord_y_index') || 0),
        solid: Boolean(bejsonCore.getFieldValue('objects', row, 'obj_is_solid_blocking_flag'))
      });
    }
    return results;
  }

  public getEvalContext(rupees: number = 0): ConditionEvalContext {
    return {
      levelSlug: this.currentLevelSlug,
      playerFacing: this.playerFacing,
      rupees,
      inventorySlugs: this.playerInventory.map(i => i.slug)
    };
  }

  /**
   * Decoupled Debug Chamber NE obstacle pillars (2x2 tiles each) shared by player collision & A* pathfinder.
   */
  public isDebugChamberPillarTile(col: number, row: number): boolean {
    const pillars: ReadonlyArray<readonly [number, number]> = [
      [38, 22],
      [41, 22],
      [41, 25],
      [44, 22]
    ];
    for (const [pc, pr] of pillars) {
      if (col >= pc && col <= pc + 1 && row >= pr && row <= pr + 1) {
        return true;
      }
    }
    return false;
  }

  /**
   * Decoupled tile walkability query for A* Cutscene Pathfinding — reads strictly from BEJSON collision data.
   */
  public isTileWalkable(col: number, row: number): boolean {
    const lvl = this.getCurrentLevelData();
    const tilesW = lvl?.width || 64;
    const tilesH = lvl?.height || 64;
    if (col <= 0 || row <= 0 || col >= tilesW - 1 || row >= tilesH - 1) return false;

    if (this.currentLevelSlug === 'overworld_grid') {
      const owTile = this.getOverworldTile(col, row);
      if (owTile) return !owTile.solid;
    }
    if (this.currentLevelSlug === 'shadow_cave') {
      const sc = this.getShadowCaveTile(col, row);
      if (sc) return !sc.solid;
    }
    if (this.currentLevelSlug === 'debug_chamber') {
      if (this.isDebugChamberPillarTile(col, row)) return false;
    }
    return true;
  }

  public isLoaded(): boolean {
    return this.loaded;
  }

  public getDocument(key: string): BejsonDocument | undefined {
    return bejsonGaming.getDocument(key);
  }

  public getAllDocuments(): Map<string, BejsonDocument> {
    return bejsonGaming.getAllDocuments();
  }

  public getLevels(): GamingLevelRecord[] {
    return bejsonGaming.getLevels();
  }

  public getCurrentLevelData(): GamingLevelRecord | undefined {
    try {
      return bejsonGaming.getLevelBySlug(this.currentLevelSlug);
    } catch (_) {
      return undefined;
    }
  }

  public getActorsForLevel(levelSlug: string): GamingActorRecord[] {
    return bejsonGaming.getActorsForLevel(levelSlug);
  }

  public getItemBySlug(slug: string): GamingItemRecord | undefined {
    try {
      return bejsonGaming.getItemBySlug(slug);
    } catch (_) {
      return undefined;
    }
  }

  public getEventByUuid(uuid: string): GameEventData | undefined {
    const doc = bejsonGaming.getDocument('events');
    if (!doc) return undefined;
    const row = doc.Values.find(r => bejsonCore.getFieldValue('events', r, 'evt_uuid') === uuid);
    if (!row) return undefined;
    let opcodes = [];
    try {
      const rawJson = bejsonCore.getFieldValue('events', row, 'evt_opcodes_list_json');
      opcodes = rawJson ? JSON.parse(rawJson) : [];
    } catch (_) {}

    return {
      uuid: bejsonCore.getFieldValue('events', row, 'evt_uuid'),
      triggerType: bejsonCore.getFieldValue('events', row, 'evt_trigger_type'),
      slug: bejsonCore.getFieldValue('events', row, 'evt_slug_code'),
      x: Number(bejsonCore.getFieldValue('events', row, 'evt_trigger_coord_x_px')),
      y: Number(bejsonCore.getFieldValue('events', row, 'evt_trigger_coord_y_px')),
      opcodes
    };
  }

  public getPortalsForLevel(levelSlug: string): GamingPortalRecord[] {
    return bejsonGaming.getPortalsForLevel(levelSlug);
  }

  public switchLevelByUuid(targetLvlUuid: string, spawnTileX: number, spawnTileY: number) {
    const lvl = this.getLevels().find(l => l.uuid === targetLvlUuid);
    if (lvl) {
      this.currentLevelSlug = lvl.slug;
      this.playerX = spawnTileX * 16;
      this.playerY = spawnTileY * 16;
    }
  }

  private shadowCaveChunkCache: { ground: number[][]; decor: number[][]; collision: number[][] } | null = null;

  public getShadowCaveTile(col: number, row: number): { ground: number; decor: number; solid: boolean } | null {
    if (col < 0 || col >= 32 || row < 0 || row >= 32) return null;
    if (!this.shadowCaveChunkCache) {
      const ground: number[][] = Array.from({ length: 32 }, () => Array(32).fill(1));
      const decor: number[][] = Array.from({ length: 32 }, () => Array(32).fill(0));
      const collision: number[][] = Array.from({ length: 32 }, () => Array(32).fill(0));
      const doc = bejsonGaming.getDocument('cave_chunk');
      if (doc && doc.Values && doc.Values.length > 0) {
        const row0 = doc.Values[0];
        try {
          const gRaw = bejsonCore.getFieldValue('cave_chunk', row0, 'chk_ground_layer_matrix_json');
          const dRaw = bejsonCore.getFieldValue('cave_chunk', row0, 'chk_decor_layer_matrix_json');
          const cRaw = bejsonCore.getFieldValue('cave_chunk', row0, 'chk_collision_bitmask_matrix_json');
          const gMat = gRaw ? JSON.parse(String(gRaw)) : [];
          const dMat = dRaw ? JSON.parse(String(dRaw)) : [];
          const cMat = cRaw ? JSON.parse(String(cRaw)) : [];
          for (let r = 0; r < 32; r++) {
            for (let c = 0; c < 32; c++) {
              ground[r][c] = gMat?.[r]?.[c] ?? 1;
              decor[r][c] = dMat?.[r]?.[c] ?? 0;
              collision[r][c] = cMat?.[r]?.[c] ?? 0;
            }
          }
        } catch (err) {
          console.warn('[Shadow Cave] Failed parsing cave_chunk:', err);
        }
      }
      this.shadowCaveChunkCache = { ground, decor, collision };
    }
    return {
      ground: this.shadowCaveChunkCache.ground[row][col],
      decor: this.shadowCaveChunkCache.decor[row][col],
      solid: this.shadowCaveChunkCache.collision[row][col] === 1
    };
  }

  private overworldSector38Cache: { ground: number[][]; decor: number[][]; collision: number[][] } | null = null;
  private overworldSectorMapCache: Map<
    number,
    {
      sectorId: number;
      col: number;
      row: number;
      biomeSlug: string;
      title: string;
      ground: number[][];
      decor: number[][];
      collision: number[][];
    }
  > | null = null;

  private ensureOverworldSectorMapCache(): Map<
    number,
    {
      sectorId: number;
      col: number;
      row: number;
      biomeSlug: string;
      title: string;
      ground: number[][];
      decor: number[][];
      collision: number[][];
    }
  > {
    if (this.overworldSectorMapCache) return this.overworldSectorMapCache;
    const map = new Map<
      number,
      {
        sectorId: number;
        col: number;
        row: number;
        biomeSlug: string;
        title: string;
        ground: number[][];
        decor: number[][];
        collision: number[][];
      }
    >();

    const doc = bejsonGaming.getDocument('overworld_sw_sectors');
    if (doc && Array.isArray(doc.Values)) {
      for (const row of doc.Values) {
        try {
          const secCol = Number(bejsonCore.getFieldValue('overworld_sw_sectors', row, 'chk_grid_coord_x_index'));
          const secRow = Number(bejsonCore.getFieldValue('overworld_sw_sectors', row, 'chk_grid_coord_y_index'));
          if (Number.isNaN(secCol) || Number.isNaN(secRow)) continue;
          const sectorId = (secRow << 3) | secCol;
          const biomeSlug = String(bejsonCore.getFieldValue('overworld_sw_sectors', row, 'chk_biome_slug_code') || 'dark_grass').trim();
          const title = String(bejsonCore.getFieldValue('overworld_sw_sectors', row, 'chk_sector_display_title') || `Sector 0x${sectorId.toString(16).toUpperCase()}`).trim();
          const gRaw = bejsonCore.getFieldValue('overworld_sw_sectors', row, 'chk_ground_layer_matrix_json');
          const dRaw = bejsonCore.getFieldValue('overworld_sw_sectors', row, 'chk_decor_layer_matrix_json');
          const cRaw = bejsonCore.getFieldValue('overworld_sw_sectors', row, 'chk_collision_bitmask_matrix_json');
          const ground = gRaw ? JSON.parse(String(gRaw)) : [];
          const decor = dRaw ? JSON.parse(String(dRaw)) : [];
          const collision = cRaw ? JSON.parse(String(cRaw)) : [];
          map.set(sectorId, { sectorId, col: secCol, row: secRow, biomeSlug, title, ground, decor, collision });
        } catch (err) {
          console.warn('[Overworld SW] Failed parsing sector row:', err);
        }
      }
    }

    this.overworldSectorMapCache = map;
    return map;
  }

  public getOverworldSectorMeta(sectorId: number): {
    sectorId: number;
    title: string;
    biomeSlug: string;
    ambientColorHex: string;
    isPopulated: boolean;
  } | null {
    if (sectorId === 0x38) {
      return {
        sectorId: 0x38,
        title: 'SW Citadel Exterior',
        biomeSlug: 'citadel_grounds',
        ambientColorHex: '#1f0d12',
        isPopulated: true
      };
    }
    const cache = this.ensureOverworldSectorMapCache();
    const sec = cache.get(sectorId);
    if (!sec) return null;

    let ambientColorHex = '#0a1a0f';
    const bDoc = bejsonGaming.getDocument('biomes');
    if (bDoc && Array.isArray(bDoc.Values)) {
      const bRow = bDoc.Values.find(r => String(bejsonCore.getFieldValue('biomes', r, 'biome_slug_code') || '').trim() === sec.biomeSlug);
      if (bRow) {
        ambientColorHex = String(bejsonCore.getFieldValue('biomes', bRow, 'biome_ambient_color_hex') || '#0a1a0f').trim();
      }
    }
    return {
      sectorId,
      title: sec.title,
      biomeSlug: sec.biomeSlug,
      ambientColorHex,
      isPopulated: true
    };
  }

  public getAllPopulatedOverworldSectors(): Array<{
    sectorId: number;
    col: number;
    row: number;
    title: string;
    biomeSlug: string;
  }> {
    const cache = this.ensureOverworldSectorMapCache();
    const out: Array<{ sectorId: number; col: number; row: number; title: string; biomeSlug: string }> = [
      { sectorId: 0x38, col: 0, row: 7, title: 'SW Citadel Exterior', biomeSlug: 'citadel_grounds' }
    ];
    for (const sec of cache.values()) {
      out.push({
        sectorId: sec.sectorId,
        col: sec.col,
        row: sec.row,
        title: sec.title,
        biomeSlug: sec.biomeSlug
      });
    }
    return out;
  }

  public getOverworldTile(col: number, row: number): { ground: number; decor: number; solid: boolean; biomeSlug: string } | null {
    if (col < 0 || col >= 256 || row < 0 || row >= 256) return null;
    const secCol = col >> 5;
    const secRow = row >> 5;
    const sectorId = (secRow << 3) | secCol;

    if (sectorId === 0x38) {
      const s38 = this.getOverworldSector38Tile(col, row);
      return s38 ? { ...s38, biomeSlug: 'citadel_grounds' } : null;
    }

    const cache = this.ensureOverworldSectorMapCache();
    const sec = cache.get(sectorId);
    if (!sec) return null;
    const lc = col & 31;
    const lr = row & 31;
    return {
      ground: sec.ground?.[lr]?.[lc] ?? 10,
      decor: sec.decor?.[lr]?.[lc] ?? 0,
      solid: (sec.collision?.[lr]?.[lc] ?? 0) === 1,
      biomeSlug: sec.biomeSlug
    };
  }

  public getOverworldSector38Tile(col: number, row: number): { ground: number; decor: number; solid: boolean } | null {
    if (col < 0 || col >= 32 || row < 224 || row >= 256) return null;
    if (!this.overworldSector38Cache) {
      const ground: number[][] = Array.from({ length: 32 }, () => Array(32).fill(10));
      const decor: number[][] = Array.from({ length: 32 }, () => Array(32).fill(0));
      const collision: number[][] = Array.from({ length: 32 }, () => Array(32).fill(0));
      const quads: { key: string; ox: number; oy: number }[] = [
        { key: 'overworld_chunk_0_2', ox: 0, oy: 0 },
        { key: 'overworld_chunk_1_2', ox: 16, oy: 0 },
        { key: 'overworld_chunk_0_3', ox: 0, oy: 16 },
        { key: 'overworld_chunk_1_3', ox: 16, oy: 16 }
      ];
      for (const q of quads) {
        const doc = bejsonGaming.getDocument(q.key);
        if (!doc || !doc.Values || !doc.Values.length) continue;
        const row0 = doc.Values[0];
        try {
          const gMat = JSON.parse(String(bejsonCore.getFieldValue(q.key, row0, 'chk_ground_layer_matrix_json')));
          const dMat = JSON.parse(String(bejsonCore.getFieldValue(q.key, row0, 'chk_decor_layer_matrix_json')));
          const cMat = JSON.parse(String(bejsonCore.getFieldValue(q.key, row0, 'chk_collision_bitmask_matrix_json')));
          for (let ly = 0; ly < 16; ly++) {
            for (let lx = 0; lx < 16; lx++) {
              ground[q.oy + ly][q.ox + lx] = gMat?.[ly]?.[lx] ?? 10;
              decor[q.oy + ly][q.ox + lx] = dMat?.[ly]?.[lx] ?? 0;
              collision[q.oy + ly][q.ox + lx] = cMat?.[ly]?.[lx] ?? 0;
            }
          }
        } catch (err) {
          console.warn('[Overworld 0x38] Failed parsing chunk', q.key, err);
        }
      }
      this.overworldSector38Cache = { ground, decor, collision };
    }
    const lr = row - 224;
    return {
      ground: this.overworldSector38Cache.ground[lr][col],
      decor: this.overworldSector38Cache.decor[lr][col],
      solid: this.overworldSector38Cache.collision[lr][col] === 1
    };
  }

  public triggerOpeningCutscene(): GameEventData | undefined {
    const doc = bejsonGaming.getDocument('events');
    if (!doc) return undefined;
    const row = doc.Values.find(r => bejsonCore.getFieldValue('events', r, 'evt_slug_code') === 'ganon_opening_command');
    if (!row) return undefined;
    return this.getEventByUuid(bejsonCore.getFieldValue('events', row, 'evt_uuid'));
  }
}

export const bejsonEngine = new Bejson105Engine();
