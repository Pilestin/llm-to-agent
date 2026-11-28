"""
Filo asistanının veri katmanı.

Gerçek bir sistemde bunlar telematik API'si, WMS/TMS veritabanı ve şarj
operatörü (OCPP) servislerinden gelir. Burada bellekte tutuyoruz; ama araçlar
(tools) bu modülün fonksiyonlarını çağırdığı için veri kaynağını değiştirmek
sadece bu dosyayı değiştirmek demek. Agent kodu aynı kalır.

Koordinatlar İstanbul-Kocaeli lojistik koridorundan gerçekçi noktalar.
"""

from __future__ import annotations

import math
from copy import deepcopy

# kWh/km: yüklü elektrikli çekici için gerçekçi ortalama (~1.0–1.4)
TUKETIM_KWH_KM = 1.15
REEFER_KWH_SAAT = 4.0          # soğutucu ünite tüketimi
ORT_HIZ_KMH = 55.0             # şehir içi/çevresi ortalama
YOL_KATSAYISI = 1.30           # kuş uçuşu → karayolu düzeltmesi
MIN_REZERV_YUZDE = 15.0        # varışta kalması gereken minimum şarj

KONUMLAR = {
    "Tuzla Depo":        (40.8167, 29.3000),
    "Gebze OSB":         (40.8028, 29.4400),
    "Pendik Liman":      (40.8750, 29.2350),
    "Ambarlı Liman":     (40.9700, 28.6900),
    "Hadımköy":          (41.1300, 28.6300),
    "Kartal":            (40.8900, 29.1900),
    "Ümraniye":          (41.0250, 29.1250),
    "İzmit Merkez":      (40.7650, 29.9400),
    "Dilovası":          (40.7800, 29.5300),
    "Esenyurt":          (41.0300, 28.6700),
    "Kadıköy":           (40.9900, 29.0300),
}

_BASLANGIC = {
    "araclar": {
        "34EV001": {"model": "Mercedes eActros 600", "batarya_kwh": 621, "sarj_yuzde": 82, "konum": "Tuzla Depo",
                    "durum": "bos", "reefer": False, "kapasite_kg": 22000, "surucu": "Kemal A.", "surus_saat": 1.0},
        "34EV002": {"model": "Volvo FH Electric", "batarya_kwh": 540, "sarj_yuzde": 23, "konum": "Gebze OSB",
                    "durum": "bos", "reefer": True, "kapasite_kg": 18000, "surucu": "Elif Y.", "surus_saat": 3.5},
        "34EV003": {"model": "Renault E-Tech T", "batarya_kwh": 540, "sarj_yuzde": 64, "konum": "Ambarlı Liman",
                    "durum": "gorevde", "reefer": False, "kapasite_kg": 19000, "surucu": "Murat K.", "surus_saat": 2.0},
        "34EV004": {"model": "MAN eTGX", "batarya_kwh": 480, "sarj_yuzde": 91, "konum": "Pendik Liman",
                    "durum": "bos", "reefer": True, "kapasite_kg": 17000, "surucu": "Zeynep D.", "surus_saat": 0.0},
        "34EV005": {"model": "Ford E-Transit", "batarya_kwh": 89, "sarj_yuzde": 55, "konum": "Kadıköy",
                    "durum": "bos", "reefer": False, "kapasite_kg": 1500, "surucu": "Can B.", "surus_saat": 4.2},
        "34EV006": {"model": "Mercedes eActros 600", "batarya_kwh": 621, "sarj_yuzde": 12, "konum": "Hadımköy",
                    "durum": "sarjda", "reefer": False, "kapasite_kg": 22000, "surucu": "Ayşe T.", "surus_saat": 0.5},
    },
    "istasyonlar": {
        "IST-TUZ": {"ad": "Tuzla Depo Şarj Parkı", "konum": "Tuzla Depo", "guc_kw": 400, "soket": 6, "bos": 3, "fiyat_kwh": 6.9},
        "IST-GEB": {"ad": "Gebze OSB Megawatt", "konum": "Gebze OSB", "guc_kw": 1000, "soket": 2, "bos": 0, "fiyat_kwh": 11.2},
        "IST-PEN": {"ad": "Pendik Liman DC", "konum": "Pendik Liman", "guc_kw": 180, "soket": 4, "bos": 4, "fiyat_kwh": 8.4},
        "IST-AMB": {"ad": "Ambarlı Truck Hub", "konum": "Ambarlı Liman", "guc_kw": 720, "soket": 4, "bos": 1, "fiyat_kwh": 10.1},
        "IST-HAD": {"ad": "Hadımköy Lojistik Şarj", "konum": "Hadımköy", "guc_kw": 350, "soket": 8, "bos": 5, "fiyat_kwh": 9.0},
        "IST-DIL": {"ad": "Dilovası Otoyol MCS", "konum": "Dilovası", "guc_kw": 1000, "soket": 4, "bos": 2, "fiyat_kwh": 11.8},
        "IST-UMR": {"ad": "Ümraniye City Charge", "konum": "Ümraniye", "guc_kw": 150, "soket": 6, "bos": 2, "fiyat_kwh": 8.9},
    },
    "siparisler": {
        "SP-1001": {"musteri": "Ege Gıda", "yukleme": "Tuzla Depo", "teslim": "Hadımköy", "agirlik_kg": 12000,
                    "soguk_zincir": False, "son_saat": "16:00", "durum": "bekliyor", "atanan": None},
        "SP-1002": {"musteri": "Marmara Süt", "yukleme": "Pendik Liman", "teslim": "İzmit Merkez", "agirlik_kg": 9000,
                    "soguk_zincir": True, "son_saat": "14:30", "durum": "bekliyor", "atanan": None},
        "SP-1003": {"musteri": "Kuzey Tekstil", "yukleme": "Ambarlı Liman", "teslim": "Esenyurt", "agirlik_kg": 15000,
                    "soguk_zincir": False, "son_saat": "18:00", "durum": "yolda", "atanan": "34EV003"},
        "SP-1004": {"musteri": "Anadolu Eczane Deposu", "yukleme": "Gebze OSB", "teslim": "Kadıköy", "agirlik_kg": 1200,
                    "soguk_zincir": True, "son_saat": "12:00", "durum": "bekliyor", "atanan": None},
        "SP-1005": {"musteri": "Boğaziçi Market", "yukleme": "Tuzla Depo", "teslim": "Ümraniye", "agirlik_kg": 6500,
                    "soguk_zincir": False, "son_saat": "17:00", "durum": "bekliyor", "atanan": None},
    },
}

