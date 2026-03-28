"""
Basit Test Scripti - Hızlı Test İçin
Sadece birkaç joint'i hareket ettirir
"""

# Test 1: İlk joint'i 45 derece döndür
set_joint_angles({'joint_1': 0.785})

# Test 2: İlk iki joint'i hareket ettir
set_joint_angles({
    'joint_1': 0.785,  # 45 derece
    'joint_2': 0.524   # 30 derece
})

# Test 3: Geri getir
set_joint_angles({
    'joint_1': 0.0,
    'joint_2': 0.0
})

