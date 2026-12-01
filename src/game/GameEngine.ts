import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { SoundEngine } from '../audio/SoundEngine';
import {
  computeRaceCoins,
  getBikeSpec,
  getMapSpec,
  getRiderSpec,
} from '../data/catalog';
import type {
  BikeId,
  BonusCoinEvent,
  CrashDetails,
  CrashReason,
  GameStatus,
  GraphicsQuality,
  InputState,
  MapId,
  MultiplayerRole,
  RaceFinishDetails,
  RemoteRacerState,
  RiderId,
  TelemetryData,
  WeatherMode,
  WeatherType,
} from '../types/game';
import { AIRacerManager } from './AIRacerManager';
import { BikeModel } from './BikeModel';
import { BikePhysics } from './BikePhysics';
import { preloadExternalAssets } from './ExternalAssets';
import { ParticleSystem } from './ParticleSystem';
import { getMapAtmosphere, TrackSystem } from './TrackSystem';
import { WeatherSystem } from './WeatherSystem';

const CRASH_COPY: Record<
  CrashReason,
  { titleAr: string; subtitleAr: string }
> = {
  tree_impact: {
    titleAr: 'اصطدام مميت بشجرة!',
    subtitleAr: 'ابتلعتك الأشجار عند الانحراف عن المسار.',
  },
  rock_impact: {
    titleAr: 'ارتطام عنيف بصخرة!',
    subtitleAr: 'تحطمت المركبة على الصخور الجبلية الحادة.',
  },
  barrier_impact: {
    titleAr: 'تحطم بحاجز الخطر!',
    subtitleAr: 'ارتطمت بالحاجز الإرشادي — تفادَ الحواجز بالالتفاف الحاد.',
  },
  bad_landing: {
    titleAr: 'سقوط قاتل من القفزة!',
    subtitleAr: 'اختل توازن المركبة عند الهبوط — أكمل الشقلبة قبل ملامسة الأرض.',
  },
  off_track: {
    titleAr: 'سقوط في الهاوية الجانبية!',
    subtitleAr: 'تجاوزت حدود الطريق الآمن.',
  },
};

export interface GameEngineCallbacks {
  onTelemetry: (data: TelemetryData) => void;
  onBonusCoins: (event: BonusCoinEvent) => void;
  onCrash: (details: CrashDetails) => void;
  onRaceFinish: (details: RaceFinishDetails) => void;
  onPauseRequest: () => void;
  onStartShortcut: () => void;
}

export interface InitialLoadout {
  bikeId: BikeId;
  riderId: RiderId;
  mapId: MapId;
  graphicsQuality?: GraphicsQuality;
  weatherMode?: WeatherMode;
}

const _desiredCamPos = new THREE.Vector3();
const _desiredLookAt = new THREE.Vector3();
const _smoothedCamPos = new THREE.Vector3();
const _smoothedLookAt = new THREE.Vector3();
const _camDir = new THREE.Vector3();
const _sunDir = new THREE.Vector3(52, 38, -62).normalize();
const _lightRight = new THREE.Vector3();
const _lightUp = new THREE.Vector3();
const _focusTarget = new THREE.Vector3();
const _weatherFogTint = new THREE.Color();

export class GameEngine {
  private readonly container: HTMLElement;
  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene: THREE.Scene;
  private readonly camera: THREE.PerspectiveCamera;
  private readonly isSoftwareGl: boolean;
  private readonly maxAnisotropy: number;

  private readonly sunLight: THREE.DirectionalLight;
  private readonly hemiLight: THREE.HemisphereLight;
  private skyMat!: THREE.ShaderMaterial;

  private track: TrackSystem;
  private readonly weatherSystem: WeatherSystem;
  private readonly bikeModel: BikeModel;
  private readonly remoteBikeModel: BikeModel;
  private readonly aiRacers: AIRacerManager;
  private readonly physics: BikePhysics;
  private readonly particles: ParticleSystem;
  public readonly sound = new SoundEngine();

  private currentMapId: MapId;
  private currentBikeId: BikeId;
  private currentRiderId: RiderId;
  private graphicsQuality: GraphicsQuality;
  private weatherMode: WeatherMode;
  private activeWeather: WeatherType = 'clear';
  private dynamicWeatherTimer = 0;

  private multiplayerActive = false;
  private multiplayerRole: MultiplayerRole | null = null;
  private remoteTargetState: RemoteRacerState | null = null;
  private remoteSmoothed: RemoteRacerState = {
    x: 0,
    y: 4,
    z: 0,
    yaw: 0,
    pitch: 0,
    roll: 0,
    steerVisual: 0,
    wheelRotation: 0,
    speedKmh: 0,
    braking: false,
    airborne: false,
    crashed: false,
    finished: false,
    totalProgress: 0,
  };

  private readonly callbacks: GameEngineCallbacks;
  private readonly disposables: Array<{ dispose: () => void }> = [];
  private resizeObserver: ResizeObserver | null = null;

  private status: GameStatus = 'title';
  private frameId = 0;
  private disposed = false;
  private lastTimeMs = performance.now();
  private elapsedSec = 0;
  private titleOrbitAngle = 0.45;

  private hitstopTimer = 0;
  private cameraShake = 0;
  private dustTimer = 0;
  private telemetryTimer = 0;
  private crowdCheerCooldown = 0;
  private lastKnownRank = 4;

  private readonly touchInput: InputState = {
    gas: false,
    brake: false,
    left: false,
    right: false,
    stunt: false,
  };
  private readonly keyInput: InputState = {
    gas: false,
    brake: false,
    left: false,
    right: false,
    stunt: false,
  };
  private readonly combinedInput: InputState = {
    gas: false,
    brake: false,
    left: false,
    right: false,
    stunt: false,
  };

