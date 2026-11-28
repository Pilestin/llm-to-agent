"""
DERS 08: Hafıza: Checkpointer, thread_id ve zamanda yolculuk
==============================================================

Çalıştır:  python dersler/08_hafiza_checkpoint.py

Ders 00'da modelin hafızasız olduğunu gördük. LangGraph'ta hafıza şöyle çalışır:

    graph.compile(checkpointer=InMemorySaver())

Artık HER süper-adımdan (super-step) sonra state'in tam bir fotoğrafı
(checkpoint) kaydedilir. Fotoğraflar bir `thread_id` altında gruplanır:

    config = {"configurable": {"thread_id": "musteri-42"}}

Aynı thread_id ile tekrar çağırdığında LangGraph son checkpoint'i yükler,
yeni mesajını EKLER ve devam eder. Farklı thread_id = sıfırdan konuşma.

İki tür hafıza:
  • Kısa süreli (thread-scoped)  → checkpointer   (bu ders)
  • Uzun süreli (thread'ler arası) → Store (InMemoryStore / PostgresStore):
    "kullanıcı tercihleri", "öğrenilmiş bilgiler" (proje klasöründe örnek var)

Prod'da InMemorySaver yerine: SqliteSaver, PostgresSaver (langgraph-checkpoint-postgres)
"""

from langgraph.checkpoint.memory import InMemorySaver
from langgraph.graph import START, MessagesState, StateGraph

from ortak import baslik, llm_al, not_, renkli

llm = llm_al()


def sohbet(state: MessagesState):
    return {"messages": [llm.invoke([("system", "Kısa cevap ver, en fazla 2 cümle.")] + state["messages"])]}


g = StateGraph(MessagesState)
g.add_node("sohbet", sohbet)
g.add_edge(START, "sohbet")
hafiza = InMemorySaver()
uygulama = g.compile(checkpointer=hafiza)


def konus(metin: str, thread: str):
    cfg = {"configurable": {"thread_id": thread}}
    cevap = uygulama.invoke({"messages": [("human", metin)]}, cfg)
    print(renkli(f"  [{thread}] sen:", "yesil"), metin)
    print(renkli(f"  [{thread}] ai :", "mavi"), cevap["messages"][-1].content.strip())


# ----------------------------------------------------------------------------
baslik("1) Aynı thread → hatırlar")
konus("Merhaba, ben Mert. Filomda 12 elektrikli kamyon var.", "mert")
konus("Kaç kamyonum vardı ve adım neydi?", "mert")

baslik("2) Farklı thread → hatırlamaz")
konus("Adım ne?", "baska-kullanici")

# ----------------------------------------------------------------------------
baslik("3) State'i incele: get_state")
snap = uygulama.get_state({"configurable": {"thread_id": "mert"}})
print(f"  mesaj sayısı: {len(snap.values['messages'])}")
print(f"  sıradaki düğüm (next): {snap.next}  ← boş tuple = grafik bitti")
print(f"  checkpoint_id: {snap.config['configurable']['checkpoint_id'][:18]}…")

# ----------------------------------------------------------------------------
baslik("4) Zamanda yolculuk: get_state_history")
gecmis = list(uygulama.get_state_history({"configurable": {"thread_id": "mert"}}))
for i, h in enumerate(gecmis):
    print(f"  #{i}  adım={h.metadata.get('step'):>2}  mesaj={len(h.values.get('messages', [])):>2}  next={h.next}")
not_("Her invoke birden çok checkpoint üretti (girdi, düğüm sonrası...). En yenisi en üstte.")

# İlk cevaptan hemen sonraki checkpoint'e dön ve FARKLI bir soru sor → dal (fork) oluşur
hedef = next(h for h in gecmis if len(h.values.get("messages", [])) == 2 and not h.next)
print(renkli("\n  ⏪ 2 mesajlık ana geri dönüp farklı bir soruyla dal açıyoruz…", "mor"))
dal = uygulama.invoke({"messages": [("human", "Kamyon sayımı 2 katına çıkarsam kaç olur?")]}, hedef.config)
print(renkli("  dal cevabı:", "mavi"), dal["messages"][-1].content.strip())
print(f"  dalda mesaj sayısı: {len(dal['messages'])} (orijinal thread'de {len(snap.values['messages'])} vardı)")
not_("Geçmiş silinmedi; aynı thread'de yeni bir dal açıldı. Debug ve 'ya şöyle olsaydı' için çok güçlü.")

# ----------------------------------------------------------------------------
baslik("5) update_state: state'i elle düzelt")
uygulama.update_state({"configurable": {"thread_id": "mert"}}, {"messages": [("human", "Not: Kamyon sayısı artık 15.")]})
konus("Şu an kaç kamyonum var?", "mert")
not_("İnsan bir agent'ın hatasını düzeltmek istediğinde update_state kullanılır.")

print(renkli("\n✓ Ders 08 bitti. Sıradaki: 09_human_in_the_loop.py", "kalin"))
