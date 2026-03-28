import { useState, useCallback } from 'react';
import { useURDFStore, type PathPoint } from '../store/urdfStore';
import { usePyodide } from '../hooks/usePyodide';
import type { SavedAnimation } from '../store/urdfStore';
import { useVideoRecorder } from '../hooks/useVideoRecorder';
import { captureScreenshot } from '../utils/screenshot';
import { generateOptimizedTrajectory, smoothPath, type TrajectoryOptions } from '../utils/trajectoryOptimization';
import { computeForwardKinematics } from '../utils/workspaceAnalysis';
import { computeManualForwardKinematics, computeManualInverseKinematics } from '../utils/manualKinematics';
import { rosToThreeJS, threeJSToROS, type ROSPoint, type ThreeJSPoint } from '../utils/coordinateTransform';
import * as THREE from 'three';

export const LabPanel = () => {
  const [activeTab, setActiveTab] = useState<'inverse' | 'path'>('inverse');
  
  // Ters Kinematik state'leri
  const [targetX, setTargetX] = useState<string>('0.7');
  const [targetY, setTargetY] = useState<string>('0.3');
  const [targetZ, setTargetZ] = useState<string>('0.8');
  const [targetRoll, setTargetRoll] = useState<string>('0.0');
  const [targetPitch, setTargetPitch] = useState<string>('0.0');
  const [targetYaw, setTargetYaw] = useState<string>('0.0');
  const [calculatedAngles, setCalculatedAngles] = useState<Record<string, number> | null>(null);
  const [isCalculating, setIsCalculating] = useState(false);
  const [calculationError, setCalculationError] = useState<string | null>(null);
  
  // Yol Planlama state'leri
  const [startX, setStartX] = useState<string>('0.5');
  const [startY, setStartY] = useState<string>('0.0');
  const [startZ, setStartZ] = useState<string>('0.8');
  const [endX, setEndX] = useState<string>('0.7');
  const [endY, setEndY] = useState<string>('0.3');
  const [endZ, setEndZ] = useState<string>('0.8');
  const [pathPoints, setPathPoints] = useState<PathPoint[]>([]);
  const [isPlanningPath, setIsPlanningPath] = useState(false);
  const [pathError, setPathError] = useState<string | null>(null);
  const [jsonFile, setJsonFile] = useState<File | null>(null);
  const [jsonWaypoints, setJsonWaypoints] = useState<PathPoint[]>([]);
  
  // Trajectory optimizasyon ayarları
  const [useOptimization, setUseOptimization] = useState(true);
  const [useMinimumJerk, setUseMinimumJerk] = useState(true);
  const [maxVelocity, setMaxVelocity] = useState<string>('1.0');
  const [maxAcceleration, setMaxAcceleration] = useState<string>('0.5');
  const [trajectoryDuration, setTrajectoryDuration] = useState<string>('5.0');
  const [smoothingEnabled, setSmoothingEnabled] = useState(true);
  const [smoothingWindow, setSmoothingWindow] = useState<string>('5');
  
  const { pyodide, isReady, runPython, getPythonVariable } = usePyodide();
  const { 
    robot,
    joints,
    robotPosition,
    robotRotation,
    animationSequence,
    isAnimating,
    currentAnimationStep,
    setAnimationSequence,
    setIsAnimating,
    setCurrentAnimationStep,
    updateJointValue,
    setPathPoints: setStorePathPoints,
    setVisualizationPathPoints,
    setWaypoints: setStoreWaypoints,
    exportAnimationToJSON,
    importAnimationFromFile,
    loadAnimation,
    canvasRef,
    robotMode,
    manualRobotDefinition
  } = useURDFStore();
  
  const [showSaveDialog, setShowSaveDialog] = useState(false);
  const [animationName, setAnimationName] = useState('');
  const [animationDescription, setAnimationDescription] = useState('');
  
  const videoRecorder = useVideoRecorder(canvasRef);

  // Ters kinematik hesaplama
  const calculateInverseKinematics = useCallback(async () => {
    setIsCalculating(true);
    setCalculationError(null);
    setCalculatedAngles(null);

    try {
      const x = parseFloat(targetX);
      const y = parseFloat(targetY);
      const z = parseFloat(targetZ);
      const roll = parseFloat(targetRoll) || 0;
      const pitch = parseFloat(targetPitch) || 0;
      const yaw = parseFloat(targetYaw) || 0;

      if (isNaN(x) || isNaN(y) || isNaN(z)) {
        throw new Error('Geçerli X, Y, Z koordinatları giriniz');
      }

      console.log('Hesaplama başlatılıyor:', { x, y, z, roll, pitch, yaw });

      // Manuel robot modunda manuel IK kullan
      if (robotMode === 'manual' && manualRobotDefinition) {
        const ikResult = computeManualInverseKinematics(
          manualRobotDefinition,
          { x, y, z },
          { roll, pitch, yaw }
        );

        if (!ikResult.isValid) {
          throw new Error(ikResult.error || 'IK hesaplanamadı');
        }

        setCalculatedAngles(ikResult.jointAngles);
        return;
      }

      // URDF modunda Pyodide ile IK hesaplama
      if (!isReady || !pyodide) {
        alert('Pyodide henüz yüklenmedi. Lütfen bekleyin...');
        return;
      }

      // KUKA KR210 için ters kinematik hesaplama scripti (numpy olmadan)
      const ikScript = `
import math

# KUKA KR210 DH Parametreleri (metre cinsinden)
d1 = 0.675  # Base height
d4 = 1.150  # Link 3-4 distance
d6 = 0.431  # End effector offset

# Link uzunlukları (basitleştirilmiş)
L1 = 0.35   # Link 2 uzunluğu (shoulder to elbow)
L2 = 0.8    # Link 3 uzunluğu (elbow to wrist)

# KUKA KR210 için ters kinematik hesaplama
def inverse_kinematics_kr210(x, y, z, roll=0, pitch=0, yaw=0):
    """
    KUKA KR210 ters kinematik hesaplama
    x, y, z: End effector pozisyonu (metre)
    roll, pitch, yaw: End effector orientasyonu (radyan)
    """
    # End effector orientasyon matrisi (basitleştirilmiş)
    # Wrist pozisyonunu hesapla (d6 offset'i çıkar)
    cos_yaw = math.cos(yaw)
    sin_yaw = math.sin(yaw)
    cos_pitch = math.cos(pitch)
    sin_pitch = math.sin(pitch)
    cos_roll = math.cos(roll)
    sin_roll = math.sin(roll)
    
    # End effector'ın z yönü (wrist'e göre)
    wrist_offset_x = d6 * (cos_yaw * sin_pitch * cos_roll + sin_yaw * sin_roll)
    wrist_offset_y = d6 * (sin_yaw * sin_pitch * cos_roll - cos_yaw * sin_roll)
    wrist_offset_z = d6 * cos_pitch * cos_roll
    
    # Wrist pozisyonu
    wrist_x = x - wrist_offset_x
    wrist_y = y - wrist_offset_y
    wrist_z = z - wrist_offset_z
    
    # Joint 1: Base rotasyonu
    theta1 = math.atan2(wrist_y, wrist_x)
    
    # Wrist pozisyonunu base frame'de hesapla
    r = math.sqrt(wrist_x**2 + wrist_y**2)
    s = wrist_z - d1
    
    # Joint 3: Elbow açısı
    # Cosine law ile theta3 hesapla
    D = math.sqrt(r**2 + s**2)
    if D > (L1 + L2) or D < abs(L2 - L1):
        raise ValueError("Hedef pozisyon ulaşılamaz! Mesafe: " + str(D) + " m")
    
    cos_theta3 = (L1**2 + L2**2 - D**2) / (2 * L1 * L2)
    cos_theta3 = max(-1.0, min(1.0, cos_theta3))  # Clamp to [-1, 1]
    theta3 = math.acos(cos_theta3) - math.pi  # Elbow down configuration
    
    # Joint 2: Shoulder açısı
    alpha = math.atan2(s, r)
    sin_theta3 = math.sin(theta3)
    cos_theta3_val = math.cos(theta3)
    beta = math.atan2(L2 * sin_theta3, L1 + L2 * cos_theta3_val)
    theta2 = alpha - beta
    
    # Joint 4, 5, 6: Wrist açıları (basitleştirilmiş)
    # Wrist frame'i hesapla
    theta4 = roll
    theta5 = pitch + math.pi/2
    theta6 = yaw - theta1
    
    # Joint limitlerini kontrol et ve sınırla
    joint_limits = {
        'joint_1': (-3.23, 3.23),
        'joint_2': (-0.79, 1.48),
        'joint_3': (-3.67, 1.13),
        'joint_4': (-6.11, 6.11),
        'joint_5': (-2.18, 2.18),
        'joint_6': (-6.11, 6.11)
    }
    
    angles = {
        'joint_1': max(joint_limits['joint_1'][0], min(joint_limits['joint_1'][1], theta1)),
        'joint_2': max(joint_limits['joint_2'][0], min(joint_limits['joint_2'][1], theta2)),
        'joint_3': max(joint_limits['joint_3'][0], min(joint_limits['joint_3'][1], theta3)),
        'joint_4': max(joint_limits['joint_4'][0], min(joint_limits['joint_4'][1], theta4)),
        'joint_5': max(joint_limits['joint_5'][0], min(joint_limits['joint_5'][1], theta5)),
        'joint_6': max(joint_limits['joint_6'][0], min(joint_limits['joint_6'][1], theta6))
    }
    
    return angles

# Hesaplamayı yap
try:
    target_x = ${x}
    target_y = ${y}
    target_z = ${z}
    target_roll = ${roll}
    target_pitch = ${pitch}
    target_yaw = ${yaw}
    
    result = inverse_kinematics_kr210(target_x, target_y, target_z, target_roll, target_pitch, target_yaw)
    
    # Dict'i JSON string'e çevir (Pyodide için)
    import json
    ik_result_json = json.dumps(result)
    ik_result = result
    ik_success = True
except Exception as e:
    ik_error = str(e)
    ik_success = False
    ik_result = None
      `;

      await runPython(ikScript);

      const success = getPythonVariable('ik_success');
      console.log('Hesaplama sonucu:', success);
      
      if (success) {
        const jsonStr = getPythonVariable('ik_result_json');
        console.log('JSON string:', jsonStr);
        
        let angles: Record<string, number> = {};
        
        if (jsonStr) {
          try {
            angles = JSON.parse(jsonStr);
            console.log('JSON parse başarılı:', angles);
          } catch (jsonError) {
            console.error('JSON parse hatası:', jsonError);
            const result = getPythonVariable('ik_result');
            if (result && typeof result === 'object') {
              if (result.toJs && typeof result.toJs === 'function') {
                angles = result.toJs();
              } else {
                const keys = Object.keys(result);
                for (const key of keys) {
                  angles[key] = result[key];
                }
              }
            }
          }
        } else {
          const result = getPythonVariable('ik_result');
          console.log('Raw result:', result);
          
          if (result) {
            if (result.toJs && typeof result.toJs === 'function') {
              angles = result.toJs();
            } else if (typeof result === 'object') {
              angles = { ...result };
            }
          }
        }
        
        console.log('Final angles:', angles);
        
        if (!angles || Object.keys(angles).length === 0) {
          throw new Error('Açılar hesaplanamadı. Sonuç boş veya geçersiz.');
        }
        
        setCalculatedAngles(angles);
      } else {
        const error = getPythonVariable('ik_error');
        const errorMsg = error || 'Ters kinematik hesaplama başarısız';
        console.error('Hesaplama hatası:', errorMsg);
        setCalculationError(errorMsg);
      }
    } catch (error) {
      console.error('Hesaplama exception:', error);
      setCalculationError(error instanceof Error ? error.message : 'Bilinmeyen hata');
    } finally {
      setIsCalculating(false);
    }
  }, [isReady, pyodide, targetX, targetY, targetZ, targetRoll, targetPitch, targetYaw, runPython, getPythonVariable, robotMode, manualRobotDefinition]);

  // Robotu hesaplanan pozisyona gönder
  const moveToPosition = useCallback(() => {
    if (!calculatedAngles || Object.keys(calculatedAngles).length === 0) {
      alert('Önce ters kinematik hesaplaması yapın!');
      return;
    }

    console.log('Robot hareket ettiriliyor:', calculatedAngles);

    setIsAnimating(false);
    setCurrentAnimationStep(0);

    Object.entries(calculatedAngles).forEach(([jointName, angle]) => {
      console.log(`Joint ${jointName} -> ${angle} rad (${(angle * 180 / Math.PI).toFixed(2)}°)`);
      updateJointValue(jointName, angle);
    });

    const animationSteps = [
      {
        step: 1,
        jointAngles: { ...calculatedAngles },
        description: 'Hedef pozisyona git',
      },
    ];

    setAnimationSequence(animationSteps);
    
    setTimeout(() => {
      setCurrentAnimationStep(0);
      setIsAnimating(true);
    }, 200);
  }, [calculatedAngles, setAnimationSequence, setCurrentAnimationStep, setIsAnimating, updateJointValue]);

  // JSON dosyasından waypoint'leri yükle
  const loadJsonWaypoints = useCallback(async (file: File) => {
    try {
      const text = await file.text();
      const jsonData = JSON.parse(text);
      
      // JSON formatını kontrol et: array veya {waypoints: [...]}
      let waypoints: PathPoint[] = [];
      
      if (Array.isArray(jsonData)) {
        // Direkt array
        waypoints = jsonData.map((point: any) => ({
          x: parseFloat(point.x) || 0,
          y: parseFloat(point.y) || 0,
          z: parseFloat(point.z) || 0,
          roll: point.roll ? parseFloat(point.roll) : undefined,
          pitch: point.pitch ? parseFloat(point.pitch) : undefined,
          yaw: point.yaw ? parseFloat(point.yaw) : undefined,
        }));
      } else if (jsonData.waypoints && Array.isArray(jsonData.waypoints)) {
        // {waypoints: [...]} formatı
        waypoints = jsonData.waypoints.map((point: any) => ({
          x: parseFloat(point.x) || 0,
          y: parseFloat(point.y) || 0,
          z: parseFloat(point.z) || 0,
          roll: point.roll ? parseFloat(point.roll) : undefined,
          pitch: point.pitch ? parseFloat(point.pitch) : undefined,
          yaw: point.yaw ? parseFloat(point.yaw) : undefined,
        }));
      } else {
        throw new Error('Geçersiz JSON formatı. Array veya {waypoints: [...]} formatında olmalı.');
      }
      
      if (waypoints.length < 2) {
        throw new Error('En az 2 waypoint gerekli');
      }
      
      setJsonWaypoints(waypoints);
      setJsonFile(file);
      console.log('JSON waypoint\'leri yüklendi:', waypoints.length, 'nokta');
    } catch (error) {
      console.error('JSON yükleme hatası:', error);
      alert(error instanceof Error ? error.message : 'JSON dosyası yüklenirken hata oluştu');
    }
  }, []);

  // JSON WAYPOINT'LERİNDEN YOL OLUŞTUR - SIFIRDAN YENİDEN YAZILDI
  // JSON waypoint'leri ROS koordinatlarında kabul edilir
  const planPathFromJson = useCallback(async () => {
    if (jsonWaypoints.length < 2) {
      alert('Önce JSON dosyası yükleyin!');
      return;
    }

    if (!isReady || !pyodide) {
      alert('Pyodide henüz yüklenmedi. Lütfen bekleyin...');
      return;
    }

    setIsPlanningPath(true);
    setPathError(null);
    setPathPoints([]);
    setStoreWaypoints([]);
    setVisualizationPathPoints([]);

    try {
      // JSON waypoint'leri ROS koordinatlarında kabul edilir
      const rosWaypoints = jsonWaypoints.map((wp) => ({
        x: wp.x,
        y: wp.y,
        z: wp.z,
      }));

      console.log('JSON waypoint\'lerinden yol oluşturuluyor...', rosWaypoints.length, 'waypoint');

      const pathPlanningScript = `
import math

def cubic_spline_path(start, end, num_points=50):
    points = []
    for i in range(num_points):
        t = i / (num_points - 1)
        t2 = t * t
        t3 = t2 * t
        h1 = 2*t3 - 3*t2 + 1
        h2 = -2*t3 + 3*t2
        h3 = t3 - 2*t2 + t
        h4 = t3 - t2
        v0 = (end[0] - start[0], end[1] - start[1], end[2] - start[2])
        v1 = (end[0] - start[0], end[1] - start[1], end[2] - start[2])
        x = h1 * start[0] + h2 * end[0] + h3 * v0[0] + h4 * v1[0]
        y = h1 * start[1] + h2 * end[1] + h3 * v0[1] + h4 * v1[1]
        z = h1 * start[2] + h2 * end[2] + h3 * v0[2] + h4 * v1[2]
        points.append({'x': x, 'y': y, 'z': z})
    return points

try:
    waypoints = ${JSON.stringify(rosWaypoints.map(w => [w.x, w.y, w.z]))}
    all_path_points = []
    
    for i in range(len(waypoints) - 1):
        start_point = waypoints[i]
        end_point = waypoints[i + 1]
        num_points = 50
        segment_points = cubic_spline_path(start_point, end_point, num_points)
        if i < len(waypoints) - 2:
            all_path_points.extend(segment_points[:-1])
        else:
            all_path_points.extend(segment_points)
    
    import json
    path_json = json.dumps(all_path_points)
    path_success = True
except Exception as e:
    path_error = str(e)
    path_success = False
    path_json = "[]"
      `;

      await runPython(pathPlanningScript);
      const success = getPythonVariable('path_success');
      
      if (!success) {
        const error = getPythonVariable('path_error');
        throw new Error(error || 'Yol planlama başarısız');
      }

      const jsonStr = getPythonVariable('path_json');
      if (!jsonStr) {
        throw new Error('Yol planlama başarısız - sonuç alınamadı');
      }

      const pythonPoints = JSON.parse(jsonStr) as Array<{x: number, y: number, z: number}>;
      
      // ROS koordinatlarını sakla
      const rosPathPoints: PathPoint[] = pythonPoints.map((p) => ({
        x: p.x,
        y: p.y,
        z: p.z,
        rosX: p.x,
        rosY: p.y,
        rosZ: p.z,
      }));

      setPathPoints(rosPathPoints);

      // Three.js koordinatlarına dönüştür
      const threeJSPathPoints = rosPathPoints.map((rosPoint) => {
        const threeJS = rosToThreeJS({ x: rosPoint.x, y: rosPoint.y, z: rosPoint.z });
        return {
          ...threeJS,
          roll: rosPoint.roll,
          pitch: rosPoint.pitch,
          yaw: rosPoint.yaw,
          rosX: rosPoint.x,
          rosY: rosPoint.y,
          rosZ: rosPoint.z,
        };
      });
      setVisualizationPathPoints(threeJSPathPoints);

      // Waypoint'leri kaydet (Three.js koordinatlarında)
      const waypoints = rosWaypoints.map((rosWP) => {
        const threeJS = rosToThreeJS(rosWP);
        return {
          ...threeJS,
          rosX: rosWP.x,
          rosY: rosWP.y,
          rosZ: rosWP.z,
        };
      });
      setStoreWaypoints(waypoints);

      console.log('JSON waypoint\'lerinden yol oluşturuldu:', rosPathPoints.length, 'nokta');
    } catch (error) {
      console.error('Yol planlama hatası:', error);
      setPathError(error instanceof Error ? error.message : 'Bilinmeyen hata');
    } finally {
      setIsPlanningPath(false);
    }
  }, [jsonWaypoints, isReady, pyodide, runPython, getPythonVariable, setVisualizationPathPoints, setStoreWaypoints]);

  // YOL PLANLAMA - ROBOTUN SON EKSENİNE GÖRE (END-EFFECTOR = 0,0,0)
  // Tüm koordinatlar end-effector'a göre relative olarak hesaplanıyor
  // Başlangıç her zaman (0,0,0) - end-effector'ın mevcut pozisyonu
  // Bitiş end-effector'a göre relative koordinatlar
  const planPath = useCallback(async () => {
    setIsPlanningPath(true);
    setPathError(null);
    setPathPoints([]);
    setStoreWaypoints([]);
    setVisualizationPathPoints([]);

    try {
      // Robotun mevcut end-effector pozisyonunu al (ROS koordinatlarında)
      let currentEndEffectorROS: ROSPoint = { x: 0, y: 0, z: 0 };
      
      if (robot) {
        // Robotun son eksenine (end-effector) göre konum belirle
        let endEffectorLinkName = Object.keys(robot.links).find(name => 
          name.toLowerCase() === 'link_6'
        ) || Object.keys(robot.links).find(name => 
          name.toLowerCase().includes('gripper')
        ) || Object.keys(robot.links)[Object.keys(robot.links).length - 1];
        
        if (endEffectorLinkName && robot.links[endEffectorLinkName]) {
          const link = robot.links[endEffectorLinkName];
          link.updateMatrixWorld(true);
          const worldPos = new THREE.Vector3();
          link.getWorldPosition(worldPos);
          
          // Robot'un transform'unu geri al
          const robotTransform = new THREE.Matrix4();
          robotTransform.makeRotationFromEuler(
            new THREE.Euler(robotRotation.x, robotRotation.y, robotRotation.z)
          );
          robotTransform.setPosition(
            new THREE.Vector3(robotPosition.x, robotPosition.y, robotPosition.z)
          );
          
          // World pozisyonunu robot'un URDF local space'ine çevir
          const inverseTransform = new THREE.Matrix4();
          inverseTransform.copy(robotTransform).invert();
          const urdfLocalPos = new THREE.Vector3();
          urdfLocalPos.copy(worldPos);
          urdfLocalPos.applyMatrix4(inverseTransform);
          
          // URDF local pozisyonu ROS koordinatlarında
          currentEndEffectorROS = {
            x: urdfLocalPos.x,
            y: urdfLocalPos.y,
            z: urdfLocalPos.z,
          };
        }
      } else {
        // Fallback: Forward kinematics kullan
        const jointAngles: Record<string, number> = {};
        joints.forEach((joint) => {
          jointAngles[joint.name] = joint.value;
        });
        
        if (robotMode === 'manual' && manualRobotDefinition) {
          const fkResult = computeManualForwardKinematics(manualRobotDefinition, jointAngles);
          currentEndEffectorROS = fkResult.endEffectorPosition;
        } else {
          const fkResult = computeForwardKinematics(joints, jointAngles);
          currentEndEffectorROS = fkResult.endEffectorPosition;
        }
      }

      // Kullanıcı girişlerini parse et (end-effector'a göre relative koordinatlar)
      // Başlangıç her zaman (0,0,0) - end-effector'ın mevcut pozisyonu
      const relativeStartROS: ROSPoint = {
        x: parseFloat(startX) || 0,
        y: parseFloat(startY) || 0,
        z: parseFloat(startZ) || 0,
      };
      const relativeEndROS: ROSPoint = {
        x: parseFloat(endX),
        y: parseFloat(endY),
        z: parseFloat(endZ),
      };

      if (isNaN(relativeEndROS.x) || isNaN(relativeEndROS.y) || isNaN(relativeEndROS.z)) {
        throw new Error('Geçerli bitiş koordinatları giriniz');
      }

      // Absolute koordinatları hesapla (end-effector pozisyonuna relative koordinatları ekle)
      const absoluteStartROS: ROSPoint = {
        x: currentEndEffectorROS.x + relativeStartROS.x,
        y: currentEndEffectorROS.y + relativeStartROS.y,
        z: currentEndEffectorROS.z + relativeStartROS.z,
      };
      const absoluteEndROS: ROSPoint = {
        x: currentEndEffectorROS.x + relativeEndROS.x,
        y: currentEndEffectorROS.y + relativeEndROS.y,
        z: currentEndEffectorROS.z + relativeEndROS.z,
      };

      console.log('Yol planlama başlatılıyor (end-effector bazlı):');
      console.log('  Mevcut end-effector pozisyonu (ROS):', currentEndEffectorROS);
      console.log('  Başlangıç (relative):', relativeStartROS, '-> Absolute:', absoluteStartROS);
      console.log('  Bitiş (relative):', relativeEndROS, '-> Absolute:', absoluteEndROS);

      let rosPathPoints: PathPoint[] = [];

      if (useOptimization && useMinimumJerk) {
        // Minimum Jerk Trajectory kullan (ROS koordinatlarında)
        const options: TrajectoryOptions = {
          maxVelocity: parseFloat(maxVelocity) || 1.0,
          maxAcceleration: parseFloat(maxAcceleration) || 0.5,
          duration: parseFloat(trajectoryDuration) || 5.0,
          useMinimumJerk: true,
        };

        const trajectoryPoints = generateOptimizedTrajectory(
          { x: absoluteStartROS.x, y: absoluteStartROS.y, z: absoluteStartROS.z },
          { x: absoluteEndROS.x, y: absoluteEndROS.y, z: absoluteEndROS.z },
          options
        );

        // ROS koordinatlarını sakla
        rosPathPoints = trajectoryPoints.map((tp) => ({
          x: tp.x,
          y: tp.y,
          z: tp.z,
          roll: tp.roll,
          pitch: tp.pitch,
          yaw: tp.yaw,
          rosX: tp.x,
          rosY: tp.y,
          rosZ: tp.z,
        }));

        // Smoothing uygula (eğer etkinse)
        if (smoothingEnabled) {
          rosPathPoints = smoothPath(rosPathPoints, parseInt(smoothingWindow) || 5);
        }
      } else {
        // Python ile kubik spline (fallback)
        if (!isReady || !pyodide) {
          throw new Error('Pyodide henüz yüklenmedi. Lütfen bekleyin...');
        }

        const pathPlanningScript = `
import math

def cubic_spline_path(start, end, num_points=100):
    points = []
    for i in range(num_points):
        t = i / (num_points - 1)
        t2 = t * t
        t3 = t2 * t
        h1 = 2*t3 - 3*t2 + 1
        h2 = -2*t3 + 3*t2
        h3 = t3 - 2*t2 + t
        h4 = t3 - t2
        v0 = (end[0] - start[0], end[1] - start[1], end[2] - start[2])
        v1 = (end[0] - start[0], end[1] - start[1], end[2] - start[2])
        x = h1 * start[0] + h2 * end[0] + h3 * v0[0] + h4 * v1[0]
        y = h1 * start[1] + h2 * end[1] + h3 * v0[1] + h4 * v1[1]
        z = h1 * start[2] + h2 * end[2] + h3 * v0[2] + h4 * v1[2]
        points.append({'x': x, 'y': y, 'z': z})
    return points

try:
    start_point = (${absoluteStartROS.x}, ${absoluteStartROS.y}, ${absoluteStartROS.z})
    end_point = (${absoluteEndROS.x}, ${absoluteEndROS.y}, ${absoluteEndROS.z})
    path = cubic_spline_path(start_point, end_point, 100)
    import json
    path_json = json.dumps(path)
    path_success = True
except Exception as e:
    path_error = str(e)
    path_success = False
    path_json = "[]"
        `;

        await runPython(pathPlanningScript);
        const success = getPythonVariable('path_success');
        
        if (!success) {
          const error = getPythonVariable('path_error');
          throw new Error(error || 'Yol planlama başarısız');
        }

        const jsonStr = getPythonVariable('path_json');
        if (!jsonStr) {
          throw new Error('Yol planlama başarısız - sonuç alınamadı');
        }

        const pythonPoints = JSON.parse(jsonStr) as Array<{x: number, y: number, z: number}>;
        rosPathPoints = pythonPoints.map((p) => ({
          x: p.x,
          y: p.y,
          z: p.z,
          rosX: p.x,
          rosY: p.y,
          rosZ: p.z,
        }));
      }

      if (rosPathPoints.length === 0) {
        throw new Error('Yol planlama başarısız - nokta oluşturulamadı');
      }

      // ROS koordinatlarını sakla (IK hesaplaması için)
      setPathPoints(rosPathPoints);

      // Three.js koordinatlarına dönüştür (görselleştirme için)
      const threeJSPathPoints = rosPathPoints.map((rosPoint) => {
        const threeJS = rosToThreeJS({ x: rosPoint.rosX ?? rosPoint.x, y: rosPoint.rosY ?? rosPoint.y, z: rosPoint.rosZ ?? rosPoint.z });
        return {
          ...threeJS,
          roll: rosPoint.roll,
          pitch: rosPoint.pitch,
          yaw: rosPoint.yaw,
          rosX: rosPoint.rosX ?? rosPoint.x,
          rosY: rosPoint.rosY ?? rosPoint.y,
          rosZ: rosPoint.rosZ ?? rosPoint.z,
        };
      });
      setVisualizationPathPoints(threeJSPathPoints);

      // Waypoint'leri kaydet (Three.js koordinatlarında)
      // Yolun ilk ve son noktalarını kullan (görselleştirme ile uyumlu olması için)
      const firstPoint = threeJSPathPoints[0];
      const lastPoint = threeJSPathPoints[threeJSPathPoints.length - 1];
      const waypoints = [
        {
          x: firstPoint.x,
          y: firstPoint.y,
          z: firstPoint.z,
          rosX: absoluteStartROS.x,
          rosY: absoluteStartROS.y,
          rosZ: absoluteStartROS.z,
        },
        {
          x: lastPoint.x,
          y: lastPoint.y,
          z: lastPoint.z,
          rosX: absoluteEndROS.x,
          rosY: absoluteEndROS.y,
          rosZ: absoluteEndROS.z,
        },
      ];
      setStoreWaypoints(waypoints);

      console.log('Yol planlandı:', rosPathPoints.length, 'nokta');
      console.log('Başlangıç (relative):', relativeStartROS, '-> Absolute (ROS):', absoluteStartROS);
      console.log('Bitiş (relative):', relativeEndROS, '-> Absolute (ROS):', absoluteEndROS);
    } catch (error) {
      console.error('Yol planlama hatası:', error);
      setPathError(error instanceof Error ? error.message : 'Bilinmeyen hata');
    } finally {
      setIsPlanningPath(false);
    }
  }, [
    isReady,
    pyodide,
    startX,
    startY,
    startZ,
    endX,
    endY,
    endZ,
    useOptimization,
    useMinimumJerk,
    maxVelocity,
    maxAcceleration,
    trajectoryDuration,
    smoothingEnabled,
    smoothingWindow,
    runPython,
    getPythonVariable,
    setVisualizationPathPoints,
    setStoreWaypoints,
  ]);

  // YOL ÜZERİNDE HAREKET ETTİR - SIFIRDAN YENİDEN YAZILDI
  // Tüm IK hesaplamaları ROS koordinatlarında yapılıyor
  const executePath = useCallback(async () => {
    if (pathPoints.length === 0) {
      alert('Önce yol planlaması yapın!');
      return;
    }

    if (!isReady || !pyodide) {
      alert('Pyodide henüz yüklenmedi. Lütfen bekleyin...');
      return;
    }

    setIsAnimating(false);
    setCurrentAnimationStep(0);

    console.log('Yol üzerinde hareket başlatılıyor...', pathPoints.length, 'nokta');

    const animationSteps: Array<{ step: number; jointAngles: Record<string, number>; description?: string }> = [];

    // Her nokta için IK hesapla (ROS koordinatlarında)
    for (let i = 0; i < pathPoints.length; i++) {
      const point = pathPoints[i];
      
      // ROS koordinatlarını al (rosX, rosY, rosZ varsa kullan, yoksa x, y, z kullan)
      const rosX = point.rosX !== undefined ? point.rosX : point.x;
      const rosY = point.rosY !== undefined ? point.rosY : point.y;
      const rosZ = point.rosZ !== undefined ? point.rosZ : point.z;
      const roll = point.roll || 0;
      const pitch = point.pitch || 0;
      const yaw = point.yaw || 0;

      try {
        const ikScript = `
import math

d1 = 0.675
d4 = 1.150
d6 = 0.431
L1 = 0.35
L2 = 0.8

def inverse_kinematics_kr210(x, y, z, roll=0, pitch=0, yaw=0):
    cos_yaw = math.cos(yaw)
    sin_yaw = math.sin(yaw)
    cos_pitch = math.cos(pitch)
    sin_pitch = math.sin(pitch)
    cos_roll = math.cos(roll)
    sin_roll = math.sin(roll)
    
    wrist_offset_x = d6 * (cos_yaw * sin_pitch * cos_roll + sin_yaw * sin_roll)
    wrist_offset_y = d6 * (sin_yaw * sin_pitch * cos_roll - cos_yaw * sin_roll)
    wrist_offset_z = d6 * cos_pitch * cos_roll
    
    wrist_x = x - wrist_offset_x
    wrist_y = y - wrist_offset_y
    wrist_z = z - wrist_offset_z
    
    theta1 = math.atan2(wrist_y, wrist_x)
    r = math.sqrt(wrist_x**2 + wrist_y**2)
    s = wrist_z - d1
    
    D = math.sqrt(r**2 + s**2)
    if D > (L1 + L2) or D < abs(L2 - L1):
        return None
    
    cos_theta3 = (L1**2 + L2**2 - D**2) / (2 * L1 * L2)
    cos_theta3 = max(-1.0, min(1.0, cos_theta3))
    theta3 = math.acos(cos_theta3) - math.pi
    
    alpha = math.atan2(s, r)
    sin_theta3 = math.sin(theta3)
    cos_theta3_val = math.cos(theta3)
    beta = math.atan2(L2 * sin_theta3, L1 + L2 * cos_theta3_val)
    theta2 = alpha - beta
    
    theta4 = roll
    theta5 = pitch + math.pi/2
    theta6 = yaw - theta1
    
    joint_limits = {
        'joint_1': (-3.23, 3.23),
        'joint_2': (-0.79, 1.48),
        'joint_3': (-3.67, 1.13),
        'joint_4': (-6.11, 6.11),
        'joint_5': (-2.18, 2.18),
        'joint_6': (-6.11, 6.11)
    }
    
    angles = {
        'joint_1': max(joint_limits['joint_1'][0], min(joint_limits['joint_1'][1], theta1)),
        'joint_2': max(joint_limits['joint_2'][0], min(joint_limits['joint_2'][1], theta2)),
        'joint_3': max(joint_limits['joint_3'][0], min(joint_limits['joint_3'][1], theta3)),
        'joint_4': max(joint_limits['joint_4'][0], min(joint_limits['joint_4'][1], theta4)),
        'joint_5': max(joint_limits['joint_5'][0], min(joint_limits['joint_5'][1], theta5)),
        'joint_6': max(joint_limits['joint_6'][0], min(joint_limits['joint_6'][1], theta6))
    }
    
    return angles

try:
    result = inverse_kinematics_kr210(${rosX}, ${rosY}, ${rosZ}, ${roll}, ${pitch}, ${yaw})
    if result:
        import json
        ik_result_json = json.dumps(result)
        ik_success = True
    else:
        ik_success = False
        ik_result_json = "{}"
except Exception as e:
    ik_error = str(e)
    ik_success = False
    ik_result_json = "{}"
        `;

        await runPython(ikScript);
        const success = getPythonVariable('ik_success');
        
        if (success) {
          const jsonStr = getPythonVariable('ik_result_json');
          if (jsonStr) {
            const angles = JSON.parse(jsonStr) as Record<string, number>;
            animationSteps.push({
              step: i + 1,
              jointAngles: angles,
              description: `Nokta ${i + 1}/${pathPoints.length}`,
            });
          }
        } else {
          console.warn(`Nokta ${i + 1} için IK hesaplanamadı (ROS: ${rosX}, ${rosY}, ${rosZ})`);
        }
      } catch (error) {
        console.warn(`Nokta ${i + 1} için IK hesaplama hatası:`, error);
      }
    }

    if (animationSteps.length === 0) {
      alert('Yol üzerindeki hiçbir nokta için IK hesaplanamadı!');
      return;
    }

    console.log('Animasyon sequence oluşturuldu:', animationSteps.length, 'adım');
    setAnimationSequence(animationSteps);
    setCurrentAnimationStep(0);
    
    // İlk pozisyonu hemen uygula
    if (animationSteps.length > 0) {
      const firstStep = animationSteps[0];
      Object.entries(firstStep.jointAngles).forEach(([jointName, angle]) => {
        updateJointValue(jointName, angle);
      });
    }
    
    // Animasyonu başlat
    setTimeout(() => {
      console.log('Animasyon başlatılıyor...');
      setIsAnimating(true);
    }, 300);
  }, [pathPoints, isReady, pyodide, runPython, getPythonVariable, setAnimationSequence, setIsAnimating, setCurrentAnimationStep, updateJointValue]);

  // Video player kontrolleri
  const handlePlayPause = useCallback(() => {
    setIsAnimating(!isAnimating);
  }, [isAnimating, setIsAnimating]);

  const handleRestart = useCallback(() => {
    setIsAnimating(false);
    setCurrentAnimationStep(0);
    if (animationSequence.length > 0) {
      const firstStep = animationSequence[0];
      Object.entries(firstStep.jointAngles).forEach(([jointName, angle]) => {
        updateJointValue(jointName, angle);
      });
    }
  }, [animationSequence, setIsAnimating, setCurrentAnimationStep, updateJointValue]);

  const handlePreviousStep = useCallback(() => {
    if (currentAnimationStep > 0) {
      const newStep = currentAnimationStep - 1;
      setCurrentAnimationStep(newStep);
      const step = animationSequence[newStep];
      if (step) {
        Object.entries(step.jointAngles).forEach(([jointName, angle]) => {
          updateJointValue(jointName, angle);
        });
      }
    }
  }, [currentAnimationStep, animationSequence, setCurrentAnimationStep, updateJointValue]);

  const handleNextStep = useCallback(() => {
    if (currentAnimationStep < animationSequence.length - 1) {
      const newStep = currentAnimationStep + 1;
      setCurrentAnimationStep(newStep);
      const step = animationSequence[newStep];
      if (step) {
        Object.entries(step.jointAngles).forEach(([jointName, angle]) => {
          updateJointValue(jointName, angle);
        });
      }
    }
  }, [currentAnimationStep, animationSequence, setCurrentAnimationStep, updateJointValue]);

  const handleSeek = useCallback((step: number) => {
    setCurrentAnimationStep(step);
    setIsAnimating(false);
    const stepData = animationSequence[step];
    if (stepData) {
      Object.entries(stepData.jointAngles).forEach(([jointName, angle]) => {
        updateJointValue(jointName, angle);
      });
    }
  }, [animationSequence, setCurrentAnimationStep, setIsAnimating, updateJointValue]);

  return (
    <div className="lab-panel">
      <h3>Robot Lab</h3>

      {/* Alt Sekmeler */}
      <div className="lab-tabs">
        <button
          className={`lab-tab ${activeTab === 'inverse' ? 'active' : ''}`}
          onClick={() => setActiveTab('inverse')}
        >
          Ters Kinematik
        </button>
        <button
          className={`lab-tab ${activeTab === 'path' ? 'active' : ''}`}
          onClick={() => setActiveTab('path')}
        >
          Yol Planlama
        </button>
      </div>

      {/* Ters Kinematik Sekmesi */}
      {activeTab === 'inverse' && (
        <div className="inverse-kinematics">
        <div className="quick-presets">
          <h4>Hızlı Örnekler</h4>
          <div className="preset-buttons">
            <button
              onClick={() => {
                setTargetX('0.7');
                setTargetY('0.3');
                setTargetZ('0.8');
                setTargetRoll('0.0');
                setTargetPitch('0.0');
                setTargetYaw('0.0');
              }}
              className="preset-btn"
            >
              Örnek 1: Ön-Sağ-Yukarı (0.7, 0.3, 0.8)
            </button>
            <button
              onClick={() => {
                setTargetX('0.5');
                setTargetY('0.0');
                setTargetZ('1.0');
                setTargetRoll('0.0');
                setTargetPitch('0.0');
                setTargetYaw('0.0');
              }}
              className="preset-btn"
            >
              Örnek 2: Ön-Orta-Yukarı (0.5, 0.0, 1.0)
            </button>
            <button
              onClick={() => {
                setTargetX('0.6');
                setTargetY('-0.3');
                setTargetZ('0.6');
                setTargetRoll('0.0');
                setTargetPitch('0.0');
                setTargetYaw('0.0');
              }}
              className="preset-btn"
            >
              Örnek 3: Ön-Sol-Orta (0.6, -0.3, 0.6)
            </button>
          </div>
        </div>
        
        <h4>Hedef Pozisyon</h4>
        
        <div className="coordinate-inputs">
          <div className="input-group">
            <label>X (m)</label>
            <input
              type="number"
              value={targetX}
              onChange={(e) => setTargetX(e.target.value)}
              step="0.01"
              placeholder="0.5"
            />
          </div>
          <div className="input-group">
            <label>Y (m)</label>
            <input
              type="number"
              value={targetY}
              onChange={(e) => setTargetY(e.target.value)}
              step="0.01"
              placeholder="0.0"
            />
          </div>
          <div className="input-group">
            <label>Z (m)</label>
            <input
              type="number"
              value={targetZ}
              onChange={(e) => setTargetZ(e.target.value)}
              step="0.01"
              placeholder="0.5"
            />
          </div>
        </div>

        <h4>Hedef Orientasyon (Opsiyonel)</h4>
        <div className="coordinate-inputs">
          <div className="input-group">
            <label>Roll (rad)</label>
            <input
              type="number"
              value={targetRoll}
              onChange={(e) => setTargetRoll(e.target.value)}
              step="0.01"
              placeholder="0.0"
            />
          </div>
          <div className="input-group">
            <label>Pitch (rad)</label>
            <input
              type="number"
              value={targetPitch}
              onChange={(e) => setTargetPitch(e.target.value)}
              step="0.01"
              placeholder="0.0"
            />
          </div>
          <div className="input-group">
            <label>Yaw (rad)</label>
            <input
              type="number"
              value={targetYaw}
              onChange={(e) => setTargetYaw(e.target.value)}
              step="0.01"
              placeholder="0.0"
            />
          </div>
        </div>

        <button
          onClick={calculateInverseKinematics}
          className="calculate-btn"
          disabled={isCalculating || !isReady}
        >
          {isCalculating ? 'Hesaplanıyor...' : isReady ? 'Hesapla' : 'Pyodide Yükleniyor...'}
        </button>

        {!isReady && (
          <div className="info-message">Pyodide yükleniyor, lütfen bekleyin...</div>
        )}

        {calculationError && (
          <div className="error-message">
            <strong>Hata:</strong> {calculationError}
          </div>
        )}

        {calculatedAngles && (
          <div className="calculation-result">
            <h4>Hesaplanan Joint Açıları</h4>
            <div className="angles-report">
              {Object.entries(calculatedAngles).map(([jointName, angle]) => {
                const angleDeg = (angle * 180) / Math.PI;
                return (
                  <div key={jointName} className="angle-item">
                    <span className="joint-name">{jointName}:</span>
                    <span className="angle-value">
                      {angle.toFixed(4)} rad ({angleDeg.toFixed(2)}°)
                    </span>
                  </div>
                );
              })}
            </div>
            <button onClick={moveToPosition} className="move-btn">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor">
                <path d="M12 2L2 7l10 5 10-5-10-5zM2 17l10 5 10-5M2 12l10 5 10-5" />
              </svg>
              Bu Pozisyona Git
            </button>
          </div>
        )}
      </div>
      )}

      {/* Yol Planlama Sekmesi */}
      {activeTab === 'path' && (
        <div className="path-planning">
          {/* JSON Dosyası Yükleme */}
          <div className="json-upload-section">
            <h4>JSON Waypoint Dosyası Yükle</h4>
            <div className="json-upload-area">
              {!jsonFile ? (
                <label className="json-upload-button">
                  <input
                    type="file"
                    accept=".json"
                    onChange={(e) => {
                      const file = e.target.files?.[0];
                      if (file) loadJsonWaypoints(file);
                    }}
                    style={{ display: 'none' }}
                  />
                  <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor">
                    <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"></path>
                    <polyline points="14 2 14 8 20 8"></polyline>
                    <line x1="16" y1="13" x2="8" y2="13"></line>
                    <line x1="16" y1="17" x2="8" y2="17"></line>
                  </svg>
                  JSON Dosyası Seç (.json)
                </label>
              ) : (
                <div className="json-file-info">
                  <span className="json-file-name">{jsonFile.name}</span>
                  <span className="json-waypoint-count">{jsonWaypoints.length} waypoint</span>
                  <button
                    onClick={() => {
                      setJsonFile(null);
                      setJsonWaypoints([]);
                      setPathPoints([]);
                      setStorePathPoints([]);
                      setStoreWaypoints([]);
                    }}
                    className="json-remove-btn"
                    title="Kaldır"
                  >
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor">
                      <path d="M18 6L6 18M6 6l12 12" />
                    </svg>
                  </button>
                </div>
              )}
            </div>
            {jsonWaypoints.length > 0 && (
              <button
                onClick={planPathFromJson}
                className="calculate-btn"
                disabled={isPlanningPath || !isReady}
              >
                {isPlanningPath ? 'Planlanıyor...' : isReady ? 'JSON Yolunu Oluştur' : 'Pyodide Yükleniyor...'}
              </button>
            )}
            {jsonWaypoints.length > 0 && (
              <div className="json-waypoints-preview">
                <h5>Waypoint'ler:</h5>
                <div className="waypoints-list">
                  {jsonWaypoints.map((wp, idx) => (
                    <div key={idx} className="waypoint-item">
                      <span className="waypoint-index">{idx + 1}</span>
                      <span className="waypoint-coords">
                        ({wp.x.toFixed(2)}, {wp.y.toFixed(2)}, {wp.z.toFixed(2)})
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>

          <div className="path-divider">
            <span>VEYA</span>
          </div>

          <div className="quick-presets">
            <h4>Hızlı Örnekler</h4>
            <div className="preset-buttons">
              <button
                onClick={() => {
                  setStartX('0.5');
                  setStartY('0.0');
                  setStartZ('0.8');
                  setEndX('0.7');
                  setEndY('0.3');
                  setEndZ('0.8');
                }}
                className="preset-btn"
              >
                Örnek 1: (0.5,0,0.8) → (0.7,0.3,0.8)
              </button>
              <button
                onClick={() => {
                  setStartX('0.5');
                  setStartY('0.0');
                  setStartZ('1.0');
                  setEndX('0.6');
                  setEndY('-0.2');
                  setEndZ('0.9');
                }}
                className="preset-btn"
              >
                Örnek 2: (0.5,0,1.0) → (0.6,-0.2,0.9)
              </button>
              <button
                onClick={() => {
                  setStartX('0.6');
                  setStartY('-0.3');
                  setStartZ('0.6');
                  setEndX('0.7');
                  setEndY('0.3');
                  setEndZ('0.8');
                }}
                className="preset-btn"
              >
                Örnek 3: (0.6,-0.3,0.6) → (0.7,0.3,0.8)
              </button>
            </div>
          </div>
          
          {/* Trajectory Optimizasyon Ayarları */}
          <div className="trajectory-optimization-section">
            <h4>Yol Optimizasyonu</h4>
            <label className="checkbox-label">
              <input
                type="checkbox"
                checked={useOptimization}
                onChange={(e) => setUseOptimization(e.target.checked)}
                disabled={isPlanningPath}
              />
              <span>Optimizasyon Kullan</span>
            </label>
            
            {useOptimization && (
              <div className="optimization-options">
                <label className="checkbox-label">
                  <input
                    type="checkbox"
                    checked={useMinimumJerk}
                    onChange={(e) => setUseMinimumJerk(e.target.checked)}
                    disabled={isPlanningPath}
                  />
                  <span>Minimum Jerk Trajectory</span>
                </label>
                
                <div className="trajectory-params">
                  <div className="param-group">
                    <label>Maksimum Hız (m/s)</label>
                    <input
                      type="number"
                      value={maxVelocity}
                      onChange={(e) => setMaxVelocity(e.target.value)}
                      step="0.1"
                      min="0.1"
                      max="10"
                      disabled={isPlanningPath}
                    />
                  </div>
                  
                  <div className="param-group">
                    <label>Maksimum İvme (m/s²)</label>
                    <input
                      type="number"
                      value={maxAcceleration}
                      onChange={(e) => setMaxAcceleration(e.target.value)}
                      step="0.1"
                      min="0.1"
                      max="5"
                      disabled={isPlanningPath}
                    />
                  </div>
                  
                  <div className="param-group">
                    <label>Süre (saniye)</label>
                    <input
                      type="number"
                      value={trajectoryDuration}
                      onChange={(e) => setTrajectoryDuration(e.target.value)}
                      step="0.5"
                      min="1"
                      max="30"
                      disabled={isPlanningPath}
                    />
                  </div>
                </div>
                
                <label className="checkbox-label">
                  <input
                    type="checkbox"
                    checked={smoothingEnabled}
                    onChange={(e) => setSmoothingEnabled(e.target.checked)}
                    disabled={isPlanningPath}
                  />
                  <span>Yol Yumuşatma</span>
                </label>
                
                {smoothingEnabled && (
                  <div className="param-group">
                    <label>Yumuşatma Penceresi</label>
                    <input
                      type="number"
                      value={smoothingWindow}
                      onChange={(e) => setSmoothingWindow(e.target.value)}
                      step="1"
                      min="3"
                      max="15"
                      disabled={isPlanningPath}
                    />
                  </div>
                )}
              </div>
            )}
          </div>
          
          <div className="start-position-section">
            <div className="start-position-header">
              <h4>Başlangıç Pozisyonu</h4>
              <button
                onClick={() => {
                  // Robotun mevcut end-effector pozisyonunu hesapla
                  // URDF modelinden gerçek end-effector pozisyonunu al
                  try {
                    let rosPos: ROSPoint;
                    
                    if (robot) {
                      // Robotun son eksenine (end-effector) göre konum belirle
                      // Önce link_6'yı bul (son eksen)
                      let endEffectorLinkName = Object.keys(robot.links).find(name => 
                        name.toLowerCase() === 'link_6'
                      );
                      
                      // link_6 yoksa gripper_link'i dene
                      if (!endEffectorLinkName) {
                        endEffectorLinkName = Object.keys(robot.links).find(name => 
                          name.toLowerCase().includes('gripper')
                        );
                      }
                      
                      // Hala yoksa son link'i kullan
                      if (!endEffectorLinkName) {
                        const linkNames = Object.keys(robot.links);
                        endEffectorLinkName = linkNames[linkNames.length - 1];
                      }
                      
                      if (endEffectorLinkName && robot.links[endEffectorLinkName]) {
                        // Link'in world pozisyonunu al (robot transform'u uygulanmış)
                        const link = robot.links[endEffectorLinkName];
                        link.updateMatrixWorld(true);
                        const worldPos = new THREE.Vector3();
                        link.getWorldPosition(worldPos);
                        
                        // Robot'un transform'unu geri al
                        // Robot transform group içinde: position=[0,0,0], rotation=[-90°, 0, 0]
                        const robotTransform = new THREE.Matrix4();
                        robotTransform.makeRotationFromEuler(
                          new THREE.Euler(robotRotation.x, robotRotation.y, robotRotation.z)
                        );
                        robotTransform.setPosition(
                          new THREE.Vector3(robotPosition.x, robotPosition.y, robotPosition.z)
                        );
                        
                        // World pozisyonunu robot'un URDF local space'ine çevir
                        const inverseTransform = new THREE.Matrix4();
                        inverseTransform.copy(robotTransform).invert();
                        const urdfLocalPos = new THREE.Vector3();
                        urdfLocalPos.copy(worldPos);
                        urdfLocalPos.applyMatrix4(inverseTransform);
                        
                        // URDF modeli ROS koordinatlarında tanımlı
                        // URDF local pozisyonu zaten ROS koordinatlarında
                        // Bu yüzden URDF local pozisyonunu direkt ROS koordinatları olarak kullan
                        rosPos = {
                          x: urdfLocalPos.x,   // URDF X -> ROS X
                          y: urdfLocalPos.y,   // URDF Y -> ROS Y
                          z: urdfLocalPos.z,   // URDF Z -> ROS Z
                        };
                        
                        console.log('Robotun son eksenine göre pozisyon (link:', endEffectorLinkName, '):');
                        console.log('  World (Three.js):', worldPos);
                        console.log('  URDF Local:', urdfLocalPos);
                        console.log('  ROS koordinatları:', rosPos);
                        console.log('  Robot transform:', { position: robotPosition, rotation: robotRotation });
                      } else {
                        // Fallback: Forward kinematics kullan
                        const jointAngles: Record<string, number> = {};
                        joints.forEach((joint) => {
                          jointAngles[joint.name] = joint.value;
                        });
                        const fkResult = computeForwardKinematics(joints, jointAngles);
                        rosPos = fkResult.endEffectorPosition;
                        console.log('Forward kinematics kullanıldı (ROS):', rosPos);
                      }
                    } else {
                      // Fallback: Forward kinematics kullan
                      const jointAngles: Record<string, number> = {};
                      joints.forEach((joint) => {
                        jointAngles[joint.name] = joint.value;
                      });
                      const fkResult = computeForwardKinematics(joints, jointAngles);
                      rosPos = fkResult.endEffectorPosition;
                      console.log('Forward kinematics kullanıldı (ROS):', rosPos);
                    }
                    
                    // ROS koordinatlarını set et
                    setStartX(rosPos.x.toFixed(3));
                    setStartY(rosPos.y.toFixed(3));
                    setStartZ(rosPos.z.toFixed(3));
                    
                    const threeJSPos = rosToThreeJS(rosPos);
                    console.log('Mevcut robot pozisyonu (ROS):', rosPos);
                    console.log('Three.js görselleştirme koordinatları:', threeJSPos);
                  } catch (error) {
                    console.error('Robot pozisyonu hesaplama hatası:', error);
                    alert('Robot pozisyonu hesaplanamadı: ' + (error instanceof Error ? error.message : 'Bilinmeyen hata'));
                  }
                }}
                className="use-current-position-btn"
                title="Robotun mevcut konumunu başlangıç olarak kullan"
                disabled={joints.length === 0}
              >
                <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor">
                  <path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm-2 15l-5-5 1.41-1.41L10 14.17l7.59-7.59L19 8l-9 9z"/>
                </svg>
                Mevcut Konumu Kullan
              </button>
            </div>
          <div className="coordinate-inputs">
            <div className="input-group">
              <label>X (m)</label>
              <input
                type="number"
                value={startX}
                onChange={(e) => setStartX(e.target.value)}
                step="0.01"
                placeholder="0.5"
              />
            </div>
            <div className="input-group">
              <label>Y (m)</label>
              <input
                type="number"
                value={startY}
                onChange={(e) => setStartY(e.target.value)}
                step="0.01"
                placeholder="0.0"
              />
            </div>
            <div className="input-group">
              <label>Z (m)</label>
              <input
                type="number"
                value={startZ}
                onChange={(e) => setStartZ(e.target.value)}
                step="0.01"
                placeholder="0.8"
              />
            </div>
          </div>
          </div>

          <h4>Bitiş Pozisyonu (End-Effector'a Göre Relative)</h4>
          <div className="coordinate-inputs">
            <div className="input-group">
              <label>X (m) - Relative</label>
              <input
                type="number"
                value={endX}
                onChange={(e) => setEndX(e.target.value)}
                step="0.01"
                placeholder="0.0"
              />
            </div>
            <div className="input-group">
              <label>Y (m) - Relative</label>
              <input
                type="number"
                value={endY}
                onChange={(e) => setEndY(e.target.value)}
                step="0.01"
                placeholder="0.0"
              />
            </div>
            <div className="input-group">
              <label>Z (m) - Relative</label>
              <input
                type="number"
                value={endZ}
                onChange={(e) => setEndZ(e.target.value)}
                step="0.01"
                placeholder="0.0"
              />
            </div>
          </div>

          <button
            onClick={planPath}
            className="calculate-btn"
            disabled={isPlanningPath || !isReady}
          >
            {isPlanningPath ? 'Planlanıyor...' : isReady ? 'Yol Planla' : 'Pyodide Yükleniyor...'}
          </button>

          {pathError && (
            <div className="error-message">
              <strong>Hata:</strong> {pathError}
            </div>
          )}

          {pathPoints.length > 0 && (
            <div className="path-result">
              <h4>Yol Planlandı</h4>
              <p>{pathPoints.length} nokta oluşturuldu</p>
              <button onClick={executePath} className="move-btn">
                <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor">
                  <path d="M8 5v14l11-7z" />
                </svg>
                Yolda Git
              </button>
            </div>
          )}

          {/* Video Player Kontrolleri */}
          {animationSequence.length > 0 && pathPoints.length > 0 && (
            <div className="video-player-controls">
              <div className="player-header">
                <h4>Yol Animasyon Kontrolü</h4>
                <span className="step-indicator">
                  {currentAnimationStep + 1} / {animationSequence.length}
                </span>
              </div>

              {/* Progress Bar */}
              <div className="progress-bar-container">
                <input
                  type="range"
                  min="0"
                  max={Math.max(0, animationSequence.length - 1)}
                  value={currentAnimationStep}
                  onChange={(e) => handleSeek(parseInt(e.target.value))}
                  className="progress-bar"
                />
                <div className="progress-bar-fill" style={{ 
                  width: `${animationSequence.length > 0 ? ((currentAnimationStep + 1) / animationSequence.length) * 100 : 0}%` 
                }}></div>
              </div>

              {/* Control Buttons */}
              <div className="player-controls">
                <button
                  onClick={handleRestart}
                  className="player-btn restart-btn"
                  title="Baştan Başlat"
                >
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor">
                    <path d="M17.65 6.35C16.2 4.9 14.21 4 12 4c-4.42 0-7.99 3.58-7.99 8s3.57 8 7.99 8c3.73 0 6.84-2.55 7.73-6h-2.08c-.82 2.33-3.04 4-5.65 4-3.31 0-6-2.69-6-6s2.69-6 6-6c1.66 0 3.14.69 4.22 1.78L13 11h7V4l-2.35 2.35z" />
                  </svg>
                </button>

                <button
                  onClick={handlePreviousStep}
                  className="player-btn prev-btn"
                  disabled={currentAnimationStep === 0}
                  title="Önceki Adım"
                >
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor">
                    <path d="M15.41 7.41L14 6l-6 6 6 6 1.41-1.41L10.83 12z" />
                  </svg>
                </button>

                <button
                  onClick={handlePlayPause}
                  className="player-btn play-pause-btn"
                  title={isAnimating ? "Duraklat" : "Oynat"}
                >
                  {isAnimating ? (
                    <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor">
                      <path d="M6 4h4v16H6V4zm8 0h4v16h-4V4z" />
                    </svg>
                  ) : (
                    <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor">
                      <path d="M8 5v14l11-7z" />
                    </svg>
                  )}
                </button>

                <button
                  onClick={handleNextStep}
                  className="player-btn next-btn"
                  disabled={currentAnimationStep >= animationSequence.length - 1}
                  title="Sonraki Adım"
                >
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor">
                    <path d="M10 6L8.59 7.41 13.17 12l-4.58 4.59L10 18l6-6z" />
                  </svg>
                </button>

                <button
                  onClick={() => {
                    setCurrentAnimationStep(animationSequence.length - 1);
                    setIsAnimating(false);
                    const lastStep = animationSequence[animationSequence.length - 1];
                    if (lastStep) {
                      Object.entries(lastStep.jointAngles).forEach(([jointName, angle]) => {
                        updateJointValue(jointName, angle);
                      });
                    }
                  }}
                  className="player-btn end-btn"
                  disabled={currentAnimationStep >= animationSequence.length - 1}
                  title="Sona Git"
                >
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor">
                    <path d="M5.59 7.41L10.18 12l-4.59 4.59L7 18l6-6-6-6zM16 6h2v12h-2z" />
                  </svg>
                </button>
              </div>

              {/* Time Display */}
              <div className="time-display">
                <span className="current-time">Nokta {currentAnimationStep + 1}</span>
                <span className="separator">/</span>
                <span className="total-time">{animationSequence.length} Nokta</span>
              </div>
              
              {/* Save/Load Actions */}
              <div className="animation-save-load-actions">
                <button
                  onClick={() => setShowSaveDialog(true)}
                  className="save-animation-btn-small"
                  title="Animasyonu Kaydet"
                >
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor">
                    <path d="M19 12v7H5v-7H3v7c0 1.1.9 2 2 2h14c1.1 0 2-.9 2-2v-7h-2zm-6 .67l2.59-2.58L17 11.5l-5 5-5-5 1.41-1.41L11 12.67V3h2z"/>
                  </svg>
                  Kaydet
                </button>
                <label className="load-animation-btn-small" title="Animasyon Yükle">
                  <input
                    type="file"
                    accept=".json"
                    onChange={async (e) => {
                      const file = e.target.files?.[0];
                      if (file) {
                        const animation = await importAnimationFromFile(file);
                        if (animation) {
                          loadAnimation(animation);
                        }
                      }
                    }}
                    style={{ display: 'none' }}
                  />
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor">
                    <path d="M19 9h-4V3H9v6H5l7 7 7-7zM5 18v2h14v-2H5z"/>
                  </svg>
                  Yükle
                </label>
                <button
                  onClick={() => {
                    if (!canvasRef?.current) {
                      alert('Canvas bulunamadı. Lütfen URDF dosyası yükleyin.');
                      return;
                    }
                    try {
                      captureScreenshot(canvasRef.current, { format: 'png' });
                    } catch (error) {
                      alert('Screenshot alınamadı: ' + (error instanceof Error ? error.message : 'Bilinmeyen hata'));
                    }
                  }}
                  className="screenshot-btn"
                  title="Screenshot Al"
                >
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor">
                    <path d="M9 2L7.17 4H4c-1.1 0-2 .9-2 2v12c0 1.1.9 2 2 2h16c1.1 0 2-.9 2-2V6c0-1.1-.9-2-2-2h-3.17L15 2H9zm3 15c-2.76 0-5-2.24-5-5s2.24-5 5-5 5 2.24 5 5-2.24 5-5 5z"/>
                  </svg>
                  Screenshot
                </button>
                {videoRecorder.isRecording ? (
                  <button
                    onClick={() => {
                      const blob = videoRecorder.stopRecording();
                      if (blob) {
                        const filename = `animation_${new Date().toISOString().split('T')[0]}.webm`;
                        videoRecorder.downloadVideo(blob, filename);
                      }
                    }}
                    className="record-btn recording"
                    title="Kaydı Durdur"
                  >
                    <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor">
                      <path d="M6 6h12v12H6z"/>
                    </svg>
                    Durdur ({videoRecorder.formatTime(videoRecorder.recordingTime)})
                  </button>
                ) : (
                  <button
                    onClick={() => {
                      if (!canvasRef?.current) {
                        alert('Canvas bulunamadı. Lütfen URDF dosyası yükleyin.');
                        return;
                      }
                      videoRecorder.startRecording();
                    }}
                    className="record-btn"
                    title="Video Kaydı Başlat"
                  >
                    <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor">
                      <circle cx="12" cy="12" r="10"/>
                    </svg>
                    Video Kaydet
                  </button>
                )}
              </div>
            </div>
          )}
        </div>
      )}
      
      {/* Save Dialog */}
      {showSaveDialog && (
        <div className="save-dialog-overlay" onClick={() => setShowSaveDialog(false)}>
          <div className="save-dialog" onClick={(e) => e.stopPropagation()}>
            <h4>Animasyonu Kaydet</h4>
            <div className="dialog-content">
              <div className="form-group">
                <label>Animasyon Adı *</label>
                <input
                  type="text"
                  value={animationName}
                  onChange={(e) => setAnimationName(e.target.value)}
                  placeholder="Örn: Path Planning Sequence"
                  autoFocus
                />
              </div>
              <div className="form-group">
                <label>Açıklama (Opsiyonel)</label>
                <textarea
                  value={animationDescription}
                  onChange={(e) => setAnimationDescription(e.target.value)}
                  placeholder="Animasyon hakkında notlar..."
                  rows={3}
                />
              </div>
              <div className="animation-info">
                <div className="info-item">
                  <span>Adım Sayısı:</span>
                  <strong>{animationSequence.length}</strong>
                </div>
                <div className="info-item">
                  <span>Joint Sayısı:</span>
                  <strong>
                    {new Set(
                      animationSequence.flatMap((step) => Object.keys(step.jointAngles))
                    ).size}
                  </strong>
                </div>
              </div>
            </div>
            <div className="dialog-actions">
              <button
                onClick={() => {
                  setShowSaveDialog(false);
                  setAnimationName('');
                  setAnimationDescription('');
                }}
                className="cancel-btn"
              >
                İptal
              </button>
              <button
                onClick={() => {
                  if (!animationName.trim()) {
                    alert('Lütfen bir animasyon adı girin!');
                    return;
                  }
                  exportAnimationToJSON(animationName.trim(), animationDescription.trim() || undefined);
                  setShowSaveDialog(false);
                  setAnimationName('');
                  setAnimationDescription('');
                }}
                className="save-btn"
              >
                Kaydet
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
