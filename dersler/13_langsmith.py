"""
DERS 13: LangSmith: izleme (tracing) ve değerlendirme (evaluation)
====================================================================

Çalıştır:  python dersler/13_langsmith.py

Agent'lar deterministik değildir. "Neden yanlış aracı çağırdı?", "Hangi adım
8 saniye sürdü?", "Prompt'u değiştirdim, iyileşti mi kötüleşti mi?"
sorularının cevabı LangSmith'tir.

İKİ AYAĞI VAR
  1) TRACING (gözlem): her LLM çağrısı, araç, zincir, graf düğümü bir "run"
     olur. Run'lar iç içe bir ağaç oluşturur (trace). Girdi, çıktı, token,
     süre, hata; hepsi kaydedilir.
  2) EVALUATION (ölçüm): bir veri kümesi (dataset = girdi + beklenen çıktı)
     üzerinde agent'ı çalıştır, değerlendiricilerle (evaluator) puanla,
     deneyleri (experiment) yan yana karşılaştır.

KURULUM (ücretsiz plan yeterli):
  1. https://smith.langchain.com → hesap aç → Settings → API Key
  2. .env dosyasına yaz:
        LANGSMITH_TRACING=true
        LANGSMITH_API_KEY=lsv2_...
        LANGSMITH_PROJECT=llm-to-agent
  3. Bu kadar. LangChain/LangGraph kodunda HİÇBİR değişiklik gerekmez;
     env değişkenini görünce otomatik trace gönderir.

Bu ders API anahtarı OLMADAN da çalışır: aynı bilgiyi yakalayan yerel bir
"mini LangSmith" (callback handler) ile trace ağacını terminale çizer ve
yerel bir değerlendirme yapar. Anahtar varsa gerçek LangSmith'e de gönderir.
"""

import os
import time
from typing import Any
from uuid import UUID

from langchain.agents import create_agent
from langchain.tools import tool
from langchain_core.callbacks import BaseCallbackHandler

from ortak import baslik, llm_al, not_, renkli, sure

LANGSMITH_VAR = bool(os.getenv("LANGSMITH_API_KEY")) and os.getenv("LANGSMITH_TRACING", "").lower() == "true"
print(renkli(f"LangSmith bağlantısı: {'AÇIK ✓' if LANGSMITH_VAR else 'kapalı (yerel mod)'}", "sari"))


