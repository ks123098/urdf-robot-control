import { useState, useEffect, useCallback, useRef } from 'react';
import { useURDFStore } from '../store/urdfStore';
import { usePyodide } from '../hooks/usePyodide';
import { parsePythonScript, formatMovementReport, type ParsedMovement } from '../utils/pythonScriptParser';
import type { SavedAnimation } from '../store/urdfStore';
import { useVideoRecorder } from '../hooks/useVideoRecorder';
import { captureScreenshot } from '../utils/screenshot';

interface SimulationStatus {
  is_running: boolean;
  is_paused: boolean;
  current_step: number;
  total_steps: number;
  simulation_speed: number;
}

export const SimulationPanel = () => {
  const { 
    joints, 
    urdfUrl, 
    animationSequence,
    isAnimating,
    currentAnimationStep,
    setAnimationSequence, 
    setIsAnimating, 
    setCurrentAnimationStep,
    updateJointValue,
    exportAnimationToJSON,
    importAnimationFromFile,
    loadAnimation,
    canvasRef
  } = useURDFStore();
  
  const videoRecorder = useVideoRecorder(canvasRef);
  const { pyodide, isReady, isLoading, error: pyodideError, runPython, setPythonVariable, getPythonVariable } = usePyodide();
  
  const [simulationMode, setSimulationMode] = useState<'server' | 'browser'>('browser');
  const [pythonScript, setPythonScript] = useState<string>('');
  const [pythonScriptFile, setPythonScriptFile] = useState<File | null>(null);
  const [isScriptLoaded, setIsScriptLoaded] = useState(false);
  const [parsedMovements, setParsedMovements] = useState<ParsedMovement[]>([]);
  const [movementReport, setMovementReport] = useState<string>('');
  const [showSaveDialog, setShowSaveDialog] = useState(false);
  const [animationName, setAnimationName] = useState('');
  const [animationDescription, setAnimationDescription] = useState('');
  
  const [isConnected, setIsConnected] = useState(false);
  const [status, setStatus] = useState<SimulationStatus>({
    is_running: false,
    is_paused: false,
    current_step: 0,
    total_steps: 0,
    simulation_speed: 1.0,
  });
  const [serverUrl, setServerUrl] = useState('http://localhost:8765');
  const wsRef = useRef<WebSocket | null>(null);
  const statusIntervalRef = useRef<number | null>(null);
  const simulationRef = useRef<any>(null);
  const jointHistoryRef = useRef<Array<Record<string, number>>>([]);

  const connectToServer = useCallback(() => {
    try {
      // HTTP URL'den WebSocket URL'i oluştur
      const url = new URL(serverUrl);
      const wsUrl = `ws://${url.hostname}:8766`;
      const ws = new WebSocket(wsUrl);
      
      ws.onopen = () => {
        setIsConnected(true);
        wsRef.current = ws;
        // Status'u düzenli olarak al
        statusIntervalRef.current = window.setInterval(() => {
          if (ws.readyState === WebSocket.OPEN) {
            ws.send(JSON.stringify({ command: 'get_status' }));
          }
        }, 500);
      };

      ws.onmessage = (event) => {
        try {
          const data = JSON.parse(event.data);
          if (data.type === 'status') {
            setStatus(data.data);
          }
        } catch (e) {
          console.error('WebSocket mesaj hatası:', e);
        }
      };

      ws.onerror = (error) => {
        console.error('WebSocket hatası:', error);
        setIsConnected(false);
      };

      ws.onclose = () => {
        setIsConnected(false);
        if (statusIntervalRef.current) {
          clearInterval(statusIntervalRef.current);
        }
      };
    } catch (error) {
      console.error('Bağlantı hatası:', error);
      alert('Sunucuya bağlanılamadı. Python sunucusunun çalıştığından emin olun.');
    }
  }, [serverUrl]);

  const disconnect = useCallback(() => {
    if (wsRef.current) {
      wsRef.current.close();
      wsRef.current = null;
    }
    if (statusIntervalRef.current) {
      clearInterval(statusIntervalRef.current);
    }
    setIsConnected(false);
  }, []);

  const sendCommand = useCallback((command: string, data?: any) => {
    if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify({ command, ...data }));
    } else {
      // WebSocket yoksa HTTP API kullan
      const method = command === 'get_status' ? 'GET' : 'POST';
      const endpoint = command.replace('_', '-');
      fetch(`${serverUrl}/api/${endpoint}`, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: method === 'POST' ? JSON.stringify(data || {}) : undefined,
      })
        .then((res) => res.json())
        .then((result) => {
          if (result.data) setStatus(result.data);
        })
        .catch((err) => console.error('API hatası:', err));
    }
  }, [serverUrl]);

  // Python script yükleme ve parse etme
  const handlePythonScriptLoad = useCallback(async (file: File) => {
    const text = await file.text();
    setPythonScript(text);
    setPythonScriptFile(file);
    setIsScriptLoaded(true);
    
    // Script'i parse et ve hareketleri çıkar
    const movements = parsePythonScript(text);
    setParsedMovements(movements);
    setMovementReport(formatMovementReport(movements));
    
    // Animasyon dizisini store'a kaydet
    const animationSteps = movements.map((movement, index) => ({
      step: index + 1,
      jointAngles: movement.jointAngles,
      description: movement.description,
    }));
    setAnimationSequence(animationSteps);
  }, [setAnimationSequence]);

  // Pyodide ile Python scriptini çalıştır
  const initializeBrowserSimulation = useCallback(async () => {
    if (!pyodide || !isReady || !urdfUrl || !pythonScript) return;

    try {
      // URDF dosyasını oku
      const urdfResponse = await fetch(urdfUrl);
      const urdfContent = await urdfResponse.text();

      // Forward kinematics modülünü yükle (public klasöründen)
      const fkModuleResponse = await fetch('/forward_kinematics_browser.py');
      let fkModuleCode = '';
      try {
        fkModuleCode = await fkModuleResponse.text();
      } catch {
        // Eğer dosya yoksa, inline kod kullan
        fkModuleCode = `
import json
from typing import Dict, List
import math

class Transform3D:
    @staticmethod
    def rotation_x(angle: float) -> List[List[float]]:
        c, s = math.cos(angle), math.sin(angle)
        return [[1, 0, 0, 0], [0, c, -s, 0], [0, s, c, 0], [0, 0, 0, 1]]
    
    @staticmethod
    def rotation_z(angle: float) -> List[List[float]]:
        c, s = math.cos(angle), math.sin(angle)
        return [[c, -s, 0, 0], [s, c, 0, 0], [0, 0, 1, 0], [0, 0, 0, 1]]
    
    @staticmethod
    def translation(x: float, y: float, z: float) -> List[List[float]]:
        return [[1, 0, 0, x], [0, 1, 0, y], [0, 0, 1, z], [0, 0, 0, 1]]
    
    @staticmethod
    def multiply(a: List[List[float]], b: List[List[float]]) -> List[List[float]]:
        result = [[0 for _ in range(4)] for _ in range(4)]
        for i in range(4):
            for j in range(4):
                for k in range(4):
                    result[i][j] += a[i][k] * b[k][j]
        return result

class URDFForwardKinematicsBrowser:
    def __init__(self, urdf_data: str):
        self.urdf_data = urdf_data
        self.joint_angles: Dict[str, float] = {}
        self.link_transforms: Dict[str, List[List[float]]] = {}
        self._parse_urdf()
    
    def _parse_urdf(self):
        import re
        joint_pattern = r'<joint\\s+name="([^"]+)"[^>]*>.*?<parent\\s+link="([^"]+)"[^>]*>.*?<child\\s+link="([^"]+)"[^>]*>.*?<origin\\s+xyz="([^"]+)"\\s+rpy="([^"]+)"[^>]*>.*?<axis\\s+xyz="([^"]+)"[^>]*>.*?</joint>'
        joints = re.findall(joint_pattern, self.urdf_data, re.DOTALL)
        self.joint_info = {}
        for match in joints:
            name, parent, child, xyz, rpy, axis = match
            xyz_values = [float(x) for x in xyz.split()]
            rpy_values = [float(x) for x in rpy.split()]
            axis_values = [float(x) for x in axis.split()]
            self.joint_info[name] = {'parent': parent, 'child': child, 'origin_xyz': xyz_values, 'origin_rpy': rpy_values, 'axis': axis_values}
    
    def set_joint_angles(self, joint_angles: Dict[str, float]):
        self.joint_angles.update(joint_angles)
        self._compute_forward_kinematics()
    
    def _compute_forward_kinematics(self):
        root_links = set()
        child_links = set()
        for joint in self.joint_info.values():
            root_links.add(joint['parent'])
            child_links.add(joint['child'])
        root_link = list(root_links - child_links)[0] if (root_links - child_links) else list(root_links)[0]
        identity = [[1, 0, 0, 0], [0, 1, 0, 0], [0, 0, 1, 0], [0, 0, 0, 1]]
        self.link_transforms = {root_link: identity}
        self._compute_link_transform(root_link, identity)
    
    def _compute_link_transform(self, link_name: str, parent_transform: List[List[float]]):
        for joint_name, joint_info in self.joint_info.items():
            if joint_info['parent'] == link_name:
                child_link = joint_info['child']
                x, y, z = joint_info['origin_xyz']
                roll, pitch, yaw = joint_info['origin_rpy']
                T = Transform3D.translation(x, y, z)
                Rz = Transform3D.rotation_z(yaw)
                Ry = Transform3D.rotation_y(pitch) if hasattr(Transform3D, 'rotation_y') else [[1,0,0,0],[0,1,0,0],[0,0,1,0],[0,0,0,1]]
                Rx = Transform3D.rotation_x(roll)
                R = Transform3D.multiply(Transform3D.multiply(Rz, Ry), Rx)
                joint_angle = self.joint_angles.get(joint_name, 0.0)
                axis = joint_info['axis']
                if abs(axis[0]) > 0.9:
                    R_joint = Transform3D.rotation_x(joint_angle)
                elif abs(axis[1]) > 0.9:
                    R_joint = Transform3D.rotation_y(joint_angle) if hasattr(Transform3D, 'rotation_y') else [[1,0,0,0],[0,1,0,0],[0,0,1,0],[0,0,0,1]]
                else:
                    R_joint = Transform3D.rotation_z(joint_angle)
                origin_transform = Transform3D.multiply(T, R)
                joint_transform = Transform3D.multiply(origin_transform, R_joint)
                child_transform = Transform3D.multiply(parent_transform, joint_transform)
                self.link_transforms[child_link] = child_transform
                self._compute_link_transform(child_link, child_transform)
    
    def get_link_poses(self) -> Dict[str, Dict]:
        poses = {}
        for link_name, transform in self.link_transforms.items():
            position = [transform[0][3], transform[1][3], transform[2][3]]
            poses[link_name] = {'position': position, 'orientation': [0, 0, 0, 1], 'transform': transform}
        return poses
        `;
      }

      // Python kodunu çalıştır
      await runPython(fkModuleCode);
      
      // Kullanıcı scriptini çalıştır
      await runPython(pythonScript);

      // URDF içeriğini Python'a aktar
      setPythonVariable('urdf_content', urdfContent);
      
      // Simülasyonu başlat
      await runPython(`
import json
from forward_kinematics_browser import URDFForwardKinematicsBrowser

# Simülasyon instance'ı oluştur
simulation = URDFForwardKinematicsBrowser(urdf_content)
simulation_initialized = True
      `);

      simulationRef.current = {
        set_joint_angles: async (joints: Record<string, number>) => {
          await runPython(`
simulation.set_joint_angles(${JSON.stringify(joints)})
link_poses = simulation.get_link_poses()
          `);
          return getPythonVariable('link_poses');
        },
        get_link_poses: () => getPythonVariable('link_poses'),
      };

      setIsConnected(true);
      setStatus((prev) => ({ ...prev, is_running: true }));
    } catch (err) {
      console.error('Python simülasyon hatası:', err);
      alert('Python scripti çalıştırılamadı: ' + (err instanceof Error ? err.message : String(err)));
    }
  }, [pyodide, isReady, urdfUrl, pythonScript, runPython, setPythonVariable, getPythonVariable]);

  const sendJointAngles = useCallback(async () => {
    const jointAngles: Record<string, number> = {};
    joints.forEach((joint) => {
      jointAngles[joint.name] = joint.value;
    });

    if (simulationMode === 'browser' && simulationRef.current) {
      // Browser modunda Python ile hesapla
      try {
        await simulationRef.current.set_joint_angles(jointAngles);
        // Geçmişe ekle
        jointHistoryRef.current.push({ ...jointAngles });
        if (jointHistoryRef.current.length > 1000) {
          jointHistoryRef.current.shift();
        }
        setStatus((prev) => ({
          ...prev,
          current_step: jointHistoryRef.current.length - 1,
          total_steps: jointHistoryRef.current.length,
        }));
      } catch (err) {
        console.error('Joint açıları gönderilemedi:', err);
      }
    } else {
      // Server modunda
      sendCommand('set_joints', { joints: jointAngles });
    }
  }, [joints, simulationMode, sendCommand]);

  useEffect(() => {
    // Joint'ler değiştiğinde simulasyona gönder
    if (status.is_running && !status.is_paused) {
      sendJointAngles();
    }
  }, [joints, status.is_running, status.is_paused, sendJointAngles]);

  useEffect(() => {
    return () => {
      disconnect();
    };
  }, [disconnect]);

  const handleStartBrowserSimulation = useCallback(async () => {
    if (!pythonScript) {
      alert('Lütfen önce Python scriptini yükleyin');
      return;
    }
    await initializeBrowserSimulation();
  }, [pythonScript, initializeBrowserSimulation]);

  const handleBrowserStepForward = useCallback(() => {
    if (status.current_step < jointHistoryRef.current.length - 1) {
      const newStep = status.current_step + 1;
      setStatus((prev) => ({ ...prev, current_step: newStep }));
      if (simulationRef.current) {
        simulationRef.current.set_joint_angles(jointHistoryRef.current[newStep]);
      }
    }
  }, [status.current_step]);

  const handleBrowserStepBackward = useCallback(() => {
    if (status.current_step > 0) {
      const newStep = status.current_step - 1;
      setStatus((prev) => ({ ...prev, current_step: newStep }));
      if (simulationRef.current) {
        simulationRef.current.set_joint_angles(jointHistoryRef.current[newStep]);
      }
    }
  }, [status.current_step]);

  // Animasyonu başlat
  const handleStartAnimation = useCallback(() => {
    if (parsedMovements.length === 0) {
      alert('Hareket bulunamadı!');
      return;
    }
    
    setIsAnimating(true);
    setCurrentAnimationStep(0);
    setStatus((prev) => ({ ...prev, is_running: true, total_steps: parsedMovements.length }));
  }, [parsedMovements, setIsAnimating, setCurrentAnimationStep]);

  // Video player kontrolleri
  const handlePlayPause = useCallback(() => {
    if (animationSequence.length === 0) return;
    
    if (isAnimating) {
      setIsAnimating(false);
    } else {
      // Eğer son adımdaysa baştan başlat
      if (currentAnimationStep >= animationSequence.length - 1) {
        setCurrentAnimationStep(0);
      }
      setIsAnimating(true);
    }
  }, [isAnimating, currentAnimationStep, animationSequence, setIsAnimating, setCurrentAnimationStep]);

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
    if (step >= 0 && step < animationSequence.length) {
      setCurrentAnimationStep(step);
      const stepData = animationSequence[step];
      if (stepData) {
        Object.entries(stepData.jointAngles).forEach(([jointName, angle]) => {
          updateJointValue(jointName, angle);
        });
      }
    }
  }, [animationSequence, setCurrentAnimationStep, updateJointValue]);

  const handleRestart = useCallback(() => {
    setCurrentAnimationStep(0);
    setIsAnimating(true);
    const firstStep = animationSequence[0];
    if (firstStep) {
      Object.entries(firstStep.jointAngles).forEach(([jointName, angle]) => {
        updateJointValue(jointName, angle);
      });
    }
  }, [animationSequence, setCurrentAnimationStep, setIsAnimating, updateJointValue]);

  return (
    <div className="simulation-panel">
      <h3>Simülasyon Kontrolü</h3>

      {/* Simülasyon Modu Seçimi */}
      <div className="simulation-mode-selector">
        <label className="mode-option">
          <input
            type="radio"
            name="simMode"
            value="browser"
            checked={simulationMode === 'browser'}
            onChange={(e) => setSimulationMode(e.target.value as 'browser' | 'server')}
          />
          <span>Tarayıcı (Python Script)</span>
        </label>
        <label className="mode-option">
          <input
            type="radio"
            name="simMode"
            value="server"
            checked={simulationMode === 'server'}
            onChange={(e) => setSimulationMode(e.target.value as 'browser' | 'server')}
          />
          <span>Sunucu (Python Server)</span>
        </label>
      </div>

      {simulationMode === 'browser' && (
        <div className="python-script-upload">
          <h4>Python Script Yükle</h4>
          <div className="script-upload-area">
            {!pythonScriptFile ? (
              <label className="script-upload-button">
                <input
                  type="file"
                  accept=".py"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (file) handlePythonScriptLoad(file);
                  }}
                  style={{ display: 'none' }}
                />
                <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor">
                  <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"></path>
                  <polyline points="14 2 14 8 20 8"></polyline>
                  <line x1="16" y1="13" x2="8" y2="13"></line>
                  <line x1="16" y1="17" x2="8" y2="17"></line>
                </svg>
                Python Script Seç (.py)
              </label>
            ) : (
              <div className="script-info">
                <span className="script-name">{pythonScriptFile.name}</span>
                <button
                  onClick={() => {
                    setPythonScript('');
                    setPythonScriptFile(null);
                    setIsScriptLoaded(false);
                  }}
                  className="remove-script-btn"
                >
                  ✕
                </button>
              </div>
            )}
          </div>
          {pyodideError && (
            <div className="error-message">Pyodide Hatası: {pyodideError}</div>
          )}
          {isLoading && <div className="loading-message">Pyodide yükleniyor...</div>}
          {isReady && !isScriptLoaded && (
            <div className="info-message">Python scriptini yükleyin</div>
          )}
          
          {isScriptLoaded && parsedMovements.length > 0 && (
            <div className="movement-report">
              <h4>Hareket Raporu</h4>
              <div className="report-content">
                <pre>{movementReport}</pre>
              </div>
              <div className="animation-actions">
                <button
                  onClick={handleStartAnimation}
                  className="start-animation-btn"
                  disabled={!isReady}
                >
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor">
                    <path d="M8 5v14l11-7z" />
                  </svg>
                  Simülasyonu Başlat
                </button>
                <button
                  onClick={() => setShowSaveDialog(true)}
                  className="save-animation-btn"
                  disabled={animationSequence.length === 0}
                  title="Animasyonu Kaydet"
                >
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor">
                    <path d="M19 12v7H5v-7H3v7c0 1.1.9 2 2 2h14c1.1 0 2-.9 2-2v-7h-2zm-6 .67l2.59-2.58L17 11.5l-5 5-5-5 1.41-1.41L11 12.67V3h2z"/>
                  </svg>
                  Kaydet
                </button>
                <label className="load-animation-btn" title="Animasyon Yükle">
                  <input
                    type="file"
                    accept=".json"
                    onChange={async (e) => {
                      const file = e.target.files?.[0];
                      if (file) {
                        const animation = await importAnimationFromFile(file);
                        if (animation) {
                          loadAnimation(animation);
                          setPythonScriptFile(null);
                          setIsScriptLoaded(false);
                        }
                      }
                    }}
                    style={{ display: 'none' }}
                  />
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor">
                    <path d="M19 9h-4V3H9v6H5l7 7 7-7zM5 18v2h14v-2H5z"/>
                  </svg>
                  Yükle
                </label>
              </div>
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
                      placeholder="Örn: Pick and Place Sequence"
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

          {/* Video Player Kontrolleri - Animasyon bittikten sonra */}
          {isScriptLoaded && animationSequence.length > 0 && (
            <div className="video-player-controls">
              <div className="player-header">
                <h4>Animasyon Kontrolü</h4>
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
                <span className="current-time">Adım {currentAnimationStep + 1}</span>
                <span className="separator">/</span>
                <span className="total-time">{animationSequence.length} Adım</span>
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
          
          {isScriptLoaded && parsedMovements.length === 0 && (
            <div className="warning-message">
              Script'te joint hareketi bulunamadı. Script formatını kontrol edin.
            </div>
          )}
        </div>
      )}

      {simulationMode === 'server' && (
        <div className="simulation-connection">
          <div className="connection-status">
            <span className={`status-indicator ${isConnected ? 'connected' : 'disconnected'}`}></span>
            <span>{isConnected ? 'Bağlı' : 'Bağlı Değil'}</span>
          </div>
          <div className="server-url-input">
            <input
              type="text"
              value={serverUrl}
              onChange={(e) => setServerUrl(e.target.value)}
              placeholder="http://localhost:8765"
              disabled={isConnected}
              className="url-input"
            />
            {!isConnected ? (
              <button onClick={connectToServer} className="connect-button">
                Bağlan
              </button>
            ) : (
              <button onClick={disconnect} className="disconnect-button">
                Bağlantıyı Kes
              </button>
            )}
          </div>
        </div>
      )}

      {((simulationMode === 'server' && isConnected) || (simulationMode === 'browser' && isConnected)) && (
        <>
          <div className="simulation-controls">
            <div className="control-buttons">
              <button
                onClick={simulationMode === 'browser' ? handleStartBrowserSimulation : () => sendCommand('start')}
                disabled={
                  (status.is_running && !status.is_paused) ||
                  (simulationMode === 'browser' && (!isReady || !pythonScript))
                }
                className="control-btn start-btn"
              >
                <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor">
                  <path d="M8 5v14l11-7z" />
                </svg>
                Başlat
              </button>
              <button
                onClick={() => sendCommand(status.is_paused ? 'resume' : 'pause')}
                disabled={!status.is_running}
                className="control-btn pause-btn"
              >
                <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor">
                  {status.is_paused ? (
                    <path d="M6 4h4v16H6V4zm8 0h4v16h-4V4z" />
                  ) : (
                    <path d="M6 4h4v16H6V4zm8 0h4v16h-4V4z" />
                  )}
                </svg>
                {status.is_paused ? 'Devam' : 'Duraklat'}
              </button>
              <button
                onClick={() => sendCommand('stop')}
                disabled={!status.is_running}
                className="control-btn stop-btn"
              >
                <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor">
                  <path d="M6 6h12v12H6z" />
                </svg>
                Durdur
              </button>
              <button
                onClick={() => {
                  if (simulationMode === 'browser') {
                    jointHistoryRef.current = [];
                    setStatus((prev) => ({ ...prev, current_step: 0, total_steps: 0 }));
                  } else {
                    sendCommand('reset');
                  }
                }}
                className="control-btn reset-btn"
              >
                <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor">
                  <path d="M17.65 6.35C16.2 4.9 14.21 4 12 4c-4.42 0-7.99 3.58-7.99 8s3.57 8 7.99 8c3.73 0 6.84-2.55 7.73-6h-2.08c-.82 2.33-3.04 4-5.65 4-3.31 0-6-2.69-6-6s2.69-6 6-6c1.66 0 3.14.69 4.22 1.78L13 11h7V4l-2.35 2.35z" />
                </svg>
                Sıfırla
              </button>
            </div>

            <div className="step-controls">
              <button
                onClick={simulationMode === 'browser' ? handleBrowserStepBackward : () => sendCommand('step_backward')}
                disabled={status.current_step === 0}
                className="step-btn"
              >
                <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor">
                  <path d="M15.41 7.41L14 6l-6 6 6 6 1.41-1.41L10.83 12z" />
                </svg>
                Geri
              </button>
              <span className="step-info">
                {status.current_step} / {status.total_steps}
              </span>
              <button
                onClick={simulationMode === 'browser' ? handleBrowserStepForward : () => sendCommand('step_forward')}
                disabled={status.current_step >= status.total_steps - 1}
                className="step-btn"
              >
                <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor">
                  <path d="M10 6L8.59 7.41 13.17 12l-4.58 4.59L10 18l6-6z" />
                </svg>
                İleri
              </button>
            </div>

            <div className="speed-control">
              <label>
                Hız: {status.simulation_speed.toFixed(1)}x
                <input
                  type="range"
                  min="0.1"
                  max="5"
                  step="0.1"
                  value={status.simulation_speed}
                  onChange={(e) =>
                    sendCommand('set-speed', { speed: parseFloat(e.target.value) })
                  }
                  className="speed-slider"
                />
              </label>
            </div>
          </div>

          <div className="simulation-status">
            <div className="status-item">
              <span className="status-label">Durum:</span>
              <span className={`status-value ${status.is_running ? 'running' : 'stopped'}`}>
                {status.is_running
                  ? status.is_paused
                    ? 'Duraklatıldı'
                    : 'Çalışıyor'
                  : 'Durduruldu'}
              </span>
            </div>
            <div className="status-item">
              <span className="status-label">Adım:</span>
              <span className="status-value">{status.current_step}</span>
            </div>
            <div className="status-item">
              <span className="status-label">Toplam:</span>
              <span className="status-value">{status.total_steps}</span>
            </div>
          </div>
        </>
      )}
    </div>
  );
};

