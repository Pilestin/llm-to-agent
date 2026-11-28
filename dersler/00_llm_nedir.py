"""
DERS 00: LLM aslında nedir? (Framework YOK)
===============================================

Çalıştır:  python dersler/00_llm_nedir.py

Bu derste hiçbir framework kullanmıyoruz. Ollama'nın HTTP API'sine çıplak bir
istek atıyoruz. Amaç, LangChain'in altında ne olduğunu görmek:

    LLM = "metin girer → bir sonraki token'ın olasılık dağılımı çıkar"

Bir "sohbet" bile aslında tek bir uzun metindir. Chat template'i, rolleri
(system / user / assistant) özel token'larla tek bir diziye dönüştürür.
Model o diziye bakar ve sıradaki token'ı tahmin eder. Sonra onu da ekler,
tekrar tahmin eder... Buna autoregressive (öz-bağlanımlı) üretim denir.

Öğreneceklerin:
  1. Bir LLM çağrısının ham hali (JSON in, JSON out)
  2. Token sayıları: prompt_eval_count / eval_count
  3. temperature: aynı soruya farklı cevaplar neden gelir?
  4. Model "hafızasız"dır: geçmişi her seferinde SEN gönderirsin.
"""

import json
import urllib.request

from ortak import MODEL, baslik, not_, renkli, sure

OLLAMA = "http://localhost:11434"


def ollama_chat(mesajlar, temperature=0.0, num_predict=120):
    """Ollama /api/chat uç noktasına ham istek. LangChain'in ChatOllama'sı da bunu yapar."""
    govde = {
        "model": MODEL,
        "messages": mesajlar,
        "stream": False,
        "think": False,  # qwen3'ün düşünme modunu kapat
        "options": {"temperature": temperature, "num_predict": num_predict, "seed": None},
    }
    istek = urllib.request.Request(
        f"{OLLAMA}/api/chat",
        data=json.dumps(govde).encode(),
        headers={"Content-Type": "application/json"},
    )
    with urllib.request.urlopen(istek, timeout=300) as cevap:
        return json.loads(cevap.read())


# ----------------------------------------------------------------------------
baslik("1) Ham istek / ham cevap")
mesajlar = [
    {"role": "system", "content": "Kısa ve net cevap ver. Türkçe konuş."},
    {"role": "user", "content": "Elektrikli kamyonun menzilini en çok ne etkiler? Tek cümle."},
]
with sure("ilk çağrı (model belleğe yüklenirken uzun sürebilir)"):
    r = ollama_chat(mesajlar)

print(renkli("Cevap:", "yesil"), r["message"]["content"])
not_(f"Girdi token: {r.get('prompt_eval_count')}  |  Çıktı token: {r.get('eval_count')}")
not_("Faturalandırma ve context window bu token sayılarıyla ölçülür, karakterle değil.")

print(renkli("\nHam JSON'un anahtarları:", "gri"), list(r.keys()))

# ----------------------------------------------------------------------------
baslik("2) temperature = rastgelelik ayarı")
soru = [{"role": "user", "content": "Bir şarj istasyonu için 3 kelimelik yaratıcı bir isim öner. Sadece ismi yaz."}]
for t in (0.0, 1.2):
    print(renkli(f"\ntemperature={t}", "sari"))
    for i in range(3):
        print("   ", ollama_chat(soru, temperature=t, num_predict=20)["message"]["content"].strip())
not_("t=0: model her adımda en olası token'ı seçer (greedy) → hep aynı cevap.")
not_("t>0: olasılık dağılımından örnekleme yapılır → çeşitlilik ama tutarsızlık.")
not_("Agent'larda tool çağırma güvenilirliği için genelde düşük temperature kullanılır.")

# ----------------------------------------------------------------------------
baslik("3) Model hafızasızdır")
r1 = ollama_chat([{"role": "user", "content": "Benim adım Yasin. Sadece 'tamam' de."}])
r2 = ollama_chat([{"role": "user", "content": "Benim adım ne?"}])
print(renkli("Geçmiş gönderilmeden:", "kirmizi"), r2["message"]["content"][:150])

gecmisli = [
    {"role": "user", "content": "Benim adım Yasin. Sadece 'tamam' de."},
    r1["message"],
    {"role": "user", "content": "Benim adım ne?"},
]
r3 = ollama_chat(gecmisli)
print(renkli("Geçmiş gönderilince:  ", "yesil"), r3["message"]["content"][:150])
not_("'Hafıza' = önceki mesajları her istekte yeniden göndermek. LangGraph'ın")
not_("checkpointer'ı (Ders 08) bu listeyi senin yerine saklayıp geri yükler.")

print(renkli("\n✓ Ders 00 bitti. Sıradaki: 01_chat_model.py (aynı şey, LangChain ile)", "kalin"))
