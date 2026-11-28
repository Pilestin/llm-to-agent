"""
Filo asistanının araçları (tools).

TASARIM İLKELERİ (agent'lar için tool yazarken):
  1. Docstring = modelin kullanım kılavuzu. Ne yaptığını, ne zaman kullanılacağını yaz.
  2. Hesaplamayı ARAÇ yapsın, LLM değil. LLM'ler aritmetikte güvenilmezdir.
  3. Araç sonucunu kısa ve yapılandırılmış döndür (JSON / tablo). Context'i şişirme.
  4. Hataları exception yerine açıklayıcı metinle döndür; model okuyup düzeltebilsin.
  5. Geri alınamaz işlemleri (atama, rezervasyon) ayrı araçlar yap ve onaya bağla (HITL).
  6. Okuma araçları ile yazma araçlarını ayır. Okuma güvenli, yazma riskli.
"""

from __future__ import annotations

import json
import time

from langchain.tools import ToolRuntime, tool

from veri import (
    DB,
    MIN_REZERV_YUZDE,
    ORT_HIZ_KMH,
    konum_bul,
    enerji_ihtiyaci_kwh,
    yol_km,
)

_TUKETIM_OZEL = {"Ford E-Transit": 0.32}   # hafif ticari araç daha az tüketir


def _j(x) -> str:
    return json.dumps(x, ensure_ascii=False)


def _arac(plaka: str):
    return DB["araclar"].get(plaka.replace(" ", "").upper())


def _enerji(arac: dict, km: float, reefer: bool, kg: float) -> float:
    oran = _TUKETIM_OZEL.get(arac["model"], 1.0)
    if oran != 1.0:
        return km * oran + (4.0 * km / ORT_HIZ_KMH if reefer else 0.0)
    return enerji_ihtiyaci_kwh(km, reefer, kg)


def _menzil_km(arac: dict) -> float:
    kullanilabilir = arac["batarya_kwh"] * max(0.0, arac["sarj_yuzde"] - MIN_REZERV_YUZDE) / 100
    per_km = _TUKETIM_OZEL.get(arac["model"], 1.15)
    return round(kullanilabilir / per_km)


# ============================================================ OKUMA ARAÇLARI (güvenli)
@tool
def filo_ozeti() -> str:
    """Tüm filonun anlık özetini verir: her aracın plakası, modeli, durumu (bos/gorevde/sarjda),
    şarj yüzdesi, konumu ve %15 rezerv bırakarak kalan menzili. Genel durum sorularında İLK bunu kullan."""
    satirlar = []
    for p, a in DB["araclar"].items():
        satirlar.append({"plaka": p, "model": a["model"], "durum": a["durum"], "sarj": f"%{a['sarj_yuzde']}",
                         "konum": a["konum"], "menzil_km": _menzil_km(a), "reefer": a["reefer"]})
    return _j(satirlar)


@tool
def arac_detay(plaka: str) -> str:
    """Tek bir aracın tüm detaylarını verir (sürücü, kapasite, sürüş saati dahil).

    Args:
        plaka: ör. '34EV002'
    """
    a = _arac(plaka)
    if not a:
        return f"'{plaka}' plakalı araç yok. Geçerli plakalar: {', '.join(DB['araclar'])}"
    return _j({"plaka": plaka.upper(), **a, "menzil_km": _menzil_km(a)})


@tool
def siparisleri_listele(durum: str = "bekliyor") -> str:
    """Siparişleri duruma göre listeler.

    Args:
        durum: 'bekliyor' (atanmamış), 'atandi', 'yolda' veya 'hepsi'
    """
    s = [{"no": k, **v} for k, v in DB["siparisler"].items() if durum == "hepsi" or v["durum"] == durum]
    return _j(s) if s else f"'{durum}' durumunda sipariş yok."


