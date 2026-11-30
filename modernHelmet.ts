import * as THREE from 'three';

export interface ModernBlackHelmetOptions {
  /** لون الإضاءة العصرية للخوذة (مثلاً أزرق نيون أو أحمر أو أبيض) */
  accentColor?: number;
  /** تفعيل الشريط الضوئي العصري على الخوذة */
  enableLedAccent?: boolean;
  /** تمكين إلقاء الظلال للخوذة */
  castShadow?: boolean;
  /** مقياس حجم الخوذة */
  scale?: number;
}

export interface RiderHelmetRig {
  /** مجموعة الخوذة بالكامل لربطها برأس المتسابق */
  group: THREE.Group;
  /** أجزاء الخوذة التي تلقي ظلالاً */
  shadowMeshes: THREE.Mesh[];
  /** تحديث تأثير الإضاءة/النبض مع الزمن */
  update: (elapsedTime: number) => void;
  /** تحرير الموارد والذاكرة عند التخلص من النموذج */
  dispose: () => void;
}

/**
 * إنشاء خوذة سباق عصرية سوداء للمتسابق
 */
export function createModernBlackHelmet(
  options: ModernBlackHelmetOptions = {}
): RiderHelmetRig {
  const {
    accentColor = 0x00e5ff,
    enableLedAccent = true,
    castShadow = true,
    scale = 1,
  } = options;

  const group = new THREE.Group();
  group.name = 'ModernBlackHelmet';
  group.scale.setScalar(scale);

  const shadowMeshes: THREE.Mesh[] = [];
  const geometries: THREE.BufferGeometry[] = [];
  const materials: THREE.Material[] = [];

  // 1. الخامة السوداء العصرية (أسود كربوني/مطفي أنيق)
  const matteBlackMaterial = new THREE.MeshStandardMaterial({
    color: 0x111317,
    roughness: 0.34,
    metalness: 0.45,
  });
  materials.push(matteBlackMaterial);

  // 2. لمسات سوداء لامعة للانسيابية الرياضية
  const glossBlackMaterial = new THREE.MeshStandardMaterial({
    color: 0x08090b,
    roughness: 0.14,
    metalness: 0.75,
  });
  materials.push(glossBlackMaterial);

  // 3. قناع الوجه (Visor) أسود داكن عاكس
  const visorMaterial = new THREE.MeshPhysicalMaterial({
    color: 0x090b0f,
    roughness: 0.08,
    metalness: 0.85,
    clearcoat: 1.0,
    clearcoatRoughness: 0.06,
  });
  materials.push(visorMaterial);

  // 4. شريط إضاءة LED عصري (اختياري)
  const ledMaterial = new THREE.MeshStandardMaterial({
    color: accentColor,
    emissive: accentColor,
    emissiveIntensity: enableLedAccent ? 1.8 : 0,
    roughness: 0.2,
    metalness: 0.1,
  });
  materials.push(ledMaterial);

  // الهيكل الأساسي للخوذة
  const shellGeometry = new THREE.SphereGeometry(0.24, 28, 24);
  shellGeometry.scale(0.96, 1.04, 1.14);
  geometries.push(shellGeometry);

  const shellMesh = new THREE.Mesh(shellGeometry, matteBlackMaterial);
  shellMesh.castShadow = castShadow;
  shellMesh.receiveShadow = true;
  group.add(shellMesh);
  shadowMeshes.push(shellMesh);

  // جناح خلفي انسيابي (Aero Spoiler) يعطي طابع السباق العصري
  const spoilerGeometry = new THREE.BoxGeometry(0.18, 0.035, 0.14);
  geometries.push(spoilerGeometry);

  const spoilerMesh = new THREE.Mesh(spoilerGeometry, glossBlackMaterial);
  spoilerMesh.position.set(0, 0.05, -0.27);
  spoilerMesh.rotation.x = -0.25;
  spoilerMesh.castShadow = castShadow;
  group.add(spoilerMesh);
  shadowMeshes.push(spoilerMesh);

  // قناع الوجه الأمامي (Visor)
  const visorGeometry = new THREE.CylinderGeometry(
    0.235,
    0.225,
    0.11,
    24,
    1,
    true,
    -Math.PI * 0.36,
    Math.PI * 0.72
  );
  geometries.push(visorGeometry);

  const visorMesh = new THREE.Mesh(visorGeometry, visorMaterial);
  visorMesh.position.set(0, -0.01, 0.03);
  visorMesh.castShadow = castShadow;
  group.add(visorMesh);
  shadowMeshes.push(visorMesh);

  // واقي الذقن الرياضي السفلي
  const chinGuardGeometry = new THREE.BoxGeometry(0.17, 0.075, 0.12);
  geometries.push(chinGuardGeometry);

  const chinGuardMesh = new THREE.Mesh(chinGuardGeometry, glossBlackMaterial);
  chinGuardMesh.position.set(0, -0.14, 0.19);
  chinGuardMesh.rotation.x = 0.2;
  chinGuardMesh.castShadow = castShadow;
  group.add(chinGuardMesh);
  shadowMeshes.push(chinGuardMesh);

  // خط إضاءة عصري رفيع أعلى الخوذة
  if (enableLedAccent) {
    const ledStripGeometry = new THREE.BoxGeometry(0.022, 0.014, 0.34);
    geometries.push(ledStripGeometry);

    const ledStripMesh = new THREE.Mesh(ledStripGeometry, ledMaterial);
    ledStripMesh.position.set(0, 0.225, -0.02);
    ledStripMesh.rotation.x = -0.12;
    group.add(ledStripMesh);
  }

  const update = (elapsedTime: number): void => {
    if (!enableLedAccent) return;
    // نبضة خفيفة جداً لإضاءة الـ LED العصرية
    ledMaterial.emissiveIntensity = 1.6 + Math.sin(elapsedTime * 3) * 0.25;
  };

  const dispose = (): void => {
    for (const geo of geometries) {
      geo.dispose();
    }
    for (const mat of materials) {
      mat.dispose();
    }
  };

  return {
    group,
    shadowMeshes,
    update,
    dispose,
  };
}