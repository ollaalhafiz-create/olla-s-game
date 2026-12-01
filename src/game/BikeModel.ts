import * as THREE from 'three';
import type { BikeAeroKit, BikeSpec, RiderSpec, VehicleCategory } from '../types/game';
import {
  buildMotoGPHelmetGroup,
  buildRealBikeAssembly,
  buildRealRiderAssembly,
  getExternalAssetsSync,
  onExternalAssetsLoaded,
  type ExternalAssetsBundle,
  type RealBikeRig,
  type RealRiderRig,
} from './ExternalAssets';

export interface BikeVisualParams {
  leanAngle: number; // + right, - left (radians)
  pitchAngle: number; // + nose up, - nose down (radians)
  steerAngle: number; // + left, - right (radians)
  wheelRotation: number; // cumulative forward spin (radians)
  speedKmh: number;
  braking: boolean;
  airborne: boolean;
  heightAboveGround: number;
  crashed: boolean;
}

const _kneeEuler = new THREE.Euler();
const _kneeQuat = new THREE.Quaternion();

export class BikeModel {
  public readonly root = new THREE.Group();
  private readonly bikeTiltGroup = new THREE.Group();
  private readonly proceduralBikeGroup = new THREE.Group();
  private readonly mountainBikeGroup = new THREE.Group();
  private readonly desertBikeGroup = new THREE.Group();
  private readonly supercarGroup = new THREE.Group();

  private readonly steeringGroup = new THREE.Group();
  private readonly frontWheelSpin = new THREE.Group();
  private readonly rearWheelSpin = new THREE.Group();

  private readonly mtbSteeringGroup = new THREE.Group();
  private readonly mtbFrontWheel = new THREE.Group();
  private readonly mtbRearWheel = new THREE.Group();

  private readonly desertSteeringGroup = new THREE.Group();
  private readonly desertFrontWheel = new THREE.Group();
  private readonly desertRearWheel = new THREE.Group();

  private readonly carFrontWheels: THREE.Group[] = [];
  private readonly carFrontSteerPivots: THREE.Group[] = [];
  private readonly carRearWheels: THREE.Group[] = [];

  private readonly riderGroup = new THREE.Group();
  private readonly riderTorso = new THREE.Group();
  private readonly leftArmGroup = new THREE.Group();
  private readonly rightArmGroup = new THREE.Group();
  private readonly aeroWingletsGroup = new THREE.Group();
  private readonly tailFinsGroup = new THREE.Group();
  private readonly contactShadow: THREE.Mesh;
  private readonly brakeLightMat: THREE.MeshStandardMaterial;
  private readonly bodyPaintMat: THREE.MeshPhysicalMaterial;
  private readonly accentStripeMat: THREE.MeshStandardMaterial;
  private readonly rimMat: THREE.MeshStandardMaterial;
  private readonly forkGoldMat: THREE.MeshStandardMaterial;
  private readonly suitMat: THREE.MeshStandardMaterial;
  private readonly trimMat: THREE.MeshStandardMaterial;
  private readonly helmetAccentMat: THREE.MeshStandardMaterial;
  private readonly helmetShellMat: THREE.MeshPhysicalMaterial;
  private readonly visorMat: THREE.MeshPhysicalMaterial;
  private readonly headlightBeam: THREE.SpotLight | null = null;
  private readonly headlightTarget = new THREE.Object3D();
  private readonly shadowMeshes: THREE.Mesh[] = [];
  private readonly disposables: Array<{ dispose: () => void }> = [];
  private readonly isSoftwareGl: boolean;
  private readonly isHero: boolean;

  private realBike: RealBikeRig | null = null;
  private realRider: RealRiderRig | null = null;
  private currentBikeSpec: BikeSpec | null = null;
  private currentRiderSpec: RiderSpec | null = null;
  private currentCategory: VehicleCategory = 'sport';
  private shadowCastingEnabled = true;
  private unsubAssets: (() => void) | null = null;

  public readonly wheelRadius = 0.36;