@tool
def uygunluk_analizi(siparis_no: str) -> str:
    """Bir sipariş için TÜM boştaki araçları değerlendirir ve en uygundan başlayarak sıralar.
    Kontroller: yük kapasitesi, soğuk zincir (reefer) gereksinimi, aracın konumundan yükleme ve
    teslim noktasına toplam mesafe, bu yolculuk için enerji ihtiyacı, varışta kalacak şarj (%15 rezerv),
    sürücünün 4,5 saat kesintisiz sürüş kuralı. Araç atamadan önce MUTLAKA bunu çağır."""
    s = DB["siparisler"].get(siparis_no.upper())
    if not s:
        return f"{siparis_no} bulunamadı."
    sonuclar = []
    for p, a in DB["araclar"].items():
        if a["durum"] != "bos":
            continue
        engeller = []
        if a["kapasite_kg"] < s["agirlik_kg"]:
            engeller.append(f"kapasite yetersiz ({a['kapasite_kg']} < {s['agirlik_kg']} kg)")
        if s["soguk_zincir"] and not a["reefer"]:
            engeller.append("reefer yok")
        bos_km = yol_km(a["konum"], s["yukleme"])
        yuklu_km = yol_km(s["yukleme"], s["teslim"])
        kwh = _enerji(a, bos_km, False, 0) + _enerji(a, yuklu_km, s["soguk_zincir"], s["agirlik_kg"])
        mevcut_kwh = a["batarya_kwh"] * a["sarj_yuzde"] / 100
        varis_yuzde = round((mevcut_kwh - kwh) / a["batarya_kwh"] * 100, 1)
        if varis_yuzde < MIN_REZERV_YUZDE:
            engeller.append(f"şarj yetersiz (varışta %{varis_yuzde}, min %{MIN_REZERV_YUZDE:.0f}). Önce şarj gerekir")
        surus = round((bos_km + yuklu_km) / ORT_HIZ_KMH, 2)
        if a["surus_saat"] + surus > 4.5:
            engeller.append(f"sürücü {a['surus_saat']}+{surus} saat, 4,5 saat kuralını aşar, mola gerekir")
        sonuclar.append({
            "plaka": p, "uygun": not engeller, "engeller": engeller,
            "bos_km": bos_km, "yuklu_km": yuklu_km, "enerji_kwh": round(kwh, 1),
            "varis_sarj_yuzde": varis_yuzde, "tahmini_sure_saat": surus,
        })
    sonuclar.sort(key=lambda r: (not r["uygun"], len(r["engeller"]), r["bos_km"]))
    return _j({"siparis": {"no": siparis_no.upper(), **s}, "adaylar": sonuclar})


@tool
def en_yakin_istasyonlar(plaka: str, min_guc_kw: int = 0, adet: int = 3) -> str:
    """Bir araca en yakın şarj istasyonlarını listeler: mesafe, güç, boş soket, %80'e şarj süresi ve maliyeti.
    Dolu (bos=0) istasyonları da gösterir ama sona koyar.

    Args:
        plaka: Aracın plakası
        min_guc_kw: Minimum istasyon gücü (ör. hızlı şarj için 350)
        adet: Kaç istasyon döndürülsün
    """
    a = _arac(plaka)
    if not a:
        return f"'{plaka}' bulunamadı."
    hedef_kwh = max(0.0, a["batarya_kwh"] * (80 - a["sarj_yuzde"]) / 100)
    liste = []
    for kod, i in DB["istasyonlar"].items():
        if i["guc_kw"] < min_guc_kw:
            continue
        etkin_guc = min(i["guc_kw"], 750 if a["batarya_kwh"] > 300 else 150) * 0.85  # araç kabul limiti + verim
        liste.append({
            "kod": kod, "ad": i["ad"], "konum": i["konum"], "mesafe_km": yol_km(a["konum"], i["konum"]),
            "guc_kw": i["guc_kw"], "bos_soket": i["bos"],
            "sarj_80_dk": round(hedef_kwh / etkin_guc * 60) if hedef_kwh else 0,
            "maliyet_tl": round(hedef_kwh * i["fiyat_kwh"]),
        })
    liste.sort(key=lambda x: (x["bos_soket"] == 0, x["mesafe_km"]))
    return _j({"arac": plaka.upper(), "mevcut_sarj": a["sarj_yuzde"], "eklenecek_kwh": round(hedef_kwh), "istasyonlar": liste[:adet]})


