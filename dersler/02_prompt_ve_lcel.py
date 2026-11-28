"""
DERS 02: Prompt şablonları ve LCEL ( | boru operatörü )
========================================================

Çalıştır:  python dersler/02_prompt_ve_lcel.py

LCEL = LangChain Expression Language. Fikir Unix borusu gibi:

    prompt | model | parser

Her parça bir Runnable'dır; `|` ile birleşince yine bir Runnable olur
(RunnableSequence). Yani zincirin kendisinde de invoke/stream/batch vardır.

    girdi(dict) ─► ChatPromptTemplate ─► [mesajlar] ─► ChatModel ─► AIMessage ─► StrOutputParser ─► str

Ne zaman LCEL, ne zaman LangGraph?
  • Doğrusal, döngüsüz, karar vermeyen akışlar → LCEL yeterli (özetle, çevir, sınıflandır).
  • Döngü, dallanma, durum, araç kullanma, insan onayı → LangGraph (Ders 06+).
"""

from langchain_core.output_parsers import StrOutputParser
from langchain_core.prompts import ChatPromptTemplate, MessagesPlaceholder
from langchain_core.runnables import RunnableLambda, RunnableParallel, RunnablePassthrough

from ortak import baslik, llm_al, not_, renkli, sure

llm = llm_al()

# ----------------------------------------------------------------------------
baslik("1) ChatPromptTemplate: değişkenli prompt")
prompt = ChatPromptTemplate.from_messages([
    ("system", "Sen {alan} alanında uzman bir eğitmensin. Cevabın en fazla {cumle} cümle olsun."),
    ("human", "{soru}"),
])
print(renkli("Şablondaki değişkenler:", "gri"), prompt.input_variables)

dolu = prompt.invoke({"alan": "lojistik", "cumle": 2, "soru": "Cross-docking nedir?"})
print(renkli("Şablon doldurulunca ortaya çıkan mesajlar:", "gri"))
for m in dolu.to_messages():
    print(f"   [{m.type}] {m.content}")
not_("Prompt da bir Runnable: dict alır, mesaj listesi döndürür. Model henüz çağrılmadı.")

# ----------------------------------------------------------------------------
baslik("2) İlk zincir: prompt | llm | StrOutputParser()")
zincir = prompt | llm | StrOutputParser()
print(renkli("Zincirin tipi:", "gri"), type(zincir).__name__)
with sure():
    print(renkli("Cevap:", "yesil"), zincir.invoke({"alan": "lojistik", "cumle": 2, "soru": "Cross-docking nedir?"}))
not_("StrOutputParser AIMessage'dan .content'i çeker; artık düz string dönüyor.")

# ----------------------------------------------------------------------------
baslik("3) RunnableLambda: kendi Python fonksiyonunu zincire tak")
temizle = RunnableLambda(lambda s: s.strip().upper())
bagirma_zinciri = zincir | temizle
print(bagirma_zinciri.invoke({"alan": "enerji", "cumle": 1, "soru": "kWh nedir?"}))
not_("Normal bir fonksiyon da `|` içinde kullanılabilir; LangChain onu otomatik RunnableLambda'ya çevirir.")

# ----------------------------------------------------------------------------
baslik("4) RunnableParallel: aynı girdiyle iki işi birden yap")
ozet = ChatPromptTemplate.from_template("Şu metni 1 cümlede özetle:\n{metin}") | llm | StrOutputParser()
duygu = (
    ChatPromptTemplate.from_template(
        "Şu müşteri yorumunun duygusu nedir? Sadece 'olumlu', 'olumsuz' veya 'nötr' yaz.\n{metin}"
    )
    | llm
    | StrOutputParser()
)
analiz = RunnableParallel(ozet=ozet, duygu=duygu, orijinal=RunnablePassthrough())

yorum = {"metin": "Kargo 3 gün gecikti, kurye de çok kabaydı. Ürün sağlam geldi ama bir daha sipariş vermem."}
with sure("paralel"):
    sonuc = analiz.invoke(yorum)
for k, v in sonuc.items():
    print(f"  {renkli(k, 'sari'):20} {v}")
not_("Çıktı bir dict. RunnablePassthrough girdiyi olduğu gibi aktarır.")

# ----------------------------------------------------------------------------
baslik("5) MessagesPlaceholder: geçmişi şablona göm")
sohbet_prompt = ChatPromptTemplate.from_messages([
    ("system", "Kısa cevap ver."),
    MessagesPlaceholder("gecmis"),
    ("human", "{soru}"),
])
sohbet = sohbet_prompt | llm | StrOutputParser()
print(sohbet.invoke({
    "gecmis": [("human", "Depom İzmir'de."), ("ai", "Anladım, İzmir.")],
    "soru": "Depom hangi şehirdeydi?",
}))
not_("Bu, LangGraph'taki 'messages' state alanının LCEL'deki karşılığı.")

# ----------------------------------------------------------------------------
baslik("6) Zincirin grafiğini gör")
try:
    zincir.get_graph().print_ascii()
except Exception:
    print(zincir.get_graph().draw_mermaid())
not_("LangGraph grafiklerinde de aynı get_graph() var; orada döngüleri de göreceksin.")

print(renkli("\n✓ Ders 02 bitti. Sıradaki: 03_structured_output.py", "kalin"))
