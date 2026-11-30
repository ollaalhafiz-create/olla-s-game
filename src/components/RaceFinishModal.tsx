import { Award, Coins, Home, RotateCcw, ShoppingBag, Trophy } from 'lucide-react';
import { getMapSpec } from '../data/catalog';
import type { RaceFinishDetails } from '../types/game';
import { formatRaceTime } from '../utils/timeFormat';

interface RaceFinishModalProps {
  result: RaceFinishDetails;
  totalCoins: number;
  onRestart: () => void;
  onOpenGarage: () => void;
  onExitToTitle: () => void;
}

const RANK_LABELS = [
  'المركز الأول',
  'المركز الثاني',
  'المركز الثالث',
  'المركز الرابع',
  'المركز الخامس',
];

export function RaceFinishModal({
  result,
  totalCoins,
  onRestart,
  onOpenGarage,
  onExitToTitle,
}: RaceFinishModalProps) {
  const rankLabel = RANK_LABELS[result.position - 1] ?? `المركز ${result.position}`;
  const isPodium = result.position <= 3;
  const mapSpec = getMapSpec(result.mapId);
  const totalEarned = result.coinsEarned + result.bonusCoinsEarned;

  return (
    <div className="fixed inset-0 z-30 flex items-center justify-center bg-[#06080d]/84 p-4">
      <div className="relative overflow-hidden w-full max-w-md rounded-lg bg-[#0d1118] border border-white/20 p-6 shadow-2xl">
        <div
          aria-hidden="true"
          className="absolute top-0 left-0 right-0 h-[2px] bg-gradient-to-r from-amber-500 via-slate-200 to-amber-500"
        />

        <div className="flex items-center justify-between gap-3 mb-4">
          <div className="flex items-center gap-3">
            <div
              className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-md border ${
                result.position === 1
                  ? 'bg-amber-500/15 border-amber-400/70 text-amber-300'
                  : isPodium
                    ? 'bg-slate-800 border-slate-500 text-slate-200'
                    : 'bg-slate-900 border-slate-700 text-slate-400'
              }`}
            >
              {result.position === 1 ? (
                <Trophy className="h-6 w-6" />
              ) : (
                <Award className="h-6 w-6" />
              )}
            </div>
            <div>
              <p className="font-mono-tech tabular-nums text-xs font-bold text-amber-400 mb-0.5">
                نتائج السباق · {result.position} / {result.totalRacers}
              </p>
              <h2 className="text-xl sm:text-2xl font-black text-white leading-tight">
                {rankLabel}
              </h2>
            </div>
          </div>

          <div className="rounded-md bg-[#080a0f] border border-amber-500/40 px-3 py-1.5 text-center">
            <div className="flex items-center justify-center gap-1 text-amber-300 font-mono-tech tabular-nums text-base font-black">
              <Coins className="h-4 w-4" />
              <span>+{totalEarned}</span>
            </div>
            <div className="text-[10px] text-slate-400 font-bold">
              الرصيد: {totalCoins}
            </div>
          </div>
        </div>

        <p className="text-xs text-slate-400 mb-4">
          أنهيت سباق <span className="text-slate-200 font-bold">{mapSpec.nameAr}</span>
          {result.bonusCoinsEarned > 0 && (
            <span>
              {' '}
              (تتضمن{' '}
              <span className="font-mono-tech tabular-nums text-amber-400 font-bold">
                +{result.bonusCoinsEarned}
              </span>{' '}
              مكافآت مهارة أثناء السباق)
            </span>
          )}
          .
        </p>

        <div className="grid grid-cols-3 gap-2 rounded-md bg-[#080a0f] border border-white/10 p-3 mb-5 text-center">
          <div>
            <div className="text-[11px] text-slate-400">الترتيب</div>
            <div className="font-mono-tech tabular-nums text-base font-black text-amber-400">
              {result.position} / {result.totalRacers}
            </div>
          </div>
          <div className="border-x border-white/10">
            <div className="text-[11px] text-slate-400">زمن السباق</div>
            <div className="font-mono-tech tabular-nums text-base font-bold text-white">
              {formatRaceTime(result.raceTimeMs)}
            </div>
          </div>
          <div>
            <div className="text-[11px] text-slate-400">أفضل لفة</div>
            <div className="font-mono-tech tabular-nums text-base font-bold text-emerald-400">
              {result.bestLapMs ? formatRaceTime(result.bestLapMs) : '--:--'}
            </div>
          </div>
        </div>

        <div className="flex flex-col gap-2.5">
          <button
            type="button"
            onClick={onRestart}
            className="flex min-h-[48px] items-center justify-center gap-2 rounded-md bg-red-700 hover:bg-red-600 px-5 py-3 text-base font-black text-white shadow-lg transition-all cursor-pointer"
          >
            <RotateCcw className="h-5 w-5" />
            <span>سباق جديد</span>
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
  );
}
