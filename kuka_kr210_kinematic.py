"""
KUKA KR210 Robot Kinematic Simülasyon Scripti
Bu script KUKA KR210 robot'unun joint açılarını ayarlayarak gerçekçi hareketler oluşturur.

Joint Limitleri:
- joint_1: -3.23 to 3.23 rad (-185° to 185°)
- joint_2: -0.79 to 1.48 rad (-45° to 85°)
- joint_3: -3.67 to 1.13 rad (-210° to 65°)
- joint_4: -6.11 to 6.11 rad (-350° to 350°)
- joint_5: -2.18 to 2.18 rad (-125° to 125°)
- joint_6: -6.11 to 6.11 rad (-350° to 350°)
"""

# ============================================
# ADIM 1: Başlangıç Pozisyonu (Home Position)
# Robot'u sıfır pozisyonuna getir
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
# ADIM 2: Shoulder Kaldırma (joint_2)
# Robot'un omuzunu yukarı kaldır
# ============================================
set_joint_angles({
    'joint_1': 0.0,
    'joint_2': 1.0,  # ~57 derece (limit: 1.48)
    'joint_3': 0.0,
    'joint_4': 0.0,
    'joint_5': 0.0,
    'joint_6': 0.0
})

# ============================================
# ADIM 3: Elbow Açma (joint_3)
# Dirseği açarak kol'u uzat
# ============================================
set_joint_angles({
    'joint_1': 0.0,
    'joint_2': 1.0,   # Önceki pozisyonu koru
    'joint_3': -1.5,  # ~-86 derece (limit: -3.67)
    'joint_4': 0.0,
    'joint_5': 0.0,
    'joint_6': 0.0
})

# ============================================
# ADIM 4: Base Rotasyonu (joint_1)
# Robot'u sağa çevir
# ============================================
set_joint_angles({
    'joint_1': 1.57,  # 90 derece (limit: 3.23)
    'joint_2': 1.0,   # Önceki pozisyonu koru
    'joint_3': -1.5,  # Önceki pozisyonu koru
    'joint_4': 0.0,
    'joint_5': 0.0,
    'joint_6': 0.0
})

# ============================================
# ADIM 5: Wrist 1 Rotasyonu (joint_4)
# Bilek 1'i döndür
# ============================================
set_joint_angles({
    'joint_1': 1.57,  # Önceki pozisyonu koru
    'joint_2': 1.0,   # Önceki pozisyonu koru
    'joint_3': -1.5,  # Önceki pozisyonu koru
    'joint_4': 1.57,  # 90 derece (limit: 6.11)
    'joint_5': 0.0,
    'joint_6': 0.0
})

# ============================================
# ADIM 6: Wrist 2 Eğme (joint_5)
# Bilek 2'yi eğ
# ============================================
set_joint_angles({
    'joint_1': 1.57,  # Önceki pozisyonu koru
    'joint_2': 1.0,   # Önceki pozisyonu koru
    'joint_3': -1.5,  # Önceki pozisyonu koru
    'joint_4': 1.57,  # Önceki pozisyonu koru
    'joint_5': 1.0,   # ~57 derece (limit: 2.18)
    'joint_6': 0.0
})

# ============================================
# ADIM 7: Wrist 3 Rotasyonu (joint_6)
# Bilek 3'ü döndür (end effector rotasyonu)
# ============================================
set_joint_angles({
    'joint_1': 1.57,  # Önceki pozisyonu koru
    'joint_2': 1.0,   # Önceki pozisyonu koru
    'joint_3': -1.5,  # Önceki pozisyonu koru
    'joint_4': 1.57,  # Önceki pozisyonu koru
    'joint_5': 1.0,   # Önceki pozisyonu koru
    'joint_6': 1.57   # 90 derece (limit: 6.11)
})

# ============================================
# ADIM 8: Maksimum Uzanma Pozisyonu
# Robot'u maksimum uzanma pozisyonuna getir
# ============================================
set_joint_angles({
    'joint_1': 2.0,   # ~115 derece
    'joint_2': 1.2,   # ~69 derece (limit: 1.48)
    'joint_3': -2.0,  # ~-115 derece (limit: -3.67)
    'joint_4': 2.0,   # ~115 derece
    'joint_5': 1.5,   # ~86 derece (limit: 2.18)
    'joint_6': 2.0    # ~115 derece
})