  constructor(
    maxAnisotropy: number,
    isSoftwareGl: boolean,
    enableHeadlightBeam = true,
    isHero = enableHeadlightBeam
  ) {
    this.isSoftwareGl = isSoftwareGl;
    this.isHero = isHero;
    this.shadowCastingEnabled = !isSoftwareGl;
    this.contactShadow = this.createContactShadow();
    this.root.add(this.contactShadow);
    this.root.add(this.bikeTiltGroup);
    this.bikeTiltGroup.add(this.proceduralBikeGroup);
    this.bikeTiltGroup.add(this.mountainBikeGroup);
    this.bikeTiltGroup.add(this.desertBikeGroup);
    this.bikeTiltGroup.add(this.supercarGroup);

    this.mountainBikeGroup.visible = false;
    this.desertBikeGroup.visible = false;
    this.supercarGroup.visible = false;

    const tireTex = this.createTireTreadTexture(maxAnisotropy);
    const carbonTex = this.createCarbonWeaveTexture(maxAnisotropy);

    const tireMat = new THREE.MeshStandardMaterial({
      map: tireTex,
      color: 0x1b1f26,
      roughness: 0.9,
      metalness: 0.04,
    });
    const rimMat = new THREE.MeshStandardMaterial({
      color: 0x475569,
      roughness: 0.25,
      metalness: 0.9,
    });
    this.rimMat = rimMat;

    const rotorMat = new THREE.MeshStandardMaterial({
      color: 0x94a3b8,
      roughness: 0.28,
      metalness: 0.88,
    });
    const bodyPaintMat = new THREE.MeshPhysicalMaterial({
      color: 0x1b2029,
      metalness: 0.65,
      roughness: 0.24,
      clearcoat: isSoftwareGl ? 0.4 : 1.0,
      clearcoatRoughness: 0.08,
    });
    this.bodyPaintMat = bodyPaintMat;

    const accentStripeMat = new THREE.MeshStandardMaterial({
      color: 0x94a3b8,
      roughness: 0.3,
      metalness: 0.45,
    });
    this.accentStripeMat = accentStripeMat;

    const carbonMat = new THREE.MeshStandardMaterial({
      map: carbonTex,
      color: 0x191d24,
      roughness: 0.72,
      metalness: 0.24,
    });
    this.suitMat = new THREE.MeshStandardMaterial({
      color: 0xf8fafc,
      roughness: 0.44,
      metalness: 0.1,
    });
    this.trimMat = new THREE.MeshStandardMaterial({
      color: 0xdc2626,
      roughness: 0.35,
      metalness: 0.22,
    });
    this.helmetAccentMat = new THREE.MeshStandardMaterial({
      color: 0xdc2626,
      emissive: 0xdc2626,
      emissiveIntensity: 0.7,
      roughness: 0.22,
      metalness: 0.3,
    });
    this.helmetShellMat = new THREE.MeshPhysicalMaterial({
      map: carbonTex,
      color: 0xd0d6e0,
      roughness: 0.08,
      metalness: 0.34,
      clearcoat: isSoftwareGl ? 0.3 : 1.0,
      clearcoatRoughness: 0.035,
    });
    this.visorMat = new THREE.MeshPhysicalMaterial({
      color: 0x070a10,
      roughness: 0.025,
      metalness: 0.9,
      clearcoat: 1.0,
      iridescence: isSoftwareGl ? 0 : 0.72,
      iridescenceIOR: 1.35,
    });

    const forkGoldMat = new THREE.MeshStandardMaterial({
      color: 0xb48332,
      roughness: 0.22,
      metalness: 0.92,
    });
    this.forkGoldMat = forkGoldMat;

    const shockRedMat = new THREE.MeshStandardMaterial({
      color: 0x991b1b,
      roughness: 0.35,
      metalness: 0.65,
    });
    const titaniumMat = new THREE.MeshStandardMaterial({
      color: 0xa1aab5,
      roughness: 0.26,
      metalness: 0.88,
    });
    const headlightMat = new THREE.MeshStandardMaterial({
      color: 0xf0f9ff,
      emissive: 0xbae6fd,
      emissiveIntensity: 2.2,
      roughness: 0.12,
    });
    this.brakeLightMat = new THREE.MeshStandardMaterial({
      color: 0x991b1b,
      emissive: 0xef4444,
      emissiveIntensity: 0.95,
      roughness: 0.2,
    });

    this.disposables.push(
      tireTex,
      carbonTex,
      tireMat,
      rimMat,
      rotorMat,
      bodyPaintMat,
      accentStripeMat,
      carbonMat,
      this.suitMat,
      this.trimMat,
      this.helmetAccentMat,
      this.helmetShellMat,
      this.visorMat,
      forkGoldMat,
      shockRedMat,
      titaniumMat,
      headlightMat,
      this.brakeLightMat
    );

    // 1. Sport Bike Rear Wheel
    this.rearWheelSpin.position.set(0, this.wheelRadius, -0.74);
    this.buildWheel(this.rearWheelSpin, tireMat, rimMat, rotorMat, 0.22);
    this.proceduralBikeGroup.add(this.rearWheelSpin);

    // 2. Sport Bike Fairing & Frame
    const fairingShape = new THREE.Shape();
    fairingShape.moveTo(-0.8, 0.56);
    fairingShape.lineTo(-0.22, 0.75);
    fairingShape.quadraticCurveTo(0.18, 0.99, 0.56, 0.83);
    fairingShape.lineTo(0.86, 0.62);
    fairingShape.lineTo(0.62, 0.35);
    fairingShape.lineTo(-0.18, 0.34);
    fairingShape.lineTo(-0.7, 0.48);
    fairingShape.closePath();

    const fairingGeo = new THREE.ExtrudeGeometry(fairingShape, {
      steps: 1,
      depth: 0.34,
      bevelEnabled: true,
      bevelThickness: 0.06,
      bevelSize: 0.05,
      bevelSegments: 3,
    });
    fairingGeo.rotateY(-Math.PI / 2);
    fairingGeo.translate(0.17, 0, 0);
    const fairingMesh = new THREE.Mesh(fairingGeo, bodyPaintMat);
    fairingMesh.castShadow = true;
    this.shadowMeshes.push(fairingMesh);
    this.proceduralBikeGroup.add(fairingMesh);

    const sidePlateGeo = new THREE.BoxGeometry(0.44, 0.12, 0.42);
    const sidePlate = new THREE.Mesh(sidePlateGeo, accentStripeMat);
    sidePlate.position.set(0, 0.63, 0.24);
    sidePlate.rotation.x = -0.18;
    this.proceduralBikeGroup.add(sidePlate);

    // Optional MotoGP Aero Side Winglets
    const wingGeo = new THREE.BoxGeometry(0.24, 0.025, 0.18);
    for (const side of [-1, 1]) {
      const wing = new THREE.Mesh(wingGeo, carbonMat);
      wing.position.set(side * 0.29, 0.66, 0.52);
      wing.rotation.z = side * -0.16;
      wing.rotation.y = side * -0.18;
      wing.castShadow = true;
      this.aeroWingletsGroup.add(wing);
    }
    this.aeroWingletsGroup.visible = false;
    this.bikeTiltGroup.add(this.aeroWingletsGroup);

    // Optional Sport Tail Aero Fins
    const tailFinGeo = new THREE.BoxGeometry(0.03, 0.14, 0.28);
    for (const side of [-1, 1]) {
      const fin = new THREE.Mesh(tailFinGeo, accentStripeMat);
      fin.position.set(side * 0.17, 0.82, -0.62);
      fin.rotation.z = side * 0.22;
      this.tailFinsGroup.add(fin);
    }
    this.tailFinsGroup.visible = false;
    this.bikeTiltGroup.add(this.tailFinsGroup);

    const frameTubeGeo = new THREE.CylinderGeometry(0.022, 0.022, 0.72, 8);
    for (const side of [-1, 1]) {
      const tube = new THREE.Mesh(frameTubeGeo, titaniumMat);
      tube.position.set(side * 0.19, 0.58, -0.02);
      tube.rotation.x = 1.18;
      tube.castShadow = true;
      this.shadowMeshes.push(tube);
      this.proceduralBikeGroup.add(tube);
    }

    const engineGeo = new THREE.BoxGeometry(0.32, 0.32, 0.48);
    const engineMesh = new THREE.Mesh(engineGeo, carbonMat);
    engineMesh.position.set(0, 0.42, 0.06);
    engineMesh.castShadow = true;
    this.shadowMeshes.push(engineMesh);
    this.proceduralBikeGroup.add(engineMesh);

    const bellyGeo = new THREE.BoxGeometry(0.34, 0.14, 0.74);
    const bellyMesh = new THREE.Mesh(bellyGeo, carbonMat);
    bellyMesh.position.set(0, 0.26, 0.1);
    bellyMesh.rotation.x = -0.1;
    bellyMesh.castShadow = true;
    this.shadowMeshes.push(bellyMesh);
    this.proceduralBikeGroup.add(bellyMesh);

    const swingGeo = new THREE.BoxGeometry(0.28, 0.09, 0.72);
    const swingMesh = new THREE.Mesh(swingGeo, titaniumMat);
    swingMesh.position.set(0, 0.37, -0.42);
    swingMesh.rotation.x = 0.08;
    swingMesh.castShadow = true;
    this.shadowMeshes.push(swingMesh);
    this.proceduralBikeGroup.add(swingMesh);

    const shockGeo = new THREE.CylinderGeometry(0.045, 0.045, 0.32, 10);
    const shock = new THREE.Mesh(shockGeo, shockRedMat);
    shock.position.set(0, 0.54, -0.34);
    shock.rotation.x = 0.45;
    this.proceduralBikeGroup.add(shock);

    const exhaustGeo = new THREE.CylinderGeometry(0.052, 0.075, 0.58, 12);
    exhaustGeo.rotateX(Math.PI / 2);
    for (const side of [-1, 1]) {
      const pipe = new THREE.Mesh(exhaustGeo, titaniumMat);
      pipe.position.set(side * 0.19, 0.51, -0.58);
      pipe.rotation.x = -0.26;
      pipe.castShadow = true;
      this.shadowMeshes.push(pipe);
      this.proceduralBikeGroup.add(pipe);
    }

    const seatGeo = new THREE.BoxGeometry(0.26, 0.09, 0.45);
    const seatMesh = new THREE.Mesh(seatGeo, carbonMat);
    seatMesh.position.set(0, 0.77, -0.28);
    seatMesh.rotation.x = 0.14;
    this.proceduralBikeGroup.add(seatMesh);

    const tailLightGeo = new THREE.BoxGeometry(0.19, 0.055, 0.08);
    const tailLight = new THREE.Mesh(tailLightGeo, this.brakeLightMat);
    tailLight.position.set(0, 0.79, -0.79);
    this.proceduralBikeGroup.add(tailLight);

    this.disposables.push(
      fairingGeo,
      sidePlateGeo,
      wingGeo,
      tailFinGeo,
      frameTubeGeo,
      engineGeo,
      bellyGeo,
      swingGeo,
      shockGeo,
      exhaustGeo,
      seatGeo,
      tailLightGeo
    );

    // 3. Sport Bike Steering Assembly
    this.steeringGroup.position.set(0, 0.76, 0.56);
    this.proceduralBikeGroup.add(this.steeringGroup);

    const forkGeo = new THREE.CylinderGeometry(0.032, 0.028, 0.66, 10);
    for (const side of [-1, 1]) {
      const fork = new THREE.Mesh(forkGeo, forkGoldMat);
      fork.position.set(side * 0.11, -0.18, 0.11);
      fork.rotation.x = -0.36;
      fork.castShadow = true;
      this.shadowMeshes.push(fork);
      this.steeringGroup.add(fork);
    }

    this.frontWheelSpin.position.set(0, this.wheelRadius - 0.76, 0.25);
    this.buildWheel(this.frontWheelSpin, tireMat, rimMat, rotorMat, 0.16);
    this.steeringGroup.add(this.frontWheelSpin);

    const fenderGeo = new THREE.BoxGeometry(0.17, 0.04, 0.36);
    const fender = new THREE.Mesh(fenderGeo, bodyPaintMat);
    fender.position.set(0, -0.02, 0.24);
    fender.rotation.x = 0.18;
    this.steeringGroup.add(fender);

    const noseGeo = new THREE.BoxGeometry(0.32, 0.22, 0.28);
    const nose = new THREE.Mesh(noseGeo, bodyPaintMat);
    nose.position.set(0, 0.12, 0.12);
    nose.rotation.x = 0.35;
    nose.castShadow = true;
    this.shadowMeshes.push(nose);
    this.steeringGroup.add(nose);

    const visorGeo = new THREE.BoxGeometry(0.24, 0.18, 0.04);
    const screenMat = new THREE.MeshPhysicalMaterial({
      color: 0x0f172a,
      roughness: 0.08,
      metalness: 0.2,
      clearcoat: 1.0,
      transparent: true,
      opacity: 0.78,
    });
    const windscreen = new THREE.Mesh(visorGeo, screenMat);
    windscreen.position.set(0, 0.26, 0.1);
    windscreen.rotation.x = -0.62;
    this.steeringGroup.add(windscreen);

    const headGeo = new THREE.BoxGeometry(0.22, 0.06, 0.06);
    const headlight = new THREE.Mesh(headGeo, headlightMat);
    headlight.position.set(0, 0.1, 0.25);
    this.steeringGroup.add(headlight);

    if (enableHeadlightBeam) {
      this.headlightBeam = new THREE.SpotLight(
        0xfff1d6,
        isSoftwareGl ? 18 : 34,
        68,
        Math.PI / 5,
        0.55,
        1.35
      );
      this.headlightBeam.position.set(0, 0.88, 0.82);
      this.headlightTarget.position.set(0, -0.44, 22);
      this.bikeTiltGroup.add(this.headlightBeam);
      this.bikeTiltGroup.add(this.headlightTarget);
      this.headlightBeam.target = this.headlightTarget;
    }

    const blackBarMat = new THREE.MeshStandardMaterial({
      color: 0x0b0d12,
      roughness: 0.36,
      metalness: 0.45,
    });
    const blackGripMat = new THREE.MeshStandardMaterial({
      color: 0x07080b,
      roughness: 0.9,
      metalness: 0.04,
    });
    const mirrorGlassMat = new THREE.MeshPhysicalMaterial({
      color: 0x0b0f16,
      roughness: 0.04,
      metalness: 0.96,
      clearcoat: 1.0,
    });

    const barGeo = new THREE.CylinderGeometry(0.018, 0.018, 0.68, 8);
    barGeo.rotateZ(Math.PI / 2);
    const bar = new THREE.Mesh(barGeo, blackBarMat);
    bar.position.set(0, 0.24, -0.02);
    this.steeringGroup.add(bar);

    const gripGeo = new THREE.CylinderGeometry(0.025, 0.025, 0.14, 8);
    gripGeo.rotateZ(Math.PI / 2);
    const guardGeo = new THREE.BoxGeometry(0.14, 0.045, 0.065);
    const mirrorStalkGeo = new THREE.CylinderGeometry(0.008, 0.009, 0.14, 6);
    const mirrorHousingGeo = new THREE.BoxGeometry(0.11, 0.065, 0.032);
    const mirrorLensGeo = new THREE.PlaneGeometry(0.095, 0.052);
    for (const side of [-1, 1]) {
      const grip = new THREE.Mesh(gripGeo, blackGripMat);
      grip.position.set(side * 0.28, 0.24, -0.02);
      this.steeringGroup.add(grip);

      const guard = new THREE.Mesh(guardGeo, blackBarMat);
      guard.position.set(side * 0.31, 0.25, 0.04);
      guard.rotation.y = side * -0.25;
      this.steeringGroup.add(guard);

      const stalk = new THREE.Mesh(mirrorStalkGeo, blackBarMat);
      stalk.position.set(side * 0.24, 0.31, 0.01);
      stalk.rotation.z = side * -0.38;
      this.steeringGroup.add(stalk);

      const housing = new THREE.Mesh(mirrorHousingGeo, blackBarMat);
      housing.position.set(side * 0.29, 0.37, 0.02);
      housing.rotation.y = side * -0.22;
      this.steeringGroup.add(housing);

      const lens = new THREE.Mesh(mirrorLensGeo, mirrorGlassMat);
      lens.position.set(side * 0.29, 0.37, 0.002);
      lens.rotation.y = Math.PI + side * -0.22;
      this.steeringGroup.add(lens);
    }

    this.disposables.push(
      forkGeo,
      fenderGeo,
      noseGeo,
      visorGeo,
      screenMat,
      headGeo,
      blackBarMat,
      blackGripMat,
      mirrorGlassMat,
      barGeo,
      gripGeo,
      guardGeo,
      mirrorStalkGeo,
      mirrorHousingGeo,
      mirrorLensGeo
    );

    // 4. Build Mountain Bike (Downhill MTB), Desert Rally Bike & Futuristic Supercar
    this.buildMountainBike(tireMat, rimMat, rotorMat, bodyPaintMat, accentStripeMat, carbonMat, forkGoldMat, titaniumMat, blackBarMat, blackGripMat);
    this.buildDesertBike(tireMat, rimMat, rotorMat, bodyPaintMat, accentStripeMat, carbonMat, forkGoldMat, titaniumMat, headlightMat, screenMat, blackBarMat, blackGripMat);
    this.buildSupercar(tireMat, rimMat, rotorMat, bodyPaintMat, accentStripeMat, carbonMat, headlightMat, titaniumMat, screenMat);

    // 5. Articulated Modern Racer Rider
    this.buildRider(this.suitMat, this.trimMat);
    this.bikeTiltGroup.add(this.riderGroup);

    // 6. Mount Real External GLTF Sport Bike & Rigged Rider (sync if cached, else async)
    const cached = getExternalAssetsSync();
    if (cached) {
      this.mountRealAssets(cached);
    } else {
      this.unsubAssets = onExternalAssetsLoaded(() => {
        const bundle = getExternalAssetsSync();
        if (bundle) {
          this.mountRealAssets(bundle);
        }
      });
    }
  }

