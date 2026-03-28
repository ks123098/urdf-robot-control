import { create } from 'zustand';
import type { URDFRobot } from 'urdf-loader';

export interface Joint {
  name: string;
  type: string;
  lower?: number;
  upper?: number;
  value: number;
  initialValue: number;
}

export interface Link {
  name: string;
}

export interface AnimationStep {
  step: number;
  jointAngles: Record<string, number>;
  description?: string;
}

export interface AnimationMetadata {
  name: string;
  description?: string;
  createdAt: string;
  stepCount: number;
  jointNames: string[];
}

export interface SavedAnimation {
  metadata: AnimationMetadata;
  sequence: AnimationStep[];
}

export interface WorkspacePoint {
  x: number;
  y: number;
  z: number;
}

export interface WorkspaceAnalysis {
  points: WorkspacePoint[];
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
  minZ: number;
  maxZ: number;
  centerX: number;
  centerY: number;
  centerZ: number;
  maxReach: number;
  minReach: number;
  volume: number; // Yaklaşık hacim (m³)
  sampleCount: number;
}

export interface PathPoint {
  x: number;
  y: number;
  z: number;
  roll?: number;
  pitch?: number;
  yaw?: number;
  rosX?: number; // ROS koordinatları (etiket için)
  rosY?: number;
  rosZ?: number;
}

export type JointLimitStatus = 'normal' | 'warning' | 'critical' | 'exceeded';

export interface JointLimitInfo {
  status: JointLimitStatus;
  proximityPercent: number; // 0-100+, limit yakınlık yüzdesi
  distanceToLimit: number; // Limit'e olan mesafe
  isExceeded: boolean;
}

// Manuel Robot Tanımlama Interface'leri
export interface DHParameters {
  a: number;      // Link uzunluğu (X ekseni boyunca)
  d: number;      // Link offset'i (Z ekseni boyunca)
  alpha: number;  // Link twist açısı (radyan)
  theta: number;  // Joint açısı (radyan, revolute için değişken)
}

export interface SimplifiedParameters {
  linkLength?: number;      // Link uzunluğu (metre)
  linkOffsetX?: number;     // X ekseni offset'i (metre)
  linkOffsetY?: number;     // Y ekseni offset'i (metre)
  linkOffsetZ?: number;     // Z ekseni offset'i (metre)
  jointOffset?: number;     // Joint offset açısı (radyan)
}

export interface TransformationMatrix {
  // 4x4 Homogeneous Transformation Matrix
  // [R11 R12 R13 Tx]
  // [R21 R22 R23 Ty]
  // [R31 R32 R33 Tz]
  // [0   0   0   1 ]
  matrix: number[][]; // 4x4 matrix
  // Veya ayrı ayrı tanımlanabilir:
  rotation?: {
    // 3x3 Rotasyon matrisi veya Euler açıları
    type: 'matrix' | 'euler' | 'quaternion';
    matrix?: number[][]; // 3x3 rotasyon matrisi
    euler?: { roll: number; pitch: number; yaw: number }; // RPY (radyan)
    quaternion?: { x: number; y: number; z: number; w: number };
  };
  translation?: { x: number; y: number; z: number }; // Konum (metre)
  scale?: { x: number; y: number; z: number }; // Scale (varsayılan: 1,1,1)
  perspective?: { x: number; y: number; z: number; w: number }; // Perspektif (varsayılan: 0,0,0,1)
}

export interface ManualLink {
  name: string;
  jointType: 'revolute' | 'prismatic' | 'fixed' | 'continuous';
  dhParams?: DHParameters;
  simplifiedParams?: SimplifiedParameters;
  // Transformation matrix artık link'te değil, joint'ler arasında tanımlanır
  jointLimits?: { lower: number; upper: number };
  jointAxis?: { x: number; y: number; z: number }; // Joint ekseni (varsayılan: 0, 0, 1)
  jointOrigin?: { x: number; y: number; z: number; roll?: number; pitch?: number; yaw?: number }; // Joint origin
  visual?: {
    geometry: 'box' | 'cylinder' | 'sphere';
    size?: { x?: number; y?: number; z?: number; radius?: number; length?: number };
    color?: { r: number; g: number; b: number; a?: number };
    origin?: { x: number; y: number; z: number; roll?: number; pitch?: number; yaw?: number };
  };
  collision?: {
    geometry: 'box' | 'cylinder' | 'sphere';
    size?: { x?: number; y?: number; z?: number; radius?: number; length?: number };
    origin?: { x: number; y: number; z: number; roll?: number; pitch?: number; yaw?: number };
  };
  inertial?: {
    mass: number;
    origin?: { x: number; y: number; z: number; roll?: number; pitch?: number; yaw?: number };
    inertia?: {
      ixx: number; ixy: number; ixz: number;
      iyy: number; iyz: number; izz: number;
    };
  };
  jointDynamics?: {
    damping?: number;
    friction?: number;
  };
  jointEffort?: number;
  jointVelocity?: number;
}

