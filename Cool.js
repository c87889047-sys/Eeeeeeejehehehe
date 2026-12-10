// ==UserScript==
// @name         AMVGG Pets Scraper
// @namespace    https://amvgg.com/
// @version      1.0.0
// @description  Собирает список питомцев, значения и спрос с amvgg.com
// @match        https://amvgg.com/*
// @match        *://*.amvgg.com/*
// @grant        none
// ==/UserScript==

(() => {
  const clean = (s) => (s || "").replace(/\s+/g, " ").trim();

  function scrapePets() {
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
        const children = el.querySelectorAll("div, article, li").length;
        return /\d/.test(txt) && children > 0 && children < 15 && txt.length > 6 && txt.length < 300;
      });
    }

    const seen = new Set();
    const pets = [];

    for (const el of elements) {
      const rawText = clean(el.innerText);
      if (!rawText || seen.has(rawText)) continue;
      seen.add(rawText);

      const titleEl = el.querySelector("h1, h2, h3, h4, [class*='name'], [class*='title']") || el;
      const name = clean(titleEl.innerText).split(/\s{2,}|\n/)[0] || rawText.split(" ")[0];

      const starMatch = rawText.match(/[★☆]{1,5}/);
      const demand = starMatch
        ? starMatch[0]
        : clean(el.querySelector("[class*='demand'], [data-demand]")?.innerText) || null;

      const values = [];
      for (const m of rawText.matchAll(/\b(Regular|Standard|Normal|Neon|Mega|FR|R|F)\b[:\s-]*(\d+(?:\.\d+)?)/gi)) {
        values.push({ variant: m[1].toLowerCase(), value: Number(m[2]) });
      }

      if (values.length === 0) {
        for (const m of rawText.matchAll(/\b\d+\.\d+\b|\b\d{2,}\b/g)) {
          values.push({ variant: `val_${values.length + 1}`, value: Number(m[0]) });
        }
      }

      const link = el.tagName === "A" ? el.href : el.querySelector("a[href]")?.href || null;

      pets.push({
        site: "amvgg.com",
        name,
        values,
        demand,
        url: link,
      });
    }

    const data = {
      source: location.href,
      scrapedAt: new Date().toISOString(),
      count: pets.length,
      pets,
    };

    const json = JSON.stringify(data, null, 2);

    const blob = new Blob([json], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "amvgg-pets.json";
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);

    if (navigator.clipboard?.writeText) {
      navigator.clipboard.writeText(json).catch(() => {});
    }

    window.__amvggPets = data;
    alert(`AMVGG: собрано ${pets.length} записей. JSON скачан и скопирован в буфер.`);
    return data;
  }

  // Добавляем плавающую кнопку запуска прямо на страницу amvgg.com
  const btn = document.createElement("button");
  btn.textContent = "Export Pets JSON";
  Object.assign(btn.style, {
    position: "fixed",
    bottom: "16px",
    right: "16px",
    zIndex: "999999",
    padding: "10px 14px",
    borderRadius: "10px",
    border: "none",
    background: "#2563eb",
    color: "#fff",
    fontWeight: "600",
    fontSize: "13px",
    cursor: "pointer",
    boxShadow: "0 4px 14px rgba(0,0,0,0.35)",
  });
  btn.addEventListener("click", scrapePets);
  document.body.appendChild(btn);
})();
