"""
DERS 01: LangChain Chat Model arayüzü
======================================

Çalıştır:  python dersler/01_chat_model.py

Ders 00'daki ham HTTP isteğini LangChain ile yapıyoruz. Neden framework?
Çünkü her sağlayıcının (Ollama, OpenAI, Anthropic, Gemini...) API'si farklı;
LangChain hepsini AYNI arayüze sokar:

    model.invoke(mesajlar)   → tek cevap (AIMessage)
    model.stream(mesajlar)   → token token akış
    model.batch([...])       → paralel çoklu istek

Bu üç metot LangChain'deki HER "Runnable" nesnesinde vardır: prompt'lar,
parser'lar, zincirler, hatta LangGraph grafikleri. Bunu bir kere öğrenince
gerisi aynı.

Mesaj tipleri:
    SystemMessage  → modelin rolü/kuralları
    HumanMessage   → kullanıcı
    AIMessage      → model cevabı (tool_calls da burada gelir!)
    ToolMessage    → bir aracın sonucu (Ders 04)
"""

from langchain.messages import AIMessage, HumanMessage, SystemMessage

from ortak import MODEL, baslik, llm_al, not_, renkli, sure

llm = llm_al(temperature=0)
print(renkli(f"Model: {MODEL}  →  sınıf: {type(llm).__name__}", "gri"))

# ----------------------------------------------------------------------------
baslik("1) invoke: mesaj listesi gönder, AIMessage al")
mesajlar = [
    SystemMessage("Sen lojistik konusunda uzman, kısa cevap veren bir asistansın."),
    HumanMessage("Son kilometre teslimatı (last-mile) nedir? 2 cümle."),
]
with sure():
    cevap = llm.invoke(mesajlar)

print(renkli("İçerik:", "yesil"), cevap.content)
print(renkli("Tip:", "gri"), type(cevap).__name__)
print(renkli("usage_metadata:", "gri"), cevap.usage_metadata)
not_("usage_metadata her sağlayıcıda aynı formatta: input_tokens / output_tokens.")

# Kısayol: tuple listesi de olur ("system", "..."), ("human", "...")
kisa = llm.invoke([("human", "Merhaba! Tek kelimeyle selam ver.")])
print(renkli("Tuple formatı ile:", "gri"), kisa.content)

# ----------------------------------------------------------------------------
baslik("2) stream: token'lar geldikçe yazdır")
print(renkli("Akış: ", "mavi"), end="", flush=True)
parcalar = []
for parca in llm.stream("Elektrikli araç şarjında AC ve DC farkını 3 madde ile açıkla."):
    print(parca.content, end="", flush=True)
    parcalar.append(parca)
print()
# AIMessageChunk'lar + operatörüyle birleştirilebilir:
tam = parcalar[0]
for p in parcalar[1:]:
    tam = tam + p
not_(f"{len(parcalar)} parça geldi. Chunk'ları '+' ile toplayınca tam mesaj olur.")
not_("Kullanıcıya 'yazıyor...' hissi vermek için arayüzlerde hep stream kullanılır.")

# ----------------------------------------------------------------------------
baslik("3) batch: birden çok bağımsız isteği paralel çalıştır")
sorular = [
    "Türkiye'nin başkenti? Tek kelime.",
    "Suyun kaynama noktası (°C)? Sadece sayı.",
    "2 + 2 = ? Sadece sayı.",
]
with sure("batch"):
    cevaplar = llm.batch(sorular, config={"max_concurrency": 3})
for s, c in zip(sorular, cevaplar):
    print(f"  {s:40} → {c.content.strip()}")
not_("Yerel Ollama tek GPU'da sırayla çalışabilir; bulut API'lerinde batch gerçekten hızlandırır.")

# ----------------------------------------------------------------------------
baslik("4) Sohbet geçmişini elle tutmak")
gecmis = [SystemMessage("Kısa cevap ver.")]
for kullanici in ["Bir filo yöneticisiyim, 40 aracım var.", "Kaç aracım vardı?"]:
    gecmis.append(HumanMessage(kullanici))
    ai: AIMessage = llm.invoke(gecmis)
    gecmis.append(ai)
    print(renkli("  sen:", "yesil"), kullanici)
    print(renkli("  ai :", "mavi"), ai.content.strip()[:200])
not_(f"Geçmişte {len(gecmis)} mesaj var. Her turda hepsi yeniden gönderildi.")
not_("Context window dolunca ne olacak? → Ders 10: SummarizationMiddleware")

print(renkli("\n✓ Ders 01 bitti. Sıradaki: 02_prompt_ve_lcel.py", "kalin"))
