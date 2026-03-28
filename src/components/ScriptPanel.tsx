import { useState, useCallback, useRef } from 'react';
import Editor from '@monaco-editor/react';
import { usePyodide } from '../hooks/usePyodide';
import { useURDFStore } from '../store/urdfStore';
import { computeForwardKinematics } from '../utils/workspaceAnalysis';
import { computeManualForwardKinematics, computeManualInverseKinematics } from '../utils/manualKinematics';
import * as THREE from 'three';
import { rosToThreeJS, type ROSPoint } from '../utils/coordinateTransform';

interface ScriptCommand {
  type: 'move_to' | 'move_joint' | 'wait' | 'set_speed' | 'move_linear' | 'move_circular';
  params: any;
  lineNumber: number;
}

export const ScriptPanel = () => {
  const { pyodide, isReady, runPython, getPythonVariable } = usePyodide();
  const {
    robot,
    joints,
    robotPosition,
    robotRotation,
    updateJointValue,
    setIsAnimating,
    setCurrentAnimationStep,
    setAnimationSequence,
    setPathPoints,
    setVisualizationPathPoints,
    setWaypoints,
    robotMode,
    manualRobotDefinition,
  } = useURDFStore();

  const [code, setCode] = useState<string>(`# Robot Kontrol Scripti
# End-effector bazlı koordinat sistemi kullanılır
# End-effector = (0, 0, 0)

# Örnek: End-effector'ı (0.2, 0.3, 0.1) pozisyonuna hareket ettir
move_to(0.2, 0.3, 0.1)

# Bekle
wait(1.0)

# Joint açısını ayarla
move_joint('joint_1', 0.5)

# Hız ayarla (0.1 - 1.0)
set_speed(0.5)

# Lineer hareket
move_linear(0.1, 0.1, 0.0)
`);
  const [isRunning, setIsRunning] = useState(false);
  const [output, setOutput] = useState<string>('');
  const [error, setError] = useState<string | null>(null);
  const [currentLine, setCurrentLine] = useState<number | null>(null);
  const [showOutput, setShowOutput] = useState(true);
  const [showHelp, setShowHelp] = useState(true);
  const editorRef = useRef<any>(null);

  // Robotun mevcut end-effector pozisyonunu al (ROS koordinatlarında)
  const getCurrentEndEffectorPosition = useCallback((): ROSPoint => {
    // Forward kinematics kullanarak mevcut pozisyonu hesapla (LabPanel ile aynı yöntem)
    const jointAngles: Record<string, number> = {};
    joints.forEach((joint) => {
      jointAngles[joint.name] = joint.value;
    });
    
    if (robotMode === 'manual' && manualRobotDefinition) {
      const fkResult = computeManualForwardKinematics(manualRobotDefinition, jointAngles);
      return fkResult.endEffectorPosition;
    } else {
      const fkResult = computeForwardKinematics(joints, jointAngles);
      return fkResult.endEffectorPosition;
    }
  }, [joints, robotMode, manualRobotDefinition]);

  // IK hesaplama
  const calculateIK = useCallback(async (targetX: number, targetY: number, targetZ: number, roll: number = 0, pitch: number = 0, yaw: number = 0): Promise<Record<string, number> | null> => {
    // Manuel robot modunda manuel IK kullan
    if (robotMode === 'manual' && manualRobotDefinition) {
      const ikResult = computeManualInverseKinematics(
        manualRobotDefinition,
        { x: targetX, y: targetY, z: targetZ },
        { roll, pitch, yaw }
      );

      if (!ikResult.isValid) {
        throw new Error(ikResult.error || 'IK hesaplanamadı');
      }

      return ikResult.jointAngles;
    }

    // URDF modunda Pyodide ile IK hesaplama
    if (!isReady || !pyodide) {
      throw new Error('Pyodide henüz yüklenmedi');
    }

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
    
    # Debug bilgileri
    debug_info = f"Wrist: ({wrist_x:.3f}, {wrist_y:.3f}, {wrist_z:.3f}), r={r:.3f}, s={s:.3f}, D={D:.3f}, max={max_reach:.3f}, min={min_reach:.3f}"
    
    if D > max_reach:
        raise ValueError(f"Hedef pozisyon ulaşılamaz! Mesafe: {D:.3f} m (max: {max_reach:.3f} m). {debug_info}")
    if D < min_reach:
        raise ValueError(f"Hedef pozisyon ulaşılamaz! Mesafe: {D:.3f} m (min: {min_reach:.3f} m). {debug_info}")
    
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
    target_roll = ${roll}
    target_pitch = ${pitch}
    target_yaw = ${yaw}
    
    result = inverse_kinematics_kr210(target_x, target_y, target_z, target_roll, target_pitch, target_yaw)
    
    # Dict'i JSON string'e çevir (Pyodide için)
    import json
    ik_result_json = json.dumps(result)
    ik_result = result
    ik_success = True
    ik_error = None
except Exception as e:
    ik_error = str(e)
    ik_success = False
    ik_result = None
    ik_result_json = "{}"
    `;

    await runPython(ikScript);
    const success = getPythonVariable('ik_success');
    
    if (success) {
      const jsonStr = getPythonVariable('ik_result_json');
      if (jsonStr) {
        return JSON.parse(jsonStr) as Record<string, number>;
      }
    } else {
      const errorMsg = getPythonVariable('ik_error');
      console.error('IK hesaplama hatası:', errorMsg);
      throw new Error(errorMsg || 'IK hesaplanamadı');
    }
    
    return null;
  }, [isReady, pyodide, runPython, getPythonVariable]);

  // Script'i parse et ve komutları çıkar
  const parseScript = useCallback((script: string): ScriptCommand[] => {
    const commands: ScriptCommand[] = [];
    const lines = script.split('\n');
    
    console.log('Script parse ediliyor, satır sayısı:', lines.length);
    
    for (let i = 0; i < lines.length; i++) {
      const line = lines[i].trim();
      
      // Yorum satırlarını atla
      if (line.startsWith('#') || line === '') {
        console.log(`Satır ${i + 1} atlandı (yorum/boş):`, line);
        continue;
      }
      
      console.log(`Satır ${i + 1} işleniyor:`, line);
      
      // move_to(x, y, z)
      const moveToMatch = line.match(/move_to\s*\(\s*([-\d.]+)\s*,\s*([-\d.]+)\s*,\s*([-\d.]+)\s*\)/);
      if (moveToMatch) {
        commands.push({
          type: 'move_to',
          params: {
            x: parseFloat(moveToMatch[1]),
            y: parseFloat(moveToMatch[2]),
            z: parseFloat(moveToMatch[3]),
          },
          lineNumber: i + 1,
        });
        continue;
      }
      
      // move_joint('joint_name', angle)
      const moveJointMatch = line.match(/move_joint\s*\(\s*['"]([\w_]+)['"]\s*,\s*([-\d.]+)\s*\)/);
      if (moveJointMatch) {
        commands.push({
          type: 'move_joint',
          params: {
            jointName: moveJointMatch[1],
            angle: parseFloat(moveJointMatch[2]),
          },
          lineNumber: i + 1,
        });
        continue;
      }
      
      // wait(seconds)
      const waitMatch = line.match(/wait\s*\(\s*([\d.]+)\s*\)/);
      if (waitMatch) {
        commands.push({
          type: 'wait',
          params: {
            seconds: parseFloat(waitMatch[1]),
          },
          lineNumber: i + 1,
        });
        continue;
      }
      
      // set_speed(speed)
      const setSpeedMatch = line.match(/set_speed\s*\(\s*([\d.]+)\s*\)/);
      if (setSpeedMatch) {
        commands.push({
          type: 'set_speed',
          params: {
            speed: parseFloat(setSpeedMatch[1]),
          },
          lineNumber: i + 1,
        });
        continue;
      }
      
      // move_linear(x, y, z)
      const moveLinearMatch = line.match(/move_linear\s*\(\s*([-\d.]+)\s*,\s*([-\d.]+)\s*,\s*([-\d.]+)\s*\)/);
      if (moveLinearMatch) {
        commands.push({
          type: 'move_linear',
          params: {
            x: parseFloat(moveLinearMatch[1]),
            y: parseFloat(moveLinearMatch[2]),
            z: parseFloat(moveLinearMatch[3]),
          },
          lineNumber: i + 1,
        });
        continue;
      }
      
      // move_circular(center_x, center_y, center_z, angle)
      const moveCircularMatch = line.match(/move_circular\s*\(\s*([-\d.]+)\s*,\s*([-\d.]+)\s*,\s*([-\d.]+)\s*,\s*([-\d.]+)\s*\)/);
      if (moveCircularMatch) {
        commands.push({
          type: 'move_circular',
          params: {
            centerX: parseFloat(moveCircularMatch[1]),
            centerY: parseFloat(moveCircularMatch[2]),
            centerZ: parseFloat(moveCircularMatch[3]),
            angle: parseFloat(moveCircularMatch[4]),
          },
          lineNumber: i + 1,
        });
        continue;
      }
    }
    
    return commands;
  }, []);

  // Script'i çalıştır
  const executeScript = useCallback(async () => {
    if (!isReady || !pyodide) {
      setError('Pyodide henüz yüklenmedi. Lütfen bekleyin...');
      return;
    }

    setIsRunning(true);
    setError(null);
    setOutput('');
    setCurrentLine(null);

    try {
      const commands = parseScript(code);
      
      console.log('Parse edilen komutlar:', commands);
      setOutput(prev => prev + `Parse edilen komut sayısı: ${commands.length}\n`);
      
      if (commands.length === 0) {
        setError('Script\'te geçerli komut bulunamadı');
        setIsRunning(false);
        return;
      }

      const currentEndEffector = getCurrentEndEffectorPosition();
      let currentSpeed = 0.5; // Varsayılan hız
      const animationSteps: Array<{ step: number; jointAngles: Record<string, number>; description?: string }> = [];

      for (let i = 0; i < commands.length; i++) {
        const cmd = commands[i];
        setCurrentLine(cmd.lineNumber);
        setOutput(prev => prev + `[Satır ${cmd.lineNumber}] ${cmd.type} çalıştırılıyor...\n`);
        console.log(`Komut ${i + 1}/${commands.length}:`, cmd);

        try {
          switch (cmd.type) {
            case 'move_to': {
              // Relative koordinatları absolute'a çevir
              const targetX = currentEndEffector.x + cmd.params.x;
              const targetY = currentEndEffector.y + cmd.params.y;
              const targetZ = currentEndEffector.z + cmd.params.z;
              
              setOutput(prev => prev + `  Relative koordinat: (${cmd.params.x}, ${cmd.params.y}, ${cmd.params.z})\n`);
              setOutput(prev => prev + `  Mevcut pozisyon (ROS): (${currentEndEffector.x.toFixed(3)}, ${currentEndEffector.y.toFixed(3)}, ${currentEndEffector.z.toFixed(3)})\n`);
              setOutput(prev => prev + `  Hedef pozisyon (absolute ROS): (${targetX.toFixed(3)}, ${targetY.toFixed(3)}, ${targetZ.toFixed(3)})\n`);
              
              // Mesafe kontrolü
              const distance = Math.sqrt(
                Math.pow(targetX - currentEndEffector.x, 2) +
                Math.pow(targetY - currentEndEffector.y, 2) +
                Math.pow(targetZ - currentEndEffector.z, 2)
              );
              setOutput(prev => prev + `  End-effector mesafesi: ${distance.toFixed(3)} m\n`);
              
              try {
                const angles = await calculateIK(targetX, targetY, targetZ);
                if (angles) {
                  animationSteps.push({
                    step: animationSteps.length + 1,
                    jointAngles: angles,
                    description: `move_to(${cmd.params.x}, ${cmd.params.y}, ${cmd.params.z})`,
                  });
                  // End-effector pozisyonunu güncelle (forward kinematics ile)
                  const updatedJointAngles: Record<string, number> = {};
                  Object.entries(angles).forEach(([jointName, angle]) => {
                    updatedJointAngles[jointName] = angle;
                  });
                  const updatedFK = computeForwardKinematics(joints, updatedJointAngles);
                  Object.assign(currentEndEffector, updatedFK.endEffectorPosition);
                  setOutput(prev => prev + `  ✓ IK hesaplandı ve hareket eklendi\n`);
                  setOutput(prev => prev + `  Hesaplanan joint açıları: ${JSON.stringify(angles, null, 2)}\n`);
                } else {
                  setOutput(prev => prev + `  HATA: IK hesaplanamadı - pozisyon ulaşılamaz olabilir\n`);
                }
              } catch (ikError) {
                setOutput(prev => prev + `  HATA: ${ikError instanceof Error ? ikError.message : String(ikError)}\n`);
              }
              break;
            }
            
            case 'move_joint': {
              console.log('move_joint çalıştırılıyor:', cmd.params);
              updateJointValue(cmd.params.jointName, cmd.params.angle);
              const jointAngles: Record<string, number> = {};
              joints.forEach((joint) => {
                jointAngles[joint.name] = joint.name === cmd.params.jointName ? cmd.params.angle : joint.value;
              });
              animationSteps.push({
                step: animationSteps.length + 1,
                jointAngles,
                description: `move_joint('${cmd.params.jointName}', ${cmd.params.angle})`,
              });
              setOutput(prev => prev + `  Joint '${cmd.params.jointName}' ${cmd.params.angle} radyan olarak ayarlandı\n`);
              break;
            }
            
            case 'wait': {
              console.log('wait çalıştırılıyor:', cmd.params.seconds);
              // Wait komutu için özel bir step ekle
              setOutput(prev => prev + `  ${cmd.params.seconds} saniye bekleniyor...\n`);
              await new Promise(resolve => setTimeout(resolve, cmd.params.seconds * 1000));
              setOutput(prev => prev + `  ${cmd.params.seconds} saniye beklendi\n`);
              break;
            }
            
            case 'set_speed': {
              console.log('set_speed çalıştırılıyor:', cmd.params.speed);
              currentSpeed = Math.max(0.1, Math.min(1.0, cmd.params.speed));
              setOutput(prev => prev + `  Hız ${currentSpeed} olarak ayarlandı\n`);
              break;
            }
            
            case 'move_linear': {
              console.log('move_linear çalıştırılıyor:', cmd.params);
              // Lineer hareket için ara noktalar oluştur
              const steps = Math.max(10, Math.floor(20 * currentSpeed));
              for (let step = 1; step <= steps; step++) {
                const t = step / steps;
                const x = currentEndEffector.x + cmd.params.x * t;
                const y = currentEndEffector.y + cmd.params.y * t;
                const z = currentEndEffector.z + cmd.params.z * t;
                
                const angles = await calculateIK(x, y, z);
                if (angles) {
                  animationSteps.push({
                    step: animationSteps.length + 1,
                    jointAngles: angles,
                    description: `move_linear step ${step}/${steps}`,
                  });
                }
              }
              // End-effector pozisyonunu güncelle
              currentEndEffector.x += cmd.params.x;
              currentEndEffector.y += cmd.params.y;
              currentEndEffector.z += cmd.params.z;
              break;
            }
            
            case 'move_circular': {
              // Dairesel hareket için ara noktalar oluştur
              const steps = Math.max(10, Math.floor(20 * currentSpeed));
              const radius = Math.sqrt(
                Math.pow(cmd.params.centerX, 2) +
                Math.pow(cmd.params.centerY, 2) +
                Math.pow(cmd.params.centerZ, 2)
              );
              
              for (let step = 1; step <= steps; step++) {
                const t = (step / steps) * cmd.params.angle;
                const x = currentEndEffector.x + cmd.params.centerX * Math.cos(t) - cmd.params.centerY * Math.sin(t);
                const y = currentEndEffector.y + cmd.params.centerX * Math.sin(t) + cmd.params.centerY * Math.cos(t);
                const z = currentEndEffector.z + cmd.params.centerZ;
                
                const angles = await calculateIK(x, y, z);
                if (angles) {
                  animationSteps.push({
                    step: animationSteps.length + 1,
                    jointAngles: angles,
                    description: `move_circular step ${step}/${steps}`,
                  });
                }
              }
              break;
            }
          }
        } catch (err) {
          setOutput(prev => prev + `  HATA: ${err instanceof Error ? err.message : String(err)}\n`);
        }
      }

      if (animationSteps.length > 0) {
        setAnimationSequence(animationSteps);
        setCurrentAnimationStep(0);
        
        // İlk pozisyonu uygula
        const firstStep = animationSteps[0];
        Object.entries(firstStep.jointAngles).forEach(([jointName, angle]) => {
          updateJointValue(jointName, angle);
        });
        
        // Animasyonu başlat
        setTimeout(() => {
          setIsAnimating(true);
        }, 300);
        
        setOutput(prev => prev + `\n✓ Script başarıyla tamamlandı (${animationSteps.length} adım)\n`);
      } else {
        setOutput(prev => prev + `\n⚠ Hiçbir hareket oluşturulamadı\n`);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Bilinmeyen hata');
      setOutput(prev => prev + `\n✗ HATA: ${err instanceof Error ? err.message : String(err)}\n`);
    } finally {
      setIsRunning(false);
      setCurrentLine(null);
    }
  }, [code, isReady, pyodide, parseScript, getCurrentEndEffectorPosition, calculateIK, updateJointValue, joints, setAnimationSequence, setCurrentAnimationStep, setIsAnimating]);

  // Script'i durdur
  const stopScript = useCallback(() => {
    setIsRunning(false);
    setIsAnimating(false);
    setCurrentLine(null);
    setOutput(prev => prev + '\n⏹ Script durduruldu\n');
  }, [setIsAnimating]);

  return (
    <div className="script-panel">
      <div className="script-header">
        <h3>Robot Kontrol Scripti</h3>
        <div className="script-actions">
          <button
            onClick={executeScript}
            disabled={isRunning || !isReady}
            className="run-script-btn"
          >
            {isRunning ? 'Çalışıyor...' : '▶ Çalıştır'}
          </button>
          <button
            onClick={stopScript}
            disabled={!isRunning}
            className="stop-script-btn"
          >
            ⏹ Durdur
          </button>
        </div>
      </div>

      <div className="script-editor-container">
        <div className="script-editor-wrapper">
          <Editor
            height="100%"
            width="100%"
            defaultLanguage="python"
            loading={<div style={{ color: '#fff', padding: '20px' }}>Editör yükleniyor...</div>}
            value={code}
            onChange={(value) => setCode(value || '')}
            theme="vs-dark"
            options={{
              minimap: { enabled: false },
              fontSize: 14,
              lineNumbers: 'on',
              scrollBeyondLastLine: false,
              automaticLayout: true,
              tabSize: 2,
              wordWrap: 'on',
              readOnly: isRunning,
              padding: { top: 12, bottom: 12 },
              suggestOnTriggerCharacters: true,
              quickSuggestions: true,
              formatOnPaste: true,
              formatOnType: true,
            }}
            onMount={(editor, monaco) => {
              editorRef.current = editor;
              // Özel syntax için tokenization tanımla
              if (monaco) {
                monaco.languages.setMonarchTokensProvider('python', {
                  tokenizer: {
                    root: [
                      [/#.*$/, 'comment'],
                      [/move_to|move_joint|wait|set_speed|move_linear|move_circular/, 'keyword'],
                      [/['"][^'"]*['"]/, 'string'],
                      [/\d+\.?\d*/, 'number'],
                      [/[()]/, 'delimiter'],
                    ],
                  },
                });
              }
            }}
          />
        </div>
      </div>

      <div className="script-output">
        <div className="script-section-header" onClick={() => setShowOutput(!showOutput)}>
          <h4>Çıktı</h4>
          <svg 
            width="16" 
            height="16" 
            viewBox="0 0 24 24" 
            fill="none" 
            stroke="currentColor" 
            strokeWidth="2"
            style={{ 
              transform: showOutput ? 'rotate(180deg)' : 'rotate(0deg)',
              transition: 'transform 0.2s ease'
            }}
          >
            <path d="M6 9l6 6 6-6"/>
          </svg>
        </div>
        {showOutput && (
          <div className="output-content">
            {error && <div className="output-error">{error}</div>}
            <pre style={{ 
              margin: 0, 
              whiteSpace: 'pre-wrap', 
              fontFamily: 'monospace', 
              fontSize: '12px',
              wordWrap: 'break-word',
              overflowWrap: 'break-word',
              maxHeight: '100%',
              overflow: 'auto'
            }}>
              {output || 'Script çıktısı burada görünecek...'}
            </pre>
          </div>
        )}
      </div>

      <div className="script-help">
        <div className="script-section-header" onClick={() => setShowHelp(!showHelp)}>
          <h4>Kullanılabilir Komutlar</h4>
          <svg 
            width="16" 
            height="16" 
            viewBox="0 0 24 24" 
            fill="none" 
            stroke="currentColor" 
            strokeWidth="2"
            style={{ 
              transform: showHelp ? 'rotate(180deg)' : 'rotate(0deg)',
              transition: 'transform 0.2s ease'
            }}
          >
            <path d="M6 9l6 6 6-6"/>
          </svg>
        </div>
        {showHelp && (
          <div className="help-content">
          <div className="help-item">
            <code>move_to(x, y, z)</code>
            <span>End-effector'ı belirtilen relative pozisyona hareket ettir</span>
          </div>
          <div className="help-item">
            <code>move_joint('joint_name', angle)</code>
            <span>Belirtilen joint'i belirtilen açıya hareket ettir</span>
          </div>
          <div className="help-item">
            <code>wait(seconds)</code>
            <span>Belirtilen süre kadar bekle</span>
          </div>
          <div className="help-item">
            <code>set_speed(speed)</code>
            <span>Hareket hızını ayarla (0.1 - 1.0)</span>
          </div>
          <div className="help-item">
            <code>move_linear(x, y, z)</code>
            <span>End-effector'ı lineer olarak relative pozisyona hareket ettir</span>
          </div>
          <div className="help-item">
            <code>move_circular(center_x, center_y, center_z, angle)</code>
            <span>Dairesel hareket yap</span>
          </div>
        </div>
        )}
      </div>
    </div>
  );
};

