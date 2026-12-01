import {
  CloudRain,
  Coins,
  Eye,
  Pause,
  RotateCw,
  ShieldAlert,
  Snowflake,
  Sun,
  Volume2,
  VolumeX,
  Zap,
} from 'lucide-react';
import type { BonusCoinEvent, TelemetryData } from '../types/game';
import { formatRaceTime } from '../utils/timeFormat';

interface GameHUDProps {
  telemetry: TelemetryData;
  muted: boolean;
  bonusToast: BonusCoinEvent | null;
  sessionBonusCoins: number;
  multiplayerDisconnected: boolean;
  onToggleMute: () => void;
  onPause: () => void;
}

export function GameHUD({
  telemetry,
  muted,
  bonusToast,
  sessionBonusCoins,
  multiplayerDisconnected,
  onToggleMute,
  onPause,
}: GameHUDProps) {
  const maxGaugeKmh = 400;
  const speedClamped = Math.min(maxGaugeKmh, telemetry.speedKmh);
  const speedFrac = speedClamped / maxGaugeKmh;
  const arcLen = 125.66;
  const dashOffset = arcLen * (1 - speedFrac);

  const leanClamped = Math.max(-40, Math.min(40, telemetry.leanAngleDeg));
  const leanBarPos = 50 + (leanClamped / 40) * 44;

  const posOrdinal =
    telemetry.position === 1
      ? '1st'
      : telemetry.position === 2
        ? '2nd'
        : telemetry.position === 3
          ? '3rd'
          : `${telemetry.position}th`;

  const weatherLabel =
    telemetry.weather === 'rain'
      ? 'أمطار'
      : telemetry.weather === 'snow'
        ? 'ثلوج'
        : 'صافي';

  return (
    <div className="fixed inset-0 z-10 pointer-events-none flex flex-col justify-between p-3 sm:p-4">
      {/* Top Perimeter Telemetry Cluster */}
      <div className="relative z-10 flex items-start justify-between gap-3">
        <div className="flex flex-col gap-1.5">
          <div className="flex items-center gap-3.5 rounded-md bg-[#090c12]/88 border border-white/15 px-3.5 py-2 shadow-lg">
            <div>
              <div className="text-[10px] font-bold text-slate-400 leading-none mb-1">
                الترتيب
              </div>
              <div className="font-mono-tech tabular-nums text-lg sm:text-xl font-black text-amber-400 leading-none">
                {posOrdinal}{' '}
                <span className="text-xs font-bold text-slate-400">
                  / {telemetry.totalRacers}
                </span>
              </div>
            </div>

            <div className="h-7 w-px bg-white/12" />

            <div>
              <div className="text-[10px] font-bold text-slate-400 leading-none mb-1">
                اللفة
              </div>
              <div className="font-mono-tech tabular-nums text-base sm:text-lg font-bold text-white leading-none">
                {telemetry.lap}{' '}
                <span className="text-xs text-slate-400">
                  / {telemetry.totalLaps}
                </span>
              </div>
            </div>

            <div className="h-7 w-px bg-white/12" />

            <div>
              <div className="text-[10px] font-bold text-slate-400 leading-none mb-1">
                الزمن
              </div>
              <div className="font-mono-tech tabular-nums text-base sm:text-lg font-bold text-white leading-none">
                {formatRaceTime(telemetry.raceTimeMs)}
              </div>
            </div>

            {sessionBonusCoins > 0 && (
              <>
                <div className="h-7 w-px bg-white/12" />
                <div>
                  <div className="text-[10px] font-bold text-slate-400 leading-none mb-1">
                    مكافآت
                  </div>
                  <div className="flex items-center gap-1 font-mono-tech tabular-nums text-sm font-black text-amber-400 leading-none">
                    <Coins className="h-3.5 w-3.5" />
                    <span>+{sessionBonusCoins}</span>
                  </div>
                </div>
              </>
            )}

            {telemetry.bestLapMs !== null && (
              <>
                <div className="hidden md:block h-7 w-px bg-white/12" />
                <div className="hidden md:block">
                  <div className="text-[10px] font-bold text-slate-400 leading-none mb-1">
                    أفضل لفة
                  </div>
                  <div className="font-mono-tech tabular-nums text-sm font-bold text-emerald-400 leading-none">
                    {formatRaceTime(telemetry.bestLapMs)}
                  </div>
                </div>
              </>
            )}
          </div>

          {/* Compact Weather, Grip, Visibility & Level Penalty Strip */}
          <div className="flex flex-wrap items-center gap-2 rounded-md bg-[#090c12]/84 border border-white/12 px-3 py-1 text-[11px] font-bold text-slate-200 shadow">
            <span className="flex items-center gap-1">
              {telemetry.weather === 'rain' ? (
                <CloudRain className="h-3.5 w-3.5 text-sky-400" />
              ) : telemetry.weather === 'snow' ? (
                <Snowflake className="h-3.5 w-3.5 text-blue-200" />
              ) : (
                <Sun className="h-3.5 w-3.5 text-amber-300" />
              )}
              <span>{weatherLabel}</span>
            </span>
            <span className="text-slate-600">|</span>
            <span
              className={`font-mono-tech tabular-nums ${
                telemetry.gripPct < 75 ? 'text-amber-300' : 'text-emerald-300'
              }`}
            >
              التماسك {telemetry.gripPct}%
            </span>
            <span className="text-slate-600">|</span>
            <span className="flex items-center gap-1 font-mono-tech tabular-nums text-slate-300">
              <Eye className="h-3 w-3 text-slate-400" />
              {telemetry.visibilityPct}%
            </span>
            <span className="text-slate-600">|</span>
            <span className="text-red-300">
              عقوبة المستوى {telemetry.penaltyLevel}
            </span>
          </div>
        </div>

        {/* Center Track Status Warnings & Bonus Coin Toast */}
        <div className="flex flex-col items-center gap-1.5">
          {bonusToast && (
            <div
              key={bonusToast.id}
              className="flex items-center gap-1.5 rounded-md bg-amber-500 border border-amber-300 px-3.5 py-1 text-xs font-black text-slate-950 shadow-xl"
            >
              <Coins className="h-3.5 w-3.5 shrink-0" />
              <span className="font-mono-tech tabular-nums">
                +{bonusToast.coins}
              </span>
              <span>· {bonusToast.labelAr}</span>
            </div>
          )}

          {multiplayerDisconnected && (
            <div className="rounded-md bg-slate-900/95 border border-red-500/60 px-3.5 py-1 text-xs font-bold text-red-200 shadow-lg">
              انقطع اتصال صديقك — يستمر السباق
            </div>
          )}

          {telemetry.onShortcut && !telemetry.airborne && (
            <div className="flex items-center gap-1.5 rounded-md bg-sky-600/95 border border-sky-300/60 px-3.5 py-1 text-xs font-black text-white shadow-lg">
              <Zap className="h-3.5 w-3.5" />
              <span>طريق مختصر +تسارع!</span>
            </div>
          )}

          {telemetry.onPenaltyZone && !telemetry.airborne && (
            <div className="flex items-center gap-1.5 rounded-md bg-red-700/95 border border-red-400/70 px-3.5 py-1 text-xs font-black text-white shadow-lg">
              <ShieldAlert className="h-3.5 w-3.5" />
              <span>منطقة عقوبة (المستوى {telemetry.penaltyLevel}) — تباطؤ!</span>
            </div>
          )}

          {telemetry.onShoulder && !telemetry.onPenaltyZone && !telemetry.airborne && (
            <div className="rounded-md bg-red-700/95 border border-red-400/60 px-3.5 py-1 text-xs font-black text-white shadow-lg">
              تنبيه: خارج حدود الأسفلت
            </div>
          )}

          {telemetry.airborne && (
            <div className="flex items-center gap-1.5 rounded-md bg-amber-500/95 border border-amber-300/60 px-3 py-1 text-xs font-black text-slate-950 shadow-lg">
              <RotateCw className="h-3.5 w-3.5" />
              <span>
                {telemetry.flipCount > 0
                  ? `شقلبة هوائية ×${telemetry.flipCount}! استعد للهبوط`
                  : 'قفزة عالية — اضغط FLIP (Shift/F) للشقلبة!'}
              </span>
            </div>
          )}
        </div>

        {/* Audio & Pause Buttons */}
        <div className="flex items-center gap-2">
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

          <button
            type="button"
            onClick={onPause}
            aria-label="إيقاف مؤقت"
            className="pointer-events-auto flex h-11 items-center gap-1.5 rounded-md bg-[#090c12]/88 border border-white/15 px-3.5 text-sm font-bold text-white hover:border-white/40 transition-colors cursor-pointer"
          >
            <Pause className="h-4 w-4 fill-current" />
            <span className="hidden sm:inline whitespace-nowrap">إيقاف</span>
          </button>
        </div>
      </div>

      {/* Bottom-Center Sharp Motorsport Digital Speedometer */}
      <div className="relative z-10 flex justify-center pb-1">
        <div className="flex flex-col items-center rounded-md bg-[#090c12]/90 border border-white/15 px-4 py-2.5 shadow-xl min-w-[148px]">
          <div className="relative flex items-end justify-center w-32 h-14">
            <svg
              viewBox="0 0 100 54"
              className="w-32 h-14 overflow-visible"
              aria-hidden="true"
            >
              {[0, 0.25, 0.5, 0.75, 1].map((frac) => {
                const ang = Math.PI + frac * Math.PI;
                const x1 = 50 + Math.cos(ang) * 34;
                const y1 = 50 + Math.sin(ang) * 34;
                const x2 = 50 + Math.cos(ang) * 44;
                const y2 = 50 + Math.sin(ang) * 44;
                return (
                  <line
                    key={frac}
                    x1={x1}
                    y1={y1}
                    x2={x2}
                    y2={y2}
                    stroke="#475569"
                    strokeWidth="1.5"
                  />
                );
              })}

              <path
                d="M 10 50 A 40 40 0 0 1 90 50"
                fill="none"
                stroke="#1e293b"
                strokeWidth="6"
                strokeLinecap="butt"
              />
              <path
                d="M 10 50 A 40 40 0 0 1 90 50"
                fill="none"
                stroke={speedClamped > 240 ? '#dc2626' : '#e2e8f0'}
                strokeWidth="6"
                strokeLinecap="butt"
                strokeDasharray={arcLen}
                strokeDashoffset={dashOffset}
              />
            </svg>

            <div className="absolute bottom-0 flex items-baseline gap-1">
              <span className="font-mono-tech tabular-nums text-2xl font-black text-white leading-none">
                {telemetry.speedKmh}
              </span>
              <span className="font-mono-tech text-[10px] font-bold text-slate-400">
                KM/H
              </span>
            </div>
          </div>

          <div className="mt-2 flex items-center gap-2.5 w-full pt-1.5 border-t border-white/10">
            <span className="font-mono-tech tabular-nums rounded-sm bg-red-700 px-1.5 py-0.5 text-[10px] font-bold text-white">
              G{telemetry.gear}
            </span>

            <div className="relative h-1.5 flex-1 bg-slate-800 overflow-hidden">
              <div className="absolute left-1/2 top-0 bottom-0 w-px bg-slate-500" />
              <div
                className="absolute top-0 bottom-0 w-2 -ml-1 bg-slate-100"
                style={{ left: `${leanBarPos}%` }}
              />
            </div>

            <span className="font-mono-tech tabular-nums text-[10px] text-slate-300 w-7 text-left">
              {Math.abs(telemetry.leanAngleDeg)}°
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}