# ============================================================================
# 1) MİNİ LANGSMITH: callback'ler ile trace ağacı
#    LangSmith'in kendisi de tam olarak bu callback sistemini kullanır.
# ============================================================================
class AgacIzleyici(BaseCallbackHandler):
    def __init__(self):
        self.runs: dict[UUID, dict] = {}
        self.kokler: list[UUID] = []

    def _bas(self, run_id, parent_run_id, tur, ad, girdi):
        self.runs[run_id] = {"tur": tur, "ad": ad, "t0": time.perf_counter(), "cocuklar": [], "girdi": girdi,
                             "cikti": None, "token": None, "hata": None}
        if parent_run_id and parent_run_id in self.runs:
            self.runs[parent_run_id]["cocuklar"].append(run_id)
        else:
            self.kokler.append(run_id)

    def _bitir(self, run_id, cikti=None, hata=None):
        r = self.runs.get(run_id)
        if r:
            r["sure"] = time.perf_counter() - r["t0"]
            r["cikti"], r["hata"] = cikti, hata

    # zincir / graf düğümü
    def on_chain_start(self, serialized, inputs, *, run_id, parent_run_id=None, **kw: Any):
        ad = kw.get("name") or (serialized or {}).get("name") or "chain"
        self._bas(run_id, parent_run_id, "chain", ad, inputs)

    def on_chain_end(self, outputs, *, run_id, **kw):
        self._bitir(run_id, outputs)

    def on_chain_error(self, error, *, run_id, **kw):
        self._bitir(run_id, hata=str(error))

    # LLM
    def on_chat_model_start(self, serialized, messages, *, run_id, parent_run_id=None, **kw):
        self._bas(run_id, parent_run_id, "llm", kw.get("name") or "ChatModel", f"{len(messages[0])} mesaj")

    def on_llm_end(self, response, *, run_id, **kw):
        msg = response.generations[0][0].message
        self._bitir(run_id, (msg.content or str(msg.tool_calls))[:60])
        u = getattr(msg, "usage_metadata", None)
        if u:
            self.runs[run_id]["token"] = (u["input_tokens"], u["output_tokens"])

    # Tool
    def on_tool_start(self, serialized, input_str, *, run_id, parent_run_id=None, **kw):
        self._bas(run_id, parent_run_id, "tool", (serialized or {}).get("name", "tool"), input_str)

    def on_tool_end(self, output, *, run_id, **kw):
        self._bitir(run_id, str(getattr(output, "content", output))[:60])

    def yazdir(self, gizle=("RunnableSequence", "RunnableLambda", "ChannelWrite", "Branch")):
        simge = {"chain": "⛓", "llm": "🧠", "tool": "🔧"}
        renk = {"chain": "gri", "llm": "mavi", "tool": "sari"}

        def gez(rid, derinlik):
            r = self.runs[rid]
            gorunur = not any(g in r["ad"] for g in gizle)
            if gorunur:
                ek = f"  {r['token'][0]}→{r['token'][1]} tok" if r["token"] else ""
                cikti = f"  ⇒ {r['cikti']}" if r["tur"] != "chain" and r["cikti"] else ""
                print("  " + "│  " * derinlik + renkli(f"{simge[r['tur']]} {r['ad']}", renk[r["tur"]])
                      + renkli(f"  {r.get('sure', 0):.2f}s{ek}", "gri") + renkli(cikti, "gri"))
            for c in r["cocuklar"]:
                gez(c, derinlik + (1 if gorunur else 0))

        for k in self.kokler:
            gez(k, 0)


@tool
def kur_cevir(miktar: float, kaynak: str, hedef: str) -> str:
    """Döviz çevirir. Desteklenen: TRY, EUR, USD (sabit demo kurları)."""
    kur = {"TRY": 1.0, "EUR": 49.5, "USD": 42.6}
    return f"{miktar * kur[kaynak.upper()] / kur[hedef.upper()]:.2f} {hedef.upper()}"


@tool
def sarj_maliyeti(kwh: float, birim_fiyat_try: float = 9.4) -> str:
    """Şarj maliyetini TL olarak hesaplar. Varsayılan DC birim fiyat 9.4 TL/kWh."""
    return f"{kwh * birim_fiyat_try:.2f} TRY"


agent = create_agent(llm_al(), [kur_cevir, sarj_maliyeti],
                     system_prompt="Hesapları her zaman araçlarla yap. Kısa cevap ver.")

baslik("1) Trace ağacı (LangSmith UI'da göreceğin şeyin terminal hali)")
iz = AgacIzleyici()
with sure():
    r = agent.invoke(
        {"messages": [("human", "350 kWh şarjın maliyeti kaç Euro?")]},
        config={"callbacks": [iz], "run_name": "maliyet_sorusu", "tags": ["ders13"], "metadata": {"kullanici": "demo"}},
    )
iz.yazdir()
print(renkli("  Cevap:", "yesil"), r["messages"][-1].content)
not_("Her düğüm, LLM ve tool çağrısı bir 'run'. Süre ve token bilgisi run başına.")
not_("config'teki run_name / tags / metadata LangSmith'te filtrelemek için kullanılır.")

# ============================================================================
# 2) @traceable: LangChain dışı kendi fonksiyonlarını da trace'e ekle
# ============================================================================
baslik("2) @traceable")
from langsmith import traceable  # noqa: E402


@traceable(run_type="tool", name="veritabani_sorgusu")
def db_sorgu(plaka: str):
    time.sleep(0.05)
    return {"plaka": plaka, "km": 128_400}


@traceable(name="gunluk_rapor")
def rapor(plaka: str):
    veri = db_sorgu(plaka)
    return f"{veri['plaka']} toplam {veri['km']:,} km"


