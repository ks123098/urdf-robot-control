import { useState, useCallback, useEffect, useRef } from 'react';
import { useURDFStore } from '../store/urdfStore';
import { usePyodide } from '../hooks/usePyodide';
import * as THREE from 'three';
import './TeachPendant.css';

type TeachMode = 'joint' | 'linear' | 'orient' | 'axis1-3' | 'axis3-6';
type CoordinateSystem = 'base' | 'tool' | 'world';

export const TeachPendant = () => {
  const { joints, updateJointValue, robot, robotPosition, robotRotation } = useURDFStore();
  const { pyodide, isReady, runPython, getPythonVariable } = usePyodide();
  const [enabled, setEnabled] = useState(false);
  const [mode, setMode] = useState<TeachMode>('joint');
  const [coordinateSystem, setCoordinateSystem] = useState<CoordinateSystem>('base');
  const [selectedJointIndex, setSelectedJointIndex] = useState(0);
  const [selectedAxis, setSelectedAxis] = useState<'x' | 'y' | 'z' | 'rx' | 'ry' | 'rz'>('x');
  const [speed, setSpeed] = useState(50); // 0-100
  const [stepSize, setStepSize] = useState(0.01); // radyan veya mm
  const [isJogging, setIsJogging] = useState(false);
  const jogIntervalRef = useRef<NodeJS.Timeout | null>(null);

  const movableJoints = joints.filter(j => j.type !== 'fixed');
  const selectedJoint = movableJoints[selectedJointIndex];

  // End-effector pozisyonunu ve oryantasyonunu al
  const getEndEffectorPose = useCallback(() => {
    if (!robot) return null;

    // End-effector link'ini bul (genelde son link veya 'gripper', 'end_effector', 'tool' gibi isimlerle)
    const linkNames = Object.keys(robot.links);
    const endEffectorLinkName = linkNames.find(name => 
      name.toLowerCase().includes('gripper') || 
      name.toLowerCase().includes('end') || 
      name.toLowerCase().includes('tool') ||
      name.toLowerCase().includes('ee')
    ) || linkNames[linkNames.length - 1]; // Son link'i kullan

    if (!endEffectorLinkName || !robot.links[endEffectorLinkName]) return null;

    const link = robot.links[endEffectorLinkName];
    link.updateMatrixWorld(true);

    // World pozisyonunu al
    const worldPos = new THREE.Vector3();
    link.getWorldPosition(worldPos);

    // World oryantasyonunu al (quaternion)
    const worldQuat = new THREE.Quaternion();
    link.getWorldQuaternion(worldQuat);

    // Robot transform'unu geri al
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

    // World quaternion'ı robot'un local space'ine çevir
    const urdfLocalQuat = new THREE.Quaternion();
    urdfLocalQuat.copy(worldQuat);
    const robotQuat = new THREE.Quaternion();
    robotQuat.setFromEuler(new THREE.Euler(robotRotation.x, robotRotation.y, robotRotation.z));
    urdfLocalQuat.premultiply(robotQuat.invert());

    // Euler açılarına çevir (ROS convention: roll, pitch, yaw)
    const euler = new THREE.Euler();
    euler.setFromQuaternion(urdfLocalQuat, 'ZYX'); // ZYX = yaw, pitch, roll (ROS convention)

    return {
      position: {
        x: urdfLocalPos.x,
        y: urdfLocalPos.y,
        z: urdfLocalPos.z,
      },
      orientation: {
        roll: euler.z,   // Z ekseni etrafında dönüş
        pitch: euler.y,  // Y ekseni etrafında dönüş
        yaw: euler.x,    // X ekseni etrafında dönüş
      },
      quaternion: urdfLocalQuat,
    };
  }, [robot, robotPosition, robotRotation]);

  // Joystick hareketi
  const handleJoystickMove = useCallback(async (direction: 'up' | 'down' | 'left' | 'right') => {
    if (!enabled) return;

    let delta = 0;
    if (direction === 'up' || direction === 'right') {
      delta = stepSize;
    } else {
      delta = -stepSize;
    }

    if (mode === 'joint') {
      // Joint mode: Seçili joint'i hareket ettir
      if (!selectedJoint) return;
      const newValue = selectedJoint.value + delta;
      const min = selectedJoint.lower ?? -Math.PI;
      const max = selectedJoint.upper ?? Math.PI;
      const clampedValue = Math.max(min, Math.min(max, newValue));
      updateJointValue(selectedJoint.name, clampedValue);
    } else if (mode === 'axis1-3') {
      // 1-3 Axis mode: İlk 3 joint'i hareket ettir
      const jointsToMove = movableJoints.slice(0, 3);
      if (jointsToMove.length === 0) return;
      const jointIndex = direction === 'up' || direction === 'down' ? 0 : 
                        direction === 'left' ? 1 : 2;
      if (jointIndex < jointsToMove.length) {
        const joint = jointsToMove[jointIndex];
        const newValue = joint.value + delta;
        const min = joint.lower ?? -Math.PI;
        const max = joint.upper ?? Math.PI;
        const clampedValue = Math.max(min, Math.min(max, newValue));
        updateJointValue(joint.name, clampedValue);
      }
    } else if (mode === 'axis3-6') {
      // 3-6 Axis mode: Son 3 joint'i hareket ettir
      const jointsToMove = movableJoints.slice(-3);
      if (jointsToMove.length === 0) return;
      const jointIndex = direction === 'up' || direction === 'down' ? 0 : 
                        direction === 'left' ? 1 : 2;
      if (jointIndex < jointsToMove.length) {
        const joint = jointsToMove[jointIndex];
        const newValue = joint.value + delta;
        const min = joint.lower ?? -Math.PI;
        const max = joint.upper ?? Math.PI;
        const clampedValue = Math.max(min, Math.min(max, newValue));
        updateJointValue(joint.name, clampedValue);
      }
    } else if (mode === 'linear') {
      // Linear mode: End-effector pozisyonunu doğrusal olarak değiştir (X, Y, Z)
      // End-effector'ın kendi eksenlerine göre hareket (Tool Frame)
      const currentPose = getEndEffectorPose();
      if (!currentPose) {
        console.warn('Linear mode: End-effector pose alınamadı');
        return;
      }

      console.log('Linear mode - Mevcut pozisyon:', currentPose.position);
      console.log('Linear mode - Seçili eksen:', selectedAxis, 'Delta:', delta);

      // End-effector'ın oryantasyonunu kullanarak local frame'deki delta'yı world frame'e çevir
      const quaternion = currentPose.quaternion;
      
      // Local frame'de delta vektörü (end-effector'ın kendi eksenlerine göre)
      const localDelta = new THREE.Vector3();
      if (selectedAxis === 'x') {
        localDelta.set(delta, 0, 0); // End-effector'ın X ekseni boyunca
      } else if (selectedAxis === 'y') {
        localDelta.set(0, delta, 0); // End-effector'ın Y ekseni boyunca
      } else if (selectedAxis === 'z') {
        localDelta.set(0, 0, delta); // End-effector'ın Z ekseni boyunca
      }

      console.log('Linear mode - Local delta:', localDelta);

      // Local delta'yı world frame'e çevir (quaternion ile rotasyon)
      const worldDelta = localDelta.clone().applyQuaternion(quaternion);

      console.log('Linear mode - World delta:', worldDelta);

      // Mevcut pozisyona world delta'yı ekle
      const newPosition = {
        x: currentPose.position.x + worldDelta.x,
        y: currentPose.position.y + worldDelta.y,
        z: currentPose.position.z + worldDelta.z,
      };

      console.log('Linear mode - Yeni pozisyon:', newPosition);

      // IK hesaplama ile joint değerlerini güncelle (oryantasyon sabit kalıyor)
      await calculateIKAndUpdateJoints(
        newPosition.x,
        newPosition.y,
        newPosition.z,
        currentPose.orientation.roll,
        currentPose.orientation.pitch,
        currentPose.orientation.yaw
      );
    } else if (mode === 'orient') {
      // Orient mode: End-effector oryantasyonunu değiştir (RX, RY, RZ)
      const currentPose = getEndEffectorPose();
      if (!currentPose) {
        console.warn('Orient mode: End-effector pose alınamadı');
        return;
      }

      // Seçili rotasyon eksenine göre delta ekle
      const newOrientation = { ...currentPose.orientation };
      if (selectedAxis === 'rx') {
        newOrientation.roll += delta;
      } else if (selectedAxis === 'ry') {
        newOrientation.pitch += delta;
      } else if (selectedAxis === 'rz') {
        newOrientation.yaw += delta;
      }

      console.log('Orient mode - Yeni oryantasyon:', newOrientation);

      // IK hesaplama ile joint değerlerini güncelle (pozisyon sabit, oryantasyon değişiyor)
      await calculateIKAndUpdateJoints(
        currentPose.position.x,
        currentPose.position.y,
        currentPose.position.z,
        newOrientation.roll,
        newOrientation.pitch,
        newOrientation.yaw
      );
    }
  }, [enabled, selectedJoint, stepSize, updateJointValue, mode, movableJoints, selectedAxis, getEndEffectorPose]);

  // IK hesaplama ve joint güncelleme
  const calculateIKAndUpdateJoints = useCallback(async (
    targetX: number,
    targetY: number,
    targetZ: number,
    targetRoll: number = 0,
    targetPitch: number = 0,
    targetYaw: number = 0
  ) => {
    if (!isReady || !pyodide) {
      console.warn('Pyodide henüz yüklenmedi, IK hesaplanamıyor. isReady:', isReady, 'pyodide:', !!pyodide);
      return;
    }

    console.log('IK hesaplama başlatılıyor:', { targetX, targetY, targetZ, targetRoll, targetPitch, targetYaw });

    try {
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
    max_reach = L1 + L2
    min_reach = abs(L2 - L1)
    
    if D > max_reach or D < min_reach:
        raise ValueError(f"Hedef pozisyon ulaşılamaz! Mesafe: {D:.3f} m (max: {max_reach:.3f} m, min: {min_reach:.3f} m)")
    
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
    target_x = ${targetX}
    target_y = ${targetY}
    target_z = ${targetZ}
    target_roll = ${targetRoll}
    target_pitch = ${targetPitch}
    target_yaw = ${targetYaw}
    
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
      
      if (success) {
        const jsonStr = getPythonVariable('ik_result_json');
        let angles: Record<string, number> = {};
        
        if (jsonStr) {
          try {
            angles = JSON.parse(jsonStr);
          } catch (jsonError) {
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
          if (result) {
            if (result.toJs && typeof result.toJs === 'function') {
              angles = result.toJs();
            } else if (typeof result === 'object') {
              angles = { ...result };
            }
          }
        }
        
        // Joint değerlerini güncelle
        if (angles && Object.keys(angles).length > 0) {
          Object.entries(angles).forEach(([jointName, angle]) => {
            const joint = joints.find(j => j.name === jointName);
            if (joint) {
              const min = joint.lower ?? -Math.PI;
              const max = joint.upper ?? Math.PI;
              const clampedValue = Math.max(min, Math.min(max, angle));
              updateJointValue(jointName, clampedValue);
            }
          });
        }
      } else {
        const error = getPythonVariable('ik_error');
        console.warn('IK hesaplama hatası:', error);
      }
    } catch (error) {
      console.error('IK hesaplama hatası:', error);
    }
  }, [isReady, pyodide, runPython, getPythonVariable, joints, updateJointValue]);

  // Sürekli hareket için
  const startJogging = useCallback((direction: 'up' | 'down' | 'left' | 'right') => {
    if (!enabled || isJogging) return;
    
    // Joint mode için selectedJoint kontrolü
    if (mode === 'joint' && !selectedJoint) return;
    
    setIsJogging(true);
    const interval = mode === 'linear' || mode === 'orient' ? 200 : 50; // Linear/Orient için daha yavaş (IK hesaplama zaman alıyor)
    jogIntervalRef.current = setInterval(() => {
      handleJoystickMove(direction).catch(err => {
        console.error('Jogging hatası:', err);
      });
    }, interval);
  }, [enabled, selectedJoint, isJogging, handleJoystickMove, mode]);

  const stopJogging = useCallback(() => {
    if (jogIntervalRef.current) {
      clearInterval(jogIntervalRef.current);
      jogIntervalRef.current = null;
    }
    setIsJogging(false);
  }, []);

  useEffect(() => {
    return () => {
      if (jogIntervalRef.current) {
        clearInterval(jogIntervalRef.current);
      }
    };
  }, []);

  // Eksen bazlı hareket (World mode için)
  const handleAxisMove = useCallback((axis: 'x' | 'y' | 'z', direction: '+' | '-') => {
    if (!enabled || mode !== 'world') return;
    // World mode için end-effector pozisyonunu değiştir
    // Bu kısım forward kinematics ile hesaplanabilir
    // Şimdilik placeholder
    console.log(`World mode: ${axis}${direction}`);
  }, [enabled, mode]);

  // Joint seçimi
  const selectNextJoint = useCallback(() => {
    if (movableJoints.length === 0) return;
    setSelectedJointIndex((prev) => (prev + 1) % movableJoints.length);
  }, [movableJoints.length]);

  const selectPrevJoint = useCallback(() => {
    if (movableJoints.length === 0) return;
    setSelectedJointIndex((prev) => (prev - 1 + movableJoints.length) % movableJoints.length);
  }, [movableJoints.length]);

  if (joints.length === 0) {
    return (
      <div className="teach-pendant">
        <div className="pendant-placeholder">
          <p>URDF dosyası yükleyin</p>
        </div>
      </div>
    );
  }

  return (
    <div className="teach-pendant">
      <div className="pendant-header">
        <h3>Teach Pendant</h3>
        <div className="pendant-status">
          <div className={`status-indicator ${enabled ? 'enabled' : 'disabled'}`}>
            {enabled ? 'ENABLED' : 'DISABLED'}
          </div>
        </div>
      </div>

      <div className="pendant-content">
        {/* Enable Butonu */}
        <div className="pendant-section">
          <button
            className={`enable-button ${enabled ? 'enabled' : ''}`}
            onClick={() => {
              setEnabled(!enabled);
              if (!enabled) {
                stopJogging();
              }
            }}
          >
            {enabled ? 'DISABLE' : 'ENABLE'}
          </button>
        </div>

        {/* Mode Seçimi */}
        <div className="pendant-section">
          <div className="mode-selector">
            <label>Mode:</label>
            <div className="mode-buttons-grid">
              <button
                className={mode === 'joint' ? 'active' : ''}
                onClick={() => setMode('joint')}
              >
                Joint
              </button>
              <button
                className={mode === 'linear' ? 'active' : ''}
                onClick={() => setMode('linear')}
              >
                Linear
              </button>
              <button
                className={mode === 'orient' ? 'active' : ''}
                onClick={() => setMode('orient')}
              >
                Orient
              </button>
              <button
                className={mode === 'axis1-3' ? 'active' : ''}
                onClick={() => setMode('axis1-3')}
              >
                1-3 Axis
              </button>
              <button
                className={mode === 'axis3-6' ? 'active' : ''}
                onClick={() => setMode('axis3-6')}
              >
                3-6 Axis
              </button>
            </div>
          </div>
        </div>

        {/* Coordinate System (Linear ve Orient mode için) */}
        {(mode === 'linear' || mode === 'orient') && (
          <div className="pendant-section">
            <div className="coordinate-selector">
              <label>Coordinate:</label>
              <div className="coordinate-buttons">
                <button
                  className={coordinateSystem === 'base' ? 'active' : ''}
                  onClick={() => setCoordinateSystem('base')}
                >
                  Base
                </button>
                <button
                  className={coordinateSystem === 'tool' ? 'active' : ''}
                  onClick={() => setCoordinateSystem('tool')}
                >
                  Tool
                </button>
                <button
                  className={coordinateSystem === 'world' ? 'active' : ''}
                  onClick={() => setCoordinateSystem('world')}
                >
                  World
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Axis Seçimi (Linear ve Orient mode için) */}
        {mode === 'linear' && (
          <div className="pendant-section">
            <div className="axis-selector">
              <label>Axis:</label>
              <div className="axis-selector-buttons">
                <button
                  className={selectedAxis === 'x' ? 'active' : ''}
                  onClick={() => setSelectedAxis('x')}
                >
                  X
                </button>
                <button
                  className={selectedAxis === 'y' ? 'active' : ''}
                  onClick={() => setSelectedAxis('y')}
                >
                  Y
                </button>
                <button
                  className={selectedAxis === 'z' ? 'active' : ''}
                  onClick={() => setSelectedAxis('z')}
                >
                  Z
                </button>
              </div>
            </div>
          </div>
        )}

        {mode === 'orient' && (
          <div className="pendant-section">
            <div className="axis-selector">
              <label>Rotation:</label>
              <div className="axis-selector-buttons">
                <button
                  className={selectedAxis === 'rx' ? 'active' : ''}
                  onClick={() => setSelectedAxis('rx')}
                >
                  RX
                </button>
                <button
                  className={selectedAxis === 'ry' ? 'active' : ''}
                  onClick={() => setSelectedAxis('ry')}
                >
                  RY
                </button>
                <button
                  className={selectedAxis === 'rz' ? 'active' : ''}
                  onClick={() => setSelectedAxis('rz')}
                >
                  RZ
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Joint Seçimi (Joint Mode) */}
        {mode === 'joint' && (
          <div className="pendant-section">
            <div className="joint-selector">
              <label>Joint:</label>
              <div className="joint-selector-controls">
                <button onClick={selectPrevJoint} className="nav-button">◀</button>
                <span className="joint-name">{selectedJoint?.name || 'N/A'}</span>
                <button onClick={selectNextJoint} className="nav-button">▶</button>
              </div>
              {selectedJoint && (
                <div className="joint-info">
                  <span>Value: {selectedJoint.type === 'revolute' || selectedJoint.type === 'continuous'
                    ? `${(selectedJoint.value * (180 / Math.PI)).toFixed(2)}°`
                    : `${selectedJoint.value.toFixed(3)}m`}</span>
                </div>
              )}
            </div>
          </div>
        )}

        {/* Joystick */}
        <div className="pendant-section">
          <div className="joystick-container">
            <div className="joystick">
              <button
                className="joystick-button up"
                onMouseDown={() => startJogging('up')}
                onMouseUp={stopJogging}
                onMouseLeave={stopJogging}
                disabled={!enabled || (mode === 'joint' && !selectedJoint) || (mode === 'axis1-3' && movableJoints.length < 1) || (mode === 'axis3-6' && movableJoints.length < 3)}
              >
                ↑
              </button>
              <div className="joystick-middle">
                <button
                  className="joystick-button left"
                  onMouseDown={() => startJogging('left')}
                  onMouseUp={stopJogging}
                  onMouseLeave={stopJogging}
                  disabled={!enabled || (mode === 'joint' && !selectedJoint) || (mode === 'axis1-3' && movableJoints.length < 2) || (mode === 'axis3-6' && movableJoints.length < 4)}
                >
                  ←
                </button>
                <div className="joystick-center"></div>
                <button
                  className="joystick-button right"
                  onMouseDown={() => startJogging('right')}
                  onMouseUp={stopJogging}
                  onMouseLeave={stopJogging}
                  disabled={!enabled || (mode === 'joint' && !selectedJoint) || (mode === 'axis1-3' && movableJoints.length < 2) || (mode === 'axis3-6' && movableJoints.length < 4)}
                >
                  →
                </button>
              </div>
              <button
                className="joystick-button down"
                onMouseDown={() => startJogging('down')}
                onMouseUp={stopJogging}
                onMouseLeave={stopJogging}
                disabled={!enabled || (mode === 'joint' && !selectedJoint) || (mode === 'axis1-3' && movableJoints.length < 1) || (mode === 'axis3-6' && movableJoints.length < 3)}
              >
                ↓
              </button>
            </div>
          </div>
        </div>

        {/* Axis Info (1-3 ve 3-6 Axis mode için) */}
        {(mode === 'axis1-3' || mode === 'axis3-6') && (
          <div className="pendant-section">
            <div className="axis-info">
              <label>Active Joints:</label>
              <div className="axis-joints-list">
                {(mode === 'axis1-3' ? movableJoints.slice(0, 3) : movableJoints.slice(-3)).map((joint, idx) => (
                  <div key={joint.name} className="axis-joint-item">
                    <span className="axis-joint-name">{joint.name}</span>
                    <span className="axis-joint-value">
                      {joint.type === 'revolute' || joint.type === 'continuous'
                        ? `${(joint.value * (180 / Math.PI)).toFixed(2)}°`
                        : `${joint.value.toFixed(3)}m`}
                    </span>
                  </div>
                ))}
              </div>
              <div className="axis-legend">
                <span>↑↓: {mode === 'axis1-3' ? movableJoints[0]?.name || 'Joint 1' : movableJoints[movableJoints.length - 3]?.name || 'Joint 4'}</span>
                <span>←→: {mode === 'axis1-3' ? movableJoints[1]?.name || 'Joint 2' : movableJoints[movableJoints.length - 2]?.name || 'Joint 5'}</span>
                <span>↔: {mode === 'axis1-3' ? movableJoints[2]?.name || 'Joint 3' : movableJoints[movableJoints.length - 1]?.name || 'Joint 6'}</span>
              </div>
            </div>
          </div>
        )}

        {/* Speed ve Step Size */}
        <div className="pendant-section">
          <div className="pendant-controls">
            <div className="control-group">
              <label>Speed: {speed}%</label>
              <input
                type="range"
                min="1"
                max="100"
                value={speed}
                onChange={(e) => setSpeed(Number(e.target.value))}
              />
            </div>
            <div className="control-group">
              <label>Step Size: {stepSize.toFixed(3)}</label>
              <input
                type="range"
                min="0.001"
                max="0.1"
                step="0.001"
                value={stepSize}
                onChange={(e) => setStepSize(Number(e.target.value))}
              />
            </div>
          </div>
        </div>

        {/* Control Butonları */}
        <div className="pendant-section">
          <div className="control-buttons">
            <button className="control-btn play" disabled={!enabled}>
              ▶ Play
            </button>
            <button className="control-btn pause" disabled={!enabled}>
              ⏸ Pause
            </button>
            <button className="control-btn stop" disabled={!enabled}>
              ⏹ Stop
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

