"""
Browser-compatible Forward Kinematics
Pyodide için uyumlu forward kinematics hesaplama
PyBullet yerine matematiksel hesaplamalar kullanır
"""

import json
from typing import Dict, List, Tuple
import math


class Transform3D:
    """3D Transformasyon matrisi"""
    
    @staticmethod
    def rotation_x(angle: float) -> List[List[float]]:
        """X ekseni etrafında döndürme"""
        c, s = math.cos(angle), math.sin(angle)
        return [
            [1, 0, 0, 0],
            [0, c, -s, 0],
            [0, s, c, 0],
            [0, 0, 0, 1]
        ]
    
    @staticmethod
    def rotation_y(angle: float) -> List[List[float]]:
        """Y ekseni etrafında döndürme"""
        c, s = math.cos(angle), math.sin(angle)
        return [
            [c, 0, s, 0],
            [0, 1, 0, 0],
            [-s, 0, c, 0],
            [0, 0, 0, 1]
        ]
    
    @staticmethod
    def rotation_z(angle: float) -> List[List[float]]:
        """Z ekseni etrafında döndürme"""
        c, s = math.cos(angle), math.sin(angle)
        return [
            [c, -s, 0, 0],
            [s, c, 0, 0],
            [0, 0, 1, 0],
            [0, 0, 0, 1]
        ]
    
    @staticmethod
    def translation(x: float, y: float, z: float) -> List[List[float]]:
        """Öteleme"""
        return [
            [1, 0, 0, x],
            [0, 1, 0, y],
            [0, 0, 1, z],
            [0, 0, 0, 1]
        ]
    
    @staticmethod
    def multiply(a: List[List[float]], b: List[List[float]]) -> List[List[float]]:
        """Matris çarpımı"""
        result = [[0 for _ in range(4)] for _ in range(4)]
        for i in range(4):
            for j in range(4):
                for k in range(4):
                    result[i][j] += a[i][k] * b[k][j]
        return result
    
    @staticmethod
    def apply_transform(transform: List[List[float]], point: List[float]) -> List[float]:
        """Transform'u bir noktaya uygula"""
        if len(point) == 3:
            point = point + [1]
        result = [0, 0, 0, 0]
        for i in range(4):
            for j in range(4):
                result[i] += transform[i][j] * point[j]
        return result[:3]


