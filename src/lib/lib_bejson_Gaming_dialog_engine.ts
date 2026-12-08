/**
 * Library:         lib_bejson_Gaming_dialog_engine.ts
 * Family:          Gaming
 * Module Purpose:  BEJSON 105a Branching Dialogue Graph Runner with Conditional Nodes, Choices & Token Interpolation
 * Architecture:    SNES-inspired Control-Token Dialogue Engine bound to WorldStateManager (O(1) Field Map Cache)
 * Version:         1.0.0
 * Release_Version: 300
 * Date:            2026-12-04
 * Author:          Elton Boehnen · boehnenelton2024@gmail.com · boehnenelton2024.pages.dev · github.com/boehnenelton
 * Format_Creator:  Elton Boehnen
 * RELATIONAL_ID:   7b41c92a-3f55-4b78-9d21-105a00000103
 */

import { bejsonCore, BejsonDocument } from './lib_bejson_Gaming_core_adapter';
import { E_GAMING_DIALOG_NOT_FOUND } from './lib_bejson_Gaming_bejson_errors';
import {
  ConditionAST,
  ConditionEvalContext,
  StateEffectOp,
  WorldStateManager
} from './lib_bejson_Gaming_world_state';

export interface DialogChoiceDef {
  label: string;
  next_node: string | null;
  condition?: ConditionAST | null;
  effects?: StateEffectOp[];
}

export interface DialogNodeDef {
  id: string;
  speaker: string;
  speaker_badge_hex?: string;
  text: string;
  speed_ms?: number;
  condition?: ConditionAST | null;
  on_enter_effects?: StateEffectOp[];
  choices?: DialogChoiceDef[];
  next_node?: string | null;
}

export interface DialogGraphDef {
  uuid: string;
  presentation: 'STANDARD_BOX' | 'CINEMATIC_BANNER' | 'INSCRIPTION_TABLET' | 'CHOICE_PROMPT';
  slug: string;
  entryNodeId: string;
  nodes: DialogNodeDef[];
}

export interface ActiveDialogSnapshot {
  graphSlug: string;
  presentation: DialogGraphDef['presentation'];
  nodeId: string;
  speaker: string;
  speakerBadgeHex: string;
  fullText: string;
  speedMs: number;
  choices: Array<{ index: number; label: string }>;
  hasNextNode: boolean;
}

export class BejsonDialogEngine {
  private graphs: Map<string, DialogGraphDef> = new Map();
  private activeGraph: DialogGraphDef | null = null;
  private activeNode: DialogNodeDef | null = null;
  private visibleChoices: DialogChoiceDef[] = [];
  private activeCtx: ConditionEvalContext | null = null;
  private onChangeListener: ((snap: ActiveDialogSnapshot | null) => void) | null = null;

  public loadFromDocument(doc?: BejsonDocument): void {
    this.graphs.clear();
    if (!doc || !doc.Values) return;

    for (const row of doc.Values) {
      const slug = String(bejsonCore.getFieldValue('dialogs', row, 'dlg_slug_code') || '').trim();
      if (!slug) continue;
      let nodes: DialogNodeDef[] = [];
      try {
        const raw = bejsonCore.getFieldValue('dialogs', row, 'dlg_nodes_json');
        nodes = raw ? JSON.parse(String(raw)) : [];
      } catch (_) {}

      this.graphs.set(slug, {
        uuid: String(bejsonCore.getFieldValue('dialogs', row, 'dlg_uuid') || ''),
        presentation: (String(bejsonCore.getFieldValue('dialogs', row, 'dlg_presentation_type') || 'STANDARD_BOX')) as DialogGraphDef['presentation'],
        slug,
        entryNodeId: String(bejsonCore.getFieldValue('dialogs', row, 'dlg_entry_node_id') || (nodes[0]?.id ?? '')),
        nodes
      });
    }
  }

  public setOnChangeListener(cb: ((snap: ActiveDialogSnapshot | null) => void) | null): void {
    this.onChangeListener = cb;
  }

  public isOpen(): boolean {
    return this.activeGraph !== null && this.activeNode !== null;
  }

  public openDialog(
    slug: string,
    worldState: WorldStateManager,
    ctx: ConditionEvalContext
  ): boolean {
    const graph = this.graphs.get(slug);
    if (!graph || graph.nodes.length === 0) {
      console.warn(`[${E_GAMING_DIALOG_NOT_FOUND}] Dialog graph '${slug}' not found`);
      return false;
    }

    this.activeGraph = graph;
    this.activeCtx = ctx;

    // Resolve entry node: if entry node's condition fails, scan subsequent nodes for first matching fallback
    const entryIdx = Math.max(0, graph.nodes.findIndex(n => n.id === graph.entryNodeId));
    let resolved: DialogNodeDef | null = null;
    for (let i = entryIdx; i < graph.nodes.length; i++) {
      const candidate = graph.nodes[i];
      if (worldState.evaluateCondition(candidate.condition, ctx)) {
        resolved = candidate;
        break;
      }
    }

    if (!resolved) {
      this.close();
      return false;
    }

    this.enterNode(resolved, worldState, ctx);
    return true;
  }

