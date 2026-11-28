"""
DERS 06: LangGraph temelleri (LLM'siz!)
=========================================

Çalıştır:  python dersler/06_langgraph_temelleri.py

LangGraph'ı önce LLM olmadan öğreniyoruz, çünkü LangGraph aslında bir
"durum makinesi / iş akışı motoru"dur. LLM sadece düğümlerden biridir.

Üç kavram:
  STATE  : Grafikte dolaşan ortak veri (TypedDict). Her düğüm okur, güncelleme döndürür.
  NODE   : Bir Python fonksiyonu.  f(state) -> {güncellenecek alanlar}
  EDGE   : Düğümler arası geçiş. Sabit (add_edge) ya da koşullu (add_conditional_edges).

Ve bir kritik detay: REDUCER
  Düğüm {"log": ["x"]} döndürdüğünde ne olur? Eski değerin ÜZERİNE mi yazılır,
  yoksa EKLENİR mi? Bunu Annotated[list, operator.add] gibi bir reducer belirler.
  `messages` alanındaki `add_messages` reducer'ı da bu yüzden var.

Senaryo: Bir teslimat siparişini doğrulayan, araç atayan ve gerekirse şarja
yönlendiren mini iş akışı.

    START → dogrula ─┬─(geçersiz)──────────────► reddet → END
                     └─(geçerli)──► arac_ata ─┬─(şarj yeterli)──► onayla → END
                                     ▲        └─(şarj düşük)──► sarja_gonder ┐
                                     └─────────────────────────────────────────┘  (döngü!)
"""

import operator
from typing import Annotated, Literal, TypedDict

from langgraph.graph import END, START, StateGraph

from ortak import baslik, not_, renkli


# ----------------------------------------------------------------------------
# 1) STATE
class SiparisState(TypedDict):
    mesafe_km: float
    agirlik_kg: float
    arac_sarj: float                                   # reducer yok → üzerine yazılır
    log: Annotated[list[str], operator.add]            # reducer var → listeler birleşir
    durum: str


# ----------------------------------------------------------------------------
# 2) NODE'lar: state alır, SADECE değişen alanları döndürür
def dogrula(state: SiparisState):
    ok = 0 < state["agirlik_kg"] <= 20000 and state["mesafe_km"] > 0
    return {"durum": "gecerli" if ok else "gecersiz", "log": [f"doğrula: {'✓' if ok else '✗'}"]}


def arac_ata(state: SiparisState):
    gereken = state["mesafe_km"] * 1.1 / 621 * 100 + 10   # %10 emniyet payı
    yeterli = state["arac_sarj"] >= gereken
    return {
        "durum": "hazir" if yeterli else "sarj_gerek",
        "log": [f"araç ata: şarj %{state['arac_sarj']:.0f}, gereken %{gereken:.0f}"],
    }


def sarja_gonder(state: SiparisState):
    yeni = min(100.0, state["arac_sarj"] + 40)
    return {"arac_sarj": yeni, "log": [f"şarj: %{state['arac_sarj']:.0f} → %{yeni:.0f}"]}


def onayla(state: SiparisState):
    return {"durum": "onaylandi", "log": ["onaylandı ✅"]}


def reddet(state: SiparisState):
    return {"durum": "reddedildi", "log": ["reddedildi ❌"]}


# ----------------------------------------------------------------------------
# 3) KOŞULLU EDGE fonksiyonları: state'e bakıp sıradaki düğümün adını döndürür
def dogrulama_sonrasi(state: SiparisState) -> Literal["arac_ata", "reddet"]:
    return "arac_ata" if state["durum"] == "gecerli" else "reddet"


def atama_sonrasi(state: SiparisState) -> Literal["onayla", "sarja_gonder"]:
    return "onayla" if state["durum"] == "hazir" else "sarja_gonder"


# ----------------------------------------------------------------------------
# 4) GRAFİĞİ KUR
g = StateGraph(SiparisState)
g.add_node("dogrula", dogrula)
g.add_node("arac_ata", arac_ata)
g.add_node("sarja_gonder", sarja_gonder)
g.add_node("onayla", onayla)
g.add_node("reddet", reddet)

g.add_edge(START, "dogrula")
g.add_conditional_edges("dogrula", dogrulama_sonrasi)
g.add_conditional_edges("arac_ata", atama_sonrasi)
g.add_edge("sarja_gonder", "arac_ata")   # ← DÖNGÜ: LCEL bunu yapamaz
g.add_edge("onayla", END)
g.add_edge("reddet", END)

uygulama = g.compile()   # compile → Runnable (invoke/stream/batch)

baslik("Grafiğin Mermaid kodu (mermaid.live'a yapıştırıp görebilirsin)")
print(uygulama.get_graph().draw_mermaid())

# ----------------------------------------------------------------------------
baslik("Senaryo A: şarj yeterli")
s = uygulama.invoke({"mesafe_km": 120, "agirlik_kg": 8000, "arac_sarj": 70, "log": [], "durum": ""})
for satir in s["log"]:
    print("  •", satir)

baslik("Senaryo B: şarj düşük → döngü")
not_("stream_mode='updates' her düğümün NE döndürdüğünü adım adım gösterir")
for olay in uygulama.stream(
    {"mesafe_km": 300, "agirlik_kg": 12000, "arac_sarj": 20, "log": [], "durum": ""},
    stream_mode="updates",
):
    for dugum, guncelleme in olay.items():
        print(renkli(f"  ▶ {dugum:13}", "mavi"), {k: v for k, v in guncelleme.items()})

baslik("Senaryo C: geçersiz sipariş")
s = uygulama.invoke({"mesafe_km": 50, "agirlik_kg": 45000, "arac_sarj": 90, "log": [], "durum": ""})
print("  durum:", renkli(s["durum"], "kirmizi"), "| log:", s["log"])

not_("log alanı operator.add reducer'ı sayesinde her düğümde BÜYÜDÜ.")
not_("arac_sarj alanında reducer yok; sarja_gonder'in döndürdüğü değer eskisinin yerine geçti.")
not_("Şimdi düşün: düğümlerden biri LLM olsaydı ve koşullu edge 'tool_calls var mı?' diye")
not_("baksaydı... Ders 05'teki while döngüsünün ta kendisi olurdu. → Ders 07")

print(renkli("\n✓ Ders 06 bitti. Sıradaki: 07_langgraph_react.py", "kalin"))
