"""
KUKA KR210 Dairesel Hareket Simülasyonu
Robot'un end effector'ını dairesel bir yol boyunca hareket ettirir
"""

import math

# Dairesel hareket için yardımcı fonksiyon
def circular_path(radius, angle_deg, center_x=0.0, center_y=0.0):
    """Dairesel yol üzerinde bir nokta hesapla"""
    angle_rad = math.radians(angle_deg)
    x = center_x + radius * math.cos(angle_rad)
    y = center_y + radius * math.sin(angle_rad)
    return x, y

# ============================================
# Dairesel Hareket Dizisi
# End effector'ı 360 derece dairesel yol boyunca hareket ettir
# ============================================

# Başlangıç pozisyonu (0 derece)
set_joint_angles({
    'joint_1': 0.0,
    'joint_2': 0.6,    # ~34 derece
    'joint_3': -0.8,   # ~-46 derece
    'joint_4': 0.0,
    'joint_5': 0.5,    # ~29 derece
    'joint_6': 0.0
})

# 45 derece
set_joint_angles({
    'joint_1': 0.785,  # 45 derece
    'joint_2': 0.6,
    'joint_3': -0.8,
    'joint_4': 0.0,
    'joint_5': 0.5,
    'joint_6': 0.0
})

# 90 derece
set_joint_angles({
    'joint_1': 1.571,  # 90 derece
    'joint_2': 0.6,
    'joint_3': -0.8,
    'joint_4': 0.0,
    'joint_5': 0.5,
    'joint_6': 0.0
})

# 135 derece
set_joint_angles({
    'joint_1': 2.356,  # 135 derece
    'joint_2': 0.6,
    'joint_3': -0.8,
    'joint_4': 0.0,
    'joint_5': 0.5,
    'joint_6': 0.0
})

# 180 derece
set_joint_angles({
    'joint_1': 3.142,  # 180 derece
    'joint_2': 0.6,
    'joint_3': -0.8,
    'joint_4': 0.0,
    'joint_5': 0.5,
    'joint_6': 0.0
})

# 225 derece
set_joint_angles({
    'joint_1': -2.356,  # -135 derece (225 derece)
    'joint_2': 0.6,
    'joint_3': -0.8,
    'joint_4': 0.0,
    'joint_5': 0.5,
    'joint_6': 0.0
})

# 270 derece
set_joint_angles({
    'joint_1': -1.571,  # -90 derece (270 derece)
    'joint_2': 0.6,
    'joint_3': -0.8,
    'joint_4': 0.0,
    'joint_5': 0.5,
    'joint_6': 0.0
})

# 315 derece
set_joint_angles({
    'joint_1': -0.785,  # -45 derece (315 derece)
    'joint_2': 0.6,
    'joint_3': -0.8,
    'joint_4': 0.0,
    'joint_5': 0.5,
    'joint_6': 0.0
})

# Tam tur - Başlangıca dönüş (360 derece = 0 derece)
set_joint_angles({
    'joint_1': 0.0,
    'joint_2': 0.6,
    'joint_3': -0.8,
    'joint_4': 0.0,
    'joint_5': 0.5,
    'joint_6': 0.0
})

# Başlangıç pozisyonuna dönüş
set_joint_angles({
    'joint_1': 0.0,
    'joint_2': 0.0,
    'joint_3': 0.0,
    'joint_4': 0.0,
    'joint_5': 0.0,
    'joint_6': 0.0
})

