import { useRef, useState } from 'react';
import {
  Check,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Minus,
  Move,
  RotateCcw,
  RotateCw,
  X,
} from 'lucide-react';
import type { ControlButtonId, ControlsLayout } from '../types/game';
import { cloneLayout, DEFAULT_CONTROLS_LAYOUT } from '../utils/controlsStorage';

interface ControlsCustomizerModalProps {
  initialLayout: ControlsLayout;
  forceLandscape?: boolean;
  onSave: (layout: ControlsLayout) => void;
  onCancel: () => void;
}

const LABELS: Record<
  ControlButtonId,
  { ar: string; sub: string; basePx: number; color: string }
> = {
  left: {
    ar: 'توجيه يسار',
    sub: 'LEFT',
    basePx: 78,
    color: 'border-slate-400 bg-[#0b0e14]/92 text-slate-100',
  },
  right: {
    ar: 'توجيه يمين',
    sub: 'RIGHT',
    basePx: 78,
    color: 'border-slate-400 bg-[#0b0e14]/92 text-slate-100',
  },
  brake: {
    ar: 'فرملة / خلف',
    sub: 'BRAKE',
    basePx: 76,
    color: 'border-red-500/80 bg-[#0b0e14]/92 text-slate-100',
  },
  stunt: {
    ar: 'شقلبة هوائية',
    sub: 'FLIP',
    basePx: 70,
    color: 'border-amber-500/85 bg-[#0b0e14]/92 text-amber-300',
  },
  gas: {
    ar: 'انطلاق (Gas)',
    sub: 'GAS',
    basePx: 88,
    color: 'border-emerald-500/80 bg-[#0b0e14]/92 text-white',
  },
};