PROSEDURLER = [
    ("Şarj politikası", "gündüz dc hızlı şarj yalnızca batarya %20 altında ve rota tamamlanamayacaksa. hedef %80. gece 22-06 depoda ac şarj."),
    ("Rezerv kuralı", "hiçbir araç varışta %15 şarjın altına düşecek göreve atanmaz. rezerv acil durumlar içindir."),
    ("Soğuk zincir", "soğuk zincir sipariş reefer araç gerektirir. reefer saatte 4 kwh tüketir. dondurulmuş -18, taze +2 +8 derece."),
    ("Sürücü saatleri", "sürücü 4,5 saat kesintisiz sürüşten sonra 45 dakika mola verir. mola şarj ile birleştirilebilir."),
    ("Maliyet", "megawatt mcs istasyonları pahalıdır; acil değilse depo şarjı veya 400 kw altı istasyon tercih edilir."),
    ("Kaza", "kaza halinde 112, sonra operasyon hattı dahili 4455. yüksek voltaj turuncu kablolara dokunma."),
]


@tool
def prosedur_ara(sorgu: str) -> str:
    """Şirket operasyon prosedürlerinde arama yapar (şarj politikası, rezerv kuralı, soğuk zincir,
    sürücü çalışma saatleri, maliyet politikası, kaza). Kural/politika sorularında kullan."""
    kelimeler = {k for k in sorgu.lower().replace(",", " ").split() if len(k) > 2}
    puanli = sorted(((sum(k[:5] in m for k in kelimeler), b, m) for b, m in PROSEDURLER), reverse=True)
    bulunan = [f"[{b}] {m}" for p, b, m in puanli[:2] if p > 0]
    return "\n".join(bulunan) or "İlgili prosedür bulunamadı."


# ============================================================ HAFIZA ARAÇLARI (uzun süreli Store)
@tool
def tercih_kaydet(tercih: str, runtime: ToolRuntime) -> str:
    """Kullanıcının kalıcı bir tercihini/kuralını hatırlamak için kaydeder
    (ör. 'Gebze MCS'yi kullanma', 'raporları tablo halinde ver'). Kullanıcı 'bunu hatırla' derse kullan."""
    if runtime.store is None:
        return "Uzun süreli hafıza kapalı."
    runtime.store.put(("tercihler",), str(int(time.time() * 1000)), {"metin": tercih})
    return f"Kaydedildi: {tercih}"


# ============================================================ YAZMA ARAÇLARI (riskli → insan onayı)
@tool
def gorev_ata(plaka: str, siparis_no: str) -> str:
    """Bir aracı bir siparişe atar ve sürücüye bildirim gönderir. GERİ ALINAMAZ.
    Önce uygunluk_analizi ile aracın uygun olduğunu doğrula."""
    a, s = _arac(plaka), DB["siparisler"].get(siparis_no.upper())
    if not a or not s:
        return "Plaka ya da sipariş bulunamadı."
    if a["durum"] != "bos":
        return f"{plaka} şu an '{a['durum']}', atanamaz."
    if s["durum"] != "bekliyor":
        return f"{siparis_no} zaten '{s['durum']}'."
    a["durum"], s["durum"], s["atanan"] = "gorevde", "atandi", plaka.upper()
    return f"✓ {siparis_no.upper()} → {plaka.upper()} atandı. Sürücü {a['surucu']} bilgilendirildi."


@tool
def sarj_rezervasyonu(plaka: str, istasyon_kodu: str) -> str:
    """Bir araç için şarj istasyonunda soket rezerve eder ve aracı oraya yönlendirir. Ücretlidir."""
    a, i = _arac(plaka), DB["istasyonlar"].get(istasyon_kodu.upper())
    if not a or not i:
        return "Plaka ya da istasyon kodu hatalı. İstasyon kodları: " + ", ".join(DB["istasyonlar"])
    if i["bos"] <= 0:
        return f"{i['ad']} dolu. Başka istasyon seç."
    i["bos"] -= 1
    a["durum"] = "sarjda"
    a["konum"] = konum_bul(i["konum"]) or a["konum"]
    return f"✓ {plaka.upper()} için {i['ad']} rezerve edildi (kalan boş soket {i['bos']})."


OKUMA = [filo_ozeti, arac_detay, siparisleri_listele, uygunluk_analizi, en_yakin_istasyonlar, prosedur_ara, tercih_kaydet]
YAZMA = [gorev_ata, sarj_rezervasyonu]
TUM_ARACLAR = OKUMA + YAZMA
