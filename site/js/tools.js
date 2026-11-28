/* Modül 02: tool calling sekansı + şema atölyesi */
(function () {
  const { $, el, svg, sleep, highlight, reduced } = window.APP;

  const LANES = [["Kullanıcı", 60], ["Uygulama", 195], ["LLM", 330], ["Araç", 460]];
  const X = Object.fromEntries(LANES.map(([n, x]) => [n, x]));
  const STEPS = [
    { t: "Kullanıcı soruyor", d: "Dispeçer düz metin bir soru yazar. Uygulaman (LangChain kodun) bunu bir HumanMessage'a çevirir.",
      arrows: [["Kullanıcı", "Uygulama", "\"34EV002 kaç km gider?\""]],
      j: { role: "user", content: "34EV002 kaç km gider?" } },
    { t: "Uygulama modele mesajları ve araç şemalarını gönderir", d: "bind_tools ile tanıttığın her araç JSON Schema olarak isteğin içine konur. Model Python kodunu asla görmez. Sadece isim, açıklama ve parametreleri görür.",
      arrows: [["Uygulama", "LLM", "messages + tools[]"]],
      j: { model: "qwen3:8b", messages: [{ role: "user", content: "34EV002 kaç km gider?" }], tools: [{ type: "function", function: { name: "arac_detay", description: "Tek bir aracın tüm detaylarını verir…", parameters: { type: "object", properties: { plaka: { type: "string" } }, required: ["plaka"] } } }] } },
    { t: "Model cevap yerine bir tool çağrısı ister", d: "Model menzili bilemeyeceğini 'anlar' ve metin yerine yapılandırılmış bir istek üretir. content boş, tool_calls dolu. Hiçbir şey çalıştırılmadı.",
      arrows: [["LLM", "Uygulama", "AIMessage.tool_calls"]],
      j: { role: "assistant", content: "", tool_calls: [{ id: "call_7f3a", name: "arac_detay", args: { plaka: "34EV002" } }] } },
    { t: "Uygulama aracı çalıştırır", d: "Senin kodun (ya da LangGraph'taki ToolNode) tool_calls listesini okur, ilgili Python fonksiyonunu argümanlarla çağırır ve sonucu alır.",
      arrows: [["Uygulama", "Araç", "arac_detay(plaka=\"34EV002\")"], ["Araç", "Uygulama", "{batarya: 540, sarj: 23, …}"]],
      j: { plaka: "34EV002", model: "Volvo FH Electric", batarya_kwh: 540, sarj_yuzde: 23, konum: "Gebze OSB", menzil_km: 38 } },
    { t: "Sonuç ToolMessage olarak geri gönderilir", d: "Sonuç, tool_call_id ile hangi çağrıya ait olduğu belirtilerek geçmişe eklenir. Tüm geçmiş (soru, tool çağrısı, sonuç) yeniden modele gider.",
      arrows: [["Uygulama", "LLM", "messages + ToolMessage"]],
      j: [{ role: "user", content: "34EV002 kaç km gider?" }, { role: "assistant", tool_calls: ["call_7f3a …"] }, { role: "tool", tool_call_id: "call_7f3a", content: "{\"batarya_kwh\": 540, \"sarj_yuzde\": 23, \"menzil_km\": 38}" }] },
    { t: "Model gerçek veriyle cevap verir", d: "Artık tool_calls boş, content dolu. Döngü biter. Model 38 km'yi uydurmadı. Araçtan okudu. Halüsinasyonu azaltmanın ilk yolu bu.",
      arrows: [["LLM", "Uygulama", "AIMessage(content)"], ["Uygulama", "Kullanıcı", "\"%15 rezervle ~38 km. Şarj önerilir.\""]],
      j: { role: "assistant", content: "34EV002 şu an %23 şarjda. %15 rezerv bırakınca yaklaşık 38 km gidebilir. Bir göreve atamadan önce şarj etmenizi öneririm.", tool_calls: [] } },
  ];
  let cur = 0, playing = false;

  function drawSeq(animate) {
    const s = $("#sq-svg"); s.innerHTML = "";
    const defs = svg("defs", {}, svg("marker", { id: "ah", viewBox: "0 0 10 10", refX: 9, refY: 5, markerWidth: 7, markerHeight: 7, orient: "auto-start-reverse" }, svg("path", { d: "M0 0L10 5L0 10z", class: "arrow" })),
      svg("marker", { id: "ahh", viewBox: "0 0 10 10", refX: 9, refY: 5, markerWidth: 7, markerHeight: 7, orient: "auto-start-reverse" }, svg("path", { d: "M0 0L10 5L0 10z", fill: "var(--amber)" })));
    s.append(defs);
    LANES.forEach(([n, x]) => {
      s.append(svg("rect", { x: x - 50, y: 8, width: 100, height: 30, rx: 7, fill: n === "LLM" ? "var(--cobalt-soft)" : n === "Araç" ? "var(--amber-soft)" : "var(--surface-2)", stroke: "var(--line)" }));
      s.append(svg("text", { x, y: 28, "text-anchor": "middle", "font-size": 13, "font-weight": 600 }, n));
      s.append(svg("line", { x1: x, x2: x, y1: 40, y2: 430, stroke: "var(--line)", "stroke-dasharray": "3 4" }));
    });
    let y = 66, last = null;
    STEPS.forEach((st, i) => {
      st.arrows.forEach(([a, b, label]) => {
        if (i > cur) { y += 34; return; }
        const hot = i === cur;
        const x1 = X[a], x2 = X[b], dir = x2 > x1 ? 1 : -1;
        const line = svg("line", { x1: x1 + dir * 4, x2: x2 - dir * 4, y1: y, y2: y, class: "edge" + (hot ? " hot" : ""), "marker-end": hot ? "url(#ahh)" : "url(#ah)" });
        s.append(line);
        s.append(svg("text", { x: (x1 + x2) / 2, y: y - 6, "text-anchor": "middle", "font-size": 10.5, class: "mono" + (hot ? "" : " muted") }, label));
        s.append(svg("circle", { cx: 26, cy: y, r: 9, fill: hot ? "var(--amber)" : "var(--surface-2)", stroke: "var(--line)" }));
        s.append(svg("text", { x: 26, y: y + 4, "text-anchor": "middle", "font-size": 10, "font-weight": 700 }, String(i + 1)));
        if (hot) last = { x1, x2, y };
        y += 34;
      });
      y += 6;
    });
    if (animate && last && !reduced()) {
      const dot = svg("circle", { r: 5, class: "pulse", cx: last.x1, cy: last.y });
      s.append(dot);
      const t0 = performance.now();
      const tick = (t) => { const k = Math.min(1, (t - t0) / 600); dot.setAttribute("cx", last.x1 + (last.x2 - last.x1) * k); if (k < 1) requestAnimationFrame(tick); else dot.remove(); };
      requestAnimationFrame(tick);
    }
    const st = STEPS[cur];
    $("#sq-step").textContent = `adım ${cur + 1} / ${STEPS.length}`;
    $("#sq-title").textContent = st.t;
    $("#sq-desc").textContent = st.d;
    $("#sq-json").innerHTML = highlight(JSON.stringify(st.j, null, 2), "json");
    $("#sq-prev").disabled = cur === 0; $("#sq-next").disabled = cur === STEPS.length - 1;
  }

  /* ---------------------------------------------------------------- şema atölyesi */
  const GOOD = { name: "en_yakin_istasyon", desc: "Bir araca en yakın şarj istasyonlarını mesafeye göre sıralı listeler. Boş soket sayısını da verir.",
    params: [{ n: "plaka", t: "str", d: "Aracın plakası, ör. '34EV002'", r: true }, { n: "min_guc_kw", t: "int", d: "Minimum istasyon gücü (kW). Hızlı şarj için 350", r: false, def: "0" }] };
  const BAD = { name: "f2", desc: "istasyon", params: [{ n: "x", t: "str", d: "", r: true }, { n: "y", t: "int", d: "", r: false, def: "0" }] };
  let model = JSON.parse(JSON.stringify(GOOD));
  const TYPE = { str: "string", int: "integer", float: "number", bool: "boolean", "list[str]": "array" };

  function paramsUI() {
    const box = $("#ts-params"); box.innerHTML = "";
    model.params.forEach((p, i) => {
      const row = el("div", { style: "display:grid;grid-template-columns:1fr 90px 2fr auto auto;gap:6px;align-items:center" },
        el("input", { type: "text", value: p.n, "aria-label": "parametre adı", oninput: (e) => { p.n = e.target.value; out(); } }),
        (() => { const s = el("select", { "aria-label": "tip", onchange: (e) => { p.t = e.target.value; out(); } }); Object.keys(TYPE).forEach((t) => s.append(el("option", { value: t, selected: t === p.t ? "" : null }, t))); return s; })(),
        el("input", { type: "text", value: p.d, placeholder: "açıklama", "aria-label": "parametre açıklaması", oninput: (e) => { p.d = e.target.value; out(); } }),
        el("label", { style: "font-size:.75rem" }, el("input", { type: "checkbox", checked: p.r ? "" : null, onchange: (e) => { p.r = e.target.checked; out(); } }), "zorunlu"),
        el("button", { class: "btn sm ghost", type: "button", "aria-label": "parametreyi sil", onclick: () => { model.params.splice(i, 1); paramsUI(); out(); } }, "×"));
      box.append(row);
    });
  }
  function out() {
    model.name = $("#ts-name").value.trim() || "arac"; model.desc = $("#ts-desc").value;
    const sig = model.params.map((p) => `${p.n}: ${p.t}${p.r ? "" : ` = ${p.def ?? (p.t === "str" ? '""' : p.t === "bool" ? "False" : "0")}`}`).join(", ");
    const args = model.params.filter((p) => p.d).map((p) => `        ${p.n}: ${p.d}`).join("\n");
    const py = `@tool\ndef ${model.name}(${sig}) -> str:\n    """${model.desc}${args ? `\n\n    Args:\n${args}` : ""}\n    """\n    ...`;
    $("#ts-py").innerHTML = highlight(py, "py");
    const schema = { type: "function", function: { name: model.name, description: model.desc + (args ? "" : ""), parameters: { type: "object",
      properties: Object.fromEntries(model.params.map((p) => [p.n, { type: TYPE[p.t], ...(p.t === "list[str]" ? { items: { type: "string" } } : {}), ...(p.d ? { description: p.d } : {}), ...(!p.r ? { default: p.def ? (isNaN(p.def) ? p.def : +p.def) : (p.t === "str" ? "" : 0) } : {}) }])),
      required: model.params.filter((p) => p.r).map((p) => p.n) } } };
    $("#ts-json").innerHTML = highlight(JSON.stringify(schema, null, 2), "json");
    const warn = [];
    if (/^[a-z]\d*$|^f\d|^func|^tool\d/i.test(model.name)) warn.push("İsim bir şey anlatmıyor. Model aracı adından da seçer: <code>en_yakin_istasyon</code> gibi fiil+nesne yaz.");
    if (model.desc.trim().split(/\s+/).length < 6) warn.push("Açıklama çok kısa. Ne yaptığını, ne döndürdüğünü ve ne zaman kullanılacağını yaz.");
    model.params.forEach((p) => { if (!p.d) warn.push(`<code>${p.n}</code> parametresinin açıklaması yok. Model hangi formatta değer vereceğini tahmin etmek zorunda kalır.`); if (p.n.length < 2) warn.push(`<code>${p.n}</code> anlamsız bir parametre adı.`); });
    const lint = $("#ts-lint");
    lint.className = "callout " + (warn.length ? "amber" : "mint");
    lint.innerHTML = warn.length ? "<b>Model bu aracı yanlış kullanabilir:</b><br>" + warn.join("<br>") : "<b>İyi şema.</b> İsim, açıklama ve parametre açıklamaları modelin aracı doğru zamanda ve doğru argümanlarla çağırması için yeterli.";
  }

  window.APP.register("tools", () => {
    drawSeq(false);
    $("#sq-next").addEventListener("click", () => { if (cur < STEPS.length - 1) { cur++; drawSeq(true); } });
    $("#sq-prev").addEventListener("click", () => { if (cur > 0) { cur--; drawSeq(false); } });
    $("#sq-play").addEventListener("click", async () => { if (playing) return; playing = true; cur = 0; drawSeq(true); for (let i = 1; i < STEPS.length; i++) { await sleep(1900); cur = i; drawSeq(true); } playing = false; });
    const load = (m) => { model = JSON.parse(JSON.stringify(m)); $("#ts-name").value = model.name; $("#ts-desc").value = model.desc; paramsUI(); out(); };
    $("#ts-name").addEventListener("input", out); $("#ts-desc").addEventListener("input", out);
    $("#ts-add").addEventListener("click", () => { model.params.push({ n: "yeni_param", t: "str", d: "", r: false }); paramsUI(); out(); });
    $("#ts-bad").addEventListener("click", () => load(BAD)); $("#ts-good").addEventListener("click", () => load(GOOD));
    load(GOOD);
  });
})();
