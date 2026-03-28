import type { Joint, WorkspacePoint, WorkspaceAnalysis } from '../store/urdfStore';

/**
 * Workspace analizi için forward kinematics hesaplama
 * End-effector pozisyonlarını sample ederek workspace'i hesaplar
 */

export interface ForwardKinematicsResult {
  endEffectorPosition: { x: number; y: number; z: number };
}

/**
 * Basit forward kinematics hesaplama (KUKA KR210 için)
 * Gerçek implementasyon için URDF parser kullanılmalı
 */
export const computeForwardKinematics = (
  joints: Joint[],
  jointAngles: Record<string, number>
): ForwardKinematicsResult => {
  // KUKA KR210 DH parametreleri (basitleştirilmiş)
  const d1 = 0.675; // Base height
  const a2 = 0.35;  // Link 2 uzunluğu
  const a3 = 0.8;   // Link 3 uzunluğu
  const d4 = 1.150; // Link 3-4 distance
  const d6 = 0.431; // End effector offset

  // Joint açılarını al (yoksa 0)
  const theta1 = jointAngles['joint_1'] || 0;
  const theta2 = jointAngles['joint_2'] || 0;
  const theta3 = jointAngles['joint_3'] || 0;
  const theta4 = jointAngles['joint_4'] || 0;
  const theta5 = jointAngles['joint_5'] || 0;
  const theta6 = jointAngles['joint_6'] || 0;

  // Forward kinematics hesaplama (basitleştirilmiş)
  // Wrist pozisyonu
  const c1 = Math.cos(theta1);
  const s1 = Math.sin(theta1);
  const c2 = Math.cos(theta2);
  const s2 = Math.sin(theta2);
  const c23 = Math.cos(theta2 + theta3);
  const s23 = Math.sin(theta2 + theta3);

  // Wrist pozisyonu (d6 offset'i eklenmeden)
  const wristX = c1 * (a2 * c2 + a3 * c23) - d4 * (c1 * s23);
  const wristY = s1 * (a2 * c2 + a3 * c23) - d4 * (s1 * s23);
  const wristZ = d1 + a2 * s2 + a3 * s23 + d4 * c23;

  // End effector pozisyonu (d6 offset'i ekle)
  const c4 = Math.cos(theta4);
  const s4 = Math.sin(theta4);
  const c5 = Math.cos(theta5);
  const s5 = Math.sin(theta5);
  const c6 = Math.cos(theta6);
  const s6 = Math.sin(theta6);

  // End effector yönü (basitleştirilmiş)
  // Forward kinematics ROS koordinatlarında hesaplanıyor (Z-up)
  // Robot Three.js'te -90 derece X ekseni etrafında döndürülmüş durumda
  // Bu yüzden ROS koordinatlarını direkt döndürüyoruz
  const endEffectorX = wristX + d6 * (c1 * c23 * c4 * s5 + s1 * s4 * s5 + c1 * s23 * c5);
  const endEffectorY = wristY + d6 * (s1 * c23 * c4 * s5 - c1 * s4 * s5 + s1 * s23 * c5);
  const endEffectorZ = wristZ + d6 * (s23 * c4 * s5 - c23 * c5);

  // ROS koordinatlarında döndür (Z-up)
  // Not: Bu fonksiyon ROS koordinatlarında hesaplama yapıyor
  // Robot Three.js'te gösterilirken -90 derece X ekseni etrafında döndürülmüş durumda
  // Bu yüzden görsel konum ile ROS koordinatları farklı olacak
  return {
    endEffectorPosition: {
      x: endEffectorX,  // ROS X
      y: endEffectorY,  // ROS Y
      z: endEffectorZ,  // ROS Z
    },
  };
};

/**
 * Workspace analizi yapar
 * Joint limitleri içinde rastgele sample'lar alarak end-effector pozisyonlarını hesaplar
 */
export const analyzeWorkspace = async (
  joints: Joint[],
  sampleCount: number = 5000,
  onProgress?: (progress: number) => void
): Promise<WorkspaceAnalysis> => {
  const points: WorkspacePoint[] = [];
  
  // Revolute joint'leri filtrele
  const revoluteJoints = joints.filter(
    (j) => j.type === 'revolute' || j.type === 'continuous'
  );

  if (revoluteJoints.length === 0) {
    throw new Error('Workspace analizi için revolute joint bulunamadı');
  }

  // Rastgele sample'lar al
  for (let i = 0; i < sampleCount; i++) {
    // Progress callback
    if (onProgress && i % 100 === 0) {
      onProgress((i / sampleCount) * 100);
    }

    // Her joint için limitler içinde rastgele açı seç
    const jointAngles: Record<string, number> = {};
    revoluteJoints.forEach((joint) => {
      const min = joint.lower ?? -Math.PI;
      const max = joint.upper ?? Math.PI;
      // Uniform random distribution
      jointAngles[joint.name] = min + Math.random() * (max - min);
    });

    try {
      // Forward kinematics hesapla
      const result = computeForwardKinematics(joints, jointAngles);
      points.push(result.endEffectorPosition);
    } catch (error) {
      // Hesaplama hatası olursa atla
      console.warn('FK hesaplama hatası:', error);
    }
  }

  if (points.length === 0) {
    throw new Error('Hiçbir geçerli workspace noktası bulunamadı');
  }

  // Metrikleri hesapla
  const xs = points.map((p) => p.x);
  const ys = points.map((p) => p.y);
  const zs = points.map((p) => p.z);

  const minX = Math.min(...xs);
  const maxX = Math.max(...xs);
  const minY = Math.min(...ys);
  const maxY = Math.max(...ys);
  const minZ = Math.min(...zs);
  const maxZ = Math.max(...zs);

  const centerX = (minX + maxX) / 2;
  const centerY = (minY + maxY) / 2;
  const centerZ = (minZ + maxZ) / 2;

  // Merkezden maksimum ve minimum mesafe
  const distances = points.map((p) => {
    const dx = p.x - centerX;
    const dy = p.y - centerY;
    const dz = p.z - centerZ;
    return Math.sqrt(dx * dx + dy * dy + dz * dz);
  });

  const maxReach = Math.max(...distances);
  const minReach = Math.min(...distances);

  // Yaklaşık hacim (bounding box)
  const volume = (maxX - minX) * (maxY - minY) * (maxZ - minZ);

  return {
    points,
    minX,
    maxX,
    minY,
    maxY,
    minZ,
    maxZ,
    centerX,
    centerY,
    centerZ,
    maxReach,
    minReach,
    volume,
    sampleCount: points.length,
  };
};

