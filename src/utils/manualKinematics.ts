import type { ManualRobotDefinition, DHParameters, SimplifiedParameters, TransformationMatrix } from '../store/urdfStore';

export interface ForwardKinematicsResult {
  endEffectorPosition: { x: number; y: number; z: number };
  endEffectorOrientation: { roll: number; pitch: number; yaw: number };
  linkPositions: Array<{ name: string; position: { x: number; y: number; z: number } }>;
}

export interface InverseKinematicsResult {
  jointAngles: Record<string, number>;
  isValid: boolean;
  error?: string;
}

/**
 * DH parametrelerinden transform matrisi oluşturur
 */
function dhToTransform(dh: DHParameters, theta: number): number[][] {
  const a = dh.a;
  const d = dh.d;
  const alpha = dh.alpha;
  const thetaValue = dh.theta + theta; // theta değişken joint açısı

  const cosTheta = Math.cos(thetaValue);
  const sinTheta = Math.sin(thetaValue);
  const cosAlpha = Math.cos(alpha);
  const sinAlpha = Math.sin(alpha);

  // DH parametrelerinden standart transform matrisi
  return [
    [cosTheta, -sinTheta * cosAlpha, sinTheta * sinAlpha, a * cosTheta],
    [sinTheta, cosTheta * cosAlpha, -cosTheta * sinAlpha, a * sinTheta],
    [0, sinAlpha, cosAlpha, d],
    [0, 0, 0, 1],
  ];
}

/**
 * İki transform matrisini çarpar
 */
function multiplyTransforms(a: number[][], b: number[][]): number[][] {
  const result: number[][] = [[0, 0, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0], [0, 0, 0, 1]];
  for (let i = 0; i < 4; i++) {
    for (let j = 0; j < 4; j++) {
      for (let k = 0; k < 4; k++) {
        result[i][j] += a[i][k] * b[k][j];
      }
    }
  }
  return result;
}

/**
 * Transform matrisinden pozisyon ve orientasyon çıkarır
 */
function extractPose(transform: number[][]): {
  position: { x: number; y: number; z: number };
  orientation: { roll: number; pitch: number; yaw: number };
} {
  const position = {
    x: transform[0][3],
    y: transform[1][3],
    z: transform[2][3],
  };

  // Euler açıları (ZYX sırası)
  const sy = Math.sqrt(transform[0][0] * transform[0][0] + transform[1][0] * transform[1][0]);
  const singular = sy < 1e-6;

  let roll, pitch, yaw;
  if (!singular) {
    roll = Math.atan2(transform[2][1], transform[2][2]);
    pitch = Math.atan2(-transform[2][0], sy);
    yaw = Math.atan2(transform[1][0], transform[0][0]);
  } else {
    roll = Math.atan2(-transform[1][2], transform[1][1]);
    pitch = Math.atan2(-transform[2][0], sy);
    yaw = 0;
  }

  return {
    position,
    orientation: { roll, pitch, yaw },
  };
}

/**
 * Basitleştirilmiş parametrelerden transform matrisi oluşturur
 */
function simplifiedToTransform(
  params: SimplifiedParameters,
  jointAngle: number
): number[][] {
  const lx = params.linkOffsetX || 0;
  const ly = params.linkOffsetY || 0;
  const lz = params.linkOffsetZ || 0;
  const length = params.linkLength || 0;
  const offset = params.jointOffset || 0;

  const cosAngle = Math.cos(jointAngle + offset);
  const sinAngle = Math.sin(jointAngle + offset);

  // Basit transform (X ekseni boyunca uzunluk, sonra joint rotasyonu)
  return [
    [cosAngle, -sinAngle, 0, lx + length * cosAngle],
    [sinAngle, cosAngle, 0, ly + length * sinAngle],
    [0, 0, 1, lz],
    [0, 0, 0, 1],
  ];
}

/**
 * Transformation matrix'den transform matrisi oluşturur
 */