DB: dict = deepcopy(_BASLANGIC)


def sifirla() -> None:
    """Veriyi başlangıç haline döndürür (testler için)."""
    DB.clear()
    DB.update(deepcopy(_BASLANGIC))


# ------------------------------------------------------------------ hesaplama yardımcıları
def haversine_km(a: tuple[float, float], b: tuple[float, float]) -> float:
    R = 6371.0
    la1, lo1, la2, lo2 = map(math.radians, (*a, *b))
    h = math.sin((la2 - la1) / 2) ** 2 + math.cos(la1) * math.cos(la2) * math.sin((lo2 - lo1) / 2) ** 2
    return 2 * R * math.asin(math.sqrt(h))


def yol_km(nereden: str, nereye: str) -> float:
    """İki konum arası tahmini karayolu mesafesi (km)."""
    if nereden == nereye:
        return 0.0
    return round(haversine_km(KONUMLAR[nereden], KONUMLAR[nereye]) * YOL_KATSAYISI, 1)


def konum_bul(metin: str) -> str | None:
    """Kullanıcının/LLM'in yazdığı konum adını sözlükteki anahtara eşler (gevşek eşleşme)."""
    def kucuk(s: str) -> str:   # "İzmit".lower() → "i̇zmit" tuzağına karşı (bkz. dersler/ortak.py tr_kucuk)
        return s.replace("İ", "i").replace("I", "ı").lower()

    m = kucuk(metin.strip())
    for k in KONUMLAR:
        kk = kucuk(k)
        if m == kk or m in kk or kk.split()[0] in m:
            return k
    return None


def enerji_ihtiyaci_kwh(mesafe_km: float, reefer: bool, agirlik_kg: float = 0) -> float:
    """Mesafe, yük ve soğutucuya göre enerji ihtiyacı. Yük arttıkça tüketim ~%1/ton artar."""
    tuketim = TUKETIM_KWH_KM * (1 + 0.01 * agirlik_kg / 1000)
    sure_saat = mesafe_km / ORT_HIZ_KMH
    return mesafe_km * tuketim + (REEFER_KWH_SAAT * sure_saat if reefer else 0.0)