  constructor(
    container: HTMLElement,
    callbacks: GameEngineCallbacks,
    initialLoadout?: InitialLoadout
  ) {
    this.container = container;
    this.callbacks = callbacks;
    this.currentMapId = initialLoadout?.mapId ?? 'map_alpine';
    this.currentBikeId = initialLoadout?.bikeId ?? 'bike_enduro';
    this.currentRiderId = initialLoadout?.riderId ?? 'rider_malaz';
    this.graphicsQuality = initialLoadout?.graphicsQuality ?? 'high';
    this.weatherMode = initialLoadout?.weatherMode ?? 'auto';
    void preloadExternalAssets();

    this.isSoftwareGl = (() => {
      const gl = document.createElement('canvas').getContext('webgl2');
      if (!gl) return true;
      const ext = gl.getExtension('WEBGL_debug_renderer_info');
      const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
      const gpu = String(gl.getParameter(param));
      gl.getExtension('WEBGL_lose_context')?.loseContext();
      return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
    })();

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.06;
    this.renderer.setPixelRatio(this.getTargetPixelRatio());
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.renderer.setSize(
      container.clientWidth || window.innerWidth,
      container.clientHeight || window.innerHeight
    );
    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    const initialAtmo = getMapAtmosphere(this.currentMapId);
    this.scene.background = new THREE.Color(initialAtmo.fogColor);
    this.scene.fog = new THREE.FogExp2(
      initialAtmo.fogColor,
      initialAtmo.fogDensity
    );

    const aspect =
      (container.clientWidth || window.innerWidth) /
      Math.max(1, container.clientHeight || window.innerHeight);
    this.camera = new THREE.PerspectiveCamera(64, aspect, 0.25, 820);

    const pmremGenerator = new THREE.PMREMGenerator(this.renderer);
    const envRT = pmremGenerator.fromScene(new RoomEnvironment(), 0.04);
    this.scene.environment = envRT.texture;
    this.scene.environmentIntensity = 0.58;
    this.disposables.push(envRT);
    pmremGenerator.dispose();

    this.buildRealisticSkyDome();

    this.hemiLight = new THREE.HemisphereLight(
      initialAtmo.hemiSky,
      initialAtmo.hemiGround,
      initialAtmo.hemiIntensity
    );
    this.scene.add(this.hemiLight);

    this.sunLight = new THREE.DirectionalLight(
      initialAtmo.sunColor,
      initialAtmo.sunIntensity
    );
    this.sunLight.position.set(55, 42, -65);
    this.sunLight.castShadow = !this.isSoftwareGl;
    this.sunLight.shadow.mapSize.width = 1024;
    this.sunLight.shadow.mapSize.height = 1024;
    this.sunLight.shadow.camera.near = 5;
    this.sunLight.shadow.camera.far = 190;
    const d = 44;
    this.sunLight.shadow.camera.left = -d;
    this.sunLight.shadow.camera.right = d;
    this.sunLight.shadow.camera.top = d;
    this.sunLight.shadow.camera.bottom = -d;
    this.sunLight.shadow.bias = -0.00045;
    this.sunLight.shadow.normalBias = 0.025;
    this.scene.add(this.sunLight);
    this.scene.add(this.sunLight.target);

    const rimLight = new THREE.DirectionalLight(0x8aa8cc, 0.52);
    rimLight.position.set(-55, 28, 45);
    this.scene.add(rimLight);

    this.maxAnisotropy = this.renderer.capabilities.getMaxAnisotropy();
    this.track = new TrackSystem(this.maxAnisotropy, this.currentMapId);
    this.scene.add(this.track.group);

    this.weatherSystem = new WeatherSystem(this.isSoftwareGl);
    this.scene.add(this.weatherSystem.group);

    const initBikeSpec = getBikeSpec(this.currentBikeId);
    const initRiderSpec = getRiderSpec(this.currentRiderId);

    this.bikeModel = new BikeModel(this.maxAnisotropy, this.isSoftwareGl, true);
    this.bikeModel.applyLivery(initBikeSpec, initRiderSpec);
    this.scene.add(this.bikeModel.root);

    this.remoteBikeModel = new BikeModel(this.maxAnisotropy, this.isSoftwareGl, false);
    this.remoteBikeModel.applyLivery(
      getBikeSpec('bike_viper'),
      getRiderSpec('rider_amin')
    );
    this.remoteBikeModel.root.visible = false;
    this.scene.add(this.remoteBikeModel.root);

    this.aiRacers = new AIRacerManager(this.maxAnisotropy, this.isSoftwareGl);
    this.aiRacers.syncPlayerLoadout(this.currentBikeId, this.currentRiderId);
    this.scene.add(this.aiRacers.group);

    this.particles = new ParticleSystem();
    this.scene.add(this.particles.mesh);

    this.physics = new BikePhysics(this.track);
    this.physics.setBikeSpec(initBikeSpec);
    this.physics.setRiderSpec(initRiderSpec);

    this.resolveInitialWeather();
    this.applyAtmosphereToScene(this.currentMapId, this.activeWeather);
    this.setGraphicsQuality(this.graphicsQuality);
    this.restartRace();

    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }

    window.addEventListener('resize', this.handleResize);
    window.addEventListener('keydown', this.handleKeyDown);
    window.addEventListener('keyup', this.handleKeyUp);
    window.addEventListener('blur', this.handleWindowBlur);
    if (typeof ResizeObserver !== 'undefined') {
      this.resizeObserver = new ResizeObserver(() => this.handleResize());
      this.resizeObserver.observe(this.container);
    }

