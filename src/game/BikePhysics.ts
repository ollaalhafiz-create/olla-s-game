import * as THREE from 'three';
import { BIKE_CATALOG, RIDER_CATALOG } from '../data/catalog';
import type {
  BikeSpec,
  BonusCoinEvent,
  CrashReason,
  InputState,
  RiderSpec,
  TelemetryData,
  WeatherType,
} from '../types/game';
import { TrackSystem, type TrackQueryResult } from './TrackSystem';

export interface PhysicsEvents {
  jumped: boolean;
  landedIntensity: number;
  lapCompleted: boolean;
  raceFinished: boolean;
  crashReason: CrashReason | null;
  bonusEvents: BonusCoinEvent[];
}

const GRAVITY = 22.0;

export class BikePhysics {
  public x = 0;
  public y = 4;
  public z = 0;
  public yaw = 0;
  public speed = 0;
  public vy = 0;
  public pitch = 0;
  public roll = 0;
  public steerVisual = 0;
  public wheelRotation = 0;

  public grounded = true;
  public airTime = 0;
  public peakHeightAboveGround = 0;
  public heightAboveGround = 0;
  public flipAccumRad = 0;
  public flipCount = 0;

  public raceTimeMs = 0;
  public currentLapTimeMs = 0;
  public bestLapMs: number | null = null;
  public lap = 1;
  public totalLaps = 2;
  public crashed = false;
  public crashReason: CrashReason | null = null;
  public finished = false;
  public bonusCoinsEarned = 0;

  private bikeSpec: BikeSpec = BIKE_CATALOG[0];
  private riderSpec: RiderSpec = RIDER_CATALOG[0];
  private weather: WeatherType = 'clear';
  private lastSampleIndex = 22;
  private lastTrackT = 0;
  private maxLapProgress = 0;
  private prevGroundPitch = 0;

  // Mid-race skill bonus tracking
  private sharpTurnTimer = 0;
  private sharpTurnCooldown = 0;
  private shortcutCooldown = 0;
  private bonusSeqId = 1;

  private readonly startSampleIndex = 22;
  private readonly finishSampleIndex = 35;
  private finishSampleT: number;

  constructor(track: TrackSystem) {
    this.finishSampleT = track.samples[this.finishSampleIndex].t;
    this.reset(track);
  }

  public setBikeSpec(spec: BikeSpec): void {
    this.bikeSpec = spec;
  }

  public setRiderSpec(spec: RiderSpec): void {
    this.riderSpec = spec;
  }

  public setWeather(weather: WeatherType): void {
    this.weather = weather;
  }

  public getEffectiveGrip(): number {
    const baseGrip =
      this.weather === 'snow' ? 0.62 : this.weather === 'rain' ? 0.74 : 1.0;
    const vehicleWeatherBonus =
      this.bikeSpec.category === 'desert'
        ? 0.1
        : this.bikeSpec.category === 'mountain'
          ? 0.08
          : this.bikeSpec.category === 'supercar'
            ? 0.05
            : 0;
    const riderBonus =
      this.weather === 'clear' ? 0 : this.riderSpec.perk.weatherGripBonus;
    return THREE.MathUtils.clamp(
      baseGrip + vehicleWeatherBonus + riderBonus,
      0.56,
      1.0
    );
  }

  public reset(
    track: TrackSystem,
    totalLaps = 2,
    gridSlot: 'solo' | 'host' | 'guest' = 'solo'
  ): void {
    this.finishSampleT = track.samples[this.finishSampleIndex].t;
    const s = track.samples[this.startSampleIndex];
    const laneOffset = gridSlot === 'guest' ? -2.2 : 2.2;
    this.x = s.x + s.nx * laneOffset;
    this.z = s.z + s.nz * laneOffset;
    this.y = track.groundHeightAt(this.x, this.z);
    this.yaw = Math.atan2(s.tx, s.tz);
    this.speed = 0;
    this.vy = 0;
    this.pitch = s.pitch;
    this.roll = 0;
    this.steerVisual = 0;
    this.wheelRotation = 0;
    this.grounded = true;
    this.airTime = 0;
    this.peakHeightAboveGround = 0;
    this.heightAboveGround = 0;
    this.flipAccumRad = 0;
    this.flipCount = 0;
    this.raceTimeMs = 0;
    this.currentLapTimeMs = 0;
    this.bestLapMs = null;
    this.lap = 1;
    this.totalLaps = totalLaps;
    this.crashed = false;
    this.crashReason = null;
    this.finished = false;
    this.bonusCoinsEarned = 0;
    this.sharpTurnTimer = 0;
    this.sharpTurnCooldown = 0;
    this.shortcutCooldown = 0;
    this.lastSampleIndex = this.startSampleIndex;
    this.lastTrackT = s.t;
    this.maxLapProgress = 0;
    this.prevGroundPitch = s.pitch;
  }