export function ControlsCustomizerModal({
  initialLayout,
  forceLandscape = false,
  onSave,
  onCancel,
}: ControlsCustomizerModalProps) {
  const [draft, setDraft] = useState<ControlsLayout>(() =>
    cloneLayout(initialLayout)
  );
  const [selectedId, setSelectedId] = useState<ControlButtonId>('gas');
  const draggingRef = useRef<{
    id: ControlButtonId;
    pointerId: number;
  } | null>(null);

  const handlePointerDown = (
    id: ControlButtonId,
    e: React.PointerEvent<HTMLButtonElement>
  ) => {
    e.preventDefault();
    e.stopPropagation();
    setSelectedId(id);
    draggingRef.current = { id, pointerId: e.pointerId };
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // Ignore
    }
  };

  const handlePointerMove = (
    id: ControlButtonId,
    e: React.PointerEvent<HTMLButtonElement>
  ) => {
    if (
      !draggingRef.current ||
      draggingRef.current.id !== id ||
      draggingRef.current.pointerId !== e.pointerId
    ) {
      return;
    }
    const w = Math.max(1, window.innerWidth);
    const h = Math.max(1, window.innerHeight);
    const rawX = forceLandscape ? (e.clientY / h) * 100 : (e.clientX / w) * 100;
    const rawY = forceLandscape
      ? (1 - e.clientX / w) * 100
      : (e.clientY / h) * 100;
    const xPct = Math.max(6, Math.min(94, rawX));
    const yPct = Math.max(14, Math.min(90, rawY));

    setDraft((prev) => ({
      ...prev,
      [id]: {
        ...prev[id],
        xPct: Math.round(xPct * 10) / 10,
        yPct: Math.round(yPct * 10) / 10,
      },
    }));
  };

  const handlePointerUp = (
    id: ControlButtonId,
    e: React.PointerEvent<HTMLButtonElement>
  ) => {
    if (
      draggingRef.current &&
      draggingRef.current.id === id &&
      draggingRef.current.pointerId === e.pointerId
    ) {
      draggingRef.current = null;
    }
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

  const selectedCfg = draft[selectedId];
  const selectedScalePct = Math.round(selectedCfg.scale * 100);

  return (
    <div className="fixed inset-0 z-40 bg-[#06080d]/78 select-none touch-none">
      <div className="relative z-20 mx-auto mt-3 max-w-3xl px-3">
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg bg-[#0d1118] border border-slate-700/80 px-4 py-3 shadow-2xl">
          <div className="flex items-center gap-2.5">
            <Move className="h-5 w-5 text-slate-300 shrink-0" />
            <div>
              <h2 className="text-sm sm:text-base font-extrabold text-white leading-tight">
                تخصيص أزرار التحكم باللمس
              </h2>
              <p className="text-xs text-slate-400">
                اسحب أي زر لتغيير مكانه، ثم اضبط حجمه من الشريط
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3 flex-1 min-w-[200px] max-w-xs">
            <span className="text-xs font-bold text-slate-300 shrink-0">
              حجم ({LABELS[selectedId].ar}):
            </span>
            <input
              type="range"
              min={70}
              max={150}
              step={5}
              value={selectedScalePct}
              onChange={(e) => {
                const nextScale = Number(e.target.value) / 100;
                setDraft((prev) => ({
                  ...prev,
                  [selectedId]: { ...prev[selectedId], scale: nextScale },
                }));
              }}
              className="w-full accent-slate-200 cursor-pointer"
            />
            <span className="font-mono-tech tabular-nums text-xs font-bold text-white w-10 text-left">
              {selectedScalePct}%
            </span>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setDraft(cloneLayout(DEFAULT_CONTROLS_LAYOUT))}
              className="flex h-10 items-center gap-1.5 rounded-md bg-slate-800 hover:bg-slate-700 border border-slate-600 px-3 text-xs font-bold text-slate-200 cursor-pointer"
            >
              <RotateCcw className="h-4 w-4" />
              <span>افتراضي</span>
            </button>

            <button
              type="button"
              onClick={onCancel}
              className="flex h-10 items-center gap-1 rounded-md bg-slate-800 hover:bg-slate-700 border border-slate-600 px-3 text-xs font-bold text-slate-300 cursor-pointer"
            >
              <X className="h-4 w-4" />
              <span>إلغاء</span>
            </button>

            <button
              type="button"
              onClick={() => onSave(draft)}
              className="flex h-10 items-center gap-1.5 rounded-md bg-slate-100 hover:bg-white px-4 text-xs font-extrabold text-slate-950 shadow-lg cursor-pointer"
            >
              <Check className="h-4 w-4 stroke-[2.8]" />
              <span>حفظ</span>
            </button>
          </div>
        </div>
      </div>

      <div dir="ltr" className="fixed inset-0 z-10 pointer-events-none">
        {(['left', 'right', 'brake', 'stunt', 'gas'] as ControlButtonId[]).map(
          (id) => {
            const cfg = draft[id];
            const meta = LABELS[id];
            const sizePx = Math.round(meta.basePx * cfg.scale);
            const isSelected = selectedId === id;

            return (
              <button
                key={id}
                type="button"
                onPointerDown={(e) => handlePointerDown(id, e)}
                onPointerMove={(e) => handlePointerMove(id, e)}
                onPointerUp={(e) => handlePointerUp(id, e)}
                onPointerCancel={(e) => handlePointerUp(id, e)}
                style={{
                  left: `${cfg.xPct}%`,
                  top: `${cfg.yPct}%`,
                  width: `${sizePx}px`,
                  height: `${sizePx}px`,
                  transform: 'translate(-50%, -50%)',
                }}
                className={`pointer-events-auto absolute flex flex-col items-center justify-center rounded-md border shadow-2xl cursor-grab active:cursor-grabbing touch-none ${
                  meta.color
                } ${
                  isSelected
                    ? 'ring-2 ring-white scale-[1.03]'
                    : 'opacity-85'
                }`}
              >
                {renderIcon(id)}
                <span className="font-mono-tech text-[10px] font-bold tracking-[0.14em] mt-0.5">
                  {meta.sub}
                </span>
              </button>
            );
          }
        )}
      </div>
    </div>
  );
}
