/* Modül 10 framework karşılaştırma + Modül 11 proje */
(function () {
  const { $, el, svg, codeBlock, tabs, store } = window.APP;

  const AX = ["Düşük seviye kontrol", "Başlama kolaylığı", "Multi-agent", "Kalıcılık ve insan onayı", "Gözlemlenebilirlik", "Model bağımsızlığı"];
  const FW = [
    { k: "langgraph", ad: "LangGraph + LangChain", dil: "Python, TS", s: [5, 2.5, 5, 5, 5, 5], c: "--amber",
      ozet: "Düşük seviyeli graf çalışma zamanı ve create_agent kısayolu. Dayanıklı yürütme, checkpoint, interrupt, streaming. LangSmith ile birinci sınıf izleme.",
      ne: "Uzun süren, durumlu, onay gerektiren üretim agent'ları. Akışı tam kontrol etmek istediğinde.",
      code: `from langchain.agents import create_agent
from langchain.tools import tool

@tool
def menzil(plaka: str) -> str:
    """Aracın kalan menzilini km olarak döndürür."""
    return "38 km"

agent = create_agent("ollama:qwen3:8b", [menzil], system_prompt="Filo asistanısın.")
sonuc = agent.invoke({"messages": [("user", "34EV002 kaç km gider?")]})
print(sonuc["messages"][-1].content)` },
    { k: "crewai", ad: "CrewAI", dil: "Python", s: [2.5, 5, 4, 3, 3.5, 4], c: "--rose",
      ozet: "Rol tabanlı ekipler: her agent'ın role, goal, backstory alanları var. Task'lar sıralı ya da hiyerarşik çalışır. Olay güdümlü akışlar için Flows.",
      ne: "Hızlı prototip, \"araştırmacı + yazar + editör\" gibi rol odaklı içerik üretimi.",
      code: `from crewai import Agent, Task, Crew
from crewai.tools import tool

@tool("menzil")
def menzil(plaka: str) -> str:
    """Aracın kalan menzilini km olarak döndürür."""
    return "38 km"

dispecer = Agent(role="Filo dispeçeri", goal="Menzili doğru raporla",
                 backstory="10 yıllık lojistik deneyimi", tools=[menzil], llm="ollama/qwen3:8b")
gorev = Task(description="34EV002 kaç km gider?", expected_output="Tek cümle", agent=dispecer)
print(Crew(agents=[dispecer], tasks=[gorev]).kickoff())` },
    { k: "openai", ad: "OpenAI Agents SDK", dil: "Python, TS", s: [3, 4.5, 4, 3, 4, 3], c: "--mint",
      ozet: "Az sayıda temel kavram: Agent, Runner, handoff, guardrail, session. Yerleşik tracing. OpenAI modelleri için optimize, başka modeller LiteLLM üzerinden.",
      ne: "OpenAI ekosisteminde hızlı, sade agent'lar ve devretmeli (handoff) müşteri hizmetleri akışları.",
      code: `from agents import Agent, Runner, function_tool

@function_tool
def menzil(plaka: str) -> str:
    """Aracın kalan menzilini km olarak döndürür."""
    return "38 km"

agent = Agent(name="Filo asistanı", instructions="Filo asistanısın.", tools=[menzil])
sonuc = Runner.run_sync(agent, "34EV002 kaç km gider?")
print(sonuc.final_output)` },
    { k: "claude", ad: "Claude Agent SDK", dil: "Python, TS", s: [3, 4, 3.5, 3.5, 3, 1.5], c: "--cobalt",
      ozet: "Claude Code'un altındaki agent altyapısı. Dosya, terminal ve web araçları hazır geliyor. MCP, hook, subagent ve izin sistemi var.",
      ne: "Kod tabanı, dosyalar ve terminal üzerinde otonom çalışan agent'lar (kodlama, araştırma, operasyon). Claude modelleriyle.",
      code: `from claude_agent_sdk import tool, create_sdk_mcp_server, ClaudeAgentOptions, ClaudeSDKClient

@tool("menzil", "Aracın kalan menzilini km olarak döndürür", {"plaka": str})
async def menzil(args):
    return {"content": [{"type": "text", "text": "38 km"}]}

filo = create_sdk_mcp_server(name="filo", version="1.0.0", tools=[menzil])
opts = ClaudeAgentOptions(mcp_servers={"filo": filo}, allowed_tools=["mcp__filo__menzil"],
                          system_prompt="Filo asistanısın.")
async with ClaudeSDKClient(options=opts) as client:
    await client.query("34EV002 kaç km gider?")
    async for mesaj in client.receive_response():
        print(mesaj)` },
    { k: "msaf", ad: "Microsoft Agent Framework", dil: "Python, .NET", s: [4, 3, 4.5, 4, 4, 4], c: "--violet",
      ozet: "AutoGen ve Semantic Kernel'in halefi. 2026'da 1.0 oldu. Agent'lar, graf tabanlı workflow'lar ve OpenTelemetry ile izleme. Azure AI Foundry ile güçlü entegrasyon.",
      ne: ".NET ya da Azure ağırlıklı kurumsal ekipler, çok agent'lı iş akışları.",
      code: `from agent_framework import Agent
from agent_framework.openai import OpenAIChatClient

def menzil(plaka: str) -> str:
    """Aracın kalan menzilini km olarak döndürür."""
    return "38 km"

agent = Agent(client=OpenAIChatClient(), instructions="Filo asistanısın.", tools=[menzil])
sonuc = await agent.run("34EV002 kaç km gider?")
print(sonuc.text)` },
    { k: "pydantic", ad: "PydanticAI", dil: "Python", s: [3.5, 4.5, 3, 3, 4, 5], c: "--ink-2",
      ozet: "Tip güvenli, FastAPI hissi veren tasarım. Dependency injection, doğrulanmış yapısal çıktı, Logfire ile izleme. Graf için pydantic-graph.",
      ne: "Tip güvenliğine önem veren Python ekipleri, yapısal veri çıkarma ağırlıklı agent'lar.",
      code: `from pydantic_ai import Agent

agent = Agent("anthropic:claude-sonnet-5-5", instructions="Filo asistanısın.")

@agent.tool_plain
def menzil(plaka: str) -> str:
    """Aracın kalan menzilini km olarak döndürür."""
    return "38 km"

print(agent.run_sync("34EV002 kaç km gider?").output)` },
    { k: "llamaindex", ad: "LlamaIndex", dil: "Python, TS", s: [3.5, 3.5, 3.5, 3, 3.5, 5], c: "--mint",
      ozet: "Veri ve RAG öncelikli: yükleyiciler, indeksler, sorgu motorları. Agent'lar için olay güdümlü Workflows ve AgentWorkflow.",
      ne: "Belge yoğun uygulamalar, gelişmiş RAG (çok kaynaklı, tablo/PDF ayrıştırma).",
      code: `from llama_index.core.agent.workflow import FunctionAgent
from llama_index.llms.ollama import Ollama

def menzil(plaka: str) -> str:
    """Aracın kalan menzilini km olarak döndürür."""
    return "38 km"

agent = FunctionAgent(tools=[menzil], llm=Ollama(model="qwen3:8b"), system_prompt="Filo asistanısın.")
cevap = await agent.run("34EV002 kaç km gider?")
print(cevap)` },
    { k: "adk", ad: "Google ADK", dil: "Python, Java, Go", s: [3.5, 4, 4.5, 3.5, 3.5, 3.5], c: "--amber",
      ozet: "Kod öncelikli agent geliştirme kiti. Hiyerarşik multi-agent, sıralı/paralel/döngü agent'ları, adk web arayüzü, Vertex AI Agent Engine'e dağıtım.",
      ne: "Google Cloud ve Gemini kullanan ekipler, hiyerarşik multi-agent sistemler.",
      code: `from google.adk.agents import Agent

def menzil(plaka: str) -> dict:
    """Aracın kalan menzilini km olarak döndürür."""
    return {"menzil_km": 38}

root_agent = Agent(name="filo_asistani", model="gemini-2.5-flash",
                   instruction="Filo asistanısın.", tools=[menzil])
# terminalde:  adk run .   ya da   adk web` },
    { k: "smol", ad: "smolagents", dil: "Python", s: [2, 5, 2.5, 1.5, 2.5, 4.5], c: "--rose",
      ozet: "Hugging Face'in minimal kütüphanesi. CodeAgent, eylemlerini JSON yerine Python kodu olarak yazar ve sandbox'ta çalıştırır.",
      ne: "Öğrenme, araştırma, kod yazarak problem çözen agent denemeleri.",
      code: `from smolagents import CodeAgent, LiteLLMModel, tool

@tool
def menzil(plaka: str) -> str:
    """Aracın kalan menzilini km olarak döndürür.
    Args:
        plaka: araç plakası
    """
    return "38 km"

agent = CodeAgent(tools=[menzil], model=LiteLLMModel(model_id="ollama_chat/qwen3:8b"))
agent.run("34EV002 kaç km gider?")` },
  ];
  let picks = ["langgraph", "crewai", "openai"];

  function drawRadar() {
    const s = $("#rd-svg"); s.innerHTML = "";
    const cx = 220, cy = 195, R = 140, n = AX.length;
    const pt = (i, v) => { const a = -Math.PI / 2 + (i / n) * Math.PI * 2; return [cx + Math.cos(a) * R * (v / 5), cy + Math.sin(a) * R * (v / 5)]; };
    [1, 2, 3, 4, 5].forEach((v) => s.append(svg("polygon", { points: AX.map((_, i) => pt(i, v).join(",")).join(" "), fill: "none", stroke: "var(--line)" })));
    AX.forEach((a, i) => {
      const [x, y] = pt(i, 5); s.append(svg("line", { x1: cx, y1: cy, x2: x, y2: y, stroke: "var(--line)" }));
      const [lx, ly] = pt(i, 6.1);
      s.append(svg("text", { x: lx, y: ly + 4, "text-anchor": Math.abs(lx - cx) < 10 ? "middle" : lx > cx ? "start" : "end", "font-size": 11.5, fill: "var(--ink-2)" }, a));
    });
    picks.forEach((k) => {
      const f = FW.find((x) => x.k === k);
      s.append(svg("polygon", { points: f.s.map((v, i) => pt(i, v).join(",")).join(" "), fill: `var(${f.c})`, "fill-opacity": 0.14, stroke: `var(${f.c})`, "stroke-width": 2.2 }));
      f.s.forEach((v, i) => { const [x, y] = pt(i, v); s.append(svg("circle", { cx: x, cy: y, r: 3.5, fill: `var(${f.c})` })); });
    });
    const pk = $("#rd-picks"); pk.innerHTML = "";
    FW.forEach((f) => {
      const on = picks.includes(f.k);
      pk.append(el("button", { type: "button", class: "btn sm" + (on ? " primary" : ""), style: on ? `background:var(${f.c});border-color:var(${f.c})` : "", onclick: () => {
        if (on) picks = picks.filter((x) => x !== f.k); else { picks.push(f.k); if (picks.length > 3) picks.shift(); }
        drawRadar();
      } }, f.ad));
    });
    const d = $("#rd-desc"); d.innerHTML = "";
    picks.forEach((k) => { const f = FW.find((x) => x.k === k); d.append(el("div", { class: "card", style: `border-left:3px solid var(${f.c})` }, el("h4", {}, f.ad), el("p", {}, f.ozet), el("p", {}, el("b", {}, "En iyi olduğu yer: "), f.ne))); });
  }

  const WQ = [
    { q: "Agent'ın ana işi ne?", o: [["Çok adımlı iş akışı, onay, uzun süren süreçler", { langgraph: 3, msaf: 2, adk: 1 }], ["Belgeler üzerinde soru-cevap (RAG)", { llamaindex: 3, langgraph: 1, pydantic: 1 }], ["Rol tabanlı ekip, hızlı prototip", { crewai: 3, openai: 1, adk: 1 }], ["Kod, dosya ve terminal üzerinde otonom iş", { claude: 3, smol: 1 }]] },
    { q: "Model tarafında durum?", o: [["Yerel model (Ollama) şart", { langgraph: 2, llamaindex: 1, smol: 1, crewai: 1, pydantic: 1 }], ["Tek bir bulut sağlayıcıya bağlıyım", { openai: 1, claude: 1, adk: 1 }], ["Sağlayıcıyı değiştirebilmek istiyorum", { langgraph: 2, pydantic: 2, llamaindex: 1 }]] },
    { q: "Ekibin ana dili?", o: [["Python", {}], ["TypeScript", { langgraph: 1, openai: 1, claude: 1, llamaindex: 1 }], [".NET / C#", { msaf: 4 }]] },
    { q: "Üretimde kalıcılık, insan onayı ve izleme ne kadar kritik?", o: [["Çok kritik", { langgraph: 3, msaf: 2 }], ["Orta", { openai: 1, adk: 1, pydantic: 1 }], ["Şimdilik deneme yapıyorum", { crewai: 2, smol: 2, openai: 1 }]] },
  ];
  const wa = {};
  function drawWizard() {
    const box = $("#wz-qs"); box.innerHTML = "";
    WQ.forEach((q, qi) => {
      const g = el("div", { class: "q" }, el("p", {}, `${qi + 1}. ${q.q}`));
      const opts = el("div", { class: "opts" });
      q.o.forEach(([t], oi) => opts.append(el("button", { type: "button", class: wa[qi] === oi ? "right" : "", onclick: () => { wa[qi] = oi; drawWizard(); } }, t)));
      g.append(opts); box.append(g);
    });
    const sc = Object.fromEntries(FW.map((f) => [f.k, 0]));
    Object.entries(wa).forEach(([qi, oi]) => Object.entries(WQ[qi].o[oi][1]).forEach(([k, v]) => (sc[k] += v)));
    const out = $("#wz-out"); out.innerHTML = "";
    const n = Object.keys(wa).length;
    if (!n) { out.append(el("div", { class: "callout" }, "Soruları cevapladıkça öneri burada belirecek.")); return; }
    const rank = Object.entries(sc).sort((a, b) => b[1] - a[1]).filter(([, v]) => v > 0).slice(0, 3);
    out.append(el("span", { class: "k", style: "font-family:var(--font-mono);font-size:.72rem;color:var(--ink-3)" }, `${n}/4 SORU · ÖNERİ`));
    rank.forEach(([k, v], i) => { const f = FW.find((x) => x.k === k); out.append(el("div", { class: "card", style: i === 0 ? `border-color:var(${f.c});border-width:2px` : "" }, el("span", { class: "k" }, i === 0 ? "ilk tercih" : `alternatif · ${v} puan`), el("h4", {}, f.ad), el("p", {}, f.ne))); });
    out.append(el("p", { style: "font-size:.85rem;color:var(--ink-3)" }, "Hangisini seçersen seç, Modül 03'teki döngüyü anladıysan diğerlerine geçiş birkaç gün sürer."));
  }

  function drawTable() {
    const t = $("#fw-table"); t.innerHTML = "";
    t.append(el("thead", {}, el("tr", {}, el("th", {}, "framework"), el("th", {}, "dil"), el("th", {}, "temel soyutlama"), el("th", {}, "en iyi olduğu yer"))));
    const ab = { langgraph: "StateGraph, node, edge, checkpointer", crewai: "Agent(role, goal), Task, Crew, Flow", openai: "Agent, Runner, handoff, guardrail", claude: "query / ClaudeSDKClient, MCP, hook, subagent", msaf: "Agent, Workflow (graf), executor", pydantic: "Agent[Deps, Output], tool, RunContext", llamaindex: "Index, QueryEngine, Workflow, FunctionAgent", adk: "Agent, Sequential/Parallel/LoopAgent", smol: "CodeAgent, ToolCallingAgent" };
    const tb = el("tbody"); FW.forEach((f) => tb.append(el("tr", {}, el("td", {}, f.ad), el("td", {}, f.dil), el("td", {}, ab[f.k]), el("td", {}, f.ne)))); t.append(tb);
  }

  window.APP.register("frameworkler", () => {
    drawWizard(); drawRadar(); drawTable();
    const host = $("#fw-code"); const body = el("div", { style: "padding:14px" }); host.append(body);
    tabs(host, FW.map((f) => ({ label: f.ad, f })), (it) => { body.innerHTML = ""; body.append(codeBlock(it.f.code)); body.append(el("p", { style: "margin-top:10px;font-size:.88rem;color:var(--ink-2)" }, it.f.ozet)); });
  });

  /* ================================================================ proje */
  function drawArch() {
    const s = $("#arch-svg"); s.innerHTML = "";
    s.append(svg("defs", {}, svg("marker", { id: "ar-a", viewBox: "0 0 10 10", refX: 9, refY: 5, markerWidth: 7, markerHeight: 7, orient: "auto" }, svg("path", { d: "M0 0L10 5L0 10z", class: "arrow" }))));
    const box = (x, y, w, h, t, sub, fill, mod) => {
      s.append(svg("rect", { x, y, width: w, height: h, rx: 10, fill: `var(${fill})`, stroke: "var(--line)" }));
      s.append(svg("text", { x: x + 12, y: y + 22, "font-size": 13.5, "font-weight": 650 }, t));
      sub.forEach((l, i) => s.append(svg("text", { x: x + 12, y: y + 41 + i * 16, "font-size": 11.5, class: "muted mono" }, l)));
      if (mod) s.append(svg("text", { x: x + w - 10, y: y + 20, "text-anchor": "end", "font-size": 10, class: "mono", fill: "var(--cobalt)" }, mod));
    };
    const ar = (d) => s.append(svg("path", { d, class: "edge", "marker-end": "url(#ar-a)" }));
    box(20, 150, 150, 80, "cli.py", ["stream_mode=updates", "onay / düzenle / ret"], "--surface-2", "M05");
    s.append(svg("rect", { x: 210, y: 20, width: 420, height: 360, rx: 14, fill: "none", stroke: "var(--cobalt)", "stroke-dasharray": "6 5" }));
    s.append(svg("text", { x: 224, y: 42, "font-size": 12, class: "mono", fill: "var(--cobalt)" }, "create_agent(...) → CompiledStateGraph"));
    box(230, 56, 380, 100, "Middleware", ["@dynamic_prompt   saat + Store'daki tercihler", "ModelCallLimit    run_limit=12", "Summarization     40 mesajda özetle", "HumanInTheLoop    gorev_ata, sarj_rezervasyonu"], "--mint-soft", "M04 M06");
    box(230, 172, 180, 64, "model", ["qwen3:8b · init_chat_model"], "--cobalt-soft", "M01");
    box(430, 172, 180, 64, "tools (ToolNode)", ["9 araç"], "--amber-soft", "M02");
    ar("M410 204 L428 204"); s.append(svg("path", { d: "M520 238 C 520 262 320 262 320 240", class: "edge cond", "marker-end": "url(#ar-a)" }));
    box(230, 276, 180, 90, "InMemorySaver", ["thread_id başına", "konuşma hafızası", "→ Postgres'e geç"], "--violet-soft", "M06");
    box(430, 276, 180, 90, "InMemoryStore", ["('tercihler',)", "thread'ler arası", "uzun süreli hafıza"], "--violet-soft", "M06");
    ar("M170 190 L208 190");
    box(670, 40, 210, 160, "araclar.py", ["OKUMA", " filo_ozeti  arac_detay", " siparisleri_listele", " uygunluk_analizi", " en_yakin_istasyonlar", " prosedur_ara  tercih_kaydet", "YAZMA (onaylı)", " gorev_ata  sarj_rezervasyonu"], "--amber-soft", "M02");
    ar("M612 204 L668 150");
    box(670, 230, 210, 70, "veri.py", ["araçlar · istasyonlar · siparişler", "haversine · enerji modeli"], "--surface-2");
    ar("M775 202 L775 228");
    box(670, 316, 210, 64, "LangSmith", [".env → LANGSMITH_TRACING", "her adım trace'lenir"], "--violet-soft", "M09");
    s.append(svg("path", { d: "M632 340 L668 348", class: "edge cond" }));
  }

  const DEMO = window.FILO_DEMO || [];
  const EX = [
    ["kolay", "araclar.py'ye bakim_durumu(plaka) aracı ekle. Son bakımdan bu yana geçen km'yi döndürsün. Agent'a \"hangi araç bakıma girmeli?\" diye sor."],
    ["kolay", "SISTEM prompt'una \"cevapları markdown tablo ver\" kuralını ekle. Aynı soruyu öncesi ve sonrası için karşılaştır."],
    ["orta", "Gün sonu raporu için with_structured_output ile bir GunRaporu Pydantic şeması yaz: atanan sipariş sayısı, toplam kWh, kritik araçlar."],
    ["orta", "testler.py'ye bir test ekle: sarj_rezervasyonu reddedilince istasyonun boş soket sayısı değişmemeli."],
    ["orta", "13_langsmith.py'deki değerlendirme desenini Filo Pilot'a uygula: 8 soruluk veri kümesi + doğru araç değerlendiricisi."],
    ["zor", "InMemorySaver yerine SqliteSaver kullan (pip install langgraph-checkpoint-sqlite). CLI'ı kapatıp açınca konuşma devam etsin."],
    ["zor", "Bir supervisor ekle: atama_uzmani ve sarj_uzmani iki ayrı create_agent olsun. Ders 12'deki deseni kullan."],
    ["zor", "veri.py'yi gerçek bir API'ye bağla (ör. kendi EVRP çözücünün REST servisi). Agent kodu değişmeden çalışmalı."],
  ];
  const PROD = ["Kalıcı checkpointer (PostgresSaver)", "Kullanıcı kimliği ve yetki: hangi dispeçer hangi aracı atayabilir", "Araçlarda zaman aşımı ve ToolRetryMiddleware", "Model fallback: yerel model çökerse bulut modeli", "LangSmith tracing ve maliyet/gecikme panosu", "En az 30 örneklik değerlendirme veri kümesi, her prompt değişikliğinde koşulsun", "PII maskeleme (sürücü telefonu, müşteri adresi)", "Prompt ve araç açıklamalarını sürümle", "API olarak sun: FastAPI ya da LangGraph Platform", "İnsan onayı için gerçek UI (Slack, web paneli)"];
  function drawLists() {
    const st = store.get(); st.prod = st.prod || {}; st.ex = st.ex || {};
    const exl = $("#ex-list"); exl.innerHTML = "";
    EX.forEach(([lv, t], i) => exl.append(el("label", { style: "display:grid;grid-template-columns:auto auto 1fr;gap:8px;align-items:start;font-size:.9rem;color:var(--ink-2)" },
      el("input", { type: "checkbox", id: `ex-${i}`, checked: st.ex[i] ? "" : null, onchange: (e) => { const s = store.get(); s.ex = s.ex || {}; s.ex[i] = e.target.checked; store.set(s); } }),
      el("span", { class: "chip " + (lv === "kolay" ? "ok" : lv === "zor" ? "bad" : "on") }, lv), el("span", {}, t))));
    const pl = $("#prod-list"); pl.innerHTML = "";
    const count = () => { const s = store.get(); $("#prod-count").textContent = `${Object.values(s.prod || {}).filter(Boolean).length} / ${PROD.length}`; };
    PROD.forEach((t, i) => pl.append(el("label", { style: "display:flex;gap:8px;align-items:start;font-size:.9rem;color:var(--ink-2)" },
      el("input", { type: "checkbox", id: `prod-${i}`, checked: st.prod[i] ? "" : null, onchange: (e) => { const s = store.get(); s.prod = s.prod || {}; s.prod[i] = e.target.checked; store.set(s); count(); } }), t)));
    count();
  }
  function drawDemo() {
    const box = $("#demo-log"); box.innerHTML = "";
    if (!DEMO.length) {
      box.append(el("div", { class: "callout amber" }, el("b", {}, "Kendi makinende çalıştır. "),
        "Senaryo 5 adım: filo durumu → bekleyen siparişler → SP-1002 için uygun aracı bul ve ata (onay istenir) → \"MCS önermeyin\" tercihini hatırla → 34EV002 için şarj istasyonu öner ve rezerve et. qwen3:8b CPU'da çalışırken bu senaryo 15 dakikayı geçebiliyor, GPU'da birkaç dakika sürer."));
      box.append(codeBlock("python proje/filo_asistani/cli.py --demo", { lang: "bash" }));
      return;
    }
    DEMO.forEach(([r, t]) => {
      const role = r === "tool_call" ? "ai" : r === "onay" ? "tool" : r;
      const d = el("div", { class: `msg ${role}` }, el("span", { class: "role" }, r === "human" ? "dispeçer" : r === "ai" ? "filo pilot" : r === "tool_call" ? "araç çağrısı" : r === "onay" ? "⏸ onay" : "araç sonucu"));
      d.append(r === "tool_call" ? el("span", { class: "tc" }, t) : el("div", { style: "white-space:pre-wrap" }, t));
      box.append(d);
    });
  }
  window.APP.register("proje", () => { drawArch(); drawLists(); drawDemo(); });
})();
