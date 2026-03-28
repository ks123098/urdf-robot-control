#!/usr/bin/env python3
"""
Top-level server launcher for this workspace.

Şu an için sadece 4 servo kontrol server'ını (pyFirmata + HTTP API) başlatır.

Kullanım:
  python server.py --com COM4 --pins 7 5 6 9 --http-port 8777
"""

from hardware.servo_server import main


if __name__ == "__main__":
  main()

