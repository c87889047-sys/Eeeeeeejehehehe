// ==UserScript==
// @name         AMVGG Pets Value Extractor
// @namespace    https://amvgg.com/
// @version      1.0.0
// @description  Собирает питомцев и их значения с amvgg.com/values/pets в формате PET_VALUES для Luau
// @match        *://*/*
// @run-at       document-end
// @grant        none
// ==/UserScript==

(() => {
  if (!location.hostname.includes("amvgg.com")) return;

  const humanizeSlug = (slug) =>
    decodeURIComponent(slug || "")
      .replace(/_/g, " ")
      .replace(/\s+/g, " ")
      .trim()
      .toLowerCase();

  const extractPetsFromPage = () => {
    const found = new Map();

    // 1. Собираем имена всех петов по ссылкам вида /pet/<Name>
    document.querySelectorAll('a[href*="/pet/"]').forEach((a) => {
      try {
        const u = new URL(a.href, location.origin);
        const m = u.pathname.match(/\/pet\/([^/?#]+)/i);
        if (m && m[1]) {
          const name = humanizeSlug(m[1]);
          if (name && !found.has(name)) {
            found.set(name, { name, value: null, url: a.href });
          }
        }
      } catch (_) {}
    });

    // 2. Пытаемся вытащить значение Value рядом с названием пета в DOM
    const walker = document.createTreeWalker(
      document.body || document.documentElement,
      NodeFilter.SHOW_ELEMENT
    );

    const petNamesSorted = Array.from(found.keys()).sort((a, b) => b.length - a.length);

    let el = walker.currentNode;
    while (el) {
      const txt = (el.innerText || "").replace(/\s+/g, " ").trim();
      if (txt.length > 0 && txt.length < 220 && /value/i.test(txt)) {
        const valMatch = txt.match(/value\s*[:\-]?\s*([0-9]+(?:\.[0-9]+)?)/i);
        if (valMatch) {
          const numVal = Number(valMatch[1]);
          const lowerTxt = txt.toLowerCase();
          for (const petName of petNamesSorted) {
            if (lowerTxt.includes(petName)) {
              const entry = found.get(petName);
              if (entry && entry.value === null && !Number.isNaN(numVal)) {
                entry.value = numVal;
              }
              break;
            }
          }
        }
      }
      el = walker.nextNode();
    }

    return Array.from(found.values());
  };

  const toLuauBlock = (items) => {
    const withVal = items.filter((x) => x.value !== null);
    const lines = [
      `-- Собрано с ${location.href} (всего найдено ссылок/петов: ${items.length}, с Value на странице: ${withVal.length})`,
    ];

    for (const item of items) {
      const v = item.value !== null ? item.value : 0;
      const safeKey = item.name.replace(/"/g, '\\"');
      lines.push(
        `\t["${safeKey}"] = { r_nopotion = ${v}, r_ride = ${v}, r_fly = ${v}, r_fr = ${v}, n_nopotion = ${v}, n_ride = ${v}, n_fly = ${v}, n_fr = ${v}, m_nopotion = ${v}, m_ride = ${v}, m_fly = ${v}, m_fr = ${v} },`
      );
    }

    return lines.join("\n");
  };

  const showPanel = (items) => {
    const existing = document.getElementById("__amvgg_extractor_panel");
    if (existing) existing.remove();

    const luauCode = toLuauBlock(items);
    const withValCount = items.filter((x) => x.value !== null).length;
    window.__amvggExtractedPets = items;
    window.__amvggLuauBlock = luauCode;

    const panel = document.createElement("div");
    panel.id = "__amvgg_extractor_panel";
    panel.style.cssText = [
      "position:fixed",
      "bottom:12px",
      "right:12px",
      "z-index:2147483647",
      "width:min(94vw,460px)",
      "background:#16181f",
      "color:#f3f5fa",
      "border:1px solid #3a4054",
      "border-radius:10px",
      "padding:10px",
      "font-family:monospace",
      "font-size:12px",
      "box-shadow:0 8px 24px rgba(0,0,0,0.45)",
      "display:flex",
      "flex-direction:column",
      "gap:8px",
    ].join(";");

    const info = document.createElement("div");
    info.textContent = `AMVGG Pets: ${items.length} | С Value: ${withValCount}`;
    info.style.fontWeight = "bold";

    const area = document.createElement("textarea");
    area.value = luauCode;
    area.readOnly = true;
    area.style.cssText = [
      "width:100%",
      "height:210px",
      "background:#0e1015",
      "color:#9ef0b8",
      "border:1px solid #2b3040",
      "border-radius:6px",
      "padding:6px",
      "font-size:11px",
      "box-sizing:border-box",
    ].join(";");

    const row = document.createElement("div");
    row.style.cssText = "display:flex;gap:6px;flex-wrap:wrap;";

    const copyBtn = document.createElement("button");
    copyBtn.textContent = "Копировать Luau";
    copyBtn.style.cssText =
      "padding:6px 10px;border:none;border-radius:6px;background:#3a7df0;color:#fff;font-weight:bold;cursor:pointer;";
    copyBtn.addEventListener("click", () => {
      area.focus();
      area.select();
      let ok = false;
      try {
        ok = document.execCommand("copy");
      } catch (_) {}

      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard
          .writeText(luauCode)
          .then(() => {
            copyBtn.textContent = "Скопировано!";
          })
          .catch(() => {
            copyBtn.textContent = ok ? "Скопировано!" : "Выделено — скопируй";
          });
      } else {
        copyBtn.textContent = ok ? "Скопировано!" : "Выделено — скопируй";
      }
    });

    const rescanBtn = document.createElement("button");
    rescanBtn.textContent = "Пересканировать";
    rescanBtn.style.cssText =
      "padding:6px 10px;border:none;border-radius:6px;background:#2e9f61;color:#fff;font-weight:bold;cursor:pointer;";
    rescanBtn.addEventListener("click", () => showPanel(extractPetsFromPage()));

    const closeBtn = document.createElement("button");
    closeBtn.textContent = "Закрыть";
    closeBtn.style.cssText =
      "padding:6px 10px;border:none;border-radius:6px;background:#363b4d;color:#fff;cursor:pointer;";
    closeBtn.addEventListener("click", () => panel.remove());

    row.appendChild(copyBtn);
    row.appendChild(rescanBtn);
    row.appendChild(closeBtn);
    panel.appendChild(info);
    panel.appendChild(area);
    panel.appendChild(row);

    (document.body || document.documentElement).appendChild(panel);
  };

  setTimeout(() => {
    showPanel(extractPetsFromPage());
  }, 1800);
})();
