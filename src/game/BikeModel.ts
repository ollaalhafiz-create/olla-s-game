import * as THREE from 'three';
import type { BikeAeroKit, BikeSpec, RiderSpec } from '../types/game';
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
  private readonly steeringGroup = new THREE.Group();
  private readonly frontWheelSpin = new THREE.Group();
  private readonly rearWheelSpin = new THREE.Group();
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

    // 1. Rear Wheel (centered at z = -0.74, y = wheelRadius)
    this.rearWheelSpin.position.set(0, this.wheelRadius, -0.74);
    this.buildWheel(this.rearWheelSpin, tireMat, rimMat, rotorMat, 0.22);
    this.proceduralBikeGroup.add(this.rearWheelSpin);

    // 2. Sculpted Main Chassis & Fairing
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

    // Optional MotoGP Aero Side Winglets (for GT & PRO kits)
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

    // Optional Sport Tail Aero Fins (for Sport, GT & PRO kits)
    const tailFinGeo = new THREE.BoxGeometry(0.03, 0.14, 0.28);
    for (const side of [-1, 1]) {
      const fin = new THREE.Mesh(tailFinGeo, accentStripeMat);
      fin.position.set(side * 0.17, 0.82, -0.62);
      fin.rotation.z = side * 0.22;
      this.tailFinsGroup.add(fin);
    }
    this.tailFinsGroup.visible = false;
    this.bikeTiltGroup.add(this.tailFinsGroup);

    // Trellis frame tubes along sides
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

    // 3. Steering Assembly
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

    // 4. Articulated Modern Racer Rider (fallback while external GLB loads)
    this.buildRider(this.suitMat, this.trimMat);
    this.bikeTiltGroup.add(this.riderGroup);

    // 5. Mount Real External GLTF Bike & Rigged Rider (sync if cached, else async)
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

  private mountRealAssets(bundle: ExternalAssetsBundle): void {
    if (bundle.bikeTemplate && !this.realBike) {
      this.realBike = buildRealBikeAssembly(
        bundle.bikeTemplate,
        this.isSoftwareGl,
        this.isHero
      );
      this.proceduralBikeGroup.visible = false;
      this.bikeTiltGroup.add(this.realBike.group);
      this.disposables.push(...this.realBike.disposables);
    }

    if (bundle.riderTemplate && !this.realRider) {
      this.realRider = buildRealRiderAssembly(
        bundle.riderTemplate,
        this.isSoftwareGl,
        this.isHero
      );
      this.riderGroup.visible = false;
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

    // Aerodynamic MotoGP speed hump on back (white shell + single thin center stripe)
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

    // Sleek sculpted aerodynamic Carbon-Black MotoGP Full-Face Helmet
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
    if (params.crashed) {
      this.bikeTiltGroup.rotation.z = params.leanAngle >= 0 ? 1.25 : -1.25;
      this.bikeTiltGroup.rotation.x = 0.18;
      this.bikeTiltGroup.position.y = 0.18;
    } else {
      this.bikeTiltGroup.rotation.z = params.leanAngle;
      this.bikeTiltGroup.rotation.x = -params.pitchAngle + brakeDive;
      this.bikeTiltGroup.position.y = params.braking && !params.airborne ? -0.025 : 0;
    }

    const speedTuck = THREE.MathUtils.clamp(params.speedKmh / 145, 0, 1);
    const leanNorm = THREE.MathUtils.clamp(params.leanAngle / 0.62, -1, 1);

    if (this.realBike) {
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

    if (this.realRider) {
      // Authentic MotoGP rider hang-off: shift hips inside the turn & drop inside knee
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

      // Flare inside knee outward toward the asphalt during corner lean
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
    const shadowScale = 1 + Math.min(0.6, params.heightAboveGround * 0.12);
    this.contactShadow.scale.set(shadowScale, 1, shadowScale);
  }

  public setAeroKit(kit: BikeAeroKit): void {
    this.tailFinsGroup.visible =
      kit === 'sport' || kit === 'gt' || kit === 'pro';
    this.aeroWingletsGroup.visible = kit === 'gt' || kit === 'pro';
  }

  public applyLivery(bike: BikeSpec, rider: RiderSpec): void {
    this.currentBikeSpec = bike;
    this.currentRiderSpec = rider;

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
