#!/usr/bin/env python3
"""
Simulation Web Server
WebSocket ve HTTP API ile simulasyon kontrolü sağlar
"""

import json
import asyncio
try:
    import websockets
except ImportError:
    print("websockets kütüphanesi yükleniyor...")
    print("pip install websockets")
    websockets = None

from http.server import HTTPServer, BaseHTTPRequestHandler
from urllib.parse import urlparse, parse_qs
import threading
from forward_kinematics import SimulationServer
import sys
import os


class SimulationAPIHandler(BaseHTTPRequestHandler):
    """HTTP API Handler"""
    
    def __init__(self, simulation_server, *args, **kwargs):
        self.simulation_server = simulation_server
        super().__init__(*args, **kwargs)
    
    def do_OPTIONS(self):
        """CORS preflight"""
        self.send_response(200)
        self.send_header('Access-Control-Allow-Origin', '*')
        self.send_header('Access-Control-Allow-Methods', 'GET, POST, OPTIONS')
        self.send_header('Access-Control-Allow-Headers', 'Content-Type')
        self.end_headers()
    
    def do_GET(self):
        """GET istekleri"""
        parsed_path = urlparse(self.path)
        path = parsed_path.path
        
        self.send_response(200)
        self.send_header('Content-Type', 'application/json')
        self.send_header('Access-Control-Allow-Origin', '*')
        self.end_headers()
        
        if path == '/api/status':
            status = self.simulation_server.get_status()
            self.wfile.write(json.dumps(status).encode())
        
        elif path == '/api/link-poses':
            poses = self.simulation_server.get_link_poses()
            self.wfile.write(json.dumps(poses).encode())
        
        else:
            self.wfile.write(json.dumps({'error': 'Not found'}).encode())
    
    def do_POST(self):
        """POST istekleri"""
        parsed_path = urlparse(self.path)
        path = parsed_path.path
        
        content_length = int(self.headers['Content-Length'])
        post_data = self.rfile.read(content_length)
        
        try:
            data = json.loads(post_data.decode('utf-8'))
        except:
            data = {}
        
        self.send_response(200)
        self.send_header('Content-Type', 'application/json')
        self.send_header('Access-Control-Allow-Origin', '*')
        self.end_headers()
        
        response = {'success': False}
        
        if path == '/api/start':
            self.simulation_server.start_simulation()
            response['success'] = True
        
        elif path == '/api/pause':
            self.simulation_server.pause_simulation()
            response['success'] = True
        
        elif path == '/api/resume':
            self.simulation_server.resume_simulation()
            response['success'] = True
        
        elif path == '/api/stop':
            self.simulation_server.stop_simulation()
            response['success'] = True
        
        elif path == '/api/reset':
            self.simulation_server.reset_simulation()
            response['success'] = True
        
        elif path == '/api/step-forward':
            self.simulation_server.step_forward()
            response['success'] = True
        
        elif path == '/api/step-backward':
            self.simulation_server.step_backward()
            response['success'] = True
        
        elif path == '/api/set-joints':
            if 'joints' in data:
                success = self.simulation_server.set_joint_angles(data['joints'])
                response['success'] = success
        
        elif path == '/api/set-speed':
            if 'speed' in data:
                self.simulation_server.simulation_speed = data['speed']
                response['success'] = True
        
        self.wfile.write(json.dumps(response).encode())
    
    def log_message(self, format, *args):
        """Log mesajlarını bastır"""
        pass


