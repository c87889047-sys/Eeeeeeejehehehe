(() => {
  const clean = (s) => (s || "").replace(/\s+/g, " ").trim();

  // Пробуем найти карточки/строки питомцев по вероятным селекторам
  const candidateSelectors = [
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
  for (const sel of candidateSelectors) {
    const found = Array.from(document.querySelectorAll(sel));
    if (found.length >= 5) {
      elements = found;
      break;
    }
  }

  // Fallback: если карточки без явных классов, берём блоки с числовыми значениями внутри main
  if (elements.length === 0) {
    const root = document.querySelector("main") || document.body;
    elements = Array.from(root.querySelectorAll("div, article, li")).filter((el) => {
      const txt = clean(el.innerText);
      const hasNumber = /\b\d+(?:\.\d+)?\b/.test(txt);
      const childBlocks = el.querySelectorAll("div, article, li").length;
      return hasNumber && childBlocks > 0 && childBlocks < 15 && txt.length > 8 && txt.length < 300;
    });
  }

  const parseStarsOrDemand = (el, fullText) => {
    // Ищем звёзды (★ / ☆) или слова demand
    const starMatch = fullText.match(/[★☆]{1,5}/);
    if (starMatch) {
      const filled = (starMatch[0].match(/★/g) || []).length;
      return {
        demandText: starMatch[0],
        demandStars: filled,
      };
    }
    const demandEl = el.querySelector("[class*='demand'], [data-demand]");
    if (demandEl) {
      return { demandText: clean(demandEl.innerText), demandStars: null };
    }
    return { demandText: null, demandStars: null };
  };

  const parseValues = (el, fullText) => {
    // Ищем пары "метрика / значение" (например Regular 0.25, Neon 1.1, Mega 4.5)
    const pairs = [];
    const labeledMatches = fullText.matchAll(
      /\b(Regular|Standard|Normal|Neon|Mega|FR|R|F)\b[:\s-]*(\d+(?:\.\d+)?)/gi
    );
    for (const m of labeledMatches) {
      pairs.push({
        variant: m[1].toLowerCase(),
        value: Number(m[2]),
      });
    }

    if (pairs.length > 0) return pairs;

    // Если меток нет, достаём все числа с точкой или крупные целые
    const nums = Array.from(fullText.matchAll(/\b\d+\.\d+\b|\b\d{2,}\b/g)).map((m) =>
      Number(m[0])
    );
    return nums.map((v, idx) => ({ variant: `val_${idx + 1}`, value: v }));
  };

  const seen = new Set();
  const pets = [];

  for (const el of elements) {
    const rawText = clean(el.innerText);
    if (!rawText || seen.has(rawText)) continue;
    seen.add(rawText);

    const heading =
      el.querySelector("h1, h2, h3, h4, [class*='name'], [class*='title']") || el;
    const name = clean(heading.innerText).split(/\s{2,}|\n/)[0] || rawText.split(" ")[0];

    const values = parseValues(el, rawText);
    const demand = parseStarsOrDemand(el, rawText);

    const link = el.tagName === "A" ? el.href : el.querySelector("a[href]")?.href || null;

    pets.push({
      name,
      values,
      demand: demand.demandText,
      demandStars: demand.demandStars,
      url: link,
      rawText,
    });
  }

  const output = {
    source: location.href,
    scrapedAt: new Date().toISOString(),
    count: pets.length,
    pets,
  };

  const jsonStr = JSON.stringify(output, null, 2);

  // 1. Скачиваем JSON-файл
  const blob = new Blob([jsonStr], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = "amvgg-pets.json";
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);

  // 2. Копируем в буфер обмена (если поддерживается)
  if (navigator.clipboard && navigator.clipboard.writeText) {
    navigator.clipboard.writeText(jsonStr).catch(() => {});
  }

  console.log(`Собрано записей: ${pets.length}`, pets.slice(0, 10));
  window.__amvggPets = output;
  return output;
})();
