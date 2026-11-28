"""
Filo Pilot testleri: LLM OLMADAN, saniyeler içinde, deterministik.

    python proje/filo_asistani/testler.py

İki katman:
  1. Araç (tool) birim testleri: saf Python fonksiyonlarıdır, normal test edilir.
  2. Agent akış testleri: gerçek LLM yerine, önceden yazılmış cevapları sırayla
     döndüren SAHTE bir model kullanırız. Böylece "model gorev_ata'yı çağırınca
     grafik gerçekten duruyor mu?", "onay verilince atama yapılıyor mu?" gibi
     soruları LLM'in keyfine bırakmadan test ederiz.

Gerçek modelin kalitesini ölçmek ayrı bir iştir → LangSmith evaluation (Ders 13).
"""

from __future__ import annotations

import json
import os
import sys
import traceback

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

from langchain.messages import AIMessage  # noqa: E402
from langchain_core.language_models.fake_chat_models import FakeMessagesListChatModel  # noqa: E402
from langgraph.types import Command  # noqa: E402

import veri  # noqa: E402
from agent import agent_olustur  # noqa: E402
from araclar import en_yakin_istasyonlar, filo_ozeti, gorev_ata, prosedur_ara, uygunluk_analizi  # noqa: E402


class SahteModel(FakeMessagesListChatModel):
    """create_agent bind_tools çağırır; sahte model araçları umursamaz, kendisini döndürür."""

    def bind_tools(self, tools, **kwargs):
        return self


def tc(ad, **args):
    return {"name": ad, "args": args, "id": f"call_{ad}_{len(args)}", "type": "tool_call"}


# ------------------------------------------------------------------ 1) araç testleri
def test_filo_ozeti_tum_araclari_listeler():
    veri.sifirla()
    d = json.loads(filo_ozeti.invoke({}))
    assert len(d) == 6 and {"plaka", "menzil_km", "durum"} <= set(d[0])


def test_uygunluk_soguk_zincirde_reefersiz_araci_eler():
    veri.sifirla()
    d = json.loads(uygunluk_analizi.invoke({"siparis_no": "SP-1002"}))  # soğuk zincir
    reefersizler = [a for a in d["adaylar"] if not veri.DB["araclar"][a["plaka"]]["reefer"]]
    assert reefersizler and all("reefer yok" in a["engeller"] for a in reefersizler)
    assert d["adaylar"][0]["plaka"] == "34EV004", d["adaylar"][0]  # reefer + %91 + Pendik'te


def test_uygunluk_dusuk_sarji_yakalar():
    veri.sifirla()
    d = json.loads(uygunluk_analizi.invoke({"siparis_no": "SP-1002"}))
    ev2 = next(a for a in d["adaylar"] if a["plaka"] == "34EV002")
    assert not ev2["uygun"] and any("şarj" in e for e in ev2["engeller"])


def test_istasyon_dolu_olani_sona_koyar():
    veri.sifirla()
    d = json.loads(en_yakin_istasyonlar.invoke({"plaka": "34EV002", "adet": 7}))
    assert d["istasyonlar"][-1]["bos_soket"] == 0


def test_gorev_ata_durumlari_gunceller_ve_tekrari_engeller():
    veri.sifirla()
    assert "atandı" in gorev_ata.invoke({"plaka": "34EV004", "siparis_no": "SP-1002"})
    assert veri.DB["araclar"]["34EV004"]["durum"] == "gorevde"
    assert "atanamaz" in gorev_ata.invoke({"plaka": "34EV004", "siparis_no": "SP-1001"})


def test_prosedur_arama():
    assert "reefer" in prosedur_ara.invoke({"sorgu": "soğuk zincir kuralı"}).lower()


# ------------------------------------------------------------------ 2) agent akış testleri
def _agent(cevaplar, **kw):
    return agent_olustur(model=SahteModel(responses=cevaplar), **kw)


