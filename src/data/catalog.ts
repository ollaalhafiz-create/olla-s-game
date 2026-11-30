import type { BikeSpec, MapId, MapSpec, RiderSpec } from '../types/game';

export const BIKE_CATALOG: BikeSpec[] = [
  {
    id: 'bike_enduro',
    nameAr: 'سترايكر 450R',
    taglineAr: 'طلاء سباق أخضر زمردي وأبيض لؤلؤي بتوازن مثالي',
    price: 0,
    aeroKit: 'standard',
    speedStat: 66,
    accelStat: 68,
    handlingStat: 78,
    topSpeedMs: 44.5,
    torqueAccel: 17.5,
    turnAuthorityMul: 1.0,
    primaryColor: 0x16a34a,
    secondaryColor: 0xf8fafc,
    rimColor: 0x22c55e,
    forkColor: 0xf59e0b,
    cssSwatch: '#16a34a',
  },
  {
    id: 'bike_viper',
    nameAr: 'فايبر 750R',
    taglineAr: 'أزرق سماوي رياضي بلمسات صفراء سريعة وثبات فائق',
    price: 220,
    aeroKit: 'sport',
    speedStat: 78,
    accelStat: 80,
    handlingStat: 88,
    topSpeedMs: 48.0,
    torqueAccel: 19.6,
    turnAuthorityMul: 1.12,
    primaryColor: 0x0284c7,
    secondaryColor: 0xfacc15,
    rimColor: 0x38bdf8,
    forkColor: 0xf1f5f9,
    cssSwatch: '#0284c7',
  },
  {
    id: 'bike_inferno',
    nameAr: 'إنفيرنو 1000RR',
    taglineAr: 'أحمر سباقات ناري لامع مع خطوط بيضاء وأجنحة هوائية',
    price: 420,
    aeroKit: 'gt',
    speedStat: 90,
    accelStat: 92,
    handlingStat: 84,
    topSpeedMs: 52.0,
    torqueAccel: 22.2,
    turnAuthorityMul: 1.08,
    primaryColor: 0xdc2626,
    secondaryColor: 0xf8fafc,
    rimColor: 0xfbbf24,
    forkColor: 0xf59e0b,
    cssSwatch: '#dc2626',
  },
  {
    id: 'bike_phantom',
    nameAr: 'فانتوم X-PRO',
    taglineAr: 'برتقالي سباقات مشرق مع أزرق ملكي وأقصى أداء احترافي',
    price: 680,
    aeroKit: 'pro',
    speedStat: 98,
    accelStat: 96,
    handlingStat: 95,
    topSpeedMs: 55.5,
    torqueAccel: 24.5,
    turnAuthorityMul: 1.2,
    primaryColor: 0xf97316,
    secondaryColor: 0x1d4ed8,
    rimColor: 0xfb923c,
    forkColor: 0xfbbf24,
    cssSwatch: '#f97316',
  },
];

export const RIDER_CATALOG: RiderSpec[] = [
  {
    id: 'rider_crimson',
    nameAr: 'متسابق الخط الأحمر',
    taglineAr: 'بدلة سباق بيضاء مع خطوط باللون الأحمر وخوذة سوداء احترافية',
    price: 0,
    suitColor: 0xf8fafc,
    trimColor: 0xdc2626,
    helmetColor: 0x0d0f14,
    visorColor: 0x0b0e14,
    cssSwatch: '#dc2626',
  },
  {
    id: 'rider_cyber',
    nameAr: 'متسابق الخط الأسود',
    taglineAr: 'بدلة سباق بيضاء مع خطوط باللون الأسود وخوذة سوداء احترافية',
    price: 160,
    suitColor: 0xf8fafc,
    trimColor: 0x111827,
    helmetColor: 0x0d0f14,
    visorColor: 0x0b0e14,
    cssSwatch: '#111827',
  },
  {
    id: 'rider_desert',
    nameAr: 'متسابق الخط الأصفر',
    taglineAr: 'بدلة سباق بيضاء مع خطوط باللون الأصفر وخوذة سوداء احترافية',
    price: 260,
    suitColor: 0xf8fafc,
    trimColor: 0xfacc15,
    helmetColor: 0x0d0f14,
    visorColor: 0x0b0e14,
    cssSwatch: '#facc15',
  },
  {
    id: 'rider_reaper',
    nameAr: 'متسابق الخط البرتقالي',
    taglineAr: 'بدلة سباق بيضاء مع خطوط باللون البرتقالي وخوذة سوداء احترافية',
    price: 380,
    suitColor: 0xf8fafc,
    trimColor: 0xf97316,
    helmetColor: 0x0d0f14,
    visorColor: 0x0b0e14,
    cssSwatch: '#f97316',
  },
  {
    id: 'rider_violet',
    nameAr: 'متسابق الخط البنفسجي',
    taglineAr: 'بدلة سباق بيضاء مع خطوط باللون البنفسجي وخوذة سوداء احترافية',
    price: 500,
    suitColor: 0xf8fafc,
    trimColor: 0x9333ea,
    helmetColor: 0x0d0f14,
    visorColor: 0x0b0e14,
    cssSwatch: '#9333ea',
  },
];

export const MAP_CATALOG: MapSpec[] = [
  {
    id: 'map_alpine',
    nameAr: 'حلبة المرتفعات الجبلية',
    difficultyAr: 'المستوى 1 · قياسي',
    descriptionAr:
      'مضمار جبلي احترافي بإضاءة غروب ذهبية، حواجز أمان فولاذية ومنعطفات واسعة.',
    price: 0,
    rewardMultiplier: 1.0,
    totalLaps: 2,
    accentHex: '#94a3b8',
  },
  {
    id: 'map_canyon',
    nameAr: 'مضمار الوادي الصخري',
    difficultyAr: 'المستوى 2 · متوسط',
    descriptionAr:
      'مضمار صحراوي محاط بالهضاب الصخرية تحت شمس الأصيل مع قفزات أعلى ومنعطفات أسرع.',
    price: 300,
    rewardMultiplier: 1.45,
    totalLaps: 2,
    accentHex: '#d97706',
  },
  {
    id: 'map_midnight',
    nameAr: 'حلبة الغابة الليلية',
    difficultyAr: 'المستوى 3 · متقدم',
    descriptionAr:
      'سباق تحمّل مسائي تحت أضواء المضمار الكاشفة وضباب الغابة الكثيف ومنعطفات حادة.',
    price: 520,
    rewardMultiplier: 1.9,
    totalLaps: 2,
    accentHex: '#38bdf8',
  },
];

export function getBikeSpec(id: string): BikeSpec {
  return BIKE_CATALOG.find((b) => b.id === id) ?? BIKE_CATALOG[0];
}

export function getRiderSpec(id: string): RiderSpec {
  return RIDER_CATALOG.find((r) => r.id === id) ?? RIDER_CATALOG[0];
}

export function getMapSpec(id: string): MapSpec {
  return MAP_CATALOG.find((m) => m.id === id) ?? MAP_CATALOG[0];
}

export function computeRaceCoins(position: number, mapId: MapId): number {
  const base =
    position === 1 ? 250 : position === 2 ? 170 : position === 3 ? 110 : 65;
  const mult = getMapSpec(mapId).rewardMultiplier;
  return Math.round(base * mult);
}
