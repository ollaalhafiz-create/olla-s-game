import * as THREE from 'three';
import type { WeatherType } from '../types/game';

interface DropSlot {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  phase: number;
}

/**
 * Dynamic 3D Weather Precipitation Rig (InstancedMesh rain streaks & snowflakes).
 * Zero per-frame heap allocations; particles wrap inside a moving box centered on the camera.
 */
export class WeatherSystem {
  public readonly group = new THREE.Group();
  private readonly rainMesh: THREE.InstancedMesh;
  private readonly snowMesh: THREE.InstancedMesh;
  private readonly rainCount = 320;
  private readonly snowCount = 260;

  private readonly rainSlots: DropSlot[] = [];
  private readonly snowSlots: DropSlot[] = [];

  private readonly rainGeo: THREE.BoxGeometry;
  private readonly rainMat: THREE.MeshBasicMaterial;
  private readonly snowGeo: THREE.OctahedronGeometry;
  private readonly snowMat: THREE.MeshBasicMaterial;
  private readonly _dummy = new THREE.Object3D();
  private currentWeather: WeatherType = 'clear';

  private readonly boxW = 36;
  private readonly boxH = 22;
  private readonly boxD = 42;

  constructor(isSoftwareGl: boolean) {
    const rCount = isSoftwareGl ? 140 : this.rainCount;
    const sCount = isSoftwareGl ? 120 : this.snowCount;

    this.rainGeo = new THREE.BoxGeometry(0.025, 0.72, 0.025);
    this.rainMat = new THREE.MeshBasicMaterial({
      color: 0xcbe7ff,
      transparent: true,
      opacity: 0.56,
      depthWrite: false,
    });
    this.rainMesh = new THREE.InstancedMesh(this.rainGeo, this.rainMat, rCount);
    this.rainMesh.frustumCulled = false;
    this.rainMesh.visible = false;

    this.snowGeo = new THREE.OctahedronGeometry(0.065, 0);
    this.snowMat = new THREE.MeshBasicMaterial({
      color: 0xf8fafc,
      transparent: true,
      opacity: 0.85,
      depthWrite: false,
    });
    this.snowMesh = new THREE.InstancedMesh(this.snowGeo, this.snowMat, sCount);
    this.snowMesh.frustumCulled = false;
    this.snowMesh.visible = false;

    for (let i = 0; i < rCount; i++) {
      this.rainSlots.push({
        x: (Math.random() - 0.5) * this.boxW,
        y: Math.random() * this.boxH,
        z: (Math.random() - 0.5) * this.boxD,
        vx: -2.2 - Math.random() * 1.2,
        vy: -28 - Math.random() * 10,
        vz: -1.5,
        phase: Math.random() * Math.PI * 2,
      });
    }

    for (let i = 0; i < sCount; i++) {
      this.snowSlots.push({
        x: (Math.random() - 0.5) * this.boxW,
        y: Math.random() * this.boxH,
        z: (Math.random() - 0.5) * this.boxD,
        vx: (Math.random() - 0.5) * 1.6,
        vy: -3.2 - Math.random() * 2.2,
        vz: (Math.random() - 0.5) * 1.6,
        phase: Math.random() * Math.PI * 2,
      });
    }

    this.group.add(this.rainMesh, this.snowMesh);
  }

  public setWeather(weather: WeatherType): void {
    this.currentWeather = weather;
    this.rainMesh.visible = weather === 'rain';
    this.snowMesh.visible = weather === 'snow';
  }

  public update(
    dt: number,
    anchorX: number,
    anchorY: number,
    anchorZ: number,
    elapsedSec: number
  ): void {
    if (this.currentWeather === 'clear') return;

    const halfW = this.boxW * 0.5;
    const halfD = this.boxD * 0.5;

    if (this.currentWeather === 'rain') {
      const n = this.rainSlots.length;
      for (let i = 0; i < n; i++) {
        const s = this.rainSlots[i];
        s.x += s.vx * dt;
        s.y += s.vy * dt;
        s.z += s.vz * dt;

        if (s.y < -1) s.y += this.boxH;
        if (s.x < -halfW) s.x += this.boxW;
        else if (s.x > halfW) s.x -= this.boxW;
        if (s.z < -halfD) s.z += this.boxD;
        else if (s.z > halfD) s.z -= this.boxD;

        this._dummy.position.set(anchorX + s.x, anchorY + s.y, anchorZ + s.z);
        this._dummy.rotation.set(0, 0, 0.14);
        this._dummy.scale.setScalar(1);
        this._dummy.updateMatrix();
        this.rainMesh.setMatrixAt(i, this._dummy.matrix);
      }
      this.rainMesh.instanceMatrix.needsUpdate = true;
    } else if (this.currentWeather === 'snow') {
      const n = this.snowSlots.length;
      for (let i = 0; i < n; i++) {
        const s = this.snowSlots[i];
        const swirl = Math.sin(elapsedSec * 1.8 + s.phase) * 1.6;
        s.x += (s.vx + swirl) * dt;
        s.y += s.vy * dt;
        s.z += (s.vz + Math.cos(elapsedSec * 1.4 + s.phase) * 1.2) * dt;

        if (s.y < -1) s.y += this.boxH;
        if (s.x < -halfW) s.x += this.boxW;
        else if (s.x > halfW) s.x -= this.boxW;
        if (s.z < -halfD) s.z += this.boxD;
        else if (s.z > halfD) s.z -= this.boxD;

        this._dummy.position.set(anchorX + s.x, anchorY + s.y, anchorZ + s.z);
        this._dummy.rotation.set(elapsedSec + s.phase, s.phase, 0);
        this._dummy.scale.setScalar(1);
        this._dummy.updateMatrix();
        this.snowMesh.setMatrixAt(i, this._dummy.matrix);
      }
      this.snowMesh.instanceMatrix.needsUpdate = true;
    }
  }

  public dispose(): void {
    this.rainGeo.dispose();
    this.rainMat.dispose();
    this.snowGeo.dispose();
    this.snowMat.dispose();
  }
}