def test_agent_okuma_araci_cagirip_cevap_verir():
    veri.sifirla()
    a = _agent([AIMessage("", tool_calls=[tc("filo_ozeti")]), AIMessage("6 araç var.")])
    r = a.invoke({"messages": [("human", "durum?")]}, {"configurable": {"thread_id": "t1"}})
    turler = [m.__class__.__name__ for m in r["messages"]]
    assert turler == ["HumanMessage", "AIMessage", "ToolMessage", "AIMessage"], turler
    assert r["messages"][-1].content == "6 araç var."


def test_riskli_arac_onay_bekler_ve_onayla_calisir():
    veri.sifirla()
    a = _agent([AIMessage("", tool_calls=[tc("gorev_ata", plaka="34EV004", siparis_no="SP-1002")]), AIMessage("Atandı.")])
    cfg = {"configurable": {"thread_id": "t2"}}
    r = a.invoke({"messages": [("human", "ata")]}, cfg)
    assert "__interrupt__" in r, "gorev_ata onay istemeliydi"
    assert veri.DB["siparisler"]["SP-1002"]["durum"] == "bekliyor", "onaydan önce atama YAPILMAMALI"
    a.invoke(Command(resume={"decisions": [{"type": "approve"}]}), cfg)
    assert veri.DB["siparisler"]["SP-1002"]["atanan"] == "34EV004"


def test_reddedilen_islem_uygulanmaz():
    veri.sifirla()
    a = _agent([AIMessage("", tool_calls=[tc("gorev_ata", plaka="34EV001", siparis_no="SP-1001")]), AIMessage("Tamam, iptal.")])
    cfg = {"configurable": {"thread_id": "t3"}}
    a.invoke({"messages": [("human", "ata")]}, cfg)
    r = a.invoke(Command(resume={"decisions": [{"type": "reject", "message": "Bu sürücü izinli"}]}), cfg)
    assert veri.DB["siparisler"]["SP-1001"]["durum"] == "bekliyor"
    assert any("izinli" in str(m.content) for m in r["messages"])


def test_duzenlenen_arguman_uygulanir():
    veri.sifirla()
    a = _agent([AIMessage("", tool_calls=[tc("gorev_ata", plaka="34EV001", siparis_no="SP-1005")]), AIMessage("ok")])
    cfg = {"configurable": {"thread_id": "t4"}}
    a.invoke({"messages": [("human", "ata")]}, cfg)
    a.invoke(Command(resume={"decisions": [{"type": "edit", "edited_action": {
        "name": "gorev_ata", "args": {"plaka": "34EV005", "siparis_no": "SP-1005"}}}]}), cfg)
    assert veri.DB["siparisler"]["SP-1005"]["atanan"] == "34EV005"


def test_tercih_storea_yazilir_ve_prompta_girer():
    veri.sifirla()
    yakalanan = {}

    class PromptYakalayan(SahteModel):
        def _generate(self, messages, *a, **k):
            yakalanan.setdefault("promptlar", []).append(messages[0].content)
            return super()._generate(messages, *a, **k)

    a = agent_olustur(model=PromptYakalayan(responses=[
        AIMessage("", tool_calls=[tc("tercih_kaydet", tercih="MCS istasyonlarını önerme")]),
        AIMessage("Kaydettim."),
        AIMessage("Tamam."),
    ]))
    a.invoke({"messages": [("human", "hatırla")]}, {"configurable": {"thread_id": "t5"}})
    a.invoke({"messages": [("human", "selam")]}, {"configurable": {"thread_id": "t6"}})  # FARKLI thread
    assert "MCS istasyonlarını önerme" in yakalanan["promptlar"][-1], "tercih thread'ler arası taşınmalı"


# ------------------------------------------------------------------ koşucu
if __name__ == "__main__":
    try:
        sys.stdout.reconfigure(encoding="utf-8")
    except Exception:
        pass
    testler = [(k, v) for k, v in dict(globals()).items() if k.startswith("test_") and callable(v)]
    basarisiz = 0
    for ad, fn in testler:
        try:
            fn()
            print(f"  \033[92m✓\033[0m {ad}")
        except Exception:
            basarisiz += 1
            print(f"  \033[91m✗ {ad}\033[0m")
            traceback.print_exc()
    print(f"\n{len(testler) - basarisiz}/{len(testler)} test geçti")
    sys.exit(1 if basarisiz else 0)
