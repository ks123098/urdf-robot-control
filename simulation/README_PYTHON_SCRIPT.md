# Python Script Formatı

Bu dokümantasyon, URDF Viewer için Python scripti nasıl yazılacağını açıklar.

## Script Formatı

Python scriptiniz `set_joint_angles()` fonksiyonunu kullanarak joint açılarını ayarlamalıdır.

### Temel Format

```python
set_joint_angles({'joint_name': angle_in_radians})
```

### Örnekler

#### 1. Tek Joint Hareketi

```python
# joint_1'i 45 derece (0.785 radyan) döndür
set_joint_angles({'joint_1': 0.785})
```

#### 2. Birden Fazla Joint

```python
# Birden fazla joint'i aynı anda hareket ettir
set_joint_angles({
    'joint_1': 0.5,   # ~28.6 derece
    'joint_2': -0.3,  # ~-17.2 derece
    'joint_3': 1.0    # ~57.3 derece
})
```

#### 3. Sıralı Hareketler (Animasyon)

```python
# Adım 1: Başlangıç pozisyonu
set_joint_angles({
    'joint_1': 0.0,
    'joint_2': 0.0,
    'joint_3': 0.0
})

# Adım 2: Yukarı kaldır
set_joint_angles({
    'joint_1': 0.0,
    'joint_2': 1.57,  # 90 derece
    'joint_3': 0.0
})

# Adım 3: Sağa çevir
set_joint_angles({
    'joint_1': 1.57,  # 90 derece
    'joint_2': 1.57,  # 90 derece
    'joint_3': 0.0
})
```

## Açı Birimleri

- **Radyan**: Python scriptinde açılar radyan cinsinden verilmelidir
- **Derece → Radyan**: `derece * π / 180`

### Hızlı Dönüşüm Tablosu

| Derece | Radyan |
|--------|--------|
| 0°     | 0.0    |
| 30°    | 0.524  |
| 45°    | 0.785  |
| 60°    | 1.047  |
| 90°    | 1.571  |
| 180°   | 3.142  |

## Joint İsimlerini Bulma

Joint isimlerini bulmak için:

1. URDF Viewer'da "Kontroller" sekmesine git
2. "Jointler" bölümünde tüm joint isimlerini gör
3. Bu isimleri Python scriptinde kullan

## Örnek Script Dosyası

`simulation/example_script.py` dosyasında tam bir örnek bulabilirsiniz.

## Desteklenen Formatlar

Script parser şu formatları destekler:

1. `set_joint_angles({'joint_name': value})`
2. `joint_angles['joint_name'] = value`
3. `simulation.set_joint_angles({'joint_name': value})`

## İpuçları

- Her `set_joint_angles()` çağrısı bir animasyon adımı oluşturur
- Joint isimleri tam olarak URDF'teki isimlerle eşleşmeli (büyük/küçük harf duyarlı)
- Açı değerleri joint limitleri içinde olmalı (URDF'te tanımlı)
- Script'te yorum satırları (`#`) kullanabilirsiniz

## Hata Ayıklama

Eğer script parse edilemezse:

1. Script formatını kontrol edin
2. Joint isimlerinin doğru olduğundan emin olun
3. Açı değerlerinin sayısal olduğundan emin olun
4. Syntax hatalarını kontrol edin

