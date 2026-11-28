"""
Derslerin ortak yardımcıları.

Tüm dersler modeli buradan alır; böylece modeli tek yerden değiştirirsin:

    set LLM_MODEL=qwen3:8b          (PowerShell: $env:LLM_MODEL="qwen3:8b")
    set LLM_PROVIDER=ollama         (ileride: anthropic / openai)

`init_chat_model` LangChain'in "her sağlayıcı için tek fonksiyon" kapısıdır.
"ollama:qwen3:8b" gibi bir string verirsin, doğru sınıfı (ChatOllama) o seçer.
Yarın Claude'a geçmek istersen sadece LLM_PROVIDER=anthropic ve
LLM_MODEL=claude-sonnet-5-5 yazman (ve langchain-anthropic kurman) yeterli.
"""

from __future__ import annotations

import os
import sys
import time
from contextlib import contextmanager

# Windows konsolunda Türkçe karakterler bozulmasın diye.
try:
    sys.stdout.reconfigure(encoding="utf-8")
    sys.stderr.reconfigure(encoding="utf-8")
except Exception:
    pass


def _dotenv_yukle() -> None:
    """Repo kökündeki .env dosyasını (varsa) basitçe okur. Ek paket gerekmez."""
    kok = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
    yol = os.path.join(kok, ".env")
    if not os.path.exists(yol):
        return
    with open(yol, encoding="utf-8") as f:
        for satir in f:
            satir = satir.strip()
            if not satir or satir.startswith("#") or "=" not in satir:
                continue
            k, v = satir.split("=", 1)
            os.environ.setdefault(k.strip(), v.strip().strip('"').strip("'"))


_dotenv_yukle()

MODEL = os.getenv("LLM_MODEL", "qwen3:8b")
PROVIDER = os.getenv("LLM_PROVIDER", "ollama")
EMBED_MODEL = os.getenv("EMBED_MODEL", "nomic-embed-text")


def llm_al(temperature: float = 0.0, **kwargs):
    """Yapılandırılmış sohbet modelini döndürür."""
    from langchain.chat_models import init_chat_model

    if PROVIDER == "ollama":
        # qwen3 bir "düşünen" model. reasoning=False ile <think> bloğunu kapatıyoruz,
        # derslerde hız ve okunabilirlik için. Açıp farkı görmek için True yap.
        kwargs.setdefault("reasoning", False)
    return init_chat_model(f"{PROVIDER}:{MODEL}", temperature=temperature, **kwargs)


def tr_kucuk(metin: str) -> str:
    """Türkçe güvenli küçük harf.

    ⚠ Python'un str.lower()'ı 'İ' harfini 'i̇' (i + birleşik nokta U+0307) yapar:
        "İstanbul".lower() == "istanbul"   →  False!
    Agent araçlarında LLM'den gelen şehir/isim argümanlarını karşılaştırırken bu
    tuzak sessizce "bulunamadı" hatası üretir (Ders 12'de yaşadık).
    """
    return metin.replace("İ", "i").replace("I", "ı").lower()


class YerelEmbedding:
    """Hiçbir model gerektirmeyen yedek embedding: karakter 3-gram'larını 512 boyuta hash'ler.

    Anlam değil yazım benzerliği yakalar ("şarj" ≈ "şarjı"), ama "batarya doldurma" ≈ "şarj"
    gibi eş anlamlılığı YAKALAYAMAZ. Gerçek bir embedding modelinin farkını görmek için iyi bir karşılaştırma.
    LangChain'in Embeddings arayüzü sadece iki metot ister: embed_documents ve embed_query.
    """

    BOYUT = 512

    def _vek(self, metin: str) -> list[float]:
        import hashlib
        import math

        v = [0.0] * self.BOYUT
        for kelime in tr_kucuk(metin).split():
            k = f"  {kelime} "
            for i in range(len(k) - 2):
                h = int(hashlib.md5(k[i:i + 3].encode()).hexdigest()[:8], 16)
                v[h % self.BOYUT] += 1.0
        n = math.sqrt(sum(x * x for x in v)) or 1.0
        return [x / n for x in v]

    def embed_documents(self, metinler):
        return [self._vek(m) for m in metinler]

    def embed_query(self, metin):
        return self._vek(metin)


def embed_al():
    """Embedding modelini döndürür (RAG dersi için).

    Ollama'da sohbet modelleri (qwen3:8b gibi) genelde embedding ÜRETMEZ. "This server does not
    support embeddings" hatası alırsın. Ayrı bir embedding modeli kur:
        ollama pull nomic-embed-text        (.env: EMBED_MODEL=nomic-embed-text)
    Kurulu değilse YerelEmbedding'e düşeriz ki ders yine çalışsın.
    """
    if PROVIDER == "ollama":
        from langchain_ollama import OllamaEmbeddings

        try:
            emb = OllamaEmbeddings(model=EMBED_MODEL)
            emb.embed_query("test")
            return emb
        except Exception as e:
            print(renkli(f"  ⚠ '{EMBED_MODEL}' embedding üretemedi ({str(e)[:70]}…)", "sari"))
            print(renkli("    → Yedek YerelEmbedding (karakter n-gram) kullanılıyor. Gerçek anlamsal arama için:", "sari"))
            print(renkli("      ollama pull nomic-embed-text   ve .env'e EMBED_MODEL=nomic-embed-text", "sari"))
            return YerelEmbedding()
    from langchain.embeddings import init_embeddings  # type: ignore

    return init_embeddings(f"{PROVIDER}:{EMBED_MODEL}")


# ---------------------------------------------------------------- çıktı süsleri
RENK = {
    "gri": "\033[90m", "mavi": "\033[94m", "yesil": "\033[92m", "sari": "\033[93m",
    "mor": "\033[95m", "kirmizi": "\033[91m", "kalin": "\033[1m", "son": "\033[0m",
}


def baslik(metin: str) -> None:
    print(f"\n{RENK['kalin']}{RENK['mavi']}━━ {metin} {'━' * max(3, 60 - len(metin))}{RENK['son']}")


def not_(metin: str) -> None:
    print(f"{RENK['gri']}  ↳ {metin}{RENK['son']}")


def renkli(metin: str, renk: str) -> str:
    return f"{RENK.get(renk, '')}{metin}{RENK['son']}"


@contextmanager
def sure(etiket: str = "süre"):
    t = time.perf_counter()
    yield
    print(renkli(f"  ⏱  {etiket}: {time.perf_counter() - t:.1f} sn", "gri"))


def mesajlari_yazdir(mesajlar) -> None:
    """Bir mesaj listesini rol rengiyle yazdırır. Agent'ın iç yüzünü görmek için."""
    for m in mesajlar:
        tur = m.__class__.__name__.replace("Message", "")
        renk = {"System": "gri", "Human": "yesil", "AI": "mavi", "Tool": "sari"}.get(tur, "mor")
        icerik = m.content if isinstance(m.content, str) else str(m.content)
        print(renkli(f"  [{tur:6}]", renk), icerik[:300].replace("\n", " "))
        for tc in getattr(m, "tool_calls", []) or []:
            print(renkli(f"           ↪ tool_call: {tc['name']}({tc['args']})", "mor"))
