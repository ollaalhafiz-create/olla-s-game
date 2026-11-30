import { useState } from 'react';
import {
  Check,
  Copy,
  Flag,
  Link2,
  Loader2,
  Plus,
  Users,
  X,
} from 'lucide-react';
import { getBikeSpec, getMapSpec, getRiderSpec } from '../data/catalog';
import type { PeerSessionStatus } from '../multiplayer/PeerRaceClient';
import type { BikeId, MapId, MultiplayerRole, RiderId } from '../types/game';

interface MultiplayerModalProps {
  sessionStatus: PeerSessionStatus;
  role: MultiplayerRole | null;
  roomCode: string;
  errorMessage: string | null;
  equippedMap: MapId;
  remoteLoadout: { bikeId: BikeId; riderId: RiderId } | null;
  onCreateRoom: () => void;
  onJoinRoom: (code: string) => void;
  onHostStartRace: () => void;
  onClose: () => void;
}

export function MultiplayerModal({
  sessionStatus,
  role,
  roomCode,
  errorMessage,
  equippedMap,
  remoteLoadout,
  onCreateRoom,
  onJoinRoom,
  onHostStartRace,
  onClose,
}: MultiplayerModalProps) {
  const [tab, setTab] = useState<'create' | 'join'>(
    role === 'guest' ? 'join' : 'create'
  );
  const [joinCode, setJoinCode] = useState('');
  const [copied, setCopied] = useState(false);

  const mapSpec = getMapSpec(equippedMap);
  const isConnected = sessionStatus === 'connected';
  const isWaiting = sessionStatus === 'waiting' || sessionStatus === 'creating';
  const isConnecting = sessionStatus === 'connecting';

  const handleCopy = () => {
    if (!roomCode) return;
    try {
      void navigator.clipboard.writeText(roomCode);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // Ignore clipboard failure
    }
  };

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-[#06080d]/92 p-3 sm:p-5">
      <div className="relative overflow-hidden flex flex-col w-full max-w-lg rounded-lg bg-[#0d1118] border border-white/15 shadow-2xl">
        <div
          aria-hidden="true"
          className="h-[2px] w-full bg-gradient-to-r from-red-600 via-slate-200 to-red-600"
        />

        {/* Header */}
        <div className="flex items-center justify-between gap-3 border-b border-white/10 bg-[#090c12] px-5 py-3.5">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-md bg-red-700/20 border border-red-500/40 text-red-400">
              <Users className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-lg font-black text-white leading-tight">
                سباق مع صديق (2 لاعبين)
              </h2>
              <p className="text-xs text-slate-400">
                منافسة مباشرة عبر الإنترنت مع المتسابقين الآخرين
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="إغلاق"
            className="flex h-10 w-10 items-center justify-center rounded-md bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200 transition-colors cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Tabs */}
        <div className="grid grid-cols-2 gap-2 border-b border-white/10 bg-[#0a0d14] px-5 py-2.5">
          <button
            type="button"
            disabled={isConnecting}
            onClick={() => setTab('create')}
            className={`flex items-center justify-center gap-2 rounded-md py-2 text-xs sm:text-sm font-bold transition-colors cursor-pointer ${
              tab === 'create'
                ? 'bg-red-700 text-white'
                : 'bg-slate-900 text-slate-300 hover:bg-slate-800 border border-slate-800'
            }`}
          >
            <Plus className="h-4 w-4" />
            <span>إنشاء غرفة</span>
          </button>

          <button
            type="button"
            disabled={isWaiting}
            onClick={() => setTab('join')}
            className={`flex items-center justify-center gap-2 rounded-md py-2 text-xs sm:text-sm font-bold transition-colors cursor-pointer ${
              tab === 'join'
                ? 'bg-red-700 text-white'
                : 'bg-slate-900 text-slate-300 hover:bg-slate-800 border border-slate-800'
            }`}
          >
            <Link2 className="h-4 w-4" />
            <span>انضمام برمز</span>
          </button>
        </div>

        {/* Body */}
        <div className="p-5 space-y-4">
          {tab === 'create' && (
            <div className="space-y-4">
              <div className="flex items-center justify-between rounded-md bg-[#080b11] border border-white/10 px-4 py-2.5 text-xs">
                <span className="text-slate-400">الحلبة المختارة للسباق</span>
                <span className="font-bold text-white">{mapSpec.nameAr}</span>
              </div>

              {!roomCode || role !== 'host' ? (
                <button
                  type="button"
                  onClick={onCreateRoom}
                  className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-md bg-red-700 hover:bg-red-600 px-5 py-3 text-sm font-black text-white shadow-lg transition-colors cursor-pointer"
                >
                  <Plus className="h-4 w-4" />
                  <span>إنشاء رمز الغرفة</span>
                </button>
              ) : (
                <div className="space-y-3">
                  <div className="rounded-md bg-[#080b11] border border-white/15 p-4 text-center">
                    <div className="text-[11px] font-bold text-slate-400 mb-1.5">
                      شارك هذا الرمز مع صديقك
                    </div>
                    <div className="flex items-center justify-center gap-3">
                      <span
                        dir="ltr"
                        className="font-mono-tech tabular-nums text-3xl font-black tracking-[0.25em] text-amber-400"
                      >
                        {roomCode}
                      </span>
                      <button
                        type="button"
                        onClick={handleCopy}
                        className="flex h-9 items-center gap-1.5 rounded-md bg-slate-800 hover:bg-slate-700 border border-slate-600 px-3 text-xs font-bold text-white transition-colors cursor-pointer"
                      >
                        {copied ? (
                          <>
                            <Check className="h-3.5 w-3.5 text-emerald-400" />
                            <span>تم النسخ</span>
                          </>
                        ) : (
                          <>
                            <Copy className="h-3.5 w-3.5" />
                            <span>نسخ</span>
                          </>
                        )}
                      </button>
                    </div>
                  </div>

                  {!isConnected ? (
                    <div className="flex items-center justify-center gap-2 rounded-md bg-slate-900 border border-white/10 py-3 text-xs font-bold text-slate-300">
                      <Loader2 className="h-4 w-4 animate-spin text-amber-400" />
                      <span>
                        {sessionStatus === 'creating'
                          ? 'جاري إنشاء الغرفة...'
                          : 'بانتظار دخول صديقك إلى الغرفة...'}
                      </span>
                    </div>
                  ) : (
                    <div className="space-y-3">
                      <div className="rounded-md bg-emerald-950/50 border border-emerald-500/40 px-4 py-2.5 text-xs text-emerald-300 font-bold flex items-center justify-between">
                        <span>تم اتصال صديقك بنجاح</span>
                        {remoteLoadout && (
                          <span className="text-slate-200">
                            {getBikeSpec(remoteLoadout.bikeId).nameAr} ·{' '}
                            {getRiderSpec(remoteLoadout.riderId).nameAr}
                          </span>
                        )}
                      </div>

                      <button
                        type="button"
                        onClick={onHostStartRace}
                        className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-md bg-red-700 hover:bg-red-600 px-5 py-3 text-base font-black text-white shadow-lg transition-colors cursor-pointer"
                      >
                        <Flag className="h-4 w-4" />
                        <span>ابدأ السباق الآن</span>
                      </button>
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          {tab === 'join' && (
            <div className="space-y-4">
              <div>
                <label
                  htmlFor="room-code-input"
                  className="block text-xs font-bold text-slate-300 mb-1.5"
                >
                  أدخل رمز الغرفة المكون من 5 أحرف أو أرقام
                </label>
                <div className="flex gap-2">
                  <input
                    id="room-code-input"
                    type="text"
                    dir="ltr"
                    maxLength={6}
                    value={joinCode}
                    onChange={(e) =>
                      setJoinCode(
                        e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, '')
                      )
                    }
                    placeholder="A7K9M"
                    className="flex-1 rounded-md bg-[#080b11] border border-white/20 px-4 py-3 text-center font-mono-tech text-xl font-black tracking-[0.22em] text-white placeholder:text-slate-600 focus:outline-none focus:border-red-500"
                  />
                  <button
                    type="button"
                    disabled={isConnecting || joinCode.trim().length < 4}
                    onClick={() => onJoinRoom(joinCode)}
                    className="flex min-h-[48px] items-center justify-center gap-2 rounded-md bg-red-700 hover:bg-red-600 disabled:bg-slate-800 disabled:text-slate-500 px-5 text-sm font-black text-white transition-colors cursor-pointer"
                  >
                    {isConnecting ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <Link2 className="h-4 w-4" />
                    )}
                    <span>دخول</span>
                  </button>
                </div>
              </div>

              {isConnecting && (
                <div className="flex items-center justify-center gap-2 rounded-md bg-slate-900 border border-white/10 py-3 text-xs font-bold text-slate-300">
                  <Loader2 className="h-4 w-4 animate-spin text-amber-400" />
                  <span>جاري الاتصال بغرفة {roomCode}...</span>
                </div>
              )}

              {isConnected && role === 'guest' && (
                <div className="rounded-md bg-emerald-950/50 border border-emerald-500/40 px-4 py-3 text-xs text-emerald-200 font-bold text-center">
                  تم الاتصال بالمضيف! بانتظار بدء السباق من طرف المضيف...
                </div>
              )}
            </div>
          )}

          {errorMessage && (
            <div className="rounded-md bg-red-950/70 border border-red-500/50 px-3.5 py-2.5 text-xs font-bold text-red-200">
              {errorMessage}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
