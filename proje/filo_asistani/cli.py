"""
Filo Pilot: terminal arayüzü.

    python proje/filo_asistani/cli.py           # sohbet modu
    python proje/filo_asistani/cli.py --demo    # hazır senaryoyu otomatik oynatır

Sohbet komutları:
    /yeni    yeni konuşma (yeni thread_id; tercihler korunur, onlar Store'da)
    /durum   agent state'ini göster (mesaj sayısı, next)
    /graf    agent grafiğinin Mermaid kodunu yazdır
    /cik     çıkış
"""

from __future__ import annotations

import os
import sys
import uuid

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from agent import agent_olustur  # noqa: E402
from langgraph.types import Command  # noqa: E402

from ortak import MODEL, renkli, sure  # noqa: E402  (agent.py dersler/ klasörünü path'e ekledi)

DEMO = [
    "Filonun genel durumu nedir? Hangi araçlar boşta?",
    "Bekleyen siparişler neler?",
    "SP-1002 için en uygun aracı bul ve ata.",
    "34EV002'nin şarjı düşük. Gebze MCS çok pahalı, bunu hatırla: acil olmadıkça megawatt istasyon önermeyelim.",
    "34EV002 için uygun bir şarj istasyonu öner ve rezerve et.",
]


def yazdir_olay(dugum: str, guncelleme) -> None:
    if not guncelleme or "messages" not in guncelleme:
        return
    for m in guncelleme["messages"]:
        tur = m.__class__.__name__
        if tur == "AIMessage":
            for tc in m.tool_calls or []:
                arg = ", ".join(f"{k}={v!r}" for k, v in tc["args"].items())
                print(renkli(f"   🔧 {tc['name']}({arg})", "mor"))
            if m.content and not m.tool_calls:
                print(renkli("\n🤖 Filo Pilot:", "mavi"), m.content.strip(), "\n")
        elif tur == "ToolMessage":
            ozet = m.content.replace("\n", " ")
            print(renkli(f"      ↳ {ozet[:140]}{'…' if len(ozet) > 140 else ''}", "gri"))


def onay_al(istek: dict, otomatik: bool) -> dict:
    kararlar = []
    for ar in istek["action_requests"]:
        print(renkli("\n   ⏸  ONAY GEREKİYOR", "kirmizi"), renkli(f"{ar['name']}({ar['args']})", "sari"))
        if otomatik:
            print(renkli("      (demo: onaylandı)", "gri"))
            kararlar.append({"type": "approve"})
            continue
        c = input(renkli("      [e] onayla  [h] reddet  [d] argümanları düzenle > ", "sari")).strip().lower()
        if c == "d":
            yeni = dict(ar["args"])
            for k, v in ar["args"].items():
                g = input(f"      {k} [{v}]: ").strip()
                if g:
                    yeni[k] = g
            kararlar.append({"type": "edit", "edited_action": {"name": ar["name"], "args": yeni}})
        elif c == "h":
            kararlar.append({"type": "reject", "message": input("      ret nedeni: ").strip() or "Dispeçer reddetti."})
        else:
            kararlar.append({"type": "approve"})
    return {"decisions": kararlar}


def tur_calistir(agent, metin: str, cfg: dict, otomatik: bool = False) -> None:
    girdi = {"messages": [("human", metin)]}
    with sure("yanıt"):
        while True:
            kesinti = None
            for olay in agent.stream(girdi, cfg, stream_mode="updates"):
                for dugum, guncelleme in olay.items():
                    if dugum == "__interrupt__":
                        kesinti = guncelleme[0].value
                    else:
                        yazdir_olay(dugum, guncelleme)
            if not kesinti:
                break
            girdi = Command(resume=onay_al(kesinti, otomatik))


def main() -> None:
    demo = "--demo" in sys.argv
    agent = agent_olustur()
    thread = f"oturum-{uuid.uuid4().hex[:6]}"
    cfg = {"configurable": {"thread_id": thread}, "recursion_limit": 40}

    print(renkli("━" * 64, "mavi"))
    print(renkli("  🚛  FİLO PİLOT: Elektrikli Filo Operasyon Agent'ı", "kalin"))
    print(renkli(f"  model: {MODEL}   thread: {thread}", "gri"))
    print(renkli("  komutlar: /yeni /durum /graf /cik", "gri"))
    print(renkli("━" * 64, "mavi"))

    if demo:
        for soru in DEMO:
            print(renkli(f"\n👤 Dispeçer: {soru}", "yesil"))
            tur_calistir(agent, soru, cfg, otomatik=True)
        return

    while True:
        try:
            metin = input(renkli("👤 > ", "yesil")).strip()
        except (EOFError, KeyboardInterrupt):
            print()
            break
        if not metin:
            continue
        if metin == "/cik":
            break
        if metin == "/yeni":
            thread = f"oturum-{uuid.uuid4().hex[:6]}"
            cfg["configurable"]["thread_id"] = thread
            print(renkli(f"   yeni thread: {thread}", "gri"))
            continue
        if metin == "/durum":
            s = agent.get_state(cfg)
            print(renkli(f"   mesaj: {len(s.values.get('messages', []))}  next: {s.next}", "gri"))
            continue
        if metin == "/graf":
            print(agent.get_graph().draw_mermaid())
            continue
        tur_calistir(agent, metin, cfg)


if __name__ == "__main__":
    main()
