export type GameStatus = 'title' | 'playing' | 'paused' | 'crashed' | 'finished';

export type GraphicsQuality = 'low' | 'medium' | 'high';

export type CrashReason =
  | 'tree_impact'
  | 'rock_impact'
  | 'barrier_impact'
  | 'bad_landing'
  | 'off_track';

export type VehicleCategory = 'sport' | 'mountain' | 'desert' | 'supercar';

export type BikeId =
  | 'bike_enduro'
  | 'bike_viper'
  | 'bike_inferno'
  | 'bike_phantom'
  | 'bike_mtb_trail'
  | 'bike_mtb_downhill'
  | 'bike_desert_rally'
  | 'bike_dune_predator'
  | 'bike_hyper_r1'
  | 'car_apex_gt'
  | 'car_valkyrie_x'
  | 'car_nova_hyper';

export type BikeAeroKit = 'standard' | 'sport' | 'gt' | 'pro';

export type RiderGender = 'female' | 'male' | 'pro';

export type RiderPerkKind =
  | 'speed_boost'
  | 'rain_snow_grip'
  | 'stunt_bonus'
  | 'accel_surge'
  | 'corner_precision'
  | 'penalty_shield';

export interface RiderPerk {
  kind: RiderPerkKind;
  titleAr: string;
  descAr: string;
  topSpeedMul: number;
  accelMul: number;
  weatherGripBonus: number; // 0..0.45 restores wet/snow grip
  turnMul: number;
  stuntCoinMul: number;
  penaltyReduction: number; // 0..0.5 reduces off-road/level penalty drag
}

export type RiderId =
  | 'rider_malaz'
  | 'rider_mayssam'
  | 'rider_ghufran'
  | 'rider_wateen'
  | 'rider_lujain'
  | 'rider_yusr'
  | 'rider_amin'
  | 'rider_mustafa'
  | 'rider_muneeb'
  | 'rider_omar'
  | 'rider_crimson'
  | 'rider_cyber'
  | 'rider_desert'
  | 'rider_reaper'
  | 'rider_violet';

export type MapId =
  | 'map_alpine'
  | 'map_canyon'
  | 'map_midnight'
  | 'map_monsoon_rain'
  | 'map_blizzard_ice'
  | 'map_skyline_shortcuts'
  | 'map_volcano_pro';

export type WeatherType = 'clear' | 'rain' | 'snow';
export type WeatherMode = 'auto' | WeatherType;

export interface BikeSpec {
  id: BikeId;
  category: VehicleCategory;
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
  gender: RiderGender;
  nameAr: string;
  taglineAr: string;
  price: number;
  perk: RiderPerk;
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
  defaultWeather: WeatherType;
  dynamicWeather: boolean;
  hasShortcuts: boolean;
  hasHighJumps: boolean;
  penaltyLevel: number; // 1..5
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
  weatherMode: WeatherMode;
}

export type BonusCoinKind =
  | 'sharp_turn'
  | 'clean_jump'
  | 'flip_stunt'
  | 'shortcut_boost'
  | 'lap_bonus';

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
  onPenaltyZone: boolean;
  onShortcut: boolean;
  flipCount: number;
  weather: WeatherType;
  gripPct: number;
  visibilityPct: number;
  penaltyLevel: number;
  trackProgress: number; // 0..1
}

export interface InputState {
  gas: boolean;
  brake: boolean;
  left: boolean;
  right: boolean;
  stunt: boolean;
}

export type ControlButtonId = 'left' | 'right' | 'gas' | 'brake' | 'stunt';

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

export interface FriendEntry {
  code: string;
  name: string;
  addedAt: number;
}

export interface ChatMessage {
  id: string;
  senderCode: string;
  senderName: string;
  text: string;
  timestamp: number;
  isSelf: boolean;
}
