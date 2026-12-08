/**
 * Library:         GamepadDeck.tsx
 * Module Purpose:  360° Analog Virtual Joystick & Scaled Action Deck (Vertical Select/Start & Larger Buttons)
 * Author:          Elton Boehnen · boehnenelton2024@gmail.com
 * Relational_ID:   a08d9f22-171d-4a71-98f1-37eef6a4d605
 * Version:         200104
 */

import React, { useRef, useState, useCallback } from 'react';

interface Props {
  onJoystickMove: (x: number, y: number) => void;
  onButtonPressA: () => void;
  onButtonPressB: () => void;
  onButtonDownB?: () => void;
  onButtonUpB?: () => void;
  onButtonPressX: () => void;
  onButtonPressY: () => void;
  onSelectPress: () => void;
  onStartPress: () => void;
}

export const GamepadDeck: React.FC<Props> = ({
  onJoystickMove,
  onButtonPressA,
  onButtonPressB,
  onButtonDownB,
  onButtonUpB,
  onButtonPressX,
  onButtonPressY,
  onSelectPress,
  onStartPress
}) => {
  const joystickRef = useRef<HTMLDivElement>(null);
  const activePointerIdRef = useRef<number | null>(null);
  const lastStartPressRef = useRef<number>(0);
  const lastSelectPressRef = useRef<number>(0);
  const lastXPressRef = useRef<number>(0);
  const [knobPos, setKnobPos] = useState({ x: 0, y: 0 });
  const [isStickActive, setIsStickActive] = useState(false);
  const [activeBtn, setActiveBtn] = useState<string | null>(null);

  const MENU_DEBOUNCE_MS = 450;

  const triggerStartDebounced = useCallback(() => {
    const now = Date.now();
    if (now - lastStartPressRef.current < MENU_DEBOUNCE_MS) return;
    lastStartPressRef.current = now;
    onStartPress();
  }, [onStartPress]);

  const triggerSelectDebounced = useCallback(() => {
    const now = Date.now();
    if (now - lastSelectPressRef.current < MENU_DEBOUNCE_MS) return;
    lastSelectPressRef.current = now;
    onSelectPress();
  }, [onSelectPress]);

  const triggerXDebounced = useCallback(() => {
    const now = Date.now();
    if (now - lastXPressRef.current < 300) return;
    lastXPressRef.current = now;
    onButtonPressX();
  }, [onButtonPressX]);

  const handlePointerMoveCoords = useCallback(
    (clientX: number, clientY: number) => {
      if (!joystickRef.current) return;
      const rect = joystickRef.current.getBoundingClientRect();
      const centerX = rect.left + rect.width / 2;
      const centerY = rect.top + rect.height / 2;

      let dx = clientX - centerX;
      let dy = clientY - centerY;
      const maxRadius = 38;
      const distance = Math.hypot(dx, dy);

      if (distance > maxRadius) {
        dx = (dx / distance) * maxRadius;
        dy = (dy / distance) * maxRadius;
      }

      setKnobPos({ x: dx, y: dy });

      // Normalized vector (-1.0 to 1.0)
      if (distance < 6) {
        onJoystickMove(0, 0);
      } else {
        onJoystickMove(dx / maxRadius, dy / maxRadius);
      }
    },
    [onJoystickMove]
  );

  const resetJoystick = useCallback(() => {
    activePointerIdRef.current = null;
    setIsStickActive(false);
    setKnobPos({ x: 0, y: 0 });
    onJoystickMove(0, 0);
  }, [onJoystickMove]);

  return (
    <div className="w-full mx-auto bg-zinc-950/95 border border-white/10 rounded-2xl px-2.5 sm:px-4 py-2 mt-2 mb-1 shadow-2xl flex flex-nowrap items-center justify-center gap-2.5 sm:gap-5 font-mono select-none overflow-hidden touch-none">
      {/* LEFT: 360° INTERACTIVE ANALOG JOYSTICK — PUSHED INWARD TO THE RIGHT & RECENTERED */}
      <div className="flex items-center justify-center shrink-0 pl-2 sm:pl-4">
        <div
          ref={joystickRef}
          onPointerDown={e => {
            e.preventDefault();
            e.stopPropagation();
            activePointerIdRef.current = e.pointerId;
            setIsStickActive(true);
            try {
              (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
            } catch {}
            handlePointerMoveCoords(e.clientX, e.clientY);
          }}
          onPointerMove={e => {
            if (activePointerIdRef.current === e.pointerId) {
              e.preventDefault();
              e.stopPropagation();
              handlePointerMoveCoords(e.clientX, e.clientY);
            }
          }}
          onPointerUp={e => {
            if (activePointerIdRef.current === e.pointerId) {
              e.preventDefault();
              e.stopPropagation();
              try {
                (e.currentTarget as HTMLElement).releasePointerCapture(e.pointerId);
              } catch {}
              resetJoystick();
            }
          }}
          onPointerCancel={e => {
            if (activePointerIdRef.current === e.pointerId) {
              try {
                (e.currentTarget as HTMLElement).releasePointerCapture(e.pointerId);
              } catch {}
              resetJoystick();
            }
          }}
          onTouchStart={e => e.preventDefault()}
          onTouchMove={e => e.preventDefault()}
          className={`relative w-28 h-28 sm:w-30 sm:h-30 bg-zinc-900 rounded-full flex items-center justify-center shadow-inner cursor-grab active:cursor-grabbing touch-none select-none transition-all duration-100 ${
            isStickActive ? 'border-2 border-[#DE2626] shadow-[0_0_16px_rgba(222,38,38,0.45)]' : 'border-2 border-white/25'
          }`}
        >
          {/* Inner Guideline Cross */}
          <div className="absolute w-full h-[1px] bg-white/5 pointer-events-none" />
          <div className="absolute h-full w-[1px] bg-white/5 pointer-events-none" />

          {/* Movable Thumbstick Knob */}
          <div
            className={`rounded-full flex items-center justify-center pointer-events-none transition-all duration-100 ${
              isStickActive
                ? 'bg-[#DE2626] border-2 border-red-400 shadow-[0_0_18px_rgba(222,38,38,0.9)]'
                : 'bg-white border-2 border-white shadow-[0_0_12px_rgba(255,255,255,0.4)]'
            }`}
            style={{
              width: '46px',
              height: '46px',
              transform: `translate(${knobPos.x}px, ${knobPos.y}px)`
            }}
          >
            {/* Center Core */}
            <div
              className={`w-4 h-4 rounded-full transition-colors duration-100 ${
                isStickActive ? 'bg-white border border-white' : 'bg-black border border-zinc-600'
              }`}
            />
          </div>
        </div>
      </div>

      {/* CENTER: START & SELECT PILL BUTTONS (STACKED VERTICALLY, DEBOUNCED TO PREVENT INSTANT DOUBLE-CLOSE) */}
      <div className="flex flex-col items-center justify-center gap-2.5 bg-zinc-900/60 px-2.5 py-2 border border-white/5 rounded-xl shrink-0">
        {/* START (Top) */}
        <button
          type="button"
          onPointerDown={e => {
            e.preventDefault();
            e.stopPropagation();
            setActiveBtn('start');
          }}
          onPointerUp={e => {
            e.preventDefault();
            e.stopPropagation();
            setActiveBtn(null);
            triggerStartDebounced();
          }}
          onPointerLeave={() => setActiveBtn(null)}
          onPointerCancel={() => setActiveBtn(null)}
          className="flex items-center gap-1.5 cursor-pointer touch-none bg-transparent border-0 p-0.5"
          title="START (Inventory / Pack)"
        >
          <span
            className={`block w-8 h-2.5 rounded-full rotate-[-15deg] shadow-sm transition-all duration-75 ${
              activeBtn === 'start'
                ? 'bg-[#DE2626] border border-red-400 shadow-[0_0_12px_rgba(222,38,38,0.85)] scale-95'
                : 'bg-white border border-white'
            }`}
          />
          <span
            className={`text-[8px] font-bold uppercase tracking-wider select-none pointer-events-none transition-colors duration-75 ${
              activeBtn === 'start' ? 'text-[#DE2626]' : 'text-zinc-300'
            }`}
          >
            START
          </span>
        </button>

        {/* SELECT (Bottom) */}
        <button
          type="button"
          onPointerDown={e => {
            e.preventDefault();
            e.stopPropagation();
            setActiveBtn('select');
          }}
          onPointerUp={e => {
            e.preventDefault();
            e.stopPropagation();
            setActiveBtn(null);
            triggerSelectDebounced();
          }}
          onPointerLeave={() => setActiveBtn(null)}
          onPointerCancel={() => setActiveBtn(null)}
          className="flex items-center gap-1.5 cursor-pointer touch-none bg-transparent border-0 p-0.5"
          title="SELECT (Settings / Debug)"
        >
          <span
            className={`block w-8 h-2.5 rounded-full rotate-[-15deg] shadow-sm transition-all duration-75 ${
              activeBtn === 'select'
                ? 'bg-[#DE2626] border border-red-400 shadow-[0_0_12px_rgba(222,38,38,0.85)] scale-95'
                : 'bg-white border border-white'
            }`}
          />
          <span
            className={`text-[8px] font-bold uppercase tracking-wider select-none pointer-events-none transition-colors duration-75 ${
              activeBtn === 'select' ? 'text-[#DE2626]' : 'text-zinc-400'
            }`}
          >
            SELECT
          </span>
        </button>
      </div>

      {/* RIGHT: ENLARGED Y, X, B, A ACTION BUTTON DIAMOND CLUSTER (WHITE BY DEFAULT, #DE2626 WHEN ACTIVE) */}
      <div className="flex items-center justify-center shrink-0">
        <div className="relative w-32 h-32 sm:w-34 sm:h-34 bg-zinc-900/80 border border-white/10 rounded-full flex items-center justify-center p-1 touch-none">
          {/* X Button (Top) */}
          <button
            type="button"
            onPointerDown={e => {
              e.preventDefault();
              e.stopPropagation();
              setActiveBtn('x');
            }}
            onPointerUp={e => {
              e.preventDefault();
              e.stopPropagation();
              setActiveBtn(null);
              triggerXDebounced();
            }}
            onPointerLeave={() => setActiveBtn(null)}
            onPointerCancel={() => setActiveBtn(null)}
            className={`absolute top-1 w-10 h-10 sm:w-11 sm:h-11 rounded-full flex items-center justify-center font-black text-sm sm:text-base shadow-lg cursor-pointer transition-all duration-75 active:scale-90 touch-none select-none ${
              activeBtn === 'x'
                ? 'bg-[#DE2626] text-white border-2 border-red-400 shadow-[0_0_18px_rgba(222,38,38,0.9)] scale-95'
                : 'bg-white text-black border-2 border-white shadow-[0_4px_12px_rgba(255,255,255,0.25)] hover:border-zinc-300'
            }`}
            title="X: World Map Overlay"
          >
            X
          </button>

          {/* Y Button (Left) */}
          <button
            type="button"
            onPointerDown={e => {
              e.preventDefault();
              e.stopPropagation();
              setActiveBtn('y');
              onButtonPressY();
            }}
            onPointerUp={() => setActiveBtn(null)}
            onPointerLeave={() => setActiveBtn(null)}
            onPointerCancel={() => setActiveBtn(null)}
            className={`absolute left-1 w-10 h-10 sm:w-11 sm:h-11 rounded-full flex items-center justify-center font-black text-sm sm:text-base shadow-lg cursor-pointer transition-all duration-75 active:scale-90 touch-none select-none ${
              activeBtn === 'y'
                ? 'bg-[#DE2626] text-white border-2 border-red-400 shadow-[0_0_18px_rgba(222,38,38,0.9)] scale-95'
                : 'bg-white text-black border-2 border-white shadow-[0_4px_12px_rgba(255,255,255,0.25)] hover:border-zinc-300'
            }`}
            title="Y: Use Y-Item"
          >
            Y
          </button>

          {/* B Button (Bottom): Tap to slash, hold to charge spin */}
          <button
            type="button"
            onPointerDown={e => {
              e.preventDefault();
              e.stopPropagation();
              setActiveBtn('b');
              if (onButtonDownB) onButtonDownB();
              else onButtonPressB();
            }}
            onPointerUp={e => {
              e.preventDefault();
              e.stopPropagation();
              setActiveBtn(null);
              if (onButtonUpB) onButtonUpB();
            }}
            onPointerLeave={() => {
              if (activeBtn === 'b') {
                setActiveBtn(null);
                if (onButtonUpB) onButtonUpB();
              }
            }}
            onPointerCancel={() => {
              setActiveBtn(null);
              if (onButtonUpB) onButtonUpB();
            }}
            className={`absolute bottom-1 w-10 h-10 sm:w-11 sm:h-11 rounded-full flex items-center justify-center font-black text-sm sm:text-base shadow-lg cursor-pointer transition-all duration-75 active:scale-90 touch-none select-none ${
              activeBtn === 'b'
                ? 'bg-[#DE2626] text-white border-2 border-red-400 shadow-[0_0_18px_rgba(222,38,38,0.9)] scale-95'
                : 'bg-white text-black border-2 border-white shadow-[0_4px_12px_rgba(255,255,255,0.25)] hover:border-zinc-300'
            }`}
            title="B: Sword Slash / Charge Spin"
          >
            B
          </button>

          {/* A Button (Right) */}
          <button
            type="button"
            onPointerDown={e => {
              e.preventDefault();
              e.stopPropagation();
              setActiveBtn('a');
              onButtonPressA();
            }}
            onPointerUp={() => setActiveBtn(null)}
            onPointerLeave={() => setActiveBtn(null)}
            onPointerCancel={() => setActiveBtn(null)}
            className={`absolute right-1 w-10 h-10 sm:w-11 sm:h-11 rounded-full flex items-center justify-center font-black text-sm sm:text-base shadow-lg cursor-pointer transition-all duration-75 active:scale-90 touch-none select-none ${
              activeBtn === 'a'
                ? 'bg-[#DE2626] text-white border-2 border-red-400 shadow-[0_0_18px_rgba(222,38,38,0.9)] scale-95'
                : 'bg-white text-black border-2 border-white shadow-[0_4px_12px_rgba(255,255,255,0.25)] hover:border-zinc-300'
            }`}
            title="A: Main Action / Interact"
          >
            A
          </button>
        </div>
      </div>
    </div>
  );
};
