import type {
  BikeId,
  GraphicsQuality,
  MapId,
  PlayerProgress,
  RiderId,
  WeatherMode,
} from '../types/game';
import { BIKE_CATALOG, MAP_CATALOG, RIDER_CATALOG } from '../data/catalog';

const PROGRESS_KEY = 'apex_nightmare_progress_v1';

const STARTER_FREE_BIKES: BikeId[] = [
  'bike_enduro',
  'bike_mtb_trail',
  'bike_desert_rally',
  'car_apex_gt',
];

const STARTER_FREE_RIDERS: RiderId[] = [
  'rider_malaz',
  'rider_amin',
  'rider_crimson',
];

const STARTER_FREE_MAPS: MapId[] = [
  'map_alpine',
  'map_monsoon_rain',
  'map_blizzard_ice',
  'map_skyline_shortcuts',
];

export const DEFAULT_PROGRESS: PlayerProgress = {
  coins: 150,
  unlockedBikes: [...STARTER_FREE_BIKES],
  unlockedRiders: [...STARTER_FREE_RIDERS],
  unlockedMaps: [...STARTER_FREE_MAPS],
  equippedBike: 'bike_enduro',
  equippedRider: 'rider_malaz',
  equippedMap: 'map_alpine',
  graphicsQuality: 'high',
  weatherMode: 'auto',
};

const VALID_BIKES = new Set(BIKE_CATALOG.map((b) => b.id));
const VALID_RIDERS = new Set(RIDER_CATALOG.map((r) => r.id));
const VALID_MAPS = new Set(MAP_CATALOG.map((m) => m.id));
const VALID_QUALITY = new Set<GraphicsQuality>(['low', 'medium', 'high']);
const VALID_WEATHER_MODES = new Set<WeatherMode>([
  'auto',
  'clear',
  'rain',
  'snow',
]);

export function loadProgress(): PlayerProgress {
  try {
    const raw = window.localStorage.getItem(PROGRESS_KEY);
    if (!raw) return { ...DEFAULT_PROGRESS };
    const parsed = JSON.parse(raw) as Partial<PlayerProgress>;

    const unlockedBikes = Array.isArray(parsed.unlockedBikes)
      ? (parsed.unlockedBikes.filter((id) => VALID_BIKES.has(id)) as BikeId[])
      : [];
    for (const freeId of STARTER_FREE_BIKES) {
      if (!unlockedBikes.includes(freeId)) {
        unlockedBikes.push(freeId);
      }
    }

    const unlockedRiders = Array.isArray(parsed.unlockedRiders)
      ? (parsed.unlockedRiders.filter((id) =>
          VALID_RIDERS.has(id)
        ) as RiderId[])
      : [];
    for (const freeId of STARTER_FREE_RIDERS) {
      if (!unlockedRiders.includes(freeId)) {
        unlockedRiders.push(freeId);
      }
    }

    const unlockedMaps = Array.isArray(parsed.unlockedMaps)
      ? (parsed.unlockedMaps.filter((id) => VALID_MAPS.has(id)) as MapId[])
      : [];
    for (const freeId of STARTER_FREE_MAPS) {
      if (!unlockedMaps.includes(freeId)) {
        unlockedMaps.push(freeId);
      }
    }

    const equippedBike: BikeId =
      parsed.equippedBike && unlockedBikes.includes(parsed.equippedBike)
        ? parsed.equippedBike
        : 'bike_enduro';
    const equippedRider: RiderId =
      parsed.equippedRider && unlockedRiders.includes(parsed.equippedRider)
        ? parsed.equippedRider
        : 'rider_malaz';
    const equippedMap: MapId =
      parsed.equippedMap && unlockedMaps.includes(parsed.equippedMap)
        ? parsed.equippedMap
        : 'map_alpine';
    const graphicsQuality: GraphicsQuality =
      parsed.graphicsQuality && VALID_QUALITY.has(parsed.graphicsQuality)
        ? parsed.graphicsQuality
        : 'high';
    const weatherMode: WeatherMode =
      parsed.weatherMode && VALID_WEATHER_MODES.has(parsed.weatherMode)
        ? parsed.weatherMode
        : 'auto';

    return {
      coins:
        typeof parsed.coins === 'number' && Number.isFinite(parsed.coins)
          ? Math.max(0, Math.floor(parsed.coins))
          : 150,
      unlockedBikes,
      unlockedRiders,
      unlockedMaps,
      equippedBike,
      equippedRider,
      equippedMap,
      graphicsQuality,
      weatherMode,
    };
  } catch {
    return { ...DEFAULT_PROGRESS };
  }
}

export function saveProgress(progress: PlayerProgress): void {
  try {
    window.localStorage.setItem(PROGRESS_KEY, JSON.stringify(progress));
  } catch {
    // Ignore storage quota / private mode failures
  }
}
