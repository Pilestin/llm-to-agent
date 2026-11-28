/* Modül 05–06: genel grafik çizici, LangGraph çalıştırıcı, reducer, checkpoint, HITL */
(function () {
  const { $, $$, el, svg, sleep, highlight, codeBlock, reduced } = window.APP;

  /* ================================================================ genel çizici */
  function boxEdge(n, tx, ty) {
    const w = (n.w || 120) / 2 + 3, h = (n.h || 40) / 2 + 3;
    const dx = tx - n.x, dy = ty - n.y;
    if (!dx && !dy) return [n.x, n.y];
    const s = Math.min(w / Math.abs(dx || 1e-9), h / Math.abs(dy || 1e-9));
    return [n.x + dx * s, n.y + dy * s];
  }
  function drawGraph(s, def, st = {}) {
    s.innerHTML = "";
    const id = s.id;
    s.append(svg("defs", {},
      svg("marker", { id: id + "-a", viewBox: "0 0 10 10", refX: 9, refY: 5, markerWidth: 7, markerHeight: 7, orient: "auto" }, svg("path", { d: "M0 0L10 5L0 10z", class: "arrow" })),
      svg("marker", { id: id + "-h", viewBox: "0 0 10 10", refX: 9, refY: 5, markerWidth: 7, markerHeight: 7, orient: "auto" }, svg("path", { d: "M0 0L10 5L0 10z", fill: "var(--amber)" }))));
    const N = def.nodes;
    const hot = new Set((st.hot || []).map((e) => e.join(">")));
    const paths = [];
    def.edges.forEach((e) => {
      const a = N[e.from], b = N[e.to];
      const bend = e.bend || 0;
      const mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2;
      const len = Math.hypot(b.x - a.x, b.y - a.y) || 1;
      const cx = mx + (-(b.y - a.y) / len) * bend, cy = my + ((b.x - a.x) / len) * bend;
      const [x1, y1] = boxEdge(a, bend ? cx : b.x, bend ? cy : b.y);
      const [x2, y2] = boxEdge(b, bend ? cx : a.x, bend ? cy : a.y);
      const d = bend ? `M${x1} ${y1} Q${cx} ${cy} ${x2} ${y2}` : `M${x1} ${y1} L${x2} ${y2}`;
      const isHot = hot.has(e.from + ">" + e.to);
      const p = svg("path", { d, class: "edge" + (e.cond ? " cond" : "") + (isHot ? " hot" : ""), "marker-end": `url(#${id}-${isHot ? "h" : "a"})` });
      s.append(p);
      if (isHot) paths.push(p);
      if (e.label) {
        const lx = bend ? (x1 + 2 * cx + x2) / 4 : (x1 + x2) / 2, ly = bend ? (y1 + 2 * cy + y2) / 4 : (y1 + y2) / 2;
        s.append(svg("text", { x: lx + (e.lx || 6), y: ly + (e.ly || -4), "font-size": 10.5, class: "mono muted" }, e.label));
      }
    });
    Object.entries(N).forEach(([k, n]) => {
      const term = k === "__start__" || k === "__end__";
      const cls = "node" + ((st.active || []).includes(k) ? " active" : "") + ((st.done || []).includes(k) ? " done" : "") + (term ? " term" : "");
      const g = svg("g", { class: cls });
      const w = n.w || (term ? 92 : 120), h = n.h || (term ? 30 : 42);
      g.append(svg("rect", { x: n.x - w / 2, y: n.y - h / 2, width: w, height: h, rx: term ? h / 2 : 10, style: n.fill ? `fill:var(${n.fill})` : null }));
      g.append(svg("text", { x: n.x, y: n.y + (n.sub ? -1 : 4.5), "text-anchor": "middle", "font-size": term ? 11 : 13, "font-weight": 600, class: term || n.mono ? "mono" : "" }, n.label || k));
      if (n.sub) g.append(svg("text", { x: n.x, y: n.y + 14, "text-anchor": "middle", "font-size": 10, class: "muted mono" }, n.sub));
      if (n.badge) { g.append(svg("circle", { cx: n.x + w / 2 - 2, cy: n.y - h / 2 + 2, r: 11, fill: "var(--violet)" })); g.append(svg("text", { x: n.x + w / 2 - 2, y: n.y - h / 2 + 6, "text-anchor": "middle", "font-size": 10, fill: "#fff", "font-weight": 700 }, n.badge)); }
      s.append(g);
    });
    if (!reduced()) paths.forEach((p) => {
      const L = p.getTotalLength(); const dot = svg("circle", { r: 5, class: "pulse" }); s.append(dot);
      const t0 = performance.now();
      const tick = (t) => { const k = Math.min(1, (t - t0) / 550); const pt = p.getPointAtLength(L * k); dot.setAttribute("cx", pt.x); dot.setAttribute("cy", pt.y); if (k < 1) requestAnimationFrame(tick); else dot.remove(); };
      requestAnimationFrame(tick);
    });
  }
  window.APP.drawGraph = drawGraph;

  /* ================================================================ çalıştırıcı preset'leri */
  const AI = (c, tc) => ({ type: "ai", content: c, ...(tc ? { tool_calls: tc } : {}) });
  const HUMAN = (c) => ({ type: "human", content: c });
  const TOOL = (n, c) => ({ type: "tool", name: n, content: c });
  const P = {
    react: {
      def: { nodes: { __start__: { x: 230, y: 30 }, agent: { x: 230, y: 140, sub: "llm.invoke", fill: "--cobalt-soft" }, tools: { x: 90, y: 280, sub: "ToolNode", fill: "--amber-soft" }, __end__: { x: 370, y: 280 } },
        edges: [{ from: "__start__", to: "agent" }, { from: "agent", to: "tools", cond: 1, label: "tool_calls", bend: -30 }, { from: "tools", to: "agent", bend: -30 }, { from: "agent", to: "__end__", cond: 1, label: "yok" }] },
      init: { messages: [HUMAN("34ABC07 Gebze'de, 300 kW+ şarj bul ve rezerve et")] },
      steps: [
        { n: "agent", from: "__start__", upd: { messages: [AI("", [{ name: "istasyon_ara", args: { konum: "Gebze", min_guc_kw: 300 } }])] }, note: "agent düğümü LLM'i çağırdı. Dönen AIMessage'da tool_calls var. add_messages reducer'ı onu listeye ekledi." },
        { n: "tools", from: "agent", upd: { messages: [TOOL("istasyon_ara", "[{Gebze OSB, bos:0}, {Tuzla Hub, bos:2}]")] }, note: "tools_condition son mesaja baktı, tool_calls var → 'tools'. ToolNode aracı çalıştırıp ToolMessage ekledi." },
        { n: "agent", from: "tools", upd: { messages: [AI("", [{ name: "rezervasyon_yap", args: { istasyon_adi: "Tuzla Hub DC", plaka: "34ABC07" } }])] }, note: "Sabit kenar tools → agent. Model dolu istasyonu gördü ve Tuzla'yı seçti." },
        { n: "tools", from: "agent", upd: { messages: [TOOL("rezervasyon_yap", "✓ Tuzla Hub DC rezerve edildi")] }, note: "İkinci araç çağrısı. Döngü LCEL'de kurulamazdı. LangGraph'ta bir kenardan ibaret." },
        { n: "agent", from: "tools", upd: { messages: [AI("Gebze OSB dolu olduğu için 34ABC07'yi Tuzla Hub DC'ye (400 kW) rezerve ettim.")] }, note: "Bu sefer tool_calls boş." },
        { n: "__end__", from: "agent", upd: null, note: "tools_condition → END. invoke() son state'i döndürür. Toplam 5 süper-adım." },
      ] },
    siparis: {
      def: { nodes: { __start__: { x: 80, y: 30 }, dogrula: { x: 80, y: 120 }, reddet: { x: 80, y: 260, fill: "--rose-soft" }, arac_ata: { x: 260, y: 120 }, sarja_gonder: { x: 380, y: 230, fill: "--amber-soft" }, onayla: { x: 260, y: 330, fill: "--mint-soft" }, __end__: { x: 80, y: 380 } },
        edges: [{ from: "__start__", to: "dogrula" }, { from: "dogrula", to: "arac_ata", cond: 1, label: "geçerli" }, { from: "dogrula", to: "reddet", cond: 1, label: "geçersiz" }, { from: "arac_ata", to: "sarja_gonder", cond: 1, label: "şarj düşük", bend: 20 }, { from: "sarja_gonder", to: "arac_ata", bend: 20 }, { from: "arac_ata", to: "onayla", cond: 1, label: "hazır" }, { from: "onayla", to: "__end__" }, { from: "reddet", to: "__end__" }] },
      init: { mesafe_km: 300, arac_sarj: 20, durum: "", log: [] },
      steps: [
        { n: "dogrula", from: "__start__", upd: { durum: "gecerli", log: ["doğrula ✓"] } },
        { n: "arac_ata", from: "dogrula", upd: { durum: "sarj_gerek", log: ["şarj %20, gereken %63"] }, note: "Koşullu kenar fonksiyonu state['durum']'a bakıyor." },
        { n: "sarja_gonder", from: "arac_ata", upd: { arac_sarj: 60, log: ["şarj %20 → %60"] }, note: "arac_sarj alanında reducer yok, değer üzerine yazıldı. log'da operator.add var, listeye eklendi." },
        { n: "arac_ata", from: "sarja_gonder", upd: { durum: "sarj_gerek", log: ["şarj %60, gereken %63"] }, note: "Döngü: aynı düğüm ikinci kez çalışıyor." },
        { n: "sarja_gonder", from: "arac_ata", upd: { arac_sarj: 100, log: ["şarj %60 → %100"] } },
        { n: "arac_ata", from: "sarja_gonder", upd: { durum: "hazir", log: ["şarj %100 ✓"] } },
        { n: "onayla", from: "arac_ata", upd: { durum: "onaylandi", log: ["onaylandı ✅"] } },
        { n: "__end__", from: "onayla", upd: null, note: "Bu grafikte hiç LLM yok. LangGraph bir iş akışı motoru. LLM sadece bir düğüm türü." },
      ] },
    reflection: {
      def: { nodes: { __start__: { x: 230, y: 30 }, yazar: { x: 130, y: 150, sub: "LLM: taslak yaz", fill: "--cobalt-soft", w: 140 }, elestirmen: { x: 330, y: 150, sub: "LLM: puanla", fill: "--violet-soft", w: 140 }, __end__: { x: 330, y: 300 } },
        edges: [{ from: "__start__", to: "yazar" }, { from: "yazar", to: "elestirmen", bend: -30 }, { from: "elestirmen", to: "yazar", cond: 1, label: "puan < 8", bend: -30 }, { from: "elestirmen", to: "__end__", cond: 1, label: "puan ≥ 8 veya tur = 3" }] },
      init: { gorev: "Gecikme için müşteriye özür e-postası", taslak: "", puan: 0, tur: 0 },
      steps: [
        { n: "yazar", from: "__start__", upd: { taslak: "Gecikme için üzgünüz.", tur: 1 } },
        { n: "elestirmen", from: "yazar", upd: { puan: 4, elestiri: "Çok kısa, neden ve yeni teslim saati yok." }, note: "İkinci bir LLM (ya da aynı model farklı prompt'la) çıktıyı eleştiriyor." },
        { n: "yazar", from: "elestirmen", upd: { taslak: "SP-1002 siparişiniz şarj altyapısı arızası nedeniyle 2 saat gecikecek. Yeni teslim 16:30.", tur: 2 } },
        { n: "elestirmen", from: "yazar", upd: { puan: 9, elestiri: "Net ve çözüm odaklı." } },
        { n: "__end__", from: "elestirmen", upd: null, note: "Reflection deseni kaliteyi artırır ama maliyeti 2–3 katına çıkarır. 'tur' sayacı sonsuz döngüyü engeller." },
      ] },
    mapreduce: {
      def: { nodes: { __start__: { x: 230, y: 30 }, planla: { x: 230, y: 110 }, ozetle: { x: 230, y: 220, sub: "Send(\"ozetle\", {...})", badge: "×3", w: 170, fill: "--amber-soft" }, birlestir: { x: 230, y: 320 }, __end__: { x: 230, y: 395 } },
        edges: [{ from: "__start__", to: "planla" }, { from: "planla", to: "ozetle", cond: 1, label: "[Send, Send, Send]" }, { from: "ozetle", to: "birlestir" }, { from: "birlestir", to: "__end__" }] },
      init: { bolgeler: ["Tuzla", "Gebze", "Ambarlı"], raporlar: [], sonuc: "" },
      steps: [
        { n: "planla", from: "__start__", upd: null, note: "Koşullu kenar fonksiyonu bir düğüm adı yerine Send listesi döndürüyor: [Send('ozetle', {'bolge': b}) for b in bolgeler]" },
        { n: "ozetle", from: "planla", upd: { raporlar: ["Tuzla: 3 araç boşta", "Gebze: MCS dolu", "Ambarlı: 1 araç görevde"] }, note: "Aynı düğümün üç kopyası AYNI süper-adımda paralel çalıştı. Her biri tek rapor döndürdü. operator.add reducer'ı üçünü birleştirdi." },
        { n: "birlestir", from: "ozetle", upd: { sonuc: "Bölge raporu hazır: 3 bölge, 1 darboğaz (Gebze)." } },
        { n: "__end__", from: "birlestir", upd: null, note: "Map-reduce: belge özetleme, çoklu kaynak araştırma, toplu değerlendirme için. Reducer olmasaydı paralel güncellemeler çakışırdı (InvalidUpdateError)." },
      ] },
  };

  let R;
  const REDUCE_LIST = new Set(["messages", "log", "raporlar"]);
  function lgReset() {
    const key = $("#lg-preset").value;
    R = { key, p: P[key], i: -1, state: JSON.parse(JSON.stringify(P[key].init)), logs: [], done: [] };
    lgRender();
  }
  function fmt(v) {
    const msg = (m) => {
      const ad = { ai: "AIMessage", human: "HumanMessage", tool: "ToolMessage" }[m.type];
      if (m.tool_calls) return `${ad}(tool_calls=[${m.tool_calls.map((t) => `${t.name}(${Object.entries(t.args).map(([a, b]) => `${a}=${JSON.stringify(b)}`).join(", ")})`).join(", ")}])`;
      return `${ad}(${m.name ? m.name + ": " : ""}${JSON.stringify(m.content)})`;
    };
    const kopya = Object.fromEntries(Object.entries(v).map(([k, x]) => [k, k === "messages" ? x.map(msg) : x]));
    return JSON.stringify(kopya, null, 2);
  }
  function lgStep() {
    if (R.i >= R.p.steps.length - 1) return false;
    R.i++;
    const st = R.p.steps[R.i];
    const prevJson = JSON.stringify(R.state);
    if (st.upd) for (const [k, v] of Object.entries(st.upd)) R.state[k] = REDUCE_LIST.has(k) ? [...(R.state[k] || []), ...v] : v;
    R.changed = st.upd ? Object.keys(st.upd) : [];
    const mode = $("#lg-mode").value;
    if (st.n !== "__end__") R.logs.push(mode === "updates" ? `{'${st.n}': ${JSON.stringify(st.upd)}}` : `(values) ${JSON.stringify(R.state).slice(0, 160)}…`);
    if (st.n !== "__end__") R.done.push(st.n);
    lgRender(st);
    return prevJson !== undefined;
  }
  function lgRender(st) {
    drawGraph($("#lg-svg"), R.p.def, st ? { active: [st.n], hot: [[st.from, st.n]], done: R.done } : { active: ["__start__"] });
    const lines = fmt(R.state).split("\n");
    $("#lg-state").innerHTML = highlight(lines.join("\n"), "json").split("\n").map((l) => {
      const hit = (R.changed || []).some((k) => l.includes(`"${k}"`));
      return `<span style="display:block;${hit ? "background:rgba(255,184,51,.2)" : ""}">${l}</span>`;
    }).join("");
    $("#lg-log").textContent = R.logs.length ? R.logs.join("\n") : "# henüz çıktı yok";
    $("#lg-note").innerHTML = st ? (st.note || `<b>${st.n}</b> düğümü çalıştı ve sadece değiştirdiği alanları döndürdü: <code>${Object.keys(st.upd || {}).join(", ") || "-"}</code>`) : "Grafik derlendi. START'tan başlayacak. Her 'süper-adım'da bir (ya da paralel birden çok) düğüm çalışır.";
    $("#lg-step").disabled = R.i >= R.p.steps.length - 1;
  }

  /* ================================================================ reducer */
  let RD;
  function redReset() { RD = { last: "-", add: [], msgs: [{ id: "m1", c: "Merhaba" }] }; redRender(); }
  function redRender(flash) {
    const box = $("#red-cols"); box.innerHTML = "";
    const col = (title, sig, body, f) => el("div", { class: "card", style: f ? "border-color:var(--amber)" : "" }, el("span", { class: "k" }, sig), el("h4", {}, title), el("div", { class: "code" }, el("pre", { html: highlight(body, "json") })));
    box.append(col("Reducer yok", "son_adim: str", JSON.stringify(RD.last), flash),
      col("operator.add", "log: Annotated[list, operator.add]", JSON.stringify(RD.add, null, 1), flash),
      col("add_messages", "messages: Annotated[list, add_messages]", JSON.stringify(RD.msgs.map((m) => `${m.id}: ${m.c}`), null, 1), flash));
  }
  function redApply(kind) {
    if (kind === "reset") return redReset();
    if (kind === "fix") { RD.last = "mesaj düzeltildi"; RD.add.push("Merhaba!! (düzeltilmiş)"); const m = RD.msgs.find((x) => x.id === "m1"); if (m) m.c = "Merhaba!! (düzeltilmiş)"; }
    else { const v = kind === "a" ? "şarj kontrol" : "rota hesap"; RD.last = v; RD.add.push(v); RD.msgs.push({ id: "m" + (RD.msgs.length + 1), c: v }); }
    redRender(true);
  }

  /* ================================================================ checkpoint zaman çizelgesi */
  const SCRIPT = {
    mert: [["Merhaba, ben Mert. Filomda 12 kamyon var.", "Merhaba Mert! 12 kamyonluk filon için nasıl yardımcı olayım?"], ["Kaç kamyonum vardı?", "12 kamyonun var."], ["Yarısı elektrikliyse kaç eder?", "6 elektrikli kamyon."]],
    ayse: [["Ben Ayşe, Gebze deposundan yazıyorum.", "Merhaba Ayşe, Gebze deposu not edildi."], ["Deposu nerede olan kimdi?", "Sen, Ayşe. Gebze deposundasın."]],
  };
  const FORKQ = ["Kamyon sayısını 2 katına çıkarırsam?", "Peki 3 katına?", "Bunu hatırla: hepsi Volvo."];
  const FORKA = ["24 kamyon olur.", "36 kamyon olur.", "Tamam, hepsi Volvo."];
  let CP;
  function cpReset() {
    CP = { threads: { mert: { cps: [{ id: "c0", step: -1, msgs: [], next: "__start__", branch: 0, parent: null }], sent: 0, forks: 0 }, ayse: { cps: [{ id: "c0", step: -1, msgs: [], next: "__start__", branch: 0, parent: null }], sent: 0, forks: 0 } }, sel: "c0" };
  }
  const thr = () => CP.threads[$("#cp-thread").value];
  const cpId = (t) => `1f1e${(t.cps.length * 2731).toString(16).padStart(4, "0")}`;
  function cpSend(fromId) {
    const t = thr(), th = $("#cp-thread").value;
    const base = t.cps.find((c) => c.id === (fromId || t.cps.filter((c) => c.branch === (t.cps.find((x) => x.id === CP.sel)?.branch ?? 0)).slice(-1)[0].id));
    let q, a, branch = base.branch;
    if (fromId) { branch = ++t.forks; q = FORKQ[(branch - 1) % 3]; a = FORKA[(branch - 1) % 3]; }
    else {
      const turn = Math.floor(base.msgs.length / 2);
      const pair = SCRIPT[th][turn] || ["Teşekkürler!", "Rica ederim."];
      [q, a] = pair;
    }
    const c1 = { id: cpId(t), step: base.step + 1, msgs: [...base.msgs, { r: "human", c: q }], next: "sohbet", branch, parent: base.id };
    t.cps.push(c1);
    const c2 = { id: cpId(t), step: base.step + 2, msgs: [...c1.msgs, { r: "ai", c: a }], next: "", branch, parent: c1.id };
    t.cps.push(c2);
    CP.sel = c2.id;
    cpRender(fromId ? "fork" : "send");
  }
  function cpRender(why) {
    const t = thr(), s = $("#cp-svg"); s.innerHTML = "";
    const branches = Math.max(...t.cps.map((c) => c.branch)) + 1;
    const pos = {};
    t.cps.forEach((c) => { const px = c.parent ? pos[c.parent].x + 70 : 40; pos[c.id] = { x: px, y: 40 + c.branch * 50 }; });
    const maxX = Math.max(...Object.values(pos).map((p) => p.x));
    s.setAttribute("viewBox", `0 0 ${Math.max(560, maxX + 60)} ${70 + branches * 50}`);
    t.cps.forEach((c) => { if (c.parent) { const a = pos[c.parent], b = pos[c.id]; s.append(svg("path", { d: a.y === b.y ? `M${a.x} ${a.y} L${b.x} ${b.y}` : `M${a.x} ${a.y} C ${a.x + 40} ${a.y} ${b.x - 40} ${b.y} ${b.x} ${b.y}`, class: "edge" + (c.branch ? " cond" : "") })); } });
    for (let b = 0; b < branches; b++) s.append(svg("text", { x: 8, y: 44 + b * 50 - 18, "font-size": 10, class: "mono muted" }, b ? `dal ${b}` : "ana hat"));
    t.cps.forEach((c) => {
      const p = pos[c.id], sel = c.id === CP.sel;
      const g = svg("g", { class: "node" + (sel ? " active" : ""), style: "cursor:pointer", tabindex: 0, role: "button", "aria-label": `checkpoint ${c.id}` });
      g.append(svg("circle", { cx: p.x, cy: p.y, r: sel ? 13 : 10 }));
      g.append(svg("text", { x: p.x, y: p.y + 4, "text-anchor": "middle", "font-size": 9.5, class: "mono" }, String(c.step)));
      g.append(svg("text", { x: p.x, y: p.y + 28, "text-anchor": "middle", "font-size": 9, class: "mono muted" }, c.next ? `next:${c.next}` : "bitti"));
      const pick = () => { CP.sel = c.id; cpRender("pick"); };
      g.addEventListener("click", pick); g.addEventListener("keydown", (e) => { if (e.key === "Enter") pick(); });
      s.append(g);
    });
    const c = t.cps.find((x) => x.id === CP.sel) || t.cps[0];
    $("#cp-label").textContent = `CHECKPOINT ${c.id} · adım ${c.step} · ${c.msgs.length} mesaj`;
    const box = $("#cp-msgs"); box.innerHTML = "";
    if (!c.msgs.length) box.append(el("p", { style: "color:var(--ink-3);font-size:.9rem" }, "Boş state. 'Mesaj gönder'e bas."));
    c.msgs.forEach((m) => box.append(el("div", { class: `msg ${m.r}` }, el("span", { class: "role" }, m.r), m.c)));
    const th = $("#cp-thread").value;
    const code = why === "fork"
      ? `# geçmişteki bir checkpoint'in config'i ile invoke → yeni dal\neski = app.get_state({"configurable": {"thread_id": "${th}", "checkpoint_id": "${c.parent ? t.cps.find((x) => x.id === c.parent).parent : ""}"}})\napp.invoke({"messages": [("human", "...")]}, eski.config)`
      : why === "pick"
        ? `snap = app.get_state({"configurable": {\n    "thread_id": "${th}", "checkpoint_id": "${c.id}"}})\nsnap.values["messages"]   # ${c.msgs.length} mesaj\nsnap.next                 # ${c.next ? `("${c.next}",)` : "()"}`
        : `cfg = {"configurable": {"thread_id": "${th}"}}\napp.invoke({"messages": [("human", "...")]}, cfg)\n# checkpointer son checkpoint'i yükledi, yeni mesajı ekledi, kaydetti`;
    const cc = $("#cp-code"); cc.innerHTML = ""; cc.append(codeBlock(code));
    $("#cp-note").innerHTML = why === "fork" ? "<b>Dallandın.</b> Eski checkpoint'ler silinmedi. Aynı thread içinde paralel bir gerçeklik oluştu. Hata ayıklarken \"ya şunu sorsaydı?\" denemek için birebir."
      : why === "pick" ? "Geçmişteki bir checkpoint'e baktın. Buradan <b>dallan</b>'a basarsan bu andan itibaren farklı bir soru sorulur."
        : `Her invoke iki checkpoint üretti: girdi eklendikten sonra (next: sohbet) ve düğüm bittikten sonra (bitti). Thread değiştirip aynı soruyu sor. Diğer thread hiçbir şey bilmiyor.`;
  }

  /* ================================================================ HITL */
  const HDEF = { nodes: { __start__: { x: 80, y: 30 }, agent: { x: 80, y: 130, fill: "--cobalt-soft" }, insan_onayi: { x: 290, y: 130, sub: "interrupt()", fill: "--rose-soft", w: 140 }, tools: { x: 290, y: 270, fill: "--amber-soft" }, __end__: { x: 80, y: 290 } },
    edges: [{ from: "__start__", to: "agent" }, { from: "agent", to: "insan_onayi", cond: 1, label: "riskli araç" }, { from: "insan_onayi", to: "tools", label: "onay / düzenle" }, { from: "insan_onayi", to: "agent", cond: 1, label: "ret", bend: 40 }, { from: "tools", to: "agent", bend: -20 }, { from: "agent", to: "__end__", cond: 1, label: "bitti" }] };
  let hitlBusy = false;
  function hlog(r, c) { $("#hitl-log").append(el("div", { class: `msg ${r}` }, el("span", { class: "role" }, r), c)); }
  async function hitlRun() {
    if (hitlBusy) return; hitlBusy = true;
    $("#hitl-log").innerHTML = ""; $("#hitl-code").innerHTML = "";
    const g = $("#hitl-svg");
    drawGraph(g, HDEF, { active: ["agent"], hot: [["__start__", "agent"]] }); hlog("human", "SP-1002'ye araç ata"); await sleep(900);
    hlog("ai", "↪ gorev_ata(plaka='34EV004', siparis_no='SP-1002')");
    drawGraph(g, HDEF, { active: ["insan_onayi"], hot: [["agent", "insan_onayi"]], done: ["agent"] }); await sleep(700);
    const card = $("#hitl-card"); card.innerHTML = "";
    card.append(el("span", { class: "k" }, "⏸ grafik durdu · state checkpoint'te"), el("h4", {}, "gorev_ata onay bekliyor"),
      el("div", { class: "code" }, el("pre", { html: highlight(`result["__interrupt__"][0].value\n{"islem": "gorev_ata",\n "argumanlar": {"plaka": "34EV004", "siparis_no": "SP-1002"}}`, "py") })));
    const btns = el("div", { class: "controls" });
    const decide = async (kind) => {
      btns.remove();
      const resume = kind === "onay" ? `{"tip": "onay"}` : kind === "duzenle" ? `{"tip": "duzenle", "yeni_args": {"plaka": "34EV001", ...}}` : `{"tip": "ret", "neden": "Sürücü izinli"}`;
      $("#hitl-code").append(codeBlock(`# saatler sonra bile olabilir; state checkpointer'da\napp.invoke(Command(resume=${resume}), cfg)`));
      card.innerHTML = ""; card.append(el("span", { class: "k" }, "▶ devam ediyor"), el("p", {}, `interrupt() artık ${resume} döndürüyor. insan_onayi düğümü baştan çalıştı ve bu değerle devam etti.`));
      if (kind === "ret") {
        drawGraph(g, HDEF, { active: ["agent"], hot: [["insan_onayi", "agent"]], done: ["insan_onayi"] }); hlog("tool", "İnsan reddetti: Sürücü izinli"); await sleep(900);
        hlog("ai", "Anlaşıldı. 34EV004 yerine başka bir araç önermemi ister misiniz?");
      } else {
        const plaka = kind === "onay" ? "34EV004" : "34EV001";
        drawGraph(g, HDEF, { active: ["tools"], hot: [["insan_onayi", "tools"]], done: ["insan_onayi"] }); hlog("tool", `✓ SP-1002 → ${plaka} atandı`); await sleep(900);
        drawGraph(g, HDEF, { active: ["agent"], hot: [["tools", "agent"]], done: ["tools"] }); await sleep(700);
        hlog("ai", `SP-1002 ${plaka} plakalı araca atandı, sürücü bilgilendirildi.`);
      }
      drawGraph(g, HDEF, { active: ["__end__"], hot: [["agent", "__end__"]] });
      hitlBusy = false;
    };
    btns.append(el("button", { class: "btn sm primary", type: "button", onclick: () => decide("onay") }, "Onayla"),
      el("button", { class: "btn sm", type: "button", onclick: () => decide("duzenle") }, "Plakayı 34EV001 yap"),
      el("button", { class: "btn sm", type: "button", onclick: () => decide("ret") }, "Reddet"));
    card.append(btns);
  }

  window.APP.register("langgraph", () => {
    $("#lg-preset").addEventListener("change", lgReset);
    $("#lg-mode").addEventListener("change", lgReset);
    $("#lg-step").addEventListener("click", lgStep);
    $("#lg-reset").addEventListener("click", lgReset);
    let playing = false;
    $("#lg-play").addEventListener("click", async () => { if (playing) return; playing = true; if (R.i >= R.p.steps.length - 1) lgReset(); while (R.i < R.p.steps.length - 1) { lgStep(); await sleep(1300); } playing = false; });
    lgReset();
    $$("[data-red]").forEach((b) => b.addEventListener("click", () => redApply(b.dataset.red)));
    redReset();
  });
  window.APP.register("hafiza", () => {
    cpReset(); cpRender("send");
    $("#cp-send").addEventListener("click", () => cpSend());
    $("#cp-thread").addEventListener("change", () => { const t = thr(); CP.sel = t.cps[t.cps.length - 1].id; cpRender("send"); });
    $("#cp-fork").addEventListener("click", () => {
      const t = thr(); const c = t.cps.find((x) => x.id === CP.sel);
      if (!c || !c.msgs.length || c.next) { $("#cp-note").innerHTML = "Dallanmak için içinde mesaj olan ve <b>bitmiş</b> (next boş) bir checkpoint seç."; return; }
      cpSend(c.id);
    });
    drawGraph($("#hitl-svg"), HDEF, {});
    $("#hitl-run").addEventListener("click", hitlRun);
  });
})();
