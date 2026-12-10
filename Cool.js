// ==UserScript==
// @name         AMVGG Pets Value Exporter
// @namespace    https://amvgg.com/
// @version      1.1.0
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

  const UI_NOISE = new Set([
    "value", "demand", "trading", "info", "calculator", "value list",
    "login", "search pets...", "f", "r", "n", "m", "showing all 809 pets",
  ]);

  function slugify(name) {
    return String(name || "")
      .toLowerCase()
      .trim()
      .replace(/['’]/g, "")
      .replace(/[^a-z0-9]+/g, "_")
      .replace(/^_+|_+$/g, "");
  }

  function parseValueFromText(text) {
    // Ищем "Value 0.003" или "Value: 5.6"
    const m = String(text || "").match(/\bvalue\b[:\s]*([0-9]+(?:[.,][0-9]+)?)/i);
    if (!m) return null;
    const num = parseFloat(m[1].replace(",", "."));
    return Number.isFinite(num) ? num : null;
  }

  function findPetName(card, lines) {
    // Ищем осмысленную строку названия пета (не служебную и не Value/Demand)
    for (const line of lines) {
      const low = line.toLowerCase().trim();
      if (!low || UI_NOISE.has(low)) continue;
      if (/^value\b/i.test(low) || /^demand\b/i.test(low)) continue;
      if (/^[0-9]+([.,][0-9]+)?$/.test(low)) continue;
      if (/^\d+\s*(months?|days?|weeks?|years?)\s*ago$/i.test(low)) continue;
      if (/^[a-z0-9 _-]{2,50}$/i.test(line)) {
        return line.trim();
      }
    }

    // Фолбэк по img alt / title внутри карточки
    const img = card.querySelector("img[alt]");
    if (img && img.alt && !UI_NOISE.has(img.alt.toLowerCase().trim())) {
      return img.alt.trim();
    }
    return "";
  }

  function scrapePets() {
    const map = new Map();
    const allElements = [...document.querySelectorAll("div, li, article, section")];

    // Берём самые "узкие" контейнеры, у которых есть слово Value и число,
    // но нет вложенных контейнеров с таким же "Value <число>"
    const leafCards = allElements.filter((el) => {
      const txt = el.innerText || "";
      if (!/\bvalue\b[:\s]*[0-9]+([.,][0-9]+)?/i.test(txt)) return false;
      const hasInnerValueCard = [...el.querySelectorAll("div, li, article, section")].some(
        (child) => /\bvalue\b[:\s]*[0-9]+([.,][0-9]+)?/i.test(child.innerText || "")
      );
      return !hasInnerValueCard;
    });

    for (const card of leafCards) {
      const lines = (card.innerText || "")
        .split(/\r?\n/)
        .map((s) => s.trim())
        .filter(Boolean);

      const val = parseValueFromText(card.innerText || "");
      if (val === null) continue;

      const petName = findPetName(card, lines);
      const key = slugify(petName);
      if (!key) continue;

      if (!map.has(key) || (map.get(key) === 0 && val > 0)) {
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
    alert(`Готово! Найдено: ${petsMap.size}, с value > 0: ${nonZero}. Lua скопирован в буфер.`);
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
