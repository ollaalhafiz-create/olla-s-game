import { useEffect, useMemo, useState } from 'react';
import {
  Bike,
  Check,
  CloudRain,
  Coins,
  Compass,
  Lock,
  Map as MapIcon,
  Snowflake,
  Sparkles,
  User,
  X,
  Zap,
} from 'lucide-react';
import {
  BIKE_CATALOG,
  getBikeSpec,
  getMapSpec,
  getRiderSpec,
  MAP_CATALOG,
  RIDER_CATALOG,
} from '../data/catalog';
import {
  getExternalAssetsSync,
  onExternalAssetsLoaded,
} from '../game/ExternalAssets';
import {
  generateShopStudioSnapshots,
  invalidateShopSnapshots,
} from '../game/ShopPreviewRenderer';
import type {
  BikeId,
  MapId,
  PlayerProgress,
  RiderGender,
  RiderId,
  VehicleCategory,
} from '../types/game';

type GarageTab = 'bikes' | 'riders' | 'maps';

interface GarageModalProps {
  progress: PlayerProgress;
  onBuyOrEquipBike: (id: BikeId) => void;
  onBuyOrEquipRider: (id: RiderId) => void;
  onBuyOrEquipMap: (id: MapId) => void;
  onClose: () => void;
}

const VEHICLE_FILTERS: Array<{ id: 'all' | VehicleCategory; label: string }> = [
  { id: 'all', label: 'الكل' },
  { id: 'sport', label: 'دراجات السباق' },
  { id: 'mountain', label: 'جبلية' },
  { id: 'desert', label: 'صحراوية' },
  { id: 'supercar', label: 'سيارات سباق خارقة' },
];

const RIDER_FILTERS: Array<{ id: 'all' | RiderGender; label: string }> = [
  { id: 'all', label: 'جميع المتسابقين' },
  { id: 'female', label: 'مسابقات الفتيات' },
  { id: 'male', label: 'متسابقو الرجال' },
  { id: 'pro', label: 'المحترفون' },
];

const CATEGORY_LABEL: Record<VehicleCategory, string> = {
  sport: 'دراجة سباق',
  mountain: 'دراجة جبلية',
  desert: 'دراجة صحراوية',
  supercar: 'سيارة سباق خارقة',
};

