#!/usr/bin/env python3
"""
URDF Forward Kinematics Simulator
Bu script URDF dosyasını yükler, forward kinematics hesaplar ve 
joint açılarını günceller.
"""

import json
import sys
import time
from typing import Dict, List, Optional
import numpy as np

try:
    from urdf_parser_py.urdf import URDF
    import pybullet as p
    import pybullet_data
except ImportError:
    print("Gerekli kütüphaneler yükleniyor...")
    print("pip install pybullet urdf-parser-py numpy")
    sys.exit(1)


class URDFForwardKinematics:
    def __init__(self, urdf_path: str, gui: bool = False):
        """
        URDF Forward Kinematics Simulator
        
        Args:
            urdf_path: URDF dosyasının yolu
            gui: PyBullet GUI'yi göster (False = headless)
        """
        self.urdf_path = urdf_path
        self.gui = gui
        
        # PyBullet başlat
        if gui:
            self.physics_client = p.connect(p.GUI)
        else:
            self.physics_client = p.connect(p.DIRECT)
        
        p.setAdditionalSearchPath(pybullet_data.getDataPath())
        p.setGravity(0, 0, 0)
        
        # URDF yükle
        self.robot_id = p.loadURDF(urdf_path, [0, 0, 0], useFixedBase=True)
        
        # Joint bilgilerini al
        self.joint_info = self._get_joint_info()
        self.joint_names = [info['name'] for info in self.joint_info]
        self.joint_indices = {info['name']: idx for idx, info in enumerate(self.joint_info)}
        
        # Başlangıç joint değerleri
        self.initial_joint_states = self._get_joint_states()
        self.current_joint_states = self.initial_joint_states.copy()
        
    def _get_joint_info(self) -> List[Dict]:
        """Robot'un joint bilgilerini al"""
        joint_info = []
        num_joints = p.getNumJoints(self.robot_id)
        
        for i in range(num_joints):
            info = p.getJointInfo(self.robot_id, i)
            if info[2] != p.JOINT_FIXED:  # Fixed joint'leri atla
                joint_info.append({
                    'index': i,
                    'name': info[1].decode('utf-8'),
                    'type': info[2],
                    'lower_limit': info[8],
                    'upper_limit': info[9],
                })
        
        return joint_info
    
    def _get_joint_states(self) -> Dict[str, float]:
        """Mevcut joint durumlarını al"""
        states = {}
        for info in self.joint_info:
            joint_state = p.getJointState(self.robot_id, info['index'])
            states[info['name']] = joint_state[0]  # Joint position
        return states
    
    def set_joint_angles(self, joint_angles: Dict[str, float]) -> bool:
        """
        Joint açılarını ayarla
        
        Args:
            joint_angles: {joint_name: angle} dictionary
            
        Returns:
            Başarılı olup olmadığı
        """
        try:
            for joint_name, angle in joint_angles.items():
                if joint_name in self.joint_indices:
                    joint_idx = self.joint_indices[joint_name]
                    p.resetJointState(self.robot_id, joint_idx, angle)
                    self.current_joint_states[joint_name] = angle
            
            # Fizik simülasyonunu bir adım ilerlet
            p.stepSimulation()
            return True
        except Exception as e:
            print(f"Hata: {e}")
            return False
    
    def get_link_poses(self) -> Dict[str, Dict]:
        """
        Tüm link'lerin pozisyon ve rotasyon bilgilerini al
        
        Returns:
            {link_name: {'position': [x,y,z], 'orientation': [x,y,z,w]}}
        """
        link_poses = {}
        num_joints = p.getNumJoints(self.robot_id)
        
        for i in range(num_joints):
            link_state = p.getLinkState(self.robot_id, i)
            link_name = p.getJointInfo(self.robot_id, i)[12].decode('utf-8')
            
            link_poses[link_name] = {
                'position': list(link_state[0]),
                'orientation': list(link_state[1]),
                'world_position': list(link_state[4]),
                'world_orientation': list(link_state[5]),
            }
        
        return link_poses
    
    def reset_to_initial(self):
        """Robot'u başlangıç pozisyonuna sıfırla"""
        self.set_joint_angles(self.initial_joint_states)
    
    def get_joint_limits(self) -> Dict[str, Dict[str, float]]:
        """Joint limitlerini al"""
        limits = {}
        for info in self.joint_info:
            limits[info['name']] = {
                'lower': info['lower_limit'],
                'upper': info['upper_limit'],
            }
        return limits
    
    def close(self):
        """Simülasyonu kapat"""
        p.disconnect(self.physics_client)