  private buildMountainBike(
    tireMat: THREE.Material,
    rimMat: THREE.Material,
    rotorMat: THREE.Material,
    paintMat: THREE.Material,
    accentMat: THREE.Material,
    carbonMat: THREE.Material,
    forkMat: THREE.Material,
    titaniumMat: THREE.Material,
    blackBarMat: THREE.Material,
    blackGripMat: THREE.Material
  ): void {
    const g = this.mountainBikeGroup;

    // Knobby narrow mountain wheels
    this.mtbRearWheel.position.set(0, this.wheelRadius, -0.75);
    this.buildWheel(this.mtbRearWheel, tireMat, rimMat, rotorMat, 0.12);
    g.add(this.mtbRearWheel);

    // Hydroformed mountain diamond frame tubes
    const downTubeGeo = new THREE.CylinderGeometry(0.036, 0.044, 0.92, 10);
    const downTube = new THREE.Mesh(downTubeGeo, paintMat);
    downTube.position.set(0, 0.56, 0.12);
    downTube.rotation.x = 0.84;
    downTube.castShadow = true;
    this.shadowMeshes.push(downTube);
    g.add(downTube);

    const topTubeGeo = new THREE.CylinderGeometry(0.032, 0.034, 0.78, 10);
    const topTube = new THREE.Mesh(topTubeGeo, accentMat);
    topTube.position.set(0, 0.79, 0.04);
    topTube.rotation.x = 1.44;
    topTube.castShadow = true;
    this.shadowMeshes.push(topTube);
    g.add(topTube);

    const seatTubeGeo = new THREE.CylinderGeometry(0.028, 0.034, 0.54, 10);
    const seatTube = new THREE.Mesh(seatTubeGeo, paintMat);
    seatTube.position.set(0, 0.58, -0.25);
    seatTube.rotation.x = -0.34;
    g.add(seatTube);

    // Rear stays & mid-drive e-MTB power pack
    const stayGeo = new THREE.CylinderGeometry(0.018, 0.018, 0.58, 8);
    for (const side of [-1, 1]) {
      const stay = new THREE.Mesh(stayGeo, titaniumMat);
      stay.position.set(side * 0.09, 0.52, -0.5);
      stay.rotation.x = 1.05;
      g.add(stay);
    }

    const motorGeo = new THREE.BoxGeometry(0.18, 0.22, 0.28);
    const motor = new THREE.Mesh(motorGeo, carbonMat);
    motor.position.set(0, 0.36, -0.12);
    g.add(motor);

    const mtbSeatGeo = new THREE.BoxGeometry(0.16, 0.06, 0.32);
    const mtbSeat = new THREE.Mesh(mtbSeatGeo, carbonMat);
    mtbSeat.position.set(0, 0.85, -0.32);
    g.add(mtbSeat);

    const mtbTailGeo = new THREE.BoxGeometry(0.1, 0.04, 0.06);
    const mtbTail = new THREE.Mesh(mtbTailGeo, this.brakeLightMat);
    mtbTail.position.set(0, 0.83, -0.49);
    g.add(mtbTail);

    // Dual-crown tall MTB steering forks & wide handlebar
    this.mtbSteeringGroup.position.set(0, 0.82, 0.52);
    g.add(this.mtbSteeringGroup);

    const mtbForkGeo = new THREE.CylinderGeometry(0.028, 0.024, 0.76, 10);
    for (const side of [-1, 1]) {
      const fk = new THREE.Mesh(mtbForkGeo, forkMat);
      fk.position.set(side * 0.085, -0.22, 0.14);
      fk.rotation.x = -0.38;
      fk.castShadow = true;
      this.shadowMeshes.push(fk);
      this.mtbSteeringGroup.add(fk);
    }

    this.mtbFrontWheel.position.set(0, this.wheelRadius - 0.82, 0.28);
    this.buildWheel(this.mtbFrontWheel, tireMat, rimMat, rotorMat, 0.11);
    this.mtbSteeringGroup.add(this.mtbFrontWheel);

    const highFenderGeo = new THREE.BoxGeometry(0.14, 0.03, 0.42);
    const highFender = new THREE.Mesh(highFenderGeo, paintMat);
    highFender.position.set(0, 0.06, 0.22);
    highFender.rotation.x = -0.15;
    this.mtbSteeringGroup.add(highFender);

    const barGeo = new THREE.CylinderGeometry(0.017, 0.017, 0.82, 8);
    barGeo.rotateZ(Math.PI / 2);
    const bar = new THREE.Mesh(barGeo, blackBarMat);
    bar.position.set(0, 0.22, -0.02);
    this.mtbSteeringGroup.add(bar);

    const gripGeo = new THREE.CylinderGeometry(0.024, 0.024, 0.15, 8);
    gripGeo.rotateZ(Math.PI / 2);
    for (const side of [-1, 1]) {
      const grip = new THREE.Mesh(gripGeo, blackGripMat);
      grip.position.set(side * 0.35, 0.22, -0.02);
      this.mtbSteeringGroup.add(grip);
    }

    this.disposables.push(
      downTubeGeo,
      topTubeGeo,
      seatTubeGeo,
      stayGeo,
      motorGeo,
      mtbSeatGeo,
      mtbTailGeo,
      mtbForkGeo,
      highFenderGeo,
      barGeo,
      gripGeo
    );
  }