export interface ManualJoint {
  name: string;
  jointType: 'revolute' | 'prismatic' | 'fixed' | 'continuous';
  jointAxis?: { x: number; y: number; z: number }; // Joint ekseni (varsayılan: 0, 0, 1)
  jointOrigin?: { x: number; y: number; z: number; roll?: number; pitch?: number; yaw?: number }; // Joint origin
  jointLimits?: { lower: number; upper: number };
  jointDynamics?: {
    damping?: number;
    friction?: number;
  };
  jointEffort?: number;
  jointVelocity?: number;
}

export interface ManualRobotDefinition {
  name: string;
  description?: string;
  joints: ManualJoint[]; // Joint eksenleri (zorunlu)
  links?: ManualLink[]; // Link tanımları (isteğe bağlı)
  enableVisualization: boolean;
  // Joint'ler arası transformation matrix'ler
  // Key formatı: "joint_i_to_joint_j"
  // Her joint'ten sonraki joint'e olan transformation'ı belirtir
  jointTransforms?: Map<string, TransformationMatrix> | Record<string, TransformationMatrix>;
}

export type RobotMode = 'urdf' | 'manual' | null;

export interface STEPModel {
  id: string;
  name: string;
  mesh: THREE.Object3D;
  position: { x: number; y: number; z: number };
  rotation: { x: number; y: number; z: number };
  file: File;
}

export interface SavedScene {
  metadata: {
    name: string;
    description?: string;
    createdAt: string;
  };
  urdfFileName: string | null;
  meshFileNames: string[];
  stepModels: Array<{
    fileName: string;
    position: { x: number; y: number; z: number };
    rotation: { x: number; y: number; z: number };
  }>;
  robotPosition: { x: number; y: number; z: number };
  robotRotation: { x: number; y: number; z: number };
  jointValues: Record<string, number>;
}

interface URDFState {
  robot: URDFRobot | null;
  urdfUrl: string | null;
  meshFiles: Map<string, File>; // Dosya adı -> File mapping
  joints: Joint[];
  links: Link[];
  selectedLink: string | null;
  animationSequence: AnimationStep[];
  isAnimating: boolean;
  currentAnimationStep: number;
  pathPoints: PathPoint[]; // ROS koordinatlarında (IK için)
  visualizationPathPoints: PathPoint[]; // Three.js koordinatlarında (görselleştirme için)
  waypoints: PathPoint[];
  robotPosition: { x: number; y: number; z: number };
  robotRotation: { x: number; y: number; z: number };
  robotMode: RobotMode;
  manualRobotDefinition: ManualRobotDefinition | null;
  setPathPoints: (points: PathPoint[]) => void;
  setVisualizationPathPoints: (points: PathPoint[]) => void;
  setWaypoints: (points: PathPoint[]) => void;
  setRobotPosition: (position: { x: number; y: number; z: number }) => void;
  setRobotRotation: (rotation: { x: number; y: number; z: number }) => void;
  resetRobotTransform: () => void;
  setRobot: (robot: URDFRobot | null) => void;
  setUrdfUrl: (url: string | null) => void;
  setMeshFiles: (files: Map<string, File>) => void;
  addMeshFiles: (files: FileList) => void;
  setJoints: (joints: Joint[]) => void;
  setLinks: (links: Link[]) => void;
  updateJointValue: (jointName: string, value: number) => void;
  resetJointValue: (jointName: string) => void;
  resetAllJoints: () => void;
  setSelectedLink: (linkName: string | null) => void;
  setAnimationSequence: (sequence: AnimationStep[]) => void;
  setIsAnimating: (isAnimating: boolean) => void;
  setCurrentAnimationStep: (step: number) => void;
  reset: () => void;
  getJointLimitStatus: (jointName: string) => JointLimitInfo | null;
  isJointNearLimit: (jointName: string, threshold?: number) => boolean;
  isJointExceedingLimit: (jointName: string) => boolean;
  saveAnimation: (name: string, description?: string) => SavedAnimation | null;
  loadAnimation: (animation: SavedAnimation) => void;
  exportAnimationToJSON: (name: string, description?: string) => void;
  importAnimationFromFile: (file: File) => Promise<SavedAnimation | null>;
  setRobotMode: (mode: RobotMode) => void;
  setManualRobotDefinition: (definition: ManualRobotDefinition | null) => void;
  canvasRef: React.RefObject<HTMLCanvasElement> | null;
  setCanvasRef: (ref: React.RefObject<HTMLCanvasElement> | null) => void;
  workspaceAnalysis: WorkspaceAnalysis | null;
  setWorkspaceAnalysis: (analysis: WorkspaceAnalysis | null) => void;
  isAnalyzingWorkspace: boolean;
  setIsAnalyzingWorkspace: (isAnalyzing: boolean) => void;
  stepModels: STEPModel[];
  addSTEPModel: (model: STEPModel) => void;
  removeSTEPModel: (id: string) => void;
  updateSTEPModelPosition: (id: string, position: { x: number; y: number; z: number }) => void;
  updateSTEPModelRotation: (id: string, rotation: { x: number; y: number; z: number }) => void;
  saveScene: (name: string, description?: string) => Promise<SavedScene | null>;
  loadScene: (scene: SavedScene) => Promise<void>;
  loadSceneFromZip: (scene: SavedScene, zip: import('jszip')) => Promise<void>;
  exportSceneToJSON: (name: string, description?: string) => Promise<void>;
  importSceneFromFile: (file: File) => Promise<SavedScene | null>;
}