export function GarageModal({
  progress,
  onBuyOrEquipBike,
  onBuyOrEquipRider,
  onBuyOrEquipMap,
  onClose,
}: GarageModalProps) {
  const [tab, setTab] = useState<GarageTab>('bikes');
  const [vehicleFilter, setVehicleFilter] = useState<'all' | VehicleCategory>(
    'all'
  );
  const [riderFilter, setRiderFilter] = useState<'all' | RiderGender>('all');
  const [assetsVersion, setAssetsVersion] = useState(() =>
    getExternalAssetsSync() ? 1 : 0
  );

  useEffect(() => {
    if (getExternalAssetsSync()) return;
    return onExternalAssetsLoaded(() => {
      invalidateShopSnapshots();
      setAssetsVersion((v) => v + 1);
    });
  }, []);

  const equippedBike = getBikeSpec(progress.equippedBike);
  const equippedRider = getRiderSpec(progress.equippedRider);
  const equippedMap = getMapSpec(progress.equippedMap);

  const snapshots = useMemo(
    () => generateShopStudioSnapshots(equippedBike, equippedRider),
    [equippedBike, equippedRider, assetsVersion]
  );

  const filteredVehicles = useMemo(
    () =>
      vehicleFilter === 'all'
        ? BIKE_CATALOG
        : BIKE_CATALOG.filter((b) => b.category === vehicleFilter),
    [vehicleFilter]
  );

  const filteredRiders = useMemo(
    () =>
      riderFilter === 'all'
        ? RIDER_CATALOG
        : RIDER_CATALOG.filter((r) => r.gender === riderFilter),
    [riderFilter]
  );

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-[#06080d]/92 p-3 sm:p-5">
      <div className="flex flex-col w-full max-w-5xl max-h-full rounded-lg bg-[#0d1118] border border-white/15 shadow-2xl overflow-hidden">
        {/* Top Bar */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 bg-[#090c12] px-4 sm:px-6 py-3">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-md bg-slate-800 border border-white/15 text-slate-200">
              <Bike className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-lg sm:text-xl font-black text-white leading-tight">
                المتجر والجراج الاحترافي
              </h2>
              <p className="text-xs text-slate-400">
                دراجات جبلية وصحراوية ورياضية، سيارات سباق خارقة، ومتسابقون بميزات حقيقية
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            <div className="flex items-center gap-2 rounded-md bg-slate-900 border border-white/15 px-3.5 py-2">
              <Coins className="h-4 w-4 text-amber-400" />
              <span className="font-mono-tech tabular-nums text-base font-black text-white">
                {progress.coins}
              </span>
              <span className="text-xs font-bold text-slate-400">عملة</span>
            </div>

            <button
              type="button"
              onClick={onClose}
              aria-label="إغلاق المتجر"
              className="flex h-10 w-10 items-center justify-center rounded-md bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200 transition-colors cursor-pointer"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        {/* Category Tabs */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 bg-[#0a0d14] px-4 sm:px-6 py-2.5">
          <div className="flex items-center gap-2 overflow-x-auto">
            <button
              type="button"
              onClick={() => setTab('bikes')}
              className={`flex items-center gap-2 rounded-md px-4 py-2 text-xs sm:text-sm font-bold transition-colors cursor-pointer whitespace-nowrap ${
                tab === 'bikes'
                  ? 'bg-red-700 text-white shadow'
                  : 'bg-slate-900 text-slate-300 hover:bg-slate-800 border border-slate-800'
              }`}
            >
              <Bike className="h-4 w-4" />
              <span>المركبات ({BIKE_CATALOG.length})</span>
            </button>

            <button
              type="button"
              onClick={() => setTab('riders')}
              className={`flex items-center gap-2 rounded-md px-4 py-2 text-xs sm:text-sm font-bold transition-colors cursor-pointer whitespace-nowrap ${
                tab === 'riders'
                  ? 'bg-red-700 text-white shadow'
                  : 'bg-slate-900 text-slate-300 hover:bg-slate-800 border border-slate-800'
              }`}
            >
              <User className="h-4 w-4" />
              <span>المتسابقون ({RIDER_CATALOG.length})</span>
            </button>

            <button
              type="button"
              onClick={() => setTab('maps')}
              className={`flex items-center gap-2 rounded-md px-4 py-2 text-xs sm:text-sm font-bold transition-colors cursor-pointer whitespace-nowrap ${
                tab === 'maps'
                  ? 'bg-red-700 text-white shadow'
                  : 'bg-slate-900 text-slate-300 hover:bg-slate-800 border border-slate-800'
              }`}
            >
              <MapIcon className="h-4 w-4" />
              <span>الحلبات ({MAP_CATALOG.length})</span>
            </button>
          </div>

          <div className="hidden lg:flex items-center gap-2 text-xs text-slate-300">
            <span className="text-slate-400">التشكيلة النشطة:</span>
            <span className="font-bold text-white">{equippedBike.nameAr}</span>
            <span className="text-slate-500">·</span>
            <span className="font-bold text-amber-300">{equippedRider.nameAr}</span>
            <span className="text-slate-500">·</span>
            <span className="font-bold text-sky-300">{equippedMap.nameAr}</span>
          </div>
        </div>

        {/* Scrollable Content */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-4">
          {/* Active Studio Loadout Preview Strip */}
          <div className="grid grid-cols-1 md:grid-cols-[240px_1fr] items-center gap-4 rounded-md bg-[#090d14] border border-white/10 p-3">
            <div className="relative aspect-[16/9] w-full overflow-hidden rounded-sm bg-[#0b0f17] border border-white/10">
              {snapshots.hero ? (
                <img
                  src={snapshots.hero}
                  alt={`${equippedBike.nameAr} مع ${equippedRider.nameAr}`}
                  className="h-full w-full object-cover"
                />
              ) : (
                <div className="flex h-full w-full items-center justify-center text-xs text-slate-500">
                  معاينة الجراج
                </div>
              )}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 px-1">
              <div>
                <div className="text-[11px] font-bold text-red-400 uppercase tracking-wider mb-0.5">
                  تجهيز السباق النشط
                </div>
                <div className="text-base sm:text-lg font-black text-white">
                  {equippedBike.nameAr} + {equippedRider.nameAr}
                </div>
                <div className="text-xs text-amber-300 font-bold mt-0.5 flex items-center gap-1">
                  <Sparkles className="h-3.5 w-3.5 shrink-0" />
                  <span>{equippedRider.perk.titleAr}</span>
                </div>
                <div className="text-xs text-slate-400 mt-0.5">
                  الحلبة المختارة:{' '}
                  <span className="text-slate-200 font-bold">{equippedMap.nameAr}</span>
                </div>
              </div>

              <div className="flex items-center gap-4 text-xs">
                <div>
                  <div className="text-slate-400">أقصى سرعة</div>
                  <div className="font-mono-tech tabular-nums text-base font-black text-white">
                    {Math.round(equippedBike.topSpeedMs * 3.6)} <span className="text-[10px]">كم/س</span>
                  </div>
                </div>
                <div className="h-7 w-px bg-white/10" />
                <div>
                  <div className="text-slate-400">التسارع</div>
                  <div className="font-mono-tech tabular-nums text-base font-black text-amber-400">
                    {equippedBike.accelStat}
                  </div>
                </div>
                <div className="h-7 w-px bg-white/10" />
                <div>
                  <div className="text-slate-400">الثبات</div>
                  <div className="font-mono-tech tabular-nums text-base font-black text-slate-200">
                    {equippedBike.handlingStat}
                  </div>
                </div>
              </div>
            </div>
          </div>

          {tab === 'bikes' && (
            <>
              {/* Vehicle Category Filter Strip */}
              <div className="flex flex-wrap items-center gap-2">
                {VEHICLE_FILTERS.map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => setVehicleFilter(f.id)}
                    className={`rounded-md border px-3 py-1.5 text-xs font-bold transition-colors cursor-pointer ${
                      vehicleFilter === f.id
                        ? 'bg-amber-500 text-slate-950 border-amber-300'
                        : 'bg-slate-900 text-slate-300 border-slate-700 hover:bg-slate-800'
                    }`}
                  >
                    {f.label}
                  </button>
                ))}
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                {filteredVehicles.map((bike) => {
                  const unlocked = progress.unlockedBikes.includes(bike.id);
                  const equipped = progress.equippedBike === bike.id;
                  const canAfford = progress.coins >= bike.price;
                  const thumb = snapshots.bikes[bike.id];

                  return (
                    <div
                      key={bike.id}
                      className={`flex flex-col justify-between rounded-md border p-3.5 transition-colors ${
                        equipped
                          ? 'bg-slate-900 border-red-600/90'
                          : 'bg-slate-900/70 border-white/10'
                      }`}
                    >
                      <div>
                        <div className="relative aspect-[16/9] w-full overflow-hidden rounded-sm bg-[#0b0f17] border border-white/10 mb-3">
                          {thumb && (
                            <img
                              src={thumb}
                              alt={bike.nameAr}
                              className="h-full w-full object-cover"
                            />
                          )}
                          <div className="absolute top-2 left-2 flex items-center gap-1.5 rounded-sm bg-[#06080d]/90 border border-white/15 px-2 py-0.5 text-[11px] font-black">
                            {equipped ? (
                              <span className="text-emerald-400">مجهّزة</span>
                            ) : unlocked ? (
                              <span className="text-slate-200">مفتوحة</span>
                            ) : (
                              <span className="text-amber-400 font-mono-tech tabular-nums">
                                {bike.price} عملة
                              </span>
                            )}
                          </div>
                          <div className="absolute top-2 right-2 rounded-sm bg-[#06080d]/90 border border-white/15 px-2 py-0.5 text-[10px] font-bold text-sky-300">
                            {CATEGORY_LABEL[bike.category]} · {Math.round(bike.topSpeedMs * 3.6)} كم/س
                          </div>
                        </div>

                        <div className="flex items-start justify-between gap-3 mb-2">
                          <div className="flex items-center gap-2.5">
                            <span
                              className="h-4 w-4 rounded-sm border border-white/25 shrink-0"
                              style={{ backgroundColor: bike.cssSwatch }}
                            />
                            <div>
                              <h3 className="text-base font-black text-white leading-tight">
                                {bike.nameAr}
                              </h3>
                              <p className="text-xs text-slate-400">
                                {bike.taglineAr}
                              </p>
                            </div>
                          </div>
                        </div>

                        <div className="space-y-2 my-3">
                          <StatBar
                            label="السرعة القصوى"
                            value={bike.speedStat}
                            barClass="bg-red-600"
                          />
                          <StatBar
                            label="التسارع"
                            value={bike.accelStat}
                            barClass="bg-amber-400"
                          />
                          <StatBar
                            label="الثبات"
                            value={bike.handlingStat}
                            barClass="bg-slate-200"
                          />
                        </div>
                      </div>

                      <ActionButton
                        unlocked={unlocked}
                        equipped={equipped}
                        price={bike.price}
                        canAfford={canAfford}
                        onClick={() => onBuyOrEquipBike(bike.id)}
                      />
                    </div>
                  );
                })}
              </div>
            </>
          )}

          {tab === 'riders' && (
            <>
              {/* Rider Gender Filter Strip */}
              <div className="flex flex-wrap items-center gap-2">
                {RIDER_FILTERS.map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => setRiderFilter(f.id)}
                    className={`rounded-md border px-3 py-1.5 text-xs font-bold transition-colors cursor-pointer ${
                      riderFilter === f.id
                        ? 'bg-amber-500 text-slate-950 border-amber-300'
                        : 'bg-slate-900 text-slate-300 border-slate-700 hover:bg-slate-800'
                    }`}
                  >
                    {f.label}
                  </button>
                ))}
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                {filteredRiders.map((rider) => {
                  const unlocked = progress.unlockedRiders.includes(rider.id);
                  const equipped = progress.equippedRider === rider.id;
                  const canAfford = progress.coins >= rider.price;
                  const thumb = snapshots.riders[rider.id];
                  const genderLabel =
                    rider.gender === 'female'
                      ? 'متسابقة'
                      : rider.gender === 'male'
                        ? 'متسابق'
                        : 'محترف';

                  return (
                    <div
                      key={rider.id}
                      className={`flex flex-col justify-between rounded-md border p-3.5 transition-colors ${
                        equipped
                          ? 'bg-slate-900 border-red-600/90'
                          : 'bg-slate-900/70 border-white/10'
                      }`}
                    >
                      <div>
                        <div className="relative aspect-[16/9] w-full overflow-hidden rounded-sm bg-[#0b0f17] border border-white/10 mb-3">
                          {thumb && (
                            <img
                              src={thumb}
                              alt={rider.nameAr}
                              className="h-full w-full object-cover"
                            />
                          )}
                          <div className="absolute top-2 left-2 flex items-center gap-1.5 rounded-sm bg-[#06080d]/90 border border-white/15 px-2 py-0.5 text-[11px] font-black">
                            {equipped ? (
                              <span className="text-emerald-400">مجهّز</span>
                            ) : unlocked ? (
                              <span className="text-slate-200">مفتوح</span>
                            ) : (
                              <span className="text-amber-400 font-mono-tech tabular-nums">
                                {rider.price} عملة
                              </span>
                            )}
                          </div>
                          <div
                            className={`absolute top-2 right-2 rounded-sm bg-[#06080d]/90 border border-white/15 px-2 py-0.5 text-[10px] font-black ${
                              rider.gender === 'female'
                                ? 'text-pink-300'
                                : rider.gender === 'male'
                                  ? 'text-sky-300'
                                  : 'text-amber-300'
                            }`}
                          >
                            {genderLabel}
                          </div>
                        </div>

                        <div className="flex items-start justify-between gap-3 mb-2">
                          <div className="flex items-center gap-2.5">
                            <span
                              className="h-4 w-4 rounded-sm border border-white/25 shrink-0"
                              style={{ backgroundColor: rider.cssSwatch }}
                            />
                            <div>
                              <h3 className="text-base font-black text-white leading-tight">
                                {rider.nameAr}
                              </h3>
                              <p className="text-xs text-slate-400 mt-0.5">
                                {rider.taglineAr}
                              </p>
                            </div>
                          </div>
                        </div>

                        {/* Racer Perk Highlight Box */}
                        <div className="mb-3 rounded-sm bg-[#090c12] border border-amber-500/30 px-3 py-2">
                          <div className="flex items-center gap-1.5 text-xs font-black text-amber-300">
                            <Sparkles className="h-3.5 w-3.5 shrink-0" />
                            <span>{rider.perk.titleAr}</span>
                          </div>
                          <p className="text-[11px] text-slate-300 mt-0.5 leading-snug">
                            {rider.perk.descAr}
                          </p>
                        </div>
                      </div>

                      <ActionButton
                        unlocked={unlocked}
                        equipped={equipped}
                        price={rider.price}
                        canAfford={canAfford}
                        onClick={() => onBuyOrEquipRider(rider.id)}
                      />
                    </div>
                  );
                })}
              </div>
            </>
          )}

          {tab === 'maps' && (
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
              {MAP_CATALOG.map((map) => {
                const unlocked = progress.unlockedMaps.includes(map.id);
                const equipped = progress.equippedMap === map.id;
                const canAfford = progress.coins >= map.price;

                return (
                  <div
                    key={map.id}
                    className={`flex flex-col justify-between rounded-md border p-4 transition-colors ${
                      equipped
                        ? 'bg-slate-900 border-red-600/90'
                        : 'bg-slate-900/70 border-white/10'
                    }`}
                  >
                    <div>
                      <div className="flex items-center justify-between gap-2 text-xs mb-2">
                        <span className="font-bold text-slate-300">
                          {map.difficultyAr}
                        </span>
                        <span className="font-mono-tech tabular-nums font-bold text-amber-400">
                          ×{map.rewardMultiplier}
                        </span>
                      </div>

                      <h3 className="text-base font-black text-white mb-1.5">
                        {map.nameAr}
                      </h3>

                      {/* Track Features Tags (rectangular sharp badges) */}
                      <div className="flex flex-wrap items-center gap-1.5 mb-2.5 text-[10px] font-bold">
                        {map.defaultWeather === 'rain' && (
                          <span className="flex items-center gap-1 rounded-sm bg-sky-950/80 border border-sky-500/40 px-1.5 py-0.5 text-sky-300">
                            <CloudRain className="h-3 w-3" /> ممطرة
                          </span>
                        )}
                        {map.defaultWeather === 'snow' && (
                          <span className="flex items-center gap-1 rounded-sm bg-slate-800 border border-blue-300/40 px-1.5 py-0.5 text-blue-200">
                            <Snowflake className="h-3 w-3" /> مثلجة
                          </span>
                        )}
                        {map.hasShortcuts && (
                          <span className="flex items-center gap-1 rounded-sm bg-cyan-950/80 border border-cyan-500/40 px-1.5 py-0.5 text-cyan-300">
                            <Compass className="h-3 w-3" /> طرق مختصرة
                          </span>
                        )}
                        {map.hasHighJumps && (
                          <span className="flex items-center gap-1 rounded-sm bg-amber-950/80 border border-amber-500/40 px-1.5 py-0.5 text-amber-300">
                            <Zap className="h-3 w-3" /> قفزات وشقلبة
                          </span>
                        )}
                        <span className="rounded-sm bg-red-950/80 border border-red-500/40 px-1.5 py-0.5 text-red-300">
                          عقوبة مستوى {map.penaltyLevel}
                        </span>
                      </div>

                      <p className="text-xs text-slate-300 leading-relaxed mb-4">
                        {map.descriptionAr}
                      </p>
                    </div>

                    <ActionButton
                      unlocked={unlocked}
                      equipped={equipped}
                      price={map.price}
                      canAfford={canAfford}
                      onClick={() => onBuyOrEquipMap(map.id)}
                    />
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

function StatBar({
  label,
  value,
  barClass,
}: {
  label: string;
  value: number;
  barClass: string;
}) {
  return (
    <div>
      <div className="flex items-center justify-between text-[11px] mb-1">
        <span className="text-slate-300 font-bold">{label}</span>
        <span className="font-mono-tech tabular-nums text-slate-200 font-bold">
          {value}
        </span>
      </div>
      <div className="h-1.5 w-full bg-slate-800 overflow-hidden">
        <div
          className={`h-full ${barClass}`}
          style={{ width: `${Math.min(100, Math.max(0, value))}%` }}
        />
      </div>
    </div>
  );
}

function ActionButton({
  unlocked,
  equipped,
  price,
  canAfford,
  onClick,
}: {
  unlocked: boolean;
  equipped: boolean;
  price: number;
  canAfford: boolean;
  onClick: () => void;
}) {
  if (equipped) {
    return (
      <button
        type="button"
        disabled
        className="flex min-h-[42px] w-full items-center justify-center gap-1.5 rounded-md bg-emerald-900/35 border border-emerald-600/50 px-4 py-2 text-xs font-black text-emerald-300"
      >
        <Check className="h-4 w-4" />
        <span>مختار حالياً</span>
      </button>
    );
  }

  if (unlocked) {
    return (
      <button
        type="button"
        onClick={onClick}
        className="flex min-h-[42px] w-full items-center justify-center gap-1.5 rounded-md bg-slate-800 hover:bg-slate-700 border border-slate-600 px-4 py-2 text-xs font-extrabold text-white transition-colors cursor-pointer"
      >
        <span>تجهيز واستخدام</span>
      </button>
    );
  }

  return (
    <button
      type="button"
      disabled={!canAfford}
      onClick={onClick}
      className={`flex min-h-[42px] w-full items-center justify-center gap-2 rounded-md px-4 py-2 text-xs font-black transition-colors ${
        canAfford
          ? 'bg-amber-500 hover:bg-amber-400 text-slate-950 cursor-pointer'
          : 'bg-slate-800/70 border border-slate-700 text-slate-500 cursor-not-allowed'
      }`}
    >
      <Lock className="h-3.5 w-3.5" />
      <span>شراء بـ {price} عملة</span>
    </button>
  );
}
