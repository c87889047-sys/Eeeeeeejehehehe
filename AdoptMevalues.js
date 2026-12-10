// ==UserScript==
// @name         AMVGG Pets Value Exporter (Fast + Resume)
// @namespace    https://amvgg.com/
// @version      1.6.0
// @description  Быстро собирает петов с amvgg.com, сохраняет прогресс и умеет продолжать после выхода из Safari
// @match        https://amvgg.com/*
// @grant        GM_setClipboard
// @grant        GM_download
// ==/UserScript==

(function () {
  "use strict";

  const STORAGE_KEY = "amvgg_pets_progress_v16";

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
    "fr", "need trade help?", "join now!", "pet values", "baseless",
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

  function slugify(name) {
    return String(name || "")
      .toLowerCase()
      .trim()
      .replace(/['’]/g, "")
      .replace(/[^a-z0-9]+/g, "_")
      .replace(/^_+|_+$/g, "");
  }

  function extractValue(text) {
    const clean = String(text || "").replace(/\s+/g, " ").trim();
    const m = clean.match(/\bvalue\b[:\s]*([0-9]+(?:[.,][0-9]+)?)/i);
    if (!m) return null;
    const num = parseFloat(m[1].replace(",", "."));
    return Number.isFinite(num) ? num : null;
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
        !/icon|badge|potion|fly|ride|neon|mega|star|demand|value|banner|logo/i.test(low)
      ) {
        return alt;
      }
    }

    for (const rawLine of lines) {
      const line = rawLine.trim();
      const low = line.toLowerCase();
      if (!line || IGNORED_NAMES.has(low)) continue;
      if (/^value\b/i.test(low) || /^demand\b/i.test(low)) continue;
      if (/^showing all\b/i.test(low)) continue;
      if (/^[0-9]+([.,][0-9]+)?$/.test(line)) continue;
      if (/^\d+\s*(months?|days?|weeks?|years?|hours?|mins?|sec)\s*ago$/i.test(low)) continue;
      if (line.length >= 2 && line.length <= 50 && /[a-z]/i.test(line)) {
        return line;
      }
    }

    return "";
  }

  function findCardButtons(card) {
    const btns = [...card.querySelectorAll("button, [role='button'], span, div, a")].filter((el) => {
      if (el.children.length > 1) return false;
      const t = (el.innerText || "").trim().toLowerCase();
      return t === "f" || t === "r" || t === "n" || t === "m";
    });

    const map = {};
    for (const el of btns) {
      const t = (el.innerText || "").trim().toLowerCase();
      if (!map[t]) map[t] = el;
    }
    return map;
  }

  function isActive(el) {
    if (!el) return false;
    if (el.getAttribute("aria-pressed") === "true") return true;
    const cls = String(el.className || "").toLowerCase();
    return /active|selected|checked|current|bg-/.test(cls);
  }

  async function setModifiers(btnMap, desired) {
    const want = new Set(desired);
    let clicked = false;
    for (const mod of ["n", "m", "f", "r"]) {
      const el = btnMap[mod];
      if (!el) continue;
      const active = isActive(el);
      const shouldBeActive = want.has(mod);
      if (active !== shouldBeActive) {
        el.click();
        clicked = true;
      }
    }
    if (clicked) {
      await new Promise((r) => setTimeout(r, 15));
    }
  }

  async function readVariantsFast(card, baseVal, withVariantClicks) {
    const result = {};
    for (const v of VARIANTS) {
      result[v] = baseVal;
    }

    if (!withVariantClicks) return result;

    const btnMap = findCardButtons(card);
    if (Object.keys(btnMap).length === 0) return result;

    const initialActive = ["n", "m", "f", "r"].filter((m) => btnMap[m] && isActive(btnMap[m]));

    // Быстрая проверка: меняет ли первый клик значение в карточке
    await setModifiers(btnMap, ["r"]);
    const afterTestVal = extractValue(card.innerText || "");
    if (afterTestVal === null || afterTestVal === baseVal) {
      await setModifiers(btnMap, initialActive);
      return result;
    }

    for (const variant of VARIANTS) {
      await setModifiers(btnMap, VARIANT_CLICKS[variant] || []);
      const curVal = extractValue(card.innerText || "");
      if (curVal !== null) {
        result[variant] = curVal;
      }
    }

    await setModifiers(btnMap, initialActive);
    return result;
  }

  async function harvestVisiblePets(withVariantClicks = false) {
    let added = 0;
    const nodes = [...document.querySelectorAll("div, li, article, section, a")];

    for (const el of nodes) {
      const text = el.innerText || "";
      if (!text || text.length > 600) continue;

      const baseVal = extractValue(text);
      if (baseVal === null) continue;

      const lines = text.split(/\r?\n/).map((s) => s.trim()).filter(Boolean);
      const name = extractName(el, lines);
      const key = slugify(name);
      if (!key || IGNORED_NAMES.has(key)) continue;

      const existing = collectedMap.get(key);
      if (!existing || (existing.fr === 0 && baseVal > 0)) {
        const variantsObj = await readVariantsFast(el, baseVal, withVariantClicks);
        collectedMap.set(key, variantsObj);
        added++;
      }
    }

    if (added > 0) saveProgress();
    return added;
  }

  function buildLua(petsMap) {
    const lines = ["return {"];
    for (const [key, variantsObj] of petsMap.entries()) {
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
    await harvestVisiblePets(false);
    const luaText = buildLua(collectedMap);
    const jsonText = JSON.stringify(Object.fromEntries(collectedMap), null, 2);

    downloadFile("amvgg_pets.lua", luaText);
    downloadFile("amvgg_pets.json", jsonText, "application/json;charset=utf-8");

    if (typeof GM_setClipboard === "function") {
      GM_setClipboard(luaText);
    }

    alert(`Выгружено петов: ${collectedMap.size}\nLua скопирован в буфер.`);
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

    // Большой прыжок, чтобы брать больше петов за один проход
    const stepPx = Math.max(1200, Math.floor(window.innerHeight * 2.5));
    let idleSteps = 0;

    await harvestVisiblePets(false);
    updateUI();

    while (!stopRequested) {
      const beforeY = window.scrollY;
      const beforeCount = collectedMap.size;

      window.scrollBy({ top: stepPx, behavior: "instant" });
      await new Promise((r) => setTimeout(r, 120));

      await harvestVisiblePets(false);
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

  const observer = new MutationObserver(() => addPanel());
  observer.observe(document.documentElement, { childList: true, subtree: true });
  addPanel();
})();