# ============================================
# ADIM 9: Farklı Yöne Uzanma
# Robot'u farklı bir yöne çevir ve uzan
# ============================================
set_joint_angles({
    'joint_1': -1.57,  # -90 derece (sol taraf)
    'joint_2': 0.8,    # ~46 derece
    'joint_3': -1.0,   # ~-57 derece
    'joint_4': -1.57,  # -90 derece
    'joint_5': 0.8,    # ~46 derece
    'joint_6': -1.57   # -90 derece
})

# ============================================
# ADIM 10: Yukarı Uzanma Pozisyonu
# Robot'u yukarı doğru uzat
# ============================================
set_joint_angles({
    'joint_1': 0.0,    # Ön taraf
    'joint_2': 1.3,    # ~74 derece (limit: 1.48)
    'joint_3': -0.5,   # ~-29 derece
    'joint_4': 0.0,
    'joint_5': 1.5,    # ~86 derece (limit: 2.18)
    'joint_6': 0.0
})

# ============================================
# ADIM 11: Pick and Place Simülasyonu - Pick
# Nesne alma pozisyonu
# ============================================
set_joint_angles({
    'joint_1': 0.5,    # ~29 derece
    'joint_2': 0.6,    # ~34 derece
    'joint_3': -1.2,   # ~-69 derece
    'joint_4': 0.0,
    'joint_5': 0.5,    # ~29 derece
    'joint_6': 0.0
})

# ============================================
# ADIM 12: Pick and Place Simülasyonu - Lift
# Nesneyi kaldır
# ============================================
set_joint_angles({
    'joint_1': 0.5,    # Önceki pozisyonu koru
    'joint_2': 1.0,    # ~57 derece (yukarı kaldır)
    'joint_3': -0.5,   # ~-29 derece (kol'u kaldır)
    'joint_4': 0.0,
    'joint_5': 0.5,    # Önceki pozisyonu koru
    'joint_6': 0.0
})

# ============================================
# ADIM 13: Pick and Place Simülasyonu - Move
# Nesneyi taşı
# ============================================
set_joint_angles({
    'joint_1': 1.57,   # 90 derece (sağa çevir)
    'joint_2': 1.0,    # Önceki pozisyonu koru
    'joint_3': -0.5,   # Önceki pozisyonu koru
    'joint_4': 0.0,
    'joint_5': 0.5,    # Önceki pozisyonu koru
    'joint_6': 0.0
})

# ============================================
# ADIM 14: Pick and Place Simülasyonu - Place
# Nesneyi yerleştir
# ============================================
set_joint_angles({
    'joint_1': 1.57,   # Önceki pozisyonu koru
    'joint_2': 0.6,    # ~34 derece (aşağı indir)
    'joint_3': -1.2,   # ~-69 derece (kol'u indir)
    'joint_4': 0.0,
    'joint_5': 0.5,    # Önceki pozisyonu koru
    'joint_6': 0.0
})

# ============================================
# ADIM 15: Geri Dönüş - Orta Pozisyon
# Robot'u orta bir pozisyona getir
# ============================================
set_joint_angles({
    'joint_1': 0.0,    # Ön taraf
    'joint_2': 0.5,    # ~29 derece
    'joint_3': -0.5,   # ~-29 derece
    'joint_4': 0.0,
    'joint_5': 0.0,
    'joint_6': 0.0
})

# ============================================
# ADIM 16: Başlangıç Pozisyonuna Dönüş
# Robot'u tamamen sıfırla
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
# NOTLAR:
# 1. Tüm açılar radyan cinsindendir
# 2. Joint limitleri aşılmamıştır
# 3. Her adım gerçekçi bir hareket dizisidir
# 4. Gripper joint'leri (prismatic) bu scriptte kullanılmamıştır
#    İsterseniz ekleyebilirsiniz:
#    - right_gripper_finger_joint: -0.01 to 0.06
#    - left_gripper_finger_joint: -0.01 to 0.06
# ============================================

