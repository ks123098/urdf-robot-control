import { useState } from 'react';
import { useURDFStore } from '../store/urdfStore';

export const JointPanel = () => {
  const {
    joints,
    links,
    selectedLink,
    updateJointValue,
    resetJointValue,
    resetAllJoints,
    setSelectedLink,
    getJointLimitStatus,
  } = useURDFStore();
  
  const [hoveredJoint, setHoveredJoint] = useState<string | null>(null);

  if (joints.length === 0 && links.length === 0) {
    return (
      <div className="joint-panel">
        <h3>Kontroller</h3>
        <p>URDF dosyası yükleyin</p>
      </div>
    );
  }

  return (
    <div className="joint-panel">
      <h3>Kontroller</h3>

      {joints.length > 0 && (
        <div className="joints-section">
          <div className="joints-header">
            <h4>Eklemler ({joints.length})</h4>
            <button
              onClick={resetAllJoints}
              className="reset-all-button"
              title="Tüm eklemleri sıfırla"
            >
              <svg
                width="16"
                height="16"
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
          </div>
          {joints.map((joint) => {
            const isRevolute = joint.type === 'revolute' || joint.type === 'continuous';
            const min = joint.lower ?? (isRevolute ? -Math.PI : -1);
            const max = joint.upper ?? (isRevolute ? Math.PI : 1);
            const step = isRevolute ? 0.01 : 0.001;

            const isAtInitial = Math.abs(joint.value - joint.initialValue) < 0.001;
            const limitStatus = getJointLimitStatus(joint.name);
            const limitClass = limitStatus 
              ? `joint-limit-${limitStatus.status}` 
              : '';
            const isHovered = hoveredJoint === joint.name;

            return (
              <div 
                key={joint.name} 
                className={`joint-control ${limitClass}`}
                onMouseEnter={() => setHoveredJoint(joint.name)}
                onMouseLeave={() => setHoveredJoint(null)}
              >
                <label>
                  <span className="joint-name">{joint.name}</span>
                  <span className="joint-type">({joint.type})</span>
                  <div className="joint-value-group">
                    <span className="joint-value">
                      {isRevolute
                        ? `${(joint.value * (180 / Math.PI)).toFixed(2)}°`
                        : `${joint.value.toFixed(3)}m`}
                    </span>
                    {limitStatus && limitStatus.status !== 'normal' && (
                      <span 
                        className={`joint-limit-icon joint-limit-icon-${limitStatus.status}`}
                        title={
                          limitStatus.isExceeded
                            ? `Limit aşıldı! Limit: ${min.toFixed(2)} - ${max.toFixed(2)}`
                            : `Limit yakınlığı: %${limitStatus.proximityPercent.toFixed(1)}`
                        }
                      >
                        {limitStatus.isExceeded ? (
                          <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor">
                            <path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm1 15h-2v-2h2v2zm0-4h-2V7h2v6z"/>
                          </svg>
                        ) : limitStatus.status === 'critical' ? (
                          <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor">
                            <path d="M1 21h22L12 2 1 21zm12-3h-2v-2h2v2zm0-4h-2v-4h2v4z"/>
                          </svg>
                        ) : (
                          <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor">
                            <path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm1 15h-2v-2h2v2zm0-4h-2V7h2v6z"/>
                          </svg>
                        )}
                      </span>
                    )}
                    {!isAtInitial && (
                      <button
                        onClick={() => resetJointValue(joint.name)}
                        className="reset-joint-button"
                        title="Sıfırla"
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
                  </div>
                </label>
                <input
                  type="range"
                  min={min}
                  max={max}
                  step={step}
                  value={joint.value}
                  onChange={(e) =>
                    updateJointValue(joint.name, parseFloat(e.target.value))
                  }
                  className={limitClass}
                  style={{
                    '--limit-proximity': limitStatus 
                      ? `${Math.min(100, limitStatus.proximityPercent)}%` 
                      : '0%',
                  } as React.CSSProperties}
                />
                <div className="joint-limits">
                  <span>{min.toFixed(2)}</span>
                  {limitStatus && (
                    <span className={`joint-limit-indicator joint-limit-indicator-${limitStatus.status}`}>
                      {limitStatus.isExceeded 
                        ? 'LIMIT AŞILDI!' 
                        : limitStatus.proximityPercent >= 95
                        ? `%${limitStatus.proximityPercent.toFixed(0)}`
                        : limitStatus.proximityPercent >= 80
                        ? `%${limitStatus.proximityPercent.toFixed(0)}`
                        : ''}
                    </span>
                  )}
                  <span>{max.toFixed(2)}</span>
                </div>
                {isHovered && limitStatus && limitStatus.status !== 'normal' && (
                  <div className="joint-limit-tooltip">
                    <div className="tooltip-content">
                      <strong>Limit Durumu:</strong>
                      <div className="tooltip-status">
                        {limitStatus.isExceeded ? (
                          <span className="status-exceeded">Limit Aşıldı</span>
                        ) : limitStatus.status === 'critical' ? (
                          <span className="status-critical">Kritik Yakınlık</span>
                        ) : (
                          <span className="status-warning">Uyarı</span>
                        )}
                      </div>
                      <div className="tooltip-details">
                        <div>Yakınlık: %{limitStatus.proximityPercent.toFixed(1)}</div>
                        <div>Limit Mesafesi: {limitStatus.distanceToLimit.toFixed(4)}</div>
                        <div>Mevcut Değer: {joint.value.toFixed(4)}</div>
                        <div>Limit Aralığı: [{min.toFixed(2)}, {max.toFixed(2)}]</div>
                      </div>
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {links.length > 0 && (
        <div className="links-section">
          <h4>Linkler ({links.length})</h4>
          <div className="links-list">
            {links.map((link) => (
              <button
                key={link.name}
                className={`link-button ${
                  selectedLink === link.name ? 'selected' : ''
                }`}
                onClick={() =>
                  setSelectedLink(
                    selectedLink === link.name ? null : link.name
                  )
                }
              >
                {link.name}
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};

