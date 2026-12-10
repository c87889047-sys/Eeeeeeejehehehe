(() => {
  const TARGET_HOST = "amvgg.com";

  if (!location.hostname.endsWith(TARGET_HOST)) {
    console.warn(
      `Скрипт предназначен для ${TARGET_HOST}. Текущий сайт: ${location.hostname}. Открой https://amvgg.com/values/pets и запусти снова.`
    );
    return;
  }

  const clean = (s) => (s || "").replace(/\s+/g, " ").trim();

  const selectors = [
    "[data-pet]",
    "[class*='pet-card']",
    "[class*='PetCard']",
    "[class*='value-card']",
    "[class*='item-card']",
    "table tbody tr",
    "main a[href*='/values/pets/']",
    "main a[href*='/pet/']",
  ];

  let elements = [];
  for (const sel of selectors) {
    const found = Array.from(document.querySelectorAll(sel));
    if (found.length >= 5) {
      elements = found;
      break;
    }
  }

  if (elements.length === 0) {
    const root = document.querySelector("main") || document.body;
    elements = Array.from(root.querySelectorAll("div, article, li")).filter((el) => {
      const txt = clean(el.innerText);
      const childCount = el.querySelectorAll("div, article, li").length;
      return /\d/.test(txt) && childCount > 0 && childCount < 15 && txt.length > 6 && txt.length < 300;
    });
  }

  const seen = new Set();
  const pets = [];

  for (const el of elements) {
    const rawText = clean(el.innerText);
    if (!rawText || seen.has(rawText)) continue;
    seen.add(rawText);

    const titleEl = el.querySelector("h1, h2, h3, h4, [class*='name'], [class*='title']") || el;
    const name = clean(titleEl.innerText).split(/\s{2,}|\n/)[0] || rawText.split(" ")[0];

    const starMatch = rawText.match(/[★☆]{1,5}/);
    const demand = starMatch
      ? starMatch[0]
      : clean(el.querySelector("[class*='demand'], [data-demand]")?.innerText) || null;

    const values = [];
    for (const m of rawText.matchAll(/\b(Regular|Standard|Normal|Neon|Mega|FR|R|F)\b[:\s-]*(\d+(?:\.\d+)?)/gi)) {
      values.push({ variant: m[1].toLowerCase(), value: Number(m[2]) });
    }

    if (values.length === 0) {
      for (const m of rawText.matchAll(/\b\d+\.\d+\b|\b\d{2,}\b/g)) {
        values.push({ variant: `val_${values.length + 1}`, value: Number(m[0]) });
      }
    }

    const link = el.tagName === "A" ? el.href : el.querySelector("a[href]")?.href || null;

    pets.push({
      site: TARGET_HOST,
      name,
      values,
      demand,
      url: link,
    });
  }

  const result = {
    source: location.href,
    scrapedAt: new Date().toISOString(),
    count: pets.length,
    pets,
  };

  const json = JSON.stringify(result, null, 2);

  const blob = new Blob([json], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = "amvgg-pets.json";
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);

  if (navigator.clipboard?.writeText) {
    navigator.clipboard.writeText(json).catch(() => {});
  }

  console.log(`[${TARGET_HOST}] Найдено записей: ${pets.length}`, pets.slice(0, 10));
  window.__amvggPets = result;
  return result;
})();
