"""
DERS 05: Agent döngüsünü SIFIRDAN yazmak (≈30 satır)
======================================================

Çalıştır:  python dersler/05_agent_dongusu_sifirdan.py

Bütün agent framework'lerinin (LangGraph, CrewAI, OpenAI Agents SDK, Claude
Agent SDK...) kalbinde şu döngü vardır:

    while True:
        cevap = model(geçmiş, araçlar)
        geçmiş.append(cevap)
        if cevap.tool_calls boş:   → bitti, cevabı döndür
        her tool_call için:
            sonuç = aracı_çalıştır(...)
            geçmiş.append(ToolMessage(sonuç))

Buna ReAct (Reason + Act) döngüsü denir: model düşünür → harekete geçer →
gözlemler → tekrar düşünür.

Framework'ler bu döngünün etrafına şunları ekler:
  • durum yönetimi ve kalıcılık (checkpoint)       → Ders 08
  • insan onayı / duraklatma (interrupt)            → Ders 09
  • akış (streaming), hata yönetimi, retry, limitler → Ders 10
  • gözlemlenebilirlik (tracing)                    → Ders 13
  • çoklu agent orkestrasyonu                       → Ders 12

Bu dersi anlarsan, framework'ler sana sihir gibi gelmez.
"""

import datetime
import math

from langchain.messages import HumanMessage, SystemMessage, ToolMessage
from langchain.tools import tool

from ortak import baslik, llm_al, not_, renkli, sure


@tool
def hesapla(ifade: str) -> str:
    """Matematiksel bir ifadeyi hesaplar. Python sözdizimi: '2*(3+4)', 'sqrt(16)', '541*0.18'."""
    guvenli = {k: getattr(math, k) for k in ("sqrt", "pi", "ceil", "floor", "log", "exp")}
    try:
        return str(eval(ifade, {"__builtins__": {}}, guvenli))  # eğitim amaçlı; prod'da eval kullanma
    except Exception as e:
        return f"HATA: {e}"


@tool
def bugun() -> str:
    """Bugünün tarihini ve haftanın gününü döndürür."""
    gunler = ["Pazartesi", "Salı", "Çarşamba", "Perşembe", "Cuma", "Cumartesi", "Pazar"]
    d = datetime.date.today()
    return f"{d.isoformat()} {gunler[d.weekday()]}"


@tool
def enerji_farki(batarya_kwh: float, baslangic_yuzde: float, hedef_yuzde: float) -> str:
    """Bataryayı bir yüzdeden diğerine çıkarmak için gereken enerjiyi kWh olarak hesaplar."""
    return f"{batarya_kwh * (hedef_yuzde - baslangic_yuzde) / 100:.1f} kWh"


@tool
def sarj_suresi(enerji_kwh: float, sarj_gucu_kw: float) -> str:
    """Belirli bir enerjiyi verilen şarj gücüyle doldurmanın süresini dakika olarak hesaplar.
    Gerçekçi olması için %85 verim varsayar."""
    dk = enerji_kwh / (sarj_gucu_kw * 0.85) * 60
    return f"{dk:.0f} dakika"


ARACLAR = [hesapla, bugun, enerji_farki, sarj_suresi]


# ============================================================================
#  İŞTE AGENT. Hepsi bu.
# ============================================================================
def agent_calistir(soru: str, max_adim: int = 8) -> str:
    llm = llm_al().bind_tools(ARACLAR)
    arac_haritasi = {t.name: t for t in ARACLAR}
    gecmis = [
        SystemMessage(
            "Sen bir filo operasyon asistanısın. Hesap gerekiyorsa mutlaka araç kullan, kafadan hesaplama. "
            "Sayı bekleyen argümanlara sadece sayı yaz (ifade değil). Araç hata döndürürse argümanı düzeltip TEKRAR çağır."
        ),
        HumanMessage(soru),
    ]

    for adim in range(1, max_adim + 1):
        ai = llm.invoke(gecmis)                     # 1) DÜŞÜN
        gecmis.append(ai)

        if not ai.tool_calls:                       # 2) Araç istemedi → final cevap
            print(renkli(f"  [adım {adim}] ✅ final cevap", "yesil"))
            return ai.content

        for tc in ai.tool_calls:                    # 3) HAREKET ET
            print(renkli(f"  [adım {adim}] 🔧 {tc['name']}({tc['args']})", "mor"), end="")
            try:
                sonuc = arac_haritasi[tc["name"]].invoke(tc["args"])
            except Exception as e:                  # hata da bir gözlemdir; modele söyle, düzeltsin
                sonuc = f"Araç hatası: {e}"
            print(renkli(f"  →  {sonuc}", "sari"))
            gecmis.append(ToolMessage(str(sonuc), tool_call_id=tc["id"]))   # 4) GÖZLEMLE

    return "⚠ Maksimum adım sayısına ulaşıldı (sonsuz döngü koruması)."
# ============================================================================


sorular = [
    "Bugün haftanın hangi günü?",
    "621 kWh bataryalı kamyon %18'de. %80'e çıkarmak için kaç kWh lazım ve 400 kW şarjda bu kaç dakika sürer?",
]
for s in sorular:
    baslik(s[:70])
    with sure():
        print(renkli("\nCEVAP:", "kalin"), agent_calistir(s))

not_("İkinci soruda model hesabı adımlara böldü: önce enerji_farki, sonra sonucu sarj_suresi'ne verdi.")
not_("Tasarım dersi: ilk sürümde enerji_farki aracı yoktu; küçük model 621 kWh'nin tamamını şarj süresine verip")
not_("yanlış sonuç üretti. Modelin zayıf olduğu adımı (aritmetik) bir araca dönüştürmek güvenilirliği artırır.")
not_("Model bazen sayı yerine '621*0.8-111' gibi bir ifade gönderir. Pydantic doğrulaması patlar, hata mesajı")
not_("ToolMessage olarak modele geri döner ve iyi bir model argümanı düzeltip tekrar dener. Hata da bir gözlemdir.")
not_("Bu zincirleme planı sen kodlamadın; model kendisi çıkardı. Agent'ı agent yapan bu.")
not_("max_adim olmadan bir model sonsuza kadar araç çağırabilir. Her zaman bir sınır koy.")

print(renkli("\n✓ Ders 05 bitti. Sıradaki: 06_langgraph_temelleri.py", "kalin"))
