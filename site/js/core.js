/* Agent Atölyesi: çekirdek: yönlendirme, tema, ilerleme, quiz, kod renklendirme, yardımcılar */
(function () {
  const VIEWS = ["giris", "llm", "tools", "agent", "langchain", "langgraph", "hafiza", "rag", "multi", "langsmith", "frameworkler", "proje"];
  const inits = {};
  const started = new Set();
  const KEY = "agent-atolyesi-v1";

  const store = {
    get() { try { return JSON.parse(localStorage.getItem(KEY)) || { done: {} }; } catch (e) { return { done: {} }; } },
    set(v) { try { localStorage.setItem(KEY, JSON.stringify(v)); } catch (e) { /* depolama kapalı olabilir */ } },
  };

  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
  const el = (tag, attrs = {}, ...kids) => {
    const n = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs)) {
      if (k === "class") n.className = v;
      else if (k === "html") n.innerHTML = v;
      else if (k.startsWith("on")) n.addEventListener(k.slice(2), v);
      else if (v !== false && v != null) n.setAttribute(k, v);
    }
    for (const c of kids.flat()) if (c != null) n.append(c.nodeType ? c : document.createTextNode(c));
    return n;
  };
  const SVGNS = "http://www.w3.org/2000/svg";
  const svg = (tag, attrs = {}, ...kids) => {
    const n = document.createElementNS(SVGNS, tag);
    for (const [k, v] of Object.entries(attrs)) if (v != null) n.setAttribute(k, v);
    for (const c of kids.flat()) if (c != null) n.append(c.nodeType ? c : document.createTextNode(c));
    return n;
  };
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const reduced = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const cssVar = (name) => getComputedStyle(document.documentElement).getPropertyValue(name).trim();

  /* ---------------------------------------------------------------- Python renklendirici */
  const KW = /\b(from|import|def|class|return|if|elif|else|for|while|in|not|and|or|with|as|try|except|lambda|None|True|False|yield|async|await|is|raise|pass|break|continue)\b/g;
  function highlight(code, lang) {
    // tırnaklar kaçırılmıyor (pre içinde güvenli) ki string regex'i çalışsın
    let s = String(code).replace(/[&<>]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;" }[c]));
    const slots = [];
    // yer tutucu: rakam/harf içermeyen özel alan karakterleri; sonraki regex'ler içine dokunamaz
    const enc = (n) => String(n).split("").map((d) => String.fromCharCode(0xe100 + +d)).join("");
    const keep = (html) => { slots.push(html); return `${enc(slots.length - 1)}`; };
    const restore = (x) => {   // iç içe yer tutucular (ör. yorum içindeki string) için tekrarla
      for (let g = 0; g < 4 && x.includes(""); g++) x = x.replace(/([-]+)/g, (_, k) => slots[+[...k].map((c) => c.charCodeAt(0) - 0xe100).join("")]);
      return x;
    };
    if (lang === "bash" || lang === "env") {
      s = s.replace(/(#[^\n]*)/g, (m) => keep(`<span class="tok-c">${m}</span>`));
      return restore(s);
    }
    s = s.replace(/("""[\s\S]*?"""|'''[\s\S]*?'''|f?"[^"\n]*"|f?'[^'\n]*')/g, (m) => keep(`<span class="tok-s">${m}</span>`));
    s = s.replace(/(#[^\n]*)/g, (m) => keep(`<span class="tok-c">${m}</span>`));
    s = s.replace(/(^|\n)(\s*)(@[\w.]+)/g, (m, a, b, d) => `${a}${b}${keep(`<span class="tok-d">${d}</span>`)}`);
    s = s.replace(KW, (m) => keep(`<span class="tok-k">${m}</span>`));
    s = s.replace(/\b(\d+(?:\.\d+)?)\b/g, (m) => keep(`<span class="tok-n">${m}</span>`));
    s = s.replace(/\b([A-Za-z_]\w*)(?=\()/g, (m) => keep(`<span class="tok-f">${m}</span>`));
    return restore(s);
  }
  function codeBlock(code, { lang = "py", file = "" } = {}) {
    const pre = el("pre");
    pre.innerHTML = highlight(code.replace(/^\n/, "").replace(/\s+$/, ""), lang);
    const btn = el("button", { class: "btn sm copy", type: "button" }, "Kopyala");
    btn.addEventListener("click", async () => {
      try { await navigator.clipboard.writeText(pre.innerText); btn.textContent = "Kopyalandı"; }
      catch (e) { const r = document.createRange(); r.selectNodeContents(pre); const sel = getSelection(); sel.removeAllRanges(); sel.addRange(r); btn.textContent = "Seçildi, Ctrl+C"; }
      setTimeout(() => (btn.textContent = "Kopyala"), 1600);
    });
    return el("div", { class: "code" }, el("div", { class: "fname" }, file || ""), btn, pre);
  }
  function hydrateCode(root = document) {
    $$("script[type='text/x-code']", root).forEach((s) => {
      s.replaceWith(codeBlock(s.textContent, { lang: s.dataset.lang || "py", file: s.dataset.file || "" }));
    });
  }

  /* ---------------------------------------------------------------- sekmeler */
  function tabs(container, items, onChange) {
    const bar = el("div", { class: "tabs", role: "tablist" });
    const btns = items.map((it, i) => {
      const b = el("button", { type: "button", role: "tab", "aria-selected": i === 0 ? "true" : "false" }, it.label);
      b.addEventListener("click", () => { btns.forEach((x) => x.setAttribute("aria-selected", "false")); b.setAttribute("aria-selected", "true"); onChange(it, i); });
      return b;
    });
    bar.append(...btns);
    container.prepend(bar);
    onChange(items[0], 0);
    return bar;
  }

  /* ---------------------------------------------------------------- quiz */
  function renderQuiz(host) {
    const id = host.dataset.quiz;
    const qs = (window.QUIZ || {})[id];
    if (!qs) return;
    host.innerHTML = "";
    let answered = 0, right = 0;
    const status = el("p", { class: "lede", style: "font-size:.95rem" });
    qs.forEach((q, qi) => {
      const box = el("div", { class: "q" }, el("p", {}, `${qi + 1}. ${q.q}`));
      const opts = el("div", { class: "opts" });
      const why = el("div", { class: "why", hidden: true });
      q.o.forEach((o, oi) => {
        const b = el("button", { type: "button" }, o);
        b.addEventListener("click", () => {
          $$("button", opts).forEach((x) => (x.disabled = true));
          const ok = oi === q.a;
          b.classList.add(ok ? "right" : "wrong");
          if (!ok) opts.children[q.a].classList.add("right");
          why.hidden = false;
          why.innerHTML = (ok ? "✓ Doğru. " : "✗ Tam değil. ") + q.w;
          answered++; if (ok) right++;
          if (answered === qs.length) {
            status.textContent = `Sonuç: ${right}/${qs.length}. Bu modül tamamlandı olarak işaretlendi.`;
            const st = store.get(); st.done[id] = Math.max(st.done[id] || 0, right / qs.length || 0.01); store.set(st); paintProgress();
          }
        });
        opts.append(b);
      });
      box.append(opts, why);
      host.append(box);
    });
    host.append(status);
  }

  /* ---------------------------------------------------------------- ilerleme */
  function paintProgress() {
    const st = store.get();
    const n = VIEWS.filter((v) => st.done[v]).length;
    const bar = $("#prog-bar"); if (bar) bar.style.width = `${(n / VIEWS.length) * 100}%`;
    const txt = $("#prog-txt"); if (txt) txt.textContent = `${n} / ${VIEWS.length} modül tamamlandı`;
    $$(".nav a").forEach((a) => { const t = $(".tick", a); if (t) t.classList.toggle("done", !!st.done[a.dataset.view]); t && (t.textContent = st.done[a.dataset.view] ? "✓" : ""); });
  }

  /* ---------------------------------------------------------------- yönlendirme */
  function show(name) {
    if (!VIEWS.includes(name)) name = "giris";
    $$(".view").forEach((v) => (v.hidden = v.dataset.view !== name));
    $$(".nav a").forEach((a) => { if (a.dataset.view !== name) a.removeAttribute("aria-current"); else a.setAttribute("aria-current", "page"); });
    const view = $(`.view[data-view="${name}"]`);
    if (!started.has(name)) {
      started.add(name);
      hydrateCode(view);
      $$("[data-quiz]", view).forEach(renderQuiz);
      buildPager(view, name);
      try { inits[name] && inits[name](view); } catch (e) { console.error(name, e); }
    }
    document.dispatchEvent(new CustomEvent("viewchange", { detail: name }));
    $(".side")?.classList.remove("open");
    window.scrollTo({ top: 0, behavior: "instant" in window ? "instant" : "auto" });
    document.title = name === "giris" ? "Agent Atölyesi" : `${$(`.nav a[data-view="${name}"] span:nth-of-type(2)`)?.textContent || ""} · Agent Atölyesi`;
  }
  function buildPager(view, name) {
    const i = VIEWS.indexOf(name);
    const label = (v) => $(`.nav a[data-view="${v}"] span:nth-of-type(2)`)?.textContent || v;
    const p = el("nav", { class: "pager", "aria-label": "Modüller arası" });
    if (i > 0) p.append(el("a", { href: `#${VIEWS[i - 1]}` }, el("small", {}, "← Önceki"), label(VIEWS[i - 1])));
    if (i < VIEWS.length - 1) p.append(el("a", { href: `#${VIEWS[i + 1]}`, class: "next" }, el("small", {}, "Sonraki →"), label(VIEWS[i + 1])));
    view.append(p);
  }

  /* ---------------------------------------------------------------- tema */
  function initTheme() {
    const b = $("#theme-btn");
    const apply = (t) => { if (t) document.documentElement.setAttribute("data-theme", t); else document.documentElement.removeAttribute("data-theme"); };
    let t = null; try { t = localStorage.getItem(KEY + "-theme"); } catch (e) {}
    apply(t);
    b?.addEventListener("click", () => {
      const cur = document.documentElement.getAttribute("data-theme") || (matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light");
      const nxt = cur === "dark" ? "light" : "dark";
      apply(nxt); try { localStorage.setItem(KEY + "-theme", nxt); } catch (e) {}
      document.dispatchEvent(new CustomEvent("themechange"));
    });
  }

  window.APP = {
    register: (name, fn) => (inits[name] = fn), $, $$, el, svg, sleep, reduced, esc, cssVar, codeBlock, highlight, tabs, store,
    resetProgress() { store.set({ done: {} }); paintProgress(); },
  };

  document.addEventListener("DOMContentLoaded", () => {
    initTheme();
    $("#menu-btn")?.addEventListener("click", () => $(".side").classList.toggle("open"));
    $(".scrim")?.addEventListener("click", () => $(".side").classList.remove("open"));
    $("#reset-btn")?.addEventListener("click", () => window.APP.resetProgress());
    paintProgress();
    const go = () => show((location.hash || "#giris").slice(1));
    window.addEventListener("hashchange", go);
    go();
  });
})();
