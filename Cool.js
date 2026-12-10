// ==UserScript==
// @name         AMVGG Pets Value Exporter
// @namespace    https://amvgg.com/
// @version      1.0.0
// @description  Собирает значения петов с amvgg.com/values/pets и экспортирует в JSON и Lua
// @match        https://amvgg.com/values/pets*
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

  function slugify(name) {
    return String(name || "")
      .toLowerCase()
      .trim()
      .replace(/['’]/g, "")
      .replace(/[^a-z0-9]+/g, "_")
      .replace(/^_+|_+$/g, "");
  }

  function parseNum(val) {
    const m = String(val ?? "").replace(",", ".").match(/-?\d+(\.\d+)?/);
    return m ? parseFloat(m[0]) : 0;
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

  async function autoScrollPage() {
    let lastHeight = 0;
    for (let i = 0; i < 50; i++) {
      window.scrollTo(0, document.body.scrollHeight);
      await new Promise((r) => setTimeout(r, 300));
      const newHeight = document.body.scrollHeight;
      if (newHeight === lastHeight && i > 4) break;
      lastHeight = newHeight;
    }
    window.scrollTo(0, 0);
  }

  function scrapeCurrentDom() {
    const map = new Map();
    const links = document.querySelectorAll('a[href*="/values/pets/"]');

    for (const a of links) {
      const href = a.getAttribute("href") || "";
      const slugFromHref = slugify(href.split("/values/pets/")[1]?.split(/[?#]/)[0] || "");
      const card = a.closest("div, li, article, tr") || a;

      const lines = (card.innerText || "")
        .split("\n")
        .map((s) => s.trim())
        .filter(Boolean);

      const rawTitle = (a.innerText || "").trim() || lines[0] || slugFromHref;
      const key = slugify(rawTitle) || slugFromHref;
      if (!key) continue;

      // Ищем числовое значение в тексте карточки
      let val = 0;
      for (const line of lines) {
        if (/^\d+(\.\d+)?$/.test(line)) {
          val = parseNum(line);
          break;
        }
      }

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

  async function runExport(withScroll = true) {
    if (withScroll) {
      await autoScrollPage();
    }

    const petsMap = scrapeCurrentDom();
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

    btn.addEventListener("click", () => runExport(true));
    document.body.appendChild(btn);
  }

  const observer = new MutationObserver(() => addButton());
  observer.observe(document.documentElement, { childList: true, subtree: true });
  addButton();
})();