  private buildDesertBike(
    tireMat: THREE.Material,
    rimMat: THREE.Material,
    rotorMat: THREE.Material,
    paintMat: THREE.Material,
    accentMat: THREE.Material,
    carbonMat: THREE.Material,
    forkMat: THREE.Material,
    titaniumMat: THREE.Material,
    headlightMat: THREE.Material,
    screenMat: THREE.Material,
    blackBarMat: THREE.Material,
    blackGripMat: THREE.Material
  ): void {
    const g = this.desertBikeGroup;

    // Wide rugged rear wheel
    this.desertRearWheel.position.set(0, this.wheelRadius, -0.76);
    this.buildWheel(this.desertRearWheel, tireMat, rimMat, rotorMat, 0.2);
    g.add(this.desertRearWheel);

    // High-clearance desert bash skidplate + engine
    const bashGeo = new THREE.BoxGeometry(0.32, 0.16, 0.68);
    const bash = new THREE.Mesh(bashGeo, titaniumMat);
    bash.position.set(0, 0.34, 0.05);
    bash.rotation.x = -0.14;
    g.add(bash);

    // Sculpted Dakar wide fuel tanks
    const tankGeo = new THREE.BoxGeometry(0.46, 0.28, 0.68);
    const tank = new THREE.Mesh(tankGeo, paintMat);
    tank.position.set(0, 0.72, 0.12);
    tank.rotation.x = -0.14;
    tank.castShadow = true;
    this.shadowMeshes.push(tank);
    g.add(tank);

    const shroudGeo = new THREE.BoxGeometry(0.5, 0.12, 0.44);
    const shroud = new THREE.Mesh(shroudGeo, accentMat);
    shroud.position.set(0, 0.68, 0.24);
    shroud.rotation.x = -0.12;
    g.add(shroud);

    const seatGeo = new THREE.BoxGeometry(0.26, 0.1, 0.62);
    const seat = new THREE.Mesh(seatGeo, carbonMat);
    seat.position.set(0, 0.81, -0.32);
    g.add(seat);

    const exhaustGeo = new THREE.CylinderGeometry(0.052, 0.068, 0.64, 10);
    exhaustGeo.rotateX(Math.PI / 2);
    const exhaust = new THREE.Mesh(exhaustGeo, titaniumMat);
    exhaust.position.set(0.21, 0.62, -0.58);
    exhaust.rotation.x = -0.2;
    g.add(exhaust);

    const tailGeo = new THREE.BoxGeometry(0.18, 0.06, 0.08);
    const tail = new THREE.Mesh(tailGeo, this.brakeLightMat);
    tail.position.set(0, 0.81, -0.78);
    g.add(tail);

    // Tall Dakar Rally Tower Steering
    this.desertSteeringGroup.position.set(0, 0.84, 0.56);
    g.add(this.desertSteeringGroup);

    const forkGeo = new THREE.CylinderGeometry(0.035, 0.03, 0.76, 10);
    for (const side of [-1, 1]) {
      const fk = new THREE.Mesh(forkGeo, forkMat);
      fk.position.set(side * 0.12, -0.24, 0.12);
      fk.rotation.x = -0.34;
      fk.castShadow = true;
      this.shadowMeshes.push(fk);
      this.desertSteeringGroup.add(fk);
    }

    this.desertFrontWheel.position.set(0, this.wheelRadius - 0.84, 0.26);
    this.buildWheel(this.desertFrontWheel, tireMat, rimMat, rotorMat, 0.15);
    this.desertSteeringGroup.add(this.desertFrontWheel);

    // Rally High Beak + Twin Round Spotlights + Tall Windscreen
    const beakGeo = new THREE.BoxGeometry(0.2, 0.05, 0.48);
    const beak = new THREE.Mesh(beakGeo, paintMat);
    beak.position.set(0, 0.02, 0.28);
    beak.rotation.x = -0.08;
    this.desertSteeringGroup.add(beak);

    const towerGeo = new THREE.BoxGeometry(0.3, 0.36, 0.24);
    const tower = new THREE.Mesh(towerGeo, paintMat);
    tower.position.set(0, 0.2, 0.12);
    this.desertSteeringGroup.add(tower);

    const screenGeo = new THREE.BoxGeometry(0.26, 0.34, 0.04);
    const screen = new THREE.Mesh(screenGeo, screenMat);
    screen.position.set(0, 0.42, 0.1);
    screen.rotation.x = -0.32;
    this.desertSteeringGroup.add(screen);

    const spotGeo = new THREE.CylinderGeometry(0.055, 0.055, 0.08, 12);
    spotGeo.rotateX(Math.PI / 2);
    for (const side of [-1, 1]) {
      const spot = new THREE.Mesh(spotGeo, headlightMat);
      spot.position.set(side * 0.08, 0.2, 0.25);
      this.desertSteeringGroup.add(spot);
    }

    const barGeo = new THREE.CylinderGeometry(0.018, 0.018, 0.78, 8);
    barGeo.rotateZ(Math.PI / 2);
    const bar = new THREE.Mesh(barGeo, blackBarMat);
    bar.position.set(0, 0.25, -0.02);
    this.desertSteeringGroup.add(bar);

    const gripGeo = new THREE.CylinderGeometry(0.025, 0.025, 0.14, 8);
    gripGeo.rotateZ(Math.PI / 2);
    for (const side of [-1, 1]) {
      const grip = new THREE.Mesh(gripGeo, blackGripMat);
      grip.position.set(side * 0.32, 0.25, -0.02);
      this.desertSteeringGroup.add(grip);
    }

    this.disposables.push(
      bashGeo,
      tankGeo,
      shroudGeo,
      seatGeo,
      exhaustGeo,
      tailGeo,
      forkGeo,
      beakGeo,
      towerGeo,
      screenGeo,
      spotGeo,
      barGeo,
      gripGeo
    );
  }

