/**
 * Library:         DialogueOverlay.tsx
 * Module Purpose:  Input-Deck-Overlaying SNES Dialogue Box with Tap-to-Advance & A/B/X/Y Choice Confirm
 * Author:          Elton Boehnen · boehnenelton2024@gmail.com
 * Relational_ID:   105a0004-2026-1025-9999-000000000108
 * Version:         200300
 */

import React, { useEffect, useState, useCallback } from 'react';
import { GameEventData } from '../engine/bejsonEngine';
import { ActiveDialogSnapshot } from '../lib/lib_bejson_Gaming_dialog_engine';
import { soundEngine } from '../engine/soundEngine';
import { ChevronRight, Check } from 'lucide-react';

interface Props {
  event?: GameEventData | null;
  dialogSnapshot?: ActiveDialogSnapshot | null;
  onAdvanceDialog?: () => void;
  onSelectChoice?: (choiceIndex: number) => void;
  onClose: () => void;
}

const CHOICE_BUTTON_TAGS = ['Y', 'X', 'B', 'START'] as const;

export const DialogueOverlay: React.FC<Props> = ({
  event,
  dialogSnapshot,
  onAdvanceDialog,
  onSelectChoice,
  onClose
}) => {
  const [legacyIdx, setLegacyIdx] = useState(0);
  const [displayedText, setDisplayedText] = useState('');
  const [isTypingDone, setIsTypingDone] = useState(false);
  const [selectedChoice, setSelectedChoice] = useState(0);

  const isSchemaDialog = Boolean(dialogSnapshot);
  const legacyOps = event?.opcodes || [];
  const legacyOp = !isSchemaDialog ? legacyOps[legacyIdx] : undefined;

  const fullText = isSchemaDialog
    ? dialogSnapshot?.fullText || ''
    : legacyOp?.text || '';
  const speaker = isSchemaDialog
    ? dialogSnapshot?.speaker || 'SYSTEM'
    : legacyOp?.speaker || 'SYSTEM';
  const speedMs = isSchemaDialog ? dialogSnapshot?.speedMs ?? 20 : 22;
  const choices = isSchemaDialog ? dialogSnapshot?.choices || [] : [];
  const nodeKey = isSchemaDialog
    ? `${dialogSnapshot?.graphSlug}:${dialogSnapshot?.nodeId}`
    : `${event?.uuid || ''}:${legacyIdx}`;

  // Typewriter animation
  useEffect(() => {
    if (!fullText) {
      setDisplayedText('');
      setIsTypingDone(true);
      return;
    }

    setDisplayedText('');
    setIsTypingDone(false);
    setSelectedChoice(0);
    let charIdx = 0;

    const interval = setInterval(() => {
      if (charIdx < fullText.length) {
        const nextChar = fullText.charAt(charIdx);
        setDisplayedText(prev => prev + nextChar);
        if (charIdx % 3 === 0) {
          soundEngine.playTextBeepSFX();
        }
        charIdx++;
      } else {
        setIsTypingDone(true);
        clearInterval(interval);
      }
    }, speedMs);

    return () => clearInterval(interval);
  }, [nodeKey, fullText, speedMs]);

  const confirmChoiceIndex = useCallback(
    (idx: number) => {
      const target = choices[idx];
      if (!target) return;
      soundEngine.playChimeSFX();
      onSelectChoice?.(target.index);
    },
    [choices, onSelectChoice]
  );

  // Tap-to-advance or confirm highlighted choice
  const handlePrimaryAction = useCallback(() => {
    if (!isTypingDone) {
      setDisplayedText(fullText);
      setIsTypingDone(true);
      return;
    }

    soundEngine.playChimeSFX();
    if (isSchemaDialog) {
      if (choices.length > 0 && onSelectChoice) {
        const picked = choices[selectedChoice] || choices[0];
        onSelectChoice(picked.index);
      } else if (onAdvanceDialog) {
        onAdvanceDialog();
      } else {
        onClose();
      }
      return;
    }

    if (legacyIdx < legacyOps.length - 1) {
      setLegacyIdx(prev => prev + 1);
    } else {
      setLegacyIdx(0);
      onClose();
    }
  }, [
    isTypingDone,
    fullText,
    isSchemaDialog,
    choices,
    selectedChoice,
    onSelectChoice,
    onAdvanceDialog,
    onClose,
    legacyIdx,
    legacyOps.length
  ]);

  // Keyboard & face-button mapping: Y/X/B (or Up/Down) select choice, A/Enter/Space/E confirm or advance
  useEffect(() => {
    if (!dialogSnapshot && !legacyOp) return;

    const onKeyDown = (e: KeyboardEvent) => {
      const k = e.key.toLowerCase();

      if (choices.length > 0 && isTypingDone) {
        // Direct face-button choice pickers: Y -> 0, X -> 1, B -> 2, 1-4 -> 0-3
        if ((k === 'y' || k === '1') && choices.length >= 1) {
          e.preventDefault();
          e.stopPropagation();
          soundEngine.playTextBeepSFX();
          setSelectedChoice(0);
          return;
        }
        if ((k === 'x' || k === 'k' || k === '2') && choices.length >= 2) {
          e.preventDefault();
          e.stopPropagation();
          soundEngine.playTextBeepSFX();
          setSelectedChoice(1);
          return;
        }
        if ((k === 'b' || k === 'j' || k === 'z' || k === '3') && choices.length >= 3) {
          e.preventDefault();
          e.stopPropagation();
          soundEngine.playTextBeepSFX();
          setSelectedChoice(2);
          return;
        }
        if (k === '4' && choices.length >= 4) {
          e.preventDefault();
          e.stopPropagation();
          soundEngine.playTextBeepSFX();
          setSelectedChoice(3);
          return;
        }
        if (k === 'w' || k === 'arrowup') {
          e.preventDefault();
          e.stopPropagation();
          soundEngine.playTextBeepSFX();
          setSelectedChoice(prev => (prev - 1 + choices.length) % choices.length);
          return;
        }
        if (k === 's' || k === 'arrowdown') {
          e.preventDefault();
          e.stopPropagation();
          soundEngine.playTextBeepSFX();
          setSelectedChoice(prev => (prev + 1) % choices.length);
          return;
        }
      }

      if (k === 'a' || k === 'e' || k === 'enter' || k === ' ') {
        e.preventDefault();
        e.stopPropagation();
        handlePrimaryAction();
      }
    };

    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [dialogSnapshot, legacyOp, choices.length, isTypingDone, handlePrimaryAction]);

  if (!dialogSnapshot && (!event || !legacyOp)) return null;

  const badgeHex = isSchemaDialog ? dialogSnapshot?.speakerBadgeHex || '#DE2626' : '#DE2626';
  const hasChoicesReady = choices.length > 0 && isTypingDone;

  return (
    <div
      onClick={!hasChoicesReady ? handlePrimaryAction : undefined}
      className="absolute inset-0 z-40 bg-black/97 border-2 border-[#DE2626] rounded-2xl p-2.5 shadow-[0_0_24px_rgba(222,38,38,0.55)] font-mono text-white flex flex-col justify-between gap-1.5 select-none overflow-y-auto cursor-pointer"
    >
      {/* Compact Top Speaker Strip */}
      <div className="flex items-center justify-between border-b border-zinc-800 pb-1 gap-2 shrink-0">
        <span
          className="px-2 py-0.5 text-[10px] font-bold uppercase border rounded text-white leading-none"
          style={{ backgroundColor: badgeHex, borderColor: '#ffffff' }}
        >
          {speaker}
        </span>
        <span className="text-[9px] text-zinc-400 font-mono truncate">
          {hasChoicesReady ? 'Y/X/B PICK · A CONFIRM' : 'TAP DIALOG OR [A] TO ADVANCE'}
        </span>
      </div>

      {/* Dialogue Prose Body */}
      <div
        onClick={(e) => {
          if (!isTypingDone) {
            e.stopPropagation();
            handlePrimaryAction();
          }
        }}
        className="text-xs sm:text-[13px] text-zinc-100 leading-snug flex-1 flex items-start pt-0.5"
      >
        <span>{displayedText}</span>
      </div>

      {/* Choice Buttons (Few & Far Between — Y/X/B to Select + A to Confirm) OR Compact Tap Footer */}
      {hasChoicesReady ? (
        <div className="flex flex-col gap-1 shrink-0">
          <div className="grid grid-cols-1 gap-1">
            {choices.map((ch, idx) => {
              const isSel = idx === selectedChoice;
              const btnTag = CHOICE_BUTTON_TAGS[idx] || String(idx + 1);
              return (
                <button
                  key={ch.index}
                  onMouseEnter={() => setSelectedChoice(idx)}
                  onClick={(e) => {
                    e.stopPropagation();
                    if (isSel) {
                      confirmChoiceIndex(idx);
                    } else {
                      soundEngine.playTextBeepSFX();
                      setSelectedChoice(idx);
                    }
                  }}
                  className={`w-full text-left px-2 py-1 text-[11px] font-mono rounded border transition-colors flex items-center justify-between gap-2 cursor-pointer ${
                    isSel
                      ? 'bg-[#DE2626] text-white border-white font-bold'
                      : 'bg-zinc-950 text-zinc-200 border-zinc-700 hover:border-white'
                  }`}
                >
                  <span className="flex items-center gap-1.5 truncate">
                    <span
                      className={`inline-flex items-center justify-center px-1.5 py-0.5 text-[9px] font-black rounded border leading-none shrink-0 ${
                        isSel
                          ? 'bg-white text-black border-white'
                          : 'bg-zinc-900 text-white border-zinc-600'
                      }`}
                    >
                      {btnTag}
                    </span>
                    <span className="truncate">{ch.label}</span>
                  </span>
                  {isSel && (
                    <span className="text-[9px] uppercase font-bold shrink-0 opacity-90">
                      [A] OK
                    </span>
                  )}
                </button>
              );
            })}
          </div>
          <div className="flex justify-end pt-0.5">
            <button
              onClick={(e) => {
                e.stopPropagation();
                confirmChoiceIndex(selectedChoice);
              }}
              className="px-3 py-1 bg-white hover:bg-zinc-200 text-black text-[10px] font-black font-mono uppercase rounded flex items-center gap-1 cursor-pointer transition-colors"
            >
              <Check className="w-3 h-3" /> [A] CONFIRM
            </button>
          </div>
        </div>
      ) : (
        <div className="flex items-center justify-between pt-0.5 shrink-0">
          <span className="text-[9px] text-zinc-500">
            {isTypingDone ? 'TAP ANYWHERE TO CONTINUE' : 'TAP TO SKIP TEXT'}
          </span>
          <span className="px-2.5 py-0.5 bg-[#DE2626] text-white text-[10px] font-bold font-mono uppercase rounded inline-flex items-center gap-0.5">
            {isTypingDone ? (isSchemaDialog && !dialogSnapshot?.hasNextNode ? 'CLOSE' : 'NEXT') : 'SKIP'}
            <ChevronRight className="w-3 h-3" />
          </span>
        </div>
      )}
    </div>
  );
};
