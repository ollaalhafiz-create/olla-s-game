export type GameStatus = 'title' | 'playing' | 'paused' | 'crashed' | 'finished';

export type GraphicsQuality = 'low' | 'medium' | 'high';

export type CrashReason =
  | 'tree_impact'
  | 'rock_impact'
  | 'barrier_impact'
  | 'bad_landing'
  | 'off_track';

export type BikeId = 'bike_enduro' | 'bike_viper' | 'bike_inferno' | 'bike_phantom';
export type BikeAeroKit = 'standard' | 'sport' | 'gt' | 'pro';
export type RiderId =
  | 'rider_crimson'
  | 'rider_cyber'
  | 'rider_desert'
  | 'rider_reaper'
  | 'rider_violet';
export type MapId = 'map_alpine' | 'map_canyon' | 'map_midnight';

export interface BikeSpec {
  id: BikeId;
  nameAr: string;
  taglineAr: string;
  price: number;
  aeroKit: BikeAeroKit;
  // Stat bars 0..100
  speedStat: number;
  accelStat: number;
  handlingStat: number;
  // Physics multipliers
  topSpeedMs: number;
  torqueAccel: number;
  turnAuthorityMul: number;
  // Visual colors
  primaryColor: number;
  secondaryColor: number;
  rimColor: number;
  forkColor: number;
  cssSwatch: string;
}

export interface RiderSpec {
  id: RiderId;
  nameAr: string;
  taglineAr: string;
  price: number;
  suitColor: number;
  trimColor: number;
  helmetColor: number;
  visorColor: number;
  cssSwatch: string;
}

export interface MapSpec {
  id: MapId;
  nameAr: string;
  difficultyAr: string;
  descriptionAr: string;
  price: number;
  rewardMultiplier: number;
  totalLaps: number;
  accentHex: string;
}

export interface PlayerProgress {
  coins: number;
  unlockedBikes: BikeId[];
  unlockedRiders: RiderId[];
  unlockedMaps: MapId[];
  equippedBike: BikeId;
  equippedRider: RiderId;
  equippedMap: MapId;
  graphicsQuality: GraphicsQuality;
}

export type BonusCoinKind = 'sharp_turn' | 'clean_jump' | 'lap_bonus';

export interface BonusCoinEvent {
  id: number;
  kind: BonusCoinKind;
  labelAr: string;
  coins: number;
}

export interface CrashDetails {
  reason: CrashReason;
  titleAr: string;
  subtitleAr: string;
  speedKmh: number;
  raceTimeMs: number;
  lap: number;
}

export interface RaceFinishDetails {
  position: number;
  totalRacers: number;
  raceTimeMs: number;
  bestLapMs: number | null;
  coinsEarned: number;
  bonusCoinsEarned: number;
  mapId: MapId;
}

export interface TelemetryData {
  speedKmh: number;
  rpmNormalized: number; // 0..1
  gear: number; // 1..6
  raceTimeMs: number;
  currentLapTimeMs: number;
  bestLapMs: number | null;
  lap: number;
  totalLaps: number;
  position: number;
  totalRacers: number;
  leanAngleDeg: number;
  airborne: boolean;
  onShoulder: boolean;
  trackProgress: number; // 0..1
}

export interface InputState {
  gas: boolean;
  brake: boolean;
  left: boolean;
  right: boolean;
}

export type ControlButtonId = 'left' | 'right' | 'gas' | 'brake';

export interface ControlButtonConfig {
  xPct: number;
  yPct: number;
  scale: number;
}

export type ControlsLayout = Record<ControlButtonId, ControlButtonConfig>;

export type MultiplayerRole = 'host' | 'guest';

export interface RemoteRacerState {
  x: number;
  y: number;
  z: number;
  yaw: number;
  pitch: number;
  roll: number;
  steerVisual: number;
  wheelRotation: number;
  speedKmh: number;
  braking: boolean;
  airborne: boolean;
  crashed: boolean;
  finished: boolean;
  totalProgress: number;
}
