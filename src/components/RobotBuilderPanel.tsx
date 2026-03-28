import { useState, useCallback, useEffect } from 'react';
import { useURDFStore, type ManualRobotDefinition, type ManualLink, type ManualJoint, type DHParameters, type SimplifiedParameters, type TransformationMatrix } from '../store/urdfStore';
import { exportToURDF } from '../utils/urdfExporter';

export const RobotBuilderPanel = () => {
  const { setRobotMode, setManualRobotDefinition } = useURDFStore();
  
  const [robotName, setRobotName] = useState<string>('');
  const [robotDescription, setRobotDescription] = useState<string>('');
  const [jointCount, setJointCount] = useState<number>(6);
  const [enableVisualization, setEnableVisualization] = useState<boolean>(true);
  const [enableLinkDefinitions, setEnableLinkDefinitions] = useState<boolean>(false);
  const [joints, setJoints] = useState<ManualJoint[]>([]);
  const [links, setLinks] = useState<ManualLink[]>([]);
  const [expandedJoint, setExpandedJoint] = useState<number | null>(null);
  const [expandedLink, setExpandedLink] = useState<number | null>(null);
  const [savedRobots, setSavedRobots] = useState<ManualRobotDefinition[]>([]);
  const [jointTransforms, setJointTransforms] = useState<Record<string, TransformationMatrix>>({});

  // Joint sayısı değiştiğinde joint'leri oluştur
  const handleJointCountChange = useCallback((count: number) => {
    setJointCount(count);
    const newJoints: ManualJoint[] = Array.from({ length: count }, (_, i) => ({
      name: `joint_${i + 1}`,
      jointType: i === 0 ? 'fixed' : 'revolute',
      jointAxis: i === 0 ? undefined : { x: 0, y: 0, z: 1 },
      jointLimits: i === 0 ? undefined : { lower: -Math.PI, upper: Math.PI },
    }));
    setJoints(newJoints);
    
    // Link'leri de güncelle (eğer aktifse)
    if (enableLinkDefinitions) {
      const newLinks: ManualLink[] = Array.from({ length: count }, (_, i) => ({
        name: `link_${i + 1}`,
        jointType: newJoints[i].jointType,
        jointAxis: newJoints[i].jointAxis,
        dhParams: {
          a: 0.1,
          d: i === 0 ? 0.1 : 0,
          alpha: 0,
          theta: 0,
        },
        simplifiedParams: {
          linkLength: 0.1,
          linkOffsetX: 0,
          linkOffsetY: 0,
          linkOffsetZ: i === 0 ? 0.1 : 0,
          jointOffset: 0,
        },
        jointLimits: newJoints[i].jointLimits,
      }));
      setLinks(newLinks);
    }
  }, [enableLinkDefinitions]);

  // İlk yüklemede joint'leri oluştur
  useEffect(() => {
    if (joints.length === 0) {
      handleJointCountChange(jointCount);
    }
  }, []);

  const updateJoint = useCallback((index: number, updates: Partial<ManualJoint>) => {
    setJoints((prevJoints) => {
      const newJoints = [...prevJoints];
      newJoints[index] = { ...newJoints[index], ...updates };
      return newJoints;
    });
  }, []);

  const updateLink = useCallback((index: number, updates: Partial<ManualLink>) => {
    setLinks((prevLinks) => {
      const newLinks = [...prevLinks];
      newLinks[index] = { ...newLinks[index], ...updates };
      return newLinks;
    });
  }, []);

  const updateDHParams = useCallback((index: number, params: Partial<DHParameters>) => {
    setLinks((prevLinks) => {
      const newLinks = [...prevLinks];
      if (!newLinks[index].dhParams) {
        newLinks[index].dhParams = { a: 0, d: 0, alpha: 0, theta: 0 };
      }
      newLinks[index].dhParams = { ...newLinks[index].dhParams!, ...params };
      return newLinks;
    });
  }, []);

  const updateSimplifiedParams = useCallback((index: number, params: Partial<SimplifiedParameters>) => {
    setLinks((prevLinks) => {
      const newLinks = [...prevLinks];
      if (!newLinks[index].simplifiedParams) {
        newLinks[index].simplifiedParams = {
          linkLength: 0.1,
          linkOffsetX: 0,
          linkOffsetY: 0,
          linkOffsetZ: 0,
          jointOffset: 0,
        };
      }
      newLinks[index].simplifiedParams = { ...newLinks[index].simplifiedParams!, ...params };
      return newLinks;
    });
  }, []);

  const updateJointTransform = useCallback((fromIndex: number, toIndex: number, transform: TransformationMatrix) => {
    const key = `joint_${fromIndex}_to_joint_${toIndex}`;
    setJointTransforms((prev) => ({
      ...prev,
      [key]: transform,
    }));
  }, []);

  const getJointTransform = useCallback((fromIndex: number, toIndex: number): TransformationMatrix | undefined => {
    const key = `joint_${fromIndex}_to_joint_${toIndex}`;
    return jointTransforms[key];
  }, [jointTransforms]);

  const updateJointLimits = useCallback((index: number, limits: { lower: number; upper: number } | undefined) => {
    setLinks((prevLinks) => {
      const newLinks = [...prevLinks];
      newLinks[index].jointLimits = limits;
      return newLinks;
    });
  }, []);

  const handleCreateRobot = useCallback(() => {
    if (!robotName.trim()) {
      alert('Robot adı gerekli!');
      return;
    }

    if (joints.length === 0) {
      alert('En az bir joint tanımlanmalı!');
      return;
    }

    const definition: ManualRobotDefinition = {
      name: robotName,
      description: robotDescription || undefined,
      joints,
      links: enableLinkDefinitions && links.length > 0 ? links : undefined, // İsteğe bağlı
      enableVisualization,
      jointTransforms: Object.keys(jointTransforms).length > 0 ? jointTransforms : undefined,
    };

    setManualRobotDefinition(definition);
    setRobotMode('manual');
    alert('Robot başarıyla oluşturuldu!');
  }, [robotName, robotDescription, joints, links, enableLinkDefinitions, enableVisualization, jointTransforms, setManualRobotDefinition, setRobotMode]);

  const handleSaveRobot = useCallback(() => {
    if (!robotName.trim()) {
      alert('Robot adı gerekli!');
      return;
    }

    const definition: ManualRobotDefinition = {
      name: robotName,
      description: robotDescription || undefined,
      joints,
      links: enableLinkDefinitions && links.length > 0 ? links : undefined,
      enableVisualization,
      jointTransforms: Object.keys(jointTransforms).length > 0 ? jointTransforms : undefined,
    };

    // LocalStorage'a kaydet
    const saved = JSON.parse(localStorage.getItem('savedManualRobots') || '[]');
    saved.push(definition);
    localStorage.setItem('savedManualRobots', JSON.stringify(saved));
    setSavedRobots(saved);
    alert('Robot kaydedildi!');
  }, [robotName, robotDescription, links, enableVisualization]);

  const handleLoadRobot = useCallback((definition: ManualRobotDefinition) => {
    setRobotName(definition.name);
    setRobotDescription(definition.description || '');
    setJoints(definition.joints || []);
    setJointCount(definition.joints?.length || 0);
    setLinks(definition.links || []);
    setEnableLinkDefinitions(!!definition.links && definition.links.length > 0);
    setEnableVisualization(definition.enableVisualization);
    if (definition.jointTransforms) {
      if (definition.jointTransforms instanceof Map) {
        const transforms: Record<string, TransformationMatrix> = {};
        definition.jointTransforms.forEach((value, key) => {
          transforms[key] = value;
        });
        setJointTransforms(transforms);
      } else {
        setJointTransforms(definition.jointTransforms);
      }
    } else {
      setJointTransforms({});
    }
  }, []);

  const handleExportRobot = useCallback(() => {
    if (!robotName.trim()) {
      alert('Robot adı gerekli!');
      return;
    }

    const definition: ManualRobotDefinition = {
      name: robotName,
      description: robotDescription || undefined,
      links,
      enableVisualization,
      jointTransforms: Object.keys(jointTransforms).length > 0 ? jointTransforms : undefined,
    };

    const jsonStr = JSON.stringify(definition, null, 2);
    const blob = new Blob([jsonStr], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `${robotName.replace(/[^a-z0-9]/gi, '_')}_robot.json`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  }, [robotName, robotDescription, links, enableVisualization]);

  const handleExportURDF = useCallback(() => {
    if (!robotName.trim()) {
      alert('Robot adı gerekli!');
      return;
    }

    if (joints.length === 0) {
      alert('En az bir joint tanımlanmalı!');
      return;
    }

    const definition: ManualRobotDefinition = {
      name: robotName,
      description: robotDescription || undefined,
      joints,
      links: enableLinkDefinitions && links.length > 0 ? links : undefined,
      enableVisualization,
    };

    try {
      const urdfContent = exportToURDF(definition);
      const blob = new Blob([urdfContent], { type: 'application/xml' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `${robotName.replace(/[^a-z0-9]/gi, '_')}.urdf`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);
      alert('URDF dosyası başarıyla oluşturuldu!');
    } catch (error) {
      alert('URDF oluşturulurken hata oluştu: ' + (error instanceof Error ? error.message : 'Bilinmeyen hata'));
    }
  }, [robotName, robotDescription, links, enableVisualization]);

  const handleImportRobot = useCallback((event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (e) => {
      try {
        const definition: ManualRobotDefinition = JSON.parse(e.target?.result as string);
        handleLoadRobot(definition);
        alert('Robot başarıyla yüklendi!');
      } catch (error) {
        alert('Robot dosyası yüklenirken hata oluştu: ' + (error instanceof Error ? error.message : 'Bilinmeyen hata'));
      }
    };
    reader.readAsText(file);
  }, [handleLoadRobot]);

  // LocalStorage'dan kaydedilmiş robotları yükle
  useEffect(() => {
    const saved = JSON.parse(localStorage.getItem('savedManualRobots') || '[]');
    setSavedRobots(saved);
  }, []);

  return (
    <div className="robot-builder-panel">
      <div className="panel-section">
        <h3>Robot Tanımı</h3>
        
        <div className="form-group">
          <label>Robot Adı:</label>
          <input
            type="text"
            value={robotName}
            onChange={(e) => setRobotName(e.target.value)}
            placeholder="Örn: KUKA KR210"
          />
        </div>

        <div className="form-group">
          <label>Açıklama:</label>
          <textarea
            value={robotDescription}
            onChange={(e) => setRobotDescription(e.target.value)}
            placeholder="Robot açıklaması (opsiyonel)"
            rows={3}
          />
        </div>

        <div className="form-group">
          <label>Joint Sayısı:</label>
          <input
            type="number"
            min="1"
            max="20"
            value={jointCount}
            onChange={(e) => handleJointCountChange(parseInt(e.target.value) || 1)}
          />
        </div>

        <div className="form-group">
          <label>
            <input
              type="checkbox"
              checked={enableLinkDefinitions}
              onChange={(e) => {
                setEnableLinkDefinitions(e.target.checked);
                if (e.target.checked && links.length === 0) {
                  // Link tanımlarını oluştur
                  const newLinks: ManualLink[] = Array.from({ length: joints.length }, (_, i) => ({
                    name: `link_${i + 1}`,
                    jointType: joints[i]?.jointType || 'revolute',
                    jointAxis: joints[i]?.jointAxis,
                    dhParams: {
                      a: 0.1,
                      d: i === 0 ? 0.1 : 0,
                      alpha: 0,
                      theta: 0,
                    },
                    simplifiedParams: {
                      linkLength: 0.1,
                      linkOffsetX: 0,
                      linkOffsetY: 0,
                      linkOffsetZ: i === 0 ? 0.1 : 0,
                      jointOffset: 0,
                    },
                    jointLimits: joints[i]?.jointLimits,
                  }));
                  setLinks(newLinks);
                }
              }}
            />
            Link Tanımlarını Göster (İsteğe Bağlı)
          </label>
        </div>

        <div className="form-group">
          <label>
            <input
              type="checkbox"
              checked={enableVisualization}
              onChange={(e) => setEnableVisualization(e.target.checked)}
            />
            3D Görselleştirme Aktif
          </label>
        </div>
      </div>

      {enableLinkDefinitions && (
        <div className="panel-section">
          <h3>Link Tanımları (İsteğe Bağlı)</h3>
          <div className="links-list">
            {links.map((link, index) => (
            <div key={index} className="link-item">
              <div
                className="link-header"
                onClick={() => setExpandedLink(expandedLink === index ? null : index)}
              >
                <span>{link.name}</span>
                <span>{expandedLink === index ? '▼' : '▶'}</span>
              </div>
              
              {expandedLink === index && (
                <div className="link-details">
                  <div className="form-group">
                    <label>Link Adı:</label>
                    <input
                      type="text"
                      value={link.name}
                      onChange={(e) => updateLink(index, { name: e.target.value })}
                    />
                  </div>

                  <div className="form-group">
                    <label>Joint Tipi:</label>
                    <select
                      value={link.jointType}
                      onChange={(e) => updateLink(index, { jointType: e.target.value as 'revolute' | 'prismatic' | 'fixed' | 'continuous' })}
                    >
                      <option value="revolute">Revolute (Döner)</option>
                      <option value="continuous">Continuous (Sürekli Döner)</option>
                      <option value="prismatic">Prismatic (Doğrusal)</option>
                      <option value="fixed">Fixed (Sabit)</option>
                    </select>
                  </div>

                  {(link.jointType === 'revolute' || link.jointType === 'prismatic') && (
                    <div className="form-group">
                      <label>Joint Limitleri (radyan):</label>
                      <div className="inline-inputs">
                        <input
                          type="number"
                          step="0.01"
                          placeholder="Alt limit"
                          value={link.jointLimits?.lower ?? ''}
                          onChange={(e) => {
                            const lower = parseFloat(e.target.value);
                            const upper = link.jointLimits?.upper ?? Math.PI;
                            updateJointLimits(index, { lower, upper });
                          }}
                        />
                        <input
                          type="number"
                          step="0.01"
                          placeholder="Üst limit"
                          value={link.jointLimits?.upper ?? ''}
                          onChange={(e) => {
                            const lower = link.jointLimits?.lower ?? -Math.PI;
                            const upper = parseFloat(e.target.value);
                            updateJointLimits(index, { lower, upper });
                          }}
                        />
                      </div>
                    </div>
                  )}

                  {link.jointType !== 'fixed' && (
                    <>
                      <div className="form-group">
                        <label>Joint Ekseni (xyz):</label>
                        <div className="inline-inputs">
                          <input
                            type="number"
                            step="0.01"
                            placeholder="X"
                            value={link.jointAxis?.x ?? 0}
                            onChange={(e) => {
                              const axis = link.jointAxis || { x: 0, y: 0, z: 1 };
                              updateLink(index, { jointAxis: { ...axis, x: parseFloat(e.target.value) || 0 } });
                            }}
                          />
                          <input
                            type="number"
                            step="0.01"
                            placeholder="Y"
                            value={link.jointAxis?.y ?? 0}
                            onChange={(e) => {
                              const axis = link.jointAxis || { x: 0, y: 0, z: 1 };
                              updateLink(index, { jointAxis: { ...axis, y: parseFloat(e.target.value) || 0 } });
                            }}
                          />
                          <input
                            type="number"
                            step="0.01"
                            placeholder="Z"
                            value={link.jointAxis?.z ?? 1}
                            onChange={(e) => {
                              const axis = link.jointAxis || { x: 0, y: 0, z: 1 };
                              updateLink(index, { jointAxis: { ...axis, z: parseFloat(e.target.value) || 1 } });
                            }}
                          />
                        </div>
                      </div>

                      <div className="form-group">
                        <label>Joint Origin (xyz, rpy):</label>
                        <div className="form-group">
                          <label>Pozisyon (m):</label>
                          <div className="inline-inputs">
                            <input
                              type="number"
                              step="0.01"
                              placeholder="X"
                              value={link.jointOrigin?.x ?? 0}
                              onChange={(e) => {
                                const origin = link.jointOrigin || { x: 0, y: 0, z: 0 };
                                updateLink(index, { jointOrigin: { ...origin, x: parseFloat(e.target.value) || 0 } });
                              }}
                            />
                            <input
                              type="number"
                              step="0.01"
                              placeholder="Y"
                              value={link.jointOrigin?.y ?? 0}
                              onChange={(e) => {
                                const origin = link.jointOrigin || { x: 0, y: 0, z: 0 };
                                updateLink(index, { jointOrigin: { ...origin, y: parseFloat(e.target.value) || 0 } });
                              }}
                            />
                            <input
                              type="number"
                              step="0.01"
                              placeholder="Z"
                              value={link.jointOrigin?.z ?? 0}
                              onChange={(e) => {
                                const origin = link.jointOrigin || { x: 0, y: 0, z: 0 };
                                updateLink(index, { jointOrigin: { ...origin, z: parseFloat(e.target.value) || 0 } });
                              }}
                            />
                          </div>
                        </div>
                        <div className="form-group">
                          <label>Rotasyon (rad):</label>
                          <div className="inline-inputs">
                            <input
                              type="number"
                              step="0.01"
                              placeholder="Roll"
                              value={link.jointOrigin?.roll ?? 0}
                              onChange={(e) => {
                                const origin = link.jointOrigin || { x: 0, y: 0, z: 0 };
                                updateLink(index, { jointOrigin: { ...origin, roll: parseFloat(e.target.value) || 0 } });
                              }}
                            />
                            <input
                              type="number"
                              step="0.01"
                              placeholder="Pitch"
                              value={link.jointOrigin?.pitch ?? 0}
                              onChange={(e) => {
                                const origin = link.jointOrigin || { x: 0, y: 0, z: 0 };
                                updateLink(index, { jointOrigin: { ...origin, pitch: parseFloat(e.target.value) || 0 } });
                              }}
                            />
                            <input
                              type="number"
                              step="0.01"
                              placeholder="Yaw"
                              value={link.jointOrigin?.yaw ?? 0}
                              onChange={(e) => {
                                const origin = link.jointOrigin || { x: 0, y: 0, z: 0 };
                                updateLink(index, { jointOrigin: { ...origin, yaw: parseFloat(e.target.value) || 0 } });
                              }}
                            />
                          </div>
                        </div>
                      </div>

                      <div className="form-group">
                        <label>Joint Dynamics:</label>
                        <div className="inline-inputs">
                          <input
                            type="number"
                            step="0.1"
                            placeholder="Damping"
                            value={link.jointDynamics?.damping ?? ''}
                            onChange={(e) => {
                              const dynamics = link.jointDynamics || {};
                              updateLink(index, { jointDynamics: { ...dynamics, damping: parseFloat(e.target.value) || undefined } });
                            }}
                          />
                          <input
                            type="number"
                            step="0.1"
                            placeholder="Friction"
                            value={link.jointDynamics?.friction ?? ''}
                            onChange={(e) => {
                              const dynamics = link.jointDynamics || {};
                              updateLink(index, { jointDynamics: { ...dynamics, friction: parseFloat(e.target.value) || undefined } });
                            }}
                          />
                        </div>
                      </div>

                      {(link.jointType === 'revolute' || link.jointType === 'prismatic') && (
                        <div className="form-group">
                          <label>Joint Effort & Velocity:</label>
                          <div className="inline-inputs">
                            <input
                              type="number"
                              step="0.1"
                              placeholder="Effort"
                              value={link.jointEffort ?? ''}
                              onChange={(e) => {
                                updateLink(index, { jointEffort: parseFloat(e.target.value) || undefined });
                              }}
                            />
                            <input
                              type="number"
                              step="0.1"
                              placeholder="Velocity"
                              value={link.jointVelocity ?? ''}
                              onChange={(e) => {
                                updateLink(index, { jointVelocity: parseFloat(e.target.value) || undefined });
                              }}
                            />
                          </div>
                        </div>
                      )}
                    </>
                  )}

                  <div className="form-group">
                    <label>
                      <input
                        type="checkbox"
                        checked={!!link.dhParams}
                        onChange={(e) => {
                          if (e.target.checked) {
                            updateLink(index, {
                              dhParams: { a: 0.1, d: 0, alpha: 0, theta: 0 },
                            });
                          } else {
                            updateLink(index, { dhParams: undefined });
                          }
                        }}
                      />
                      DH Parametreleri Kullan
                    </label>
                    {link.dhParams && (
                      <div className="nested-form">
                        <div className="inline-inputs">
                          <input
                            type="number"
                            step="0.01"
                            placeholder="a"
                            value={link.dhParams.a}
                            onChange={(e) => updateDHParams(index, { a: parseFloat(e.target.value) || 0 })}
                          />
                          <input
                            type="number"
                            step="0.01"
                            placeholder="d"
                            value={link.dhParams.d}
                            onChange={(e) => updateDHParams(index, { d: parseFloat(e.target.value) || 0 })}
                          />
                        </div>
                        <div className="inline-inputs">
                          <input
                            type="number"
                            step="0.01"
                            placeholder="alpha (rad)"
                            value={link.dhParams.alpha}
                            onChange={(e) => updateDHParams(index, { alpha: parseFloat(e.target.value) || 0 })}
                          />
                          <input
                            type="number"
                            step="0.01"
                            placeholder="theta (rad)"
                            value={link.dhParams.theta}
                            onChange={(e) => updateDHParams(index, { theta: parseFloat(e.target.value) || 0 })}
                          />
                        </div>
                      </div>
                    )}
                  </div>

                  <div className="form-group">
                    <label>
                      <input
                        type="checkbox"
                        checked={!!link.simplifiedParams}
                        onChange={(e) => {
                          if (e.target.checked) {
                            updateLink(index, {
                              simplifiedParams: {
                                linkLength: 0.1,
                                linkOffsetX: 0,
                                linkOffsetY: 0,
                                linkOffsetZ: 0,
                                jointOffset: 0,
                              },
                            });
                          } else {
                            updateLink(index, { simplifiedParams: undefined });
                          }
                        }}
                      />
                      Basitleştirilmiş Parametreler Kullan
                    </label>
                    {link.simplifiedParams && (
                      <div className="nested-form">
                        <div className="form-group">
                          <label>Link Uzunluğu (m):</label>
                          <input
                            type="number"
                            step="0.01"
                            value={link.simplifiedParams.linkLength || 0}
                            onChange={(e) => updateSimplifiedParams(index, { linkLength: parseFloat(e.target.value) || 0 })}
                          />
                        </div>
                        <div className="form-group">
                          <label>Offset'ler (m):</label>
                          <div className="inline-inputs">
                            <input
                              type="number"
                              step="0.01"
                              placeholder="X"
                              value={link.simplifiedParams.linkOffsetX || 0}
                              onChange={(e) => updateSimplifiedParams(index, { linkOffsetX: parseFloat(e.target.value) || 0 })}
                            />
                            <input
                              type="number"
                              step="0.01"
                              placeholder="Y"
                              value={link.simplifiedParams.linkOffsetY || 0}
                              onChange={(e) => updateSimplifiedParams(index, { linkOffsetY: parseFloat(e.target.value) || 0 })}
                            />
                            <input
                              type="number"
                              step="0.01"
                              placeholder="Z"
                              value={link.simplifiedParams.linkOffsetZ || 0}
                              onChange={(e) => updateSimplifiedParams(index, { linkOffsetZ: parseFloat(e.target.value) || 0 })}
                            />
                          </div>
                        </div>
                        <div className="form-group">
                          <label>Joint Offset (rad):</label>
                          <input
                            type="number"
                            step="0.01"
                            value={link.simplifiedParams.jointOffset || 0}
                            onChange={(e) => updateSimplifiedParams(index, { jointOffset: parseFloat(e.target.value) || 0 })}
                          />
                        </div>
                      </div>
                    )}
                  </div>

                  {/* Visual Properties */}
                  <div className="form-group">
                    <label>
                      <input
                        type="checkbox"
                        checked={!!link.visual}
                        onChange={(e) => {
                          if (e.target.checked) {
                            updateLink(index, {
                              visual: {
                                geometry: 'cylinder',
                                size: { radius: 0.02, length: 0.1 },
                                color: { r: 0, g: 0, b: 0.8, a: 1 },
                                origin: { x: 0, y: 0, z: 0 },
                              },
                            });
                          } else {
                            updateLink(index, { visual: undefined });
                          }
                        }}
                      />
                      Visual Özellikleri
                    </label>
                    {link.visual && (
                      <div className="nested-form">
                        <div className="form-group">
                          <label>Geometri Tipi:</label>
                          <select
                            value={link.visual.geometry}
                            onChange={(e) => {
                              updateLink(index, {
                                visual: {
                                  ...link.visual!,
                                  geometry: e.target.value as 'box' | 'cylinder' | 'sphere',
                                },
                              });
                            }}
                          >
                            <option value="box">Box (Kutu)</option>
                            <option value="cylinder">Cylinder (Silindir)</option>
                            <option value="sphere">Sphere (Küre)</option>
                          </select>
                        </div>
                        {link.visual.geometry === 'box' && (
                          <div className="form-group">
                            <label>Boyutlar (m):</label>
                            <div className="inline-inputs">
                              <input
                                type="number"
                                step="0.01"
                                placeholder="X"
                                value={link.visual.size?.x ?? 0.1}
                                onChange={(e) => {
                                  updateLink(index, {
                                    visual: {
                                      ...link.visual!,
                                      size: { ...link.visual!.size, x: parseFloat(e.target.value) || 0.1 },
                                    },
                                  });
                                }}
                              />
                              <input
                                type="number"
                                step="0.01"
                                placeholder="Y"
                                value={link.visual.size?.y ?? 0.1}
                                onChange={(e) => {
                                  updateLink(index, {
                                    visual: {
                                      ...link.visual!,
                                      size: { ...link.visual!.size, y: parseFloat(e.target.value) || 0.1 },
                                    },
                                  });
                                }}
                              />
                              <input
                                type="number"
                                step="0.01"
                                placeholder="Z"
                                value={link.visual.size?.z ?? 0.1}
                                onChange={(e) => {
                                  updateLink(index, {
                                    visual: {
                                      ...link.visual!,
                                      size: { ...link.visual!.size, z: parseFloat(e.target.value) || 0.1 },
                                    },
                                  });
                                }}
                              />
                            </div>
                          </div>
                        )}
                        {(link.visual.geometry === 'cylinder' || link.visual.geometry === 'sphere') && (
                          <div className="form-group">
                            <label>Radius (m):</label>
                            <input
                              type="number"
                              step="0.01"
                              value={link.visual.size?.radius ?? 0.05}
                              onChange={(e) => {
                                updateLink(index, {
                                  visual: {
                                    ...link.visual!,
                                    size: { ...link.visual!.size, radius: parseFloat(e.target.value) || 0.05 },
                                  },
                                });
                              }}
                            />
                          </div>
                        )}
                        {link.visual.geometry === 'cylinder' && (
                          <div className="form-group">
                            <label>Length (m):</label>
                            <input
                              type="number"
                              step="0.01"
                              value={link.visual.size?.length ?? 0.1}
                              onChange={(e) => {
                                updateLink(index, {
                                  visual: {
                                    ...link.visual!,
                                    size: { ...link.visual!.size, length: parseFloat(e.target.value) || 0.1 },
                                  },
                                });
                              }}
                            />
                          </div>
                        )}
                        <div className="form-group">
                          <label>Renk (RGBA):</label>
                          <div className="inline-inputs">
                            <input
                              type="number"
                              min="0"
                              max="1"
                              step="0.1"
                              placeholder="R"
                              value={link.visual.color?.r ?? 0}
                                onChange={(e) => {
                                  updateLink(index, {
                                    visual: {
                                      ...link.visual!,
                                      color: { 
                                        r: parseFloat(e.target.value) || 0,
                                        g: link.visual!.color?.g || 0,
                                        b: link.visual!.color?.b || 0.8,
                                        a: link.visual!.color?.a || 1,
                                      },
                                    },
                                  });
                                }}
                            />
                            <input
                              type="number"
                              min="0"
                              max="1"
                              step="0.1"
                              placeholder="G"
                              value={link.visual.color?.g ?? 0}
                                onChange={(e) => {
                                  updateLink(index, {
                                    visual: {
                                      ...link.visual!,
                                      color: { 
                                        r: link.visual!.color?.r || 0,
                                        g: parseFloat(e.target.value) || 0,
                                        b: link.visual!.color?.b || 0.8,
                                        a: link.visual!.color?.a || 1,
                                      },
                                    },
                                  });
                                }}
                            />
                            <input
                              type="number"
                              min="0"
                              max="1"
                              step="0.1"
                              placeholder="B"
                              value={link.visual.color?.b ?? 0.8}
                                onChange={(e) => {
                                  updateLink(index, {
                                    visual: {
                                      ...link.visual!,
                                      color: { 
                                        r: link.visual!.color?.r || 0,
                                        g: link.visual!.color?.g || 0,
                                        b: parseFloat(e.target.value) || 0.8,
                                        a: link.visual!.color?.a || 1,
                                      },
                                    },
                                  });
                                }}
                            />
                            <input
                              type="number"
                              min="0"
                              max="1"
                              step="0.1"
                              placeholder="A"
                              value={link.visual.color?.a ?? 1}
                                onChange={(e) => {
                                  updateLink(index, {
                                    visual: {
                                      ...link.visual!,
                                      color: { 
                                        r: link.visual!.color?.r || 0,
                                        g: link.visual!.color?.g || 0,
                                        b: link.visual!.color?.b || 0.8,
                                        a: parseFloat(e.target.value) || 1,
                                      },
                                    },
                                  });
                                }}
                            />
                          </div>
                        </div>
                      </div>
                    )}
                  </div>

                  {/* Collision Properties */}
                  <div className="form-group">
                    <label>
                      <input
                        type="checkbox"
                        checked={!!link.collision}
                        onChange={(e) => {
                          if (e.target.checked) {
                            updateLink(index, {
                              collision: {
                                geometry: 'cylinder',
                                size: { radius: 0.02, length: 0.1 },
                                origin: { x: 0, y: 0, z: 0 },
                              },
                            });
                          } else {
                            updateLink(index, { collision: undefined });
                          }
                        }}
                      />
                      Collision Özellikleri
                    </label>
                    {link.collision && (
                      <div className="nested-form">
                        <div className="form-group">
                          <label>Geometri Tipi:</label>
                          <select
                            value={link.collision.geometry}
                            onChange={(e) => {
                              updateLink(index, {
                                collision: {
                                  ...link.collision!,
                                  geometry: e.target.value as 'box' | 'cylinder' | 'sphere',
                                },
                              });
                            }}
                          >
                            <option value="box">Box (Kutu)</option>
                            <option value="cylinder">Cylinder (Silindir)</option>
                            <option value="sphere">Sphere (Küre)</option>
                          </select>
                        </div>
                        {link.collision.geometry === 'box' && (
                          <div className="form-group">
                            <label>Boyutlar (m):</label>
                            <div className="inline-inputs">
                              <input
                                type="number"
                                step="0.01"
                                placeholder="X"
                                value={link.collision.size?.x ?? 0.1}
                                onChange={(e) => {
                                  updateLink(index, {
                                    collision: {
                                      ...link.collision!,
                                      size: { ...link.collision!.size, x: parseFloat(e.target.value) || 0.1 },
                                    },
                                  });
                                }}
                              />
                              <input
                                type="number"
                                step="0.01"
                                placeholder="Y"
                                value={link.collision.size?.y ?? 0.1}
                                onChange={(e) => {
                                  updateLink(index, {
                                    collision: {
                                      ...link.collision!,
                                      size: { ...link.collision!.size, y: parseFloat(e.target.value) || 0.1 },
                                    },
                                  });
                                }}
                              />
                              <input
                                type="number"
                                step="0.01"
                                placeholder="Z"
                                value={link.collision.size?.z ?? 0.1}
                                onChange={(e) => {
                                  updateLink(index, {
                                    collision: {
                                      ...link.collision!,
                                      size: { ...link.collision!.size, z: parseFloat(e.target.value) || 0.1 },
                                    },
                                  });
                                }}
                              />
                            </div>
                          </div>
                        )}
                        {(link.collision.geometry === 'cylinder' || link.collision.geometry === 'sphere') && (
                          <div className="form-group">
                            <label>Radius (m):</label>
                            <input
                              type="number"
                              step="0.01"
                              value={link.collision.size?.radius ?? 0.05}
                              onChange={(e) => {
                                updateLink(index, {
                                  collision: {
                                    ...link.collision!,
                                    size: { ...link.collision!.size, radius: parseFloat(e.target.value) || 0.05 },
                                  },
                                });
                              }}
                            />
                          </div>
                        )}
                        {link.collision.geometry === 'cylinder' && (
                          <div className="form-group">
                            <label>Length (m):</label>
                            <input
                              type="number"
                              step="0.01"
                              value={link.collision.size?.length ?? 0.1}
                              onChange={(e) => {
                                updateLink(index, {
                                  collision: {
                                    ...link.collision!,
                                    size: { ...link.collision!.size, length: parseFloat(e.target.value) || 0.1 },
                                  },
                                });
                              }}
                            />
                          </div>
                        )}
                      </div>
                    )}
                  </div>

                  {/* Inertial Properties */}
                  <div className="form-group">
                    <label>
                      <input
                        type="checkbox"
                        checked={!!link.inertial}
                        onChange={(e) => {
                          if (e.target.checked) {
                            updateLink(index, {
                              inertial: {
                                mass: 1.0,
                                origin: { x: 0, y: 0, z: 0 },
                                inertia: {
                                  ixx: 0.01, ixy: 0, ixz: 0,
                                  iyy: 0.01, iyz: 0, izz: 0.01,
                                },
                              },
                            });
                          } else {
                            updateLink(index, { inertial: undefined });
                          }
                        }}
                      />
                      Inertial Özellikleri
                    </label>
                    {link.inertial && (
                      <div className="nested-form">
                        <div className="form-group">
                          <label>Kütle (kg):</label>
                          <input
                            type="number"
                            step="0.1"
                            value={link.inertial.mass}
                            onChange={(e) => {
                              updateLink(index, {
                                inertial: {
                                  ...link.inertial!,
                                  mass: parseFloat(e.target.value) || 1.0,
                                },
                              });
                            }}
                          />
                        </div>
                        <div className="form-group">
                          <label>Inertia Tensor:</label>
                          <div className="form-group">
                            <label>Ixx, Ixy, Ixz:</label>
                            <div className="inline-inputs">
                              <input
                                type="number"
                                step="0.001"
                                placeholder="Ixx"
                                value={link.inertial.inertia?.ixx ?? 0.01}
                                onChange={(e) => {
                                  const inertia = link.inertial!.inertia || {
                                    ixx: 0.01, ixy: 0, ixz: 0,
                                    iyy: 0.01, iyz: 0, izz: 0.01,
                                  };
                                  updateLink(index, {
                                    inertial: {
                                      ...link.inertial!,
                                      inertia: { ...inertia, ixx: parseFloat(e.target.value) || 0.01 },
                                    },
                                  });
                                }}
                              />
                              <input
                                type="number"
                                step="0.001"
                                placeholder="Ixy"
                                value={link.inertial.inertia?.ixy ?? 0}
                                onChange={(e) => {
                                  const inertia = link.inertial!.inertia || {
                                    ixx: 0.01, ixy: 0, ixz: 0,
                                    iyy: 0.01, iyz: 0, izz: 0.01,
                                  };
                                  updateLink(index, {
                                    inertial: {
                                      ...link.inertial!,
                                      inertia: { ...inertia, ixy: parseFloat(e.target.value) || 0 },
                                    },
                                  });
                                }}
                              />
                              <input
                                type="number"
                                step="0.001"
                                placeholder="Ixz"
                                value={link.inertial.inertia?.ixz ?? 0}
                                onChange={(e) => {
                                  const inertia = link.inertial!.inertia || {
                                    ixx: 0.01, ixy: 0, ixz: 0,
                                    iyy: 0.01, iyz: 0, izz: 0.01,
                                  };
                                  updateLink(index, {
                                    inertial: {
                                      ...link.inertial!,
                                      inertia: { ...inertia, ixz: parseFloat(e.target.value) || 0 },
                                    },
                                  });
                                }}
                              />
                            </div>
                          </div>
                          <div className="form-group">
                            <label>Iyy, Iyz, Izz:</label>
                            <div className="inline-inputs">
                              <input
                                type="number"
                                step="0.001"
                                placeholder="Iyy"
                                value={link.inertial.inertia?.iyy ?? 0.01}
                                onChange={(e) => {
                                  const inertia = link.inertial!.inertia || {
                                    ixx: 0.01, ixy: 0, ixz: 0,
                                    iyy: 0.01, iyz: 0, izz: 0.01,
                                  };
                                  updateLink(index, {
                                    inertial: {
                                      ...link.inertial!,
                                      inertia: { ...inertia, iyy: parseFloat(e.target.value) || 0.01 },
                                    },
                                  });
                                }}
                              />
                              <input
                                type="number"
                                step="0.001"
                                placeholder="Iyz"
                                value={link.inertial.inertia?.iyz ?? 0}
                                onChange={(e) => {
                                  const inertia = link.inertial!.inertia || {
                                    ixx: 0.01, ixy: 0, ixz: 0,
                                    iyy: 0.01, iyz: 0, izz: 0.01,
                                  };
                                  updateLink(index, {
                                    inertial: {
                                      ...link.inertial!,
                                      inertia: { ...inertia, iyz: parseFloat(e.target.value) || 0 },
                                    },
                                  });
                                }}
                              />
                              <input
                                type="number"
                                step="0.001"
                                placeholder="Izz"
                                value={link.inertial.inertia?.izz ?? 0.01}
                                onChange={(e) => {
                                  const inertia = link.inertial!.inertia || {
                                    ixx: 0.01, ixy: 0, ixz: 0,
                                    iyy: 0.01, iyz: 0, izz: 0.01,
                                  };
                                  updateLink(index, {
                                    inertial: {
                                      ...link.inertial!,
                                      inertia: { ...inertia, izz: parseFloat(e.target.value) || 0.01 },
                                    },
                                  });
                                }}
                              />
                            </div>
                          </div>
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              )}
            </div>
          ))}
          </div>
        </div>
      )}

      <div className="panel-section">
        <h3>Joint'ler Arası Transformation Matrix</h3>
        <p style={{ fontSize: '0.875rem', color: 'var(--text-secondary)', marginBottom: '1rem' }}>
          Her joint çifti arasındaki dönüşümü (öteleme + dönme + perspektif + ölçekleme) tanımlayın.
          Joint'ler arası transformation matrix'ler ile robotun kinematik yapısı belirlenir.
        </p>
        <div className="joint-transforms-list">
          {joints.length > 1 && joints.map((joint, index) => {
            if (index === 0) return null; // İlk joint'ten önce transformation yok
            const prevJoint = joints[index - 1];
            const transformKey = `joint_${index - 1}_to_joint_${index}`;
            const currentTransform = jointTransforms[transformKey];
            
            return (
              <div key={index} className="joint-transform-item">
                <div className="joint-transform-header">
                  <span><strong>{prevJoint.name}</strong> → <strong>{joint.name}</strong></span>
                  <button
                    className="btn-small"
                    onClick={() => {
                      if (currentTransform) {
                        const newTransforms = { ...jointTransforms };
                        delete newTransforms[transformKey];
                        setJointTransforms(newTransforms);
                      } else {
                        updateJointTransform(index - 1, index, {
                          matrix: [
                            [1, 0, 0, 0],
                            [0, 1, 0, 0],
                            [0, 0, 1, 0],
                            [0, 0, 0, 1],
                          ],
                        });
                      }
                    }}
                  >
                    {currentTransform ? 'Kaldır' : 'Ekle'}
                  </button>
                </div>
                {currentTransform && (
                  <div className="nested-form">
                    <div className="form-group">
                      <label>4x4 Homogeneous Transformation Matrix:</label>
                      <div className="matrix-input">
                        {[0, 1, 2, 3].map((row) => (
                          <div key={row} className="matrix-row">
                            {[0, 1, 2, 3].map((col) => (
                              <input
                                key={col}
                                type="text"
                                inputMode="decimal"
                                value={(() => {
                                  const matrixValue = currentTransform.matrix?.[row]?.[col];
                                  if (matrixValue === undefined || matrixValue === null) {
                                    return col === 3 && row === 3 ? '1' : '0';
                                  }
                                  return matrixValue.toString();
                                })()}
                                onChange={(e) => {
                                  const inputValue = e.target.value.trim();
                                  // Boş string ise boş bırak, sadece geçerli sayı ise güncelle
                                  if (inputValue === '' || inputValue === '-') {
                                    // Boş bırak, state'i güncelleme
                                    return;
                                  }
                                  const numValue = parseFloat(inputValue);
                                  if (!isNaN(numValue)) {
                                    const currentMatrix = currentTransform.matrix || [
                                      [1, 0, 0, 0],
                                      [0, 1, 0, 0],
                                      [0, 0, 1, 0],
                                      [0, 0, 0, 1],
                                    ];
                                    const newMatrix = currentMatrix.map((r, i) =>
                                      r.map((c, j) => (i === row && j === col ? numValue : c))
                                    );
                                    updateJointTransform(index - 1, index, {
                                      ...currentTransform,
                                      matrix: newMatrix,
                                    });
                                  }
                                }}
                                onBlur={(e) => {
                                  // Focus kaybedince boş ise 0 yap
                                  const inputValue = e.target.value.trim();
                                  if (inputValue === '' || inputValue === '-') {
                                    const currentMatrix = currentTransform.matrix || [
                                      [1, 0, 0, 0],
                                      [0, 1, 0, 0],
                                      [0, 0, 1, 0],
                                      [0, 0, 0, 1],
                                    ];
                                    const defaultValue = col === 3 && row === 3 ? 1 : 0;
                                    const newMatrix = currentMatrix.map((r, i) =>
                                      r.map((c, j) => (i === row && j === col ? defaultValue : c))
                                    );
                                    updateJointTransform(index - 1, index, {
                                      ...currentTransform,
                                      matrix: newMatrix,
                                    });
                                  }
                                }}
                                onFocus={(e) => {
                                  // Tıklayınca tüm değeri seç
                                  e.target.select();
                                }}
                                onKeyDown={(e) => {
                                  // Enter veya Tab ile bir sonraki input'a geç
                                  if (e.key === 'Enter' || e.key === 'Tab') {
                                    e.preventDefault();
                                    const inputs = e.currentTarget.parentElement?.parentElement?.querySelectorAll('input[type="text"]') as NodeListOf<HTMLInputElement>;
                                    if (inputs) {
                                      const currentIndex = Array.from(inputs).indexOf(e.currentTarget);
                                      const nextIndex = currentIndex + 1;
                                      if (nextIndex < inputs.length) {
                                        inputs[nextIndex].focus();
                                        inputs[nextIndex].select();
                                      }
                                    }
                                  }
                                }}
                                style={{ width: '60px', margin: '2px' }}
                              />
                            ))}
                          </div>
                        ))}
                      </div>
                    </div>
                    <div className="form-group">
                      <label>Veya Ayrı Ayrı Tanımla:</label>
                      <div className="form-group">
                        <label>Translation (xyz):</label>
                        <div className="inline-inputs">
                          <input
                            type="number"
                            step="0.01"
                            placeholder="X"
                            value={currentTransform.translation?.x ?? 0}
                            onChange={(e) => {
                              updateJointTransform(index - 1, index, {
                                ...currentTransform,
                                translation: {
                                  x: parseFloat(e.target.value) || 0,
                                  y: currentTransform.translation?.y || 0,
                                  z: currentTransform.translation?.z || 0,
                                },
                              });
                            }}
                          />
                          <input
                            type="number"
                            step="0.01"
                            placeholder="Y"
                            value={currentTransform.translation?.y ?? 0}
                            onChange={(e) => {
                              updateJointTransform(index - 1, index, {
                                ...currentTransform,
                                translation: {
                                  x: currentTransform.translation?.x || 0,
                                  y: parseFloat(e.target.value) || 0,
                                  z: currentTransform.translation?.z || 0,
                                },
                              });
                            }}
                          />
                          <input
                            type="number"
                            step="0.01"
                            placeholder="Z"
                            value={currentTransform.translation?.z ?? 0}
                            onChange={(e) => {
                              updateJointTransform(index - 1, index, {
                                ...currentTransform,
                                translation: {
                                  x: currentTransform.translation?.x || 0,
                                  y: currentTransform.translation?.y || 0,
                                  z: parseFloat(e.target.value) || 0,
                                },
                              });
                            }}
                          />
                        </div>
                      </div>
                      <div className="form-group">
                        <label>Rotation Type:</label>
                        <select
                          value={currentTransform.rotation?.type || 'euler'}
                          onChange={(e) => {
                            updateJointTransform(index - 1, index, {
                              ...currentTransform,
                              rotation: {
                                type: e.target.value as 'matrix' | 'euler' | 'quaternion',
                                euler: currentTransform.rotation?.euler || { roll: 0, pitch: 0, yaw: 0 },
                              },
                            });
                          }}
                        >
                          <option value="euler">Euler (RPY)</option>
                          <option value="matrix">Rotation Matrix (3x3)</option>
                          <option value="quaternion">Quaternion</option>
                        </select>
                      </div>
                      {currentTransform.rotation?.type === 'euler' && (
                        <div className="form-group">
                          <label>Euler Angles (RPY - radyan):</label>
                          <div className="inline-inputs">
                            <input
                              type="number"
                              step="0.01"
                              placeholder="Roll"
                              value={currentTransform.rotation.euler?.roll ?? 0}
                              onChange={(e) => {
                                updateJointTransform(index - 1, index, {
                                  ...currentTransform,
                                  rotation: {
                                    ...currentTransform.rotation,
                                    type: 'euler',
                                    euler: {
                                      roll: parseFloat(e.target.value) || 0,
                                      pitch: currentTransform.rotation?.euler?.pitch || 0,
                                      yaw: currentTransform.rotation?.euler?.yaw || 0,
                                    },
                                  },
                                });
                              }}
                            />
                            <input
                              type="number"
                              step="0.01"
                              placeholder="Pitch"
                              value={currentTransform.rotation.euler?.pitch ?? 0}
                              onChange={(e) => {
                                updateJointTransform(index - 1, index, {
                                  ...currentTransform,
                                  rotation: {
                                    ...currentTransform.rotation,
                                    type: 'euler',
                                    euler: {
                                      roll: currentTransform.rotation?.euler?.roll || 0,
                                      pitch: parseFloat(e.target.value) || 0,
                                      yaw: currentTransform.rotation?.euler?.yaw || 0,
                                    },
                                  },
                                });
                              }}
                            />
                            <input
                              type="number"
                              step="0.01"
                              placeholder="Yaw"
                              value={currentTransform.rotation.euler?.yaw ?? 0}
                              onChange={(e) => {
                                updateJointTransform(index - 1, index, {
                                  ...currentTransform,
                                  rotation: {
                                    ...currentTransform.rotation,
                                    type: 'euler',
                                    euler: {
                                      roll: currentTransform.rotation?.euler?.roll || 0,
                                      pitch: currentTransform.rotation?.euler?.pitch || 0,
                                      yaw: parseFloat(e.target.value) || 0,
                                    },
                                  },
                                });
                              }}
                            />
                          </div>
                        </div>
                      )}
                      <div className="form-group">
                        <label>Scale (xyz):</label>
                        <div className="inline-inputs">
                          <input
                            type="number"
                            step="0.01"
                            placeholder="X"
                            value={currentTransform.scale?.x ?? 1}
                            onChange={(e) => {
                              updateJointTransform(index - 1, index, {
                                ...currentTransform,
                                scale: {
                                  x: parseFloat(e.target.value) || 1,
                                  y: currentTransform.scale?.y || 1,
                                  z: currentTransform.scale?.z || 1,
                                },
                              });
                            }}
                          />
                          <input
                            type="number"
                            step="0.01"
                            placeholder="Y"
                            value={currentTransform.scale?.y ?? 1}
                            onChange={(e) => {
                              updateJointTransform(index - 1, index, {
                                ...currentTransform,
                                scale: {
                                  x: currentTransform.scale?.x || 1,
                                  y: parseFloat(e.target.value) || 1,
                                  z: currentTransform.scale?.z || 1,
                                },
                              });
                            }}
                          />
                          <input
                            type="number"
                            step="0.01"
                            placeholder="Z"
                            value={currentTransform.scale?.z ?? 1}
                            onChange={(e) => {
                              updateJointTransform(index - 1, index, {
                                ...currentTransform,
                                scale: {
                                  x: currentTransform.scale?.x || 1,
                                  y: currentTransform.scale?.y || 1,
                                  z: parseFloat(e.target.value) || 1,
                                },
                              });
                            }}
                          />
                        </div>
                      </div>
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>

      <div className="panel-section">
        <h3>İşlemler</h3>
        <div className="button-group">
          <button onClick={handleCreateRobot} className="btn-primary">
            Robot Oluştur
          </button>
          <button onClick={handleSaveRobot} className="btn-secondary">
            Robot Kaydet
          </button>
          <button onClick={handleExportRobot} className="btn-secondary">
            JSON Dışa Aktar
          </button>
          <button onClick={handleExportURDF} className="btn-primary">
            URDF Oluştur
          </button>
          <label className="btn-secondary">
            Robot İçe Aktar
            <input
              type="file"
              accept=".json"
              onChange={handleImportRobot}
              style={{ display: 'none' }}
            />
          </label>
        </div>
      </div>

      {savedRobots.length > 0 && (
        <div className="panel-section">
          <h3>Kaydedilmiş Robotlar</h3>
          <div className="saved-robots-list">
            {savedRobots.map((robot, index) => (
              <div key={index} className="saved-robot-item">
                <div>
                  <strong>{robot.name}</strong>
                  {robot.description && <div className="robot-description">{robot.description}</div>}
                  <div className="robot-info">{robot.links.length} link</div>
                </div>
                <button onClick={() => handleLoadRobot(robot)} className="btn-small">
                  Yükle
                </button>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};

