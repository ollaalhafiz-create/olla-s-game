import * as THREE from 'three';

interface ParticleSlot {
  active: boolean;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  age: number;
  life: number;
  size: number;
  r: number;
  g: number;
  b: number;
}

/**
 * Pooled InstancedMesh particle emitter for tire dust, gravel spray, landing puffs, and crash sparks.
 * Zero allocations in update().
 */
export class ParticleSystem {
  public readonly mesh: THREE.InstancedMesh;
  private readonly maxCount = 100;
  private readonly slots: ParticleSlot[] = [];
  private cursor = 0;

  private readonly _dummy = new THREE.Object3D();
  private readonly _color = new THREE.Color();
  private readonly geo: THREE.OctahedronGeometry;
  private readonly mat: THREE.MeshStandardMaterial;

  constructor() {
    this.geo = new THREE.OctahedronGeometry(0.14, 0);
    this.mat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.85,
      metalness: 0.1,
    });

    this.mesh = new THREE.InstancedMesh(this.geo, this.mat, this.maxCount);
    this.mesh.frustumCulled = false;
    this.mesh.instanceColor = new THREE.InstancedBufferAttribute(
      new Float32Array(this.maxCount * 3),
      3
    );

    for (let i = 0; i < this.maxCount; i++) {
      this.slots.push({
        active: false,
        x: 0,
        y: -999,
        z: 0,
        vx: 0,
        vy: 0,
        vz: 0,
        age: 0,
        life: 0.5,
        size: 1,
        r: 1,
        g: 1,
        b: 1,
      });
      this._dummy.position.set(0, -999, 0);
      this._dummy.scale.setScalar(0.001);
      this._dummy.updateMatrix();
      this.mesh.setMatrixAt(i, this._dummy.matrix);
      this.mesh.setColorAt(i, this._color.setRGB(1, 1, 1));
    }
    this.mesh.instanceMatrix.needsUpdate = true;
    this.mesh.instanceColor.needsUpdate = true;
  }

  public spawn(
    x: number,
    y: number,
    z: number,
    vx: number,
    vy: number,
    vz: number,
    size: number,
    life: number,
    r: number,
    g: number,
    b: number
  ): void {
    const slot = this.slots[this.cursor];
    this.cursor = (this.cursor + 1) % this.maxCount;
    slot.active = true;
    slot.x = x;
    slot.y = y;
    slot.z = z;
    slot.vx = vx;
    slot.vy = vy;
    slot.vz = vz;
    slot.age = 0;
    slot.life = life;
    slot.size = size;
    slot.r = r;
    slot.g = g;
    slot.b = b;
  }

  public emitBurst(
    x: number,
    y: number,
    z: number,
    count: number,
    kind: 'dust' | 'spark'
  ): void {
    for (let i = 0; i < count; i++) {
      const ang = Math.random() * Math.PI * 2;
      const spd = kind === 'spark' ? 4 + Math.random() * 11 : 1.5 + Math.random() * 4.5;
      const vy = kind === 'spark' ? 2.5 + Math.random() * 7 : 1.0 + Math.random() * 3.0;
      if (kind === 'spark') {
        this.spawn(
          x,
          y + 0.3,
          z,
          Math.cos(ang) * spd,
          vy,
          Math.sin(ang) * spd,
          0.6 + Math.random() * 0.7,
          0.35 + Math.random() * 0.35,
          1.0,
          0.55 + Math.random() * 0.35,
          0.12
        );
      } else {
        const shade = 0.55 + Math.random() * 0.25;
        this.spawn(
          x + (Math.random() - 0.5) * 0.4,
          y + 0.12,
          z + (Math.random() - 0.5) * 0.4,
          Math.cos(ang) * spd,
          vy,
          Math.sin(ang) * spd,
          0.9 + Math.random() * 1.1,
          0.4 + Math.random() * 0.35,
          shade * 0.95,
          shade * 0.85,
          shade * 0.68
        );
      }
    }
  }

  public update(dt: number): void {
    let anyChanged = false;
    for (let i = 0; i < this.maxCount; i++) {
      const s = this.slots[i];
      if (!s.active) continue;
      anyChanged = true;
      s.age += dt;
      if (s.age >= s.life) {
        s.active = false;
        this._dummy.position.set(0, -999, 0);
        this._dummy.scale.setScalar(0.001);
        this._dummy.updateMatrix();
        this.mesh.setMatrixAt(i, this._dummy.matrix);
        continue;
      }

      s.vy -= 9.8 * dt;
      s.x += s.vx * dt;
      s.y += s.vy * dt;
      s.z += s.vz * dt;

      const t = s.age / s.life;
      const scale = s.size * (1 - t * 0.75);
      this._dummy.position.set(s.x, s.y, s.z);
      this._dummy.rotation.set(s.age * 4, s.age * 3, 0);
      this._dummy.scale.setScalar(Math.max(0.01, scale));
      this._dummy.updateMatrix();
      this.mesh.setMatrixAt(i, this._dummy.matrix);

      this._color.setRGB(s.r, s.g, s.b);
      this.mesh.setColorAt(i, this._color);
    }

    if (anyChanged) {
      this.mesh.instanceMatrix.needsUpdate = true;
      if (this.mesh.instanceColor) {
        this.mesh.instanceColor.needsUpdate = true;
      }
    }
  }

  public clear(): void {
    for (let i = 0; i < this.maxCount; i++) {
      this.slots[i].active = false;
      this._dummy.position.set(0, -999, 0);
      this._dummy.scale.setScalar(0.001);
      this._dummy.updateMatrix();
      this.mesh.setMatrixAt(i, this._dummy.matrix);
    }
    this.mesh.instanceMatrix.needsUpdate = true;
  }

  public dispose(): void {
    this.geo.dispose();
    this.mat.dispose();
  }
}