  public applyNudge(dx: number, dz: number): void {
    if (this.crashed || this.finished) return;
    this.x += dx;
    this.z += dz;
  }

  public getTotalRaceProgress(track: TrackSystem): number {
    const info = track.getTrackInfoAt(this.x, this.z, this.lastSampleIndex);
    const rel = (info.t - this.finishSampleT + 1) % 1;
    const adjusted =
      this.lap === 1 &&
      info.sampleIndex < this.finishSampleIndex &&
      this.maxLapProgress < 0.2
        ? rel - 1
        : rel;
    return this.lap - 1 + adjusted;
  }

  private pushBonus(
    events: PhysicsEvents,
    kind: BonusCoinEvent['kind'],
    labelAr: string,
    coins: number
  ): void {
    this.bonusCoinsEarned += coins;
    events.bonusEvents.push({
      id: this.bonusSeqId++,
      kind,
      labelAr,
      coins,
    });
  }

  public step(
    dt: number,
    input: InputState,
    track: TrackSystem
  ): { events: PhysicsEvents; trackInfo: TrackQueryResult } {
    const events: PhysicsEvents = {
      jumped: false,
      landedIntensity: 0,
      lapCompleted: false,
      raceFinished: false,
      crashReason: null,
      bonusEvents: [],
    };

    const currentInfo = track.getTrackInfoAt(
      this.x,
      this.z,
      this.lastSampleIndex
    );
    this.lastSampleIndex = currentInfo.sampleIndex;

    if (this.crashed || this.finished) {
      this.speed = THREE.MathUtils.damp(this.speed, 0, 5, dt);
      return { events, trackInfo: currentInfo };
    }

    this.raceTimeMs += dt * 1000;
    this.currentLapTimeMs += dt * 1000;
    if (this.sharpTurnCooldown > 0) {
      this.sharpTurnCooldown = Math.max(0, this.sharpTurnCooldown - dt);
    }
    if (this.shortcutCooldown > 0) {
      this.shortcutCooldown = Math.max(0, this.shortcutCooldown - dt);
    }

    const perk = this.riderSpec.perk;
    const grip = this.getEffectiveGrip();
    const penaltyLevel = track.penaltyLevel;
    // Higher penalty levels apply stronger penalties on shoulder/hazard zones unless shielded
    const offroadResilience =
      this.bikeSpec.category === 'desert' || this.bikeSpec.category === 'mountain'
        ? 0.35
        : 0;
    const penaltyScale =
      (1 + (penaltyLevel - 1) * 0.34) *
      Math.max(0.35, 1 - perk.penaltyReduction - offroadResilience);

    // 1. Steering & Lean Angle
    const steerDir = (input.right ? 1 : 0) - (input.left ? 1 : 0);
    const speedAbs = Math.abs(this.speed);
    const speedFactor = THREE.MathUtils.clamp(speedAbs / 8.0, 0, 1);

    if (this.grounded) {
      const slipMod = this.weather === 'snow' ? 0.84 : this.weather === 'rain' ? 0.91 : 1.0;
      const turnAuthority =
        (speedAbs < 0.4
          ? 0
          : THREE.MathUtils.lerp(
              2.2,
              1.18,
              THREE.MathUtils.clamp(speedAbs / 78, 0, 1)
            ) * speedFactor) *
        this.bikeSpec.turnAuthorityMul *
        perk.turnMul *
        THREE.MathUtils.lerp(slipMod, 1.0, (grip - 0.56) / 0.44);

      const yawSign = this.speed >= -0.1 ? 1 : -1;
      // Slight icy/wet lateral wander on tight turns in snow/rain
      const weatherDrift =
        this.weather === 'snow' && speedAbs > 18
          ? Math.sin(this.raceTimeMs * 0.004) * (1 - grip) * 0.32
          : 0;
      this.yaw -= (steerDir * turnAuthority * yawSign + weatherDrift) * dt;

      const maxLean = 0.64;
      const targetRoll =
        steerDir *
        maxLean *
        THREE.MathUtils.clamp(speedAbs / 18, 0.18, 1) *
        speedFactor;
      this.roll = THREE.MathUtils.damp(
        this.roll,
        targetRoll,
        7.8 * this.bikeSpec.turnAuthorityMul * perk.turnMul,
        dt
      );

      const targetSteerVis =
        -steerDir *
        0.28 *
        (1 - 0.5 * THREE.MathUtils.clamp(speedAbs / 55, 0, 1));
      this.steerVisual = THREE.MathUtils.damp(
        this.steerVisual,
        targetSteerVis,
        12,
        dt
      );
    } else {
      // Mid-air control & full-360° backflip / frontflip stunts!
      this.roll = THREE.MathUtils.clamp(
        this.roll + steerDir * 1.15 * dt,
        -1.25,
        1.25
      );
      this.steerVisual = THREE.MathUtils.damp(
        this.steerVisual,
        -steerDir * 0.18,
        6,
        dt
      );

      const stuntSpeed = perk.kind === 'stunt_bonus' ? 5.6 : 4.75;
      if (input.stunt) {
        const dp = stuntSpeed * dt;
        this.pitch += dp;
        this.flipAccumRad += dp;
      } else {
        if (input.gas) {
          const dp = 0.85 * dt;
          this.pitch += dp;
          this.flipAccumRad += dp;
        } else if (input.brake) {
          this.pitch -= 1.05 * dt;
        }
        // Gentle leveling only when NOT actively holding stunt flip
        this.pitch -= 0.32 * dt;
      }
      this.flipCount = Math.floor(
        (Math.abs(this.flipAccumRad) + 0.55) / (Math.PI * 2)
      );
    }

    // 2. Longitudinal Acceleration, Braking, Weather Grip, Shortcuts & Penalty Zones
    const fx = Math.sin(this.yaw);
    const fz = Math.cos(this.yaw);

    if (this.grounded) {
      const shortcutBoost = currentInfo.onShortcut ? 1.16 : 1.0;
      const topSpeed =
        this.bikeSpec.topSpeedMs *
        perk.topSpeedMul *
        shortcutBoost *
        THREE.MathUtils.lerp(0.86, 1.0, grip);
      const speedNorm = THREE.MathUtils.clamp(this.speed / topSpeed, 0, 1.15);

      if (input.gas || currentInfo.onShortcut) {
        const accelMul = perk.accelMul * (currentInfo.onShortcut ? 1.45 : 1.0) * (0.75 + 0.25 * grip);
        const torque =
          this.bikeSpec.torqueAccel *
          accelMul *
          Math.max(0.2, 1 - speedNorm * 0.82);
        this.speed += torque * dt;
      }

      if (input.brake) {
        const brakeDecel = 32.0 * (0.65 + 0.35 * grip);
        if (this.speed > 0.6) {
          this.speed -= brakeDecel * dt;
        } else {
          this.speed = Math.max(-6.5, this.speed - 8.5 * dt);
        }
      }

      const slopeGravity = -Math.sin(this.prevGroundPitch) * GRAVITY * 0.42;
      this.speed += slopeGravity * dt;

      const penaltyDrag = currentInfo.onPenaltyZone
        ? 9.5 * penaltyScale
        : currentInfo.onShoulder
          ? 4.8 * penaltyScale
          : 0;
      const rolling =
        penaltyDrag > 0 ? penaltyDrag : input.gas ? 0.38 : 1.85;
      const aeroDrag =
        ((0.0062 * 46.5 * 46.5) / (topSpeed * topSpeed)) *
        this.speed *
        Math.abs(this.speed);
      const dragAccel = (Math.sign(this.speed) * rolling + aeroDrag) * dt;
      if (
        Math.abs(dragAccel) >= Math.abs(this.speed) &&
        !input.gas &&
        !input.brake
      ) {
        this.speed = 0;
      } else {
        this.speed -= dragAccel;
      }

      if (currentInfo.onPenaltyZone) {
        const cap = Math.max(15, 29 - (penaltyLevel - 1) * 2.8);
        if (this.speed > cap) {
          this.speed = THREE.MathUtils.damp(this.speed, cap, 3.6 * penaltyScale, dt);
        }
      } else if (currentInfo.onShoulder) {
        const shoulderCap = Math.max(18, 32 - (penaltyLevel - 1) * 2.6);
        if (this.speed > shoulderCap) {
          this.speed = THREE.MathUtils.damp(
            this.speed,
            shoulderCap,
            3.2 * penaltyScale,
            dt
          );
        }
      }

      this.speed = THREE.MathUtils.clamp(this.speed, -6.5, topSpeed + 6.5);
    } else {
      this.speed -= 0.0018 * this.speed * Math.abs(this.speed) * dt;
    }

    this.x += fx * this.speed * dt;
    this.z += fz * this.speed * dt;
    this.wheelRotation += (this.speed / 0.36) * dt;

    const nextInfo = track.getTrackInfoAt(
      this.x,
      this.z,
      this.lastSampleIndex
    );
    this.lastSampleIndex = nextInfo.sampleIndex;

    if (nextInfo.onShortcut && this.shortcutCooldown <= 0 && this.speed > 20) {
      this.shortcutCooldown = 5.5;
      const scCoins = Math.round(20 * perk.stuntCoinMul);
      this.pushBonus(events, 'shortcut_boost', 'طريق مختصر سريع!', scCoins);
    }

    const aheadY = track.getTrackInfoAt(
      this.x + fx * 0.9,
      this.z + fz * 0.9,
      nextInfo.sampleIndex
    ).surfaceY;
    const behindY = track.getTrackInfoAt(
      this.x - fx * 0.9,
      this.z - fz * 0.9,
      nextInfo.sampleIndex
    ).surfaceY;
    const groundPitch = Math.atan2(aheadY - behindY, 1.8);
    const groundY = nextInfo.surfaceY;

    if (this.grounded) {
      const rampVy = Math.sin(this.prevGroundPitch) * this.speed;
      const dropVy = (groundY - this.y) / Math.max(dt, 0.001);

      if (this.speed > 15.0 && rampVy - dropVy > 2.0) {
        this.grounded = false;
        this.vy = Math.max(rampVy, track.hasHighJumps ? 5.2 : 1.5);
        this.airTime = 0;
        this.peakHeightAboveGround = 0;
        this.flipAccumRad = 0;
        this.flipCount = 0;
        events.jumped = true;
      } else {
        this.y = groundY;
        this.vy = 0;
        this.heightAboveGround = 0;
        this.pitch = THREE.MathUtils.damp(this.pitch, groundPitch, 14, dt);
      }
    } else {
      this.vy -= GRAVITY * dt;
      this.y += this.vy * dt;
      this.airTime += dt;
      const clearance = Math.max(0, this.y - groundY);
      this.heightAboveGround = clearance;
      if (clearance > this.peakHeightAboveGround) {
        this.peakHeightAboveGround = clearance;
      }

      if (this.y <= groundY) {
        const impactVy = -this.vy;
        const peak = this.peakHeightAboveGround;
        const air = this.airTime;
        const completedFlips = Math.floor(
          (Math.abs(this.flipAccumRad) + 0.55) / (Math.PI * 2)
        );

        // Normalize pitch modulo 2π to evaluate upright landing safely after full 360° flips
        const wrappedPitch = Math.atan2(
          Math.sin(this.pitch - groundPitch),
          Math.cos(this.pitch - groundPitch)
        );
        const rollMismatch = Math.abs(this.roll - nextInfo.bank);
        const pitchTol = Math.max(0.56, 0.84 - (penaltyLevel - 1) * 0.05);
        const rollTol = Math.max(0.58, 0.78 - (penaltyLevel - 1) * 0.04);

        this.y = groundY;
        this.vy = 0;
        this.grounded = true;
        this.heightAboveGround = 0;

        const significantDrop =
          peak > 1.25 || (air > 0.42 && impactVy > 9.2);

        if (
          significantDrop &&
          (rollMismatch > rollTol || Math.abs(wrappedPitch) > pitchTol)
        ) {
          this.triggerCrash('bad_landing', events);
          this.prevGroundPitch = groundPitch;
          return { events, trackInfo: nextInfo };
        }

        events.landedIntensity = THREE.MathUtils.clamp(impactVy / 14, 0.2, 1.0);
        if (completedFlips >= 1) {
          const flipCoins = Math.round(
            completedFlips * 40 * perk.stuntCoinMul
          );
          this.pushBonus(
            events,
            'flip_stunt',
            completedFlips > 1
              ? `شقلبة مزدوجة ×${completedFlips}!`
              : 'شقلبة هوائية رائعة!',
            flipCoins
          );
        } else if (peak > 0.65 || air > 0.34) {
          const jumpCoins = Math.round(18 * perk.stuntCoinMul);
          this.pushBonus(events, 'clean_jump', 'قفزة متوازنة', jumpCoins);
        }
        this.pitch = groundPitch;
        this.airTime = 0;
        this.peakHeightAboveGround = 0;
        this.flipAccumRad = 0;
        this.flipCount = 0;
      }
    }

    this.prevGroundPitch = groundPitch;

    const hitRadius = this.bikeSpec.category === 'supercar' ? 0.86 : 0.68;
    const hit = track.checkObstacleCollision(this.x, this.z, hitRadius);
    if (hit && this.y < hit.y + 4.5) {
      const reason: CrashReason =
        hit.kind === 'tree'
          ? 'tree_impact'
          : hit.kind === 'barrier'
            ? 'barrier_impact'
            : 'rock_impact';
      this.triggerCrash(reason, events);
      return { events, trackInfo: nextInfo };
    }

    if (nextInfo.outOfBounds) {
      this.triggerCrash('off_track', events);
      return { events, trackInfo: nextInfo };
    }

    // High-Speed Sharp Turn / Drift Bonus Check
    const speedKmh = this.speed * 3.6;
    if (
      this.grounded &&
      !nextInfo.outOfBounds &&
      speedKmh >= 75 &&
      Math.abs(this.roll) >= 0.34
    ) {
      this.sharpTurnTimer += dt;
      if (this.sharpTurnTimer >= 0.72 && this.sharpTurnCooldown <= 0) {
        this.sharpTurnTimer = 0;
        this.sharpTurnCooldown = 3.6;
        const turnCoins = Math.round(12 * perk.stuntCoinMul);
        this.pushBonus(events, 'sharp_turn', 'انعطاف احترافي', turnCoins);
      }
    } else {
      this.sharpTurnTimer = Math.max(0, this.sharpTurnTimer - dt * 1.5);
    }

    // Lap & Finish Detection
    const progressFromStart = (nextInfo.t - this.finishSampleT + 1) % 1;
    if (progressFromStart > 0.15 && progressFromStart < 0.85) {
      this.maxLapProgress = Math.max(this.maxLapProgress, progressFromStart);
    }

    const prevNorm = (this.lastTrackT - this.finishSampleT + 1) % 1;
    if (
      prevNorm > 0.82 &&
      progressFromStart < 0.18 &&
      this.maxLapProgress > 0.7
    ) {
      if (this.bestLapMs === null || this.currentLapTimeMs < this.bestLapMs) {
        this.bestLapMs = this.currentLapTimeMs;
      }
      this.currentLapTimeMs = 0;
      this.maxLapProgress = 0;

      if (this.lap >= this.totalLaps) {
        this.finished = true;
        events.raceFinished = true;
      } else {
        this.lap += 1;
        events.lapCompleted = true;
        this.pushBonus(events, 'lap_bonus', 'إكمال اللفة', 40);
      }
    }
    this.lastTrackT = nextInfo.t;

    return { events, trackInfo: nextInfo };
  }

