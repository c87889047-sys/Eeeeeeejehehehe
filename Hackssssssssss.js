// ==UserScript==
// @name         AMVGG Pets Value Exporter
// @namespace    https://amvgg.com/
// @version      1.2.0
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
    "login", "search pets...", "f", "r", "n", "m",
  ]);

  function slugify(name) {
    return String(name || "")
      .toLowerCase()
      .trim()
      .replace(/['’]/g, "")
      .replace(/[^a-z0-9]+/g, "_")
      .replace(/^_+|_+$/g, "");
  }

  function extractValueFromLines(lines) {
    // 1. Ищем "Value 0.003" в одной строке
    for (const line of lines) {
      const m = line.match(/\bvalue\b[:\s]*([0-9]+(?:[.,][0-9]+)?)/i);
      if (m) {
        const num = parseFloat(m[1].replace(",", "."));
        if (Number.isFinite(num)) return num;
      }
    }
    // 2. Ищем строку "Value" и следующее за ней число
    for (let i = 0; i < lines.length - 1; i++) {
      if (/^value\b/i.test(lines[i].trim())) {
        const m = lines[i + 1].trim().match(/^([0-9]+(?:[.,][0-9]+)?)$/);
        if (m) {
          const num = parseFloat(m[1].replace(",", "."));
          if (Number.isFinite(num)) return num;
        }
      }
    }
    return null;
  }

  function findPetName(card, lines) {
    // Сначала пробуем img[alt] (часто там лежит чистое имя пета вроде "Dog" или "Mahi Mahi")
    const imgs = [...card.querySelectorAll("img[alt]")];
    for (const img of imgs) {
      const alt = (img.alt || "").trim();
      const low = alt.toLowerCase();
      if (
        alt.length >= 2 &&
        alt.length <= 60 &&
        !UI_NOISE.has(low) &&
        !/icon|badge|potion|fly|ride|neon|mega|star|demand|value/i.test(low)
      ) {
        return alt;
      }
    }

    // Потом ищем подходящую текстовую строку
    for (const line of lines) {
      const clean = line.trim();
      const low = clean.toLowerCase();
      if (!clean || UI_NOISE.has(low)) continue;
      if (/^value\b/i.test(low) || /^demand\b/i.test(low)) continue;
      if (/^showing all\b/i.test(low)) continue;
      if (/^[0-9]+([.,][0-9]+)?$/.test(clean)) continue;
      if (/^\d+\s*(months?|days?|weeks?|years?|hours?|mins?)\s*ago$/i.test(low)) continue;
      if (/^[a-z0-9 '&-]{2,60}$/i.test(clean)) {
        return clean;
      }
    }

    return "";
  }

  function scrapePets() {
    const map = new Map();
    const candidates = [...document.querySelectorAll("div, li, article, section, a, button")];

    // Ищем элементы, у которых в innerText есть слово "Value", но нет вложенных элементов с "Value"
    const cards = candidates.filter((el) => {
      const txt = el.innerText || "";
      if (!/\bvalue\b/i.test(txt)) return false;
      if (txt.length > 500) return false;
      const children = [...el.querySelectorAll("div, li, article, section, a, button")];
      const hasInnerWithValue = children.some((ch) => {
        const cTxt = ch.innerText || "";
        return /\bvalue\b/i.test(cTxt) && cTxt.length <= 500;
      });
      return !hasInnerWithValue;
    });

    for (const card of cards) {
      const lines = (card.innerText || "")
        .split(/\r?\n/)
        .map((s) => s.trim())
        .filter(Boolean);

      const val = extractValueFromLines(lines);
      if (val === null) continue;

      const petName = findPetName(card, lines);
      const key = slugify(petName);
      if (!key) continue;

      if (!map.has(key) || (map.get(key) === 0 && val > 0)) {
        map.set(key, val);
      }
    }

    return { map, cardsCount: cards.length };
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
    const { map: petsMap, cardsCount } = scrapePets();
    const luaText = buildLua(petsMap);
    const jsonText = JSON.stringify(Object.fromEntries(petsMap), null, 2);

    downloadFile("amvgg_pets.lua", luaText);
    downloadFile("amvgg_pets.json", jsonText, "application/json;charset=utf-8");

    if (typeof GM_setClipboard === "function") {
      GM_setClipboard(luaText);
    }

    console.log("AMVGG cards found:", cardsCount, "pets exported:", petsMap.size);
    const nonZero = [...petsMap.values()].filter((v) => v > 0).length;
    alert(
      `Карточек с Value: ${cardsCount}\nНайдено петов: ${petsMap.size} (value > 0: ${nonZero})\nLua скопирован в буфер.`
    );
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
