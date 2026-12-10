// ==UserScript==
// @name         AMVGG Pets Sticky Scraper
// @namespace    https://amvgg.com/
// @version      4.0.0
// @description  Собирает питомцев на amvgg.com и удерживает панель экспорта поверх страницы
// @match        *://amvgg.com/*
// @match        *://*.amvgg.com/*
// @run-at       document-end
// @grant        none
// ==/UserScript==

(() => {
  const clean = (s) => (s || "").replace(/\s+/g, " ").trim();

  function parseCards() {
    const blocks = Array.from(document.querySelectorAll("div, article, a, li")).filter((el) => {
      const txt = clean(el.innerText);
      const nested = el.querySelectorAll("div, article, li").length;
      return (
        /\bValue\b/i.test(txt) &&
        /\bDemand\b/i.test(txt) &&
        nested > 0 &&
        nested < 35 &&
        txt.length > 15 &&
        txt.length < 400
      );
    });

    const leafCards = blocks.filter(
      (el) => !blocks.some((other) => other !== el && el.contains(other))
    );

    const seen = new Set();
    const pets = [];

    for (const card of leafCards) {
      const text = clean(card.innerText);
      if (!text || seen.has(text)) continue;
      seen.add(text);

      const valueMatch = text.match(/\bValue\s+([0-9]+(?:\.[0-9]+)?)/i);
      const value = valueMatch ? Number(valueMatch[1]) : null;

      let name = null;
      if (valueMatch) {
        name = clean(text.slice(0, valueMatch.index)) || null;
      }
      if (!name) {
        const h = card.querySelector("h1, h2, h3, h4, strong");
        name = h ? clean(h.innerText) : text.split("Value")[0].trim();
      }

      const starMatch = text.match(/[★☆]{1,5}/);
      let demand = starMatch ? starMatch[0] : null;
      if (!demand) {
        const dMatch = text.match(
          /\bDemand\s+([^\n]+?)(?=\s+(?:F\s+R\s+N\s+M|\d+\s+(?:sec|min|hour|day|week|month|year)s?\s+ago|$))/i
        );
        if (dMatch) demand = clean(dMatch[1]);
      }

      const mods = Array.from(card.querySelectorAll("button, span, a"))
        .map((n) => clean(n.innerText))
        .filter((t) => /^(F|R|N|M)$/.test(t));

      const ageMatch = text.match(
        /\b\d+\s+(?:second|minute|hour|day|week|month|year)s?\s+ago\b/i
      );
      const updatedAgo = ageMatch ? ageMatch[0] : null;

      const link = card.tagName === "A" ? card.href : card.querySelector("a[href]")?.href || null;

      pets.push({
        name,
        value,
        demand,
        demandStars: starMatch ? (starMatch[0].match(/★/g) || []).length : null,
        mods: Array.from(new Set(mods)),
        updatedAgo,
        url: link,
      });
    }

    return {
      site: "amvgg.com",
      url: location.href,
      scrapedAt: new Date().toISOString(),
      count: pets.length,
      pets,
    };
  }

  let closedByUser = false;

  function ensurePanel() {
    if (closedByUser) return;
    if (document.getElementById("amvgg-panel")) return;

    const data = parseCards();
    window.__amvggData = data;
    const json = JSON.stringify(data, null, 2);

    const panel = document.createElement("div");
    panel.id = "amvgg-panel";
    Object.assign(panel.style, {
      position: "fixed",
      top: "10px",
      left: "10px",
      right: "10px",
      zIndex: "2147483647",
      background: "#0f172a",
      color: "#f8fafc",
      border: "1px solid #334155",
      borderRadius: "12px",
      padding: "12px",
      fontFamily: "system-ui, -apple-system, sans-serif",
      fontSize: "13px",
      boxShadow: "0 14px 36px rgba(0,0,0,0.65)",
    });

    panel.innerHTML = `
      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px;">
        <strong>AMVGG Pets: ${data.count} шт.</strong>
        <button id="amvgg-x" style="background:#334155;color:#fff;border:none;border-radius:6px;padding:4px 9px;">✕</button>
      </div>
      <div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:8px;">
        <button id="amvgg-scan" style="background:#475569;color:#fff;border:none;border-radius:8px;padding:7px 11px;">Обновить список</button>
        <button id="amvgg-copy" style="background:#2563eb;color:#fff;border:none;border-radius:8px;padding:7px 11px;">Копировать JSON</button>
        <button id="amvgg-save" style="background:#16a34a;color:#fff;border:none;border-radius:8px;padding:7px 11px;">Скачать .json</button>
      </div>
      <textarea id="amvgg-out" readonly style="width:100%;height:110px;background:#020617;color:#86efac;border:1px solid #1e293b;border-radius:8px;padding:8px;font-family:monospace;font-size:11px;box-sizing:border-box;"></textarea>
    `;

    (document.body || document.documentElement).appendChild(panel);
    panel.querySelector("#amvgg-out").value = json;

    panel.querySelector("#amvgg-x").onclick = () => {
      closedByUser = true;
      panel.remove();
    };

    panel.querySelector("#amvgg-scan").onclick = () => {
      closedByUser = false;
      panel.remove();
      ensurePanel();
    };

    panel.querySelector("#amvgg-copy").onclick = async (e) => {
      const ta = panel.querySelector("#amvgg-out");
      try {
        await navigator.clipboard.writeText(json);
      } catch (_) {
        ta.select();
        document.execCommand("copy");
      }
      e.target.textContent = "Скопировано ✓";
    };

    panel.querySelector("#amvgg-save").onclick = () => {
      const blob = new Blob([json], { type: "application/json" });
      const u = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = u;
      a.download = "amvgg-pets.json";
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(u), 1000);
    };
  }

  setTimeout(ensurePanel, 800);
  setInterval(ensurePanel, 2500);
})();
