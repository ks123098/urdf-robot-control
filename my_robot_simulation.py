"""
Robot Simülasyon Scripti - URDF Viewer için
Bu script robot'un joint açılarını ayarlayarak animasyon oluşturur.
"""

# ============================================
# ADIM 1: Başlangıç Pozisyonu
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
# ADIM 2: İlk Hareket - Robot'u Yukarı Kaldır
# İkinci joint'i 45 derece yukarı kaldır
# ============================================
set_joint_angles({
    'joint_1': 0.0,
    'joint_2': 0.785,  # 45 derece
    'joint_3': 0.0,
    'joint_4': 0.0,
    'joint_5': 0.0,
    'joint_6': 0.0
})

# ============================================
# ADIM 3: Robot'u Sağa Çevir
# İlk joint'i 90 derece sağa çevir
# ============================================
set_joint_angles({
    'joint_1': 1.571,  # 90 derece
    'joint_2': 0.785,  # 45 derece (önceki pozisyonu koru)
    'joint_3': 0.0,
    'joint_4': 0.0,
    'joint_5': 0.0,
    'joint_6': 0.0
})

# ============================================
# ADIM 4: Kol'u Daha Fazla Kaldır
# Üçüncü joint'i de hareket ettir
# ============================================
set_joint_angles({
    'joint_1': 1.571,  # 90 derece
    'joint_2': 1.047,  # 60 derece
    'joint_3': 0.785,  # 45 derece
    'joint_4': 0.0,
    'joint_5': 0.0,
    'joint_6': 0.0
})

# ============================================
# ADIM 5: End Effector'ı Ayarla
# Son joint'leri hareket ettir
# ============================================
set_joint_angles({
    'joint_1': 1.571,  # 90 derece
    'joint_2': 1.047,  # 60 derece
    'joint_3': 0.785,  # 45 derece
    'joint_4': 0.524,  # 30 derece
    'joint_5': 0.524,  # 30 derece
    'joint_6': 0.0
})

# ============================================
# ADIM 6: Maksimum Uzanma Pozisyonu
# Robot'u maksimum uzanma pozisyonuna getir
# ============================================
set_joint_angles({
    'joint_1': 1.571,  # 90 derece
    'joint_2': 1.571,  # 90 derece
    'joint_3': 1.571,  # 90 derece
    'joint_4': 0.785,  # 45 derece
    'joint_5': 0.785,  # 45 derece
    'joint_6': 0.785   # 45 derece
})

# ============================================
# ADIM 7: Geri Dönüş - Başlangıca Yakın
# Robot'u yavaşça geri getir
# ============================================
set_joint_angles({
    'joint_1': 0.785,  # 45 derece
    'joint_2': 0.785,  # 45 derece
    'joint_3': 0.524,  # 30 derece
    'joint_4': 0.0,
    'joint_5': 0.0,
    'joint_6': 0.0
})

# ============================================
# ADIM 8: Başlangıç Pozisyonuna Dön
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
# 1. Joint isimlerini URDF dosyanızdaki gerçek isimlerle değiştirin
#    (örn: 'base_joint', 'shoulder_joint', 'elbow_joint', vb.)
# 2. Açılar radyan cinsindendir (derece × π / 180)
# 3. Her set_joint_angles() çağrısı bir animasyon adımıdır
# 4. Joint limitlerini aşmamaya dikkat edin
# ============================================

