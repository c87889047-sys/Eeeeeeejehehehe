// ==UserScript==
// @name         AMVGG Pets Value Exporter (Variants)
// @namespace    https://amvgg.com/
// @version      1.5.0
// @description  Собирает петов с amvgg.com по 12 видам (nopotion, r, f, fr, n, nr, nf, nfr, m, mr, mf, mfr)
// @match        https://amvgg.com/*
// @grant        GM_setClipboard
// @grant        GM_download
// ==/UserScript==

(function () {
  "use strict";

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

  // Какие кнопки/модификаторы нажимать для каждой комбинации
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
    // Ищем внутри карточки кликабельные элементы с текстом F / R / N / M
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
    const aria = el.getAttribute("aria-pressed");
    if (aria === "true") return true;
    const cls = String(el.className || "").toLowerCase();
    return /active|selected|checked|current|bg-/.test(cls);
  }

  async function setModifiers(btnMap, desired) {
    const want = new Set(desired);
    for (const mod of ["n", "m", "f", "r"]) {
      const el = btnMap[mod];
      if (!el) continue;
      const active = isActive(el);
      const shouldBeActive = want.has(mod);
      if (active !== shouldBeActive) {
        el.click();
        await new Promise((r) => setTimeout(r, 40));
      }
    }
  }

  async function readVariantsForCard(card, baseVal) {
    const result = {};
    for (const v of VARIANTS) {
      result[v] = baseVal;
    }

    const btnMap = findCardButtons(card);
    const availableCount = Object.keys(btnMap).length;
    if (availableCount === 0) {
      return result;
    }

    const initialActive = ["n", "m", "f", "r"].filter((m) => btnMap[m] && isActive(btnMap[m]));

    for (const variant of VARIANTS) {
      await setModifiers(btnMap, VARIANT_CLICKS[variant] || []);
      const curVal = extractValue(card.innerText || "");
      if (curVal !== null) {
        result[variant] = curVal;
      }
    }

    // Возвращаем исходное состояние переключателей карточки
    await setModifiers(btnMap, initialActive);
    return result;
  }

  async function harvestVisiblePets() {
    let changed = 0;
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
        const variantsObj = await readVariantsForCard(el, baseVal);
        collectedMap.set(key, variantsObj);
        changed++;
      }
    }

    return changed;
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

  async function finishAndExport() {
    await harvestVisiblePets();

    const luaText = buildLua(collectedMap);
    const jsonText = JSON.stringify(Object.fromEntries(collectedMap), null, 2);

    downloadFile("amvgg_pets.lua", luaText);
    downloadFile("amvgg_pets.json", jsonText, "application/json;charset=utf-8");

    if (typeof GM_setClipboard === "function") {
      GM_setClipboard(luaText);
    }

    alert(`Готово! Собрано петов: ${collectedMap.size}\nLua скопирован в буфер.`);
  }

  function updateButtonLabel(label) {
    const btn = document.getElementById("amvgg-export-btn");
    if (btn) btn.textContent = label;
  }

  async function runScrollExport() {
    if (isRunning) {
      stopRequested = true;
      return;
    }

    isRunning = true;
    stopRequested = false;
    collectedMap.clear();

    const stepPx = Math.max(400, Math.floor(window.innerHeight * 0.8));
    let idleSteps = 0;

    await harvestVisiblePets();
    updateButtonLabel(`Scrolling... (${collectedMap.size}) — Tap to Stop`);

    while (!stopRequested) {
      const beforeY = window.scrollY;
      const beforeCount = collectedMap.size;

      window.scrollBy({ top: stepPx, behavior: "instant" });
      await new Promise((r) => setTimeout(r, 350));

      await harvestVisiblePets();
      updateButtonLabel(`Scrolling... (${collectedMap.size}) — Tap to Stop`);

      const afterY = window.scrollY;
      const atBottom =
        window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 20;

      if (afterY === beforeY && collectedMap.size === beforeCount) {
        idleSteps++;
      } else {
        idleSteps = 0;
      }

      if (atBottom && idleSteps >= 4) break;
      if (idleSteps >= 12) break;
    }

    isRunning = false;
    stopRequested = false;
    updateButtonLabel("Export Pets (Lua + JSON)");
    await finishAndExport();
  }

  function addButton() {
    if (document.getElementById("amvgg-export-btn")) return;
    if (!document.body) return;

    const btn = document.createElement("button");
    btn.id = "amvgg-export-btn";
    btn.textContent = "Export Pets (Lua + JSON)";
    Object.assign(btn.style, {
      position: "fixed",
      right: "16px",
      bottom: "16px",
      zIndex: "999999",
      padding: "10px 14px",
      borderRadius: "8px",
      border: "none",
      background: "#2563eb",
      color: "#fff",
      fontWeight: "600",
      cursor: "pointer",
      boxShadow: "0 4px 12px rgba(0,0,0,0.25)",
    });

    btn.addEventListener("click", runScrollExport);
    document.body.appendChild(btn);
  }

  const observer = new MutationObserver(() => addButton());
  observer.observe(document.documentElement, { childList: true, subtree: true });
  addButton();
})();
