import { useCallback, useRef, useState } from 'react';
import { useURDFStore } from '../store/urdfStore';
import * as THREE from 'three';
import { STLLoader } from 'three/examples/jsm/loaders/STLLoader.js';
import { OBJLoader } from 'three/examples/jsm/loaders/OBJLoader.js';

export const FileUploader = () => {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const meshFilesInputRef = useRef<HTMLInputElement>(null);
  const stepModelInputRef = useRef<HTMLInputElement>(null);
  const sceneFileInputRef = useRef<HTMLInputElement>(null);
  const { urdfUrl, setUrdfUrl, meshFiles, addMeshFiles, stepModels, addSTEPModel, exportSceneToJSON, importSceneFromFile } = useURDFStore();
  const [showMeshOption, setShowMeshOption] = useState(false);
  const [showStepModelOption, setShowStepModelOption] = useState(false);
  const [loadingStepModel, setLoadingStepModel] = useState(false);
  const [savingScene, setSavingScene] = useState(false);
  const [loadingScene, setLoadingScene] = useState(false);

  const handleFileSelect = useCallback(
    async (file: File) => {
      if (!file.name.endsWith('.urdf')) {
        alert('Lütfen geçerli bir .urdf dosyası seçin!');
        return;
      }

      // Dosyayı oku ve blob URL oluştur
      const fileUrl = URL.createObjectURL(file);
      setUrdfUrl(fileUrl);
    },
    [setUrdfUrl]
  );

  const handleDrop = useCallback(
    (e: React.DragEvent<HTMLDivElement>) => {
      e.preventDefault();
      const file = e.dataTransfer.files[0];
      if (file) {
        handleFileSelect(file);
      }
    },
    [handleFileSelect]
  );

  const handleDragOver = useCallback((e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
  }, []);

  const handleFileInputChange = useCallback(
    (e: React.ChangeEvent<HTMLInputElement>) => {
      const file = e.target.files?.[0];
      if (file) {
        handleFileSelect(file);
      }
    },
    [handleFileSelect]
  );

  const handleMeshFilesSelect = useCallback(
    async (e: React.ChangeEvent<HTMLInputElement>) => {
      const files = e.target.files;
      if (!files || files.length === 0) return;

      addMeshFiles(files);
    },
    [addMeshFiles]
  );

  const handleStepModelSelect = useCallback(
    async (file: File) => {
      const extension = file.name.split('.').pop()?.toLowerCase();
      
      if (extension !== 'stp' && extension !== 'step' && extension !== 'stl' && extension !== 'obj') {
        alert('Lütfen .stp, .step, .stl veya .obj formatında bir dosya seçin!');
        return;
      }

      setLoadingStepModel(true);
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
          setLoadingStepModel(false);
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
        setLoadingStepModel(false);
      }
    },
    [addSTEPModel]
  );

  const handleStepModelInputChange = useCallback(
    (e: React.ChangeEvent<HTMLInputElement>) => {
      const file = e.target.files?.[0];
      if (file) {
        handleStepModelSelect(file);
      }
      if (stepModelInputRef.current) {
        stepModelInputRef.current.value = '';
      }
    },
    [handleStepModelSelect]
  );

  return (
    <div className="header-bar">
      <div
        className="header-bar-button"
        onDrop={handleDrop}
        onDragOver={handleDragOver}
        onClick={() => fileInputRef.current?.click()}
      >
        <svg
          width="18"
          height="18"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"></path>
          <polyline points="17 8 12 3 7 8"></polyline>
          <line x1="12" y1="3" x2="12" y2="15"></line>
        </svg>
        <span>{urdfUrl ? 'URDF Değiştir' : 'URDF Yükle'}</span>
      </div>
      <input
        ref={fileInputRef}
        type="file"
        accept=".urdf"
        onChange={handleFileInputChange}
        style={{ display: 'none' }}
      />
      <button
        type="button"
        className="header-bar-button"
        onClick={() => meshFilesInputRef.current?.click()}
      >
        <svg
          width="18"
          height="18"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"></path>
          <polyline points="14 2 14 8 20 8"></polyline>
          <line x1="16" y1="13" x2="8" y2="13"></line>
          <line x1="16" y1="17" x2="8" y2="17"></line>
          <polyline points="10 9 9 9 8 9"></polyline>
        </svg>
        <span>Mesh Dosyaları</span>
        {meshFiles.size > 0 && <span className="header-bar-badge">{meshFiles.size}</span>}
      </button>
      <input
        ref={meshFilesInputRef}
        type="file"
        accept=".stl,.dae"
        multiple
        onChange={handleMeshFilesSelect}
        style={{ display: 'none' }}
      />
      <button
        type="button"
        className="header-bar-button"
        onClick={() => stepModelInputRef.current?.click()}
        disabled={loadingStepModel}
      >
        <svg
          width="18"
          height="18"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"></path>
          <polyline points="17 8 12 3 7 8"></polyline>
          <line x1="12" y1="3" x2="12" y2="15"></line>
        </svg>
        <span>{loadingStepModel ? 'Yükleniyor...' : 'STEP/STL/OBJ Model'}</span>
        {stepModels.length > 0 && <span className="header-bar-badge">{stepModels.length}</span>}
      </button>
      <input
        ref={stepModelInputRef}
        type="file"
        accept=".stp,.step,.stl,.obj"
        onChange={handleStepModelInputChange}
        style={{ display: 'none' }}
      />
      <button
        type="button"
        className="header-bar-button"
        onClick={async () => {
          const name = prompt('Sahne adı girin:');
          if (!name) return;
          const description = prompt('Açıklama (isteğe bağlı):');
          setSavingScene(true);
          try {
            await exportSceneToJSON(name, description || undefined);
            alert('Sahne başarıyla kaydedildi!');
          } catch (error) {
            console.error('Sahne kaydetme hatası:', error);
            alert('Sahne kaydedilirken hata oluştu: ' + (error instanceof Error ? error.message : String(error)));
          } finally {
            setSavingScene(false);
          }
        }}
        disabled={savingScene}
      >
        <svg
          width="18"
          height="18"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <path d="M19 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11l5 5v11a2 2 0 0 1-2 2z"></path>
          <polyline points="17 21 17 13 7 13 7 21"></polyline>
          <polyline points="7 3 7 8 15 8"></polyline>
        </svg>
        <span>{savingScene ? 'Kaydediliyor...' : 'Sahne Kaydet'}</span>
      </button>
      <button
        type="button"
        className="header-bar-button"
        onClick={() => sceneFileInputRef.current?.click()}
        disabled={loadingScene}
      >
        <svg
          width="18"
          height="18"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"></path>
          <polyline points="17 8 12 3 7 8"></polyline>
          <line x1="12" y1="3" x2="12" y2="15"></line>
        </svg>
        <span>{loadingScene ? 'Yükleniyor...' : 'Sahne Yükle'}</span>
      </button>
      <input
        ref={sceneFileInputRef}
        type="file"
        accept=".zip"
        onChange={async (e) => {
          const file = e.target.files?.[0];
          if (!file) return;
          setLoadingScene(true);
          try {
            const savedScene = await importSceneFromFile(file);
            if (savedScene) {
              alert('Sahne başarıyla yüklendi!');
            }
          } catch (error) {
            console.error('Sahne yükleme hatası:', error);
            alert('Sahne yüklenirken hata oluştu: ' + (error instanceof Error ? error.message : String(error)));
          } finally {
            setLoadingScene(false);
            if (sceneFileInputRef.current) {
              sceneFileInputRef.current.value = '';
            }
          }
        }}
        style={{ display: 'none' }}
      />
    </div>
  );
};

export const ResetButton = () => {
  const { urdfUrl, reset } = useURDFStore();
  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleReset = useCallback(() => {
    reset();
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  }, [reset]);

  if (!urdfUrl) {
    return null;
  }

  return (
    <button onClick={handleReset} className="header-bar-button header-bar-button-reset" title="Sıfırla">
      <svg
        width="18"
        height="18"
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
      <span>Sıfırla</span>
    </button>
  );
};