export function transformationMatrixToTransform(
  tm: TransformationMatrix,
  _jointAngle: number
): number[][] {
  // Eğer direkt 4x4 matris varsa, onu kullan
  if (tm.matrix && tm.matrix.length === 4 && tm.matrix[0].length === 4) {
    // Joint açısına göre rotasyon ekle (revolute joint için)
    // Bu basitleştirilmiş bir yaklaşım - gerçekte joint axis'e göre rotasyon yapılmalı
    const result = tm.matrix.map(row => [...row]);
    
    // Joint açısı için Z ekseni etrafında rotasyon ekle (varsayılan)
    // Bu kısım kullanıcının tanımladığı matrise göre özelleştirilebilir
    // Not: Joint açısı zaten transformation matrix'te dahil edilebilir
    // Şimdilik direkt matrisi kullan, joint açısı ayrıca uygulanabilir
    
    return result;
  }
  
  // Ayrı ayrı tanımlanmışsa, bunları birleştir
  let transform: number[][] = [
    [1, 0, 0, 0],
    [0, 1, 0, 0],
    [0, 0, 1, 0],
    [0, 0, 0, 1],
  ];
  
  // Scale
  if (tm.scale) {
    transform[0][0] = tm.scale.x || 1;
    transform[1][1] = tm.scale.y || 1;
    transform[2][2] = tm.scale.z || 1;
  }
  
  // Rotation
  if (tm.rotation) {
    let rotationMatrix: number[][];
    
    if (tm.rotation.type === 'matrix' && tm.rotation.matrix) {
      rotationMatrix = tm.rotation.matrix;
    } else if (tm.rotation.type === 'euler' && tm.rotation.euler) {
      const { roll, pitch, yaw } = tm.rotation.euler;
      const cr = Math.cos(roll);
      const sr = Math.sin(roll);
      const cp = Math.cos(pitch);
      const sp = Math.sin(pitch);
      const cy = Math.cos(yaw);
      const sy = Math.sin(yaw);
      
      rotationMatrix = [
        [cy * cp, cy * sp * sr - sy * cr, cy * sp * cr + sy * sr],
        [sy * cp, sy * sp * sr + cy * cr, sy * sp * cr - cy * sr],
        [-sp, cp * sr, cp * cr],
      ];
    } else if (tm.rotation.type === 'quaternion' && tm.rotation.quaternion) {
      const { x, y, z, w } = tm.rotation.quaternion;
      rotationMatrix = [
        [1 - 2 * (y * y + z * z), 2 * (x * y - z * w), 2 * (x * z + y * w)],
        [2 * (x * y + z * w), 1 - 2 * (x * x + z * z), 2 * (y * z - x * w)],
        [2 * (x * z - y * w), 2 * (y * z + x * w), 1 - 2 * (x * x + y * y)],
      ];
    } else {
      rotationMatrix = [[1, 0, 0], [0, 1, 0], [0, 0, 1]];
    }
    
    // Rotasyon matrisini 4x4'e genişlet
    for (let i = 0; i < 3; i++) {
      for (let j = 0; j < 3; j++) {
        transform[i][j] = rotationMatrix[i][j] * (tm.scale?.x || 1);
      }
    }
  }
  
  // Translation
  if (tm.translation) {
    transform[0][3] = tm.translation.x || 0;
    transform[1][3] = tm.translation.y || 0;
    transform[2][3] = tm.translation.z || 0;
  }
  
  // Perspective (genellikle 0,0,0,1)
  if (tm.perspective) {
    transform[3][0] = tm.perspective.x || 0;
    transform[3][1] = tm.perspective.y || 0;
    transform[3][2] = tm.perspective.z || 0;
    transform[3][3] = tm.perspective.w || 1;
  } else {
    transform[3][3] = 1;
  }
  
  return transform;
}

/**
 * Manuel robot tanımına göre forward kinematics hesaplar
 */
export function computeManualForwardKinematics(
  definition: ManualRobotDefinition,
  jointAngles: Record<string, number>
): ForwardKinematicsResult {
  // Identity transform ile başla
  let currentTransform: number[][] = [
    [1, 0, 0, 0],
    [0, 1, 0, 0],
    [0, 0, 1, 0],
    [0, 0, 0, 1],
  ];

  const linkPositions: Array<{ name: string; position: { x: number; y: number; z: number } }> = [];

  // Joint'ler üzerinden transform hesapla
  for (let index = 0; index < definition.joints.length; index++) {
    const joint = definition.joints[index];
    const jointAngle = jointAngles[joint.name] || 0;

    // Joint'ler arası transformation matrix kontrolü
    // Önceki joint'ten bu joint'e olan transformation'ı bul
    const transformKey = index > 0 
      ? `joint_${index - 1}_to_joint_${index}` 
      : null;
    
    let jointTransform: TransformationMatrix | undefined;
    if (transformKey && definition.jointTransforms) {
      if (definition.jointTransforms instanceof Map) {
        jointTransform = definition.jointTransforms.get(transformKey);
      } else {
        jointTransform = definition.jointTransforms[transformKey];
      }
    }
    
    let linkTransform: number[][];
    
    if (jointTransform) {
      // Joint'ler arası transformation matrix kullan (en yüksek öncelik)
      linkTransform = transformationMatrixToTransform(jointTransform, jointAngle);
    } else if (definition.links && definition.links[index]) {
      // Link tanımları varsa onları kullan
      const link = definition.links[index];
      if (link.dhParams) {
        linkTransform = dhToTransform(link.dhParams, jointAngle);
      } else if (link.simplifiedParams) {
        linkTransform = simplifiedToTransform(link.simplifiedParams, jointAngle);
      } else {
        linkTransform = [
          [1, 0, 0, 0],
          [0, 1, 0, 0],
          [0, 0, 1, 0],
          [0, 0, 0, 1],
        ];
      }
    } else {
      // Parametre yoksa identity transform
      linkTransform = [
        [1, 0, 0, 0],
        [0, 1, 0, 0],
        [0, 0, 1, 0],
        [0, 0, 0, 1],
      ];
    }

    // Transform'u birleştir
    currentTransform = multiplyTransforms(currentTransform, linkTransform);

    // Joint/Link pozisyonunu kaydet
    const pose = extractPose(currentTransform);
    linkPositions.push({
      name: joint.name,
      position: pose.position,
    });
  }

  // End-effector pozisyonu ve orientasyonu
  const endEffectorPose = extractPose(currentTransform);

  return {
    endEffectorPosition: endEffectorPose.position,
    endEffectorOrientation: endEffectorPose.orientation,
    linkPositions,
  };
}

