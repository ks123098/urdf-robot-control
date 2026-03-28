import { useURDFStore } from '../store/urdfStore';

export const RobotTransformPanel = () => {
  const { robotPosition, robotRotation, setRobotPosition, setRobotRotation, resetRobotTransform, robot } = useURDFStore();

  if (!robot) {
    return (
      <div className="transform-panel">
        <h3>Robot Transform</h3>
        <p>Robot yüklenmedi</p>
      </div>
    );
  }

  const handlePositionChange = (axis: 'x' | 'y' | 'z', value: number) => {
    setRobotPosition({
      ...robotPosition,
      [axis]: value,
    });
  };

  const handleRotationChange = (axis: 'x' | 'y' | 'z', value: number) => {
    setRobotRotation({
      ...robotRotation,
      [axis]: value,
    });
  };

  return (
    <div className="transform-panel">
      <h3>Robot Transform</h3>
      
      {/* Position Controls */}
      <div className="transform-section">
        <div className="transform-group">
          <h4>Konum (Position)</h4>
          <div className="transform-controls">
            <div className="transform-control">
              <label className="transform-label">
                <span>X:</span>
                <input
                  type="number"
                  step="0.01"
                  value={robotPosition.x.toFixed(2)}
                  onChange={(e) => handlePositionChange('x', parseFloat(e.target.value) || 0)}
                  className="transform-input"
                />
                <input
                  type="range"
                  min="-5"
                  max="5"
                  step="0.01"
                  value={robotPosition.x}
                  onChange={(e) => handlePositionChange('x', parseFloat(e.target.value))}
                  className="transform-slider"
                />
              </label>
            </div>
            <div className="transform-control">
              <label className="transform-label">
                <span>Y:</span>
                <input
                  type="number"
                  step="0.01"
                  value={robotPosition.y.toFixed(2)}
                  onChange={(e) => handlePositionChange('y', parseFloat(e.target.value) || 0)}
                  className="transform-input"
                />
                <input
                  type="range"
                  min="-5"
                  max="5"
                  step="0.01"
                  value={robotPosition.y}
                  onChange={(e) => handlePositionChange('y', parseFloat(e.target.value))}
                  className="transform-slider"
                />
              </label>
            </div>
            <div className="transform-control">
              <label className="transform-label">
                <span>Z:</span>
                <input
                  type="number"
                  step="0.01"
                  value={robotPosition.z.toFixed(2)}
                  onChange={(e) => handlePositionChange('z', parseFloat(e.target.value) || 0)}
                  className="transform-input"
                />
                <input
                  type="range"
                  min="-5"
                  max="5"
                  step="0.01"
                  value={robotPosition.z}
                  onChange={(e) => handlePositionChange('z', parseFloat(e.target.value))}
                  className="transform-slider"
                />
              </label>
            </div>
          </div>
        </div>

        {/* Rotation Controls */}
        <div className="transform-group">
          <h4>Rotasyon (Rotation)</h4>
          <div className="transform-controls">
            <div className="transform-control">
              <label className="transform-label">
                <span>X (Roll):</span>
                <input
                  type="number"
                  step="0.01"
                  value={(robotRotation.x * 180 / Math.PI).toFixed(2)}
                  onChange={(e) => handleRotationChange('x', (parseFloat(e.target.value) || 0) * Math.PI / 180)}
                  className="transform-input"
                />
                <input
                  type="range"
                  min="-180"
                  max="180"
                  step="0.1"
                  value={robotRotation.x * 180 / Math.PI}
                  onChange={(e) => handleRotationChange('x', parseFloat(e.target.value) * Math.PI / 180)}
                  className="transform-slider"
                />
              </label>
            </div>
            <div className="transform-control">
              <label className="transform-label">
                <span>Y (Pitch):</span>
                <input
                  type="number"
                  step="0.01"
                  value={(robotRotation.y * 180 / Math.PI).toFixed(2)}
                  onChange={(e) => handleRotationChange('y', (parseFloat(e.target.value) || 0) * Math.PI / 180)}
                  className="transform-input"
                />
                <input
                  type="range"
                  min="-180"
                  max="180"
                  step="0.1"
                  value={robotRotation.y * 180 / Math.PI}
                  onChange={(e) => handleRotationChange('y', parseFloat(e.target.value) * Math.PI / 180)}
                  className="transform-slider"
                />
              </label>
            </div>
            <div className="transform-control">
              <label className="transform-label">
                <span>Z (Yaw):</span>
                <input
                  type="number"
                  step="0.01"
                  value={(robotRotation.z * 180 / Math.PI).toFixed(2)}
                  onChange={(e) => handleRotationChange('z', (parseFloat(e.target.value) || 0) * Math.PI / 180)}
                  className="transform-input"
                />
                <input
                  type="range"
                  min="-180"
                  max="180"
                  step="0.1"
                  value={robotRotation.z * 180 / Math.PI}
                  onChange={(e) => handleRotationChange('z', parseFloat(e.target.value) * Math.PI / 180)}
                  className="transform-slider"
                />
              </label>
            </div>
          </div>
        </div>

        {/* Reset Button */}
        <div className="transform-actions">
          <button
            onClick={resetRobotTransform}
            className="reset-all-button"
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
            Transform'u Sıfırla
          </button>
        </div>
      </div>
    </div>
  );
};