  private enterNode(
    node: DialogNodeDef,
    worldState: WorldStateManager,
    ctx: ConditionEvalContext
  ): void {
    this.activeNode = node;
    if (node.on_enter_effects && node.on_enter_effects.length > 0) {
      worldState.applyEffects(node.on_enter_effects, ctx);
    }
    this.visibleChoices = (node.choices || []).filter(ch =>
      worldState.evaluateCondition(ch.condition, ctx)
    );
    this.emitSnapshot(worldState, ctx);
  }

  public advance(worldState: WorldStateManager, ctx?: ConditionEvalContext): void {
    if (!this.activeGraph || !this.activeNode) return;
    const evalCtx = ctx || this.activeCtx;
    if (!evalCtx) return;

    // If choices are active, default advance selects choice 0 only via selectChoice()
    if (this.visibleChoices.length > 0) {
      this.selectChoice(0, worldState, evalCtx);
      return;
    }

    const nextId = this.activeNode.next_node;
    if (!nextId) {
      this.close();
      return;
    }
    this.jumpToNode(nextId, worldState, evalCtx);
  }

  public selectChoice(
    choiceIdx: number,
    worldState: WorldStateManager,
    ctx?: ConditionEvalContext
  ): void {
    if (!this.activeGraph || !this.activeNode) return;
    const evalCtx = ctx || this.activeCtx;
    if (!evalCtx) return;
    const choice = this.visibleChoices[choiceIdx];
    if (!choice) return;

    if (choice.effects && choice.effects.length > 0) {
      worldState.applyEffects(choice.effects, evalCtx);
    }

    if (!choice.next_node) {
      this.close();
      return;
    }
    this.jumpToNode(choice.next_node, worldState, evalCtx);
  }

  private jumpToNode(
    nodeId: string,
    worldState: WorldStateManager,
    ctx: ConditionEvalContext
  ): void {
    if (!this.activeGraph) return;
    const targetIdx = this.activeGraph.nodes.findIndex(n => n.id === nodeId);
    if (targetIdx < 0) {
      this.close();
      return;
    }
    for (let i = targetIdx; i < this.activeGraph.nodes.length; i++) {
      const candidate = this.activeGraph.nodes[i];
      if (worldState.evaluateCondition(candidate.condition, ctx)) {
        this.enterNode(candidate, worldState, ctx);
        return;
      }
    }
    this.close();
  }

  public close(): void {
    this.activeGraph = null;
    this.activeNode = null;
    this.visibleChoices = [];
    this.activeCtx = null;
    this.onChangeListener?.(null);
  }

  public getSnapshot(
    worldState: WorldStateManager,
    ctx?: ConditionEvalContext
  ): ActiveDialogSnapshot | null {
    if (!this.activeGraph || !this.activeNode) return null;
    const evalCtx = ctx || this.activeCtx;
    const interpolated = this.interpolateTokens(this.activeNode.text, worldState, evalCtx);
    return {
      graphSlug: this.activeGraph.slug,
      presentation: this.activeGraph.presentation,
      nodeId: this.activeNode.id,
      speaker: this.activeNode.speaker,
      speakerBadgeHex: this.activeNode.speaker_badge_hex || '#DE2626',
      fullText: interpolated,
      speedMs: this.activeNode.speed_ms ?? 22,
      choices: this.visibleChoices.map((ch, idx) => ({
        index: idx,
        label: this.interpolateTokens(ch.label, worldState, evalCtx)
      })),
      hasNextNode: Boolean(this.activeNode.next_node)
    };
  }

  private emitSnapshot(worldState: WorldStateManager, ctx: ConditionEvalContext): void {
    this.onChangeListener?.(this.getSnapshot(worldState, ctx));
  }

  private interpolateTokens(
    rawText: string,
    worldState: WorldStateManager,
    ctx: ConditionEvalContext | null
  ): string {
    const tracked = worldState.getTrackedQuestSummary();
    const tokens: Record<string, string> = {
      player_name: String(worldState.getVar('player_name', 'Shadow Link')),
      storyline: String(worldState.getStorylineStep()),
      rupees: String(ctx?.rupees ?? 0),
      quest_title: tracked?.title || 'Unknown Quest'
    };
    return rawText.replace(/\{([a-zA-Z0-9_]+)\}/g, (_, k) =>
      tokens[k] !== undefined ? tokens[k] : `{${k}}`
    );
  }
}
