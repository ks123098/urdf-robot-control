import { useState, useEffect, useRef, useCallback } from 'react';

export interface ROS2JointMessage {
  joint_name: string;
  position: number; // radyan
  velocity?: number;
  effort?: number;
}

export interface ROS2Message {
  joints?: ROS2JointMessage[];
  joint_angles?: Record<string, number>; // { "joint_1": 0.5, "joint_2": 1.2, ... }
  timestamp?: number;
}

interface UseROS2ConnectionOptions {
  url?: string; // WebSocket URL veya HTTP endpoint
  port?: number; // Port numarası
  protocol?: 'websocket' | 'http'; // Bağlantı protokolü
  autoConnect?: boolean; // Otomatik bağlan
  pollingInterval?: number; // HTTP için polling interval (ms)
}

export const useROS2Connection = (options: UseROS2ConnectionOptions = {}) => {
  const {
    url,
    port = 9090,
    protocol = 'websocket',
    autoConnect = false,
    pollingInterval = 100, // 100ms
  } = options;

  const [isConnected, setIsConnected] = useState(false);
  const [isConnecting, setIsConnecting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [lastMessage, setLastMessage] = useState<ROS2Message | null>(null);
  const [messageCount, setMessageCount] = useState(0);

  const wsRef = useRef<WebSocket | null>(null);
  const pollingIntervalRef = useRef<NodeJS.Timeout | null>(null);
  const reconnectTimeoutRef = useRef<NodeJS.Timeout | null>(null);
  const reconnectAttempts = useRef(0);
  const maxReconnectAttempts = 5;

  // WebSocket bağlantısı
  const connectWebSocket = useCallback((wsUrl: string) => {
    if (wsRef.current?.readyState === WebSocket.OPEN) {
      return; // Zaten bağlı
    }

    setIsConnecting(true);
    setError(null);

    try {
      const ws = new WebSocket(wsUrl);
      wsRef.current = ws;

      ws.onopen = () => {
        console.log('ROS2 WebSocket bağlantısı kuruldu:', wsUrl);
        setIsConnected(true);
        setIsConnecting(false);
        setError(null);
        reconnectAttempts.current = 0;
      };

      ws.onmessage = (event) => {
        try {
          const message: ROS2Message = JSON.parse(event.data);
          setLastMessage(message);
          setMessageCount((prev) => prev + 1);
        } catch (err) {
          console.error('ROS2 mesaj parse hatası:', err);
          setError('Mesaj parse edilemedi');
        }
      };

      ws.onerror = (event) => {
        console.error('ROS2 WebSocket hatası:', event);
        setError('WebSocket bağlantı hatası');
        setIsConnecting(false);
      };

      ws.onclose = () => {
        console.log('ROS2 WebSocket bağlantısı kapandı');
        setIsConnected(false);
        setIsConnecting(false);
        wsRef.current = null;

        // Otomatik yeniden bağlanma
        if (reconnectAttempts.current < maxReconnectAttempts) {
          reconnectAttempts.current++;
          const delay = Math.min(1000 * reconnectAttempts.current, 5000);
          console.log(`${delay}ms sonra yeniden bağlanma denemesi ${reconnectAttempts.current}/${maxReconnectAttempts}`);
          reconnectTimeoutRef.current = setTimeout(() => {
            connectWebSocket(wsUrl);
          }, delay);
        } else {
          setError('Maksimum yeniden bağlanma denemesi aşıldı');
        }
      };
    } catch (err) {
      console.error('WebSocket oluşturma hatası:', err);
      setError(err instanceof Error ? err.message : 'WebSocket bağlantı hatası');
      setIsConnecting(false);
    }
  }, []);

  // HTTP polling bağlantısı
  const connectHTTP = useCallback((httpUrl: string) => {
    setIsConnecting(true);
    setError(null);

    const poll = async () => {
      try {
        const response = await fetch(httpUrl, {
          method: 'GET',
          headers: {
            'Content-Type': 'application/json',
          },
        });

        if (!response.ok) {
          throw new Error(`HTTP ${response.status}: ${response.statusText}`);
        }

        const message: ROS2Message = await response.json();
        setLastMessage(message);
        setMessageCount((prev) => prev + 1);
        setIsConnected(true);
        setIsConnecting(false);
        setError(null);
        reconnectAttempts.current = 0;
      } catch (err) {
        console.error('ROS2 HTTP polling hatası:', err);
        setError(err instanceof Error ? err.message : 'HTTP bağlantı hatası');
        setIsConnected(false);
        setIsConnecting(false);

        // Yeniden bağlanma
        if (reconnectAttempts.current < maxReconnectAttempts) {
          reconnectAttempts.current++;
        }
      }
    };

    // İlk poll
    poll();

    // Periyodik polling
    pollingIntervalRef.current = setInterval(poll, pollingInterval);
  }, [pollingInterval]);

  // Bağlan
  const connect = useCallback(() => {
    if (!url && !port) {
      setError('URL veya port belirtilmedi');
      return;
    }

    const connectionUrl = url || (protocol === 'websocket' 
      ? `ws://localhost:${port}` 
      : `http://localhost:${port}/joints`);

    if (protocol === 'websocket') {
      connectWebSocket(connectionUrl);
    } else {
      connectHTTP(connectionUrl);
    }
  }, [url, port, protocol, connectWebSocket, connectHTTP]);

  // Bağlantıyı kes
  const disconnect = useCallback(() => {
    if (wsRef.current) {
      wsRef.current.close();
      wsRef.current = null;
    }

    if (pollingIntervalRef.current) {
      clearInterval(pollingIntervalRef.current);
      pollingIntervalRef.current = null;
    }

    if (reconnectTimeoutRef.current) {
      clearTimeout(reconnectTimeoutRef.current);
      reconnectTimeoutRef.current = null;
    }

    setIsConnected(false);
    setIsConnecting(false);
    setError(null);
    reconnectAttempts.current = 0;
  }, []);

  // Otomatik bağlan
  useEffect(() => {
    if (autoConnect && (url || port)) {
      connect();
    }

    return () => {
      disconnect();
    };
  }, [autoConnect, url, port, connect, disconnect]);

  return {
    isConnected,
    isConnecting,
    error,
    lastMessage,
    messageCount,
    connect,
    disconnect,
  };
};

