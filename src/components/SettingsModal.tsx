import { Monitor, Sliders, Volume2, VolumeX, X } from 'lucide-react';
import type { GraphicsQuality } from '../types/game';

interface SettingsModalProps {
  graphicsQuality: GraphicsQuality;
  muted: boolean;
  onChangeQuality: (quality: GraphicsQuality) => void;
  onToggleMute: () => void;
  onOpenCustomize: () => void;
  onClose: () => void;
}

const QUALITY_OPTIONS: Array<{
  id: GraphicsQuality;
  titleAr: string;
  descAr: string;
}> = [
  {
    id: 'low',
    titleAr: 'منخفضة (Low)',
    descAr: 'أعلى معدل إطارات لأجهزة أندرويد الاقتصادية (بدون ظلال).',
  },
  {
    id: 'medium',
    titleAr: 'متوسطة (Medium)',
    descAr: 'توازن مثالي بين سلاسة الأداء والظلال القياسية.',
  },
  {
    id: 'high',
    titleAr: 'عالية (High)',
    descAr: 'دقة كاملة، ظلال ناعمة عالية الوضوح، وإضاءة متكاملة.',
  },
];

export function SettingsModal({
  graphicsQuality,
  muted,
  onChangeQuality,
  onToggleMute,
  onOpenCustomize,
  onClose,
}: SettingsModalProps) {
  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-[#06080d]/92 p-3 sm:p-5">
      <div className="relative overflow-hidden flex flex-col w-full max-w-md rounded-lg bg-[#0d1118] border border-white/15 shadow-2xl">
        <div
          aria-hidden="true"
          className="h-[2px] w-full bg-gradient-to-r from-red-600 via-slate-200 to-red-600"
        />

        <div className="flex items-center justify-between gap-3 border-b border-white/10 bg-[#090c12] px-5 py-3.5">
          <div className="flex items-center gap-2.5">
            <Monitor className="h-5 w-5 text-red-400" />
            <h2 className="text-lg font-black text-white">إعدادات اللعبة</h2>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="إغلاق الإعدادات"
            className="flex h-9 w-9 items-center justify-center rounded-md bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200 transition-colors cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="p-5 space-y-5">
          {/* Graphics Quality Section */}
          <div>
            <div className="text-xs font-extrabold text-slate-300 mb-2">
              جودة الرسوميات (Graphics Quality)
            </div>
            <div className="space-y-2">
              {QUALITY_OPTIONS.map((opt) => {
                const active = graphicsQuality === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => onChangeQuality(opt.id)}
                    className={`w-full text-right rounded-md border px-3.5 py-2.5 transition-colors cursor-pointer ${
                      active
                        ? 'bg-red-700/20 border-red-500 text-white'
                        : 'bg-slate-900/70 border-white/10 text-slate-300 hover:bg-slate-800'
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-sm font-black">{opt.titleAr}</span>
                      {active && (
                        <span className="text-[11px] font-black text-red-400">
                          مفعّل
                        </span>
                      )}
                    </div>
                    <p className="text-[11px] text-slate-400 mt-0.5">
                      {opt.descAr}
                    </p>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Sound & Controls */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-2 border-t border-white/10">
            <button
              type="button"
              onClick={onToggleMute}
              className="flex min-h-[44px] items-center justify-center gap-2 rounded-md bg-slate-800 hover:bg-slate-700 border border-slate-600 px-4 py-2 text-xs font-bold text-white transition-colors cursor-pointer"
            >
              {muted ? (
                <>
                  <VolumeX className="h-4 w-4 text-red-400" />
                  <span>الصوت: مكتوم</span>
                </>
              ) : (
                <>
                  <Volume2 className="h-4 w-4 text-emerald-400" />
                  <span>الصوت: مفعّل</span>
                </>
              )}
            </button>

            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenCustomize();
              }}
              className="flex min-h-[44px] items-center justify-center gap-2 rounded-md bg-slate-800 hover:bg-slate-700 border border-slate-600 px-4 py-2 text-xs font-bold text-white transition-colors cursor-pointer"
            >
              <Sliders className="h-4 w-4 text-amber-400" />
              <span>تخصيص التحكم</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