async def websocket_handler(websocket, path, simulation_server):
    """WebSocket handler"""
    await websocket.send(json.dumps({
        'type': 'connected',
        'message': 'Simulation server connected'
    }))
    
    try:
        async for message in websocket:
            try:
                data = json.loads(message)
                command = data.get('command')
                
                if command == 'start':
                    simulation_server.start_simulation()
                    await websocket.send(json.dumps({'type': 'status', 'data': simulation_server.get_status()}))
                
                elif command == 'pause':
                    simulation_server.pause_simulation()
                    await websocket.send(json.dumps({'type': 'status', 'data': simulation_server.get_status()}))
                
                elif command == 'resume':
                    simulation_server.resume_simulation()
                    await websocket.send(json.dumps({'type': 'status', 'data': simulation_server.get_status()}))
                
                elif command == 'stop':
                    simulation_server.stop_simulation()
                    await websocket.send(json.dumps({'type': 'status', 'data': simulation_server.get_status()}))
                
                elif command == 'reset':
                    simulation_server.reset_simulation()
                    await websocket.send(json.dumps({'type': 'status', 'data': simulation_server.get_status()}))
                
                elif command == 'step_forward':
                    simulation_server.step_forward()
                    await websocket.send(json.dumps({'type': 'status', 'data': simulation_server.get_status()}))
                
                elif command == 'step_backward':
                    simulation_server.step_backward()
                    await websocket.send(json.dumps({'type': 'status', 'data': simulation_server.get_status()}))
                
                elif command == 'set_joints':
                    joints = data.get('joints', {})
                    simulation_server.set_joint_angles(joints)
                    poses = simulation_server.get_link_poses()
                    await websocket.send(json.dumps({
                        'type': 'link_poses',
                        'data': poses
                    }))
                
                elif command == 'get_status':
                    await websocket.send(json.dumps({
                        'type': 'status',
                        'data': simulation_server.get_status()
                    }))
                
            except json.JSONDecodeError:
                await websocket.send(json.dumps({'type': 'error', 'message': 'Invalid JSON'}))
    
    except websockets.exceptions.ConnectionClosed:
        pass


def start_http_server(simulation_server, port=8765):
    """HTTP server başlat"""
    handler = lambda *args, **kwargs: SimulationAPIHandler(simulation_server, *args, **kwargs)
    httpd = HTTPServer(('localhost', port), handler)
    print(f"HTTP Server başlatıldı: http://localhost:{port}")
    httpd.serve_forever()


def start_websocket_server(simulation_server, port=8766):
    """WebSocket server başlat"""
    if websockets is None:
        print("WebSocket desteği yok, sadece HTTP API kullanılacak")
        return None
    
    async def handler(websocket, path):
        await websocket_handler(websocket, path, simulation_server)
    
    start_server = websockets.serve(handler, 'localhost', port)
    print(f"WebSocket Server başlatıldı: ws://localhost:{port}")
    return start_server


if __name__ == "__main__":
    if len(sys.argv) < 2:
        print("Kullanım: python simulation_server.py <urdf_file> [http_port] [ws_port]")
        sys.exit(1)
    
    urdf_file = sys.argv[1]
    http_port = int(sys.argv[2]) if len(sys.argv) > 2 else 8765
    ws_port = int(sys.argv[3]) if len(sys.argv) > 3 else 8766
    
    if not os.path.exists(urdf_file):
        print(f"Hata: URDF dosyası bulunamadı: {urdf_file}")
        sys.exit(1)
    
    print(f"URDF dosyası: {urdf_file}")
    simulation_server = SimulationServer(urdf_file)
    
    # HTTP server'ı thread'de başlat
    http_thread = threading.Thread(
        target=start_http_server,
        args=(simulation_server, http_port),
        daemon=True
    )
    http_thread.start()
    
    # WebSocket server'ı başlat (opsiyonel)
    if websockets:
        loop = asyncio.get_event_loop()
        ws_server = loop.run_until_complete(start_websocket_server(simulation_server, ws_port))
        
        print("Simülasyon sunucusu çalışıyor. Durdurmak için Ctrl+C'ye basın.")
        
        try:
            loop.run_forever()
        except KeyboardInterrupt:
            print("\nSunucu kapatılıyor...")
            if ws_server:
                loop.run_until_complete(ws_server.wait_closed())
            loop.close()
    else:
        print("Simülasyon sunucusu çalışıyor (HTTP only). Durdurmak için Ctrl+C'ye basın.")
        try:
            while True:
                import time
                time.sleep(1)
        except KeyboardInterrupt:
            print("\nSunucu kapatılıyor...")

