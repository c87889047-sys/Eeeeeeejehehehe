// ==UserScript==
// @name         AMVGG Pets Value Exporter (Fast + Resume + Variants Fix)
// @namespace    https://amvgg.com/
// @version      1.7.0
// @description  Собирает петов с amvgg.com со всеми комбинациями (nopotion..mfr), фильтрует баннеры и сохраняет прогресс
// @match        https://amvgg.com/*
// @grant        GM_setClipboard
// @grant        GM_download
// ==/UserScript==

(function () {
  "use strict";

  const STORAGE_KEY = "amvgg_pets_progress_v17";

  const VARIANTS = [
    "nopotion",
    "r",
    "f",
    "fr",
    "n",
    "nr",
    "nf",
    "nfr",
    "m",
    "mr",
    "mf",
    "mfr",
  ];

  const VARIANT_CLICKS = {
    nopotion: [],
    r: ["r"],
    f: ["f"],
    fr: ["f", "r"],
    n: ["n"],
    nr: ["n", "r"],
    nf: ["n", "f"],
    nfr: ["n", "f", "r"],
    m: ["m"],
    mr: ["m", "r"],
    mf: ["m", "f"],
    mfr: ["m", "f", "r"],
  };

  const IGNORED_NAMES = new Set([
    "value", "demand", "trading", "info", "calculator", "value list",
    "login", "search pets", "search pets...", "f", "r", "n", "m",
    "fr", "nfr", "mfr", "nopotion", "no potion", "ride", "fly", "neon", "mega",
    "need trade help?", "join now!", "pet values", "baseless", "discord",
    "discord ad", "sponsor", "sponsored", "advertisement", "ad",
  ]);

  let isRunning = false;
  let stopRequested = false;
  const collectedMap = new Map();

  function loadProgress() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return;
      const obj = JSON.parse(raw);
      for (const [k, v] of Object.entries(obj || {})) {
        if (isIgnoredKey(k)) continue;
        collectedMap.set(k, v);
      }
    } catch (_) {}
  }

  function saveProgress() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(Object.fromEntries(collectedMap)));
    } catch (_) {}
  }

  function clearProgress() {
    collectedMap.clear();
    try {
      localStorage.removeItem(STORAGE_KEY);
    } catch (_) {}
  }

  function sleep(ms) {
    return new Promise((r) => setTimeout(r, ms));
  }

  function slugify(name) {
    return String(name || "")
      .toLowerCase()
      .trim()
      .replace(/['’]/g, "")
      .replace(/[^a-z0-9]+/g, "_")
      .replace(/^_+|_+$/g, "");
  }

  function isIgnoredKey(key) {
    if (!key) return true;
    const clean = key.replace(/_/g, " ").trim();
    if (IGNORED_NAMES.has(key) || IGNORED_NAMES.has(clean)) return true;
    if (/discord|sponsor|advert|promo|banner|cookie|privacy|terms/i.test(key)) return true;
    return false;
  }

  function looksLikeAdOrNoise(el) {
    if (!el) return true;
    if (el.closest("#amvgg-panel")) return true;
    if (el.querySelector("a[href*='discord.gg'], a[href*='discord.com/invite'], iframe, ins.adsbygoogle")) {
      return true;
    }
    const raw = (el.innerText || "").toLowerCase();
    if (/\bdiscord\b/.test(raw) && !/\bpet\b|\bvalue\b|\bdemand\b/.test(raw)) return true;
    return false;
  }

  function extractValue(text) {
    const clean = String(text || "").replace(/\s+/g, " ").trim();
    const patterns = [
      /\bvalue\b[:\s]*([0-9]+(?:[.,][0-9]+)?)/i,
      /\best\.?\s*value\b[:\s]*([0-9]+(?:[.,][0-9]+)?)/i,
      /\bval\b[:\s]*([0-9]+(?:[.,][0-9]+)?)/i,
    ];
    for (const re of patterns) {
      const m = clean.match(re);
      if (m) {
        const num = parseFloat(m[1].replace(",", "."));
        if (Number.isFinite(num)) return num;
      }
    }
    return null;
  }

  function extractName(container, lines) {
    const imgs = [...container.querySelectorAll("img[alt]")];
    for (const img of imgs) {
      const alt = (img.alt || "").trim();
      const low = alt.toLowerCase();
      if (
        alt.length >= 2 &&
        alt.length <= 50 &&
        !IGNORED_NAMES.has(low) &&
        !/icon|badge|potion|fly|ride|neon|mega|star|demand|value|banner|logo|discord|ad/i.test(low)
      ) {
        return alt;
      }
    }

    for (const rawLine of lines) {
      const line = rawLine.trim();
      const low = line.toLowerCase();
      if (!line || IGNORED_NAMES.has(low)) continue;
      if (/^value\b/i.test(low) || /^demand\b/i.test(low) || /^val\b/i.test(low)) continue;
      if (/^showing all\b/i.test(low)) continue;
      if (/^[0-9]+([.,][0-9]+)?$/.test(line)) continue;
      if (/^\d+\s*(months?|days?|weeks?|years?|hours?|mins?|sec)\s*ago$/i.test(low)) continue;
      if (/discord/i.test(low)) continue;
      if (line.length >= 2 && line.length <= 50 && /[a-z]/i.test(line)) {
        return line;
      }
    }

    return "";
  }

  function findCardButtons(card) {
    const candidates = [...card.querySelectorAll("button, [role='button'], span, div, a, label")].filter(
      (el) => {
        if (el.closest("#amvgg-panel")) return false;
        if (el.children.length > 1) return false;
        const t = (el.innerText || "").trim().toLowerCase();
        return t === "f" || t === "r" || t === "n" || t === "m";
      }
    );

    const map = {};
    for (const el of candidates) {
      const t = (el.innerText || "").trim().toLowerCase();
      if (!map[t]) map[t] = el;
    }
    return map;
  }

  function isActive(el) {
    if (!el) return false;
    if (el.getAttribute("aria-pressed") === "true" || el.getAttribute("aria-selected") === "true") {
      return true;
    }
    const cls = String(el.className || "").toLowerCase();
    return /\b(active|selected|checked|current)\b/.test(cls);
  }

  async function setModifiers(btnMap, desired) {
    const want = new Set(desired);
    let clicked = false;

    // Сначала выключаем лишние модификаторы, затем включаем нужные
    for (const mod of ["n", "m", "f", "r"]) {
      const el = btnMap[mod];
      if (!el) continue;
      if (isActive(el) && !want.has(mod)) {
        el.click();
        clicked = true;
      }
    }

    for (const mod of ["n", "m", "f", "r"]) {
      const el = btnMap[mod];
      if (!el) continue;
      if (!isActive(el) && want.has(mod)) {
        el.click();
        clicked = true;
      }
    }

    if (clicked) {
      await sleep(45);
    }
  }

  async function readVariants(card, baseVal, withVariantClicks) {
    const result = {};
    for (const v of VARIANTS) {
      result[v] = baseVal;
    }

    if (!withVariantClicks) return result;

    const btnMap = findCardButtons(card);
    const availableMods = ["n", "m", "f", "r"].filter((m) => btnMap[m]);
    if (availableMods.length === 0) return result;

    const initialActive = availableMods.filter((m) => isActive(btnMap[m]));

    // Пробуем прокликнуть все варианты и собрать значения
    let anyChanged = false;
    const tempValues = {};

    for (const variant of VARIANTS) {
      await setModifiers(btnMap, VARIANT_CLICKS[variant] || []);
      let curVal = extractValue(card.innerText || "");
      if (curVal === null) {
        // Иногда значение отображается чуть выше/ниже внутри родителя карточки
        const parentVal = card.parentElement ? extractValue(card.parentElement.innerText || "") : null;
        curVal = parentVal;
      }
      if (curVal !== null) {
        tempValues[variant] = curVal;
        if (curVal !== baseVal) {
          anyChanged = true;
        }
      }
    }

    await setModifiers(btnMap, initialActive);

    if (anyChanged) {
      for (const v of VARIANTS) {
        if (typeof tempValues[v] === "number" && Number.isFinite(tempValues[v])) {
          result[v] = tempValues[v];
        }
      }
    }

    return result;
  }

  function hasNestedPetCard(el) {
    const children = [...el.children];
    let matchingChildren = 0;
    for (const child of children) {
      if (extractValue(child.innerText || "") !== null && child.querySelector("img")) {
        matchingChildren++;
      }
    }
    return matchingChildren >= 2;
  }

  function hasAllVariantsPopulated(obj) {
    if (!obj) return false;
    return VARIANTS.every((v) => typeof obj[v] === "number" && Number.isFinite(obj[v]));
  }

  async function harvestVisiblePets(withVariantClicks = true) {
    let addedOrUpdated = 0;
    const nodes = [...document.querySelectorAll("div, li, article, section")];

    for (const el of nodes) {
      if (stopRequested) break;
      if (looksLikeAdOrNoise(el)) continue;
      if (hasNestedPetCard(el)) continue;

      const text = el.innerText || "";
      if (!text || text.length > 700) continue;

      const baseVal = extractValue(text);
      if (baseVal === null) continue;

      const lines = text.split(/\r?\n/).map((s) => s.trim()).filter(Boolean);
      const name = extractName(el, lines);
      const key = slugify(name);
      if (isIgnoredKey(key)) continue;

      const existing = collectedMap.get(key);
      const alreadyComplete =
        existing &&
        hasAllVariantsPopulated(existing) &&
        !(existing.fr === 0 && baseVal > 0);

      if (!alreadyComplete) {
        const variantsObj = await readVariants(el, baseVal, withVariantClicks);
        collectedMap.set(key, variantsObj);
        addedOrUpdated++;
      }
    }

    if (addedOrUpdated > 0) saveProgress();
    return addedOrUpdated;
  }

  function buildLua(petsMap) {
    const lines = ["return {"];
    for (const [key, variantsObj] of petsMap.entries()) {
      if (isIgnoredKey(key)) continue;
      lines.push(`\t["${key}"] = {`);
      for (const v of VARIANTS) {
        lines.push(`\t\t["${v}"] = ${variantsObj[v] ?? 0},`);
      }
      lines.push("\t},");
    }
    lines.push("}");
    return lines.join("\n");
  }

  function downloadFile(filename, content, mime = "text/plain;charset=utf-8") {
    const blob = new Blob([content], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  async function exportNow() {
    await harvestVisiblePets(true);
    const cleanEntries = Object.fromEntries(
      [...collectedMap.entries()].filter(([k]) => !isIgnoredKey(k))
    );
    const luaText = buildLua(new Map(Object.entries(cleanEntries)));
    const jsonText = JSON.stringify(cleanEntries, null, 2);

    downloadFile("amvgg_pets.lua", luaText);
    downloadFile("amvgg_pets.json", jsonText, "application/json;charset=utf-8");

    if (typeof GM_setClipboard === "function") {
      GM_setClipboard(luaText);
    }

    alert(`Выгружено петов: ${Object.keys(cleanEntries).length}\nLua скопирован в буфер.`);
  }

  function updateUI() {
    const mainBtn = document.getElementById("amvgg-main-btn");
    if (!mainBtn) return;
    if (isRunning) {
      mainBtn.textContent = `Running (${collectedMap.size}) — Stop & Export`;
    } else {
      mainBtn.textContent =
        collectedMap.size > 0
          ? `Resume Scan (${collectedMap.size} saved)`
          : "Fast Scan Pets";
    }
  }

  async function runFastScan() {
    if (isRunning) {
      stopRequested = true;
      return;
    }

    isRunning = true;
    stopRequested = false;
    updateUI();

    const stepPx = Math.max(900, Math.floor(window.innerHeight * 1.8));
    let idleSteps = 0;

    await harvestVisiblePets(true);
    updateUI();

    while (!stopRequested) {
      const beforeY = window.scrollY;
      const beforeCount = collectedMap.size;

      window.scrollBy({ top: stepPx, behavior: "instant" });
      await sleep(160);

      await harvestVisiblePets(true);
      updateUI();

      const afterY = window.scrollY;
      const atBottom =
        window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 30;

      if (afterY === beforeY && collectedMap.size === beforeCount) {
        idleSteps++;
      } else {
        idleSteps = 0;
      }

      if (atBottom && idleSteps >= 3) break;
      if (idleSteps >= 8) break;
    }

    isRunning = false;
    stopRequested = false;
    updateUI();
    await exportNow();
  }

  function addPanel() {
    if (document.getElementById("amvgg-panel")) return;
    if (!document.body) return;

    loadProgress();

    const panel = document.createElement("div");
    panel.id = "amvgg-panel";
    Object.assign(panel.style, {
      position: "fixed",
      right: "14px",
      bottom: "14px",
      zIndex: "999999",
      display: "flex",
      gap: "8px",
      alignItems: "center",
    });

    const mainBtn = document.createElement("button");
    mainBtn.id = "amvgg-main-btn";
    Object.assign(mainBtn.style, {
      padding: "10px 12px",
      borderRadius: "8px",
      border: "none",
      background: "#2563eb",
      color: "#fff",
      fontWeight: "600",
      cursor: "pointer",
      boxShadow: "0 4px 12px rgba(0,0,0,0.25)",
    });
    mainBtn.addEventListener("click", runFastScan);

    const exportBtn = document.createElement("button");
    exportBtn.textContent = "Export";
    Object.assign(exportBtn.style, {
      padding: "10px 12px",
      borderRadius: "8px",
      border: "none",
      background: "#16a34a",
      color: "#fff",
      fontWeight: "600",
      cursor: "pointer",
      boxShadow: "0 4px 12px rgba(0,0,0,0.25)",
    });
    exportBtn.addEventListener("click", exportNow);

    const resetBtn = document.createElement("button");
    resetBtn.textContent = "Reset";
    Object.assign(resetBtn.style, {
      padding: "10px 10px",
      borderRadius: "8px",
      border: "none",
      background: "#dc2626",
      color: "#fff",
      fontWeight: "600",
      cursor: "pointer",
      boxShadow: "0 4px 12px rgba(0,0,0,0.25)",
    });
    resetBtn.addEventListener("click", () => {
      clearProgress();
      updateUI();
    });

    panel.append(mainBtn, exportBtn, resetBtn);
    document.body.appendChild(panel);
    updateUI();
  }

  const observer = new MutationObserver(() => {
    if (!document.getElementById("amvgg-panel") && document.body) {
      addPanel();
    }
  });
  observer.observe(document.documentElement, { childList: true, subtree: true });
  addPanel();
})();