print("  ", rapor("34ABC01"))
not_("LANGSMITH_TRACING=true ise bu iki fonksiyon iç içe run olarak LangSmith'te görünür.")
not_("Anahtar yoksa @traceable sessizce normal fonksiyon gibi çalışır, hata vermez.")

# ============================================================================
# 3) EVALUATION: veri kümesi + değerlendirici
# ============================================================================
baslik("3) Değerlendirme (evaluation)")
VERI_KUMESI = [
    {"girdi": "100 kWh şarj kaç TL?", "beklenen": "940", "beklenen_arac": "sarj_maliyeti"},
    {"girdi": "1000 TL kaç dolar?", "beklenen": "23.47", "beklenen_arac": "kur_cevir"},
    {"girdi": "200 kWh'yi 12 TL/kWh fiyattan şarj edersem kaç TL öderim?", "beklenen": "2400", "beklenen_arac": "sarj_maliyeti"},
    {"girdi": "50 Euro kaç TL eder?", "beklenen": "2475", "beklenen_arac": "kur_cevir"},
]


def hedef_fonksiyon(girdi: str) -> dict:
    r = agent.invoke({"messages": [("human", girdi)]})
    araclar = [tc["name"] for m in r["messages"] for tc in (getattr(m, "tool_calls", None) or [])]
    return {"cevap": r["messages"][-1].content, "araclar": araclar}


def dogru_sayi_mi(cikti, ornek) -> bool:
    """Değerlendirici 1: beklenen sayı cevapta geçiyor mu? (nokta/virgül toleranslı)"""
    temiz = cikti["cevap"].replace(".", "").replace(",", "")
    return ornek["beklenen"].replace(".", "") in temiz


def dogru_arac_mi(cikti, ornek) -> bool:
    """Değerlendirici 2: trajectory: doğru aracı çağırdı mı?"""
    return ornek["beklenen_arac"] in cikti["araclar"]


toplam = {"sayi": 0, "arac": 0}
for o in VERI_KUMESI:
    c = hedef_fonksiyon(o["girdi"])
    s, a = dogru_sayi_mi(c, o), dogru_arac_mi(c, o)
    toplam["sayi"] += s
    toplam["arac"] += a
    print(f"  {'✅' if s else '❌'} sayı  {'✅' if a else '❌'} araç   {o['girdi'][:45]:45} → {c['cevap'][:50]}")
n = len(VERI_KUMESI)
print(renkli(f"\n  Doğruluk: {toplam['sayi']}/{n}   |   Doğru araç seçimi: {toplam['arac']}/{n}", "kalin"))
not_("Prompt'u ya da modeli değiştirince bu skoru tekrar ölç. 'Hissiyat' yerine sayı ile karar ver.")
not_("Üçüncü tür değerlendirici: LLM-as-judge: başka bir LLM'e 'bu cevap doğru mu?' diye puanlatmak.")

if LANGSMITH_VAR:
    baslik("3b) Aynı değerlendirmeyi gerçek LangSmith'e gönder")
    from langsmith import Client

    client = Client()
    ad = "llm-to-agent-ders13"
    if not client.has_dataset(dataset_name=ad):
        ds = client.create_dataset(ad, description="Ders 13 demo veri kümesi")
        client.create_examples(
            dataset_id=ds.id,
            inputs=[{"girdi": o["girdi"]} for o in VERI_KUMESI],
            outputs=[{"beklenen": o["beklenen"], "beklenen_arac": o["beklenen_arac"]} for o in VERI_KUMESI],
        )

    def ls_sayi(outputs, reference_outputs):
        return dogru_sayi_mi(outputs, reference_outputs)

    def ls_arac(outputs, reference_outputs):
        return dogru_arac_mi(outputs, reference_outputs)

    sonuc = client.evaluate(lambda inp: hedef_fonksiyon(inp["girdi"]), data=ad,
                            evaluators=[ls_sayi, ls_arac], experiment_prefix="qwen3-8b")
    print("  Deney gönderildi → smith.langchain.com'da 'Datasets & Experiments' sekmesine bak.")

print(renkli("\n✓ Ders 13 bitti. Tebrikler! Şimdi proje/filo_asistani/ klasörüne geç.", "kalin"))
