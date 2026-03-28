import { useState, useRef, useCallback } from 'react';
import { useURDFStore } from '../store/urdfStore';
import * as THREE from 'three';
import { STLLoader } from 'three/examples/jsm/loaders/STLLoader.js';
import { OBJLoader } from 'three/examples/jsm/loaders/OBJLoader.js';

export const STEPModelLoader = () => {
  const { stepModels, addSTEPModel, removeSTEPModel, updateSTEPModelPosition, updateSTEPModelRotation } = useURDFStore();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [loading, setLoading] = useState(false);

  const handleFileSelect = useCallback(async (file: File) => {
    const extension = file.name.split('.').pop()?.toLowerCase();
    
    // STEP dosyaları için şimdilik STL/OBJ loader kullanacağız
    // Gerçek STEP loader için özel bir kütüphane gerekir
    if (extension !== 'stp' && extension !== 'step' && extension !== 'stl' && extension !== 'obj') {
      alert('Lütfen .stp, .step, .stl veya .obj formatında bir dosya seçin!');
      return;
    }

    setLoading(true);
    try {
      const fileUrl = URL.createObjectURL(file);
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
        // STEP dosyası için şimdilik uyarı ver
        URL.revokeObjectURL(fileUrl);
        alert('STEP dosyası yükleme şu anda desteklenmiyor. Lütfen STL veya OBJ formatında bir dosya kullanın.');
        setLoading(false);
        return;
      }

      const modelId = `step-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;
      const stepModel: import('../store/urdfStore').STEPModel = {
        id: modelId,
        name: file.name,
        mesh,
        position: { x: 0, y: 0, z: 0 },
        rotation: { x: 0, y: 0, z: 0 },
        file,
      };

      addSTEPModel(stepModel);
    } catch (error) {
      console.error('Dosya yükleme hatası:', error);
      alert('Dosya yüklenirken hata oluştu: ' + (error instanceof Error ? error.message : String(error)));
    } finally {
      setLoading(false);
    }
  }, [addSTEPModel]);

  const handleFileInputChange = useCallback(
    (e: React.ChangeEvent<HTMLInputElement>) => {
      const file = e.target.files?.[0];
      if (file) {
        handleFileSelect(file);
      }
      // Input'u sıfırla ki aynı dosya tekrar seçilebilsin
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }
    },
    [handleFileSelect]
  );

  return (
    <div className="step-model-loader">
      <div className="step-model-loader-header">
        <h3>STEP/STL/OBJ Modelleri ({stepModels.length})</h3>
        <button
          className="btn-primary"
          onClick={() => fileInputRef.current?.click()}
          disabled={loading}
          style={{ fontSize: '0.875rem', padding: '0.5rem 1rem' }}
        >
          {loading ? 'Yükleniyor...' : '+ Model Ekle'}
        </button>
      </div>
      <input
        ref={fileInputRef}
        type="file"
        accept=".stp,.step,.stl,.obj"
        onChange={handleFileInputChange}
        style={{ display: 'none' }}
      />
      
      {stepModels.length === 0 ? (
        <p style={{ color: 'var(--text-tertiary)', fontSize: '0.875rem', textAlign: 'center', padding: '2rem 0' }}>
          Henüz model yüklenmedi. Model eklemek için yukarıdaki butona tıklayın.
        </p>
      ) : (
        <div className="step-models-list">
          {stepModels.map((model) => (
            <STEPModelControls
              key={model.id}
              model={model}
              onPositionChange={(position) => updateSTEPModelPosition(model.id, position)}
              onRotationChange={(rotation) => updateSTEPModelRotation(model.id, rotation)}
              onRemove={() => removeSTEPModel(model.id)}
            />
          ))}
        </div>
      )}
    </div>
  );
};

interface STEPModelControlsProps {
  model: import('../store/urdfStore').STEPModel;
  onPositionChange: (position: { x: number; y: number; z: number }) => void;
  onRotationChange: (rotation: { x: number; y: number; z: number }) => void;
  onRemove: () => void;
}

const STEPModelControls = ({
  model,
  onPositionChange,
  onRotationChange,
  onRemove,
}: STEPModelControlsProps) => {
  const [isExpanded, setIsExpanded] = useState(false);
  const [hoveredAxis, setHoveredAxis] = useState<string | null>(null);
  
  const positionMin = -10;
  const positionMax = 10;
  const rotationMin = -Math.PI;
  const rotationMax = Math.PI;

  const resetPosition = () => {
    onPositionChange({ x: 0, y: 0, z: 0 });
  };

  const resetRotation = () => {
    onRotationChange({ x: 0, y: 0, z: 0 });
  };

  const resetAll = () => {
    resetPosition();
    resetRotation();
  };

  const isPositionAtZero = 
    Math.abs(model.position.x) < 0.001 &&
    Math.abs(model.position.y) < 0.001 &&
    Math.abs(model.position.z) < 0.001;

  const isRotationAtZero = 
    Math.abs(model.rotation.x) < 0.001 &&
    Math.abs(model.rotation.y) < 0.001 &&
    Math.abs(model.rotation.z) < 0.001;

  const axes = [
    { key: 'x', label: 'X', position: model.position.x, rotation: model.rotation.x },
    { key: 'y', label: 'Y', position: model.position.y, rotation: model.rotation.y },
    { key: 'z', label: 'Z', position: model.position.z, rotation: model.rotation.z },
  ];

  return (
    <div className="step-model-control">
      <div 
        className="step-model-control-header"
        onClick={() => setIsExpanded(!isExpanded)}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flex: 1 }}>
          <span className="step-model-expand-icon">{isExpanded ? '▼' : '▶'}</span>
          <span className="step-model-name">{model.name}</span>
          <span className="step-model-type">(STEP/STL/OBJ)</span>
        </div>
        <div className="step-model-header-actions" onClick={(e) => e.stopPropagation()}>
          {(!isPositionAtZero || !isRotationAtZero) && (
            <button
              onClick={(e) => {
                e.stopPropagation();
                resetAll();
              }}
              className="reset-step-model-button"
              title="Tümünü sıfırla"
            >
              <svg
                width="14"
                height="14"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <polyline points="1 4 1 10 7 10"></polyline>
                <path d="M3.51 15a9 9 0 1 0 2.13-9.36L1 10"></path>
              </svg>
            </button>
          )}
          <button
            onClick={(e) => {
              e.stopPropagation();
              onRemove();
            }}
            className="remove-step-model-button"
            title="Kaldır"
          >
            <svg
              width="14"
              height="14"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <line x1="18" y1="6" x2="6" y2="18"></line>
              <line x1="6" y1="6" x2="18" y2="18"></line>
            </svg>
          </button>
        </div>
      </div>

      {isExpanded && (
        <div className="step-model-control-content">
          {/* Pozisyon Kontrolleri */}
          <div className="step-model-section">
            <div className="step-model-section-header">
              <span className="step-model-section-title">Pozisyon (m)</span>
              {!isPositionAtZero && (
                <button
                  onClick={resetPosition}
                  className="reset-step-model-button"
                  title="Pozisyonu sıfırla"
                >
                  <svg
                    width="12"
                    height="12"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  >
                    <polyline points="1 4 1 10 7 10"></polyline>
                    <path d="M3.51 15a9 9 0 1 0 2.13-9.36L1 10"></path>
                  </svg>
                </button>
              )}
            </div>
            {axes.map((axis) => (
          <div
            key={`pos-${axis.key}`}
            className="step-model-axis-control"
            onMouseEnter={() => setHoveredAxis(`pos-${axis.key}`)}
            onMouseLeave={() => setHoveredAxis(null)}
          >
            <label>
              <span className="step-model-axis-label">{axis.label}</span>
              <span className="step-model-axis-value">
                {axis.position.toFixed(3)}m
              </span>
            </label>
            <input
              type="range"
              min={positionMin}
              max={positionMax}
              step={0.01}
              value={axis.position}
              onChange={(e) =>
                onPositionChange({
                  ...model.position,
                  [axis.key]: parseFloat(e.target.value),
                })
              }
              className="step-model-slider"
            />
            <div className="step-model-limits">
              <span>{positionMin.toFixed(1)}</span>
              <span>{positionMax.toFixed(1)}</span>
            </div>
          </div>
          ))}
          </div>

          {/* Rotasyon Kontrolleri */}
          <div className="step-model-section">
            <div className="step-model-section-header">
              <span className="step-model-section-title">Rotasyon (radyan)</span>
              {!isRotationAtZero && (
                <button
                  onClick={resetRotation}
                  className="reset-step-model-button"
                  title="Rotasyonu sıfırla"
                >
                  <svg
                    width="12"
                    height="12"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  >
                    <polyline points="1 4 1 10 7 10"></polyline>
                    <path d="M3.51 15a9 9 0 1 0 2.13-9.36L1 10"></path>
                  </svg>
                </button>
              )}
            </div>
            {axes.map((axis) => (
          <div
            key={`rot-${axis.key}`}
            className="step-model-axis-control"
            onMouseEnter={() => setHoveredAxis(`rot-${axis.key}`)}
            onMouseLeave={() => setHoveredAxis(null)}
          >
            <label>
              <span className="step-model-axis-label">{axis.label}</span>
              <span className="step-model-axis-value">
                {axis.rotation.toFixed(3)} rad
                <span className="step-model-axis-value-deg">
                  {' '}({(axis.rotation * (180 / Math.PI)).toFixed(1)}°)
                </span>
              </span>
            </label>
            <input
              type="range"
              min={rotationMin}
              max={rotationMax}
              step={0.01}
              value={axis.rotation}
              onChange={(e) =>
                onRotationChange({
                  ...model.rotation,
                  [axis.key]: parseFloat(e.target.value),
                })
              }
              className="step-model-slider"
            />
            <div className="step-model-limits">
              <span>-π</span>
              <span>π</span>
            </div>
          </div>
          ))}
          </div>
        </div>
      )}
    </div>
  );
};

