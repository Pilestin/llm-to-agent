"""
DERS 12: Multi-Agent: Supervisor deseni
=========================================

Çalıştır:  python dersler/12_multi_agent.py

Bir agent'a 40 araç verirsen kafası karışır: yanlış aracı seçer, prompt şişer.
Çözüm: görevleri UZMAN agent'lara böl, bir SUPERVISOR yönlendirsin.

                   ┌──────────────┐
          START ─► │  supervisor  │ ◄───────────────┐
                   └──┬───┬───┬───┘                 │
          ┌───────────┘   │   └────────────┐        │
          ▼               ▼                ▼        │
   ┌────────────┐  ┌────────────┐  ┌────────────┐   │
   │ rota_uzmani│  │ sarj_uzmani│  │ rapor_yazar│ ──┘  (her uzman işi bitince supervisor'a döner)
   └────────────┘  └────────────┘  └────────────┘
                   supervisor "BITTI" derse → END

Kullanılan LangGraph özellikleri:
  • Her uzman ayrı bir create_agent → alt-grafik (subgraph) olarak düğüm
  • Supervisor: structured output ile "sıradaki kim?" kararı
  • Command(goto=...): düğümün hem state'i güncelleyip hem de nereye gidileceğini söylemesi

Diğer multi-agent desenleri (öğrenme sitesinde animasyonlu):
  • Swarm / handoff : agent'lar birbirine doğrudan devreder (transfer_to_X aracı)
  • Hiyerarşik      : supervisor'ların supervisor'ı
  • Paralel (Send)  : map-reduce, aynı işi N parçaya bölüp birleştirme
"""

from typing import Literal

from langchain.agents import create_agent
from langchain.messages import HumanMessage
from langchain.tools import tool
from langgraph.graph import START, MessagesState, StateGraph
from langgraph.types import Command
from pydantic import BaseModel, Field

from ortak import baslik, llm_al, not_, renkli, sure, tr_kucuk

llm = llm_al()


# ---------------------------------------------------------------- uzmanların araçları
@tool
def mesafe(nereden: str, nereye: str) -> str:
    """İki şehir arası karayolu mesafesini km olarak verir."""
    tablo = {frozenset(["istanbul", "ankara"]): 450, frozenset(["istanbul", "izmir"]): 480,
             frozenset(["ankara", "izmir"]): 590, frozenset(["istanbul", "bursa"]): 155}
    # ⚠ "İstanbul".lower() → "i̇stanbul" (birleşik nokta!) olur ve eşleşme sessizce başarısız olur.
    #   Bu dersin ilk sürümünde tam olarak bu hata yüzünden rota uzmanı hiçbir mesafeyi bulamadı.
    return f"{tablo.get(frozenset([tr_kucuk(nereden), tr_kucuk(nereye)]), 'bilinmiyor')} km"


@tool
def rota_uzerindeki_istasyonlar(nereden: str, nereye: str) -> str:
    """Rota üzerindeki megawatt/yüksek güçlü şarj istasyonlarını ve başlangıçtan uzaklıklarını listeler."""
    if {tr_kucuk(nereden), tr_kucuk(nereye)} == {"istanbul", "ankara"}:
        return "Bolu Dağı MCS (1000 kW) @ 260 km; Düzce Hub (400 kW) @ 190 km; Gerede (350 kW) @ 300 km"
    return "Veri yok"


@tool
def sarj_plani(batarya_kwh: float, baslangic_yuzde: float, mesafe_km: float) -> str:
    """Batarya ve mesafeye göre kaç kez ve ne kadar şarj gerektiğini hesaplar (1.1 kWh/km, %15 rezerv)."""
    gereken = mesafe_km * 1.1
    kullanilabilir = batarya_kwh * (baslangic_yuzde - 15) / 100
    eksik = max(0.0, gereken - kullanilabilir)
    return f"Gereken {gereken:.0f} kWh, eldeki kullanılabilir {kullanilabilir:.0f} kWh, eksik {eksik:.0f} kWh"


