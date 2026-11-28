"""
DERS 11: RAG: agent'a kendi dokümanlarını okutmak
===================================================

Çalıştır:  python dersler/11_rag.py

LLM şirketinin iç prosedürlerini bilmez. RAG (Retrieval-Augmented Generation):

  1. İNDEKSLE  : dokümanları parçala (chunk) → her parçayı embedding vektörüne çevir → vektör DB'ye koy
  2. ARA       : soruyu da vektöre çevir → en yakın (kosinüs benzerliği) k parçayı bul
  3. ÜRET      : bulunan parçaları prompt'a koy → "sadece bu bağlama göre cevapla"

Embedding = metnin anlamını temsil eden sayı dizisi (yüzlerce/binlerce boyut).
Anlamca yakın metinler uzayda birbirine yakın düşer. "şarj" ile "batarya doldurma"
farklı kelimeler ama vektörleri yakındır. Öğrenme sitesindeki 3D görselleştirme
bunu gösteriyor.

İki RAG stili:
  • Klasik (2-adım zincir) : her soruda ara + üret. Basit, öngörülebilir.
  • Agentic RAG            : arama bir TOOL'dur; agent ne zaman/ne arayacağına
                             kendisi karar verir, gerekirse birden çok kez arar.

Embedding modeli: varsayılan EMBED_MODEL=nomic-embed-text. Ollama'da sohbet modelleri
(qwen3:8b) embedding üretmez. Kurulu değilse ders otomatik olarak model gerektirmeyen
YerelEmbedding'e (karakter n-gram) düşer:  ollama pull nomic-embed-text
"""

import math

from langchain.agents import create_agent
from langchain.tools import tool
from langchain_core.documents import Document
from langchain_core.output_parsers import StrOutputParser
from langchain_core.prompts import ChatPromptTemplate
from langchain_core.vectorstores import InMemoryVectorStore

from ortak import EMBED_MODEL, YerelEmbedding, baslik, embed_al, llm_al, not_, renkli, sure

# Şirket içi "prosedür" dokümanları. Gerçekte PDF/Confluence/DB'den gelir.
DOKUMANLAR = [
    ("sarj-politikasi", "Filo şarj politikası: Araçlar gece 22:00-06:00 arası depoda AC şarj edilir. "
     "Gündüz DC hızlı şarj sadece batarya %20'nin altına düştüğünde ve rota bitirilemeyecekse kullanılır."),
    ("sarj-politikasi", "DC hızlı şarjda hedef seviye %80'dir. %80 üzeri şarj hem yavaştır hem de batarya ömrünü kısaltır."),
    ("soguk-zincir", "Soğuk zincir yüklerinde reefer ünitesi saatte ortalama 4 kWh tüketir. "
     "Rota planlanırken bu ek tüketim menzil hesabına eklenmelidir."),
    ("soguk-zincir", "Dondurulmuş ürünler -18°C, taze ürünler +2 ile +8°C arasında taşınır. Sıcaklık sapması 15 dakikayı geçerse sevkiyat karantinaya alınır."),
    ("surucu", "Sürücüler 4,5 saat kesintisiz sürüşten sonra en az 45 dakika mola vermek zorundadır. "
     "Mola sırasında araç şarj edilebiliyorsa planlama buna göre yapılır."),
    ("kaza", "Kaza durumunda sürücü önce 112'yi arar, sonra filo operasyon hattına (dahili 4455) bildirir. "
     "Yüksek voltaj bataryalı araçlarda turuncu kablolara dokunulmaz."),
    ("ik", "Yıllık izin talepleri en az 2 hafta önceden İK portalından yapılır."),
]

docs = [Document(page_content=m, metadata={"kaynak": k}) for k, m in DOKUMANLAR]

# ----------------------------------------------------------------------------
baslik(f"1) İndeksleme  (embedding modeli: {EMBED_MODEL})")
emb = embed_al()
with sure("embedding"):
    vektor_db = InMemoryVectorStore.from_documents(docs, emb)
ornek = emb.embed_query("şarj")
print(f"  'şarj' kelimesinin vektörü: {len(ornek)} boyut → [{', '.join(f'{x:.3f}' for x in ornek[:5])}, …]")


def kosinus(a, b):
    return sum(x * y for x, y in zip(a, b)) / (math.sqrt(sum(x * x for x in a)) * math.sqrt(sum(y * y for y in b)))


