// ==UserScript==
// @name         AMVGG Pets Value Exporter
// @namespace    https://amvgg.com/
// @version      1.3.0
// @description  Собирает значения петов с amvgg.com и экспортирует в Lua и JSON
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
    "fr", "need trade help?", "join now!",
  ]);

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
    // Ищем "Value 5.6" или "Value: 0.003"
    const m = clean.match(/\bvalue\b[:\s]*([0-9]+(?:[.,][0-9]+)?)/i);
    if (!m) return null;
    const num = parseFloat(m[1].replace(",", "."));
    return Number.isFinite(num) ? num : null;
  }

  function extractName(container, lines) {
    // 1. Пробуем строки текста (обычно имя пета идёт первой осмысленной строкой в карточке)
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

    // 2. Фолбэк: alt у картинки внутри карточки
    const imgs = [...container.querySelectorAll("img[alt]")];
    for (const img of imgs) {
      const alt = (img.alt || "").trim();
      const low = alt.toLowerCase();
      if (
        alt.length >= 2 &&
        alt.length <= 50 &&
        !IGNORED_NAMES.has(low) &&
        !/icon|badge|potion|fly|ride|neon|mega|star|demand|value/i.test(low)
      ) {
        return alt;
      }
    }

    return "";
  }

  function scrapePets() {
    const map = new Map();
    const nodes = [...document.querySelectorAll("div, li, article, section, a")];

    for (const el of nodes) {
      const text = el.innerText || "";
      if (!text || text.length > 600) continue;

      const val = extractValue(text);
      if (val === null) continue;

      const lines = text.split(/\r?\n/).map((s) => s.trim()).filter(Boolean);
      const name = extractName(el, lines);
      const key = slugify(name);
      if (!key) continue;

      // Если ключ уже есть, сохраняем ненулевое значение
      if (!map.has(key)) {
        map.set(key, val);
      } else if (map.get(key) === 0 && val > 0) {
        map.set(key, val);
      }
    }

    return map;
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

  function runExport() {
    const petsMap = scrapePets();
    const luaText = buildLua(petsMap);
    const jsonText = JSON.stringify(Object.fromEntries(petsMap), null, 2);

    downloadFile("amvgg_pets.lua", luaText);
    downloadFile("amvgg_pets.json", jsonText, "application/json;charset=utf-8");

    if (typeof GM_setClipboard === "function") {
      GM_setClipboard(luaText);
    }

    const nonZero = [...petsMap.values()].filter((v) => v > 0).length;
    alert(`Найдено петов: ${petsMap.size} (value > 0: ${nonZero})\nLua скопирован в буфер.`);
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

    btn.addEventListener("click", runExport);
    document.body.appendChild(btn);
  }

  const observer = new MutationObserver(() => addButton());
  observer.observe(document.documentElement, { childList: true, subtree: true });
  addButton();
})();
