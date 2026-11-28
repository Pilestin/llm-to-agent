"""
DERS 10: create_agent + Middleware: üretim seviyesi kısayol
=============================================================

Çalıştır:  python dersler/10_create_agent_middleware.py

Ders 07 ve 09'da elle kurduğun grafiğin hazır hali:

    from langchain.agents import create_agent
    agent = create_agent(model, tools, system_prompt=..., middleware=[...], checkpointer=...)

Dönen nesne bir LangGraph CompiledStateGraph'tır. Yani invoke/stream,
checkpointer, interrupt, LangSmith hepsi aynen çalışır.

(Not: Eski `langgraph.prebuilt.create_react_agent` yerine artık bu kullanılıyor.)

MIDDLEWARE = agent döngüsüne kanca (hook) takmak:

    before_agent ─► [ before_model ─► wrap_model_call(model) ─► after_model ─► wrap_tool_call(tool) ]* ─► after_agent

Hazır middleware'lerden bazıları:
  • HumanInTheLoopMiddleware   : seçili araçlarda onay iste (Ders 09'un hazırı)
  • SummarizationMiddleware    : geçmiş uzayınca eski mesajları özetle
  • ModelCallLimitMiddleware   : en fazla N model çağrısı (maliyet/sonsuz döngü koruması)
  • ToolCallLimitMiddleware    : araç başına çağrı limiti
  • ToolRetryMiddleware / ModelRetryMiddleware / ModelFallbackMiddleware
  • PIIMiddleware              : e-posta, kart no gibi kişisel verileri maskele
  • TodoListMiddleware         : agent'a yapılacaklar listesi aracı ver (planlama)
"""

import time

from langchain.agents import create_agent
from langchain.agents.middleware import (
    HumanInTheLoopMiddleware,
    ModelCallLimitMiddleware,
    before_model,
    wrap_tool_call,
)
from langchain.tools import tool
from langgraph.checkpoint.memory import InMemorySaver
from langgraph.types import Command

from ortak import baslik, llm_al, mesajlari_yazdir, not_, renkli


@tool
def stok_sorgula(urun: str) -> str:
    """Depodaki bir ürünün stok adedini döndürür."""
    return {"palet": "142 adet", "streç film": "38 rulo", "forklift aküsü": "3 adet"}.get(urun.lower(), "bilinmiyor")


@tool
def satin_alma_talebi(urun: str, adet: int) -> str:
    """Tedarikçiye satın alma talebi oluşturur. Para harcar."""
    return f"PO-{int(time.time()) % 10000}: {adet} x {urun} sipariş edildi."


# ---------------------------------------------------------------- özel middleware
@before_model
def adim_sayaci(state, runtime):
    """Her model çağrısından önce çalışır. None döndürmek = state'e dokunma."""
    print(renkli(f"    ⟳ before_model: modele {len(state['messages'])} mesaj gidiyor", "gri"))
    return None


@wrap_tool_call
def arac_loglayici(request, handler):
    """Her araç çağrısını sarar: önce/sonra kod çalıştırabilir, sonucu değiştirebilir, retry yapabilir."""
    t = time.perf_counter()
    print(renkli(f"    🔧 wrap_tool_call: {request.tool_call['name']}({request.tool_call['args']})", "mor"))
    sonuc = handler(request)          # asıl aracı çalıştır
    print(renkli(f"    ✓ {(time.perf_counter() - t) * 1000:.1f} ms → {sonuc.content}", "sari"))
    return sonuc


agent = create_agent(
    model=llm_al(),
    tools=[stok_sorgula, satin_alma_talebi],
    system_prompt=("Sen bir depo asistanısın. Stoğu sorguladıktan sonra stok 10'un altındaysa HEMEN "
                   "satin_alma_talebi aracını adet=20 ile ÇAĞIR. Sadece 'oluşturuyorum' deme, aracı çağır."),
    middleware=[
        adim_sayaci,
        arac_loglayici,
        ModelCallLimitMiddleware(run_limit=6, exit_behavior="end"),
        HumanInTheLoopMiddleware(interrupt_on={
            "satin_alma_talebi": {"allowed_decisions": ["approve", "edit", "reject"]},
            "stok_sorgula": False,          # güvenli, onay gerekmez
        }),
    ],
    checkpointer=InMemorySaver(),           # HITL için zorunlu
)

baslik("create_agent'ın ürettiği grafik (middleware düğümleri dahil)")
print(agent.get_graph().draw_mermaid())

# ----------------------------------------------------------------------------
baslik("Çalıştır")
cfg = {"configurable": {"thread_id": "depo-1"}}
sonuc = agent.invoke({"messages": [("human", "Forklift aküsü stoğunu kontrol et, gerekiyorsa sipariş ver.")]}, cfg)

if "__interrupt__" in sonuc:
    istek = sonuc["__interrupt__"][0].value
    for ar in istek["action_requests"]:
        print(renkli(f"\n  ⏸  ONAY: {ar['name']}({ar['args']})", "kirmizi"))
    not_("Demo: insan adedi 20'den 12'ye düşürüyor (edit kararı)")
    duzen = {**istek["action_requests"][0]["args"], "adet": 12}
    sonuc = agent.invoke(
        Command(resume={"decisions": [{"type": "edit", "edited_action": {"name": "satin_alma_talebi", "args": duzen}}]}),
        cfg,
    )

else:
    not_("Model satin_alma_talebi'ni çağırmadı, bu yüzden onay istenmedi. Küçük modellerde olur: tekrar çalıştır")
    not_("ya da prompt'u güçlendir. Ölçmek için → Ders 13 (evaluation).")

baslik("Konuşma dökümü")
mesajlari_yazdir(sonuc["messages"])
not_("Kendi middleware'lerin: before_model ve wrap_tool_call her adımda tetiklendi.")
not_("HITL kararları: approve / edit / reject. Reject'te 'message' alanı agent'a gerekçe olarak gider.")

print(renkli("\n✓ Ders 10 bitti. Sıradaki: 11_rag.py", "kalin"))