/**
 * Basit 6-DOF manipülatör için ters kinematik hesaplar
 * Bu fonksiyon sadece belirli robot konfigürasyonları için çalışır
 */
export function computeManualInverseKinematics(
  definition: ManualRobotDefinition,
  targetPosition: { x: number; y: number; z: number },
  targetOrientation?: { roll: number; pitch: number; yaw: number }
): InverseKinematicsResult {
  // Basit IK için en az 3 revolute joint gerekiyor
  const revoluteJoints = definition.joints.filter((joint) => joint.jointType === 'revolute');
  
  if (revoluteJoints.length < 3) {
    return {
      jointAngles: {},
      isValid: false,
      error: 'En az 3 revolute joint gereklidir',
    };
  }

  // Basit geometrik IK (ilk 3 joint için)
  // Bu basitleştirilmiş bir yaklaşım, gerçek robotlar için daha karmaşık olabilir
  const jointAngles: Record<string, number> = {};

  try {
    // İlk 3 revolute joint için geometrik IK
    if (revoluteJoints.length >= 3) {
      const joint1 = revoluteJoints[0];
      const joint2 = revoluteJoints[1];
      const joint3 = revoluteJoints[2];

      // Basit 2D planar manipülatör yaklaşımı
      const x = targetPosition.x;
      const y = targetPosition.y;
      const z = targetPosition.z;

      // Joint 1: Base rotasyonu
      jointAngles[joint1.name] = Math.atan2(y, x);

      // Link uzunluklarını al (link tanımları varsa onları kullan, yoksa varsayılan)
      const link1 = definition.links?.[0];
      const link2 = definition.links?.[1];
      const link3 = definition.links?.[2];
      const l1 = link1?.simplifiedParams?.linkLength || link1?.dhParams?.a || 0.5;
      const l2 = link2?.simplifiedParams?.linkLength || link2?.dhParams?.a || 0.5;
      const l3 = link3?.simplifiedParams?.linkLength || link3?.dhParams?.a || 0.3;

      // 2D düzlemde mesafe
      const r = Math.sqrt(x * x + y * y);
      const s = z - (link1?.dhParams?.d || link1?.simplifiedParams?.linkOffsetZ || 0);

      // Cosine law ile açıları hesapla
      const D = Math.sqrt(r * r + s * s);
      const maxReach = l1 + l2 + l3;
      const minReach = Math.abs(l1 - l2 - l3);

      if (D > maxReach || D < minReach) {
        return {
          jointAngles: {},
          isValid: false,
          error: `Hedef pozisyon ulaşılamaz! Mesafe: ${D.toFixed(3)} m (max: ${maxReach.toFixed(3)} m, min: ${minReach.toFixed(3)} m)`,
        };
      }

      // Joint 3 açısı (elbow)
      const cosTheta3 = (l1 * l1 + l2 * l2 - D * D) / (2 * l1 * l2);
      const cosTheta3Clamped = Math.max(-1, Math.min(1, cosTheta3));
      jointAngles[joint3.name] = Math.acos(cosTheta3Clamped) - Math.PI; // Elbow down

      // Joint 2 açısı (shoulder)
      const alpha = Math.atan2(s, r);
      const sinTheta3 = Math.sin(jointAngles[joint3.name]);
      const cosTheta3Val = Math.cos(jointAngles[joint3.name]);
      const beta = Math.atan2(l2 * sinTheta3, l1 + l2 * cosTheta3Val);
      jointAngles[joint2.name] = alpha - beta;

      // Kalan joint'ler için orientasyon hesaplaması
      if (revoluteJoints.length >= 6 && targetOrientation) {
        // Wrist joint'leri için basit yaklaşım
        jointAngles[revoluteJoints[3].name] = targetOrientation.roll || 0;
        jointAngles[revoluteJoints[4].name] = (targetOrientation.pitch || 0) + Math.PI / 2;
        jointAngles[revoluteJoints[5].name] = (targetOrientation.yaw || 0) - jointAngles[joint1.name];
      } else {
        // Kalan joint'leri 0 yap
        for (let i = 3; i < revoluteJoints.length; i++) {
          jointAngles[revoluteJoints[i].name] = 0;
        }
      }

      // Joint limitlerini kontrol et
      for (const joint of revoluteJoints) {
        const angle = jointAngles[joint.name];
        if (joint.jointLimits) {
          if (angle < joint.jointLimits.lower || angle > joint.jointLimits.upper) {
            // Limit aşıldıysa sınırla
            jointAngles[joint.name] = Math.max(
              joint.jointLimits.lower,
              Math.min(joint.jointLimits.upper, angle)
            );
          }
        }
      }
    }

    return {
      jointAngles,
      isValid: true,
    };
  } catch (error) {
    return {
      jointAngles: {},
      isValid: false,
      error: error instanceof Error ? error.message : 'Bilinmeyen hata',
    };
  }
}

