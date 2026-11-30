import {
  Coins,
  Flag,
  Settings,
  ShoppingBag,
  Sliders,
  Users,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { getBikeSpec, getMapSpec, getRiderSpec } from '../data/catalog';
import type { PlayerProgress } from '../types/game';

interface TitleScreenProps {
  progress: PlayerProgress;
  onStart: () => void;
  onOpenMultiplayer: () => void;
  onOpenGarage: () => void;
  onOpenSettings: () => void;
  onOpenCustomize: () => void;
  muted: boolean;
  onToggleMute: () => void;
}

export function TitleScreen({
  progress,
  onStart,
  onOpenMultiplayer,
  onOpenGarage,
  onOpenSettings,
  onOpenCustomize,
  muted,
  onToggleMute,
}: TitleScreenProps) {
  const equippedMap = getMapSpec(progress.equippedMap);
  const equippedBike = getBikeSpec(progress.equippedBike);
  const equippedRider = getRiderSpec(progress.equippedRider);

  return (
    <div className="fixed inset-0 z-20 pointer-events-none flex flex-col justify-between p-4 sm:p-7">
      {/* Subtle perimeter contrast scrim */}
      <div
        aria-hidden="true"
        className="fixed inset-0 pointer-events-none"
        style={{
          background:
            'radial-gradient(circle at 60% 50%, rgba(10,14,22,0) 44%, rgba(6,8,12,0.58) 100%)',
        }}
      />

      {/* Top Bar */}
      <div className="relative z-10 flex items-center justify-between gap-3">
        <div className="pointer-events-auto flex items-center gap-2.5 rounded-md bg-[#090c12]/88 border border-white/15 px-3.5 py-2 text-xs text-slate-200 shadow-lg">
          <span className="font-bold text-white">{equippedMap.nameAr}</span>
          <span aria-hidden="true" className="text-slate-500">·</span>
          <span className="text-slate-300">{equippedBike.nameAr}</span>
          <span aria-hidden="true" className="hidden sm:inline text-slate-500">·</span>
          <span className="hidden sm:inline text-slate-400">{equippedRider.nameAr}</span>
        </div>

        <div className="flex items-center gap-2">
          <div className="pointer-events-auto flex h-11 items-center gap-2 rounded-md bg-[#090c12]/88 border border-white/15 px-3.5 shadow-lg">
            <Coins className="h-4 w-4 text-amber-400" />
            <span className="font-mono-tech tabular-nums text-sm font-black text-white">
              {progress.coins}
            </span>
          </div>

          <button
            type="button"
            onClick={onOpenSettings}
            aria-label="الإعدادات"
            className="pointer-events-auto flex h-11 w-11 items-center justify-center rounded-md bg-[#090c12]/88 border border-white/15 text-slate-200 hover:border-white/40 hover:text-white transition-colors cursor-pointer"
          >
            <Settings className="h-5 w-5" />
          </button>

          <button
            type="button"
            onClick={onToggleMute}
            aria-label={muted ? 'تشغيل الصوت' : 'كتم الصوت'}
            className="pointer-events-auto flex h-11 w-11 items-center justify-center rounded-md bg-[#090c12]/88 border border-white/15 text-slate-200 hover:border-white/40 hover:text-white transition-colors cursor-pointer"
          >
            {muted ? (
              <VolumeX className="h-5 w-5" />
            ) : (
              <Volume2 className="h-5 w-5" />
            )}
          </button>
        </div>
      </div>

      {/* Main Motorsport Entry Card */}
      <div className="relative z-10 flex flex-col items-start max-w-xl my-auto">
        <div className="pointer-events-auto relative overflow-hidden rounded-lg bg-[#090c12]/90 border border-white/15 p-5 sm:p-6 shadow-2xl">
          <div
            aria-hidden="true"
            className="absolute top-0 left-0 right-0 h-[2px] bg-gradient-to-r from-red-600 via-slate-200 to-red-600"
          />

          <div className="mb-3">
            <p className="font-mono-tech text-xs font-bold tracking-[0.22em] text-red-500 uppercase mb-1">
              APEX PRO GP
            </p>
            <h1 className="text-2xl sm:text-4xl font-black text-white leading-tight tracking-tight">
              بطولة سباق الدراجات ثلاثية الأبعاد
            </h1>
          </div>

          <p className="text-sm text-slate-300 leading-relaxed mb-5">
            نافس متسابقين أذكياء أو تسابق مباشرة مع صديقك على حلبات احترافية بفيزياء قيادة واقعية.
            اجمع العملات من السباقات والحركات الاحترافية لترقية دراجتك.
          </p>

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={onStart}
              className="flex min-h-[48px] flex-1 min-w-[165px] items-center justify-center gap-2 rounded-md bg-red-700 hover:bg-red-600 active:scale-[0.98] border border-red-400/40 px-5 py-2.5 text-base font-black text-white shadow-lg transition-all cursor-pointer whitespace-nowrap"
            >
              <Flag className="h-4 w-4" />
              <span>ابدأ السباق</span>
            </button>

            <button
              type="button"
              onClick={onOpenMultiplayer}
              className="flex min-h-[48px] items-center justify-center gap-2 rounded-md bg-slate-800/95 hover:bg-slate-700 border border-amber-500/40 px-4 py-2.5 text-sm font-bold text-white transition-colors cursor-pointer whitespace-nowrap"
            >
              <Users className="h-4 w-4 text-amber-400" />
              <span>سباق مع صديق</span>
            </button>

            <button
              type="button"
              onClick={onOpenGarage}
              className="flex min-h-[48px] items-center justify-center gap-2 rounded-md bg-slate-800/95 hover:bg-slate-700 border border-slate-600 px-4 py-2.5 text-sm font-bold text-white transition-colors cursor-pointer whitespace-nowrap"
            >
              <ShoppingBag className="h-4 w-4 text-amber-400" />
              <span>المتجر والجراج</span>
            </button>

            <button
              type="button"
              onClick={onOpenCustomize}
              className="flex min-h-[48px] items-center justify-center gap-2 rounded-md bg-slate-900/95 hover:bg-slate-800 border border-slate-700 px-4 py-2.5 text-sm font-bold text-slate-200 transition-colors cursor-pointer whitespace-nowrap"
            >
              <Sliders className="h-4 w-4 text-slate-300" />
              <span>تخصيص التحكم</span>
            </button>
          </div>
        </div>
      </div>

      {/* Single flat control hint line */}
      <div className="relative z-10 flex justify-center">
        <div className="rounded-md bg-[#090c12]/88 border border-white/10 px-4 py-1.5 text-xs text-slate-300">
          اللمس: يسار للتوجيه · يمين للسرعة والفرملة &nbsp;|&nbsp; لوحة المفاتيح: WASD / الأسهم · Space فرملة · Esc إيقاف مؤقت
        </div>
      </div>
    </div>
  );
}