  private buildSupercar(
    tireMat: THREE.Material,
    rimMat: THREE.Material,
    rotorMat: THREE.Material,
    paintMat: THREE.Material,
    accentMat: THREE.Material,
    carbonMat: THREE.Material,
    headlightMat: THREE.Material,
    titaniumMat: THREE.Material,
    glassMat: THREE.Material
  ): void {
    const g = this.supercarGroup;

    // Aerodynamic Wedge Supercar Chassis (extruded along width)
    const carShape = new THREE.Shape();
    carShape.moveTo(-1.75, 0.22);
    carShape.lineTo(-1.72, 0.64);
    carShape.lineTo(-0.88, 0.78);
    carShape.lineTo(-0.32, 1.08);
    carShape.lineTo(0.42, 1.06);
    carShape.lineTo(1.18, 0.68);
    carShape.lineTo(1.78, 0.44);
    carShape.lineTo(1.75, 0.16);
    carShape.closePath();

    const bodyGeo = new THREE.ExtrudeGeometry(carShape, {
      steps: 1,
      depth: 1.48,
      bevelEnabled: true,
      bevelThickness: 0.1,
      bevelSize: 0.08,
      bevelSegments: 3,
    });
    bodyGeo.rotateY(-Math.PI / 2);
    bodyGeo.translate(0.74, 0, 0);
    const bodyMesh = new THREE.Mesh(bodyGeo, paintMat);
    bodyMesh.castShadow = true;
    bodyMesh.receiveShadow = true;
    this.shadowMeshes.push(bodyMesh);
    g.add(bodyMesh);

    // Center accent racing hood & roof stripe
    const stripeGeo = new THREE.BoxGeometry(0.42, 0.06, 2.85);
    const stripe = new THREE.Mesh(stripeGeo, accentMat);
    stripe.position.set(0, 0.74, 0.16);
    stripe.rotation.x = 0.07;
    g.add(stripe);

    // Front carbon aero splitter & side aero skirts
    const splitterGeo = new THREE.BoxGeometry(1.74, 0.06, 0.42);
    const splitter = new THREE.Mesh(splitterGeo, carbonMat);
    splitter.position.set(0, 0.16, 1.66);
    g.add(splitter);

    const skirtGeo = new THREE.BoxGeometry(1.78, 0.09, 2.15);
    const skirt = new THREE.Mesh(skirtGeo, carbonMat);
    skirt.position.set(0, 0.18, 0);
    g.add(skirt);

    // Tinted glass cockpit bubble canopy
    const canopyGeo = new THREE.BoxGeometry(1.12, 0.42, 1.48);
    const canopy = new THREE.Mesh(canopyGeo, glassMat);
    canopy.position.set(0, 0.92, 0.02);
    canopy.rotation.x = 0.1;
    g.add(canopy);

    // Aggressive Carbon GT Rear Wing + Twin Wing Uprights
    const wingBladeGeo = new THREE.BoxGeometry(1.76, 0.055, 0.34);
    const wingBlade = new THREE.Mesh(wingBladeGeo, carbonMat);
    wingBlade.position.set(0, 1.18, -1.52);
    wingBlade.rotation.x = -0.14;
    wingBlade.castShadow = true;
    this.shadowMeshes.push(wingBlade);
    g.add(wingBlade);

    const wingTipGeo = new THREE.BoxGeometry(0.05, 0.22, 0.38);
    const strutGeo = new THREE.BoxGeometry(0.05, 0.42, 0.14);
    for (const side of [-1, 1]) {
      const tip = new THREE.Mesh(wingTipGeo, accentMat);
      tip.position.set(side * 0.88, 1.16, -1.52);
      g.add(tip);

      const strut = new THREE.Mesh(strutGeo, carbonMat);
      strut.position.set(side * 0.45, 0.95, -1.5);
      strut.rotation.x = 0.22;
      g.add(strut);
    }

    // LED Front Headlight Strips & Rear Full-Width Brake Light Bar
    const ledFrontGeo = new THREE.BoxGeometry(0.42, 0.075, 0.1);
    for (const side of [-1, 1]) {
      const hl = new THREE.Mesh(ledFrontGeo, headlightMat);
      hl.position.set(side * 0.56, 0.45, 1.72);
      hl.rotation.y = side * 0.18;
      g.add(hl);
    }

    const tailBarGeo = new THREE.BoxGeometry(1.48, 0.09, 0.08);
    const tailBar = new THREE.Mesh(tailBarGeo, this.brakeLightMat);
    tailBar.position.set(0, 0.62, -1.73);
    g.add(tailBar);

    // Quad Titanium Exhaust Diffuser
    const pipeGeo = new THREE.CylinderGeometry(0.055, 0.065, 0.24, 10);
    pipeGeo.rotateX(Math.PI / 2);
    for (const px of [-0.42, -0.26, 0.26, 0.42]) {
      const pipe = new THREE.Mesh(pipeGeo, titaniumMat);
      pipe.position.set(px, 0.28, -1.72);
      g.add(pipe);
    }

    // Quad Wide Supercar Racing Wheels (FL, FR, RL, RR)
    const wheelOffsets: Array<{ x: number; z: number; front: boolean }> = [
      { x: -0.84, z: 1.16, front: true },
      { x: 0.84, z: 1.16, front: true },
      { x: -0.86, z: -1.14, front: false },
      { x: 0.86, z: -1.14, front: false },
    ];

    for (const wo of wheelOffsets) {
      const pivot = new THREE.Group();
      pivot.position.set(wo.x, this.wheelRadius, wo.z);
      const spin = new THREE.Group();
      this.buildWheel(spin, tireMat, rimMat, rotorMat, 0.28);
      pivot.add(spin);
      g.add(pivot);
      if (wo.front) {
        this.carFrontSteerPivots.push(pivot);
        this.carFrontWheels.push(spin);
      } else {
        this.carRearWheels.push(spin);
      }
    }

    this.disposables.push(
      bodyGeo,
      stripeGeo,
      splitterGeo,
      skirtGeo,
      canopyGeo,
      wingBladeGeo,
      wingTipGeo,
      strutGeo,
      ledFrontGeo,
      tailBarGeo,
      pipeGeo
    );
  }

