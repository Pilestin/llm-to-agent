/* 3B sahneler: ekosistem haritası (giriş) ve embedding uzayı (RAG). three.js r128 global THREE kullanır. */
(function () {
  const { $, el, cssVar, codeBlock } = window.APP;
  const hasGL = () => typeof window.THREE !== "undefined";

  function fallback(canvas, msg) {
    const p = el("div", { class: "callout amber", style: "margin:12px" }, msg);
    canvas.replaceWith(p);
  }

  /* basit orbit kontrolü */
  function orbit(canvas, camera, target, { dist = 12, minD = 5, maxD = 26, onChange } = {}) {
    const st = { th: 0.6, ph: 1.15, d: dist, drag: false, x: 0, y: 0, moved: 0 };
    const apply = () => {
      camera.position.set(target.x + st.d * Math.sin(st.ph) * Math.sin(st.th), target.y + st.d * Math.cos(st.ph), target.z + st.d * Math.sin(st.ph) * Math.cos(st.th));
      camera.lookAt(target); onChange && onChange();
    };
    canvas.addEventListener("pointerdown", (e) => { st.drag = true; st.x = e.clientX; st.y = e.clientY; st.moved = 0; canvas.setPointerCapture(e.pointerId); canvas.style.cursor = "grabbing"; });
    canvas.addEventListener("pointermove", (e) => {
      if (!st.drag) return;
      const dx = e.clientX - st.x, dy = e.clientY - st.y; st.x = e.clientX; st.y = e.clientY; st.moved += Math.abs(dx) + Math.abs(dy);
      st.th -= dx * 0.008; st.ph = Math.min(2.8, Math.max(0.25, st.ph - dy * 0.008)); apply();
    });
    canvas.addEventListener("pointerup", () => { st.drag = false; canvas.style.cursor = "grab"; });
    canvas.addEventListener("wheel", (e) => { e.preventDefault(); st.d = Math.min(maxD, Math.max(minD, st.d * (1 + Math.sign(e.deltaY) * 0.08))); apply(); }, { passive: false });
    apply();
    return st;
  }

  function textSprite(text, color, size = 46, bg = null) {
    const c = document.createElement("canvas"); const ctx = c.getContext("2d");
    const font = `600 ${size}px "IBM Plex Sans", "Segoe UI", sans-serif`;
    ctx.font = font; const w = Math.ceil(ctx.measureText(text).width) + 28; c.width = w; c.height = size + 26;
    ctx.font = font;
    if (bg) { ctx.fillStyle = bg; ctx.beginPath(); const r = 14; ctx.moveTo(r, 0); ctx.arcTo(w, 0, w, c.height, r); ctx.arcTo(w, c.height, 0, c.height, r); ctx.arcTo(0, c.height, 0, 0, r); ctx.arcTo(0, 0, w, 0, r); ctx.fill(); }
    ctx.fillStyle = color; ctx.textBaseline = "middle"; ctx.fillText(text, 14, c.height / 2 + 2);
    const tex = new THREE.CanvasTexture(c); tex.minFilter = THREE.LinearFilter;
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false }));
    sp.scale.set(w / 110, c.height / 110, 1);
    return sp;
  }

  function sizeRenderer(renderer, camera, canvas) {
    const w = canvas.clientWidth, h = canvas.clientHeight;
    if (canvas.width !== Math.floor(w * renderer.getPixelRatio()) || canvas.height !== Math.floor(h * renderer.getPixelRatio())) {
      renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix();
    }
  }

  /* ================================================================ ekosistem */
  const ECO = [
    { n: "LangGraph", r: 0, c: "--amber", s: 0.9, k: "çalışma zamanı", d: "State makinesi motoru. Düğümler, kenarlar, döngüler, checkpoint, interrupt, streaming. Diğer her şey bunun etrafında döner. create_agent de içeride bir LangGraph grafiği üretir." },
    { n: "LangChain", r: 3.2, a: 0, y: 0.6, c: "--cobalt", s: 0.55, k: "bileşenler", d: "Modeller, mesajlar, prompt'lar, araçlar, retriever'lar için ortak arayüz. create_agent ve middleware de burada. Sağlayıcıyı değiştirmek tek satır." },
    { n: "LangSmith", r: 3.2, a: 2.1, y: -0.4, c: "--violet", s: 0.55, k: "gözlem", d: "Trace, dataset, evaluator, experiment, online izleme. LangChain olmadan da (@traceable ile) kullanılabilir." },
    { n: "Middleware", r: 3.2, a: 4.2, y: 0.2, c: "--mint", s: 0.42, k: "langchain v1", d: "before_model, wrap_tool_call gibi kancalar. Özetleme, insan onayı, limit, retry, PII maskeleme." },
    { n: "Ollama", r: 5.6, a: 0.5, y: 1.6, c: "--ink-2", s: 0.32, k: "model sağlayıcı", d: "Yerel model çalıştırıcı. Bu atölyede qwen3:8b. langchain-ollama paketiyle ChatOllama." },
    { n: "Claude", r: 5.6, a: 1.3, y: -1.4, c: "--ink-2", s: 0.32, k: "model sağlayıcı", d: "langchain-anthropic → ChatAnthropic. init_chat_model('anthropic:claude-sonnet-5-5')." },
    { n: "OpenAI", r: 5.6, a: 2.2, y: 1.2, c: "--ink-2", s: 0.32, k: "model sağlayıcı", d: "langchain-openai → ChatOpenAI. Aynı arayüz, farklı paket." },
    { n: "Araçlar / MCP", r: 5.6, a: 3.0, y: -1.0, c: "--amber", s: 0.34, k: "eylem", d: "@tool ile yazdığın fonksiyonlar ya da MCP sunucularından gelen araçlar (langchain-mcp-adapters)." },
    { n: "Vektör DB", r: 5.6, a: 3.8, y: 1.5, c: "--cobalt", s: 0.32, k: "RAG", d: "InMemoryVectorStore, Chroma, pgvector, Qdrant… Retriever arayüzüyle bağlanır." },
    { n: "Checkpointer", r: 5.6, a: 4.6, y: -1.5, c: "--mint", s: 0.32, k: "kalıcılık", d: "InMemorySaver, SqliteSaver, PostgresSaver. Thread hafızası ve zamanda yolculuk." },
    { n: "Studio", r: 5.6, a: 5.4, y: 0.9, c: "--violet", s: 0.32, k: "geliştirici aracı", d: "langgraph dev ile açılan görsel hata ayıklayıcı. Grafiği adım adım çalıştır, state'i düzenle." },
  ];
  function initEco() {
    const canvas = $("#eco-canvas");
    if (!hasGL()) return fallback(canvas, "3B sahne yüklenemedi (three.js CDN'e erişilemiyor). İçerik aşağıda aynen duruyor.");
    let renderer;
    try { renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true }); } catch (e) { return fallback(canvas, "Bu tarayıcı WebGL desteklemiyor."); }
    renderer.setPixelRatio(Math.min(2, devicePixelRatio));
    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(45, 1, 0.1, 100);
    const group = new THREE.Group(); scene.add(group);
    scene.add(new THREE.AmbientLight(0xffffff, 0.75));
    const dl = new THREE.DirectionalLight(0xffffff, 0.6); dl.position.set(5, 8, 6); scene.add(dl);
    const meshes = [];
    const build = () => {
      while (group.children.length) group.remove(group.children[0]);
      meshes.length = 0;
      const lineCol = new THREE.Color(cssVar("--ink-3"));
      [3.2, 5.6].forEach((r) => {
        const pts = []; for (let i = 0; i <= 96; i++) { const a = (i / 96) * Math.PI * 2; pts.push(new THREE.Vector3(Math.cos(a) * r, 0, Math.sin(a) * r)); }
        group.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), new THREE.LineBasicMaterial({ color: lineCol, transparent: true, opacity: 0.35 })));
      });
      ECO.forEach((e) => {
        const col = new THREE.Color(cssVar(e.c));
        const pos = e.r ? new THREE.Vector3(Math.cos(e.a) * e.r, e.y, Math.sin(e.a) * e.r) : new THREE.Vector3(0, 0, 0);
        const m = new THREE.Mesh(e.r ? new THREE.SphereGeometry(e.s, 32, 20) : new THREE.IcosahedronGeometry(e.s, 1),
          new THREE.MeshStandardMaterial({ color: col, roughness: 0.45, metalness: 0.1, flatShading: !e.r, emissive: col, emissiveIntensity: 0.12 }));
        m.position.copy(pos); m.userData = e; group.add(m); meshes.push(m);
        if (e.r) group.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(0, 0, 0), pos]), new THREE.LineBasicMaterial({ color: lineCol, transparent: true, opacity: 0.25 })));
        const sp = textSprite(e.n, cssVar("--ink"), e.r ? 40 : 54); sp.position.copy(pos).add(new THREE.Vector3(0, e.s + 0.45, 0)); group.add(sp);
      });
    };
    build();
    const ctl = orbit(canvas, camera, new THREE.Vector3(0, 0, 0), { dist: 14 });
    const ray = new THREE.Raycaster(), mouse = new THREE.Vector2();
    canvas.addEventListener("click", (ev) => {
      if (ctl.moved > 6) return;
      const r = canvas.getBoundingClientRect(); mouse.set(((ev.clientX - r.left) / r.width) * 2 - 1, -((ev.clientY - r.top) / r.height) * 2 + 1);
      ray.setFromCamera(mouse, camera);
      const hit = ray.intersectObjects(meshes)[0];
      if (hit) { const e = hit.object.userData; const info = $("#eco-info"); info.innerHTML = ""; info.append(el("span", { class: "k" }, e.k), el("h4", {}, e.n), el("p", {}, e.d)); }
    });
    document.addEventListener("themechange", build);
    matchMedia("(prefers-color-scheme: dark)").addEventListener?.("change", build);
    let visible = true;
    document.addEventListener("viewchange", (e) => (visible = e.detail === "giris"));
    const still = window.APP.reduced();
    (function loop() {
      requestAnimationFrame(loop);
      if (!visible) return;
      sizeRenderer(renderer, camera, canvas);
      if (!still && !ctl.drag) group.rotation.y += 0.0022;
      renderer.render(scene, camera);
    })();
  }

  /* ================================================================ embedding uzayı */
  const TOPICS = [
    { id: "sarj", ad: "şarj", c: "--cobalt", dir: [1, 0.25, 0.1], kw: ["şarj", "batarya", "dc", "ac", "kw", "kwh", "dolu", "doldur", "hızlı", "istasyon", "soket", "%80", "yüzde", "enerji", "elektrik"] },
    { id: "soguk", ad: "soğuk zincir", c: "--mint", dir: [0.2, 1, -0.2], kw: ["soğuk", "zincir", "reefer", "dondur", "sıcaklık", "derece", "taze", "gıda", "karantina", "ilaç", "eczane"] },
    { id: "surucu", ad: "sürücü", c: "--amber", dir: [-0.6, 0.3, 0.9], kw: ["sürücü", "mola", "saat", "kesintisiz", "dinlen", "vardiya", "yorgun", "çalışma"] },
    { id: "kaza", ad: "kaza ve güvenlik", c: "--rose", dir: [-0.9, -0.3, -0.4], kw: ["kaza", "112", "acil", "yangın", "voltaj", "kablo", "güvenlik", "yaralı", "turuncu", "arıza"] },
    { id: "ik", ad: "İK", c: "--violet", dir: [0.1, -1, 0.3], kw: ["izin", "maaş", "ik", "portal", "bordro", "tatil", "personel", "yıllık"] },
    { id: "rota", ad: "rota", c: "--ink-2", dir: [0.6, -0.3, -1], kw: ["rota", "teslimat", "mesafe", "km", "yol", "güzergah", "trafik", "menzil", "sipariş", "planla"] },
  ];
  const DOCS = [
    ["sarj", "Gündüz DC hızlı şarj yalnızca batarya %20'nin altındaysa kullanılır."], ["sarj", "Araçlar gece 22:00–06:00 arası depoda AC şarj edilir."], ["sarj", "DC hızlı şarjda hedef seviye %80'dir."],
    ["sarj", "%80 üzeri şarj yavaştır ve batarya ömrünü kısaltır."], ["sarj", "Megawatt (MCS) istasyonları acil durumlar için ayrılmıştır."], ["sarj", "Şarj soketi rezervasyonu dispeçer onayı gerektirir."],
    ["soguk", "Reefer ünitesi saatte ortalama 4 kWh tüketir."], ["soguk", "Dondurulmuş ürünler -18°C'de taşınır."], ["soguk", "Taze ürünler +2 ile +8°C arasında taşınır."],
    ["soguk", "Sıcaklık sapması 15 dakikayı geçerse sevkiyat karantinaya alınır."], ["soguk", "İlaç sevkiyatlarında sıcaklık kaydı her 5 dakikada alınır."],
    ["surucu", "Sürücü 4,5 saat kesintisiz sürüşten sonra 45 dakika mola verir."], ["surucu", "Mola sırasında araç şarj edilebiliyorsa planlama buna göre yapılır."], ["surucu", "Günlük sürüş süresi 9 saati geçemez."], ["surucu", "Gece vardiyasında iki sürücü dönüşümlü çalışır."],
    ["kaza", "Kaza halinde önce 112 aranır, sonra operasyon hattı 4455 bilgilendirilir."], ["kaza", "Yüksek voltaj bataryalı araçlarda turuncu kablolara dokunulmaz."], ["kaza", "Batarya yangınında su değil özel söndürücü kullanılır."], ["kaza", "Arızalı araç için yol yardım çağrısı uygulamadan açılır."],
    ["ik", "Yıllık izin talepleri en az 2 hafta önceden İK portalından yapılır."], ["ik", "Bordrolar her ayın 15'inde yayımlanır."], ["ik", "Fazla mesai talebi yönetici onayına tabidir."],
    ["rota", "Rota planında yük ağırlığı tüketimi ton başına yaklaşık %1 artırır."], ["rota", "Teslimat sırası zaman pencerelerine göre optimize edilir."], ["rota", "Varışta en az %15 şarj kalacak şekilde rota planlanır."], ["rota", "Köprü geçişleri yoğun saatlerde 40 dakika gecikme ekler."],
  ];
  const norm = (v) => { const l = Math.hypot(...v) || 1; return v.map((x) => x / l); };
  const cos = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  function rng(seed) { let s = seed; return () => ((s = (s * 16807) % 2147483647) / 2147483647); }
  function embedDocs() {
    const r = rng(7);
    return DOCS.map(([t, txt]) => {
      const T = TOPICS.find((x) => x.id === t);
      const d = norm(T.dir);
      const v = norm([d[0] + (r() - 0.5) * 0.55, d[1] + (r() - 0.5) * 0.55, d[2] + (r() - 0.5) * 0.55]);
      return { t, txt, v, pos: v.map((x) => x * (3.4 + r() * 0.9)) };
    });
  }
  function embedQuery(q) {
    const s = q.toLocaleLowerCase("tr-TR");
    let v = [0, 0, 0], hits = 0;
    TOPICS.forEach((T) => { const n = T.kw.filter((k) => s.includes(k)).length; if (n) { hits += n; const d = norm(T.dir); v = v.map((x, i) => x + d[i] * n); } });
    if (!hits) { const h = [...s].reduce((a, c) => a + c.charCodeAt(0), 0); v = [Math.sin(h), Math.cos(h * 1.3), Math.sin(h * 0.7)]; }
    return { v: norm(v), sure: hits > 0 };
  }

  let RAG;
  function initRag() {
    const canvas = $("#rag-canvas");
    const docs = embedDocs();
    const leg = $("#rag-legend");
    TOPICS.forEach((T) => leg.append(el("span", { class: "chip", style: `border-color:var(${T.c})` }, el("i", { style: `width:8px;height:8px;border-radius:50%;background:var(${T.c});display:inline-block` }), T.ad)));
    ["Gündüz hızlı şarja ne zaman girebilirim?", "Dondurulmuş ürün kaç derecede taşınır?", "Sürücü ne zaman mola vermeli?", "Kaza olursa kimi ararım?", "Şirketin kuruluş yılı nedir?"].forEach((q) =>
      $("#rag-presets").append(el("button", { class: "btn sm ghost", type: "button", onclick: () => { $("#rag-q").value = q; search(); } }, q)));
    let three = null;
    if (hasGL()) {
      try {
        const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
        renderer.setPixelRatio(Math.min(2, devicePixelRatio));
        const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(45, 1, 0.1, 100);
        scene.add(new THREE.AmbientLight(0xffffff, 0.8)); const dl = new THREE.DirectionalLight(0xffffff, 0.5); dl.position.set(4, 6, 8); scene.add(dl);
        const world = new THREE.Group(); scene.add(world);
        const dyn = new THREE.Group(); scene.add(dyn);
        const meshes = [];
        const build = () => {
          while (world.children.length) world.remove(world.children[0]); meshes.length = 0;
          const axCol = new THREE.Color(cssVar("--ink-3"));
          [[1, 0, 0], [0, 1, 0], [0, 0, 1]].forEach((a) => world.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(...a.map((x) => -x * 5)), new THREE.Vector3(...a.map((x) => x * 5))]), new THREE.LineBasicMaterial({ color: axCol, transparent: true, opacity: 0.3 }))));
          const sph = new THREE.Mesh(new THREE.SphereGeometry(3.8, 24, 16), new THREE.MeshBasicMaterial({ color: axCol, wireframe: true, transparent: true, opacity: 0.06 })); world.add(sph);
          docs.forEach((d, i) => {
            const T = TOPICS.find((x) => x.id === d.t);
            const m = new THREE.Mesh(new THREE.SphereGeometry(0.16, 16, 12), new THREE.MeshStandardMaterial({ color: new THREE.Color(cssVar(T.c)), roughness: 0.5 }));
            m.position.set(...d.pos); m.userData = { i }; world.add(m); meshes.push(m);
          });
          TOPICS.forEach((T) => { const d = norm(T.dir); const sp = textSprite(T.ad, cssVar(T.c), 38); sp.position.set(...d.map((x) => x * 5.1)); world.add(sp); });
        };
        build();
        const ctl = orbit(canvas, camera, new THREE.Vector3(0, 0, 0), { dist: 13, minD: 6, maxD: 24 });
        document.addEventListener("themechange", () => { build(); RAG && RAG.last && search(); });
        let visible = false;
        document.addEventListener("viewchange", (e) => (visible = e.detail === "rag"));
        visible = (location.hash || "").slice(1) === "rag";
        const tip = el("div", { class: "chip", style: "position:absolute;pointer-events:none;display:none;max-width:280px;white-space:normal;background:var(--surface)" });
        canvas.parentElement.append(tip);
        const ray = new THREE.Raycaster(), mouse = new THREE.Vector2();
        canvas.addEventListener("pointermove", (ev) => {
          if (ctl.drag) { tip.style.display = "none"; return; }
          const r = canvas.getBoundingClientRect(); mouse.set(((ev.clientX - r.left) / r.width) * 2 - 1, -((ev.clientY - r.top) / r.height) * 2 + 1);
          ray.setFromCamera(mouse, camera); const hit = ray.intersectObjects(meshes)[0];
          if (hit) { tip.textContent = docs[hit.object.userData.i].txt; tip.style.display = "block"; tip.style.left = `${ev.clientX - r.left + 12}px`; tip.style.top = `${ev.clientY - r.top + 12}px`; } else tip.style.display = "none";
        });
        three = { dyn, meshes, render: () => {}, };
        (function loop() { requestAnimationFrame(loop); if (!visible) return; sizeRenderer(renderer, camera, canvas); if (!window.APP.reduced() && !ctl.drag) world.rotation.y += 0.0015, dyn.rotation.y = world.rotation.y; renderer.render(scene, camera); })();
      } catch (e) { fallback(canvas, "WebGL başlatılamadı. Sonuç listesi yine de çalışıyor."); }
    } else fallback(canvas, "3B sahne için three.js yüklenemedi. Sonuç listesi yine de çalışıyor.");

    function search() {
      const q = $("#rag-q").value.trim(); if (!q) return;
      const k = +$("#rag-k").value;
      const { v, sure } = embedQuery(q);
      // hibrit arama: %85 vektör benzerliği + %15 kelime (kök) örtüşmesi, gerçek sistemlerdeki "hybrid search" gibi
      const kok = (t) => new Set((t.toLocaleLowerCase("tr-TR").match(/[a-zçğıöşü0-9%]+/g) || []).filter((w) => w.length > 2).map((w) => w.slice(0, 5)));
      const qk = kok(q);
      const lex = (txt) => { const dk = kok(txt); let n = 0; qk.forEach((w) => dk.has(w) && n++); return qk.size ? n / qk.size : 0; };
      const scored = docs.map((d, i) => ({ ...d, i, s: 0.85 * cos(v, d.v) + 0.15 * lex(d.txt) })).sort((a, b) => b.s - a.s);
      const top = scored.slice(0, k);
      RAG = { last: q };
      const box = $("#rag-res"); box.innerHTML = "";
      top.forEach((d) => {
        const T = TOPICS.find((x) => x.id === d.t);
        const weak = d.s < 0.65;
        box.append(el("div", { class: "msg", style: `border-color:var(${T.c})` }, el("span", { class: "role", style: `color:var(${T.c})` }, `${T.ad} · ${d.s.toFixed(3)}${weak ? " · zayıf eşleşme" : ""}`), d.txt));
      });
      const ctx = top.map((d) => `[${TOPICS.find((x) => x.id === d.t).ad}] ${d.txt}`).join("\n");
      const p = $("#rag-prompt"); p.innerHTML = "";
      p.append(codeBlock(`# prompt'a giden bağlam\nBAĞLAM:\n${ctx}\n\nSORU: ${q}\n# Bağlamda yoksa "Bilmiyorum" de.`, { lang: "bash", file: sure ? "RAG prompt" : "RAG prompt · sorgu hiçbir konuyla eşleşmedi, benzerlikler düşük. Model 'Bilmiyorum' demeli" }));
      if (three) {
        const { dyn } = three;
        while (dyn.children.length) dyn.remove(dyn.children[0]);
        const qpos = v.map((x) => x * 4.2);
        const qm = new THREE.Mesh(new THREE.OctahedronGeometry(0.32), new THREE.MeshStandardMaterial({ color: new THREE.Color(cssVar("--amber")), emissive: new THREE.Color(cssVar("--amber")), emissiveIntensity: 0.35 }));
        qm.position.set(...qpos); dyn.add(qm);
        const ql = textSprite("sorgu", cssVar("--amber"), 40); ql.position.set(qpos[0], qpos[1] + 0.7, qpos[2]); dyn.add(ql);
        top.forEach((d) => {
          dyn.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(...qpos), new THREE.Vector3(...d.pos)]), new THREE.LineBasicMaterial({ color: new THREE.Color(cssVar("--amber")) })));
          const ring = new THREE.Mesh(new THREE.SphereGeometry(0.27, 16, 12), new THREE.MeshBasicMaterial({ color: new THREE.Color(cssVar("--amber")), wireframe: true })); ring.position.set(...d.pos); dyn.add(ring);
        });
        dyn.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(0, 0, 0), new THREE.Vector3(...qpos)]), new THREE.LineDashedMaterial({ color: new THREE.Color(cssVar("--amber")), dashSize: 0.2, gapSize: 0.15 })).computeLineDistances());
      }
    }
    $("#rag-go").addEventListener("click", search);
    $("#rag-q").addEventListener("keydown", (e) => { if (e.key === "Enter") search(); });
    $("#rag-k").addEventListener("input", () => { $("#rag-k-v").textContent = $("#rag-k").value; search(); });
    search();

    /* chunking */
    const TEXT = "Filo şarj politikası: Araçlar gece 22:00-06:00 arası depoda AC şarj edilir. Gündüz DC hızlı şarj sadece batarya %20'nin altına düştüğünde ve rota bitirilemeyecekse kullanılır. DC hızlı şarjda hedef seviye %80'dir. %80 üzeri şarj hem yavaştır hem de batarya ömrünü kısaltır. Soğuk zincir yüklerinde reefer ünitesi saatte ortalama 4 kWh tüketir; rota planlanırken bu ek tüketim menzil hesabına eklenmelidir.";
    const COLS = ["--cobalt-soft", "--amber-soft", "--mint-soft", "--violet-soft", "--rose-soft"];
    const chunk = () => {
      const size = +$("#ch-size").value, ov = Math.min(+$("#ch-ov").value, size - 10);
      $("#ch-size-v").textContent = size; $("#ch-ov-v").textContent = ov;
      const chunks = []; for (let i = 0; i < TEXT.length; i += size - ov) { chunks.push([i, Math.min(TEXT.length, i + size)]); if (i + size >= TEXT.length) break; }
      $("#ch-count").textContent = `${chunks.length} parça`;
      const out = $("#ch-out"); out.innerHTML = "";
      chunks.forEach(([a, b], ci) => {
        const prevEnd = ci ? chunks[ci - 1][1] : a;
        const ovText = ci ? TEXT.slice(a, Math.min(prevEnd, b)) : "";
        const rest = TEXT.slice(ci ? Math.min(prevEnd, b) : a, b);
        out.append(el("span", { style: `background:var(${COLS[ci % COLS.length]});border-radius:4px;padding:1px 2px;margin-right:3px;box-decoration-break:clone;-webkit-box-decoration-break:clone` },
          el("b", { class: "mono", style: "font-size:.7rem;color:var(--ink-3);margin-right:4px" }, `#${ci + 1}`),
          ovText ? el("u", { style: "text-decoration-color:var(--rose);text-decoration-thickness:2px", title: "örtüşen kısım" }, ovText) : null, rest));
      });
    };
    $("#ch-size").addEventListener("input", chunk); $("#ch-ov").addEventListener("input", chunk); chunk();
  }

  window.APP.register("giris", initEco);
  window.APP.register("rag", initRag);
})();
