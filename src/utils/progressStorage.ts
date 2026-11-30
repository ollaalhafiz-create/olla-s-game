import type {
  BikeId,
  GraphicsQuality,
  MapId,
  PlayerProgress,
  RiderId,
} from '../types/game';
import { BIKE_CATALOG, MAP_CATALOG, RIDER_CATALOG } from '../data/catalog';

const PROGRESS_KEY = 'apex_nightmare_progress_v1';

export const DEFAULT_PROGRESS: PlayerProgress = {
  coins: 0,
  unlockedBikes: ['bike_enduro'],
  unlockedRiders: ['rider_crimson'],
  unlockedMaps: ['map_alpine'],
  equippedBike: 'bike_enduro',
  equippedRider: 'rider_crimson',
  equippedMap: 'map_alpine',
  graphicsQuality: 'high',
};

const VALID_BIKES = new Set(BIKE_CATALOG.map((b) => b.id));
const VALID_RIDERS = new Set(RIDER_CATALOG.map((r) => r.id));
const VALID_MAPS = new Set(MAP_CATALOG.map((m) => m.id));
const VALID_QUALITY = new Set<GraphicsQuality>(['low', 'medium', 'high']);

export function loadProgress(): PlayerProgress {
  try {
    const raw = window.localStorage.getItem(PROGRESS_KEY);
    if (!raw) return { ...DEFAULT_PROGRESS };
    const parsed = JSON.parse(raw) as Partial<PlayerProgress>;

    const unlockedBikes = Array.isArray(parsed.unlockedBikes)
      ? (parsed.unlockedBikes.filter((id) => VALID_BIKES.has(id)) as BikeId[])
      : [];
    if (!unlockedBikes.includes('bike_enduro')) {
      unlockedBikes.unshift('bike_enduro');
    }

    const unlockedRiders = Array.isArray(parsed.unlockedRiders)
      ? (parsed.unlockedRiders.filter((id) =>
          VALID_RIDERS.has(id)
        ) as RiderId[])
      : [];
    if (!unlockedRiders.includes('rider_crimson')) {
      unlockedRiders.unshift('rider_crimson');
    }

    const unlockedMaps = Array.isArray(parsed.unlockedMaps)
      ? (parsed.unlockedMaps.filter((id) => VALID_MAPS.has(id)) as MapId[])
      : [];
    if (!unlockedMaps.includes('map_alpine')) {
      unlockedMaps.unshift('map_alpine');
    }

    const equippedBike: BikeId =
      parsed.equippedBike && unlockedBikes.includes(parsed.equippedBike)
        ? parsed.equippedBike
        : 'bike_enduro';
    const equippedRider: RiderId =
      parsed.equippedRider && unlockedRiders.includes(parsed.equippedRider)
        ? parsed.equippedRider
        : 'rider_crimson';
    const equippedMap: MapId =
      parsed.equippedMap && unlockedMaps.includes(parsed.equippedMap)
        ? parsed.equippedMap
        : 'map_alpine';
    const graphicsQuality: GraphicsQuality =
      parsed.graphicsQuality && VALID_QUALITY.has(parsed.graphicsQuality)
        ? parsed.graphicsQuality
        : 'high';

    return {
      coins:
        typeof parsed.coins === 'number' && Number.isFinite(parsed.coins)
          ? Math.max(0, Math.floor(parsed.coins))
          : 0,
      unlockedBikes,
      unlockedRiders,
      unlockedMaps,
      equippedBike,
      equippedRider,
      equippedMap,
      graphicsQuality,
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