  private triggerCrash(reason: CrashReason, events: PhysicsEvents): void {
    this.crashed = true;
    this.crashReason = reason;
    events.crashReason = reason;
  }

  public getTelemetry(
    trackInfo: TrackQueryResult,
    position = 1,
    totalRacers = 4,
    penaltyLevel = 1
  ): TelemetryData {
    const speedKmh = Math.round(Math.abs(this.speed) * 3.6);
    const gearThresholds = [0, 45, 90, 145, 210, 290, 420];
    let gear = 1;
    for (let g = 1; g <= 6; g++) {
      if (speedKmh >= gearThresholds[g - 1]) {
        gear = g;
      }
    }
    const low = gearThresholds[gear - 1];
    const high = gearThresholds[gear];
    const gearBand = THREE.MathUtils.clamp(
      (speedKmh - low) / Math.max(1, high - low),
      0,
      1
    );
    const rpmNormalized =
      speedKmh < 2
        ? 0.12
        : THREE.MathUtils.clamp(0.28 + gearBand * 0.7, 0.15, 1);

    const trackProgress = (trackInfo.t - this.finishSampleT + 1) % 1;
    const gripPct = Math.round(this.getEffectiveGrip() * 100);
    const visibilityPct =
      this.weather === 'snow' ? 68 : this.weather === 'rain' ? 78 : 100;

    return {
      speedKmh,
      rpmNormalized,
      gear,
      raceTimeMs: this.raceTimeMs,
      currentLapTimeMs: this.currentLapTimeMs,
      bestLapMs: this.bestLapMs,
      lap: this.lap,
      totalLaps: this.totalLaps,
      position,
      totalRacers,
      leanAngleDeg: Math.round(THREE.MathUtils.radToDeg(this.roll)),
      airborne: !this.grounded,
      onShoulder: trackInfo.onShoulder,
      onPenaltyZone: trackInfo.onPenaltyZone,
      onShortcut: trackInfo.onShortcut,
      flipCount: this.flipCount,
      weather: this.weather,
      gripPct,
      visibilityPct,
      penaltyLevel,
      trackProgress,
    };
  }
}
