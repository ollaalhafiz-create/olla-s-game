import {
  Home,
  Monitor,
  Play,
  RotateCcw,
  ShoppingBag,
  Sliders,
} from 'lucide-react';

interface PauseModalProps {
  onResume: () => void;
  onRestart: () => void;
  onOpenGarage: () => void;
  onOpenSettings: () => void;
  onOpenCustomize: () => void;
  onExitToTitle: () => void;
}

export function PauseModal({
  onResume,
  onRestart,
  onOpenGarage,
  onOpenSettings,
  onOpenCustomize,
  onExitToTitle,
}: PauseModalProps) {
  return (
    <div className="fixed inset-0 z-30 flex items-center justify-center bg-[#06080d]/82 p-4">
      <div className="w-full max-w-sm rounded-lg bg-[#0d1118] border border-white/15 p-6 shadow-2xl">
        <h2 className="text-xl font-black text-white text-center mb-1">
          السباق متوقف مؤقتاً
        </h2>
        <p className="text-xs text-slate-400 text-center mb-5">
          استأنف السباق أو اضبط أزرار التحكم والجودة
        </p>

        <div className="flex flex-col gap-2.5">
          <button
            type="button"
            onClick={onResume}
            className="flex min-h-[46px] items-center justify-center gap-2 rounded-md bg-red-700 hover:bg-red-600 px-5 py-2.5 text-base font-extrabold text-white transition-colors cursor-pointer"
          >
            <Play className="h-4 w-4 fill-current" />
            <span>استئناف السباق</span>
          </button>

          <button
            type="button"
            onClick={onOpenSettings}
            className="flex min-h-[44px] items-center justify-center gap-2 rounded-md bg-slate-800 hover:bg-slate-700 border border-slate-600 px-5 py-2 text-sm font-bold text-white transition-colors cursor-pointer"
          >
            <Monitor className="h-4 w-4 text-red-400" />
            <span>الإعدادات وجودة الرسوميات</span>
          </button>

          <button
            type="button"
            onClick={onOpenGarage}
            className="flex min-h-[44px] items-center justify-center gap-2 rounded-md bg-slate-800 hover:bg-slate-700 border border-slate-600 px-5 py-2 text-sm font-bold text-white transition-colors cursor-pointer"
          >
            <ShoppingBag className="h-4 w-4 text-amber-400" />
            <span>المتجر والجراج</span>
          </button>

          <button
            type="button"
            onClick={onOpenCustomize}
            className="flex min-h-[44px] items-center justify-center gap-2 rounded-md bg-slate-800 hover:bg-slate-700 border border-slate-600 px-5 py-2 text-sm font-bold text-slate-100 transition-colors cursor-pointer"
          >
            <Sliders className="h-4 w-4 text-slate-300" />
            <span>تخصيص التحكم</span>
          </button>

          <button
            type="button"
            onClick={onRestart}
            className="flex min-h-[44px] items-center justify-center gap-2 rounded-md bg-slate-800 hover:bg-slate-700 border border-slate-600 px-5 py-2 text-sm font-bold text-slate-100 transition-colors cursor-pointer"
          >
            <RotateCcw className="h-4 w-4 text-slate-300" />
            <span>إعادة الدور</span>
          </button>

          <button
            type="button"
            onClick={onExitToTitle}
            className="flex min-h-[42px] items-center justify-center gap-2 rounded-md bg-transparent hover:bg-slate-800 border border-slate-700/80 px-5 py-2 text-sm font-bold text-slate-300 transition-colors cursor-pointer"
          >
            <Home className="h-4 w-4" />
            <span>القائمة الرئيسية</span>
          </button>
        </div>
      </div>
    </div>
  );
}