  private mountRealAssets(bundle: ExternalAssetsBundle): void {
    if (bundle.bikeTemplate && !this.realBike) {
      this.realBike = buildRealBikeAssembly(
        bundle.bikeTemplate,
        this.isSoftwareGl,
        this.isHero
      );
      this.bikeTiltGroup.add(this.realBike.group);
      this.disposables.push(...this.realBike.disposables);
    }

    if (bundle.riderTemplate && !this.realRider) {
      this.realRider = buildRealRiderAssembly(
        bundle.riderTemplate,
        this.isSoftwareGl,
        this.isHero
      );
      this.bikeTiltGroup.add(this.realRider.group);
      this.disposables.push(...this.realRider.disposables);
    }

    this.setShadowCasting(this.shadowCastingEnabled);
    if (this.currentBikeSpec && this.currentRiderSpec) {
      this.applyLivery(this.currentBikeSpec, this.currentRiderSpec);
    }
  }

  private buildWheel(
    target: THREE.Group,
    tireMat: THREE.Material,
    rimMat: THREE.Material,
    rotorMat: THREE.Material,
    tireWidth: number
  ): void {
    const tireRadius = this.wheelRadius - 0.085;
    const tireGeo = new THREE.TorusGeometry(tireRadius, 0.085, 16, 30);
    tireGeo.rotateY(Math.PI / 2);
    tireGeo.scale(tireWidth / 0.17, 1, 1);
    const tireMesh = new THREE.Mesh(tireGeo, tireMat);
    tireMesh.castShadow = true;
    this.shadowMeshes.push(tireMesh);
    target.add(tireMesh);

    const rimGeo = new THREE.TorusGeometry(tireRadius - 0.07, 0.025, 10, 26);
    rimGeo.rotateY(Math.PI / 2);
    const rimMesh = new THREE.Mesh(rimGeo, rimMat);
    target.add(rimMesh);

    const hubGeo = new THREE.CylinderGeometry(0.058, 0.058, tireWidth * 0.8, 12);
    hubGeo.rotateZ(Math.PI / 2);
    const hubMesh = new THREE.Mesh(hubGeo, rimMat);
    target.add(hubMesh);

    const spokeGeo = new THREE.BoxGeometry(0.025, (tireRadius - 0.07) * 2, 0.032);
    for (let i = 0; i < 3; i++) {
      const spoke = new THREE.Mesh(spokeGeo, rimMat);
      spoke.rotation.x = (i * Math.PI) / 3;
      target.add(spoke);
    }

    const rotorGeo = new THREE.CylinderGeometry(0.145, 0.145, 0.016, 18);
    rotorGeo.rotateZ(Math.PI / 2);
    const rotor = new THREE.Mesh(rotorGeo, rotorMat);
    rotor.position.x = 0.075;
    target.add(rotor);

    this.disposables.push(tireGeo, rimGeo, hubGeo, spokeGeo, rotorGeo);
  }

  private buildRider(
    suitMat: THREE.Material,
    trimMat: THREE.Material
  ): void {
    this.riderGroup.position.set(0, 0.8, -0.24);
    const helmetShellMat = this.helmetShellMat;
    const visorMat = this.visorMat;
    const blackArmorMat = new THREE.MeshStandardMaterial({
      color: 0x11141c,
      roughness: 0.55,
      metalness: 0.2,
    });
    this.disposables.push(blackArmorMat);

    const pelvisGeo = new THREE.BoxGeometry(0.28, 0.16, 0.24);
    const pelvis = new THREE.Mesh(pelvisGeo, suitMat);
    pelvis.castShadow = true;
    this.shadowMeshes.push(pelvis);
    this.riderGroup.add(pelvis);

    const thighGeo = new THREE.CapsuleGeometry(0.072, 0.24, 4, 10);
    const shinGeo = new THREE.CapsuleGeometry(0.058, 0.26, 4, 10);
    const kneePadGeo = new THREE.BoxGeometry(0.048, 0.095, 0.085);
    const bootGeo = new THREE.BoxGeometry(0.095, 0.085, 0.21);
    for (const side of [-1, 1]) {
      const thigh = new THREE.Mesh(thighGeo, suitMat);
      thigh.position.set(side * 0.16, -0.05, 0.16);
      thigh.rotation.x = 0.95;
      thigh.rotation.z = side * -0.18;
      thigh.castShadow = true;
      this.shadowMeshes.push(thigh);
      this.riderGroup.add(thigh);

      const shin = new THREE.Mesh(shinGeo, suitMat);
      shin.position.set(side * 0.17, -0.28, 0.18);
      shin.rotation.x = -0.35;
      shin.castShadow = true;
      this.shadowMeshes.push(shin);
      this.riderGroup.add(shin);

      const kneeSlider = new THREE.Mesh(kneePadGeo, trimMat);
      kneeSlider.position.set(side * 0.22, -0.15, 0.27);
      this.riderGroup.add(kneeSlider);

      const boot = new THREE.Mesh(bootGeo, blackArmorMat);
      boot.position.set(side * 0.17, -0.45, 0.16);
      this.riderGroup.add(boot);
    }

    this.riderTorso.position.set(0, 0.08, 0.02);
    this.riderTorso.rotation.x = 0.55;
    this.riderGroup.add(this.riderTorso);

    const chestGeo = new THREE.CapsuleGeometry(0.155, 0.28, 6, 12);
    const chest = new THREE.Mesh(chestGeo, suitMat);
    chest.position.set(0, 0.22, 0);
    chest.scale.set(1.08, 1, 0.78);
    chest.castShadow = true;
    this.shadowMeshes.push(chest);
    this.riderTorso.add(chest);

    const humpGeo = new THREE.BoxGeometry(0.15, 0.22, 0.11);
    const hump = new THREE.Mesh(humpGeo, suitMat);
    hump.position.set(0, 0.29, -0.11);
    this.riderTorso.add(hump);

    const humpStripeGeo = new THREE.BoxGeometry(0.032, 0.19, 0.024);
    const humpStripe = new THREE.Mesh(humpStripeGeo, trimMat);
    humpStripe.position.set(0, 0.29, -0.165);
    this.riderTorso.add(humpStripe);

    const shoulderGeo = new THREE.SphereGeometry(0.058, 10, 8);
    const upperArmGeo = new THREE.CapsuleGeometry(0.048, 0.2, 4, 8);
    const forearmGeo = new THREE.CapsuleGeometry(0.04, 0.22, 4, 8);
    const gloveGeo = new THREE.BoxGeometry(0.065, 0.06, 0.09);

    for (const side of [-1, 1]) {
      const shoulder = new THREE.Mesh(shoulderGeo, trimMat);
      shoulder.position.set(side * 0.19, 0.38, 0.02);
      this.riderTorso.add(shoulder);

      const armGroup = side < 0 ? this.leftArmGroup : this.rightArmGroup;
      armGroup.position.set(side * 0.19, 0.37, 0.03);

      const upperArm = new THREE.Mesh(upperArmGeo, suitMat);
      upperArm.position.set(side * 0.03, -0.05, 0.13);
      upperArm.rotation.x = 1.15;
      upperArm.rotation.z = side * 0.18;
      upperArm.castShadow = true;
      this.shadowMeshes.push(upperArm);
      armGroup.add(upperArm);

      const forearm = new THREE.Mesh(forearmGeo, suitMat);
      forearm.position.set(side * 0.07, -0.1, 0.33);
      forearm.rotation.x = 1.38;
      forearm.rotation.z = side * -0.12;
      forearm.castShadow = true;
      this.shadowMeshes.push(forearm);
      armGroup.add(forearm);

      const glove = new THREE.Mesh(gloveGeo, blackArmorMat);
      glove.position.set(side * 0.09, -0.12, 0.45);
      armGroup.add(glove);

      this.riderTorso.add(armGroup);
    }

    const helmetGroup = buildMotoGPHelmetGroup(
      helmetShellMat,
      visorMat,
      blackArmorMat,
      this.helmetAccentMat,
      true,
      this.shadowMeshes,
      this.disposables
    );
    helmetGroup.position.set(0, 0.52, 0.07);
    helmetGroup.rotation.x = -0.38;
    this.riderTorso.add(helmetGroup);

    this.disposables.push(
      pelvisGeo,
      thighGeo,
      shinGeo,
      kneePadGeo,
      bootGeo,
      chestGeo,
      humpGeo,
      humpStripeGeo,
      shoulderGeo,
      upperArmGeo,
      forearmGeo,
      gloveGeo
    );
  }

