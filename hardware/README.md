# Servo Control Server (pyFirmata + Arduino) - UI Entegrasyonu

Bu klasör, web arayüzünden (Vite/React) gelen komutları dinleyip Arduino üzerindeki 4 servo motoru pyFirmata ile kontrol eden küçük bir Python HTTP server içerir.

## Kurulum

```bash
pip install -r requirements.txt
```

## Çalıştırma

Varsayılan (COM4, pinler 7/5/6/9, port 8777):

```bash
python servo_server.py
```

Özelleştirme:

```bash
python servo_server.py --com COM4 --pins 7 5 6 9 --http-port 8777
```

## HTTP API

- `GET /api/status`
- `POST /api/set-servos`

Body örneği:

```json
{
  "angles_deg": [10, 20, 30, 40]
}
```

Alternatif formatlar:

```json
{ "servos": [ { "id": 1, "angle_deg": 10 }, { "id": 2, "angle_deg": 20 }, { "id": 3, "angle_deg": 30 }, { "id": 4, "angle_deg": 40 } ] }
```

Notlar:
- Açı sınırı: 0..180 derece clamp edilir.
- CORS açık (web UI localhost'tan çağırabilsin diye).

