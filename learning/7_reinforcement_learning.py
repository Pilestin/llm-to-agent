import numpy as np

# Q-Tablosu: 3 Durum (Oda) x 2 Eylem (Sol, Sağ)
#   Başlangıçta ajan hiçbir şey bilmediği için tablo sıfırlarla dolu.
q_table = np.zeros((3, 2))

# Öğrenme Parametreleri
learning_rate = 0.8      
discount_factor = 0.95   
epochs = 100             

for tur in range(epochs):
    state = 0 # Her tura Oda 0'dan başlıyoruz
    
    while state != 2: # Hedef olan Oda 2'ye ulaşana kadar devam et
        
        # Ajan henüz toy olduğu için rastgele bir hareket seçiyor (Keşif/Exploration)
        # 0: Sola git, 1: Sağa git
        action = np.random.choice([0, 1])
        
        # Seçilen harekete göre ajanın yeni konumunu belirliyoruz
        if action == 1: # Sağa giderse
            next_state = min(state + 1, 2) # En fazla Oda 2'ye gidebilir
        else:           # Sola giderse
            next_state = max(state - 1, 0) # En fazla Oda 0'a kadar geri gidebilir
            
        # Eğer yeni konumu Oda 2 ise ödülü veriyoruz
        reward = 10 if next_state == 2 else 0
        
        # --- ÖĞRENME KISMI (Q-Değerini Güncelleme) ---
        old_value = q_table[state, action]
        next_max = np.max(q_table[next_state]) # Sonraki adımda alabileceği en yüksek ödül
        
        # Formül: Eski Değer + Öğrenme Hızı * (Alınan Ödül + Gelecek Ödül - Eski Değer)
        new_value = old_value + learning_rate * (reward + discount_factor * next_max - old_value)
        
        # Tablodaki eski bilgiyi yeni bilgiyle değiştiriyoruz
        q_table[state, action] = new_value
        
        # Ajanı yeni odaya geçiriyoruz
        state = next_state

# Eğitim bittikten sonra ajanın kafasında oluşan harita (Q-Table)
print("Eğitim Sonrası Q-Tablosu:")
print(np.round(q_table, 2))