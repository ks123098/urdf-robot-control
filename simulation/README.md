# URDF Forward Kinematics Simulator

Bu modül URDF dosyaları için forward kinematics simülasyonu sağlar.

## Kurulum

```bash
pip install -r requirements.txt
```

## Kullanım

### Forward Kinematics Script

```bash
python forward_kinematics.py <urdf_file>
```

### Simulation Server

```bash
python simulation_server.py <urdf_file> [http_port] [ws_port]
```

Varsayılan portlar:
- HTTP: 8765
- WebSocket: 8766

## API Endpoints

### HTTP API

- `GET /api/status` - Simülasyon durumunu al
- `GET /api/link-poses` - Link pozisyonlarını al
- `POST /api/start` - Simülasyonu başlat
- `POST /api/pause` - Simülasyonu duraklat
- `POST /api/resume` - Simülasyonu devam ettir
- `POST /api/stop` - Simülasyonu durdur
- `POST /api/reset` - Simülasyonu sıfırla
- `POST /api/step-forward` - Bir adım ileri git
- `POST /api/step-backward` - Bir adım geri git
- `POST /api/set-joints` - Joint açılarını ayarla
  ```json
  {
    "joints": {
      "joint_1": 0.5,
      "joint_2": -0.3
    }
  }
  ```

### WebSocket API

WebSocket bağlantısı: `ws://localhost:8766`

Komutlar:
```json
{
  "command": "start|pause|resume|stop|reset|step_forward|step_backward|set_joints|get_status",
  "joints": {...}  // set_joints için gerekli
}
```

