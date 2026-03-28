"""
Gelişmiş Animasyon Scripti
Daha karmaşık hareketler için
"""

import math

# Yardımcı fonksiyon: Dereceyi radyana çevir
def deg_to_rad(degrees):
    return degrees * math.pi / 180

# ============================================
# SMOOTH ANIMATION SEQUENCE
# ============================================

# Pozisyon 1: Başlangıç
set_joint_angles({
    'joint_1': deg_to_rad(0),
    'joint_2': deg_to_rad(0),
    'joint_3': deg_to_rad(0),
    'joint_4': deg_to_rad(0),
    'joint_5': deg_to_rad(0),
    'joint_6': deg_to_rad(0)
})

# Pozisyon 2: Hafif yukarı
set_joint_angles({
    'joint_1': deg_to_rad(0),
    'joint_2': deg_to_rad(15),
    'joint_3': deg_to_rad(0),
    'joint_4': deg_to_rad(0),
    'joint_5': deg_to_rad(0),
    'joint_6': deg_to_rad(0)
})

# Pozisyon 3: Daha yukarı
set_joint_angles({
    'joint_1': deg_to_rad(0),
    'joint_2': deg_to_rad(30),
    'joint_3': deg_to_rad(15),
    'joint_4': deg_to_rad(0),
    'joint_5': deg_to_rad(0),
    'joint_6': deg_to_rad(0)
})

# Pozisyon 4: Sağa dönüş başlangıcı
set_joint_angles({
    'joint_1': deg_to_rad(30),
    'joint_2': deg_to_rad(45),
    'joint_3': deg_to_rad(30),
    'joint_4': deg_to_rad(0),
    'joint_5': deg_to_rad(0),
    'joint_6': deg_to_rad(0)
})

# Pozisyon 5: Tam sağa dönüş
set_joint_angles({
    'joint_1': deg_to_rad(90),
    'joint_2': deg_to_rad(60),
    'joint_3': deg_to_rad(45),
    'joint_4': deg_to_rad(0),
    'joint_5': deg_to_rad(0),
    'joint_6': deg_to_rad(0)
})

# Pozisyon 6: End effector hareketi
set_joint_angles({
    'joint_1': deg_to_rad(90),
    'joint_2': deg_to_rad(60),
    'joint_3': deg_to_rad(45),
    'joint_4': deg_to_rad(30),
    'joint_5': deg_to_rad(30),
    'joint_6': deg_to_rad(0)
})

# Pozisyon 7: Maksimum uzanma
set_joint_angles({
    'joint_1': deg_to_rad(90),
    'joint_2': deg_to_rad(90),
    'joint_3': deg_to_rad(60),
    'joint_4': deg_to_rad(45),
    'joint_5': deg_to_rad(45),
    'joint_6': deg_to_rad(30)
})

# Pozisyon 8: Geri dönüş başlangıcı
set_joint_angles({
    'joint_1': deg_to_rad(45),
    'joint_2': deg_to_rad(45),
    'joint_3': deg_to_rad(30),
    'joint_4': deg_to_rad(15),
    'joint_5': deg_to_rad(15),
    'joint_6': deg_to_rad(0)
})

# Pozisyon 9: Başlangıca yakın
set_joint_angles({
    'joint_1': deg_to_rad(0),
    'joint_2': deg_to_rad(15),
    'joint_3': deg_to_rad(0),
    'joint_4': deg_to_rad(0),
    'joint_5': deg_to_rad(0),
    'joint_6': deg_to_rad(0)
})

# Pozisyon 10: Başlangıç
set_joint_angles({
    'joint_1': deg_to_rad(0),
    'joint_2': deg_to_rad(0),
    'joint_3': deg_to_rad(0),
    'joint_4': deg_to_rad(0),
    'joint_5': deg_to_rad(0),
    'joint_6': deg_to_rad(0)
})

