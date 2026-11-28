"""
DERS 07: ReAct agent'ı LangGraph ile elle kurmak
==================================================

Çalıştır:  python dersler/07_langgraph_react.py

Ders 05'teki while döngüsü + Ders 06'daki graf = LangGraph agent'ı.

           ┌─────────────┐
  START ─► │    agent    │ ── tool_calls yok ──► END
           │  (LLM çağır)│
           └──────┬──────┘
                  │ tool_calls var
                  ▼
           ┌─────────────┐
           │    tools    │  (ToolNode: araçları çalıştırır, ToolMessage ekler)
           └──────┬──────┘
                  └──────────► agent'a geri dön

Hazır parçalar:
  • MessagesState  : {"messages": Annotated[list, add_messages]} hazır state
  • ToolNode       : tool_calls'ları paralel çalıştırır, hataları yakalar
  • tools_condition: "son mesajda tool_calls var mı?" koşullu edge'i

Neden while döngüsü yerine graf? Çünkü graf:
  • her adımda durumu checkpoint'leyebilir (kalıcı hafıza, geri sarma)
  • istediğin düğümden önce DURABİLİR (insan onayı)
  • adım adım stream edilebilir, görselleştirilebilir, LangSmith'te izlenebilir
  • yeni düğümler eklenerek büyür (planlayıcı, doğrulayıcı, özetleyici...)
"""

import json

from langchain.messages import SystemMessage
from langchain.tools import tool
from langgraph.graph import START, MessagesState, StateGraph
from langgraph.prebuilt import ToolNode, tools_condition

from ortak import baslik, llm_al, not_, renkli, sure

ISTASYONLAR = [
    {"ad": "Tuzla Hub DC", "ilce": "Tuzla", "guc_kw": 400, "bos_soket": 2, "km": {"Tuzla": 1, "Gebze": 14, "Pendik": 9}},
    {"ad": "Gebze OSB Şarj", "ilce": "Gebze", "guc_kw": 350, "bos_soket": 0, "km": {"Tuzla": 14, "Gebze": 2, "Pendik": 21}},
    {"ad": "Pendik Liman", "ilce": "Pendik", "guc_kw": 180, "bos_soket": 4, "km": {"Tuzla": 9, "Gebze": 21, "Pendik": 1}},
]


@tool
def istasyon_ara(konum: str, min_guc_kw: int = 0) -> str:
    """Bir ilçeye yakın şarj istasyonlarını mesafeye göre sıralı listeler. Boş soket sayısını da verir.

    Args:
        konum: İlçe adı: Tuzla, Gebze veya Pendik
        min_guc_kw: İstenen minimum şarj gücü (kW)
    """
    sonuc = [
        {"ad": i["ad"], "guc_kw": i["guc_kw"], "bos_soket": i["bos_soket"], "mesafe_km": i["km"].get(konum.title(), 99)}
        for i in ISTASYONLAR
        if i["guc_kw"] >= min_guc_kw
    ]
    return json.dumps(sorted(sonuc, key=lambda x: x["mesafe_km"]), ensure_ascii=False)


@tool
def rezervasyon_yap(istasyon_adi: str, plaka: str) -> str:
    """Belirtilen istasyonda belirtilen araç için şarj soketi rezerve eder."""
    ist = next((i for i in ISTASYONLAR if i["ad"].lower() == istasyon_adi.lower()), None)
    if not ist:
        return f"'{istasyon_adi}' diye bir istasyon yok."
    if ist["bos_soket"] == 0:
        return f"{ist['ad']} dolu, rezervasyon yapılamadı."
    ist["bos_soket"] -= 1
    return f"✓ {plaka} için {ist['ad']} rezerve edildi. Kalan boş soket: {ist['bos_soket']}"


araclar = [istasyon_ara, rezervasyon_yap]
llm = llm_al().bind_tools(araclar)
SISTEM = SystemMessage(
    "Sen bir EV filo asistanısın. Önce istasyon_ara ile bilgi topla. Kullanıcı rezervasyon istediyse "
    "kriterleri sağlayan, boş soketi olan EN YAKIN istasyona rezervasyon_yap ile rezervasyon yap; "
    "kullanıcıya onay sorma. Dolu istasyona rezervasyon deneme. Cevabı Türkçe ve kısa ver."
)


# --- düğüm: LLM'i çağırır
def agent(state: MessagesState):
    cevap = llm.invoke([SISTEM] + state["messages"])
    return {"messages": [cevap]}       # add_messages reducer'ı bunu listeye EKLER


# --- grafik
g = StateGraph(MessagesState)
g.add_node("agent", agent)
g.add_node("tools", ToolNode(araclar))
g.add_edge(START, "agent")
g.add_conditional_edges("agent", tools_condition)   # → "tools" ya da END
g.add_edge("tools", "agent")
uygulama = g.compile()

baslik("Grafik (Mermaid: mermaid.live'a yapıştır)")
print(uygulama.get_graph().draw_mermaid())

# ----------------------------------------------------------------------------
baslik("Çalıştır: stream_mode='updates' ile her adımı izle")
soru = "34ABC07 Gebze'de, en az 300 kW hızlı şarj lazım. Uygun bir yer bulup rezerve eder misin?"
print(renkli("Soru:", "yesil"), soru, "\n")

with sure("toplam"):
    for olay in uygulama.stream({"messages": [("human", soru)]}, stream_mode="updates"):
        for dugum, guncelleme in olay.items():
            for m in guncelleme["messages"]:
                if dugum == "agent" and m.tool_calls:
                    for tc in m.tool_calls:
                        print(renkli("  🧠 agent →", "mavi"), renkli(f"{tc['name']}({tc['args']})", "mor"))
                elif dugum == "tools":
                    print(renkli(f"  🔧 tools  → {m.name}:", "sari"), m.content[:160])
                else:
                    print(renkli("  🧠 agent → FİNAL:", "yesil"), m.content)

not_("Gebze OSB dolu (bos_soket=0). Beklenen: model bunu görüp Tuzla'ya rezervasyon yapar.")
not_("Model rezervasyon yapmadan durduysa: prompt'u ya da aracın açıklamasını güçlendir. Agent davranışı prompt'la şekillenir.")

baslik("Token token akış: stream_mode='messages'")
for parca, meta in uygulama.stream(
    {"messages": [("human", "Pendik'te hangi istasyonlar var? Kısaca listele.")]},
    stream_mode="messages",
):
    if meta["langgraph_node"] == "agent" and parca.content:
        print(parca.content, end="", flush=True)
print()
not_("'messages' modu LLM token'larını, hangi düğümden geldiği bilgisiyle (meta) akıtır.")

print(renkli("\n✓ Ders 07 bitti. Sıradaki: 08_hafiza_checkpoint.py", "kalin"))