export const useURDFStore = create<URDFState>((set) => ({
  robot: null,
  urdfUrl: null,
  meshFiles: new Map(),
  joints: [],
  links: [],
  selectedLink: null,
  animationSequence: [],
  isAnimating: false,
  currentAnimationStep: 0,
  pathPoints: [], // ROS koordinatlarında (IK için)
  visualizationPathPoints: [], // Three.js koordinatlarında (görselleştirme için)
  waypoints: [],
  robotPosition: { x: 0, y: 0, z: 0 },
  robotRotation: { x: -Math.PI / 2, y: 0, z: 0 }, // Başlangıçta -90 derece X ekseni etrafında
  robotMode: null,
  manualRobotDefinition: null,
  setPathPoints: (points) => set({ pathPoints: points }),
  setVisualizationPathPoints: (points) => set({ visualizationPathPoints: points }),
  setWaypoints: (points) => set({ waypoints: points }),
  setRobotPosition: (position) => set({ robotPosition: position }),
  setRobotRotation: (rotation) => set({ robotRotation: rotation }),
  resetRobotTransform: () => set({ 
    robotPosition: { x: 0, y: 0, z: 0 },
    robotRotation: { x: -Math.PI / 2, y: 0, z: 0 }
  }),
  setRobot: (robot) => set({ robot }),
  setUrdfUrl: (url) => set({ urdfUrl: url }),
  setMeshFiles: (files) => set({ meshFiles: files }),
  addMeshFiles: (files) =>
    set((state) => {
      const newMeshFiles = new Map(state.meshFiles);
      Array.from(files).forEach((file) => {
        // Sadece .stl ve .dae dosyalarını ekle
        const extension = file.name.split('.').pop()?.toLowerCase();
        if (extension === 'stl' || extension === 'dae') {
          // Dosya adını normalize et (küçük harfe çevir)
          const fileName = file.name.toLowerCase();
          newMeshFiles.set(fileName, file);
        }
      });
      return { meshFiles: newMeshFiles };
    }),
  setJoints: (joints) => set({ joints }),
  setLinks: (links) => set({ links }),
  updateJointValue: (jointName, value) =>
    set((state) => ({
      joints: state.joints.map((j) =>
        j.name === jointName ? { ...j, value } : j
      ),
    })),
  resetJointValue: (jointName) =>
    set((state) => {
      const updatedJoints = state.joints.map((j) =>
        j.name === jointName ? { ...j, value: j.initialValue } : j
      );
      // Robot üzerinde de güncelle
      if (state.robot) {
        const urdfJoint = state.robot.joints[jointName];
        if (urdfJoint) {
          try {
            urdfJoint.setJointValue(
              updatedJoints.find((j) => j.name === jointName)?.initialValue ?? 0
            );
          } catch (error) {
            console.warn(`Joint ${jointName} resetlenirken hata:`, error);
          }
        }
      }
      return { joints: updatedJoints };
    }),
  resetAllJoints: () =>
    set((state) => {
      const updatedJoints = state.joints.map((j) => ({ ...j, value: j.initialValue }));
      // Robot üzerinde de güncelle
      if (state.robot) {
        updatedJoints.forEach((joint) => {
          const urdfJoint = state.robot!.joints[joint.name];
          if (urdfJoint) {
            try {
              urdfJoint.setJointValue(joint.initialValue);
            } catch (error) {
              console.warn(`Joint ${joint.name} resetlenirken hata:`, error);
            }
          }
        });
      }
      return { joints: updatedJoints };
    }),
  setSelectedLink: (linkName) => set({ selectedLink: linkName }),
  setAnimationSequence: (sequence) => set({ animationSequence: sequence }),
  setIsAnimating: (isAnimating) => set({ isAnimating }),
  setCurrentAnimationStep: (step) => set({ currentAnimationStep: step }),
  reset: () =>
    set((state) => {
      // Blob URL'leri temizle
      if (state.urdfUrl && state.urdfUrl.startsWith('blob:')) {
        URL.revokeObjectURL(state.urdfUrl);
      }
      return {
        robot: null,
        urdfUrl: null,
        meshFiles: new Map(),
        joints: [],
        links: [],
        selectedLink: null,
        animationSequence: [],
        isAnimating: false,
        currentAnimationStep: 0,
        pathPoints: [],
        waypoints: [],
        robotPosition: { x: 0, y: 0, z: 0 },
        robotRotation: { x: -Math.PI / 2, y: 0, z: 0 },
        stepModels: [],
      };
    }),
  getJointLimitStatus: (jointName) => {
    const state = useURDFStore.getState();
    const joint = state.joints.find((j) => j.name === jointName);
    if (!joint || joint.lower === undefined || joint.upper === undefined) {
      return null;
    }

    const range = joint.upper - joint.lower;
    if (range === 0) return null;

    // Hangi limite daha yakın olduğunu bul
    const distanceToLower = Math.abs(joint.value - joint.lower);
    const distanceToUpper = Math.abs(joint.value - joint.upper);
    const minDistance = Math.min(distanceToLower, distanceToUpper);

    // Limit yakınlık yüzdesi (0-100+)
    // 0% = ortada, 100% = limitte, >100% = limit aşıldı
    const proximityPercent = (1 - minDistance / (range / 2)) * 100;

    let status: JointLimitStatus = 'normal';
    let isExceeded = false;

    if (joint.value < joint.lower || joint.value > joint.upper) {
      status = 'exceeded';
      isExceeded = true;
    } else if (proximityPercent >= 95) {
      status = 'critical';
    } else if (proximityPercent >= 80) {
      status = 'warning';
    }

    return {
      status,
      proximityPercent: Math.max(0, proximityPercent),
      distanceToLimit: minDistance,
      isExceeded,
    };
  },
  isJointNearLimit: (jointName, threshold = 80) => {
    const status = useURDFStore.getState().getJointLimitStatus(jointName);
    if (!status) return false;
    return status.proximityPercent >= threshold && !status.isExceeded;
  },
  isJointExceedingLimit: (jointName) => {
    const status = useURDFStore.getState().getJointLimitStatus(jointName);
    return status?.isExceeded ?? false;
  },
  saveAnimation: (name, description) => {
    const state = useURDFStore.getState();
    if (state.animationSequence.length === 0) {
      return null;
    }

    // Joint isimlerini topla
    const jointNames = new Set<string>();
    state.animationSequence.forEach((step) => {
      Object.keys(step.jointAngles).forEach((jointName) => {
        jointNames.add(jointName);
      });
    });

    const metadata: AnimationMetadata = {
      name,
      description,
      createdAt: new Date().toISOString(),
      stepCount: state.animationSequence.length,
      jointNames: Array.from(jointNames),
    };

    const savedAnimation: SavedAnimation = {
      metadata,
      sequence: state.animationSequence,
    };

    return savedAnimation;
  },
  loadAnimation: (animation) => {
    const state = useURDFStore.getState();
    state.setAnimationSequence(animation.sequence);
    state.setCurrentAnimationStep(0);
    state.setIsAnimating(false);
    
    // İlk pozisyonu uygula
    if (animation.sequence.length > 0) {
      const firstStep = animation.sequence[0];
      Object.entries(firstStep.jointAngles).forEach(([jointName, angle]) => {
        state.updateJointValue(jointName, angle);
      });
    }
  },
  exportAnimationToJSON: (name, description) => {
    const savedAnimation = useURDFStore.getState().saveAnimation(name, description);
    if (!savedAnimation) {
      alert('Kaydedilecek animasyon bulunamadı!');
      return;
    }

    const jsonStr = JSON.stringify(savedAnimation, null, 2);
    const blob = new Blob([jsonStr], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `${name.replace(/[^a-z0-9]/gi, '_')}_${new Date().toISOString().split('T')[0]}.json`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  },
  importAnimationFromFile: async (file) => {
    try {
      const text = await file.text();
      const savedAnimation: SavedAnimation = JSON.parse(text);
      
      // Validasyon
      if (!savedAnimation.metadata || !savedAnimation.sequence) {
        throw new Error('Geçersiz animasyon dosyası formatı');
      }
      
      if (!Array.isArray(savedAnimation.sequence)) {
        throw new Error('Animasyon sequence bir array olmalı');
      }
      
      if (savedAnimation.sequence.length === 0) {
        throw new Error('Animasyon boş olamaz');
      }
      
      return savedAnimation;
    } catch (error) {
      console.error('Animasyon yükleme hatası:', error);
      alert(`Animasyon yüklenirken hata oluştu: ${error instanceof Error ? error.message : 'Bilinmeyen hata'}`);
      return null;
    }
  },
  setRobotMode: (mode) => set({ robotMode: mode }),
  setManualRobotDefinition: (definition) => {
    set({ manualRobotDefinition: definition });
    // Manuel robot tanımlandığında, joint'leri ve link'leri oluştur
    if (definition) {
      const joints: Joint[] = definition.joints
        .filter((joint) => joint.jointType !== 'fixed')
        .map((joint) => ({
          name: joint.name,
          type: joint.jointType,
          lower: joint.jointLimits?.lower,
          upper: joint.jointLimits?.upper,
          value: 0,
          initialValue: 0,
        }));
      
      const links: Link[] = definition.links 
        ? definition.links.map((link) => ({
            name: link.name,
          }))
        : definition.joints.map((joint) => ({
            name: joint.name,
          }));
      
      set({ joints, links });
    } else {
      // Manuel robot tanımı kaldırıldığında temizle
      set({ joints: [], links: [] });
    }
  },
  canvasRef: null,
  setCanvasRef: (ref) => set({ canvasRef: ref }),
  workspaceAnalysis: null,
  setWorkspaceAnalysis: (analysis) => set({ workspaceAnalysis: analysis }),
  isAnalyzingWorkspace: false,
  setIsAnalyzingWorkspace: (isAnalyzing) => set({ isAnalyzingWorkspace: isAnalyzing }),
  stepModels: [],
  addSTEPModel: (model) => set((state) => ({ stepModels: [...state.stepModels, model] })),
  removeSTEPModel: (id) => set((state) => ({ stepModels: state.stepModels.filter((m) => m.id !== id) })),
  updateSTEPModelPosition: (id, position) =>
    set((state) => ({
      stepModels: state.stepModels.map((m) => (m.id === id ? { ...m, position } : m)),
    })),
  updateSTEPModelRotation: (id, rotation) =>
    set((state) => ({
      stepModels: state.stepModels.map((m) => (m.id === id ? { ...m, rotation } : m)),
    })),
  saveScene: async (name, description) => {
    const state = useURDFStore.getState();
    
    // URDF dosyasını base64'e çevir
    let urdfFileData: { name: string; data: string } | null = null;
    if (state.urdfUrl) {
      try {
        // Blob URL ise fetch et, değilse direkt kullan
        if (state.urdfUrl.startsWith('blob:')) {
          const response = await fetch(state.urdfUrl);
          const blob = await response.blob();
          const data = await new Promise<string>((resolve, reject) => {
            const reader = new FileReader();
            reader.onload = () => resolve(reader.result as string);
            reader.onerror = reject;
            reader.readAsDataURL(blob);
          });
          urdfFileData = { name: 'robot.urdf', data };
        } else {
          // Gerçek URL ise fetch et
          const response = await fetch(state.urdfUrl);
          const blob = await response.blob();
          const data = await new Promise<string>((resolve, reject) => {
            const reader = new FileReader();
            reader.onload = () => resolve(reader.result as string);
            reader.onerror = reject;
            reader.readAsDataURL(blob);
          });
          const fileName = state.urdfUrl.split('/').pop() || 'robot.urdf';
          urdfFileData = { name: fileName, data };
        }
      } catch (error) {
        console.error('URDF dosyası kaydedilirken hata:', error);
      }
    }
    
    // Mesh dosyalarını base64'e çevir
    const meshFilesData: Array<{ name: string; data: string }> = [];
    for (const [fileName, file] of state.meshFiles.entries()) {
      try {
        const data = await new Promise<string>((resolve, reject) => {
          const reader = new FileReader();
          reader.onload = () => resolve(reader.result as string);
          reader.onerror = reject;
          reader.readAsDataURL(file);
        });
        meshFilesData.push({ name: fileName, data });
      } catch (error) {
        console.error(`Mesh dosyası yüklenirken hata: ${fileName}`, error);
      }
    }

    // STEP modellerini base64'e çevir
    const stepModelsData: Array<{
      name: string;
      data: string;
      position: { x: number; y: number; z: number };
      rotation: { x: number; y: number; z: number };
    }> = [];
    for (const model of state.stepModels) {
      try {
        const data = await new Promise<string>((resolve, reject) => {
          const reader = new FileReader();
          reader.onload = () => resolve(reader.result as string);
          reader.onerror = reject;
          reader.readAsDataURL(model.file);
        });
        stepModelsData.push({
          name: model.name,
          data,
          position: model.position,
          rotation: model.rotation,
        });
      } catch (error) {
        console.error(`STEP model yüklenirken hata: ${model.name}`, error);
      }
    }

    // Joint değerlerini topla
    const jointValues: Record<string, number> = {};
    state.joints.forEach((joint) => {
      jointValues[joint.name] = joint.value;
    });

    const savedScene: SavedScene = {
      metadata: {
        name,
        description,
        createdAt: new Date().toISOString(),
      },
      urdfFile: urdfFileData,
      meshFiles: meshFilesData,
      stepModels: stepModelsData,
      robotPosition: state.robotPosition,
      robotRotation: state.robotRotation,
      jointValues,
    };

    return savedScene;
  },
  loadScene: async (scene) => {
    const state = useURDFStore.getState();
    
    // Önce mevcut sahneyi temizle
    state.reset();

    // ÖNCE Mesh dosyalarını yükle (URDF bunlara ihtiyaç duyuyor)
    const meshFilesMap = new Map<string, File>();
    for (const meshFile of scene.meshFiles) {
      try {
        // Base64 string'den direkt blob oluştur
        const base64Data = meshFile.data.split(',')[1] || meshFile.data;
        const byteCharacters = atob(base64Data);
        const byteNumbers = new Array(byteCharacters.length);
        for (let i = 0; i < byteCharacters.length; i++) {
          byteNumbers[i] = byteCharacters.charCodeAt(i);
        }
        const byteArray = new Uint8Array(byteNumbers);
        const blob = new Blob([byteArray], { type: 'application/octet-stream' });
        const file = new File([blob], meshFile.name, { type: blob.type });
        meshFilesMap.set(meshFile.name.toLowerCase(), file);
      } catch (error) {
        console.error(`Mesh dosyası yüklenirken hata: ${meshFile.name}`, error);
      }
    }
    state.setMeshFiles(meshFilesMap);

    // SONRA URDF dosyasını yükle (mesh dosyaları hazır olduktan sonra)
    if (scene.urdfFile) {
      try {
        // Base64 string'den direkt blob oluştur
        const base64Data = scene.urdfFile.data.split(',')[1] || scene.urdfFile.data;
        const byteCharacters = atob(base64Data);
        const byteNumbers = new Array(byteCharacters.length);
        for (let i = 0; i < byteCharacters.length; i++) {
          byteNumbers[i] = byteCharacters.charCodeAt(i);
        }
        const byteArray = new Uint8Array(byteNumbers);
        const blob = new Blob([byteArray], { type: 'application/xml' });
        const file = new File([blob], scene.urdfFile.name, { type: 'application/xml' });
        const fileUrl = URL.createObjectURL(file);
        
        // Kısa bir delay ekle ki mesh dosyaları tamamen yüklensin
        await new Promise(resolve => setTimeout(resolve, 100));
        
        state.setUrdfUrl(fileUrl);
        
        // URDF yüklendikten sonra joint değerlerini ayarla
        // Robot yüklenmesi için biraz bekle
        setTimeout(() => {
          Object.entries(scene.jointValues).forEach(([jointName, value]) => {
            state.updateJointValue(jointName, value);
          });
        }, 2000);
      } catch (error) {
        console.error('URDF dosyası yüklenirken hata:', error);
        alert('URDF dosyası yüklenirken hata oluştu: ' + (error instanceof Error ? error.message : String(error)));
      }
    }

    // STEP modellerini yükle
    const { addSTEPModel } = useURDFStore.getState();
    const THREE = await import('three');
    const { STLLoader } = await import('three/examples/jsm/loaders/STLLoader.js');
    const { OBJLoader } = await import('three/examples/jsm/loaders/OBJLoader.js');
    
    for (const stepModel of scene.stepModels) {
      try {
        // Base64 string'den direkt blob oluştur
        const base64Data = stepModel.data.split(',')[1] || stepModel.data;
        const byteCharacters = atob(base64Data);
        const byteNumbers = new Array(byteCharacters.length);
        for (let i = 0; i < byteCharacters.length; i++) {
          byteNumbers[i] = byteCharacters.charCodeAt(i);
        }
        const byteArray = new Uint8Array(byteNumbers);
        const blob = new Blob([byteArray], { type: 'application/octet-stream' });
        const file = new File([blob], stepModel.name, { type: blob.type });
        const fileUrl = URL.createObjectURL(file);
        const extension = stepModel.name.split('.').pop()?.toLowerCase();
        let mesh: THREE.Object3D;

        if (extension === 'stl') {
          const loader = new STLLoader();
          const geometry = await new Promise<THREE.BufferGeometry>((resolve, reject) => {
            loader.load(
              fileUrl,
              (geo) => {
                URL.revokeObjectURL(fileUrl);
                resolve(geo);
              },
              undefined,
              (error) => {
                URL.revokeObjectURL(fileUrl);
                reject(error);
              }
            );
          });
          
          // ROS coordinate system (Z-up) -> Three.js (Y-up) dönüşümü
          geometry.rotateX(-Math.PI / 2);
          
          const material = new THREE.MeshStandardMaterial({
            color: 0x888888,
            metalness: 0.3,
            roughness: 0.7,
          });
          mesh = new THREE.Mesh(geometry, material);
        } else if (extension === 'obj') {
          const loader = new OBJLoader();
          mesh = await new Promise<THREE.Object3D>((resolve, reject) => {
            loader.load(
              fileUrl,
              (object) => {
                URL.revokeObjectURL(fileUrl);
                // ROS coordinate system (Z-up) -> Three.js (Y-up) dönüşümü
                object.rotation.x = -Math.PI / 2;
                resolve(object);
              },
              undefined,
              (error) => {
                URL.revokeObjectURL(fileUrl);
                reject(error);
              }
            );
          });
        } else {
          URL.revokeObjectURL(fileUrl);
          console.warn(`STEP model formatı desteklenmiyor: ${stepModel.name}`);
          continue;
        }

        const modelId = `step-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;
        const loadedStepModel: STEPModel = {
          id: modelId,
          name: stepModel.name,
          mesh,
          position: stepModel.position,
          rotation: stepModel.rotation,
          file,
        };

        addSTEPModel(loadedStepModel);
      } catch (error) {
        console.error(`STEP model yüklenirken hata: ${stepModel.name}`, error);
      }
    }

    // Robot pozisyon ve rotasyonunu ayarla
    state.setRobotPosition(scene.robotPosition);
    state.setRobotRotation(scene.robotRotation);
  },
  loadSceneFromZip: async (scene, zip) => {
    const state = useURDFStore.getState();
    
    // Önce mevcut sahneyi temizle
    state.reset();

    // ÖNCE Mesh dosyalarını ZIP'ten çıkar ve yükle
    const meshFilesMap = new Map<string, File>();
    for (const meshFileName of scene.meshFileNames) {
      try {
        const meshFile = zip.file(meshFileName);
        if (meshFile) {
          const blob = await meshFile.async('blob');
          const file = new File([blob], meshFileName, { type: blob.type });
          meshFilesMap.set(meshFileName.toLowerCase(), file);
        }
      } catch (error) {
        console.error(`Mesh dosyası ZIP'ten çıkarılırken hata: ${meshFileName}`, error);
      }
    }
    state.setMeshFiles(meshFilesMap);

    // SONRA URDF dosyasını ZIP'ten çıkar ve yükle
    if (scene.urdfFileName) {
      try {
        const urdfFile = zip.file(scene.urdfFileName);
        if (urdfFile) {
          const blob = await urdfFile.async('blob');
          const file = new File([blob], scene.urdfFileName, { type: 'application/xml' });
          const fileUrl = URL.createObjectURL(file);
          
          // Kısa bir delay ekle ki mesh dosyaları tamamen yüklensin
          await new Promise(resolve => setTimeout(resolve, 100));
          
          state.setUrdfUrl(fileUrl);
          
          // URDF yüklendikten sonra joint değerlerini ayarla
          setTimeout(() => {
            Object.entries(scene.jointValues).forEach(([jointName, value]) => {
              state.updateJointValue(jointName, value);
            });
          }, 2000);
        }
      } catch (error) {
        console.error('URDF dosyası ZIP\'ten çıkarılırken hata:', error);
        alert('URDF dosyası yüklenirken hata oluştu: ' + (error instanceof Error ? error.message : String(error)));
      }
    }

    // STEP modellerini ZIP'ten çıkar ve yükle
    const { addSTEPModel } = useURDFStore.getState();
    const THREE = await import('three');
    const { STLLoader } = await import('three/examples/jsm/loaders/STLLoader.js');
    const { OBJLoader } = await import('three/examples/jsm/loaders/OBJLoader.js');
    
    for (const stepModel of scene.stepModels) {
      try {
        const stepFile = zip.file(stepModel.fileName);
        if (!stepFile) {
          console.warn(`STEP model dosyası bulunamadı: ${stepModel.fileName}`);
          continue;
        }
        
        const blob = await stepFile.async('blob');
        const file = new File([blob], stepModel.fileName, { type: blob.type });
        const fileUrl = URL.createObjectURL(file);
        const extension = stepModel.fileName.split('.').pop()?.toLowerCase();
        let mesh: THREE.Object3D;

        if (extension === 'stl') {
          const loader = new STLLoader();
          const geometry = await new Promise<THREE.BufferGeometry>((resolve, reject) => {
            loader.load(
              fileUrl,
              (geo) => {
                URL.revokeObjectURL(fileUrl);
                resolve(geo);
              },
              undefined,
              (error) => {
                URL.revokeObjectURL(fileUrl);
                reject(error);
              }
            );
          });
          
          // ROS coordinate system (Z-up) -> Three.js (Y-up) dönüşümü
          geometry.rotateX(-Math.PI / 2);
          
          const material = new THREE.MeshStandardMaterial({
            color: 0x888888,
            metalness: 0.3,
            roughness: 0.7,
          });
          mesh = new THREE.Mesh(geometry, material);
        } else if (extension === 'obj') {
          const loader = new OBJLoader();
          mesh = await new Promise<THREE.Object3D>((resolve, reject) => {
            loader.load(
              fileUrl,
              (object) => {
                URL.revokeObjectURL(fileUrl);
                // ROS coordinate system (Z-up) -> Three.js (Y-up) dönüşümü
                object.rotation.x = -Math.PI / 2;
                resolve(object);
              },
              undefined,
              (error) => {
                URL.revokeObjectURL(fileUrl);
                reject(error);
              }
            );
          });
        } else {
          URL.revokeObjectURL(fileUrl);
          console.warn(`STEP model formatı desteklenmiyor: ${stepModel.fileName}`);
          continue;
        }

        const modelId = `step-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;
        const loadedStepModel: STEPModel = {
          id: modelId,
          name: stepModel.fileName,
          mesh,
          position: stepModel.position,
          rotation: stepModel.rotation,
          file,
        };

        addSTEPModel(loadedStepModel);
      } catch (error) {
        console.error(`STEP model ZIP'ten çıkarılırken hata: ${stepModel.fileName}`, error);
      }
    }

    // Robot pozisyon ve rotasyonunu ayarla
    state.setRobotPosition(scene.robotPosition);
    state.setRobotRotation(scene.robotRotation);
  },
  exportSceneToJSON: async (name, description) => {
    const JSZip = (await import('jszip')).default;
    const state = useURDFStore.getState();
    const zip = new JSZip();

    // Metadata için scene.json oluştur
    const sceneData: SavedScene = {
      metadata: {
        name,
        description,
        createdAt: new Date().toISOString(),
      },
      urdfFileName: null,
      meshFileNames: [],
      stepModels: [],
      robotPosition: state.robotPosition,
      robotRotation: state.robotRotation,
      jointValues: {},
    };

    // URDF dosyasını ZIP'e ekle
    if (state.urdfUrl) {
      try {
        let urdfBlob: Blob;
        if (state.urdfUrl.startsWith('blob:')) {
          const response = await fetch(state.urdfUrl);
          urdfBlob = await response.blob();
        } else {
          const response = await fetch(state.urdfUrl);
          urdfBlob = await response.blob();
        }
        const urdfFileName = state.urdfUrl.split('/').pop() || 'robot.urdf';
        zip.file(urdfFileName, urdfBlob);
        sceneData.urdfFileName = urdfFileName;
      } catch (error) {
        console.error('URDF dosyası ZIP\'e eklenirken hata:', error);
      }
    }

    // Mesh dosyalarını ZIP'e ekle
    for (const [fileName, file] of state.meshFiles.entries()) {
      try {
        zip.file(fileName, file);
        sceneData.meshFileNames.push(fileName);
      } catch (error) {
        console.error(`Mesh dosyası ZIP'e eklenirken hata: ${fileName}`, error);
      }
    }

    // STEP modellerini ZIP'e ekle
    for (const model of state.stepModels) {
      try {
        zip.file(model.name, model.file);
        sceneData.stepModels.push({
          fileName: model.name,
          position: model.position,
          rotation: model.rotation,
        });
      } catch (error) {
        console.error(`STEP model ZIP'e eklenirken hata: ${model.name}`, error);
      }
    }

    // Joint değerlerini topla
    state.joints.forEach((joint) => {
      sceneData.jointValues[joint.name] = joint.value;
    });

    // scene.json'ı ZIP'e ekle
    zip.file('scene.json', JSON.stringify(sceneData, null, 2));

    // ZIP'i oluştur ve indir
    const zipBlob = await zip.generateAsync({ type: 'blob' });
    const url = URL.createObjectURL(zipBlob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `${name.replace(/[^a-z0-9]/gi, '_')}_${new Date().toISOString().split('T')[0]}.zip`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  },
  importSceneFromFile: async (file) => {
    try {
      const JSZip = (await import('jszip')).default;
      const zip = await JSZip.loadAsync(file);
      
      // scene.json'ı oku
      const sceneJsonFile = zip.file('scene.json');
      if (!sceneJsonFile) {
        throw new Error('scene.json dosyası bulunamadı');
      }
      
      const text = await sceneJsonFile.async('string');
      const savedScene: SavedScene = JSON.parse(text);
      
      // Validasyon
      if (!savedScene.metadata || !savedScene.metadata.name) {
        throw new Error('Geçersiz sahne dosyası formatı');
      }
      
      // ZIP'i loadScene'e geçir (dosyalar ZIP içinde)
      await useURDFStore.getState().loadSceneFromZip(savedScene, zip);
      
      return savedScene;
    } catch (error) {
      console.error('Sahne yükleme hatası:', error);
      alert(`Sahne yüklenirken hata oluştu: ${error instanceof Error ? error.message : 'Bilinmeyen hata'}`);
      return null;
    }
  },
}));

