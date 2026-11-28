"""
DERS 09: Human-in-the-Loop: agent'ı durdur, insana sor, devam et
==================================================================

Çalıştır:  python dersler/09_human_in_the_loop.py

Gerçek dünyada bazı araçlar riskli: para harcamak, sipariş atamak, e-posta
göndermek, veritabanı silmek. Agent bunları kendi kafasına göre yapmamalı.

LangGraph'ın cevabı: `interrupt()`

    def onay(state):
        karar = interrupt({"soru": "Bu atamayı onaylıyor musun?", ...})
        ...

  1. interrupt() çağrıldığında grafik DURUR, state checkpoint'lenir.
  2. invoke() geri döner; sonuçta "__interrupt__" anahtarı olur.
  3. Sen (UI, Slack botu, CLI...) insana sorarsın. Saatler sürebilir, sunucu
     yeniden başlayabilir; state checkpointer'da güvende.
  4. Command(resume=cevap) ile aynı thread'i tekrar çağırırsın.
  5. interrupt() bu sefer `cevap`ı DÖNDÜRÜR ve düğüm devam eder.

⚠ Bu yüzden checkpointer ZORUNLU. Durmuş bir grafiği hatırlamak için.
⚠ Düğüm resume'da BAŞTAN çalışır; interrupt'tan önceki yan etkileri idempotent yaz.

Ders 10'da aynı şeyin hazır hali olan HumanInTheLoopMiddleware'i göreceksin.
"""

import json
import sys
from typing import Literal

from langchain.messages import AIMessage, ToolMessage
from langchain.tools import tool
from langgraph.checkpoint.memory import InMemorySaver
from langgraph.graph import END, START, MessagesState, StateGraph
from langgraph.prebuilt import ToolNode
from langgraph.types import Command, interrupt

from ortak import baslik, llm_al, not_, renkli

ETKILESIMLI = sys.stdin.isatty()


@tool
def bos_araclari_listele() -> str:
    """Göreve atanabilecek boştaki araçları ve şarj yüzdelerini listeler."""
    return json.dumps([{"plaka": "34ABC02", "sarj": 76}, {"plaka": "34ABC05", "sarj": 91}])


@tool
def gorev_ata(plaka: str, siparis_no: str) -> str:
    """Bir aracı bir siparişe atar. GERİ ALINAMAZ: sürücüye bildirim gider."""
    return f"✓ {siparis_no} → {plaka} atandı, sürücüye SMS gönderildi."


GUVENLI = {"bos_araclari_listele"}
RISKLI = {"gorev_ata"}
llm = llm_al().bind_tools([bos_araclari_listele, gorev_ata])


def agent(state: MessagesState):
    sistem = ("system", "Sen bir dispeçer asistanısın. Önce boş araçları listele, sonra şarjı en yüksek aracı ata.")
    return {"messages": [llm.invoke([sistem] + state["messages"])]}


def insan_onayi(state: MessagesState) -> Command[Literal["tools", "agent"]]:
    """Riskli tool çağrısını insana gösterir. Onay → tools, ret → agent'a geri bildirim."""
    son: AIMessage = state["messages"][-1]
    tc = son.tool_calls[0]

    # ⏸  GRAFİK BURADA DURUR
    karar = interrupt({"islem": tc["name"], "argumanlar": tc["args"], "soru": "Onaylıyor musun? (e/h/düzenle)"})

    # ▶  Command(resume=...) ile gelen değer buraya düşer
    if karar["tip"] == "onay":
        return Command(goto="tools")
    if karar["tip"] == "duzenle":
        yeni = AIMessage(content=son.content, tool_calls=[{**tc, "args": karar["yeni_args"]}], id=son.id)
        return Command(goto="tools", update={"messages": [yeni]})   # aynı id → mesajı DEĞİŞTİRİR
    red = ToolMessage(f"İnsan reddetti: {karar.get('neden', '')}", tool_call_id=tc["id"])
    return Command(goto="agent", update={"messages": [red]})


def yonlendir(state: MessagesState) -> Literal["tools", "insan_onayi", "__end__"]:
    son = state["messages"][-1]
    if not getattr(son, "tool_calls", None):
        return END
    return "insan_onayi" if any(tc["name"] in RISKLI for tc in son.tool_calls) else "tools"


g = StateGraph(MessagesState)
g.add_node("agent", agent)
g.add_node("tools", ToolNode([bos_araclari_listele, gorev_ata]))
g.add_node("insan_onayi", insan_onayi)
g.add_edge(START, "agent")
g.add_conditional_edges("agent", yonlendir)
g.add_edge("tools", "agent")
uygulama = g.compile(checkpointer=InMemorySaver())

baslik("Grafik")
print(uygulama.get_graph().draw_mermaid())

# ----------------------------------------------------------------------------
baslik("Çalıştırma")
cfg = {"configurable": {"thread_id": "dispecer-1"}}
girdi = {"messages": [("human", "SP-2291 numaralı siparişe uygun bir araç ata.")]}

otomatik_cevaplar = iter([{"tip": "duzenle", "yeni_args": {"plaka": "34ABC02", "siparis_no": "SP-2291"}}])

while True:
    sonuc = uygulama.invoke(girdi, cfg)
    if "__interrupt__" not in sonuc:
        break
    istek = sonuc["__interrupt__"][0].value
    print(renkli("\n  ⏸  ONAY BEKLENİYOR", "kirmizi"))
    print(f"     işlem     : {istek['islem']}")
    print(f"     argümanlar: {istek['argumanlar']}")
    print(f"     state.next: {uygulama.get_state(cfg).next}  ← grafik burada donmuş halde")

    try:
        if not ETKILESIMLI:
            raise EOFError
        c = input(renkli("     karar (e = onay / h = ret / d = plakayı değiştir): ", "sari")).strip().lower()
        if c == "e":
            karar = {"tip": "onay"}
        elif c == "d":
            karar = {"tip": "duzenle", "yeni_args": {**istek["argumanlar"], "plaka": input("     yeni plaka: ").strip()}}
        else:
            karar = {"tip": "ret", "neden": input("     neden: ").strip()}
    except EOFError:
        karar = next(otomatik_cevaplar, {"tip": "onay"})
        print(renkli(f"     (otomatik demo kararı: {karar})", "gri"))

    girdi = Command(resume=karar)   # ▶ devam

print(renkli("\nFİNAL:", "yesil"), sonuc["messages"][-1].content)
not_("İnsan plakayı değiştirdiğinde agent'ın kendi seçimi yerine insanınki uygulandı.")
not_("Ret seçseydin, ret nedeni ToolMessage olarak agent'a gidecek ve agent yeniden düşünecekti.")

print(renkli("\n✓ Ders 09 bitti. Sıradaki: 10_create_agent_middleware.py", "kalin"))