  private createContactShadow(): THREE.Mesh {
    const canvas = document.createElement('canvas');
    canvas.width = 128;
    canvas.height = 128;
    const ctx = canvas.getContext('2d')!;
    const grad = ctx.createRadialGradient(64, 64, 10, 64, 64, 60);
    grad.addColorStop(0, 'rgba(0, 0, 0, 0.65)');
    grad.addColorStop(0.55, 'rgba(0, 0, 0, 0.28)');
    grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 128, 128);

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    const geo = new THREE.PlaneGeometry(1.2, 2.35);
    geo.rotateX(-Math.PI / 2);
    const mat = new THREE.MeshBasicMaterial({
      map: tex,
      transparent: true,
      depthWrite: false,
      opacity: 0.65,
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.y = 0.03;
    this.disposables.push(tex, geo, mat);
    return mesh;
  }

  private createTireTreadTexture(maxAnisotropy: number): THREE.CanvasTexture {
    const canvas = document.createElement('canvas');
    canvas.width = 256;
    canvas.height = 256;
    const ctx = canvas.getContext('2d')!;
    ctx.fillStyle = '#1b1f26';
    ctx.fillRect(0, 0, 256, 256);

    ctx.strokeStyle = '#0d1015';
    ctx.lineWidth = 6;
    for (let y = 0; y < 256; y += 24) {
      ctx.beginPath();
      ctx.moveTo(20, y);
      ctx.lineTo(128, y + 14);
      ctx.lineTo(236, y);
      ctx.stroke();
    }

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(6, 2);
    tex.anisotropy = maxAnisotropy;
    return tex;
  }

  private createCarbonWeaveTexture(maxAnisotropy: number): THREE.CanvasTexture {
    const canvas = document.createElement('canvas');
    canvas.width = 128;
    canvas.height = 128;
    const ctx = canvas.getContext('2d')!;
    ctx.fillStyle = '#1d222c';
    ctx.fillRect(0, 0, 128, 128);
    ctx.fillStyle = '#2d3442';
    for (let y = 0; y < 128; y += 8) {
      for (let x = 0; x < 128; x += 8) {
        if ((x / 8 + y / 8) % 2 === 0) {
          ctx.fillRect(x, y, 4, 4);
        }
      }
    }
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(4, 4);
    tex.anisotropy = maxAnisotropy;
    return tex;
  }

  public updateVisuals(params: BikeVisualParams): void {
    this.bikeTiltGroup.rotation.order = 'YXZ';
    const brakeDive = params.braking && !params.airborne && !params.crashed ? 0.042 : 0;
    const isCar = this.currentCategory === 'supercar';

    if (params.crashed) {
      this.bikeTiltGroup.rotation.z = params.leanAngle >= 0 ? (isCar ? 0.45 : 1.25) : (isCar ? -0.45 : -1.25);
      this.bikeTiltGroup.rotation.x = 0.18;
      this.bikeTiltGroup.position.y = 0.18;
    } else {
      // Cars corner flatter with realistic body roll, bikes lean deeply
      this.bikeTiltGroup.rotation.z = isCar ? params.leanAngle * 0.18 : params.leanAngle;
      this.bikeTiltGroup.rotation.x = -params.pitchAngle + brakeDive;
      this.bikeTiltGroup.position.y = params.braking && !params.airborne ? -0.025 : 0;
    }

    const speedTuck = THREE.MathUtils.clamp(params.speedKmh / 145, 0, 1);
    const leanNorm = THREE.MathUtils.clamp(params.leanAngle / 0.62, -1, 1);

    if (isCar) {
      for (const p of this.carFrontSteerPivots) {
        p.rotation.y = params.steerAngle;
      }
      for (const w of this.carFrontWheels) {
        w.rotation.x = params.wheelRotation;
      }
      for (const w of this.carRearWheels) {
        w.rotation.x = params.wheelRotation;
      }
      this.brakeLightMat.emissiveIntensity = params.braking ? 4.2 : 1.05;
    } else if (this.currentCategory === 'mountain') {
      this.mtbSteeringGroup.rotation.y = params.steerAngle;
      this.mtbFrontWheel.rotation.x = params.wheelRotation;
      this.mtbRearWheel.rotation.x = params.wheelRotation;
      this.brakeLightMat.emissiveIntensity = params.braking ? 3.8 : 0.95;
    } else if (this.currentCategory === 'desert') {
      this.desertSteeringGroup.rotation.y = params.steerAngle;
      this.desertFrontWheel.rotation.x = params.wheelRotation;
      this.desertRearWheel.rotation.x = params.wheelRotation;
      this.brakeLightMat.emissiveIntensity = params.braking ? 3.8 : 0.95;
    } else if (this.realBike) {
      this.realBike.steerPivot.rotation.y = params.steerAngle;
      if (this.realBike.frontWheel) {
        this.realBike.frontWheel.rotation.z = -params.wheelRotation;
      }
      if (this.realBike.rearWheel) {
        this.realBike.rearWheel.rotation.z = -params.wheelRotation;
      }
      const brakeGlow = params.braking ? 4.2 : 1.05;
      for (const m of this.realBike.brakeLightMats) {
        m.emissiveIntensity = brakeGlow;
      }
    } else {
      this.steeringGroup.rotation.y = params.steerAngle;
      this.frontWheelSpin.rotation.x = params.wheelRotation;
      this.rearWheelSpin.rotation.x = params.wheelRotation;
      this.brakeLightMat.emissiveIntensity = params.braking ? 3.8 : 0.95;
    }

    if (!isCar) {
      if (this.realRider) {
        this.realRider.group.rotation.z = leanNorm * 0.22;
        this.realRider.rigRoot.position.x =
          this.realRider.baseRigPos.x - leanNorm * 0.085;

        const [s0, s1, s2] = this.realRider.spineBones;
        const tuckAngle = params.braking ? -0.06 : speedTuck * 0.16;
        if (s0) s0.rotation.x = 0.28 + tuckAngle;
        if (s1) s1.rotation.x = 0.26 + tuckAngle * 0.7;
        if (s2) s2.rotation.z = -leanNorm * 0.12;

        if (this.realRider.headBone) {
          this.realRider.headBone.rotation.x = -0.38 - tuckAngle * 0.85;
          this.realRider.headBone.rotation.y = -leanNorm * 0.34;
          this.realRider.headBone.rotation.z = -leanNorm * 0.18;
        }

        if (this.realRider.leftUpLeg) {
          const leftOut = Math.max(0, -leanNorm);
          _kneeEuler.set(0, -leftOut * 0.34, leftOut * 0.38);
          _kneeQuat.setFromEuler(_kneeEuler);
          this.realRider.leftUpLeg.quaternion
            .copy(this.realRider.leftUpLegBaseQ)
            .multiply(_kneeQuat);
        }
        if (this.realRider.rightUpLeg) {
          const rightOut = Math.max(0, leanNorm);
          _kneeEuler.set(0, rightOut * 0.34, -rightOut * 0.38);
          _kneeQuat.setFromEuler(_kneeEuler);
          this.realRider.rightUpLeg.quaternion
            .copy(this.realRider.rightUpLegBaseQ)
            .multiply(_kneeQuat);
        }
      } else {
        this.riderGroup.rotation.z = params.leanAngle * 0.35;
        this.riderTorso.rotation.x = 0.52 + speedTuck * 0.28;
        this.leftArmGroup.rotation.y = params.steerAngle * 0.45;
        this.rightArmGroup.rotation.y = params.steerAngle * 0.45;
      }
    }

    this.contactShadow.position.y = Math.max(
      0.03,
      -params.heightAboveGround + 0.03
    );
    const fade = THREE.MathUtils.clamp(
      1 - params.heightAboveGround / 5.5,
      0.1,
      0.72
    );
    (this.contactShadow.material as THREE.MeshBasicMaterial).opacity =
      params.crashed ? 0.35 : fade;
    const baseW = isCar ? 1.85 : 1.0;
    const baseL = isCar ? 1.65 : 1.0;
    const shadowScale = 1 + Math.min(0.6, params.heightAboveGround * 0.12);
    this.contactShadow.scale.set(shadowScale * baseW, 1, shadowScale * baseL);
  }

  public setAeroKit(kit: BikeAeroKit): void {
    const isSport = this.currentCategory === 'sport';
    this.tailFinsGroup.visible =
      isSport && (kit === 'sport' || kit === 'gt' || kit === 'pro');
    this.aeroWingletsGroup.visible =
      isSport && (kit === 'gt' || kit === 'pro');
  }

  public applyLivery(bike: BikeSpec, rider: RiderSpec): void {
    this.currentBikeSpec = bike;
    this.currentRiderSpec = rider;
    this.currentCategory = bike.category;

    const isSport = bike.category === 'sport';
    const isMtb = bike.category === 'mountain';
    const isDesert = bike.category === 'desert';
    const isCar = bike.category === 'supercar';

    if (this.realBike) {
      this.realBike.group.visible = isSport;
    }
    this.proceduralBikeGroup.visible = isSport && !this.realBike;
    this.mountainBikeGroup.visible = isMtb;
    this.desertBikeGroup.visible = isDesert;
    this.supercarGroup.visible = isCar;

    if (this.realRider) {
      this.realRider.group.visible = !isCar;
      this.riderGroup.visible = false;
    } else {
      this.riderGroup.visible = !isCar;
    }

    this.bodyPaintMat.color.setHex(bike.primaryColor);
    this.accentStripeMat.color.setHex(bike.secondaryColor);
    this.rimMat.color.setHex(bike.rimColor);
    this.forkGoldMat.color.setHex(bike.forkColor);
    this.setAeroKit(bike.aeroKit);

    const helmetAccentHex =
      rider.trimColor === 0x111827 ? 0x38bdf8 : rider.trimColor;
    this.suitMat.color.setHex(rider.suitColor);
    this.trimMat.color.setHex(rider.trimColor);
    this.helmetAccentMat.color.setHex(helmetAccentHex);
    this.helmetAccentMat.emissive.setHex(helmetAccentHex);
    this.helmetShellMat.color.setHex(0xd0d6e0);
    this.visorMat.color.setHex(rider.visorColor);

    if (this.realBike) {
      for (const m of this.realBike.primaryMats) {
        m.color.setHex(bike.primaryColor);
      }
      for (const m of this.realBike.secondaryMats) {
        m.color.setHex(bike.secondaryColor);
      }
      for (const m of this.realBike.rimMats) {
        m.color.setHex(bike.rimColor);
      }
      for (const m of this.realBike.forkMats) {
        m.color.setHex(bike.forkColor);
      }
    }

    if (this.realRider) {
      for (const m of this.realRider.suitMats) {
        m.color.setHex(rider.suitColor);
      }
      for (const m of this.realRider.trimMats) {
        m.color.setHex(rider.trimColor);
      }
      for (const m of this.realRider.helmetAccentMats) {
        m.color.setHex(helmetAccentHex);
        m.emissive.setHex(helmetAccentHex);
      }
      for (const u of this.realRider.stripeUniforms) {
        u.uStripeColor.value.setHex(rider.trimColor);
      }
      for (const m of this.realRider.helmetShellMats) {
        m.color.setHex(0xd0d6e0);
      }
      for (const m of this.realRider.visorMats) {
        m.color.setHex(rider.visorColor);
        m.emissive.setHex(0x000000);
        m.emissiveIntensity = 0;
      }
    }
  }

  public setShadowCasting(enabled: boolean): void {
    this.shadowCastingEnabled = enabled;
    for (const m of this.shadowMeshes) {
      m.castShadow = enabled;
    }
    if (this.realBike) {
      for (const m of this.realBike.shadowMeshes) {
        m.castShadow = enabled;
      }
    }
    if (this.realRider) {
      for (const m of this.realRider.shadowMeshes) {
        m.castShadow = enabled;
      }
    }
  }

  public setHeadlightEnabled(enabled: boolean): void {
    if (this.headlightBeam) {
      this.headlightBeam.visible = enabled;
      this.headlightBeam.intensity = enabled
        ? this.isSoftwareGl
          ? 18
          : 34
        : 0;
    }
  }

  public dispose(): void {
    if (this.unsubAssets) {
      this.unsubAssets();
      this.unsubAssets = null;
    }
    for (const d of this.disposables) {
      d.dispose();
    }
  }
}