class SimulationServer:
    """HTTP/WebSocket server for simulation control"""
    
    def __init__(self, urdf_path: str, port: int = 8765):
        self.urdf_path = urdf_path
        self.port = port
        self.simulator: Optional[URDFForwardKinematics] = None
        self.is_running = False
        self.is_paused = False
        self.simulation_speed = 1.0
        self.current_step = 0
        self.joint_history: List[Dict[str, float]] = []
        self.max_history = 1000
        
    def start_simulation(self):
        """Simülasyonu başlat"""
        if not self.simulator:
            self.simulator = URDFForwardKinematics(self.urdf_path, gui=False)
        self.is_running = True
        self.is_paused = False
    
    def pause_simulation(self):
        """Simülasyonu duraklat"""
        self.is_paused = True
    
    def resume_simulation(self):
        """Simülasyonu devam ettir"""
        self.is_paused = False
    
    def stop_simulation(self):
        """Simülasyonu durdur"""
        self.is_running = False
        self.is_paused = False
    
    def reset_simulation(self):
        """Simülasyonu sıfırla"""
        if self.simulator:
            self.simulator.reset_to_initial()
        self.current_step = 0
        self.joint_history = []
    
    def step_forward(self):
        """Bir adım ileri git"""
        if self.current_step < len(self.joint_history) - 1:
            self.current_step += 1
            if self.simulator:
                self.simulator.set_joint_angles(self.joint_history[self.current_step])
    
    def step_backward(self):
        """Bir adım geri git"""
        if self.current_step > 0:
            self.current_step -= 1
            if self.simulator:
                self.simulator.set_joint_angles(self.joint_history[self.current_step])
    
    def set_joint_angles(self, joint_angles: Dict[str, float]):
        """Joint açılarını ayarla ve geçmişe ekle"""
        if self.simulator:
            success = self.simulator.set_joint_angles(joint_angles)
            if success:
                # Geçmişe ekle
                self.joint_history.append(joint_angles.copy())
                if len(self.joint_history) > self.max_history:
                    self.joint_history.pop(0)
                self.current_step = len(self.joint_history) - 1
            return success
        return False
    
    def get_link_poses(self) -> Dict:
        """Link pozisyonlarını al"""
        if self.simulator:
            return self.simulator.get_link_poses()
        return {}
    
    def get_status(self) -> Dict:
        """Simülasyon durumunu al"""
        return {
            'is_running': self.is_running,
            'is_paused': self.is_paused,
            'current_step': self.current_step,
            'total_steps': len(self.joint_history),
            'simulation_speed': self.simulation_speed,
        }


if __name__ == "__main__":
    # Test için
    if len(sys.argv) < 2:
        print("Kullanım: python forward_kinematics.py <urdf_file>")
        sys.exit(1)
    
    urdf_file = sys.argv[1]
    
    print(f"URDF dosyası yükleniyor: {urdf_file}")
    simulator = URDFForwardKinematics(urdf_file, gui=True)
    
    print(f"Yüklenen joint'ler: {simulator.joint_names}")
    
    # Test: Bazı joint'leri hareket ettir
    test_angles = {}
    for name in simulator.joint_names[:3]:  # İlk 3 joint'i test et
        test_angles[name] = 0.5
    
    simulator.set_joint_angles(test_angles)
    
    print("Simülasyon çalışıyor. Kapatmak için Ctrl+C'ye basın.")
    
    try:
        while True:
            time.sleep(0.1)
    except KeyboardInterrupt:
        print("\nSimülasyon kapatılıyor...")
        simulator.close()

