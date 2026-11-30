import { AlertTriangle, Home, RotateCcw, ShoppingBag } from 'lucide-react';
import type { CrashDetails } from '../types/game';
import { formatRaceTime } from '../utils/timeFormat';

interface CrashModalProps {
  crash: CrashDetails;
  onRestart: () => void;
  onOpenGarage: () => void;
  onExitToTitle: () => void;
}

export function CrashModal({
  crash,
  onRestart,
  onOpenGarage,
  onExitToTitle,
}: CrashModalProps) {
  return (
    <>
      <div className="fixed inset-0 z-20 pointer-events-none bg-red-800 animate-crash-flash" />

      <div className="fixed inset-0 z-30 flex items-center justify-center bg-[#06080d]/84 p-4">
        <div className="relative overflow-hidden w-full max-w-md rounded-lg bg-[#0d1118] border border-red-600/80 p-6 shadow-2xl">
          <div
            aria-hidden="true"
            className="absolute top-0 left-0 right-0 h-[2px] bg-red-600"
          />

          <div className="flex items-center gap-3.5 mb-3">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-md bg-red-900/35 border border-red-600/60 text-red-400">
              <AlertTriangle className="h-6 w-6" />
            </div>
            <div>
              <p className="text-xs font-bold text-red-400 mb-0.5">
                حادث على المضمار
              </p>
              <h2 className="text-xl sm:text-2xl font-black text-white leading-tight">
                {crash.titleAr}
              </h2>
            </div>
          </div>

          <p className="text-sm text-slate-300 mb-5 leading-relaxed">
            {crash.subtitleAr}
          </p>

          <div className="grid grid-cols-3 gap-2 rounded-md bg-[#080a0f] border border-white/10 p-3 mb-5 text-center">
            <div>
              <div className="text-[11px] text-slate-400">الزمن</div>
              <div className="font-mono-tech tabular-nums text-base font-bold text-white">
                {formatRaceTime(crash.raceTimeMs)}
              </div>
            </div>
            <div className="border-x border-white/10">
              <div className="text-[11px] text-slate-400">سرعة الارتطام</div>
              <div className="font-mono-tech tabular-nums text-base font-bold text-red-400">
                {crash.speedKmh} km/h
              </div>
            </div>
            <div>
              <div className="text-[11px] text-slate-400">اللفة</div>
              <div className="font-mono-tech tabular-nums text-base font-bold text-amber-400">
                {crash.lap}
              </div>
            </div>
          </div>

          <div className="flex flex-col gap-2.5">
            <button
              type="button"
              onClick={onRestart}
              className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-md bg-red-700 hover:bg-red-600 active:scale-[0.98] px-6 py-3 text-base font-black text-white shadow-lg transition-all cursor-pointer"
            >
              <RotateCcw className="h-5 w-5" />
              <span>إعادة الدور (Restart)</span>
            </button>

            <div className="flex gap-2.5">
              <button
                type="button"
                onClick={onOpenGarage}
                className="flex min-h-[44px] flex-1 items-center justify-center gap-2 rounded-md bg-slate-800 hover:bg-slate-700 border border-slate-600 px-4 py-2 text-sm font-bold text-white transition-colors cursor-pointer"
              >
                <ShoppingBag className="h-4 w-4 text-amber-400" />
                <span>المتجر والجراج</span>
              </button>

              <button
                type="button"
                onClick={onExitToTitle}
                className="flex min-h-[44px] items-center justify-center gap-2 rounded-md bg-slate-900 hover:bg-slate-800 border border-slate-700 px-4 py-2 text-sm font-bold text-slate-200 transition-colors cursor-pointer"
              >
                <Home className="h-4 w-4" />
                <span>الرئيسية</span>
              </button>
            </div>
          </div>
        </div>
      </div>
    </>
  );
}
