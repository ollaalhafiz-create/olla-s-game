import { memo, useEffect, useRef, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Minus,
  RotateCw,
} from 'lucide-react';
import type { ControlButtonId, ControlsLayout, InputState } from '../types/game';

interface TouchControlsProps {
  layout: ControlsLayout;
  onInputChange: (key: keyof InputState, pressed: boolean) => void;
}

const BUTTON_META: Record<
  ControlButtonId,
  {
    label: string;
    sub: string;
    basePx: number;
    accentBar: string;
    restClass: string;
    activeClass: string;
  }
> = {
  left: {
    label: 'يسار',
    sub: 'LEFT',
    basePx: 78,
    accentBar: 'bg-slate-400/70',
    restClass: 'border-slate-500/45 bg-[#090c12]/84 text-slate-100',
    activeClass: 'border-white bg-slate-200 text-slate-950 scale-[0.96]',
  },
  right: {
    label: 'يمين',
    sub: 'RIGHT',
    basePx: 78,
    accentBar: 'bg-slate-400/70',
    restClass: 'border-slate-500/45 bg-[#090c12]/84 text-slate-100',
    activeClass: 'border-white bg-slate-200 text-slate-950 scale-[0.96]',
  },
  brake: {
    label: 'فرملة',
    sub: 'BRAKE',
    basePx: 76,
    accentBar: 'bg-red-600',
    restClass: 'border-red-700/55 bg-[#090c12]/86 text-slate-100',
    activeClass: 'border-red-400 bg-red-700 text-white scale-[0.96]',
  },
  stunt: {
    label: 'شقلبة',
    sub: 'FLIP',
    basePx: 70,
    accentBar: 'bg-amber-400',
    restClass: 'border-amber-500/55 bg-[#090c12]/86 text-amber-300',
    activeClass: 'border-amber-200 bg-amber-500 text-slate-950 scale-[0.96]',
  },
  gas: {
    label: 'انطلاق',
    sub: 'GAS',
    basePx: 88,
    accentBar: 'bg-emerald-500',
    restClass: 'border-slate-400/55 bg-[#090c12]/86 text-white',
    activeClass: 'border-emerald-300 bg-emerald-600 text-white scale-[0.96]',
  },
};

export const TouchControls = memo(function TouchControls({
  layout,
  onInputChange,
}: TouchControlsProps) {
  const [pressed, setPressed] = useState<Record<ControlButtonId, boolean>>({
    left: false,
    right: false,
    gas: false,
    brake: false,
    stunt: false,
  });

  const activePointers = useRef<Record<ControlButtonId, number | null>>({
    left: null,
    right: null,
    gas: null,
    brake: null,
    stunt: null,
  });

  useEffect(() => {
    return () => {
      onInputChange('left', false);
      onInputChange('right', false);
      onInputChange('gas', false);
      onInputChange('brake', false);
      onInputChange('stunt', false);
    };
  }, [onInputChange]);

  const handlePress = (
    id: ControlButtonId,
    e: React.PointerEvent<HTMLButtonElement>
  ) => {
    e.preventDefault();
    e.stopPropagation();
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // Ignore if pointer capture unsupported
    }
    activePointers.current[id] = e.pointerId;
    setPressed((prev) => (prev[id] ? prev : { ...prev, [id]: true }));
    onInputChange(id, true);
  };

  const handleRelease = (
    id: ControlButtonId,
    e: React.PointerEvent<HTMLButtonElement>
  ) => {
    if (activePointers.current[id] !== e.pointerId) return;
    activePointers.current[id] = null;
    setPressed((prev) => (!prev[id] ? prev : { ...prev, [id]: false }));
    onInputChange(id, false);
  };

  const renderIcon = (id: ControlButtonId) => {
    switch (id) {
      case 'left':
        return <ChevronLeft className="h-7 w-7 stroke-[2.5]" />;
      case 'right':
        return <ChevronRight className="h-7 w-7 stroke-[2.5]" />;
      case 'gas':
        return <ChevronUp className="h-7 w-7 stroke-[2.75]" />;
      case 'brake':
        return <Minus className="h-7 w-7 stroke-[3]" />;
      case 'stunt':
        return <RotateCw className="h-6 w-6 stroke-[2.6]" />;
    }
  };

  return (
    <div
      dir="ltr"
      className="fixed inset-0 z-10 pointer-events-none select-none touch-none"
    >
      {(['left', 'right', 'brake', 'stunt', 'gas'] as ControlButtonId[]).map(
        (id) => {
          const cfg = layout[id];
          const meta = BUTTON_META[id];
          const sizePx = Math.round(meta.basePx * cfg.scale);
          const isActive = pressed[id];

          return (
            <button
              key={id}
              type="button"
              aria-label={meta.label}
              onPointerDown={(e) => handlePress(id, e)}
              onPointerUp={(e) => handleRelease(id, e)}
              onPointerCancel={(e) => handleRelease(id, e)}
              onLostPointerCapture={(e) => handleRelease(id, e)}
              onContextMenu={(e) => e.preventDefault()}
              style={{
                left: `${cfg.xPct}%`,
                top: `${cfg.yPct}%`,
                width: `${sizePx}px`,
                height: `${sizePx}px`,
                transform: 'translate(-50%, -50%)',
              }}
              className={`pointer-events-auto absolute overflow-hidden flex flex-col items-center justify-center rounded-md border shadow-xl transition-transform duration-75 cursor-pointer touch-none ${
                isActive ? meta.activeClass : meta.restClass
              }`}
            >
              <span
                aria-hidden="true"
                className={`absolute top-0 left-0 right-0 h-[2px] ${meta.accentBar}`}
              />
              {renderIcon(id)}
              <span className="font-mono-tech text-[10px] font-bold tracking-[0.14em] leading-none mt-0.5">
                {meta.sub}
              </span>
            </button>
          );
        }
      )}
    </div>
  );
});
