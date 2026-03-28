import { useState, useEffect } from 'react';
import { useROS2Connection, ROS2Message } from '../hooks/useROS2Connection';
import { useURDFStore } from '../store/urdfStore';
import './ROS2Panel.css';

export const ROS2Panel = () => {
  const { joints, updateJointValue } = useURDFStore();
  const [port, setPort] = useState(9090);
  const [protocol, setProtocol] = useState<'websocket' | 'http'>('websocket');
  const [url, setUrl] = useState('');
  const [autoApply, setAutoApply] = useState(true);

  const {
    isConnected,
    isConnecting,
    error,
    lastMessage,
    messageCount,
    connect,
    disconnect,
  } = useROS2Connection({
    url: url || undefined,
    port: url ? undefined : port,
    protocol,
    autoConnect: false,
    pollingInterval: 100,
  });

  // ROS2 mesajlarını robot'a uygula
  useEffect(() => {
    if (!autoApply || !lastMessage || !isConnected) return;

    // Mesaj formatını kontrol et ve joint değerlerini güncelle
    if (lastMessage.joint_angles) {
      // Format: { "joint_1": 0.5, "joint_2": 1.2, ... }
      Object.entries(lastMessage.joint_angles).forEach(([jointName, angle]) => {
        const joint = joints.find((j) => j.name === jointName);
        if (joint) {
          const min = joint.lower ?? -Math.PI;
          const max = joint.upper ?? Math.PI;
          const clampedValue = Math.max(min, Math.min(max, angle));
          updateJointValue(jointName, clampedValue);
        }
      });
    } else if (lastMessage.joints && Array.isArray(lastMessage.joints)) {
      // Format: [{ joint_name: "joint_1", position: 0.5 }, ...]
      lastMessage.joints.forEach((jointMsg) => {
        const joint = joints.find((j) => j.name === jointMsg.joint_name);
        if (joint) {
          const min = joint.lower ?? -Math.PI;
          const max = joint.upper ?? Math.PI;
          const clampedValue = Math.max(min, Math.min(max, jointMsg.position));
          updateJointValue(jointMsg.joint_name, clampedValue);
        }
      });
    }
  }, [lastMessage, autoApply, isConnected, joints, updateJointValue]);

  const handleConnect = () => {
    connect();
  };

  const handleDisconnect = () => {
    disconnect();
  };

  return (
    <div className="ros2-panel">
      <div className="ros2-header">
        <h3>ROS2 Bağlantısı</h3>
        <div className={`ros2-status ${isConnected ? 'connected' : isConnecting ? 'connecting' : 'disconnected'}`}>
          {isConnected ? '● Bağlı' : isConnecting ? '○ Bağlanıyor...' : '○ Bağlı Değil'}
        </div>
      </div>

      <div className="ros2-content">
        {/* Bağlantı Ayarları */}
        <div className="ros2-section">
          <label className="ros2-label">Protokol:</label>
          <div className="ros2-protocol-buttons">
            <button
              className={protocol === 'websocket' ? 'active' : ''}
              onClick={() => setProtocol('websocket')}
              disabled={isConnected}
            >
              WebSocket
            </button>
            <button
              className={protocol === 'http' ? 'active' : ''}
              onClick={() => setProtocol('http')}
              disabled={isConnected}
            >
              HTTP
            </button>
          </div>
        </div>

        <div className="ros2-section">
          <label className="ros2-label" htmlFor="ros2-url">
            URL (opsiyonel):
          </label>
          <input
            id="ros2-url"
            type="text"
            value={url}
            onChange={(e) => setUrl(e.target.value)}
            placeholder={protocol === 'websocket' ? 'ws://localhost:9090' : 'http://localhost:9090/joints'}
            disabled={isConnected}
            className="ros2-input"
          />
        </div>

        {!url && (
          <div className="ros2-section">
            <label className="ros2-label" htmlFor="ros2-port">
              Port:
            </label>
            <input
              id="ros2-port"
              type="number"
              value={port}
              onChange={(e) => setPort(Number(e.target.value))}
              min="1"
              max="65535"
              disabled={isConnected}
              className="ros2-input"
            />
          </div>
        )}

        {/* Bağlantı Butonları */}
        <div className="ros2-section">
          {!isConnected ? (
            <button
              className="ros2-button connect"
              onClick={handleConnect}
              disabled={isConnecting}
            >
              {isConnecting ? 'Bağlanıyor...' : 'Bağlan'}
            </button>
          ) : (
            <button
              className="ros2-button disconnect"
              onClick={handleDisconnect}
            >
              Bağlantıyı Kes
            </button>
          )}
        </div>

        {/* Hata Mesajı */}
        {error && (
          <div className="ros2-error">
            <span>⚠️ {error}</span>
          </div>
        )}

        {/* Bağlantı Bilgileri */}
        {isConnected && (
          <>
            <div className="ros2-section">
              <div className="ros2-info">
                <span>Mesaj Sayısı: {messageCount}</span>
                <label className="ros2-checkbox">
                  <input
                    type="checkbox"
                    checked={autoApply}
                    onChange={(e) => setAutoApply(e.target.checked)}
                  />
                  <span>Otomatik Uygula</span>
                </label>
              </div>
            </div>

            {/* Son Mesaj */}
            {lastMessage && (
              <div className="ros2-section">
                <label className="ros2-label">Son Mesaj:</label>
                <div className="ros2-message-preview">
                  <pre>{JSON.stringify(lastMessage, null, 2)}</pre>
                </div>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
};

