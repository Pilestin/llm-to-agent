/* Modül 03: ReAct simülatörü */
(function () {
  const { $, el, svg, sleep, highlight } = window.APP;

  const CODE = `def agent_calistir(soru, max_adim=6):
    llm = llm_al().bind_tools(ARACLAR)
    gecmis = [SystemMessage(SISTEM), HumanMessage(soru)]

    for adim in range(1, max_adim + 1):
        ai = llm.invoke(gecmis)                  # 1) DÜŞÜN
        gecmis.append(ai)

        if not ai.tool_calls:                    # 2) KARAR: araç istedi mi?
            return ai.content                    #    hayır → final cevap

        for tc in ai.tool_calls:                 # 3) HAREKET ET
            try:
                sonuc = harita[tc["name"]].invoke(tc["args"])
            except Exception as e:
                sonuc = f"Araç hatası: {e}"      #    hata da bir gözlemdir
            gecmis.append(ToolMessage(sonuc, tool_call_id=tc["id"]))  # 4) GÖZLEMLE

    return "Maksimum adım sayısına ulaşıldı"     # sonsuz döngü koruması`;
  const LINES = { think: [5, 6], decide: [8], final: [9], act: [11, 12, 13], err: [14, 15], observe: [16], limit: [18] };

  const SCN = {
    menzil: { q: "34EV002'nin şarjı Tuzla'dan Ankara'ya (450 km) gitmeye yeter mi?", turns: [
      { calls: [{ name: "arac_detay", args: { plaka: "34EV002" }, res: '{"batarya_kwh": 540, "sarj_yuzde": 23, "konum": "Gebze OSB"}' }] },
      { calls: [{ name: "menzil_hesapla", args: { batarya_kwh: 540, sarj_yuzde: 23 }, res: "Tahmini menzil: 38 km (%15 rezerv)" }] },
      { calls: [{ name: "en_yakin_istasyonlar", args: { plaka: "34EV002", min_guc_kw: 350 }, res: '[{"kod":"IST-DIL","mesafe_km":12,"bos_soket":2,"sarj_80_dk":38}]' }] },
      { final: "Yetmez. 34EV002 %23'te, rezerv bırakınca ~38 km gidebilir. Önce 12 km uzaktaki Dilovası MCS'de ~38 dk şarj edip %80'e çıkmalı, Ankara yolunda bir şarj molası daha planlanmalı." },
    ], note: "Model planı kendi çıkardı: önce veri, sonra hesap, sonra çözüm. Sen sadece araçları verdin." },
    paralel: { q: "34EV001 ve 34EV004'ün durumunu karşılaştır.", turns: [
      { calls: [
        { name: "arac_detay", args: { plaka: "34EV001" }, res: '{"sarj_yuzde": 82, "konum": "Tuzla Depo", "durum": "bos"}' },
        { name: "arac_detay", args: { plaka: "34EV004" }, res: '{"sarj_yuzde": 91, "konum": "Pendik Liman", "reefer": true}' }] },
      { final: "İkisi de boşta. 34EV004 (%91, reefer var) soğuk zincir işlerine, 34EV001 (%82, 22 t kapasite) ağır kuru yüke daha uygun." },
    ], note: "Tek AIMessage içinde iki tool_call geldi. İkisi de çalıştırılıp kendi tool_call_id'leriyle geri verildi. LangGraph'ın ToolNode'u bunları paralel çalıştırır." },
    hata: { q: "621 kWh batarya %18'den %80'e kaç dakikada dolar (400 kW)?", turns: [
      { calls: [{ name: "sarj_suresi", args: { enerji_kwh: "621*0.62", sarj_gucu_kw: 400 }, res: "Araç hatası: enerji_kwh: Input should be a valid number", err: true }] },
      { calls: [{ name: "hesapla", args: { ifade: "621*0.62" }, res: "385.02" }] },
      { calls: [{ name: "sarj_suresi", args: { enerji_kwh: 385.02, sarj_gucu_kw: 400 }, res: "68 dakika" }] },
      { final: "Yaklaşık 68 dakika. (385 kWh eklenecek, %85 şarj verimiyle 400 kW istasyonda.)" },
    ], note: "Model sayı yerine ifade gönderdi, Pydantic doğrulaması patladı. Hata exception olarak programı çökertmedi. ToolMessage olarak modele döndü ve model kendini düzeltti. Gerçek qwen3:8b denemesinde de aynısı oldu." },
    dongu: { q: "Kadıköy'de 1 MW şarj istasyonu bul.", turns: Array.from({ length: 12 }, () => ({ calls: [{ name: "istasyon_ara", args: { konum: "Kadıköy", min_guc_kw: 1000 }, res: "[]" }] })),
      note: "Araç hep boş liste döndürüyor ve model aynı çağrıyı tekrarlıyor. max_adim olmasaydı bu döngü bütçen bitene kadar sürerdi. LangGraph'ta recursion_limit (varsayılan 25), create_agent'ta ModelCallLimitMiddleware bu korumayı sağlar." },
  };

  let S;
  function reset() {
    const key = $("#ag-scn").value;
    S = { key, scn: SCN[key], turn: 0, phase: "start", calls: 0, llmCalls: 0, tokIn: 0, msgs: [], queue: [], done: false };
    S.msgs.push({ role: "system", text: "Sen bir filo operasyon asistanısın. Hesapları araçlarla yap." });
    S.msgs.push({ role: "human", text: S.scn.q });
    render();
  }
  const tok = (m) => Math.ceil((m.text || "").length / 3.4) + (m.calls ? 25 * m.calls.length : 0) + 4;

  function advance() {
    if (S.done) return false;
    const max = +$("#ag-max").value;
    const t = S.scn.turns[S.turn];
    switch (S.phase) {
      case "start": case "observe": {
        if (S.llmCalls >= max) { S.phase = "limit"; S.done = true; break; }
        S.phase = "think"; S.llmCalls++;
        S.tokIn += S.msgs.reduce((a, m) => a + tok(m), 0) + 380;
        if (t.final) S.msgs.push({ role: "ai", text: t.final });
        else S.msgs.push({ role: "ai", text: "", calls: t.calls });
        break;
      }
      case "think": S.phase = "decide"; break;
      case "decide":
        if (t.final) { S.phase = "final"; S.done = true; }
        else { S.phase = "act"; S.queue = t.calls.slice(); }
        break;
      case "act": {
        const c = S.queue.shift(); S.calls++;
        S.msgs.push({ role: "tool", text: c.res, name: c.name, err: c.err });
        S.phase = c.err ? "err" : (S.queue.length ? "act" : "observe");
        if (!S.queue.length && S.phase !== "err") S.turn++;
        break;
      }
      case "err":
        S.phase = S.queue.length ? "act" : "observe";
        if (!S.queue.length) S.turn++;
        break;
    }
    render();
    return !S.done;
  }

  function drawLoop() {
    const s = $("#ag-loop"); s.innerHTML = "";
    s.append(svg("defs", {}, svg("marker", { id: "ag-ah", viewBox: "0 0 10 10", refX: 9, refY: 5, markerWidth: 7, markerHeight: 7, orient: "auto-start-reverse" }, svg("path", { d: "M0 0L10 5L0 10z", class: "arrow" }))));
    const P = S.phase;
    const nodes = [
      { id: "think", x: 165, y: 22, w: 140, h: 50, t: "🧠 LLM çağrısı", s: "düşün" },
      { id: "decide", x: 320, y: 120, w: 124, h: 50, t: "tool_calls?", s: "karar" },
      { id: "act", x: 165, y: 230, w: 140, h: 50, t: "🔧 Araç çalıştır", s: "hareket et" },
      { id: "observe", x: 14, y: 120, w: 132, h: 50, t: "📥 ToolMessage", s: "gözlemle" },
    ];
    const edges = [
      ["M305 47 C 360 47 382 80 382 120", "think→decide"],
      ["M382 170 C 382 230 340 255 305 255", "decide→act", "var"],
      ["M165 255 C 100 255 80 220 80 170", "act→observe"],
      ["M80 120 C 80 70 110 47 165 47", "observe→think"],
    ];
    const hotEdge = { decide: "think→decide", act: "decide→act", err: "decide→act", observe: "act→observe", think: S.llmCalls > 1 ? "observe→think" : null }[P];
    edges.forEach(([d, id, lab]) => {
      s.append(svg("path", { d, class: "edge" + (hotEdge === id ? " hot" : ""), "marker-end": "url(#ag-ah)" }));
    });
    s.append(svg("text", { x: 392, y: 205, "font-size": 11, class: "mono muted" }, "var"));
    // çıkış
    s.append(svg("path", { d: "M444 145 L 452 145", class: "edge" }));
    s.append(svg("path", { d: "M382 170 L 382 175", class: "edge" }));
    const finalNode = { id: "final", x: 322, y: 292, w: 124, h: 32, t: "✅ final cevap" };
    s.append(svg("path", { d: "M444 140 C 470 160 470 280 446 300", class: "edge cond" + (P === "final" ? " hot" : ""), "marker-end": "url(#ag-ah)" }));
    s.append(svg("text", { x: 455, y: 225, "font-size": 11, class: "mono muted", transform: "rotate(90 455 225)" }, "yok"));
    [...nodes, finalNode].forEach((n) => {
      const active = P === n.id || (P === "err" && n.id === "act");
      const g = svg("g", { class: "node" + (active ? " active" : "") });
      g.append(svg("rect", { x: n.x, y: n.y, width: n.w, height: n.h, rx: n.id === "decide" ? 24 : 10 }));
      g.append(svg("text", { x: n.x + n.w / 2, y: n.y + (n.s ? 22 : 21), "text-anchor": "middle", "font-size": 13, "font-weight": 600 }, n.t));
      if (n.s) g.append(svg("text", { x: n.x + n.w / 2, y: n.y + 39, "text-anchor": "middle", "font-size": 10.5, class: "muted mono" }, n.s));
      s.append(g);
    });
    if (P === "limit") s.append(svg("text", { x: 230, y: 160, "text-anchor": "middle", fill: "var(--rose)", "font-weight": 700, "font-size": 15 }, "⛔ max_adim aşıldı"));
    s.append(svg("text", { x: 230, y: 165 + (P === "limit" ? 18 : 0), "text-anchor": "middle", "font-size": 11, class: "muted mono" }, `while döngüsü · tur ${S.llmCalls}`));
  }

  function render() {
    drawLoop();
    const box = $("#ag-msgs"); box.innerHTML = "";
    S.msgs.forEach((m) => {
      const d = el("div", { class: `msg ${m.role}` }, el("span", { class: "role" }, m.role === "tool" ? `tool · ${m.name}` : m.role));
      if (m.text) d.append(el("div", { style: m.err ? "color:var(--rose)" : "" }, m.text));
      (m.calls || []).forEach((c) => d.append(el("div", {}, el("span", { class: "tc" }, `↪ ${c.name}(${JSON.stringify(c.args)})`))));
      if (!m.text && !m.calls) d.append(el("i", {}, "(boş)"));
      box.append(d);
    });
    box.scrollTop = box.scrollHeight;
    const st = $("#ag-stats"); st.innerHTML = "";
    [["LLM çağrısı", S.llmCalls], ["araç çağrısı", S.calls], ["mesaj", S.msgs.length], ["toplam girdi token ≈", S.tokIn]].forEach(([k, v]) =>
      st.append(el("span", { class: "chip" }, `${k} `, el("b", { class: "num" }, String(v)))));
    // kod vurgusu
    const lines = highlight(CODE, "py").split("\n");
    const hot = new Set((LINES[S.phase] || []).map((n) => n));
    if (S.phase === "err") LINES.act.forEach((n) => hot.add(n));
    $("#ag-code").innerHTML = lines.map((l, i) => `<span style="display:block;${hot.has(i) ? "background:rgba(255,184,51,.18);box-shadow:inset 3px 0 0 #FFB833" : ""}">${l || " "}</span>`).join("");
    const notes = {
      start: "Geçmişte sadece sistem mesajı ve kullanıcı sorusu var. 'Sonraki adım'a bas.",
      think: "Tüm geçmiş modele gönderildi. Model ya cevap yazar ya araç ister. Token sayacına bak: her turda geçmiş büyüdüğü için girdi maliyeti katlanarak artıyor.",
      decide: "Kodun yaptığı tek kontrol: ai.tool_calls boş mu?",
      act: "Araç senin kodunda çalışıyor. Model sadece isim ve argüman verdi.",
      err: "Araç hata verdi. try/except bunu yakalayıp hata metnini gözlem olarak geçmişe koydu. Model bir sonraki turda bunu okuyacak.",
      observe: "Sonuçlar ToolMessage olarak geçmişe eklendi. Döngü başa dönüyor.",
      final: "tool_calls boş geldi, döngü bitti. " + S.scn.note,
      limit: S.scn.note,
    };
    $("#ag-note").innerHTML = notes[S.phase];
    $("#ag-step").disabled = S.done;
  }

  window.APP.register("agent", () => {
    $("#ag-scn").addEventListener("change", reset);
    $("#ag-max").addEventListener("input", () => { $("#ag-max-v").textContent = $("#ag-max").value; });
    $("#ag-reset").addEventListener("click", reset);
    $("#ag-step").addEventListener("click", advance);
    let playing = false;
    $("#ag-play").addEventListener("click", async () => {
      if (playing) return; playing = true; if (S.done) reset();
      while (advance()) await sleep(850);
      playing = false;
    });
    reset();
  });
})();