    this.lastTimeMs = performance.now();
    this.tick();
  }

  private buildRealisticSkyDome(): void {
    const geo = new THREE.SphereGeometry(620, 32, 20);
    this.skyMat = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      uniforms: {
        topColor: { value: new THREE.Color(0x1d3557) },
        midColor: { value: new THREE.Color(0x527396) },
        horizonColor: { value: new THREE.Color(0x7a8ca3) },
        emberColor: { value: new THREE.Color(0xd98a54) },
        sunDir: { value: new THREE.Vector3(55, 24, -65).normalize() },
        uTime: { value: 0 },
      },
      vertexShader: `
        varying vec3 vWorldPos;
        void main() {
          vec4 wp = modelMatrix * vec4(position, 1.0);
          vWorldPos = wp.xyz;
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: `
        varying vec3 vWorldPos;
        uniform vec3 topColor;
        uniform vec3 midColor;
        uniform vec3 horizonColor;
        uniform vec3 emberColor;
        uniform vec3 sunDir;
        uniform float uTime;

        float cloudBand(vec3 d) {
          float n1 = sin(d.x * 6.5 + uTime * 0.05) * cos(d.z * 5.8 - uTime * 0.04);
          float n2 = sin(d.x * 14.0 - d.z * 11.0 + uTime * 0.08);
          return clamp(0.45 + 0.32 * n1 + 0.2 * n2, 0.0, 1.0);
        }

        void main() {
          vec3 dir = normalize(vWorldPos);
          float h = dir.y;
          vec3 col = mix(horizonColor, midColor, smoothstep(0.0, 0.24, h));
          col = mix(col, topColor, smoothstep(0.24, 0.88, h));

          float sunDot = max(0.0, dot(dir, sunDir));
          float horizonBand = exp(-max(h, 0.0) * 5.8);
          col = mix(col, emberColor, pow(sunDot, 2.0) * horizonBand * 0.72);
          col += vec3(1.0, 0.78, 0.56) * pow(sunDot, 14.0) * 0.36;
          col += vec3(1.0, 0.92, 0.8) * smoothstep(0.9965, 0.9995, sunDot) * 0.65;

          float c = cloudBand(dir);
          vec3 cloudTint = mix(midColor * 1.12, emberColor * 1.15, pow(sunDot, 2.5));
          col = mix(col, cloudTint, c * smoothstep(0.06, 0.45, h) * 0.26);

          col = mix(horizonColor, col, smoothstep(-0.02, 0.07, h));
          gl_FragColor = vec4(col, 1.0);
        }
      `,
    });
    const sky = new THREE.Mesh(geo, this.skyMat);
    this.scene.add(sky);
    this.disposables.push(geo, this.skyMat);
  }

  private resolveInitialWeather(): void {
    const mapSpec = getMapSpec(this.currentMapId);
    this.activeWeather =
      this.weatherMode === 'auto' ? mapSpec.defaultWeather : this.weatherMode;
    this.dynamicWeatherTimer = 0;
  }

  private applyWeatherToEngine(weather: WeatherType): void {
    this.activeWeather = weather;
    this.physics.setWeather(weather);
    this.weatherSystem.setWeather(weather);
    this.track.setRoadWetness(weather);
    this.applyAtmosphereToScene(this.currentMapId, weather);
  }

  private applyAtmosphereToScene(mapId: MapId, weather: WeatherType): void {
    const atmo = getMapAtmosphere(mapId);

    // Modulate fog density, fog color, and sunlight intensity based on dynamic weather
    const fogColor = new THREE.Color(atmo.fogColor);
    let fogDensity = atmo.fogDensity;
    let sunMul = 1.0;
    let hemiMul = 1.0;

    if (weather === 'rain') {
      _weatherFogTint.setHex(0x334155);
      fogColor.lerp(_weatherFogTint, 0.42);
      fogDensity = Math.max(atmo.fogDensity, 0.0058);
      sunMul = 0.64;
      hemiMul = 0.88;
    } else if (weather === 'snow') {
      _weatherFogTint.setHex(0xdbeafe);
      fogColor.lerp(_weatherFogTint, 0.55);
      fogDensity = Math.max(atmo.fogDensity, 0.0068);
      sunMul = 0.72;
      hemiMul = 1.15;
    }

    if (this.scene.background instanceof THREE.Color) {
      this.scene.background.copy(fogColor);
    } else {
      this.scene.background = fogColor.clone();
    }
    this.scene.fog = new THREE.FogExp2(fogColor.getHex(), fogDensity);

    this.skyMat.uniforms.topColor.value
      .setHex(atmo.skyTop)
      .lerp(fogColor, weather === 'clear' ? 0 : 0.35);
    this.skyMat.uniforms.midColor.value
      .setHex(atmo.skyMid)
      .lerp(fogColor, weather === 'clear' ? 0 : 0.45);
    this.skyMat.uniforms.horizonColor.value.copy(fogColor);
    this.skyMat.uniforms.emberColor.value
      .setHex(atmo.skyEmber)
      .lerp(fogColor, weather === 'clear' ? 0 : 0.5);

    this.sunLight.color.setHex(atmo.sunColor);
    this.sunLight.intensity = atmo.sunIntensity * sunMul;
    this.hemiLight.color.setHex(atmo.hemiSky);
    this.hemiLight.groundColor.setHex(atmo.hemiGround);
    this.hemiLight.intensity = atmo.hemiIntensity * hemiMul;
  }

  public setWeatherMode(mode: WeatherMode): void {
    this.weatherMode = mode;
    this.resolveInitialWeather();
    this.applyWeatherToEngine(this.activeWeather);
  }

  public setLoadout(bikeId: BikeId, riderId: RiderId, mapId: MapId): void {
    const bikeChanged = bikeId !== this.currentBikeId;
    const riderChanged = riderId !== this.currentRiderId;
    const mapChanged = mapId !== this.currentMapId;

    this.currentBikeId = bikeId;
    this.currentRiderId = riderId;

    if (bikeChanged || riderChanged) {
      const bikeSpec = getBikeSpec(bikeId);
      const riderSpec = getRiderSpec(riderId);
      this.bikeModel.applyLivery(bikeSpec, riderSpec);
      this.physics.setBikeSpec(bikeSpec);
      this.physics.setRiderSpec(riderSpec);
      this.aiRacers.syncPlayerLoadout(bikeId, riderId);
    }

    if (mapChanged) {
      this.currentMapId = mapId;
      this.scene.remove(this.track.group);
      this.track.dispose();
      this.track = new TrackSystem(this.maxAnisotropy, mapId);
      this.scene.add(this.track.group);
      this.resolveInitialWeather();
      this.applyWeatherToEngine(this.activeWeather);
      this.setGraphicsQuality(this.graphicsQuality);
      this.restartRace();
    }
  }

  private getTargetPixelRatio(): number {
    if (this.isSoftwareGl) return 1;
    const dpr = window.devicePixelRatio || 1;
    if (this.graphicsQuality === 'low') return Math.min(dpr, 0.85);
    if (this.graphicsQuality === 'medium') return 1;
    return Math.min(dpr, 1.25);
  }

  public setGraphicsQuality(quality: GraphicsQuality): void {
    this.graphicsQuality = quality;
    this.renderer.setPixelRatio(this.getTargetPixelRatio());

    const prevShadowsOn = this.renderer.shadowMap.enabled;
    const shadowsOn = !this.isSoftwareGl && quality !== 'low';
    this.renderer.shadowMap.enabled = shadowsOn;
    this.sunLight.castShadow = shadowsOn;
    this.bikeModel.setShadowCasting(shadowsOn);
    this.remoteBikeModel.setShadowCasting(shadowsOn);
    this.aiRacers.setShadowCasting(shadowsOn);

    this.bikeModel.setHeadlightEnabled(
      quality !== 'low' &&
        (this.currentMapId === 'map_midnight' ||
          this.activeWeather !== 'clear')
    );

    if (quality === 'low') {
      this.scene.environmentIntensity = 0.42;
    } else if (quality === 'medium') {
      this.scene.environmentIntensity = 0.52;
    } else {
      this.scene.environmentIntensity = 0.6;
    }

    const desiredShadowSize = 1024;
    const shadowSizeChanged =
      shadowsOn && this.sunLight.shadow.mapSize.width !== desiredShadowSize;
    if (shadowSizeChanged) {
      this.sunLight.shadow.mapSize.set(desiredShadowSize, desiredShadowSize);
      if (this.sunLight.shadow.map) {
        this.sunLight.shadow.map.dispose();
        this.sunLight.shadow.map = null;
      }
    }
    if (prevShadowsOn !== shadowsOn || shadowSizeChanged) {
      this.renderer.shadowMap.needsUpdate = true;
    }
  }

  public setMultiplayerSession(
    active: boolean,
    role: MultiplayerRole | null,
    remoteBikeId?: BikeId,
    remoteRiderId?: RiderId
  ): void {
    this.multiplayerActive = active;
    this.multiplayerRole = role;
    this.remoteTargetState = null;
    if (active && remoteBikeId && remoteRiderId) {
      this.remoteBikeModel.applyLivery(
        getBikeSpec(remoteBikeId),
        getRiderSpec(remoteRiderId)
      );
    }
    this.remoteBikeModel.root.visible = active;
  }

  public pushRemoteState(state: RemoteRacerState): void {
    if (!this.multiplayerActive) return;
    const dist = Math.hypot(
      state.x - this.remoteSmoothed.x,
      state.z - this.remoteSmoothed.z
    );
    if (!this.remoteTargetState || dist > 18) {
      this.remoteSmoothed = { ...state };
    }
    this.remoteTargetState = state;
  }

  public getLocalNetworkState(): RemoteRacerState {
    return {
      x: this.physics.x,
      y: this.physics.y,
      z: this.physics.z,
      yaw: this.physics.yaw,
      pitch: this.physics.pitch,
      roll: this.physics.roll,
      steerVisual: this.physics.steerVisual,
      wheelRotation: this.physics.wheelRotation,
      speedKmh: Math.round(Math.abs(this.physics.speed) * 3.6),
      braking:
        this.combinedInput.brake &&
        this.physics.speed > 1 &&
        !this.physics.crashed,
      airborne: !this.physics.grounded,
      crashed: this.physics.crashed,
      finished: this.physics.finished,
      totalProgress: this.physics.getTotalRaceProgress(this.track),
    };
  }

  public setStatus(next: GameStatus): void {
    this.status = next;
    if (next !== 'playing') {
      this.sound.update({
        active: false,
        rpmNormalized: 0,
        speedKmh: 0,
        throttle: false,
        braking: false,
        onShoulder: false,
        airborne: false,
      });
    }
  }

  public setTouchInput(key: keyof InputState, pressed: boolean): void {
    this.touchInput[key] = pressed;
  }

  public clearInputs(): void {
    this.touchInput.gas = false;
    this.touchInput.brake = false;
    this.touchInput.left = false;
    this.touchInput.right = false;
    this.touchInput.stunt = false;
    this.keyInput.gas = false;
    this.keyInput.brake = false;
    this.keyInput.left = false;
    this.keyInput.right = false;
    this.keyInput.stunt = false;
  }

  public restartRace(): void {
    this.clearInputs();
    this.particles.clear();
    this.resolveInitialWeather();
    this.applyWeatherToEngine(this.activeWeather);

    const totalLaps = getMapSpec(this.currentMapId).totalLaps;
    const gridSlot = this.multiplayerActive
      ? this.multiplayerRole === 'guest'
        ? 'guest'
        : 'host'
      : 'solo';
    this.physics.reset(this.track, totalLaps, gridSlot);
    this.aiRacers.reset(this.track, this.multiplayerActive);

    this.remoteTargetState = null;
    const startSample = this.track.samples[22];
    const remoteLane = gridSlot === 'guest' ? 2.2 : -2.2;
    const rx = startSample.x + startSample.nx * remoteLane;
    const rz = startSample.z + startSample.nz * remoteLane;
    this.remoteSmoothed = {
      x: rx,
      y: this.track.groundHeightAt(rx, rz),
      z: rz,
      yaw: Math.atan2(startSample.tx, startSample.tz),
      pitch: startSample.pitch,
      roll: 0,
      steerVisual: 0,
      wheelRotation: 0,
      speedKmh: 0,
      braking: false,
      airborne: false,
      crashed: false,
      finished: false,
      totalProgress: 0,
    };
    this.syncRemoteBikeVisuals();

    this.hitstopTimer = 0;
    this.cameraShake = 0;
    this.crowdCheerCooldown = 0;
    this.syncBikeTransform();
    this.snapCameraToBike();
    this.updateCameraMatchedShadows();
    const info = this.track.getTrackInfoAt(this.physics.x, this.physics.z);
    const playerProgress = this.physics.getTotalRaceProgress(this.track);
    const pos = this.computePlayerRank(playerProgress);
    this.lastKnownRank = pos;
    const totalRacers =
      this.aiRacers.getTotalRacers() + (this.multiplayerActive ? 1 : 0);
    this.callbacks.onTelemetry(
      this.physics.getTelemetry(info, pos, totalRacers, this.track.penaltyLevel)
    );
  }

  private computePlayerRank(playerProgress: number): number {
    let rank = this.aiRacers.getPlayerRank(playerProgress);
    if (
      this.multiplayerActive &&
      this.remoteSmoothed.totalProgress > playerProgress
    ) {
      rank += 1;
    }
    return rank;
  }

  private syncRemoteBikeVisuals(): void {
    this.remoteBikeModel.root.visible = this.multiplayerActive;
    if (!this.multiplayerActive) return;
    this.remoteBikeModel.root.position.set(
      this.remoteSmoothed.x,
      this.remoteSmoothed.y,
      this.remoteSmoothed.z
    );
    this.remoteBikeModel.root.rotation.y = this.remoteSmoothed.yaw;
    this.remoteBikeModel.updateVisuals({
      leanAngle: this.remoteSmoothed.roll,
      pitchAngle: this.remoteSmoothed.pitch,
      steerAngle: this.remoteSmoothed.steerVisual,
      wheelRotation: this.remoteSmoothed.wheelRotation,
      speedKmh: this.remoteSmoothed.speedKmh,
      braking: this.remoteSmoothed.braking,
      airborne: this.remoteSmoothed.airborne,
      heightAboveGround: 0,
      crashed: this.remoteSmoothed.crashed,
    });
  }

  private updateRemoteBike(dt: number): void {
    if (!this.multiplayerActive) return;
    if (this.remoteTargetState) {
      const t = this.remoteTargetState;
      this.remoteSmoothed.x = THREE.MathUtils.damp(this.remoteSmoothed.x, t.x, 14, dt);
      this.remoteSmoothed.y = THREE.MathUtils.damp(this.remoteSmoothed.y, t.y, 14, dt);
      this.remoteSmoothed.z = THREE.MathUtils.damp(this.remoteSmoothed.z, t.z, 14, dt);

      let dYaw = t.yaw - this.remoteSmoothed.yaw;
      while (dYaw > Math.PI) dYaw -= Math.PI * 2;
      while (dYaw < -Math.PI) dYaw += Math.PI * 2;
      this.remoteSmoothed.yaw += dYaw * Math.min(1, dt * 14);

      this.remoteSmoothed.pitch = THREE.MathUtils.damp(this.remoteSmoothed.pitch, t.pitch, 14, dt);
      this.remoteSmoothed.roll = THREE.MathUtils.damp(this.remoteSmoothed.roll, t.roll, 14, dt);
      this.remoteSmoothed.steerVisual = THREE.MathUtils.damp(this.remoteSmoothed.steerVisual, t.steerVisual, 14, dt);
      this.remoteSmoothed.wheelRotation = t.wheelRotation;
      this.remoteSmoothed.speedKmh = t.speedKmh;
      this.remoteSmoothed.braking = t.braking;
      this.remoteSmoothed.airborne = t.airborne;
      this.remoteSmoothed.crashed = t.crashed;
      this.remoteSmoothed.finished = t.finished;
      this.remoteSmoothed.totalProgress = t.totalProgress;
    }
    this.syncRemoteBikeVisuals();
  }

  private snapCameraToBike(): void {
    const fx = Math.sin(this.physics.yaw);
    const fz = Math.cos(this.physics.yaw);
    const isCar = getBikeSpec(this.currentBikeId).category === 'supercar';
    const dist = isCar ? 7.6 : 6.4;
    const height = isCar ? 3.1 : 2.8;
    _smoothedCamPos.set(
      this.physics.x - fx * dist,
      this.physics.y + height,
      this.physics.z - fz * dist
    );
    _smoothedLookAt.set(
      this.physics.x + fx * 6.0,
      this.physics.y + 1.25,
      this.physics.z + fz * 6.0
    );
    this.camera.position.copy(_smoothedCamPos);
    this.camera.lookAt(_smoothedLookAt);
  }

  private syncBikeTransform(): void {
    this.bikeModel.root.position.set(
      this.physics.x,
      this.physics.y,
      this.physics.z
    );
    this.bikeModel.root.rotation.y = this.physics.yaw;
    this.bikeModel.updateVisuals({
      leanAngle: this.physics.roll,
      pitchAngle: this.physics.pitch,
      steerAngle: this.physics.steerVisual,
      wheelRotation: this.physics.wheelRotation,
      speedKmh: Math.abs(this.physics.speed) * 3.6,
      braking:
        this.combinedInput.brake &&
        this.physics.speed > 1 &&
        !this.physics.crashed,
      airborne: !this.physics.grounded,
      heightAboveGround: this.physics.heightAboveGround,
      crashed: this.physics.crashed,
    });
  }

  private updateCameraMatchedShadows(): void {
    const isCloseOrbit = this.status === 'title' || this.status === 'finished';
    const d = isCloseOrbit ? 16 : 34;

    if (
      this.sunLight.shadow.camera.right !== d ||
      this.sunLight.shadow.camera.left !== -d
    ) {
      this.sunLight.shadow.camera.left = -d;
      this.sunLight.shadow.camera.right = d;
      this.sunLight.shadow.camera.top = d;
      this.sunLight.shadow.camera.bottom = -d;
      this.sunLight.shadow.camera.near = 4;
      this.sunLight.shadow.camera.far = isCloseOrbit ? 115 : 165;
      this.sunLight.shadow.camera.updateProjectionMatrix();
    }

    this.camera.getWorldDirection(_camDir);
    const lead = isCloseOrbit ? 1.5 : 14.5;
    _focusTarget.set(
      this.physics.x + _camDir.x * lead,
      this.physics.y,
      this.physics.z + _camDir.z * lead
    );

    const mapRes = this.sunLight.shadow.mapSize.width || 2048;
    const texelSize = (d * 2) / mapRes;
    _lightRight.set(-_sunDir.z, 0, _sunDir.x).normalize();
    _lightUp.crossVectors(_sunDir, _lightRight).normalize();

    const projR = Math.round(_focusTarget.dot(_lightRight) / texelSize) * texelSize;
    const projU = Math.round(_focusTarget.dot(_lightUp) / texelSize) * texelSize;
    const projD = _focusTarget.dot(_sunDir);

    _focusTarget
      .copy(_lightRight)
      .multiplyScalar(projR)
      .addScaledVector(_lightUp, projU)
      .addScaledVector(_sunDir, projD);

    this.sunLight.target.position.copy(_focusTarget);
    this.sunLight.position
      .copy(_focusTarget)
      .addScaledVector(_sunDir, isCloseOrbit ? 48 : 74);
    this.sunLight.target.updateMatrixWorld();
  }

  private handleResize = (): void => {
    const w = this.container.clientWidth || window.innerWidth;
    const h = Math.max(1, this.container.clientHeight || window.innerHeight);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
    this.renderer.setPixelRatio(this.getTargetPixelRatio());
  };

  private handleKeyDown = (e: KeyboardEvent): void => {
    // Ignore typing inside chat / friend code inputs
    const target = e.target as HTMLElement | null;
    if (
      target &&
      (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA')
    ) {
      return;
    }

    if (e.code === 'Escape') {
      if (this.status === 'playing' || this.status === 'paused') {
        this.callbacks.onPauseRequest();
      }
      return;
    }

    if (
      this.status === 'title' &&
      (e.code === 'Enter' || e.code === 'Space')
    ) {
      e.preventDefault();
      this.callbacks.onStartShortcut();
      return;
    }

    if (e.code === 'KeyW' || e.code === 'ArrowUp') this.keyInput.gas = true;
    if (e.code === 'KeyS' || e.code === 'ArrowDown' || e.code === 'Space') {
      this.keyInput.brake = true;
    }
    if (e.code === 'KeyA' || e.code === 'ArrowLeft') this.keyInput.left = true;
    if (e.code === 'KeyD' || e.code === 'ArrowRight') this.keyInput.right = true;
    if (
      e.code === 'ShiftLeft' ||
      e.code === 'ShiftRight' ||
      e.code === 'KeyF' ||
      e.code === 'KeyE'
    ) {
      this.keyInput.stunt = true;
    }
  };

  private handleKeyUp = (e: KeyboardEvent): void => {
    if (e.code === 'KeyW' || e.code === 'ArrowUp') this.keyInput.gas = false;
    if (e.code === 'KeyS' || e.code === 'ArrowDown' || e.code === 'Space') {
      this.keyInput.brake = false;
    }
    if (e.code === 'KeyA' || e.code === 'ArrowLeft') this.keyInput.left = false;
    if (e.code === 'KeyD' || e.code === 'ArrowRight') this.keyInput.right = false;
    if (
      e.code === 'ShiftLeft' ||
      e.code === 'ShiftRight' ||
      e.code === 'KeyF' ||
      e.code === 'KeyE'
    ) {
      this.keyInput.stunt = false;
    }
  };

  private handleWindowBlur = (): void => {
    this.clearInputs();
  };

  private afterDraw(cb: () => void): void {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      if (this.disposed) return;
      const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
      if (state === gl.UNSIGNALED) {
        this.frameId = window.setTimeout(poll, 5);
      } else {
        if (sync) gl.deleteSync(sync);
        this.frameId = window.setTimeout(cb, 80);
      }
    };
    this.frameId = window.setTimeout(poll, 5);
  }

  private updateDynamicWeather(dt: number): void {
    const mapSpec = getMapSpec(this.currentMapId);
    if (this.weatherMode === 'auto' && mapSpec.dynamicWeather && this.status === 'playing') {
      this.dynamicWeatherTimer += dt;
      if (this.dynamicWeatherTimer >= 22) {
        this.dynamicWeatherTimer = 0;
        let next: WeatherType = this.activeWeather;
        if (this.currentMapId === 'map_blizzard_ice') {
          next = this.activeWeather === 'snow' ? 'clear' : 'snow';
        } else if (this.currentMapId === 'map_volcano_pro') {
          next =
            this.activeWeather === 'snow'
              ? 'rain'
              : this.activeWeather === 'rain'
                ? 'clear'
                : 'snow';
        } else {
          next = this.activeWeather === 'rain' ? 'clear' : 'rain';
        }
        if (next !== this.activeWeather) {
          this.applyWeatherToEngine(next);
        }
      }
    }
  }

  private updateAtmosphere(dt: number): void {
    this.elapsedSec += dt;
    this.skyMat.uniforms.uTime.value = this.elapsedSec;
    this.track.update(this.elapsedSec);
    this.updateDynamicWeather(dt);
    this.weatherSystem.update(
      dt,
      this.physics.x,
      this.physics.y,
      this.physics.z,
      this.elapsedSec
    );
    if (this.crowdCheerCooldown > 0) {
      this.crowdCheerCooldown = Math.max(0, this.crowdCheerCooldown - dt);
    }
  }

  private tick = (): void => {
    if (this.disposed) return;
    const now = performance.now();
    const rawDt = (now - this.lastTimeMs) / 1000;
    this.lastTimeMs = now;
    const dt = Math.min(Math.max(rawDt, 0.001), 0.05);

    this.updateAtmosphere(dt);

    this.combinedInput.gas = this.touchInput.gas || this.keyInput.gas;
    this.combinedInput.brake = this.touchInput.brake || this.keyInput.brake;
    this.combinedInput.left = this.touchInput.left || this.keyInput.left;
    this.combinedInput.right = this.touchInput.right || this.keyInput.right;
    this.combinedInput.stunt = this.touchInput.stunt || this.keyInput.stunt;

    if (this.status === 'title' || this.status === 'finished') {
      this.titleOrbitAngle += dt * 0.28;
      const isCar = getBikeSpec(this.currentBikeId).category === 'supercar';
      const baseR = isCar ? 5.6 : 4.8;
      const r = baseR + Math.sin(this.titleOrbitAngle * 0.6) * 0.8;
      const bx = this.physics.x;
      const by = this.physics.y;
      const bz = this.physics.z;
      this.camera.position.set(
        bx + Math.sin(this.titleOrbitAngle) * r,
        by + 1.55 + Math.sin(this.titleOrbitAngle * 0.9) * 0.35,
        bz + Math.cos(this.titleOrbitAngle) * r
      );
      this.camera.lookAt(bx, by + 0.95, bz - 1.2);
      if (this.camera.fov !== 56) {
        this.camera.fov = 56;
        this.camera.updateProjectionMatrix();
      }
      this.particles.update(dt);
      this.syncBikeTransform();
      this.updateRemoteBike(dt);
      this.updateCameraMatchedShadows();
    } else if (this.status === 'playing') {
      if (this.hitstopTimer > 0) {
        this.hitstopTimer -= dt;
      } else {
        const { events, trackInfo } = this.physics.step(
          dt,
          this.combinedInput,
          this.track
        );

        if (events.bonusEvents.length > 0) {
          this.sound.triggerCoinBonus();
          for (const bonus of events.bonusEvents) {
            this.callbacks.onBonusCoins(bonus);
          }
        }

        const bikeSpec = getBikeSpec(this.currentBikeId);
        const preNudgeProgress = this.physics.getTotalRaceProgress(this.track);
        const { bumpDx, bumpDz } = this.aiRacers.step(
          dt,
          this.track,
          preNudgeProgress,
          this.physics.x,
          this.physics.z,
          this.physics.y,
          bikeSpec.topSpeedMs
        );
        if (bumpDx !== 0 || bumpDz !== 0) {
          this.physics.applyNudge(bumpDx, bumpDz);
        }

        if (this.multiplayerActive && !this.remoteSmoothed.crashed) {
          const dx = this.physics.x - this.remoteSmoothed.x;
          const dz = this.physics.z - this.remoteSmoothed.z;
          const dy = Math.abs(this.physics.y - this.remoteSmoothed.y);
          const dSq = dx * dx + dz * dz;
          if (dy < 1.5 && dSq < 1.44 && dSq > 0.001) {
            const dist = Math.sqrt(dSq);
            const push = (1.2 - dist) * 5.0 * dt;
            this.physics.applyNudge((dx / dist) * push, (dz / dist) * push);
          }
        }

        const playerProgress = this.physics.getTotalRaceProgress(this.track);
        const position = this.computePlayerRank(playerProgress);
        const totalRacers =
          this.aiRacers.getTotalRacers() + (this.multiplayerActive ? 1 : 0);
        const telemetry = this.physics.getTelemetry(
          trackInfo,
          position,
          totalRacers,
          this.track.penaltyLevel
        );
        const crowdProx = this.track.getCrowdCheerIntensityAt(
          this.physics.x,
          this.physics.z
        );

        this.sound.update({
          active: !this.physics.crashed && !this.physics.finished,
          rpmNormalized: telemetry.rpmNormalized,
          speedKmh: telemetry.speedKmh,
          throttle: this.combinedInput.gas,
          braking: this.combinedInput.brake,
          onShoulder: trackInfo.onShoulder || trackInfo.onPenaltyZone,
          airborne: !this.physics.grounded,
          crowdProximity: crowdProx,
        });

        if (
          this.crowdCheerCooldown <= 0 &&
          ((position < this.lastKnownRank && this.physics.raceTimeMs > 2500) ||
            (crowdProx > 0.62 && telemetry.speedKmh > 65))
        ) {
          this.sound.triggerCrowdCheer(position < this.lastKnownRank ? 0.9 : 0.72);
          this.crowdCheerCooldown = 6.5;
        }
        this.lastKnownRank = position;

        if (events.jumped) {
          this.sound.triggerJump();
        }
        if (events.landedIntensity > 0) {
          this.sound.triggerLand(events.landedIntensity);
          this.cameraShake = Math.max(
            this.cameraShake,
            0.16 * events.landedIntensity
          );
          this.particles.emitBurst(
            this.physics.x,
            this.physics.y,
            this.physics.z,
            12,
            'dust'
          );
        }
        if (events.lapCompleted) {
          this.sound.triggerLap();
          this.sound.triggerCrowdCheer(0.95);
          this.crowdCheerCooldown = 4.0;
        }

        if (
          this.physics.grounded &&
          !this.physics.crashed &&
          telemetry.speedKmh > 14 &&
          (trackInfo.onShoulder ||
            trackInfo.onPenaltyZone ||
            this.combinedInput.brake ||
            this.activeWeather === 'rain' ||
            this.activeWeather === 'snow')
        ) {
          this.dustTimer += dt;
          if (this.dustTimer > 0.045) {
            this.dustTimer = 0;
            const fx = Math.sin(this.physics.yaw);
            const fz = Math.cos(this.physics.yaw);
            const isWetSpray = this.activeWeather === 'rain';
            const isSnowSpray = this.activeWeather === 'snow';
            this.particles.spawn(
              this.physics.x - fx * 0.85,
              this.physics.y + 0.1,
              this.physics.z - fz * 0.85,
              -fx * 2.5 + (Math.random() - 0.5) * 1.4,
              1.1 + Math.random() * 1.4,
              -fz * 2.5 + (Math.random() - 0.5) * 1.4,
              trackInfo.onShoulder ? 1.15 : 0.72,
              isSnowSpray ? 0.85 : isWetSpray ? 0.58 : 0.45,
              isSnowSpray ? 0.9 : isWetSpray ? 0.72 : 0.55,
              isSnowSpray ? 0.96 : isWetSpray ? 0.85 : 0.5,
              0.42
            );
          }
        }

        if (events.raceFinished) {
          const coinsEarned = computeRaceCoins(position, this.currentMapId);
          this.sound.triggerVictoryFanfare();
          this.callbacks.onTelemetry(telemetry);
          this.callbacks.onRaceFinish({
            position,
            totalRacers,
            raceTimeMs: telemetry.raceTimeMs,
            bestLapMs: telemetry.bestLapMs,
            coinsEarned,
            bonusCoinsEarned: this.physics.bonusCoinsEarned,
            mapId: this.currentMapId,
          });
        } else if (events.crashReason) {
          this.hitstopTimer = 0.07;
          this.cameraShake = 0.6;
          this.sound.triggerCrash();
          this.particles.emitBurst(
            this.physics.x,
            this.physics.y,
            this.physics.z,
            28,
            'spark'
          );
          this.particles.emitBurst(
            this.physics.x,
            this.physics.y,
            this.physics.z,
            20,
            'dust'
          );
          const copy = CRASH_COPY[events.crashReason];
          this.callbacks.onCrash({
            reason: events.crashReason,
            titleAr: copy.titleAr,
            subtitleAr: copy.subtitleAr,
            speedKmh: telemetry.speedKmh,
            raceTimeMs: telemetry.raceTimeMs,
            lap: telemetry.lap,
          });
        }

        this.telemetryTimer += dt;
        if (
          this.telemetryTimer >= 0.085 ||
          events.crashReason ||
          events.raceFinished
        ) {
          this.telemetryTimer = 0;
          this.callbacks.onTelemetry(telemetry);
        }
      }

      this.particles.update(dt);
      this.syncBikeTransform();
      this.updateRemoteBike(dt);
      this.updateChaseCamera(dt);
      this.updateCameraMatchedShadows();
    } else if (this.status === 'crashed') {
      this.particles.update(dt);
      this.syncBikeTransform();
      this.updateRemoteBike(dt);
      this.updateChaseCamera(dt);
      this.updateCameraMatchedShadows();
    }

    this.renderer.render(this.scene, this.camera);

    if (this.isSoftwareGl) {
      this.afterDraw(this.tick);
    } else {
      this.frameId = requestAnimationFrame(this.tick);
    }
  };

  private updateChaseCamera(dt: number): void {
    const fx = Math.sin(this.physics.yaw);
    const fz = Math.cos(this.physics.yaw);
    const speedRatio = THREE.MathUtils.clamp(
      Math.abs(this.physics.speed) / 72,
      0,
      1
    );

    const isCar = getBikeSpec(this.currentBikeId).category === 'supercar';
    const chaseDist = THREE.MathUtils.lerp(isCar ? 6.6 : 5.8, isCar ? 8.1 : 7.3, speedRatio);
    const chaseHeight = THREE.MathUtils.lerp(isCar ? 2.75 : 2.45, isCar ? 3.15 : 2.9, speedRatio);

    _desiredCamPos.set(
      this.physics.x - fx * chaseDist,
      this.physics.y + chaseHeight,
      this.physics.z - fz * chaseDist
    );
    _desiredLookAt.set(
      this.physics.x + fx * (5.2 + speedRatio * 4.5),
      this.physics.y + 1.15,
      this.physics.z + fz * (5.2 + speedRatio * 4.5)
    );

    _smoothedCamPos.x = THREE.MathUtils.damp(
      _smoothedCamPos.x,
      _desiredCamPos.x,
      9.5,
      dt
    );
    _smoothedCamPos.y = THREE.MathUtils.damp(
      _smoothedCamPos.y,
      _desiredCamPos.y,
      7.5,
      dt
    );
    _smoothedCamPos.z = THREE.MathUtils.damp(
      _smoothedCamPos.z,
      _desiredCamPos.z,
      9.5,
      dt
    );

    _smoothedLookAt.x = THREE.MathUtils.damp(
      _smoothedLookAt.x,
      _desiredLookAt.x,
      12,
      dt
    );
    _smoothedLookAt.y = THREE.MathUtils.damp(
      _smoothedLookAt.y,
      _desiredLookAt.y,
      10,
      dt
    );
    _smoothedLookAt.z = THREE.MathUtils.damp(
      _smoothedLookAt.z,
      _desiredLookAt.z,
      12,
      dt
    );

    this.camera.position.copy(_smoothedCamPos);

    if (this.cameraShake > 0.002) {
      this.camera.position.x += (Math.random() - 0.5) * this.cameraShake;
      this.camera.position.y += (Math.random() - 0.5) * this.cameraShake * 0.8;
      this.cameraShake = THREE.MathUtils.damp(this.cameraShake, 0, 10, dt);
    }

    this.camera.lookAt(_smoothedLookAt);
    this.camera.rotation.z += this.physics.roll * 0.11;

    const targetFov = THREE.MathUtils.lerp(62, 80, speedRatio);
    const nextFov = THREE.MathUtils.damp(this.camera.fov, targetFov, 6, dt);
    if (Math.abs(nextFov - this.camera.fov) > 0.01) {
      this.camera.fov = nextFov;
      this.camera.updateProjectionMatrix();
    }
  }

  public dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    clearTimeout(this.frameId);

    window.removeEventListener('resize', this.handleResize);
    window.removeEventListener('keydown', this.handleKeyDown);
    window.removeEventListener('keyup', this.handleKeyUp);
    window.removeEventListener('blur', this.handleWindowBlur);
    this.resizeObserver?.disconnect();
    this.resizeObserver = null;

    this.sound.dispose();
    this.track.dispose();
    this.weatherSystem.dispose();
    this.bikeModel.dispose();
    this.remoteBikeModel.dispose();
    this.aiRacers.dispose();
    this.particles.dispose();
    for (const d of this.disposables) {
      d.dispose();
    }
    this.renderer.dispose();
    if (this.renderer.domElement.parentElement === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
