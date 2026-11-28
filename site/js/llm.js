/* Modül 01: tokenizer, sonraki token, context window */
(function () {
  const { $, el, svg, sleep } = window.APP;

  /* ---------------------------------------------------------------- tokenizer */
  const EKLER = ["larımızın", "lerimizin", "larımız", "lerimiz", "larının", "lerinin", "ları", "leri", "ların", "lerin", "lar", "ler",
    "ımızın", "imizin", "ımız", "imiz", "umuz", "ümüz", "ıyoruz", "iyoruz", "uyoruz", "üyoruz", "yoruz", "yor", "ıyor", "iyor",
    "nın", "nin", "nun", "nün", "ın", "in", "un", "ün", "dan", "den", "tan", "ten", "da", "de", "ta", "te", "ya", "ye",
    "ını", "ini", "ı", "i", "u", "ü", "mak", "mek", "dı", "di", "du", "dü", "lı", "li", "lu", "lü", "sı", "si", "su", "sü"];
  const KOKLER = ["elektrik", "kamyon", "batarya", "gece", "depo", "şarj", "ed", "araç", "filo", "rota", "teslimat", "sipariş", "merhaba", "istasyon", "model", "agent", "token"];
  function hash(s) { let h = 2166136261; for (const c of s) { h ^= c.codePointAt(0); h = Math.imul(h, 16777619); } return (h >>> 0) % 100000; }
  function tokenize(text) {
    const out = [];
    const parts = text.match(/\s+|[A-Za-zÇĞİÖŞÜçğıöşü]+|\d+|[^\sA-Za-zÇĞİÖŞÜçğıöşü\d]/g) || [];
    let lead = "";
    for (const p of parts) {
      if (/^\s+$/.test(p)) { lead = "▁"; continue; }
      if (/^\d+$/.test(p)) { for (let i = 0; i < p.length; i += 3) { out.push(lead + p.slice(i, i + 3)); lead = ""; } continue; }
      if (!/[A-Za-zÇĞİÖŞÜçğıöşü]/.test(p)) { out.push(lead + p); lead = ""; continue; }
      const isTr = /[çğıöşüÇĞİÖŞÜ]/.test(p) || /(lar|ler|ın|in|yor|dan|den|ımız)$/i.test(p) || p.length > 9;
      if (!isTr && p.length <= 8) { out.push(lead + p); lead = ""; continue; }
      let w = p.toLowerCase(); const tail = [];
      let guard = 0;
      while (w.length > 3 && guard++ < 6) {
        const kok = KOKLER.find((k) => w === k);
        if (kok) break;
        const ek = EKLER.find((e) => w.endsWith(e) && w.length - e.length >= 3);
        if (!ek) break;
        tail.unshift(ek); w = w.slice(0, -ek.length);
      }
      const pieces = [];
      if (w.length > 7 && !KOKLER.includes(w)) { pieces.push(w.slice(0, Math.ceil(w.length / 2)), w.slice(Math.ceil(w.length / 2))); } else pieces.push(w);
      const all = [...pieces, ...tail];
      // orijinal büyük/küçük harfi koru
      let idx = 0;
      all.forEach((t, i) => { const orig = p.slice(idx, idx + t.length); idx += t.length; out.push((i === 0 ? lead : "") + orig); });
      lead = "";
    }
    return out;
  }
  const PALET = ["--cobalt-soft", "--amber-soft", "--mint-soft", "--violet-soft", "--rose-soft"];
  function renderTok() {
    const txt = $("#tok-in").value;
    const toks = tokenize(txt);
    const box = $("#tok-out"); box.innerHTML = "";
    toks.forEach((t, i) => {
      box.append(el("span", { title: `id ${hash(t)}`, style: `background:var(${PALET[i % PALET.length]});border:1px solid var(--line);border-radius:5px;padding:2px 5px;white-space:pre` }, t.replace("▁", "·")));
    });
    const kelime = (txt.match(/\S+/g) || []).length;
    $("#tok-stats").innerHTML = "";
    [["karakter", txt.length], ["kelime", kelime], ["token", toks.length], ["token / kelime", kelime ? (toks.length / kelime).toFixed(2) : "0"]]
      .forEach(([k, v]) => $("#tok-stats").append(el("span", { class: "chip" }, `${k}: `, el("b", { class: "num" }, String(v)))));
  }

  /* ---------------------------------------------------------------- sonraki token */
  // Elle hazırlanmış küçük bir "dil modeli": her bağlamda aday token'lar ve logit'leri
  const LM = {
    "": [["Elektrikli", 3.2], ["Filomuzdaki", 2.4], ["Bu", 1.9], ["Yarın", 1.2], ["Kedi", -0.5]],
    "Elektrikli": [[" kamyonun", 3.0], [" araçların", 2.6], [" filonun", 1.5], [" süpürgenin", -0.2], [" gitarın", -1.2]],
    "Filomuzdaki": [[" araçların", 3.0], [" kamyonun", 2.0], [" sürücülerin", 1.4]],
    "Bu": [[" kamyonun", 2.2], [" sabah", 1.8], [" rota", 1.1]],
    "Yarın": [[" sabah", 2.8], [" kamyonun", 1.0]],
    "Kedi": [[" kamyonun", 0.5], [" mama", 2.5]],
    "kamyonun": [[" bataryası", 3.1], [" menzili", 2.7], [" şoförü", 1.6], [" rengi", 0.2], [" ruhu", -1.0]],
    "araçların": [[" bataryası", 2.9], [" menzili", 2.6], [" konumu", 1.8]],
    "filonun": [[" menzili", 2.2], [" bataryası", 2.0]],
    "süpürgenin": [[" bataryası", 2.5]], "gitarın": [[" teli", 2.5]], "sürücülerin": [[" molası", 2.8]],
    "sabah": [[" şarj", 2.5], [" yola", 2.3]], "rota": [[" uzun", 2.0]], "mama": [[" bitti.", 3.0]],
    "bataryası": [[" yüzde", 2.6], [" gece", 2.2], [" hızla", 1.9], [" bitti", 1.5], [" mutlu", -1.3]],
    "menzili": [[" soğukta", 2.7], [" yükle", 2.4], [" yaklaşık", 2.2], [" dün", 0.3]],
    "şoförü": [[" mola", 2.5], [" yola", 1.5]], "rengi": [[" mavi.", 2.5]], "ruhu": [[" yok.", 2.0]], "konumu": [[" Tuzla.", 2.8]],
    "molası": [[" bitti.", 2.5]], "teli": [[" koptu.", 2.5]],
    "yüzde": [[" 18'e", 2.6], [" 80'e", 2.5], [" 100'e", 1.2]],
    "gece": [[" depoda", 3.0], [" boyunca", 2.0]],
    "hızla": [[" azalıyor.", 3.0], [" doluyor.", 2.1]],
    "bitti": [[" mi?", 2.0], [".", 2.4]],
    "soğukta": [[" düşer.", 3.2], [" artar.", 0.6]],
    "yükle": [[" azalır.", 3.0], [" artar.", 0.9]],
    "yaklaşık": [[" 400", 2.4], [" 500", 2.2]],
    "18'e": [[" düştü.", 3.2]], "80'e": [[" doldu.", 2.8], [" çıktı.", 2.4]], "100'e": [[" doldu.", 2.6]],
    "depoda": [[" doluyor.", 2.8], [" şarj", 2.0]], "boyunca": [[" doldu.", 2.5]],
    "400": [[" km.", 3.0]], "500": [[" km.", 3.0]], "yola": [[" çıkar.", 2.8]], "mola": [[" verir.", 2.8]], "şarj": [[" olur.", 2.5], [" edilir.", 2.4]],
    "uzun": [[" sürer.", 2.5]], "dün": [[" düştü.", 2.0]],
  };
  let ntToks = [];
  let ntRunning = false;
  const lastWord = () => (ntToks.length ? ntToks[ntToks.length - 1].trim().replace(/[.?]$/, "") : "");
  const finished = () => ntToks.length && /[.?]$/.test(ntToks[ntToks.length - 1]);
  function dist() {
    const T = +$("#nt-temp").value, P = +$("#nt-topp").value;
    const cands = LM[lastWord()] || [];
    if (!cands.length) return [];
    let probs;
    if (T < 0.02) { const mx = Math.max(...cands.map((c) => c[1])); probs = cands.map((c) => (c[1] === mx ? 1 : 0)); }
    else { const ex = cands.map((c) => Math.exp(c[1] / T)); const s = ex.reduce((a, b) => a + b, 0); probs = ex.map((e) => e / s); }
    const order = probs.map((p, i) => [p, i]).sort((a, b) => b[0] - a[0]);
    let acc = 0; const keep = new Set();
    for (const [p, i] of order) { if (acc < P || keep.size === 0) { keep.add(i); acc += p; } }
    const z = [...keep].reduce((s, i) => s + probs[i], 0);
    return cands.map((c, i) => ({ tok: c[0], logit: c[1], p: probs[i], kept: keep.has(i), pn: keep.has(i) ? probs[i] / z : 0 }));
  }
  function drawBars(highlight) {
    const s = $("#nt-bars"); s.innerHTML = "";
    const d = dist();
    if (!d.length) { s.append(svg("text", { x: 210, y: 130, "text-anchor": "middle", class: "muted" }, "Cümle bitti. Baştan başlat.")); return; }
    const rowH = 44, x0 = 120, W = 270;
    d.sort((a, b) => b.p - a.p).forEach((c, i) => {
      const y = 14 + i * rowH;
      const g = svg("g", { opacity: c.kept ? 1 : 0.35 });
      g.append(svg("text", { x: x0 - 10, y: y + 18, "text-anchor": "end", class: "mono", "font-size": 13 }, `"${c.tok.trim()}"`));
      g.append(svg("rect", { x: x0, y: y + 4, width: W, height: 22, rx: 5, fill: "var(--surface-2)" }));
      g.append(svg("rect", { x: x0, y: y + 4, width: Math.max(2, W * c.pn), height: 22, rx: 5, fill: c.tok === highlight ? "var(--amber)" : "var(--cobalt)", style: "transition:width .35s" }));
      g.append(svg("text", { x: x0 + 6, y: y + 37, class: "muted mono", "font-size": 10 }, `logit ${c.logit.toFixed(1)}  ·  p ${(c.p * 100).toFixed(1)}%${c.kept ? "" : "  · top-p dışı"}`));
      g.append(svg("text", { x: x0 + W + 4, y: y + 20, "font-size": 12, class: "mono" }, `${(c.pn * 100).toFixed(0)}%`));
      s.append(g);
    });
    s.setAttribute("viewBox", `0 0 420 ${Math.max(120, 20 + d.length * rowH)}`);
  }
  function drawText() {
    const box = $("#nt-text"); box.innerHTML = "";
    if (!ntToks.length) box.append(el("span", { style: "color:var(--ink-3)" }, "Boş bağlam. İlk token'ı üret…"));
    ntToks.forEach((t, i) => box.append(el("span", { style: i === ntToks.length - 1 ? "background:var(--amber-soft);border-radius:4px" : "" }, t)));
    if (!finished()) box.append(el("span", { style: "display:inline-block;width:8px;height:1.1em;background:var(--cobalt);vertical-align:-2px;margin-left:2px;animation:blink 1s steps(2) infinite" }));
    const T = +$("#nt-temp").value;
    $("#nt-note").textContent = T < 0.02
      ? "T = 0: greedy decoding. Her seferinde en yüksek logit seçilir, çıktı deterministik olur. Agent'lar ve tool calling için tercih edilir."
      : T > 1.3 ? "Yüksek temperature: dağılım düzleşti, düşük olasılıklı tuhaf token'lar da şans buluyor. Yaratıcı ama güvenilmez."
        : "Orta temperature: olası token'lar arasından örnekleme yapılır. Aynı prompt farklı çalıştırmalarda farklı çıktı verebilir.";
  }
  function sample() {
    const d = dist().filter((c) => c.kept);
    if (!d.length) return null;
    let r = Math.random(), acc = 0;
    for (const c of d) { acc += c.pn; if (r <= acc) return c.tok; }
    return d[d.length - 1].tok;
  }
  async function step() {
    if (finished()) return false;
    const t = sample(); if (!t) return false;
    drawBars(t); await sleep(380);
    ntToks.push(t); drawText(); drawBars();
    return true;
  }

  /* ---------------------------------------------------------------- context window */
  const cw = { turns: 1, summary: 0 };
  function drawCW() {
    const total = +$("#cw-model").value;
    const tools = +$("#cw-tools").value, docs = +$("#cw-docs").value;
    $("#cw-tools-v").textContent = tools; $("#cw-docs-v").textContent = docs;
    const segs = [
      ["sistem prompt", 450, "--ink-3"],
      ["araç şemaları", tools * 180, "--violet"],
      ["özet", cw.summary, "--mint"],
      ["sohbet geçmişi", cw.turns * 620, "--cobalt"],
      ["RAG parçaları", docs * 350, "--amber"],
      ["çıktı rezervi", 1500, "--rose"],
    ];
    const used = segs.reduce((a, s) => a + s[1], 0);
    const s = $("#cw-svg"); s.innerHTML = "";
    const W = 880, x0 = 10; let x = x0;
    const scale = W / Math.max(total, used);
    s.append(svg("rect", { x: x0, y: 20, width: W * Math.min(1, total / Math.max(total, used)), height: 40, rx: 8, fill: "var(--surface-2)", stroke: "var(--line)" }));
    segs.forEach(([name, v, c]) => {
      if (!v) return;
      const w = v * scale;
      s.append(svg("rect", { x, y: 20, width: Math.max(1, w), height: 40, fill: `var(${c})`, opacity: 0.85 }, svg("title", {}, `${name}: ${v.toLocaleString("tr-TR")} token`)));
      x += w;
    });
    if (used > total) {
      const lx = x0 + total * scale;
      s.append(svg("line", { x1: lx, x2: lx, y1: 10, y2: 70, stroke: "var(--rose)", "stroke-width": 3 }));
      s.append(svg("text", { x: lx - 6, y: 84, "text-anchor": "end", fill: "var(--rose)", "font-size": 13, "font-weight": 700 }, "pencere sınırı"));
    }
    let lx = x0;
    segs.forEach(([name, v, c]) => { s.append(svg("rect", { x: lx, y: 96, width: 10, height: 10, rx: 2, fill: `var(${c})` })); s.append(svg("text", { x: lx + 14, y: 105, "font-size": 12, class: "muted" }, name)); lx += 140; });
    const pct = (used / total) * 100;
    $("#cw-note").innerHTML = `Kullanılan: <b class="num">${used.toLocaleString("tr-TR")}</b> / ${total.toLocaleString("tr-TR")} token (<b class="num">%${pct.toFixed(1)}</b>). ` +
      (used > total ? `<b style="color:var(--rose)">Taştı!</b> Ya en eski mesajlar kırpılacak (bilgi kaybı) ya da <b>özetlenecek</b>. LangChain'de <code>SummarizationMiddleware</code> tam bunu yapar.`
        : pct > 70 ? "Dolmaya yakın. Uzun context modeli yavaşlatır ve maliyeti artırır. Ayrıca ortadaki bilgiler daha kolay \"unutulur\" (lost in the middle)."
          : "Rahat. Ama dikkat et: her turda <i>tüm</i> bu token'lar yeniden gönderiliyor ve faturalandırılıyor.");
  }

  window.APP.register("llm", () => {
    $("#tok-in").addEventListener("input", renderTok); renderTok();
    const tv = () => { $("#nt-temp-v").textContent = (+$("#nt-temp").value).toFixed(2); $("#nt-topp-v").textContent = (+$("#nt-topp").value).toFixed(2); drawBars(); drawText(); };
    $("#nt-temp").addEventListener("input", tv); $("#nt-topp").addEventListener("input", tv);
    $("#nt-step").addEventListener("click", () => { if (!ntRunning) step(); });
    $("#nt-auto").addEventListener("click", async () => { if (ntRunning) return; ntRunning = true; let g = 0; while (g++ < 12 && (await step())) await sleep(150); ntRunning = false; });
    $("#nt-reset").addEventListener("click", () => { ntToks = []; drawText(); drawBars(); });
    tv();
    ["cw-model", "cw-tools", "cw-docs"].forEach((id) => $("#" + id).addEventListener("input", drawCW));
    $("#cw-turn").addEventListener("click", () => { cw.turns += 4; drawCW(); });
    $("#cw-sum").addEventListener("click", () => { if (cw.turns > 3) { cw.summary += 400; cw.turns = 2; } drawCW(); });
    $("#cw-reset").addEventListener("click", () => { cw.turns = 1; cw.summary = 0; drawCW(); });
    drawCW();
  });
  const st = document.createElement("style"); st.textContent = "@keyframes blink{50%{opacity:0}}"; document.head.append(st);
})();
