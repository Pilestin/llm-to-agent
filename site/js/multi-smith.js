/* Modül 08 multi-agent desenleri + Modül 09 LangSmith */
(function () {
  const { $, el, svg, sleep, codeBlock, highlight } = window.APP;

  /* ================================================================ multi-agent */
  const PAT = {
    supervisor: {
      t: "Supervisor (yönetici)", d: "Merkezde bir yönetici agent var. Her turda kimin çalışacağına structured output ile karar verir. Uzmanlar işini bitirince yöneticiye döner. Ders 12'deki kod bu desen.",
      pro: "Kontrol tek noktada, akış öngörülebilir. Uzmanlar birbirini bilmek zorunda değil.", con: "Yönetici her adımda bir LLM çağrısı daha demek. Darboğaz olabilir.",
      def: { nodes: { __start__: { x: 230, y: 28 }, supervisor: { x: 230, y: 120, fill: "--cobalt-soft", w: 130 }, rota: { x: 80, y: 270, label: "rota_uzmani", w: 120, fill: "--amber-soft" }, sarj: { x: 230, y: 300, label: "sarj_uzmani", w: 120, fill: "--amber-soft" }, rapor: { x: 380, y: 270, label: "rapor_yazar", w: 120, fill: "--amber-soft" }, __end__: { x: 400, y: 40 } },
        edges: [{ from: "__start__", to: "supervisor" }, { from: "supervisor", to: "rota", cond: 1, bend: -18 }, { from: "rota", to: "supervisor", bend: -18 }, { from: "supervisor", to: "sarj", cond: 1, bend: -14 }, { from: "sarj", to: "supervisor", bend: -14 }, { from: "supervisor", to: "rapor", cond: 1, bend: -18 }, { from: "rapor", to: "supervisor", bend: -18 }, { from: "supervisor", to: "__end__", cond: 1, label: "BITTI" }] },
      seq: [["__start__", "supervisor", "Görev: İstanbul→Ankara sefer planı"], ["supervisor", "rota", "👔 → rota_uzmani: mesafe ve istasyonlar"], ["rota", "supervisor", "🧑‍🔧 450 km, Bolu MCS @260 km"], ["supervisor", "sarj", "👔 → sarj_uzmani"], ["sarj", "supervisor", "🧑‍🔧 Eksik 84 kWh, Bolu'da 20 dk"], ["supervisor", "rapor", "👔 → rapor_yazar"], ["rapor", "supervisor", "🧑‍🔧 4 maddelik plan hazır"], ["supervisor", "__end__", "👔 BITTI"]],
    },
    swarm: {
      t: "Swarm / handoff (devretme)", d: "Merkez yok. Her agent'ın transfer_to_X araçları var ve işi doğrudan uygun meslektaşına devreder. Kullanıcı en son kimle konuştuysa sonraki mesaj ona gider.",
      pro: "Yönetici çağrısı yok, daha az LLM çağrısı. Müşteri hizmetleri gibi 'doğru masaya yönlendir' akışlarında doğal.", con: "Akışı takip etmek zor. Döngüsel devretmelere (A→B→A) dikkat.",
      def: { nodes: { __start__: { x: 80, y: 40 }, karsilama: { x: 120, y: 150, w: 120, fill: "--cobalt-soft" }, fatura: { x: 340, y: 150, w: 110, fill: "--amber-soft" }, teknik: { x: 230, y: 300, w: 110, fill: "--violet-soft" }, __end__: { x: 400, y: 330 } },
        edges: [{ from: "__start__", to: "karsilama" }, { from: "karsilama", to: "fatura", label: "transfer_to_fatura", bend: -20 }, { from: "fatura", to: "karsilama", bend: -20 }, { from: "karsilama", to: "teknik", bend: -16 }, { from: "teknik", to: "fatura", label: "transfer_to_fatura", bend: -16 }, { from: "fatura", to: "__end__" }] },
      seq: [["__start__", "karsilama", "Müşteri: Şarj kartım çalışmıyor ve fazla ücret çekilmiş"], ["karsilama", "teknik", "🔀 karşılama → transfer_to_teknik"], ["teknik", "fatura", "🔧 Kart yenilendi. 🔀 transfer_to_fatura"], ["fatura", "__end__", "💳 Fazla ücret iade edildi"]],
    },
    hiyerarsi: {
      t: "Hiyerarşik ekipler", d: "Supervisor'ların supervisor'ı. Her ekip kendi alt grafiği (subgraph). Üst yönetici ekiplerle, ekip liderleri kendi uzmanlarıyla konuşur.",
      pro: "Çok büyük sistemlerde ölçeklenir. Her ekip ayrı geliştirilip test edilebilir.", con: "Gecikme ve maliyet katlanır. Gerçekten gerekmedikçe kurma.",
      def: { nodes: { ust: { x: 230, y: 40, label: "üst yönetici", w: 130, fill: "--cobalt-soft" }, op: { x: 110, y: 150, label: "operasyon lideri", w: 140, fill: "--violet-soft" }, fin: { x: 350, y: 150, label: "finans lideri", w: 130, fill: "--violet-soft" }, r: { x: 50, y: 280, label: "rota", w: 80, fill: "--amber-soft" }, s: { x: 160, y: 280, label: "şarj", w: 80, fill: "--amber-soft" }, m: { x: 300, y: 280, label: "maliyet", w: 90, fill: "--amber-soft" }, f: { x: 410, y: 280, label: "fatura", w: 80, fill: "--amber-soft" } },
        edges: [{ from: "ust", to: "op" }, { from: "ust", to: "fin" }, { from: "op", to: "r" }, { from: "op", to: "s" }, { from: "fin", to: "m" }, { from: "fin", to: "f" }] },
      seq: [["ust", "op", "Aylık filo raporu: operasyon kısmı"], ["op", "r", "rota verimliliği"], ["op", "s", "şarj istatistikleri"], ["ust", "fin", "finans kısmı"], ["fin", "m", "kWh maliyeti"], ["fin", "f", "fatura özeti"]],
    },
    paralel: {
      t: "Paralel (Send / map-reduce)", d: "Aynı uzman, farklı girdilerle aynı anda N kez çalışır. Sonuçlar bir reducer ile birleştirilir. LangGraph'ta Send API'si.",
      pro: "Gecikme düşer (paralel). Bağımsız alt görevler için ideal: 20 belgeyi özetle, 5 bölgeyi analiz et.", con: "Alt görevler birbirine bağımlıysa uygun değil. Toplam token aynı kalır.",
      def: { nodes: { __start__: { x: 230, y: 28 }, planla: { x: 230, y: 100, fill: "--cobalt-soft" }, a: { x: 90, y: 220, label: "analiz(Tuzla)", w: 120, fill: "--amber-soft" }, b: { x: 230, y: 220, label: "analiz(Gebze)", w: 120, fill: "--amber-soft" }, c: { x: 370, y: 220, label: "analiz(Ambarlı)", w: 130, fill: "--amber-soft" }, birlestir: { x: 230, y: 330, fill: "--mint-soft" } },
        edges: [{ from: "__start__", to: "planla" }, { from: "planla", to: "a", cond: 1 }, { from: "planla", to: "b", cond: 1 }, { from: "planla", to: "c", cond: 1 }, { from: "a", to: "birlestir" }, { from: "b", to: "birlestir" }, { from: "c", to: "birlestir" }] },
      seq: [["__start__", "planla", "3 bölge için rapor"], [["planla", "a"], ["planla", "b"], ["planla", "c"], "Send × 3, aynı süper-adımda"], [["a", "birlestir"], ["b", "birlestir"], ["c", "birlestir"], "raporlar: operator.add ile birleşti"]],
    },
  };
  let maKey = "supervisor", maBusy = false;
  function maShow(k) {
    maKey = k; const p = PAT[k];
    $("#ma-title").textContent = p.t; $("#ma-desc").textContent = p.d; $("#ma-pro").textContent = p.pro; $("#ma-con").textContent = p.con;
    $("#ma-log").innerHTML = ""; $("#ma-step").textContent = `${p.seq.length} adım`;
    window.APP.drawGraph($("#ma-svg"), p.def, {});
    [...$("#ma-tabs").children].forEach((b) => b.classList.toggle("primary", b.dataset.k === k));
  }
  async function maPlay() {
    if (maBusy) return; maBusy = true;
    const k = maKey, p = PAT[k]; $("#ma-log").innerHTML = ""; const done = [];
    for (let i = 0; i < p.seq.length; i++) {
      if (maKey !== k) break;
      const s = p.seq[i];
      const pairs = Array.isArray(s[0]) ? s.slice(0, -1) : [[s[0], s[1]]];
      const label = s[s.length - 1];
      window.APP.drawGraph($("#ma-svg"), p.def, { active: pairs.map((x) => x[1]), hot: pairs, done });
      done.push(...pairs.map((x) => x[1]));
      $("#ma-step").textContent = `adım ${i + 1} / ${p.seq.length}`;
      $("#ma-log").append(el("div", { class: "msg ai" }, label)); $("#ma-log").scrollTop = 1e6;
      await sleep(1150);
    }
    maBusy = false;
  }

  /* ================================================================ LangSmith trace */
  const TRACE = {
    n: "filo_pilot", t: "chain", ms: 14820, tok: [6120, 412], in: { messages: [["human", "SP-1002 için uygun aracı ata"]] }, out: "SP-1002 → 34EV004 atandı.", kids: [
      { n: "model", t: "chain", ms: 3400, kids: [{ n: "ChatOllama", t: "llm", ms: 3380, tok: [1180, 38], in: "[system] Sen Filo Pilot… [human] SP-1002 için uygun aracı ata", out: "tool_calls: [uygunluk_analizi(siparis_no='SP-1002')]" }] },
      { n: "tools", t: "chain", ms: 22, kids: [{ n: "uygunluk_analizi", t: "tool", ms: 18, in: { siparis_no: "SP-1002" }, out: '{"adaylar": [{"plaka": "34EV004", "uygun": true, "varis_sarj_yuzde": 76.2}, {"plaka": "34EV002", "uygun": false, "engeller": ["şarj yetersiz"]}, …]}' }] },
      { n: "model", t: "chain", ms: 4100, kids: [{ n: "ChatOllama", t: "llm", ms: 4080, tok: [1890, 41], in: "… + ToolMessage(uygunluk_analizi)", out: "tool_calls: [gorev_ata(plaka='34EV004', siparis_no='SP-1002')]" }] },
      { n: "HumanInTheLoopMiddleware.after_model", t: "chain", ms: 2, err: "interrupt", in: { action_requests: [{ name: "gorev_ata", args: { plaka: "34EV004", siparis_no: "SP-1002" } }] }, out: "⏸ GraphInterrupt: onay bekleniyor → resume: approve" },
      { n: "tools", t: "chain", ms: 9, kids: [{ n: "gorev_ata", t: "tool", ms: 5, in: { plaka: "34EV004", siparis_no: "SP-1002" }, out: "✓ SP-1002 → 34EV004 atandı. Sürücü Zeynep D. bilgilendirildi." }] },
      { n: "model", t: "chain", ms: 7280, kids: [{ n: "ChatOllama", t: "llm", ms: 7260, tok: [3050, 333], in: "… + ToolMessage(gorev_ata)", out: "SP-1002 (Marmara Süt, soğuk zincir) → 34EV004 atandı. Reefer var, varışta %76 şarj kalacak…" }] },
    ],
  };
  let sel = null;
  function flatten(n, depth = 0, start = 0, out = []) {
    out.push({ n, depth, start });
    let t = start; (n.kids || []).forEach((k) => { flatten(k, depth + 1, t, out); t += k.ms; });
    return out;
  }
  function drawTrace() {
    const rows = flatten(TRACE), total = TRACE.ms;
    const box = $("#ls-tree"); box.innerHTML = "";
    const ICON = { chain: "⛓", llm: "🧠", tool: "🔧" };
    rows.forEach((r) => {
      const n = r.n, on = sel === n;
      const row = el("button", { type: "button", style: `display:grid;grid-template-columns:minmax(0,1fr) 120px;gap:8px;align-items:center;text-align:left;font:inherit;font-size:.84rem;padding:5px 8px;border-radius:7px;border:1px solid ${on ? "var(--cobalt)" : "transparent"};background:${on ? "var(--cobalt-soft)" : "transparent"};color:var(--ink);cursor:pointer` });
      row.append(el("span", { style: `padding-left:${r.depth * 16}px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap` }, `${ICON[n.t]} `, el("span", { class: "mono", style: n.err ? "color:var(--amber)" : "" }, n.n), el("span", { style: "color:var(--ink-3);margin-left:6px;font-size:.75rem" }, `${(n.ms / 1000).toFixed(2)}s`)));
      const bar = el("span", { style: "position:relative;height:10px;background:var(--surface-2);border-radius:3px;display:block" });
      bar.append(el("i", { style: `position:absolute;left:${(r.start / total) * 100}%;width:${Math.max(1, (n.ms / total) * 100)}%;top:0;bottom:0;border-radius:3px;background:${n.t === "llm" ? "var(--cobalt)" : n.t === "tool" ? "var(--amber)" : n.err ? "var(--rose)" : "var(--ink-3)"}` }));
      row.append(bar);
      row.addEventListener("click", () => { sel = n; drawTrace(); });
      box.append(row);
    });
    const n = sel || TRACE;
    const meta = $("#ls-meta"); meta.innerHTML = "";
    meta.append(el("span", { class: "chip on" }, n.t), el("span", { class: "chip" }, `${n.ms} ms`));
    if (n.tok) meta.append(el("span", { class: "chip" }, `${n.tok[0]} → ${n.tok[1]} token`));
    if (n === TRACE) meta.append(el("span", { class: "chip" }, "tags: dispecer"), el("span", { class: "chip" }, "thread: oturum-3fa1"));
    if (n.err) meta.append(el("span", { class: "chip bad" }, n.err));
    const io = $("#ls-io"); io.innerHTML = "";
    io.append(codeBlock(`# INPUT\n${typeof n.in === "string" ? n.in : JSON.stringify(n.in, null, 2)}`, { lang: "py" }));
    io.append(el("div", { style: "height:8px" }));
    io.append(codeBlock(`# OUTPUT\n${typeof n.out === "string" ? n.out : JSON.stringify(n.out, null, 2)}`, { lang: "py" }));
    if (n === TRACE) io.append(el("p", { class: "callout", style: "margin-top:10px;font-size:.88rem" }, "Toplam süre 14,8 sn ama araçlar sadece 23 ms. Zamanın %99'u LLM'de. Optimizasyon için önce LLM çağrısı sayısını azalt (daha iyi prompt, daha az tur), sonra daha hızlı model dene. Trace olmadan bunu tahmin edemezdin."));
  }

  /* ================================================================ deneyler */
  const EXP = [
    { id: "v1", ad: "qwen3:8b · prompt v1", on: true, scores: { "doğru araç": 0.62, "doğru sayı": 0.75, "kural uyumu": 0.5 }, lat: 18.2, tok: 7400 },
    { id: "v2", ad: "qwen3:8b · prompt v2 (araç kılavuzu)", on: true, scores: { "doğru araç": 0.88, "doğru sayı": 0.88, "kural uyumu": 0.75 }, lat: 14.8, tok: 6500 },
    { id: "v3", ad: "ministral-3:3b · prompt v2", on: false, scores: { "doğru araç": 0.38, "doğru sayı": 0.5, "kural uyumu": 0.38 }, lat: 9.1, tok: 6100 },
    { id: "v4", ad: "bulut modeli · prompt v2", on: false, scores: { "doğru araç": 1.0, "doğru sayı": 1.0, "kural uyumu": 0.88 }, lat: 6.4, tok: 6300 },
  ];
  const EVALS = ["doğru araç", "doğru sayı", "kural uyumu"];
  const ECOL = ["--ink-3", "--cobalt", "--amber", "--mint"];
  function drawExp() {
    const tg = $("#ev-toggles"); tg.innerHTML = "";
    EXP.forEach((e, i) => tg.append(el("label", { style: "font-size:.86rem" }, el("input", { type: "checkbox", checked: e.on ? "" : null, onchange: (ev) => { e.on = ev.target.checked; drawExp(); } }), el("i", { style: `width:10px;height:10px;border-radius:2px;background:var(${ECOL[i]});display:inline-block` }), e.ad)));
    const on = EXP.filter((e) => e.on);
    const t = $("#ev-table"); t.innerHTML = "";
    t.append(el("thead", {}, el("tr", {}, el("th", {}, "deney"), ...EVALS.map((x) => el("th", {}, x)), el("th", {}, "ort. gecikme"), el("th", {}, "ort. token"))));
    const tb = el("tbody");
    on.forEach((e) => tb.append(el("tr", {}, el("td", {}, e.ad), ...EVALS.map((x) => el("td", { class: "num" }, `${Math.round(e.scores[x] * 100)}%`)), el("td", { class: "num" }, `${e.lat} sn`), el("td", { class: "num" }, e.tok.toLocaleString("tr-TR")))));
    t.append(tb);
    const s = $("#ev-chart"); s.innerHTML = "";
    const gw = 280, bw = Math.min(46, (gw - 40) / Math.max(1, on.length));
    EVALS.forEach((ev, gi) => {
      const gx = 30 + gi * (gw + 20);
      [0, 0.5, 1].forEach((v) => { const y = 160 - v * 130; s.append(svg("line", { x1: gx, x2: gx + gw, y1: y, y2: y, stroke: "var(--line)" })); if (!gi) s.append(svg("text", { x: gx - 6, y: y + 4, "text-anchor": "end", "font-size": 10, class: "muted mono" }, `${v * 100}%`)); });
      on.forEach((e, i) => { const v = e.scores[ev]; const x = gx + 20 + i * (bw + 8); s.append(svg("rect", { x, y: 160 - v * 130, width: bw, height: v * 130, rx: 4, fill: `var(${ECOL[EXP.indexOf(e)]})` })); s.append(svg("text", { x: x + bw / 2, y: 154 - v * 130, "text-anchor": "middle", "font-size": 10.5, class: "mono" }, `${Math.round(v * 100)}`)); });
      s.append(svg("text", { x: gx + gw / 2, y: 184, "text-anchor": "middle", "font-size": 12.5, "font-weight": 600 }, ev));
    });
    const a = EXP[0], b = EXP[1];
    $("#ev-note").innerHTML = `Sadece sistem prompt'una "araç kullanım kılavuzu" eklemek (v1 → v2) doğru araç seçimini <b>%${Math.round(a.scores["doğru araç"] * 100)} → %${Math.round(b.scores["doğru araç"] * 100)}</b> yükseltti. Daha az tur attığı için gecikme de düştü. Bu sayılar örnek. Kendi sayılarını <code>dersler/13_langsmith.py</code> ile ölç.`;
  }

  window.APP.register("multi", () => {
    const tb = $("#ma-tabs");
    Object.entries(PAT).forEach(([k, p]) => tb.append(el("button", { class: "btn sm", "data-k": k, type: "button", onclick: () => maShow(k) }, p.t.split(" (")[0])));
    $("#ma-play").addEventListener("click", maPlay);
    maShow("supervisor");
  });
  window.APP.register("langsmith", () => { drawTrace(); drawExp(); });
})();
