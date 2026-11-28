"""
DERS 04: Tool Calling: LLM'e el ve ayak vermek
================================================

Çalıştır:  python dersler/04_tools.py

En önemli ders bu. Agent'ı mümkün kılan mekanizma:

  1. Sen araçları (fonksiyonları) tanımlarsın: isim + açıklama + parametre şeması.
  2. Bu şema prompt ile birlikte modele gönderilir (bind_tools).
  3. Model ya düz metin cevap verir, YA DA şunu der:
        "Şu aracı şu argümanlarla çağır"  → AIMessage.tool_calls
  4. ⚠  Modeller fonksiyonu ÇALIŞTIRMAZ. Sadece çağrı isteği üretir.
     Fonksiyonu SEN (ya da framework) çalıştırırsın.
  5. Sonucu ToolMessage olarak geçmişe eklersin ve modele tekrar sorarsın.

Bu derste 1-5 arasını elle yapıyoruz. Ders 05'te bunu bir döngüye sokunca
agent ortaya çıkacak.

İpucu: Docstring ve parametre isimleri, modelin aracı ne zaman/nasıl
kullanacağını anlamasının TEK yolu. Açıklamaları özenle yaz.
"""

import json

from langchain.messages import HumanMessage, ToolMessage
from langchain.tools import tool

from ortak import baslik, llm_al, mesajlari_yazdir, not_, renkli, sure

# Küçük sahte veri
ARACLAR = {
    "34ABC01": {"model": "eActros 600", "batarya_kwh": 621, "sarj_yuzde": 18, "konum": "Tuzla"},
    "34ABC02": {"model": "Volvo FH Electric", "batarya_kwh": 540, "sarj_yuzde": 76, "konum": "Gebze"},
}


@tool
def arac_durumu(plaka: str) -> str:
    """Bir elektrikli kamyonun anlık durumunu getirir: model, batarya kapasitesi (kWh), şarj yüzdesi ve konum.

    Args:
        plaka: Aracın plakası, ör. '34ABC01'
    """
    a = ARACLAR.get(plaka.replace(" ", "").upper())
    return json.dumps(a, ensure_ascii=False) if a else f"{plaka} bulunamadı"


@tool
def menzil_hesapla(batarya_kwh: float, sarj_yuzde: float, tuketim_kwh_per_km: float = 1.1) -> str:
    """Kalan enerjiye göre tahmini menzili km olarak hesaplar.

    Args:
        batarya_kwh: Batarya kapasitesi (kWh)
        sarj_yuzde: Mevcut şarj yüzdesi (0-100)
        tuketim_kwh_per_km: Ortalama tüketim, yüklü kamyon için ~1.1 kWh/km
    """
    km = batarya_kwh * sarj_yuzde / 100 / tuketim_kwh_per_km
    return f"Tahmini menzil: {km:.0f} km"


araclar = [arac_durumu, menzil_hesapla]

# ----------------------------------------------------------------------------
baslik("1) Bir tool modele nasıl görünür?")
print(json.dumps(menzil_hesapla.args_schema.model_json_schema(), indent=2, ensure_ascii=False)[:700])
not_("@tool dekoratörü fonksiyon imzası + docstring'den bu JSON şemayı üretti.")
not_("Model bu şemayı okur; Python kodunu asla görmez.")

# Tool'u doğrudan da çağırabilirsin, o da bir Runnable:
print(renkli("Doğrudan çağrı:", "gri"), arac_durumu.invoke({"plaka": "34ABC01"}))

# ----------------------------------------------------------------------------
baslik("2) bind_tools: modele araçları tanıt")
llm = llm_al()
llm_araclarla = llm.bind_tools(araclar)

mesajlar = [HumanMessage("34ABC01 plakalı kamyon şu an kaç km daha gidebilir?")]
with sure():
    ai = llm_araclarla.invoke(mesajlar)
mesajlar.append(ai)

print(renkli("content:", "gri"), repr(ai.content))
print(renkli("tool_calls:", "mor"), ai.tool_calls)
not_("Model metin yazmak yerine 'arac_durumu'nu çağırmaya karar verdi.")
not_("Henüz menzili hesaplayamaz çünkü batarya ve şarj bilgisini bilmiyor.")

# ----------------------------------------------------------------------------
baslik("3) Aracı BİZ çalıştırıyoruz → ToolMessage")
arac_haritasi = {t.name: t for t in araclar}


def tool_calllari_calistir(ai_mesaji):
    sonuclar = []
    for tc in ai_mesaji.tool_calls:
        sonuc = arac_haritasi[tc["name"]].invoke(tc["args"])
        print(renkli(f"  ⚙ {tc['name']}({tc['args']}) → {sonuc}", "sari"))
        # tool_call_id: hangi çağrıya cevap verdiğimizi modele söyler (paralel çağrılarda şart)
        sonuclar.append(ToolMessage(content=str(sonuc), tool_call_id=tc["id"]))
    return sonuclar


mesajlar += tool_calllari_calistir(ai)

# ----------------------------------------------------------------------------
baslik("4) Sonucu modele geri ver → model devam etsin")
ai2 = llm_araclarla.invoke(mesajlar)
mesajlar.append(ai2)
print(renkli("tool_calls:", "mor"), ai2.tool_calls)

if ai2.tool_calls:  # büyük ihtimalle şimdi menzil_hesapla'yı çağıracak
    mesajlar += tool_calllari_calistir(ai2)
    ai3 = llm_araclarla.invoke(mesajlar)
    mesajlar.append(ai3)

baslik("Tüm konuşma")
mesajlari_yazdir(mesajlar)
not_("Gördüğün desen: AI(tool_call) → Tool → AI(tool_call) → Tool → AI(cevap)")
not_("Bu deseni 'tool_calls boşalana kadar tekrarla' diye yazarsan... AGENT olur. → Ders 05")

print(renkli("\n✓ Ders 04 bitti. Sıradaki: 05_agent_dongusu_sifirdan.py", "kalin"))
