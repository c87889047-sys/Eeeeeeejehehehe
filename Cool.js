// ==UserScript==
// @name         AMVGG Pets Value Extractor
// @namespace    https://amvgg.com/
// @version      1.1.0
// @description  Собирает питомцев с amvgg.com/values/pets, показывает наш оффер и сидит внизу слева
// @match        *://*/*
// @run-at       document-end
// @grant        none
// ==/UserScript==

(() => {
  if (!location.hostname.includes("amvgg.com")) return;

  // Здесь можно отмечать наши выбранные названия петов в нижнем регистре, чтобы видеть «Наш оффер»
  const OUR_OFFER_PETS = new Set([
    // например: "bat dragon", "shadow dragon", "cow"
  ]);

  const humanizeSlug = (slug) =>
    decodeURIComponent(slug || "")
      .replace(/_/g, " ")
      .replace(/\s+/g, " ")
      .trim()
      .toLowerCase();

  const extractPetsFromPage = () => {
    const found = new Map();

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

  const calcOurOffer = (items) => {
    if (!OUR_OFFER_PETS.size) {
      return { count: 0, total: 0, missing: [] };
    }
    const mapByName = new Map(items.map((x) => [x.name, x.value]));
    let total = 0;
    let count = 0;
    const missing = [];

    for (const petName of OUR_OFFER_PETS) {
      count += 1;
      const v = mapByName.get(petName);
      if (typeof v === "number") {
        total += v;
      } else {
        missing.push(petName);
      }
    }

    return {
      count,
      total: Math.round(total * 1000) / 1000,
      missing,
    };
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
    const offer = calcOurOffer(items);
    const withValCount = items.filter((x) => x.value !== null).length;
    window.__amvggExtractedPets = items;
    window.__amvggLuauBlock = luauCode;
    window.__amvggOurOffer = offer;

    const panel = document.createElement("div");
    panel.id = "__amvgg_extractor_panel";
    panel.style.cssText = [
      "position:fixed",
      "bottom:12px",
      "left:12px",
      "z-index:2147483647",
      "width:min(94vw,440px)",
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

    const ourOfferBox = document.createElement("div");
    ourOfferBox.style.cssText =
      "background:#1f2433;border:1px solid #343c54;border-radius:6px;padding:6px 8px;color:#b8d0ff;font-size:11px;";
    ourOfferBox.textContent = offer.count
      ? `Наш оффер: ${offer.count} шт. | Сумма: ${offer.total}${
          offer.missing.length ? ` (без value: ${offer.missing.join(", ")})` : ""
        }`
      : `Наш оффер: 0 шт. (впиши имена в OUR_OFFER_PETS в коде)`;

    const area = document.createElement("textarea");
    area.value = luauCode;
    area.readOnly = true;
    area.style.cssText = [
      "width:100%",
      "height:190px",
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
    panel.appendChild(ourOfferBox);
    panel.appendChild(area);
    panel.appendChild(row);

    (document.body || document.documentElement).appendChild(panel);
  };

  setTimeout(() => {
    showPanel(extractPetsFromPage());
  }, 1800);
})();
