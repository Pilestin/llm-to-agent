"""
DERS 03: Structured Output: LLM'den JSON/Pydantic almak
=========================================================

Çalıştır:  python dersler/03_structured_output.py

LLM serbest metin üretir; ama yazılım tipli veri ister. `with_structured_output`
bir Pydantic şemasını modele verir ve cevabı doğrulanmış bir nesneye çevirir.

Arka planda ne olur? Çoğu sağlayıcıda şema bir "tool" olarak tanımlanır ve
model o tool'u çağırmaya zorlanır (ya da JSON-schema modu kullanılır).
Yani structured output ile tool calling akrabadır. Bunu Ders 04'te göreceksin.

Agent'larda kritik kullanım alanı:
  • Yönlendirme (router): "bu soru hangi uzmana gitsin?" → Literal["rota", "şarj", "genel"]
  • Bilgi çıkarma: e-posta → Sipariş nesnesi
  • Planlama: hedef → adım listesi
"""

from typing import Literal, Optional

from pydantic import BaseModel, Field

from ortak import baslik, llm_al, not_, renkli, sure

llm = llm_al()


# ----------------------------------------------------------------------------
class TeslimatTalebi(BaseModel):
    """Müşteri mesajından çıkarılan teslimat talebi."""

    musteri: str = Field(description="Müşterinin adı veya firma adı")
    cikis_sehri: str
    varis_sehri: str
    agirlik_kg: float = Field(description="Toplam yük, kilogram")
    son_tarih: Optional[str] = Field(default=None, description="Teslim son tarihi, YYYY-AA-GG")
    soguk_zincir: bool = Field(description="Soğutmalı taşıma gerekiyor mu?")
    oncelik: Literal["dusuk", "normal", "acil"]


baslik("1) Serbest metinden tipli nesne")
metin = (
    "Merhaba, ben Ege Gıda'dan Ayşe. İzmir'deki depomuzdan Ankara'ya 2,4 ton dondurulmuş "
    "ürün göndermemiz lazım. Mutlaka 3 Aralık 2026'ya kadar ulaşmalı, müşteri çok sıkıştırıyor."
)
cikarici = llm.with_structured_output(TeslimatTalebi)
with sure():
    talep = cikarici.invoke(metin)

print(renkli("Tip:", "gri"), type(talep).__name__)
for alan, deger in talep.model_dump().items():
    print(f"  {alan:14} = {deger!r}")
not_("'2,4 ton' → 2400.0 kg, 'dondurulmuş' → soguk_zincir=True. Bu dönüşümü model yaptı.")
not_("Artık talep.agirlik_kg ile normal Python kodu gibi çalışabilirsin.")

# ----------------------------------------------------------------------------
baslik("2) Router: agent'ların karar mekanizması")


class Yonlendirme(BaseModel):
    """Kullanıcı sorusunu doğru uzmana yönlendir."""

    uzman: Literal["rota_planlama", "sarj_yonetimi", "musteri_hizmetleri"]
    gerekce: str = Field(description="En fazla 8 kelime. Soruyu cevaplama!")


ROUTER_SISTEM = (
    "Sen bir yönlendiricisin. Soruyu CEVAPLAMA, sadece uzman seç.
"
    "- rota_planlama: teslimat sırası, güzergah, mesafe, dağıtım planı
"
    "- sarj_yonetimi: batarya, şarj istasyonu, enerji
"
    "- musteri_hizmetleri: fatura, şikayet, iletişim"
)
router = llm.with_structured_output(Yonlendirme)
not_("İpucu: Uzmanların ne iş yaptığını sistem prompt'unda açıkça yaz. Bu tanımlar olmadan qwen3:8b")
not_("testlerimizde 'teslimat rotası' sorusunu bile müşteri hizmetlerine gönderdi.")
for soru in [
    "Yarın sabah 12 teslimatı en kısa yoldan nasıl dağıtırım?",
    "Araç 7'nin bataryası %15, en yakın hızlı şarj nerede?",
    "Faturamda yanlış tutar var, kime ulaşmalıyım?",
]:
    y = router.invoke([("system", ROUTER_SISTEM), ("human", soru)])
    print(f"  {renkli(y.uzman, 'sari'):32} ← {soru}")
    print(renkli(f"      gerekçe: {y.gerekce}", "gri"))
not_("Sistem mesajı olmadan küçük modeller 'gerekçe' alanına sorunun cevabını yazmaya başlıyor. Rolü net söyle.")
not_("Ders 12'deki multi-agent supervisor tam olarak bu router'ı kullanıyor.")

# ----------------------------------------------------------------------------
baslik("3) include_raw: kaputun altına bak (iki farklı yöntem)")
for yontem in ("json_schema", "function_calling"):
    ham = llm.with_structured_output(Yonlendirme, include_raw=True, method=yontem).invoke("Şarj istasyonu arızalı")
    print(renkli(f"\n  method='{yontem}'", "sari"))
    print(renkli("    raw.content   :", "gri"), repr(ham["raw"].content[:90]))
    print(renkli("    raw.tool_calls:", "gri"), getattr(ham["raw"], "tool_calls", None))
    print(renkli("    parsed        :", "gri"), ham["parsed"], renkli(f"(hata: {ham['parsing_error']})" if ham["parsing_error"] else "", "kirmizi"))
not_("json_schema: sağlayıcı çıktıyı JSON şemasına KISITLAR (constrained decoding). Cevap content'te JSON olarak gelir.")
not_("function_calling: şema bir TOOL olarak tanıtılır, model onu 'çağırır'. Cevap tool_calls'ta gelir.")
not_("Yani structured output ile tool calling aynı mekanizmanın iki yüzü. → Ders 04")
not_("Gözlem: qwen3:8b'de json_schema (Ollama varsayılanı) daha güvenilir. Modeline göre yöntemi dene, ölç, seç.")

print(renkli("\n✓ Ders 03 bitti. Sıradaki: 04_tools.py", "kalin"))
