// ==UserScript==
// @name         AMVGG Pets Auto Scraper
// @namespace    https://amvgg.com/
// @version      2.0.0
// @description  Автоматически парсит питомцев на amvgg.com и открывает окно экспорта
// @match        *://amvgg.com/*
// @match        *://*.amvgg.com/*
// @run-at       document-idle
// @grant        none
// ==/UserScript==

(() => {
  const clean = (s) => (s || "").replace(/\s+/g, " ").trim();

  function collectPets() {
    const selectors = [
      "[data-pet]",
      "[class*='pet-card']",
      "[class*='PetCard']",
      "[class*='value-card']",
      "[class*='item-card']",
      "table tbody tr",
      "main a[href*='/values/pets/']",
      "main a[href*='/pet/']",
    ];

    let elements = [];
    for (const sel of selectors) {
      const found = Array.from(document.querySelectorAll(sel));
      if (found.length >= 3) {
        elements = found;
        break;
      }
    }

    if (elements.length === 0) {
      const root = document.querySelector("main") || document.body;
      elements = Array.from(root.querySelectorAll("div, article, li")).filter((el) => {
        const txt = clean(el.innerText);
        const childCount = el.querySelectorAll("div, article, li").length;
        return (
          /\d/.test(txt) &&
          childCount > 0 &&
          childCount < 14 &&
          txt.length > 5 &&
          txt.length < 260
        );
      });
    }

    const seen = new Set();
    const pets = [];

    for (const el of elements) {
      const rawText = clean(el.innerText);
      if (!rawText || seen.has(rawText)) continue;
      seen.add(rawText);

      const lines = el.innerText
        .split("\n")
        .map(clean)
        .filter(Boolean);

      const titleEl =
        el.querySelector("h1, h2, h3, h4, [class*='name'], [class*='title']") || el;
      const name =
        clean(titleEl.innerText).split(/\s{2,}|\n/)[0] || lines[0] || rawText;

      const starMatch = rawText.match(/[★☆]{1,5}/);
      const demand = starMatch
        ? starMatch[0]
        : clean(el.querySelector("[class*='demand'], [data-demand]")?.innerText) ||
          null;

      const numbers = Array.from(rawText.matchAll(/\b\d+(?:\.\d+)?\b/g)).map((m) =>
        Number(m[0])
      );

      const link =
        el.tagName === "A" ? el.href : el.querySelector("a[href]")?.href || null;

      pets.push({
        name,
        values: numbers,
        demand,
        lines,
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

  function showPanel(payload) {
    document.getElementById("amvgg-scraper-box")?.remove();

    const jsonText = JSON.stringify(payload, null, 2);

    const box = document.createElement("div");
    box.id = "amvgg-scraper-box";
    Object.assign(box.style, {
      position: "fixed",
      top: "12px",
      left: "12px",
      right: "12px",
      zIndex: "2147483647",
      background: "#111827",
      color: "#f9fafb",
      border: "1px solid #374151",
      borderRadius: "12px",
      padding: "12px",
      fontFamily: "system-ui, -apple-system, sans-serif",
      fontSize: "13px",
      boxShadow: "0 12px 32px rgba(0,0,0,0.6)",
    });

    box.innerHTML = `
      <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:8px;">
        <strong>AMVGG Scraper — найдено: ${payload.count}</strong>
        <button id="amvgg-close-btn" style="background:#374151;color:#fff;border:none;border-radius:8px;padding:4px 10px;cursor:pointer;">✕</button>
      </div>
      <div style="display:flex;flex-wrap:wrap;gap:8px;margin-bottom:8px;">
        <button id="amvgg-rescan-btn" style="background:#4b5563;color:#fff;border:none;border-radius:8px;padding:7px 12px;cursor:pointer;">Пересканировать</button>
        <button id="amvgg-copy-btn" style="background:#2563eb;color:#fff;border:none;border-radius:8px;padding:7px 12px;cursor:pointer;">Копировать JSON</button>
        <button id="amvgg-dl-btn" style="background:#059669;color:#fff;border:none;border-radius:8px;padding:7px 12px;cursor:pointer;">Скачать .json</button>
      </div>
      <textarea id="amvgg-json-area" readonly style="width:100%;height:130px;background:#030712;color:#a7f3d0;border:1px solid #1f2937;border-radius:8px;padding:8px;font-family:monospace;font-size:11px;box-sizing:border-box;"></textarea>
    `;

    document.body.appendChild(box);
    box.querySelector("#amvgg-json-area").value = jsonText;

    box.querySelector("#amvgg-close-btn").onclick = () => box.remove();

    box.querySelector("#amvgg-rescan-btn").onclick = () => {
      const fresh = collectPets();
      window.__amvggPets = fresh;
      showPanel(fresh);
    };

    box.querySelector("#amvgg-copy-btn").onclick = async () => {
      const area = box.querySelector("#amvgg-json-area");
      try {
        await navigator.clipboard.writeText(jsonText);
      } catch (_) {
        area.select();
        document.execCommand("copy");
      }
      box.querySelector("#amvgg-copy-btn").textContent = "Скопировано ✓";
    };

    box.querySelector("#amvgg-dl-btn").onclick = () => {
      const blob = new Blob([jsonText], { type: "application/json" });
      const blobUrl = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = blobUrl;
      a.download = "amvgg-pets.json";
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(blobUrl), 1000);
    };
  }

  function run() {
    setTimeout(() => {
      const data = collectPets();
      window.__amvggPets = data;
      showPanel(data);
    }, 1200);
  }

  if (document.readyState === "complete") {
    run();
  } else {
    window.addEventListener("load", run, { once: true });
  }
})();
