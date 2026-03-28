"""
KUKA KR210 Pick and Place Simülasyonu
Gerçekçi bir pick and place operasyonu simülasyonu
"""

# ============================================
# ADIM 1: Home Position
# ============================================
set_joint_angles({
    'joint_1': 0.0,
    'joint_2': 0.0,
    'joint_3': 0.0,
    'joint_4': 0.0,
    'joint_5': 0.0,
    'joint_6': 0.0
})

# ============================================
# ADIM 2: Approach Position - Nesneye Yaklaş
# ============================================
set_joint_angles({
    'joint_1': 0.5,    # ~29 derece
    'joint_2': 0.4,    # ~23 derece
    'joint_3': -0.8,   # ~-46 derece
    'joint_4': 0.0,
    'joint_5': 0.3,    # ~17 derece
    'joint_6': 0.0
})

# ============================================
# ADIM 3: Pick Position - Nesneyi Al
# ============================================
set_joint_angles({
    'joint_1': 0.5,    # Önceki pozisyonu koru
    'joint_2': 0.2,    # ~11 derece (aşağı indir)
    'joint_3': -1.0,   # ~-57 derece (kol'u indir)
    'joint_4': 0.0,
    'joint_5': 0.3,    # Önceki pozisyonu koru
    'joint_6': 0.0
})

# ============================================
# ADIM 4: Lift - Nesneyi Kaldır
# ============================================
set_joint_angles({
    'joint_1': 0.5,    # Önceki pozisyonu koru
    'joint_2': 0.8,    # ~46 derece (yukarı kaldır)
    'joint_3': -0.5,   # ~-29 derece (kol'u kaldır)
    'joint_4': 0.0,
    'joint_5': 0.3,    # Önceki pozisyonu koru
    'joint_6': 0.0
})

# ============================================
# ADIM 5: Transport - Nesneyi Taşı
# ============================================
set_joint_angles({
    'joint_1': 1.57,   # 90 derece (sağa çevir)
    'joint_2': 0.8,    # Önceki pozisyonu koru
    'joint_3': -0.5,   # Önceki pozisyonu koru
    'joint_4': 0.0,
    'joint_5': 0.3,    # Önceki pozisyonu koru
    'joint_6': 0.0
})

# ============================================
# ADIM 6: Approach Place - Yerleştirme Pozisyonuna Yaklaş
# ============================================
set_joint_angles({
    'joint_1': 1.57,   # Önceki pozisyonu koru
    'joint_2': 0.6,    # ~34 derece (hafif aşağı)
    'joint_3': -0.8,   # ~-46 derece (kol'u indir)
    'joint_4': 0.0,
    'joint_5': 0.3,    # Önceki pozisyonu koru
    'joint_6': 0.0
})

# ============================================
# ADIM 7: Place Position - Nesneyi Yerleştir
# ============================================
set_joint_angles({
    'joint_1': 1.57,   # Önceki pozisyonu koru
    'joint_2': 0.2,    # ~11 derece (aşağı indir)
    'joint_3': -1.0,   # ~-57 derece (kol'u indir)
    'joint_4': 0.0,
    'joint_5': 0.3,    # Önceki pozisyonu koru
    'joint_6': 0.0
})

# ============================================
# ADIM 8: Retract - Geri Çekil
# ============================================
set_joint_angles({
    'joint_1': 1.57,   # Önceki pozisyonu koru
    'joint_2': 0.8,    # ~46 derece (yukarı kaldır)
    'joint_3': -0.5,   # ~-29 derece (kol'u kaldır)
    'joint_4': 0.0,
    'joint_5': 0.3,    # Önceki pozisyonu koru
    'joint_6': 0.0
})

# ============================================
# ADIM 9: Return Home - Eve Dönüş
# ============================================
set_joint_angles({
    'joint_1': 0.0,
    'joint_2': 0.0,
    'joint_3': 0.0,
    'joint_4': 0.0,
    'joint_5': 0.0,
    'joint_6': 0.0
})

