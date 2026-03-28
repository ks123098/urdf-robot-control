import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useURDFStore } from '../store/urdfStore';
import './PhysicalRobotPanel.css';

type ServoIndex = 0 | 1 | 2 | 3;

type ServoCommandBody =
  | { angles_deg: [number, number, number, number] }
  | { servos: Array<{ id: number; angle_deg: number }> };

function clampDeg(v: number) {
  if (Number.isNaN(v)) return 0;
  return Math.max(0, Math.min(180, v));
}

function radToDeg(rad: number) {
  return rad * (180 / Math.PI);
}

function degToRad(deg: number) {
  return deg * (Math.PI / 180);
}

export const PhysicalRobotPanel = () => {
  const { joints, updateJointValue } = useURDFStore();

  const [host, setHost] = useState('localhost');
  const [port, setPort] = useState(8777);
  const [isConnected, setIsConnected] = useState(false);
  const [isConnecting, setIsConnecting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [lastStatus, setLastStatus] = useState<any>(null);

  const [hardwareEnabled, setHardwareEnabled] = useState(false);
  const [syncToJoints, setSyncToJoints] = useState(true);

  const movableJoints = useMemo(() => {
    return joints.filter((j) => j.type !== 'fixed');
  }, [joints]);

  const defaultMap = useMemo(() => {
    const names = movableJoints.map((j) => j.name);
    return [
      names[0] ?? '',
      names[1] ?? '',
      names[2] ?? '',
      names[3] ?? '',
    ] as [string, string, string, string];
  }, [movableJoints]);

  const [jointMap, setJointMap] = useState<[string, string, string, string]>(defaultMap);

  // URDF değişince default map'i güncelle
  useEffect(() => {
    setJointMap(defaultMap);
  }, [defaultMap]);

  const [anglesDeg, setAnglesDeg] = useState<[number, number, number, number]>([90, 90, 90, 90]);

  // Joint -> slider sync
  useEffect(() => {
    if (!syncToJoints) return;
    const next: [number, number, number, number] = [...anglesDeg] as any;
    let changed = false;

    (jointMap as string[]).forEach((jn, idx) => {
      if (!jn) return;
      const j = joints.find((x) => x.name === jn);
      if (!j) return;
      const deg = clampDeg(radToDeg(j.value));
      if (Math.abs(deg - next[idx as ServoIndex]) > 0.5) {
        next[idx as ServoIndex] = deg;
        changed = true;
      }
    });

    if (changed) setAnglesDeg(next);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [joints, jointMap, syncToJoints]);

  const statusAbortRef = useRef<AbortController | null>(null);

  const connect = useCallback(async () => {
    const baseUrl = `http://${host}:${port}`;
    setIsConnecting(true);
    setError(null);
    setIsConnected(false);
    try {
      statusAbortRef.current?.abort();
      const ac = new AbortController();
      statusAbortRef.current = ac;

      const res = await fetch(`${baseUrl}/api/status`, { signal: ac.signal });
      if (!res.ok) throw new Error(`HTTP ${res.status}: ${res.statusText}`);
      const data = await res.json();
      setLastStatus(data);
      setIsConnected(true);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Bağlantı hatası');
    } finally {
      setIsConnecting(false);
    }
  }, [host, port]);

  const disconnect = useCallback(() => {
    statusAbortRef.current?.abort();
    statusAbortRef.current = null;
    setIsConnected(false);
    setHardwareEnabled(false);
  }, []);

  // Status polling (bağlıyken)
  useEffect(() => {
    if (!isConnected) return;
    const baseUrl = `http://${host}:${port}`;
    const id = window.setInterval(async () => {
      try {
        const res = await fetch(`${baseUrl}/api/status`);
        if (!res.ok) return;
        const data = await res.json();
        setLastStatus(data);
      } catch {
        // sessiz
      }
    }, 1000);
    return () => window.clearInterval(id);
  }, [isConnected, host, port]);

  const sendTimeoutRef = useRef<number | null>(null);

  const sendAngles = useCallback(
    (next: [number, number, number, number]) => {
      if (!hardwareEnabled || !isConnected) return;
      const baseUrl = `http://${host}:${port}`;

      if (sendTimeoutRef.current) window.clearTimeout(sendTimeoutRef.current);
      sendTimeoutRef.current = window.setTimeout(async () => {
        try {
          const body: ServoCommandBody = { angles_deg: next };
          const res = await fetch(`${baseUrl}/api/set-servos`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(body),
          });
          if (!res.ok) {
            const txt = await res.text();
            throw new Error(`Komut başarısız: HTTP ${res.status} ${txt}`);
          }
        } catch (e) {
          setError(e instanceof Error ? e.message : 'Komut gönderilemedi');
        }
      }, 60);
    },
    [hardwareEnabled, isConnected, host, port]
  );

  const applyToJoints = useCallback(
    (idx: ServoIndex, deg: number) => {
      const jointName = jointMap[idx];
      if (!jointName) return;
      updateJointValue(jointName, degToRad(deg));
    },
    [jointMap, updateJointValue]
  );

  const handleAngleChange = useCallback(
    (idx: ServoIndex, value: number) => {
      const deg = clampDeg(value);
      const next: [number, number, number, number] = [...anglesDeg] as any;
      next[idx] = deg;
      setAnglesDeg(next);

      if (syncToJoints) applyToJoints(idx, deg);
      sendAngles(next);
    },
    [anglesDeg, applyToJoints, sendAngles, syncToJoints]
  );

  const handleSetAll = useCallback(
    (deg: number) => {
      const v = clampDeg(deg);
      const next: [number, number, number, number] = [v, v, v, v];
      setAnglesDeg(next);
      if (syncToJoints) {
        ([
          0, 1, 2, 3,
        ] as ServoIndex[]).forEach((i) => applyToJoints(i, v));
      }
      sendAngles(next);
    },
    [applyToJoints, sendAngles, syncToJoints]
  );

  const statusText = isConnected ? '● Bağlı' : isConnecting ? '○ Bağlanıyor...' : '○ Bağlı Değil';

  return (
    <div className="physical-robot-panel">
      <div className="physical-robot-header">
        <h3>Fiziksel Robot (4 Servo)</h3>
        <div className={`physical-robot-status ${isConnected ? 'connected' : isConnecting ? 'connecting' : 'disconnected'}`}>
          {statusText}
        </div>
      </div>

      <div className="physical-robot-content">
        <div className="physical-robot-section">
          <label className="physical-robot-label" htmlFor="servo-host">TCP IP / Host</label>
          <input
            id="servo-host"
            className="physical-robot-input"
            type="text"
            value={host}
            onChange={(e) => setHost(e.target.value)}
            placeholder="localhost veya 192.168.x.x"
            disabled={isConnected || isConnecting}
          />
          <label className="physical-robot-label" htmlFor="servo-port">Port</label>
          <input
            id="servo-port"
            className="physical-robot-input"
            type="number"
            value={port}
            onChange={(e) => setPort(Number(e.target.value) || 0)}
            min={1}
            max={65535}
            disabled={isConnected || isConnecting}
          />
          <div className="physical-robot-actions">
            {!isConnected ? (
              <button className="physical-robot-button connect" onClick={connect} disabled={isConnecting}>
                {isConnecting ? 'Bağlanıyor...' : 'Bağlan'}
              </button>
            ) : (
              <button className="physical-robot-button disconnect" onClick={disconnect}>
                Bağlantıyı Kes
              </button>
            )}
          </div>
        </div>

        <div className="physical-robot-section physical-robot-toggles">
          <label className="physical-robot-checkbox">
            <input
              type="checkbox"
              checked={hardwareEnabled}
              onChange={(e) => setHardwareEnabled(e.target.checked)}
              disabled={!isConnected}
            />
            <span>Gerçek robota gönder (Enable)</span>
          </label>
          <label className="physical-robot-checkbox">
            <input
              type="checkbox"
              checked={syncToJoints}
              onChange={(e) => setSyncToJoints(e.target.checked)}
            />
            <span>Simülasyon joint'leri ile senkron</span>
          </label>
        </div>

        {error && (
          <div className="physical-robot-error">
            <span>⚠️ {error}</span>
          </div>
        )}

        <div className="physical-robot-section">
          <div className="physical-robot-quick">
            <button className="physical-robot-button secondary" onClick={() => handleSetAll(90)} disabled={!isConnected && hardwareEnabled}>
              Hepsini 90°
            </button>
            <button className="physical-robot-button secondary" onClick={() => handleSetAll(0)} disabled={!isConnected && hardwareEnabled}>
              Hepsini 0°
            </button>
            <button className="physical-robot-button secondary" onClick={() => handleSetAll(180)} disabled={!isConnected && hardwareEnabled}>
              Hepsini 180°
            </button>
          </div>
        </div>

        <div className="physical-robot-section">
          <h4>Servo Kontrol</h4>

          {( [0, 1, 2, 3] as ServoIndex[]).map((i) => (
            <div key={i} className="physical-robot-servo">
              <div className="physical-robot-servo-header">
                <div className="physical-robot-servo-title">
                  <strong>Servo {i + 1}</strong>
                  <span className="physical-robot-servo-value">{anglesDeg[i].toFixed(0)}°</span>
                </div>

                <select
                  className="physical-robot-select"
                  value={jointMap[i]}
                  onChange={(e) => {
                    const next = [...jointMap] as [string, string, string, string];
                    next[i] = e.target.value;
                    setJointMap(next);
                  }}
                  disabled={!syncToJoints}
                  title="Hangi joint bu servoya bağlı?"
                >
                  <option value="">(joint seç)</option>
                  {movableJoints.map((j) => (
                    <option key={j.name} value={j.name}>{j.name}</option>
                  ))}
                </select>
              </div>

              <input
                type="range"
                min={0}
                max={180}
                step={1}
                value={anglesDeg[i]}
                onChange={(e) => handleAngleChange(i, parseFloat(e.target.value))}
              />
            </div>
          ))}
        </div>

        {lastStatus && (
          <div className="physical-robot-section">
            <label className="physical-robot-label">Server Status</label>
            <div className="physical-robot-message-preview">
              <pre>{JSON.stringify(lastStatus, null, 2)}</pre>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

