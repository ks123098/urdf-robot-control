#!/usr/bin/env python3
"""
Servo Control HTTP Server

UI (React/Vite) -> HTTP -> pyFirmata -> Arduino servolar

Endpoints:
  GET  /api/status
  POST /api/set-servos

POST body examples:
  {"angles_deg":[10,20,30,40]}
  {"servos":[{"id":1,"angle_deg":10},{"id":2,"angle_deg":20},{"id":3,"angle_deg":30},{"id":4,"angle_deg":40}]}
"""

import json
import time
import argparse
import threading
from http.server import HTTPServer, BaseHTTPRequestHandler

from pyfirmata import Arduino, SERVO


def clamp(v, lo=0, hi=180):
    try:
        v = float(v)
    except Exception:
        v = 0.0
    return max(lo, min(hi, v))


class ServoController:
    def __init__(self, com_port: str, pins: list[int]):
        self.com_port = com_port
        self.pins = pins
        self.board = Arduino(self.com_port)
        self.lock = threading.Lock()
        self.last_angles = [90, 90, 90, 90]
        self.last_update_ts = 0.0

        for pin in self.pins:
            self.board.digital[pin].mode = SERVO

        # Servoları orta noktaya al (opsiyonel ama güvenli)
        self.set_angles(self.last_angles)

    def set_angles(self, angles_deg: list[float]):
        angles_deg = [clamp(a) for a in angles_deg]
        if len(angles_deg) != 4:
            raise ValueError("angles_deg must have length 4")

        with self.lock:
            for pin, angle in zip(self.pins, angles_deg):
                self.board.digital[pin].write(angle)
            self.last_angles = angles_deg
            self.last_update_ts = time.time()

    def status(self):
        with self.lock:
            return {
                "ok": True,
                "com_port": self.com_port,
                "pins": self.pins,
                "last_angles_deg": self.last_angles,
                "last_update_ts": self.last_update_ts,
            }


class Handler(BaseHTTPRequestHandler):
    controller: ServoController | None = None

    def _send_json(self, status_code: int, data: dict):
        self.send_response(status_code)
        self.send_header("Content-Type", "application/json")
        # CORS
        self.send_header("Access-Control-Allow-Origin", "*")
        self.send_header("Access-Control-Allow-Methods", "GET, POST, OPTIONS")
        self.send_header("Access-Control-Allow-Headers", "Content-Type")
        self.end_headers()
        self.wfile.write(json.dumps(data).encode("utf-8"))

    def do_OPTIONS(self):
        self._send_json(200, {"ok": True})

    def do_GET(self):
        if self.path.startswith("/api/status"):
            if not Handler.controller:
                return self._send_json(500, {"ok": False, "error": "controller_not_ready"})
            return self._send_json(200, Handler.controller.status())
        return self._send_json(404, {"ok": False, "error": "not_found"})

    def do_POST(self):
        if self.path.startswith("/api/set-servos"):
            if not Handler.controller:
                return self._send_json(500, {"ok": False, "error": "controller_not_ready"})

            try:
                length = int(self.headers.get("Content-Length", "0"))
                raw = self.rfile.read(length).decode("utf-8") if length > 0 else "{}"
                body = json.loads(raw)
            except Exception as e:
                return self._send_json(400, {"ok": False, "error": "invalid_json", "detail": str(e)})

            angles = None

            if isinstance(body, dict) and "angles_deg" in body and isinstance(body["angles_deg"], list):
                angles = body["angles_deg"]
            elif isinstance(body, dict) and "servos" in body and isinstance(body["servos"], list):
                angles_map = {}
                for item in body["servos"]:
                    try:
                        sid = int(item.get("id"))
                        ang = item.get("angle_deg")
                        angles_map[sid] = ang
                    except Exception:
                        continue
                angles = [angles_map.get(1, 90), angles_map.get(2, 90), angles_map.get(3, 90), angles_map.get(4, 90)]
            else:
                return self._send_json(400, {"ok": False, "error": "missing_angles"})

            try:
                Handler.controller.set_angles(angles)
            except Exception as e:
                return self._send_json(500, {"ok": False, "error": "set_failed", "detail": str(e)})

            return self._send_json(200, {"ok": True, "angles_deg": [clamp(a) for a in angles]})

        return self._send_json(404, {"ok": False, "error": "not_found"})

    def log_message(self, format, *args):
        # HTTP log spam istemiyoruz
        pass


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--com", default="COM4", help="Arduino COM port (örn: COM4)")
    parser.add_argument("--pins", nargs=4, type=int, default=[7, 5, 6, 9], help="4 servo pin (örn: 7 5 6 9)")
    parser.add_argument("--http-port", type=int, default=8777, help="HTTP port")
    args = parser.parse_args()

    print(f"[servo_server] starting: com={args.com} pins={args.pins} http_port={args.http_port}")
    controller = ServoController(args.com, args.pins)
    Handler.controller = controller

    server = HTTPServer(("0.0.0.0", args.http_port), Handler)
    print(f"[servo_server] listening on http://localhost:{args.http_port}")
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        print("[servo_server] stopping...")
    finally:
        try:
            server.server_close()
        except Exception:
            pass


if __name__ == "__main__":
    main()