rota_uzmani = create_agent(llm, [mesafe, rota_uzerindeki_istasyonlar], name="rota_uzmani",
                           system_prompt="Sen rota uzmanısın. Mesafeyi ve rota üzerindeki istasyonları bul, kısa raporla.")
sarj_uzmani = create_agent(llm, [sarj_plani], name="sarj_uzmani",
                           system_prompt="Sen şarj uzmanısın. Önceki mesajlardaki mesafe bilgisini kullanarak sarj_plani aracını çağır "
                                         "ve hangi istasyonda ne kadar şarj gerektiğini öner.")
rapor_yazar = create_agent(llm, [], name="rapor_yazar",
                           system_prompt="Konuşmadaki tüm bulguları sürücü için 4 maddelik net bir sefer planına dönüştür.")

UZMANLAR = {"rota_uzmani": rota_uzmani, "sarj_uzmani": sarj_uzmani, "rapor_yazar": rapor_yazar}


# ---------------------------------------------------------------- supervisor
class Karar(BaseModel):
    siradaki: Literal["rota_uzmani", "sarj_uzmani", "rapor_yazar", "BITTI"]
    neden: str = Field(description="tek cümle")


def supervisor(state: MessagesState) -> Command[Literal["rota_uzmani", "sarj_uzmani", "rapor_yazar", "__end__"]]:
    calisanlar = [m.name for m in state["messages"] if getattr(m, "name", None) in UZMANLAR]
    karar: Karar = llm.with_structured_output(Karar).invoke([
        ("system", "Sen bir ekip yöneticisisin. Uzmanlar: rota_uzmani (mesafe, istasyonlar), "
                   "sarj_uzmani (enerji/şarj hesabı), rapor_yazar (son plan). "
                   "Sıra genelde rota → şarj → rapor. Rapor yazıldıysa BITTI de. "
                   f"Şimdiye kadar çalışanlar: {calisanlar or 'yok'}"),
        *state["messages"],
    ])
    print(renkli(f"  👔 supervisor → {karar.siradaki:12}", "mavi"), renkli(f"({karar.neden})", "gri"))
    if karar.siradaki == "BITTI" or len(calisanlar) >= 5:
        return Command(goto="__end__")
    return Command(goto=karar.siradaki)


def uzman_dugumu(ad: str):
    def calistir(state: MessagesState) -> Command[Literal["supervisor"]]:
        with sure(ad):
            sonuc = UZMANLAR[ad].invoke({"messages": state["messages"]})
        cikti = sonuc["messages"][-1].content
        print(renkli(f"  🧑‍🔧 {ad}:", "sari"), cikti[:220].replace("\n", " "), "…")
        # Uzmanın iç konuşmasını değil, sadece son raporunu ana state'e ekliyoruz (context temizliği)
        return Command(goto="supervisor", update={"messages": [HumanMessage(cikti, name=ad)]})
    return calistir


g = StateGraph(MessagesState)
g.add_node("supervisor", supervisor)
for ad in UZMANLAR:
    g.add_node(ad, uzman_dugumu(ad))
g.add_edge(START, "supervisor")
ekip = g.compile()

baslik("Grafik")
print(ekip.get_graph().draw_mermaid())

baslik("Görev")
gorev = "540 kWh bataryalı kamyonum İstanbul'da %90 şarjlı. Ankara'ya gidecek. Şarj planı yapıp sürücüye sefer planı hazırlayın."
print(renkli(gorev, "yesil"), "\n")
with sure("toplam"):
    son = ekip.invoke({"messages": [("human", gorev)]}, {"recursion_limit": 20})

baslik("Sürücüye giden plan")
print(son["messages"][-1].content)
not_("Her uzman sadece kendi araçlarını gördü; supervisor sadece yönlendirdi.")
not_("Uzmanların iç tool mesajlarını ana state'e taşımadık. Böylece context şişmedi.")
not_("Supervisor'a 'en fazla 5 uzman çağrısı' sınırı koyduk: bir uzman başarısız olursa döngüye girmesin.")

print(renkli("\n✓ Ders 12 bitti. Sıradaki: 13_langsmith.py", "kalin"))
