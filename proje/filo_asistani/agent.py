"""
Filo Operasyon Agent'ı: derslerde öğrendiğin her şeyin birleştiği yer.

    Ders 04  tools               → araclar.py (okuma/yazma ayrımı)
    Ders 08  checkpointer        → konuşma hafızası (thread_id)
    Ders 08  store               → uzun süreli tercihler (tercih_kaydet)
    Ders 09  human-in-the-loop   → gorev_ata / sarj_rezervasyonu onayı
    Ders 10  create_agent        → ana iskelet
    Ders 10  middleware          → dinamik prompt, limit, özetleme, loglama
    Ders 13  LangSmith           → .env'de LANGSMITH_TRACING=true ise otomatik

Kullanım:
    from agent import agent_olustur
    agent = agent_olustur()
    agent.invoke({"messages": [("human", "Filo durumu?")]}, {"configurable": {"thread_id": "1"}})

LangGraph Studio için `graph` değişkeni export edilir (langgraph.json).
"""

from __future__ import annotations

import datetime
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "..", "dersler"))

from langchain.agents import create_agent  # noqa: E402
from langchain.agents.middleware import (  # noqa: E402
    HumanInTheLoopMiddleware,
    ModelCallLimitMiddleware,
    SummarizationMiddleware,
    dynamic_prompt,
)
from langgraph.checkpoint.memory import InMemorySaver  # noqa: E402
from langgraph.store.memory import InMemoryStore  # noqa: E402

from araclar import TUM_ARACLAR  # noqa: E402

SISTEM = """Sen "Filo Pilot": elektrikli kamyon filosu için operasyon asistanısın. Kullanıcı bir dispeçer.

ÇALIŞMA KURALLARIN
- Veri gerektiren her soruda önce araçlarla bilgi topla; asla tahmin etme, sayı uydurma.
- Hesapları araçlar yapar. Sen sadece yorumlarsın.
- Araç atamadan önce MUTLAKA uygunluk_analizi çağır ve en üstteki UYGUN aracı seç.
- Hiçbir araç uygun değilse nedenini açıkla ve çözüm öner (ör. önce şarj, sonra atama).
- Kural/politika sorularında prosedur_ara kullan.
- Kullanıcı "hatırla", "bundan sonra", "her zaman" derse tercih_kaydet kullan.
- Cevapların kısa, maddeli ve Türkçe olsun. Plaka ve sipariş numaralarını aynen yaz.

Şu an: {zaman}
{tercihler}"""


@dynamic_prompt
def baglamli_prompt(request) -> str:
    """Her model çağrısından önce sistem prompt'unu canlı olarak üretir: saat + kayıtlı tercihler."""
    tercihler = ""
    store = getattr(request.runtime, "store", None)
    if store is not None:
        kayitlar = store.search(("tercihler",), limit=20)
        if kayitlar:
            tercihler = "KULLANICININ KALICI TERCİHLERİ (bunlara uy):\n" + "\n".join(f"- {k.value['metin']}" for k in kayitlar)
    return SISTEM.format(zaman=datetime.datetime.now().strftime("%Y-%m-%d %H:%M"), tercihler=tercihler)


def agent_olustur(model=None, checkpointer="bellek", store="bellek", onay_gerekli: bool = True):
    """
    Args:
        model: Bir BaseChatModel. None ise dersler/ortak.py'deki yapılandırma kullanılır.
        checkpointer: "bellek" → InMemorySaver, None → yok (LangGraph Studio kendi checkpointer'ını verir)
        store: "bellek" → InMemoryStore, None → yok
        onay_gerekli: False ise yazma araçları onaysız çalışır (testler için)
    """
    if model is None:
        from ortak import llm_al

        model = llm_al(temperature=0)

    middleware = [
        baglamli_prompt,
        ModelCallLimitMiddleware(run_limit=12, exit_behavior="end"),
        SummarizationMiddleware(model=model, trigger=("messages", 40), keep=("messages", 12)),
    ]
    if onay_gerekli:
        middleware.append(HumanInTheLoopMiddleware(interrupt_on={
            "gorev_ata": {"allowed_decisions": ["approve", "edit", "reject"]},
            "sarj_rezervasyonu": {"allowed_decisions": ["approve", "edit", "reject"]},
        }, description_prefix="Bu işlem onay gerektiriyor"))

    return create_agent(
        model=model,
        tools=TUM_ARACLAR,
        middleware=middleware,
        checkpointer=InMemorySaver() if checkpointer == "bellek" else checkpointer,
        store=InMemoryStore() if store == "bellek" else store,
        name="filo_pilot",
    )


def studio():
    """LangGraph Studio / `langgraph dev` için grafik fabrikası (langgraph.json bunu çağırır).
    Platform kendi checkpointer ve store'unu sağladığı için burada vermiyoruz."""
    return agent_olustur(checkpointer=None, store=None)