baslik("2) Anlamsal yakınlık sezgisi")
q = emb.embed_query("batarya doldurma kuralları")
for metin in ["araç şarj etme politikası", "dondurulmuş gıda sıcaklığı", "yıllık izin"]:
    print(f"  benzerlik('batarya doldurma kuralları', '{metin}') = {kosinus(q, emb.embed_query(metin)):.3f}")
if isinstance(emb, YerelEmbedding):
    not_("YerelEmbedding sadece harf benzerliğine bakar; ortak kelime olmayan anlamdaş ifadeleri ayırt EDEMEZ.")
    not_("nomic-embed-text kurup tekrar çalıştır: ilk çift belirgin şekilde öne geçecek. Anlamsal aramanın farkı bu.")
else:
    not_("Ortak kelime yok ama ilk çift en yüksek skoru alıyor. Arama kelimeyle değil, anlamla yapılıyor.")

baslik("3) Arama: similarity_search_with_score")
for doc, skor in vektor_db.similarity_search_with_score("Gündüz hızlı şarja ne zaman girebilirim?", k=3):
    print(f"  {skor:.3f}  [{doc.metadata['kaynak']}]  {doc.page_content[:90]}…")

# ----------------------------------------------------------------------------
baslik("4) Klasik RAG zinciri")
retriever = vektor_db.as_retriever(search_kwargs={"k": 3})
rag_prompt = ChatPromptTemplate.from_template(
    "Sadece aşağıdaki BAĞLAM'a dayanarak cevap ver. Bağlamda yoksa 'Bilmiyorum' de. Kaynağı belirt.\n\n"
    "BAĞLAM:\n{baglam}\n\nSORU: {soru}"
)


def bicimle(belgeler):
    return "\n".join(f"[{d.metadata['kaynak']}] {d.page_content}" for d in belgeler)


rag = {"baglam": retriever | bicimle, "soru": lambda x: x} | rag_prompt | llm_al() | StrOutputParser()
for soru in ["DC şarjda bataryayı yüzde kaça kadar doldurmalıyım?", "Şirketin kuruluş yılı nedir?"]:
    print(renkli(f"\n  S: {soru}", "yesil"))
    print(renkli("  C:", "mavi"), rag.invoke(soru))
not_("İkinci soruda bağlamda bilgi yok, model uydurmak yerine 'Bilmiyorum' dedi (halüsinasyon koruması).")

# ----------------------------------------------------------------------------
baslik("5) Agentic RAG: arama bir araç")


@tool
def prosedur_ara(sorgu: str) -> str:
    """Şirket içi operasyon prosedürlerinde (şarj, soğuk zincir, sürücü kuralları, kaza, İK) arama yapar."""
    return bicimle(vektor_db.similarity_search(sorgu, k=2))


@tool
def menzil(batarya_kwh: float, sarj_yuzde: float, ek_tuketim_kwh: float = 0) -> str:
    """Kalan menzili km cinsinden hesaplar (1.1 kWh/km). ek_tuketim_kwh: reefer gibi ek yükler."""
    return f"{max(0, batarya_kwh * sarj_yuzde / 100 - ek_tuketim_kwh) / 1.1:.0f} km"


agent = create_agent(llm_al(), [prosedur_ara, menzil],
                     system_prompt="Prosedür sorularında mutlaka prosedur_ara kullan. Hesaplarda menzil aracını kullan.")
soru = "540 kWh kamyonum %60 şarjda, 5 saatlik dondurulmuş ürün sevkiyatına çıkacak. Prosedüre göre reefer tüketimini de hesaba katınca menzilim ne olur?"
print(renkli(f"  S: {soru}", "yesil"))
with sure():
    sonuc = agent.invoke({"messages": [("human", soru)]})
for m in sonuc["messages"]:
    for tc in getattr(m, "tool_calls", []) or []:
        print(renkli(f"    🔧 {tc['name']}({tc['args']})", "mor"))
print(renkli("  C:", "mavi"), sonuc["messages"][-1].content)
not_("Agent önce prosedürden '4 kWh/saat' bilgisini buldu, 5 saat × 4 = 20 kWh'yi menzil aracına verdi.")

print(renkli("\n✓ Ders 11 bitti. Sıradaki: 12_multi_agent.py", "kalin"))
