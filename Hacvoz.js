// ==UserScript==
// @name         AMVGG Pets Value Exporter
// @namespace    https://amvgg.com/
// @version      1.4.0
// @description  Постепенно скроллит страницу, накапливает всех петов и экспортирует в Lua и JSON
// @match        https://amvgg.com/*
// @grant        GM_setClipboard
// @grant        GM_download
// ==/UserScript==

(function () {
  "use strict";

  const VARIANTS = [
    "r_nopotion", "r_r", "r_f", "r_fr",
    "n_nopotion", "n_r", "n_f", "n_fr",
    "m_nopotion", "m_r", "m_f", "m_fr",
  ];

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
    // 1. Сначала пробуем alt картинки внутри карточки (обычно там чистое имя пета)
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

    // 2. Затем смотрим строки текста внутри карточки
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

  function harvestVisiblePets() {
    let addedOrUpdated = 0;
    const nodes = [...document.querySelectorAll("div, li, article, section, a")];

    for (const el of nodes) {
      const text = el.innerText || "";
      if (!text || text.length > 600) continue;

      const val = extractValue(text);
      if (val === null) continue;

      const lines = text.split(/\r?\n/).map((s) => s.trim()).filter(Boolean);
      const name = extractName(el, lines);
      const key = slugify(name);
      if (!key || IGNORED_NAMES.has(key)) continue;

      if (!collectedMap.has(key)) {
        collectedMap.set(key, val);
        addedOrUpdated++;
      } else if (collectedMap.get(key) === 0 && val > 0) {
        collectedMap.set(key, val);
        addedOrUpdated++;
      }
    }

    return addedOrUpdated;
  }

  function buildLua(petsMap) {
    const lines = ["return {"];
    for (const [key, val] of petsMap.entries()) {
      lines.push(`\t["${key}"] = {`);
      for (const v of VARIANTS) {
        lines.push(`\t\t["${v}"] = ${val},`);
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

  function finishAndExport() {
    harvestVisiblePets();

    const luaText = buildLua(collectedMap);
    const jsonText = JSON.stringify(Object.fromEntries(collectedMap), null, 2);

    downloadFile("amvgg_pets.lua", luaText);
    downloadFile("amvgg_pets.json", jsonText, "application/json;charset=utf-8");

    if (typeof GM_setClipboard === "function") {
      GM_setClipboard(luaText);
    }

    const nonZero = [...collectedMap.values()].filter((v) => v > 0).length;
    alert(
      `Готово! Всего петов: ${collectedMap.size} (value > 0: ${nonZero})\nLua скопирован в буфер.`
    );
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

    harvestVisiblePets();
    updateButtonLabel(`Scrolling... (${collectedMap.size}) — Tap to Stop`);

    while (!stopRequested) {
      const beforeY = window.scrollY;
      const beforeCount = collectedMap.size;

      window.scrollBy({ top: stepPx, behavior: "instant" });
      await new Promise((r) => setTimeout(r, 350));

      harvestVisiblePets();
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
    finishAndExport();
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
