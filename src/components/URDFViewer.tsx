import { useEffect, useRef, useState } from 'react';
import { Canvas, useThree } from '@react-three/fiber';
import { OrbitControls, Grid, PerspectiveCamera, Html } from '@react-three/drei';
import URDFLoader from 'urdf-loader';
import type { URDFRobot, URDFJoint, URDFLink } from 'urdf-loader';
import * as THREE from 'three';
import { STLLoader } from 'three/examples/jsm/loaders/STLLoader.js';
import { ColladaLoader } from 'three/examples/jsm/loaders/ColladaLoader.js';
import { useURDFStore } from '../store/urdfStore';

// Canvas ref'i almak için helper component
const CanvasRefSetter = () => {
  const { gl } = useThree();
  const { setCanvasRef } = useURDFStore();
  const canvasRef = useRef<React.RefObject<HTMLCanvasElement>>(null);

  useEffect(() => {
    if (gl.domElement) {
      const ref = { current: gl.domElement as HTMLCanvasElement };
      setCanvasRef(ref);
      canvasRef.current = ref;
    }
    return () => {
      setCanvasRef(null);
    };
  }, [gl.domElement, setCanvasRef]);

  return null;
};

const URDFScene = ({
  showAxes,
  axesOnly,
  showWorkspace,
}: {
  showAxes: boolean;
  axesOnly: boolean;
  showWorkspace: boolean;
}) => {
  const {
    robot,
    urdfUrl,
    joints,
    selectedLink,
    meshFiles,
    animationSequence,
    isAnimating,
    currentAnimationStep,
    pathPoints,
    visualizationPathPoints,
    waypoints,
    robotPosition,
    robotRotation,
    workspaceAnalysis,
    setRobot,
    setJoints,
    setLinks,
    updateJointValue,
    setIsAnimating,
    setCurrentAnimationStep,
    getJointLimitStatus,
    stepModels,
  } = useURDFStore();
  const robotRef = useRef<THREE.Object3D | null>(null);
  const originalMaterialsRef = useRef<Map<string, THREE.Material[]>>(
    new Map()
  );
  const linkAxesRefs = useRef<Map<string, THREE.AxesHelper>>(new Map());
  const jointAxesRefs = useRef<Map<string, THREE.AxesHelper>>(new Map());
  const meshVisibilityRef = useRef<Map<string, boolean>>(new Map());

  useEffect(() => {
    if (!urdfUrl || robot) return;

    const loader = new URDFLoader();
    
    // Mesh dosyalarını yüklemek için custom loader
    if (meshFiles.size > 0) {
      loader.loadMeshCb = (
        url: string,
        manager: THREE.LoadingManager,
        onLoad: (mesh: THREE.Object3D, err?: Error) => void
      ) => {
        // URL'den dosya adını çıkar
        // package://package_name/meshes/visual/file.dae -> file.dae
        // veya meshes/collision/file.stl -> file.stl
        let normalizedUrl = url
          .replace(/^package:\/\/[^/]+\//, '') // package://package_name/ kısmını kaldır
          .replace(/^.*[\\/]meshes[\\/](visual|collision)[\\/]/, '') // meshes/visual/ veya meshes/collision/ kısmını kaldır
          .toLowerCase();

        // Dosya adını bul (path'in son kısmı)
        const fileName = normalizedUrl.split('/').pop() || normalizedUrl;
        
        // Mesh dosyalarında ara - hem tam ad hem de sadece dosya adı ile
        let foundFile = meshFiles.get(fileName);
        
        // Eğer bulunamazsa, tüm dosyalarda ara (case-insensitive)
        if (!foundFile) {
          for (const [storedFileName, file] of meshFiles.entries()) {
            if (storedFileName.toLowerCase() === fileName || 
                storedFileName.toLowerCase().endsWith(fileName)) {
              foundFile = file;
              break;
            }
          }
        }
        
        // Debug için console log
        if (!foundFile) {
          console.warn(`Mesh dosyası bulunamadı: ${fileName} (URL: ${url})`);
          console.log('Mevcut mesh dosyaları:', Array.from(meshFiles.keys()));
        }

        if (foundFile) {
          // Dosyayı blob URL'e dönüştür ve yükle
          const fileUrl = URL.createObjectURL(foundFile);
          const fileExtension = foundFile.name.split('.').pop()?.toLowerCase();

          if (fileExtension === 'dae') {
            // Collada loader
            const colladaLoader = new ColladaLoader(manager);
            colladaLoader.load(
              fileUrl,
              (result: any) => {
                URL.revokeObjectURL(fileUrl);
                
                // ROS coordinate system (Z-up) -> Three.js (Y-up) dönüşümü
                // DAE modellerini -90 derece X ekseni etrafında döndür
                if (result.scene) {
                  result.scene.rotation.x = -Math.PI / 2;
                }
                
                onLoad(result.scene);
              },
              undefined,
              (error: unknown) => {
                URL.revokeObjectURL(fileUrl);
                onLoad(
                  new THREE.Object3D(),
                  error instanceof Error ? error : new Error(String(error))
                );
              }
            );
          } else if (fileExtension === 'stl') {
            // STL loader
            const stlLoader = new STLLoader(manager);
            stlLoader.load(
              fileUrl,
              (geometry: THREE.BufferGeometry) => {
                URL.revokeObjectURL(fileUrl);
                
                // ROS coordinate system (Z-up) -> Three.js (Y-up) dönüşümü
                // STL modellerini -90 derece X ekseni etrafında döndür
                geometry.rotateX(-Math.PI / 2);
                
                const material = new THREE.MeshStandardMaterial({
                  color: 0x888888,
                });
                const mesh = new THREE.Mesh(geometry, material);
                onLoad(mesh);
              },
              undefined,
              (error: unknown) => {
                URL.revokeObjectURL(fileUrl);
                onLoad(
                  new THREE.Object3D(),
                  error instanceof Error ? error : new Error(String(error))
                );
              }
            );
          } else {
            URL.revokeObjectURL(fileUrl);
            onLoad(
              new THREE.Object3D(),
              new Error(`Desteklenmeyen dosya formatı: ${fileExtension}`)
            );
          }
        } else {
          // Dosya bulunamadı, default loader'ı kullan
          const defaultLoader = new ColladaLoader(manager);
          defaultLoader.load(
            url,
            (result: any) => {
              onLoad(result.scene);
            },
            undefined,
            (error: unknown) => {
              onLoad(
                new THREE.Object3D(),
                error instanceof Error ? error : new Error(String(error))
              );
            }
          );
        }
      };
    } else {
      loader.packages = {};
    }

    loader.load(
      urdfUrl,
      (loadedRobot: URDFRobot) => {
        // ROS coordinate system (Z-up) -> Three.js (Y-up) dönüşümü
        // Robot'un rotasyonu artık transform group içinde uygulanıyor
        setRobot(loadedRobot);
        robotRef.current = loadedRobot;

        // Orijinal material'leri sakla
        Object.values(loadedRobot.links).forEach((link: URDFLink) => {
          link.traverse((child: THREE.Object3D) => {
            if (child instanceof THREE.Mesh && child.material) {
              const materials = Array.isArray(child.material)
                ? child.material
                : [child.material];
              originalMaterialsRef.current.set(link.urdfName, materials);
            }
          });
        });

        // Joints ve links bilgilerini çıkar
        const jointList: Array<{
          name: string;
          type: string;
          lower?: number;
          upper?: number;
          value: number;
          initialValue: number;
        }> = [];
        const linkList: Array<{ name: string }> = [];

        Object.values(loadedRobot.joints).forEach((joint: URDFJoint) => {
          const limits = joint.limit;
          const initialValue = joint.angle || 0;
          jointList.push({
            name: joint.urdfName,
            type: joint.jointType,
            lower: limits?.lower,
            upper: limits?.upper,
            value: initialValue,
            initialValue: initialValue,
          });
        });

        Object.values(loadedRobot.links).forEach((link: URDFLink) => {
          linkList.push({ name: link.urdfName });
        });

        setJoints(jointList);
        setLinks(linkList);
      },
      undefined,
      (error: Error) => {
        console.error('URDF yükleme hatası:', error);
        alert('URDF dosyası yüklenirken hata oluştu: ' + error.message);
      }
    );
  }, [urdfUrl, robot, meshFiles, setRobot, setJoints, setLinks]);

  // Joint değerlerini güncelle
  useEffect(() => {
    if (!robot || !robotRef.current) return;

    joints.forEach((joint) => {
      const urdfJoint = robot.joints[joint.name];
      if (urdfJoint) {
        try {
          urdfJoint.setJointValue(joint.value);
        } catch (error) {
          console.warn(`Joint ${joint.name} güncellenirken hata:`, error);
        }
      }
    });
  }, [joints, robot]);

  // Animasyon çalıştırma
  useEffect(() => {
    if (!isAnimating || animationSequence.length === 0) return;

    const currentStep = animationSequence[currentAnimationStep];
    if (!currentStep) {
      setIsAnimating(false);
      return;
    }

    // Joint değerlerini güncelle
    Object.entries(currentStep.jointAngles).forEach(([jointName, angle]) => {
      updateJointValue(jointName, angle);
    });

    // Bir sonraki adıma geç
    const timer = setTimeout(() => {
      if (currentAnimationStep < animationSequence.length - 1) {
        setCurrentAnimationStep(currentAnimationStep + 1);
      } else {
        setIsAnimating(false);
      }
    }, 50); // 50ms bekle (daha hızlı animasyon)

    return () => clearTimeout(timer);
  }, [isAnimating, currentAnimationStep, animationSequence, updateJointValue, setIsAnimating, setCurrentAnimationStep]);

  // Eksenleri ekle/kaldır ve mesh görünürlüğünü ayarla
  useEffect(() => {
    if (!robot) return;

    // Link eksenleri
    Object.values(robot.links).forEach((link: URDFLink) => {
      if (showAxes) {
        // Eksen ekle (link'in origin'inde)
        if (!linkAxesRefs.current.has(link.urdfName)) {
          // Link'in boyutuna göre eksen boyutunu ayarla
          const box = new THREE.Box3().setFromObject(link);
          const size = box.getSize(new THREE.Vector3());
          const maxSize = Math.max(size.x, size.y, size.z);
          const axesSize = Math.max(0.02, maxSize * 0.08);

          const axes = new THREE.AxesHelper(axesSize);
          axes.visible = true;
          link.add(axes);
          linkAxesRefs.current.set(link.urdfName, axes);
        }
      } else {
        // Eksenleri kaldır
        const axes = linkAxesRefs.current.get(link.urdfName);
        if (axes) {
          link.remove(axes);
          axes.dispose();
          linkAxesRefs.current.delete(link.urdfName);
        }
      }

      // Mesh görünürlüğünü ayarla (sadece eksenler modu)
      link.traverse((child: THREE.Object3D) => {
        if (child instanceof THREE.Mesh) {
          if (axesOnly) {
            // Mesh görünürlüğünü sakla ve gizle
            if (!meshVisibilityRef.current.has(child.uuid)) {
              meshVisibilityRef.current.set(child.uuid, child.visible);
            }
            child.visible = false;
          } else {
            // Mesh görünürlüğünü geri yükle
            const wasVisible = meshVisibilityRef.current.get(child.uuid);
            if (wasVisible !== undefined) {
              child.visible = wasVisible;
              meshVisibilityRef.current.delete(child.uuid);
            }
          }
        }
      });
    });

    // Joint eksenleri
    Object.values(robot.joints).forEach((joint: URDFJoint) => {
      if (showAxes) {
        // Eksen ekle (joint'in origin'inde)
        let axes = jointAxesRefs.current.get(joint.urdfName);
        
        if (!axes) {
          // Joint'in parent link'ine bakarak boyut belirle
          const parent = joint.parent;
          let axesSize = 0.02;
          if (parent) {
            const box = new THREE.Box3().setFromObject(parent);
            const size = box.getSize(new THREE.Vector3());
            const maxSize = Math.max(size.x, size.y, size.z);
            axesSize = Math.max(0.02, maxSize * 0.05);
          }

          axes = new THREE.AxesHelper(axesSize);
          axes.visible = true;
          joint.add(axes);
          jointAxesRefs.current.set(joint.urdfName, axes);
        }
        
        // Limit durumuna göre eksen rengini güncelle
        const limitStatus = getJointLimitStatus(joint.urdfName);
        if (limitStatus && limitStatus.status !== 'normal') {
          // Eksen çizgilerini renklendir
          const children = axes.children as THREE.Line[];
          if (children && children.length >= 3) {
            // X ekseni (kırmızı)
            if (children[0] instanceof THREE.Line) {
              const material = children[0].material as THREE.LineBasicMaterial;
              if (limitStatus.isExceeded) {
                material.color.setHex(0xff0000); // Kırmızı
                material.opacity = 1.0;
              } else if (limitStatus.status === 'critical') {
                material.color.setHex(0xff6600); // Turuncu
                material.opacity = 1.0;
              } else if (limitStatus.status === 'warning') {
                material.color.setHex(0xffaa00); // Sarı-turuncu
                material.opacity = 0.9;
              }
            }
            // Y ekseni (yeşil) - limit durumunda kırmızımsı yap
            if (children[1] instanceof THREE.Line) {
              const material = children[1].material as THREE.LineBasicMaterial;
              if (limitStatus.isExceeded) {
                material.color.setHex(0xff0000);
                material.opacity = 1.0;
              } else if (limitStatus.status === 'critical') {
                material.color.setHex(0xff6600);
                material.opacity = 1.0;
              } else if (limitStatus.status === 'warning') {
                material.color.setHex(0xffaa00);
                material.opacity = 0.9;
              }
            }
            // Z ekseni (mavi) - limit durumunda kırmızımsı yap
            if (children[2] instanceof THREE.Line) {
              const material = children[2].material as THREE.LineBasicMaterial;
              if (limitStatus.isExceeded) {
                material.color.setHex(0xff0000);
                material.opacity = 1.0;
              } else if (limitStatus.status === 'critical') {
                material.color.setHex(0xff6600);
                material.opacity = 1.0;
              } else if (limitStatus.status === 'warning') {
                material.color.setHex(0xffaa00);
                material.opacity = 0.9;
              }
            }
          }
        } else {
          // Normal durumda varsayılan renkleri geri yükle
          const children = axes.children as THREE.Line[];
          if (children && children.length >= 3) {
            if (children[0] instanceof THREE.Line) {
              (children[0].material as THREE.LineBasicMaterial).color.setHex(0xff0000); // Kırmızı
              (children[0].material as THREE.LineBasicMaterial).opacity = 1.0;
            }
            if (children[1] instanceof THREE.Line) {
              (children[1].material as THREE.LineBasicMaterial).color.setHex(0x00ff00); // Yeşil
              (children[1].material as THREE.LineBasicMaterial).opacity = 1.0;
            }
            if (children[2] instanceof THREE.Line) {
              (children[2].material as THREE.LineBasicMaterial).color.setHex(0x0000ff); // Mavi
              (children[2].material as THREE.LineBasicMaterial).opacity = 1.0;
            }
          }
        }
      } else {
        // Eksenleri kaldır
        const axes = jointAxesRefs.current.get(joint.urdfName);
        if (axes) {
          joint.remove(axes);
          axes.dispose();
          jointAxesRefs.current.delete(joint.urdfName);
        }
      }
    });

    return () => {
      // Cleanup
      if (!showAxes) {
        linkAxesRefs.current.forEach((axes) => {
          axes.parent?.remove(axes);
          axes.dispose();
        });
        linkAxesRefs.current.clear();

        jointAxesRefs.current.forEach((axes) => {
          axes.parent?.remove(axes);
          axes.dispose();
        });
        jointAxesRefs.current.clear();
      }
    };
  }, [showAxes, axesOnly, robot, joints, getJointLimitStatus]);

  // Seçili link'i highlight et
  useEffect(() => {
    if (!robot) return;

    Object.values(robot.links).forEach((link: URDFLink) => {
      const isSelected = selectedLink === link.urdfName;
      link.traverse((child: THREE.Object3D) => {
        if (child instanceof THREE.Mesh && child.material) {
          if (isSelected) {
            // Highlight için material'i değiştir
            const highlightMaterial = new THREE.MeshStandardMaterial({
              color: 0x00ff00,
              emissive: 0x004400,
            });
            child.material = highlightMaterial;
          } else {
            // Orijinal material'e geri dön
            const originalMaterials = originalMaterialsRef.current.get(
              link.urdfName
            );
            if (originalMaterials) {
              child.material =
                originalMaterials.length === 1
                  ? originalMaterials[0]
                  : originalMaterials;
            }
          }
        }
      });
    });
  }, [selectedLink, robot]);

  return (
    <>
      <ambientLight intensity={0.5} />
      <directionalLight position={[10, 10, 5]} intensity={1} />
      <pointLight position={[-10, -10, -5]} intensity={0.5} />
      <Grid args={[20, 20]} cellColor="#6f6f6f" sectionColor="#2d5a3d" />
      
      {/* Workspace Visualization */}
      {showWorkspace && (() => {
        if (workspaceAnalysis) {
          // Analiz edilmiş workspace göster
          const { points, centerX, centerY, centerZ, maxReach, minReach } = workspaceAnalysis;
          
          // Point cloud için geometry oluştur
          const positions = new Float32Array(points.flatMap((p) => [p.x, p.y, p.z]));
          const geometry = new THREE.BufferGeometry();
          geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
          
          // Bounding box için geometry
          const boxSize = {
            x: workspaceAnalysis.maxX - workspaceAnalysis.minX,
            y: workspaceAnalysis.maxY - workspaceAnalysis.minY,
            z: workspaceAnalysis.maxZ - workspaceAnalysis.minZ,
          };
          const boxGeometry = new THREE.BoxGeometry(boxSize.x, boxSize.y, boxSize.z);
          const edges = new THREE.EdgesGeometry(boxGeometry);
          
          return (
            <group>
              {/* Workspace noktaları - point cloud */}
              <points geometry={geometry}>
                <pointsMaterial
                  color="#3b82f6"
                  size={0.02}
                  transparent
                  opacity={0.6}
                />
              </points>
              
              {/* Bounding box */}
              <lineSegments geometry={edges} position={[centerX, centerY, centerZ]}>
                <lineBasicMaterial color="#3b82f6" opacity={0.5} transparent />
              </lineSegments>
              
              {/* Workspace merkezi */}
              <mesh position={[centerX, centerY, centerZ]}>
                <sphereGeometry args={[0.05, 16, 16]} />
                <meshBasicMaterial color="#10b981" />
              </mesh>
              
              {/* Maksimum reach sphere */}
              <mesh position={[centerX, centerY, centerZ]}>
                <sphereGeometry args={[maxReach, 32, 32]} />
                <meshBasicMaterial
                  color="#3b82f6"
                  transparent
                  opacity={0.05}
                  wireframe={true}
                />
              </mesh>
              
              {/* Minimum reach sphere */}
              {minReach > 0 && (
                <mesh position={[centerX, centerY, centerZ]}>
                  <sphereGeometry args={[minReach, 32, 32]} />
                  <meshBasicMaterial
                    color="#10b981"
                    transparent
                    opacity={0.1}
                    wireframe={true}
                  />
                </mesh>
              )}
            </group>
          );
        } else {
          // Basit workspace gösterimi (fallback)
          const baseHeight = 0.33;
          const maxReach = 2.5;
          const minReach = 0.4;
        
        return (
          <group>
            {/* Outer sphere - maksimum uzanma */}
            <mesh>
              <sphereGeometry args={[maxReach, 32, 32]} />
              <meshBasicMaterial
                color="#3b82f6"
                transparent
                opacity={0.08}
                wireframe={false}
                side={THREE.DoubleSide}
              />
            </mesh>
            {/* Inner sphere - minimum uzanma */}
            <mesh>
              <sphereGeometry args={[minReach, 32, 32]} />
              <meshBasicMaterial
                color="#10b981"
                transparent
                opacity={0.12}
                wireframe={false}
                side={THREE.DoubleSide}
              />
            </mesh>
            {/* Workspace wireframe - daha görünür */}
            <mesh>
              <sphereGeometry args={[maxReach, 32, 32]} />
              <meshBasicMaterial
                color="#3b82f6"
                transparent
                opacity={0.25}
                wireframe={true}
              />
            </mesh>
              {/* Base position indicator */}
            <mesh position={[0, baseHeight, 0]}>
              <sphereGeometry args={[0.08, 16, 16]} />
              <meshBasicMaterial color="#ef4444" />
            </mesh>
              {/* Workspace merkez çizgisi */}
            <line>
              <bufferGeometry>
                <bufferAttribute
                  attach="attributes-position"
                  args={[
                    new Float32Array([
                      0, baseHeight, 0,
                      0, baseHeight + maxReach, 0
                    ]),
                    3
                  ]}
                />
              </bufferGeometry>
              <lineBasicMaterial color="#3b82f6" opacity={0.3} transparent />
            </line>
          </group>
        );
        }
      })()}
      
      {/* Waypoints Visualization */}
      {waypoints.length > 0 && (
        <group>
          {/* Waypoint'ler arası çizgiler */}
          {waypoints.length > 1 && (
            <line>
              <bufferGeometry>
                <bufferAttribute
                  attach="attributes-position"
                  args={[
                    new Float32Array(
                      waypoints.flatMap((p) => [p.x, p.y, p.z])
                    ),
                    3
                  ]}
                />
              </bufferGeometry>
              <lineBasicMaterial 
                color="#fbbf24" 
                linewidth={2}
              />
            </line>
          )}
          {/* Her waypoint için küre ve etiket */}
          {waypoints.map((waypoint, index) => {
            // Waypoint'ler Three.js koordinatlarında saklanıyor (waypoint.x, waypoint.y, waypoint.z)
            // ROS koordinatları rosX, rosY, rosZ olarak saklanıyor
            // Eğer ROS koordinatları yoksa, Three.js koordinatlarından geri dönüşüm yap
            let rosX: number;
            let rosY: number;
            let rosZ: number;
            
            if (waypoint.rosX !== undefined && waypoint.rosY !== undefined && waypoint.rosZ !== undefined) {
              // ROS koordinatları direkt kullanılabilir
              rosX = waypoint.rosX;
              rosY = waypoint.rosY;
              rosZ = waypoint.rosZ;
            } else {
              // Three.js koordinatlarından ROS koordinatlarına geri dönüşüm yap
              // Three.js (X, Y, Z) -> ROS (X, Z, Y)
              rosX = waypoint.x;   // Three.js X -> ROS X (aynı)
              rosY = waypoint.z;   // Three.js Z -> ROS Y (ileri/geri)
              rosZ = waypoint.y;   // Three.js Y -> ROS Z (yukarı)
            }
            
            return (
              <group key={index} position={[waypoint.x, waypoint.y, waypoint.z]}>
                {/* Waypoint küresi */}
                <mesh>
                  <sphereGeometry args={[0.06, 16, 16]} />
                  <meshBasicMaterial color="#fbbf24" />
                </mesh>
                {/* Glow efekti */}
                <mesh>
                  <sphereGeometry args={[0.1, 16, 16]} />
                  <meshBasicMaterial color="#fbbf24" transparent opacity={0.3} />
                </mesh>
                {/* Koordinat etiketi - ROS koordinatlarını göster */}
                <Html
                  position={[0, 0.15, 0]}
                  center
                  style={{
                    pointerEvents: 'none',
                    userSelect: 'none',
                  }}
                >
                  <div
                    style={{
                      background: 'rgba(0, 0, 0, 0.8)',
                      color: '#fbbf24',
                      padding: '4px 8px',
                      borderRadius: '4px',
                      fontSize: '11px',
                      fontFamily: 'monospace',
                      whiteSpace: 'nowrap',
                      border: '1px solid #fbbf24',
                    }}
                  >
                    WP{index + 1}: ({rosX.toFixed(2)}, {rosY.toFixed(2)}, {rosZ.toFixed(2)})
                  </div>
                </Html>
                {/* Koordinat eksenleri */}
                <axesHelper args={[0.02]} />
              </group>
            );
          })}
        </group>
      )}

      {/* Path Visualization */}
      {(visualizationPathPoints.length > 0 || pathPoints.length > 0) && (() => {
        // Three.js koordinatlarında görselleştirme için transformed points kullan
        const displayPoints = visualizationPathPoints.length > 0 ? visualizationPathPoints : pathPoints;
        
        return (
        <group>
          {/* Path line - Animasyon sırasında mavi, normalde yeşil */}
          <line>
            <bufferGeometry>
              <bufferAttribute
                attach="attributes-position"
                args={[
                  new Float32Array(
                      displayPoints.flatMap((p) => [p.x, p.y, p.z])
                  ),
                  3
                ]}
              />
            </bufferGeometry>
            <lineBasicMaterial 
              color={isAnimating && animationSequence.length > 0 ? "#3b82f6" : "#10b981"} 
              linewidth={3} 
            />
          </line>
          {/* Start point - Daha büyük ve belirgin */}
            <group position={[displayPoints[0].x, displayPoints[0].y, displayPoints[0].z]}>
            {/* Outer glow sphere */}
            <mesh>
              <sphereGeometry args={[0.12, 16, 16]} />
              <meshBasicMaterial color="#10b981" transparent opacity={0.3} />
            </mesh>
            {/* Main sphere */}
            <mesh>
              <sphereGeometry args={[0.08, 16, 16]} />
              <meshBasicMaterial color="#10b981" />
            </mesh>
            {/* Torus ring */}
            <mesh rotation={[Math.PI / 2, 0, 0]}>
              <torusGeometry args={[0.1, 0.02, 16, 32]} />
              <meshBasicMaterial color="#10b981" transparent opacity={0.6} />
            </mesh>
          </group>
          {/* End point - Daha büyük ve belirgin */}
          <group position={[
              displayPoints[displayPoints.length - 1].x,
              displayPoints[displayPoints.length - 1].y,
              displayPoints[displayPoints.length - 1].z
          ]}>
            {/* Outer glow sphere */}
            <mesh>
              <sphereGeometry args={[0.12, 16, 16]} />
              <meshBasicMaterial color="#ef4444" transparent opacity={0.3} />
            </mesh>
            {/* Main sphere */}
            <mesh>
              <sphereGeometry args={[0.08, 16, 16]} />
              <meshBasicMaterial color="#ef4444" />
            </mesh>
            {/* Torus ring */}
            <mesh rotation={[Math.PI / 2, 0, 0]}>
              <torusGeometry args={[0.1, 0.02, 16, 32]} />
              <meshBasicMaterial color="#ef4444" transparent opacity={0.6} />
            </mesh>
          </group>
        </group>
        );
      })()}
      
      {/* Robot'u transform group içine al */}
      {robot && (
        <group 
          position={[robotPosition.x, robotPosition.y, robotPosition.z]}
          rotation={[robotRotation.x, robotRotation.y, robotRotation.z]}
        >
          <primitive object={robot} />
        </group>
      )}
      
      {/* STEP Modelleri */}
      {stepModels.map((stepModel) => (
        <group
          key={stepModel.id}
          position={[stepModel.position.x, stepModel.position.y, stepModel.position.z]}
          rotation={[stepModel.rotation.x, stepModel.rotation.y, stepModel.rotation.z]}
        >
          <primitive object={stepModel.mesh} />
        </group>
      ))}
      
      <OrbitControls
        enablePan={true}
        enableZoom={true}
        enableRotate={true}
        minDistance={1}
        maxDistance={50}
      />
    </>
  );
};

export const URDFViewer = () => {
  const { urdfUrl, stepModels } = useURDFStore();
  const [showAxes, setShowAxes] = useState(false);
  const [axesOnly, setAxesOnly] = useState(false);
  const [showWorkspace, setShowWorkspace] = useState(false);

  // URDF veya STEP modelleri yüklendiğinde Canvas göster
  const shouldShowCanvas = urdfUrl || stepModels.length > 0;

  if (!shouldShowCanvas) {
    return (
      <div className="viewer-placeholder">
        <p>URDF dosyası veya STEP/STL/OBJ modeli yükleyin</p>
      </div>
    );
  }

  const handleAxesToggle = (checked: boolean) => {
    setShowAxes(checked);
    if (!checked) {
      setAxesOnly(false);
    }
  };

  const handleAxesOnlyToggle = (checked: boolean) => {
    setAxesOnly(checked);
    if (checked) {
      setShowAxes(true);
    }
  };

  return (
    <div className="urdf-viewer" style={{ width: '100%', height: '100%', position: 'relative' }}>
      <div className="viewer-controls">
        <label className="axes-toggle">
          <input
            type="checkbox"
            checked={showAxes}
            onChange={(e) => handleAxesToggle(e.target.checked)}
          />
          <span>Eksenleri Göster</span>
        </label>
        {showAxes && (
          <label className="axes-toggle">
            <input
              type="checkbox"
              checked={axesOnly}
              onChange={(e) => handleAxesOnlyToggle(e.target.checked)}
            />
            <span>Sadece Eksenler</span>
          </label>
        )}
        <label className="axes-toggle">
          <input
            type="checkbox"
            checked={showWorkspace}
            onChange={(e) => setShowWorkspace(e.target.checked)}
          />
          <span>Workspace Göster</span>
        </label>
      </div>
      <Canvas 
        gl={{ preserveDrawingBuffer: true }}
        style={{ width: '100%', height: '100%', display: 'block' }}
      >
        <CanvasRefSetter />
        <PerspectiveCamera makeDefault position={[5, 5, 5]} />
        <URDFScene showAxes={showAxes} axesOnly={axesOnly} showWorkspace={showWorkspace} />
      </Canvas>
    </div>
  );
};

