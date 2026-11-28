/* Modül 04: paket haritası, LCEL kurucusu, middleware kancaları */
(function () {
  const { $, $$, el, svg, sleep, highlight, codeBlock } = window.APP;

  /* ---------------------------------------------------------------- paket haritası */
  function drawPkg() {
    const s = $("#pkg-svg"); s.innerHTML = "";
    const L = [
      { y: 14, h: 52, items: [["langsmith", "gözlem + değerlendirme (her katmanı izler)", "--violet-soft", 880]] },
      { y: 80, h: 52, items: [["langgraph", "çalışma zamanı: state, graf, checkpoint, interrupt", "--amber-soft", 430], ["langchain", "create_agent, middleware, init_chat_model", "--cobalt-soft", 440]] },
      { y: 146, h: 52, items: [["langchain-ollama", "ChatOllama", "--surface-2", 210], ["langchain-openai", "ChatOpenAI", "--surface-2", 210], ["langchain-anthropic", "ChatAnthropic", "--surface-2", 210], ["langchain-community", "yüzlerce entegrasyon", "--surface-2", 230]] },
      { y: 212, h: 52, items: [["langchain-core", "Runnable, mesajlar, prompt, tool, BaseChatModel arayüzleri. Herkes buna bağımlı", "--mint-soft", 880]] },
    ];
    L.forEach((row) => {
      let x = 10;
      row.items.forEach(([n, d, c, w]) => {
        s.append(svg("rect", { x, y: row.y, width: w, height: row.h, rx: 9, fill: `var(${c})`, stroke: "var(--line)" }));
        s.append(svg("text", { x: x + 14, y: row.y + 22, "font-size": 14, "font-weight": 700, class: "mono" }, n));
        s.append(svg("text", { x: x + 14, y: row.y + 40, "font-size": 12, class: "muted" }, d));
        x += w + 10;
      });
    });
    s.append(svg("text", { x: 10, y: 290, "font-size": 12, class: "muted" }, "Yukarıdaki katman alttakini kullanır. Sağlayıcı paketleri (orta sıra) değiştirilebilir. Agent kodun langchain-core arayüzüne yazıldığı için değişmez."));
  }

  /* ---------------------------------------------------------------- LCEL kurucusu */
  const B = {
    prompt: { label: "ChatPromptTemplate", in: ["dict"], out: "messages", color: "--mint-soft",
      code: 'ChatPromptTemplate.from_messages([("system", "Çevirmen ol."), ("human", "{metin}")])',
      run: (x) => [{ role: "system", content: "Çevirmen ol." }, { role: "human", content: x.metin || x.soru || JSON.stringify(x) }] },
    rprompt: { label: "RAG prompt", in: ["dict"], out: "messages", color: "--mint-soft",
      code: 'ChatPromptTemplate.from_template("BAĞLAM:\\n{baglam}\\nSORU: {soru}")',
      run: (x) => [{ role: "human", content: `BAĞLAM:\n${x.baglam}\nSORU: ${x.soru}` }] },
    model: { label: "ChatOllama", in: ["messages", "str"], out: "AIMessage", color: "--cobalt-soft", code: 'ChatOllama(model="qwen3:8b")',
      run: (x) => ({ type: "AIMessage", content: Array.isArray(x) && /BAĞLAM/.test(x[0].content) ? "DC şarjda hedef %80'dir. [sarj-politikasi]" : "The truck is charging at the depot.", usage_metadata: { input_tokens: 31, output_tokens: 9 } }) },
    structured: { label: "with_structured_output", in: ["messages", "str"], out: "Pydantic", color: "--cobalt-soft", code: "llm.with_structured_output(Talep)",
      run: () => ({ type: "Talep", musteri: "Ege Gıda", agirlik_kg: 2400, soguk_zincir: true }) },
    str: { label: "StrOutputParser", in: ["AIMessage"], out: "str", color: "--violet-soft", code: "StrOutputParser()", run: (x) => x.content },
    lambda: { label: "RunnableLambda", in: ["str"], out: "str", color: "--amber-soft", code: "RunnableLambda(lambda s: s.upper())", run: (x) => String(x).toUpperCase() },
    rag: { label: "{baglam, soru}", in: ["str"], out: "dict", color: "--amber-soft", code: '{"baglam": retriever | bicimle, "soru": RunnablePassthrough()}',
      run: (x) => ({ baglam: "[sarj-politikasi] DC hızlı şarjda hedef seviye %80'dir.", soru: x }) },
  };
  const INPUTS = { dict: { metin: "Kamyon depoda şarj oluyor." }, str: "DC şarjda yüzde kaça kadar doldurmalıyım?" };
  const PRESETS = { ceviri: ["prompt", "model", "str"], yapisal: ["prompt", "structured"], rag: ["rag", "rprompt", "model", "str"], hatali: ["prompt", "str", "model"] };
  let chain = PRESETS.ceviri.slice();

  function check() {
    const errs = [];
    for (let i = 1; i < chain.length; i++) {
      const a = B[chain[i - 1]], b = B[chain[i]];
      if (!b.in.includes(a.out)) errs.push({ i, msg: `${a.label} → ${a.out} üretiyor ama ${b.label} ${b.in.join(" / ")} bekliyor` });
    }
    return errs;
  }
  function drawChain(active = -1, done = -1) {
    const s = $("#lc-chain"); s.innerHTML = "";
    s.append(svg("defs", {}, svg("marker", { id: "lc-ah", viewBox: "0 0 10 10", refX: 9, refY: 5, markerWidth: 7, markerHeight: 7, orient: "auto" }, svg("path", { d: "M0 0L10 5L0 10z", class: "arrow" }))));
    const errs = check();
    const w = 150, gap = 46;
    const inType = chain.length ? (B[chain[0]].in.includes("dict") ? "dict" : "str") : "";
    s.append(svg("text", { x: 8, y: 70, "font-size": 11, class: "mono muted" }, "girdi"));
    s.append(svg("text", { x: 8, y: 86, "font-size": 12, class: "mono" }, inType));
    chain.forEach((k, i) => {
      const b = B[k], x = 60 + i * (w + gap), y = 40;
      const bad = errs.some((e) => e.i === i);
      const g = svg("g", { class: "node" + (i === active ? " active" : i <= done ? " done" : ""), style: "cursor:pointer" });
      g.append(svg("rect", { x, y, width: w, height: 60, rx: 10, style: `fill:var(${b.color})${bad ? ";stroke:var(--rose);stroke-width:2.5" : ""}` }));
      g.append(svg("text", { x: x + w / 2, y: y + 26, "text-anchor": "middle", "font-size": 12.5, "font-weight": 650, class: "mono" }, b.label));
      g.append(svg("text", { x: x + w / 2, y: y + 46, "text-anchor": "middle", "font-size": 10.5, class: "muted" }, "tıkla: kaldır"));
      g.addEventListener("click", () => { chain.splice(i, 1); refresh(); });
      s.append(g);
      if (i < chain.length - 1) {
        s.append(svg("line", { x1: x + w + 4, x2: x + w + gap - 6, y1: y + 30, y2: y + 30, class: "edge" + (bad || errs.some((e) => e.i === i + 1) ? "" : ""), "marker-end": "url(#lc-ah)", style: errs.some((e) => e.i === i + 1) ? "stroke:var(--rose)" : "" }));
        s.append(svg("text", { x: x + w + gap / 2, y: y + 22, "text-anchor": "middle", "font-size": 9.5, class: "mono muted" }, "|"));
      }
      s.append(svg("text", { x: x + w / 2, y: y + 82, "text-anchor": "middle", "font-size": 11, class: "mono", fill: "var(--ink-2)" }, `→ ${b.out}`));
    });
    if (!chain.length) s.append(svg("text", { x: 480, y: 80, "text-anchor": "middle", class: "muted" }, "Zincir boş. Yukarıdan blok ekle."));
    const st = $("#lc-status");
    st.className = "chip " + (errs.length ? "bad" : chain.length ? "ok" : "");
    st.textContent = errs.length ? `Tip uyuşmazlığı: ${errs[0].msg}` : chain.length ? "Tipler uyumlu ✓" : "";
    $("#lc-run").disabled = !!errs.length || !chain.length;
  }
  function codeGen() {
    const names = chain.map((k) => B[k].code);
    const inp = chain.length && B[chain[0]].in.includes("dict") ? JSON.stringify(INPUTS.dict, null, 0) : `"${INPUTS.str}"`;
    $("#lc-code").innerHTML = highlight(`zincir = (\n    ${names.join("\n    | ")}\n)\nsonuc = zincir.invoke(${inp})\ntype(zincir)  # RunnableSequence`, "py");
  }
  function refresh() { drawChain(); codeGen(); $("#lc-trace").textContent = "▶ invoke() ile çalıştır"; }
  async function run() {
    if (check().length) return;
    let x = B[chain[0]].in.includes("dict") ? INPUTS.dict : INPUTS.str;
    const lines = [`girdi: ${JSON.stringify(x)}`];
    $("#lc-trace").textContent = lines.join("\n");
    for (let i = 0; i < chain.length; i++) {
      drawChain(i, i - 1); await sleep(650);
      x = B[chain[i]].run(x);
      lines.push(`\n[${i + 1}] ${B[chain[i]].label} → ${B[chain[i]].out}\n${JSON.stringify(x, null, 2)}`);
      $("#lc-trace").innerHTML = highlight(lines.join("\n"), "json");
    }
    drawChain(-1, chain.length);
  }

  /* ---------------------------------------------------------------- middleware */
  const HOOKS = {
    before_agent: { d: "Agent çalışmaya başlamadan bir kez çalışır. Girdi doğrulama, kullanıcı bilgisini state'e yükleme, oturum açma burada yapılır.", b: [], c: '@before_agent\ndef kullanici_yukle(state, runtime):\n    return {"kullanici": db.getir(runtime.context.user_id)}' },
    before_model: { d: "Her LLM çağrısından önce çalışır. Mesajları kırpabilir, özetleyebilir ya da <code>{\"jump_to\": \"end\"}</code> ile döngüyü bitirebilir.", b: ["SummarizationMiddleware", "ModelCallLimitMiddleware", "PIIMiddleware"], c: '@before_model\ndef cok_uzunsa_kirp(state, runtime):\n    if len(state["messages"]) > 50:\n        return {"messages": [RemoveMessage(id=m.id) for m in state["messages"][1:10]]}' },
    wrap_model_call: { d: "Model çağrısının kendisini sarar. Hangi modelin çağrılacağını, hangi araçların görüneceğini değiştirebilir, retry ya da fallback ekleyebilir. <code>@dynamic_prompt</code> da bu kancayı kullanır.", b: ["ModelRetryMiddleware", "ModelFallbackMiddleware", "LLMToolSelectorMiddleware", "@dynamic_prompt"], c: '@wrap_model_call\ndef ucuz_modelle_basla(request, handler):\n    if len(request.messages) < 6:\n        request = request.override(model=kucuk_model)\n    return handler(request)' },
    after_model: { d: "Model cevap verdikten sonra, araçlar çalışmadan önce. İnsan onayı burada devreye girer: riskli tool_call'ları görüp <code>interrupt()</code> ile durur.", b: ["HumanInTheLoopMiddleware"], c: '@after_model(can_jump_to=["end"])\ndef yasakli_arac(state, runtime):\n    son = state["messages"][-1]\n    if any(tc["name"] == "db_sil" for tc in son.tool_calls):\n        return {"jump_to": "end"}' },
    wrap_tool_call: { d: "Her araç çağrısını sarar. Loglama, zaman aşımı, retry, sonucu kısaltma, yetki kontrolü.", b: ["ToolRetryMiddleware", "ToolCallLimitMiddleware", "LLMToolEmulator"], c: '@wrap_tool_call\ndef sure_olc(request, handler):\n    t = time.time()\n    sonuc = handler(request)\n    log(request.tool_call["name"], time.time() - t)\n    return sonuc' },
    after_agent: { d: "Agent bittiğinde bir kez çalışır. Sonucu kaydetme, metrik gönderme, temizlik.", b: [], c: '@after_agent\ndef kaydet(state, runtime):\n    db.konusma_kaydet(state["messages"])' },
  };
  const HP = { before_agent: [235, 30], before_model: [235, 100], wrap_model_call: [235, 160], after_model: [235, 220], wrap_tool_call: [235, 290], after_agent: [235, 368] };
  function drawMW(active) {
    const s = $("#mw-svg"); s.innerHTML = "";
    s.append(svg("defs", {}, svg("marker", { id: "mw-ah", viewBox: "0 0 10 10", refX: 9, refY: 5, markerWidth: 7, markerHeight: 7, orient: "auto" }, svg("path", { d: "M0 0L10 5L0 10z", class: "arrow" }))));
    s.append(svg("rect", { x: 60, y: 76, width: 350, height: 250, rx: 14, fill: "none", stroke: "var(--line)", "stroke-dasharray": "5 5" }));
    s.append(svg("text", { x: 72, y: 94, "font-size": 11, class: "mono muted" }, "döngü: tool_calls bitene kadar"));
    const order = Object.keys(HP);
    for (let i = 0; i < order.length - 1; i++) {
      const [x1, y1] = HP[order[i]], [, y2] = HP[order[i + 1]];
      s.append(svg("line", { x1, x2: x1, y1: y1 + 17, y2: y2 - 19, class: "edge", "marker-end": "url(#mw-ah)" }));
    }
    s.append(svg("path", { d: "M 340 290 C 400 290 400 100 342 100", class: "edge cond", "marker-end": "url(#mw-ah)" }));
    s.append(svg("text", { x: 398, y: 200, "font-size": 10.5, class: "mono muted" }, "tekrar"));
    order.forEach((k) => {
      const [x, y] = HP[k];
      const isWrap = k.startsWith("wrap");
      const g = svg("g", { class: "node" + (active === k ? " active" : ""), style: "cursor:pointer", tabindex: 0, role: "button", "aria-label": k });
      g.append(svg("rect", { x: x - 105, y: y - 17, width: 210, height: 34, rx: isWrap ? 17 : 8 }));
      g.append(svg("text", { x, y: y + 5, "text-anchor": "middle", "font-size": 13, class: "mono", "font-weight": 600 }, k));
      const pick = () => selectHook(k);
      g.addEventListener("click", pick); g.addEventListener("keydown", (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); pick(); } });
      s.append(g);
    });
    s.append(svg("text", { x: 20, y: 165, "font-size": 11, class: "muted", transform: "rotate(-90 20 165)" }, "🧠 LLM"));
    s.append(svg("text", { x: 20, y: 300, "font-size": 11, class: "muted", transform: "rotate(-90 20 300)" }, "🔧 Araç"));
  }
  function selectHook(k) {
    drawMW(k);
    $("#mw-name").textContent = k;
    $("#mw-desc").innerHTML = HOOKS[k].d;
    const b = $("#mw-builtin"); b.innerHTML = "";
    HOOKS[k].b.forEach((n) => b.append(el("span", { class: "chip" }, n)));
    if (!HOOKS[k].b.length) b.append(el("span", { class: "chip" }, "hazır middleware yok, kendi kodun"));
    const c = $("#mw-code"); c.innerHTML = ""; c.append(codeBlock(HOOKS[k].c));
  }

  window.APP.register("langchain", () => {
    drawPkg();
    const pal = $("#lc-palette");
    Object.entries(B).forEach(([k, b]) => pal.append(el("button", { class: "btn sm", type: "button", onclick: () => { chain.push(k); refresh(); } }, `+ ${b.label}`)));
    $$("[data-preset]").forEach((btn) => btn.addEventListener("click", () => { chain = PRESETS[btn.dataset.preset].slice(); refresh(); }));
    $("#lc-clear").addEventListener("click", () => { chain = []; refresh(); });
    $("#lc-run").addEventListener("click", run);
    refresh();
    drawMW(); selectHook("before_model");
    $("#mw-run").addEventListener("click", async () => {
      const seq = ["before_agent", "before_model", "wrap_model_call", "after_model", "wrap_tool_call", "before_model", "wrap_model_call", "after_model", "after_agent"];
      for (const k of seq) { selectHook(k); await sleep(900); }
    });
  });
})();