class URDFForwardKinematicsBrowser:
    """Tarayıcıda çalışan Forward Kinematics"""
    
    def __init__(self, urdf_data: str):
        """
        URDF verisini parse et ve forward kinematics hazırla
        
        Args:
            urdf_data: URDF XML string
        """
        self.urdf_data = urdf_data
        self.joint_angles: Dict[str, float] = {}
        self.link_transforms: Dict[str, List[List[float]]] = {}
        
        # URDF'i parse et (basit XML parser)
        self._parse_urdf()
    
    def _parse_urdf(self):
        """URDF'i parse et ve joint/link bilgilerini çıkar"""
        # Basit XML parsing (daha gelişmiş parser eklenebilir)
        import re
        
        # Joint'leri bul
        joint_pattern = r'<joint\s+name="([^"]+)"[^>]*>.*?<parent\s+link="([^"]+)"[^>]*>.*?<child\s+link="([^"]+)"[^>]*>.*?<origin\s+xyz="([^"]+)"\s+rpy="([^"]+)"[^>]*>.*?<axis\s+xyz="([^"]+)"[^>]*>.*?</joint>'
        joints = re.findall(joint_pattern, self.urdf_data, re.DOTALL)
        
        self.joint_info = {}
        for match in joints:
            name, parent, child, xyz, rpy, axis = match
            xyz_values = [float(x) for x in xyz.split()]
            rpy_values = [float(x) for x in rpy.split()]
            axis_values = [float(x) for x in axis.split()]
            
            self.joint_info[name] = {
                'parent': parent,
                'child': child,
                'origin_xyz': xyz_values,
                'origin_rpy': rpy_values,
                'axis': axis_values,
            }
    
    def set_joint_angles(self, joint_angles: Dict[str, float]):
        """Joint açılarını ayarla"""
        self.joint_angles.update(joint_angles)
        self._compute_forward_kinematics()
    
    def _compute_forward_kinematics(self):
        """Forward kinematics hesapla"""
        # Root link'i bul
        root_links = set()
        child_links = set()
        
        for joint in self.joint_info.values():
            root_links.add(joint['parent'])
            child_links.add(joint['child'])
        
        root_link = list(root_links - child_links)[0] if (root_links - child_links) else list(root_links)[0]
        
        # Identity transform ile başla
        identity = [
            [1, 0, 0, 0],
            [0, 1, 0, 0],
            [0, 0, 1, 0],
            [0, 0, 0, 1]
        ]
        
        self.link_transforms = {root_link: identity}
        self._compute_link_transform(root_link, identity)
    
    def _compute_link_transform(self, link_name: str, parent_transform: List[List[float]]):
        """Link transform'unu hesapla"""
        # Bu link'e bağlı joint'leri bul
        for joint_name, joint_info in self.joint_info.items():
            if joint_info['parent'] == link_name:
                child_link = joint_info['child']
                
                # Origin transform
                x, y, z = joint_info['origin_xyz']
                roll, pitch, yaw = joint_info['origin_rpy']
                
                # Translation
                T = Transform3D.translation(x, y, z)
                
                # Rotation (RPY -> rotation matrices)
                Rz = Transform3D.rotation_z(yaw)
                Ry = Transform3D.rotation_y(pitch)
                Rx = Transform3D.rotation_x(roll)
                R = Transform3D.multiply(Transform3D.multiply(Rz, Ry), Rx)
                
                # Joint rotation
                joint_angle = self.joint_angles.get(joint_name, 0.0)
                axis = joint_info['axis']
                
                # Axis rotation (basitleştirilmiş)
                if abs(axis[0]) > 0.9:  # X axis
                    R_joint = Transform3D.rotation_x(joint_angle)
                elif abs(axis[1]) > 0.9:  # Y axis
                    R_joint = Transform3D.rotation_y(joint_angle)
                else:  # Z axis
                    R_joint = Transform3D.rotation_z(joint_angle)
                
                # Combine transforms
                origin_transform = Transform3D.multiply(T, R)
                joint_transform = Transform3D.multiply(origin_transform, R_joint)
                child_transform = Transform3D.multiply(parent_transform, joint_transform)
                
                self.link_transforms[child_link] = child_transform
                
                # Recursive olarak child link'i hesapla
                self._compute_link_transform(child_link, child_transform)
    
    def get_link_poses(self) -> Dict[str, Dict]:
        """Tüm link'lerin pozisyon ve rotasyon bilgilerini al"""
        poses = {}
        
        for link_name, transform in self.link_transforms.items():
            # Position (translation part)
            position = [transform[0][3], transform[1][3], transform[2][3]]
            
            # Orientation (rotation matrix to quaternion - basitleştirilmiş)
            # Rotation matrix'ten quaternion'a dönüşüm
            m = transform
            trace = m[0][0] + m[1][1] + m[2][2]
            
            if trace > 0:
                s = math.sqrt(trace + 1.0) * 2
                w = 0.25 * s
                x = (m[2][1] - m[1][2]) / s
                y = (m[0][2] - m[2][0]) / s
                z = (m[1][0] - m[0][1]) / s
            else:
                if m[0][0] > m[1][1] and m[0][0] > m[2][2]:
                    s = math.sqrt(1.0 + m[0][0] - m[1][1] - m[2][2]) * 2
                    w = (m[2][1] - m[1][2]) / s
                    x = 0.25 * s
                    y = (m[0][1] + m[1][0]) / s
                    z = (m[0][2] + m[2][0]) / s
                elif m[1][1] > m[2][2]:
                    s = math.sqrt(1.0 + m[1][1] - m[0][0] - m[2][2]) * 2
                    w = (m[0][2] - m[2][0]) / s
                    x = (m[0][1] + m[1][0]) / s
                    y = 0.25 * s
                    z = (m[1][2] + m[2][1]) / s
                else:
                    s = math.sqrt(1.0 + m[2][2] - m[0][0] - m[1][1]) * 2
                    w = (m[1][0] - m[0][1]) / s
                    x = (m[0][2] + m[2][0]) / s
                    y = (m[1][2] + m[2][1]) / s
                    z = 0.25 * s
            
            poses[link_name] = {
                'position': position,
                'orientation': [x, y, z, w],  # quaternion [x, y, z, w]
                'transform': transform,
            }
        
        return poses


def compute_forward_kinematics(urdf_content: str, joint_angles: Dict[str, float]) -> Dict:
    """
    Forward kinematics hesapla
    
    Args:
        urdf_content: URDF XML string
        joint_angles: {joint_name: angle} dictionary
        
    Returns:
        Link pozisyonları dictionary
    """
    fk = URDFForwardKinematicsBrowser(urdf_content)
    fk.set_joint_angles(joint_angles)
    return fk.get_link_poses()

