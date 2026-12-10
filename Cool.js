// ==UserScript==
// @name         AMVGG /values/pets Scraper
// @namespace    https://amvgg.com/values/pets
// @version      6.0.0
// @description  Собирает питомцев со страницы https://amvgg.com/values/pets
// @match        https://amvgg.com/values/pets*
// @match        *://*.amvgg.com/values/pets*
// @match        https://amvgg.com/*
// @run-at       document-idle
// @grant        none
// ==/UserScript==

(() => {
  const TARGET_URL_PREFIX = "https://amvgg.com/values/pets";
  const TARGET_PATH = "/values/pets";

  const isPetsPage = () =>
    location.href.startsWith(TARGET_URL_PREFIX) ||
    (location.hostname.endsWith("amvgg.com") && location.pathname.startsWith(TARGET_PATH));

  const clean = (s) => (s || "").replace(/\s+/g, " ").trim();

  function collectPets() {
    const blocks = Array.from(document.querySelectorAll("div, article, a, li")).filter((el) => {
      const txt = clean(el.innerText);
      const nested = el.querySelectorAll("div, article, li").length;
      return (
        /\bValue\b/i.test(txt) &&
        /\bDemand\b/i.test(txt) &&
        nested > 0 &&
        nested < 40 &&
        txt.length > 15 &&
        txt.length < 450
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
      target: TARGET_URL_PREFIX,
      url: location.href,
      scrapedAt: new Date().toISOString(),
      count: pets.length,
      pets,
    };
  }

  function exportData(data) {
    const json = JSON.stringify(data, null, 2);
    window.__amvggValuesPets = data;

    if (navigator.clipboard?.writeText) {
      navigator.clipboard.writeText(json).catch(() => {});
    }

    const blob = new Blob([json], { type: "application/json" });
    const blobUrl = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = blobUrl;
    a.download = "amvgg-values-pets.json";
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(blobUrl), 1000);

    const win = window.open("", "_blank");
    if (win) {
      const escaped = json.replace(/</g, "&lt;").replace(/>/g, "&gt;");
      win.document.open();
      win.document.write(`<!doctype html>
<html>
<head>
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>amvgg.com/values/pets (${data.count})</title>
  <style>
    body { margin:0; padding:16px; background:#0b1120; color:#f8fafc; font-family:system-ui,-apple-system,sans-serif; }
    .bar { display:flex; gap:10px; flex-wrap:wrap; margin-bottom:12px; align-items:center; }
    button { padding:10px 14px; border:none; border-radius:10px; font-size:14px; font-weight:600; color:#fff; background:#2563eb; }
    button.dl { background:#16a34a; }
    textarea { width:100%; height:75vh; background:#020617; color:#86efac; border:1px solid #1e293b; border-radius:10px; padding:12px; font-family:monospace; font-size:12px; box-sizing:border-box; }
  </style>
</head>
<body>
  <div class="bar">
    <strong>amvgg.com/values/pets — найдено: ${data.count}</strong>
    <button id="cp">Копировать JSON</button>
    <button class="dl" id="dl">Скачать .json</button>
  </div>
  <textarea id="ta" readonly>${escaped}</textarea>
  <script>
    const raw = document.getElementById("ta").value;
    document.getElementById("cp").onclick = async () => {
      try { await navigator.clipboard.writeText(raw); } catch(e) {
        const ta = document.getElementById("ta"); ta.select(); document.execCommand("copy");
      }
      document.getElementById("cp").textContent = "Скопировано ✓";
    };
    document.getElementById("dl").onclick = () => {
      const b = new Blob([raw], { type: "application/json" });
      const u = URL.createObjectURL(b);
      const a = document.createElement("a");
      a.href = u; a.download = "amvgg-values-pets.json";
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(u), 1000);
    };
  <\/script>
</body>
</html>`);
      win.document.close();
    } else {
      alert(`am// ==UserScript==
// @name         AMVGG /values/pets Scraper
// @namespace    https://amvgg.com/values/pets
// @version      6.0.0
// @description  Собирает питомцев со страницы https://amvgg.com/values/pets
// @match        https://amvgg.com/values/pets*
// @match        *://*.amvgg.com/values/pets*
// @match        https://amvgg.com/*
// @run-at       document-idle
// @grant        none
// ==/UserScript==

(() => {
  const TARGET_URL_PREFIX = "https://amvgg.com/values/pets";
  const TARGET_PATH = "/values/pets";

  const isPetsPage = () =>
    location.href.startsWith(TARGET_URL_PREFIX) ||
    (location.hostname.endsWith("amvgg.com") && location.pathname.startsWith(TARGET_PATH));

  const clean = (s) => (s || "").replace(/\s+/g, " ").trim();

  function collectPets() {
    const blocks = Array.from(document.querySelectorAll("div, article, a, li")).filter((el) => {
      const txt = clean(el.innerText);
      const nested = el.querySelectorAll("div, article, li").length;
      return (
        /\bValue\b/i.test(txt) &&
        /\bDemand\b/i.test(txt) &&
        nested > 0 &&
        nested < 40 &&
        txt.length > 15 &&
        txt.length < 450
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
      target: TARGET_URL_PREFIX,
      url: location.href,
      scrapedAt: new Date().toISOString(),
      count: pets.length,
      pets,
    };
  }

  function exportData(data) {
    const json = JSON.stringify(data, null, 2);
    window.__amvggValuesPets = data;

    if (navigator.clipboard?.writeText) {
      navigator.clipboard.writeText(json).catch(() => {});
    }

    const blob = new Blob([json], { type: "application/json" });
    const blobUrl = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = blobUrl;
    a.download = "amvgg-values-pets.json";
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(blobUrl), 1000);

    const win = window.open("", "_blank");
    if (win) {
      const escaped = json.replace(/</g, "&lt;").replace(/>/g, "&gt;");
      win.document.open();
      win.document.write(`<!doctype html>
<html>
<head>
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>amvgg.com/values/pets (${data.count})</title>
  <style>
    body { margin:0; padding:16px; background:#0b1120; color:#f8fafc; font-family:system-ui,-apple-system,sans-serif; }
    .bar { display:flex; gap:10px; flex-wrap:wrap; margin-bottom:12px; align-items:center; }
    button { padding:10px 14px; border:none; border-radius:10px; font-size:14px; font-weight:600; color:#fff; background:#2563eb; }
    button.dl { background:#16a34a; }
    textarea { width:100%; height:75vh; background:#020617; color:#86efac; border:1px solid #1e293b; border-radius:10px; padding:12px; font-family:monospace; font-size:12px; box-sizing:border-box; }
  </style>
</head>
<body>
  <div class="bar">
    <strong>amvgg.com/values/pets — найдено: ${data.count}</strong>
    <button id="cp">Копировать JSON</button>
    <button class="dl" id="dl">Скачать .json</button>
  </div>
  <textarea id="ta" readonly>${escaped}</textarea>
  <script>
    const raw = document.getElementById("ta").value;
    document.getElementById("cp").onclick = async () => {
      try { await navigator.clipboard.writeText(raw); } catch(e) {
        const ta = document.getElementById("ta"); ta.select(); document.execCommand("copy");
      }
      document.getElementById("cp").textContent = "Скопировано ✓";
    };
    document.getElementById("dl").onclick = () => {
      const b = new Blob([raw], { type: "application/json" });
      const u = URL.createObjectURL(b);
      const a = document.createElement("a");
      a.href = u; a.download = "amvgg-values-pets.json";
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(u), 1000);
    };
  <\/script>
</body>
</html>`);
      win.document.close();
    } else {
      alert(`am
