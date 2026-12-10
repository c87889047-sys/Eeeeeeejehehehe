// ==UserScript==
// @name         AMVGG Debug & Dump
// @namespace    https://amvgg.com/
// @version      8.1.0
// @description  Показывает debug-данные amvgg.com в удобном блоке на странице и в консоли
// @match        *://*/*
// @run-at       document-end
// @grant        none
// ==/UserScript==

(() => {
  if (!location.hostname.includes("amvgg.com")) return;

  const renderDebugPanel = (dump) => {
    const existing = document.getElementById("__amvgg_debug_panel");
    if (existing) existing.remove();

    const textOut = JSON.stringify(dump, null, 2);
    window.__amvggDebug = dump;
    window.__amvggDebugJson = textOut;

    try {
      console.log("[AMVGG Debug JSON]", textOut);
    } catch (_) {}

    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(textOut).catch(() => {});
    }

    const panel = document.createElement("div");
    panel.id = "__amvgg_debug_panel";
    panel.style.cssText = [
      "position:fixed",
      "bottom:12px",
      "right:12px",
      "z-index:2147483647",
      "width:min(92vw,420px)",
      "max-height:70vh",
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

    const title = document.createElement("div");
    title.textContent = `AMVGG | chars: ${dump.bodyLength} | pet links: ${dump.petLinksCount}`;
    title.style.fontWeight = "bold";

    const area = document.createElement("textarea");
    area.value = textOut;
    area.readOnly = true;
    area.style.cssText = [
      "width:100%",
      "height:180px",
      "background:#0e1015",
      "color:#9ef0b8",
      "border:1px solid #2b3040",
      "border-radius:6px",
      "padding:6px",
      "font-size:11px",
      "box-sizing:border-box",
    ].join(";");

    const btnRow = document.createElement("div");
    btnRow.style.cssText = "display:flex;gap:6px;flex-wrap:wrap;";

    const copyBtn = document.createElement("button");
    copyBtn.textContent = "Копировать JSON";
    copyBtn.style.cssText =
      "padding:6px 10px;border:none;border-radius:6px;background:#3a7df0;color:#fff;font-weight:bold;cursor:pointer;";
    copyBtn.addEventListener("click", () => {
      area.focus();
      area.select();
      let copied = false;
      try {
        copied = document.execCommand("copy");
      } catch (_) {}

      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard
          .writeText(textOut)
          .then(() => {
            copyBtn.textContent = "Скопировано!";
          })
          .catch(() => {
            copyBtn.textContent = copied ? "Скопировано!" : "Выдели вручную";
          });
      } else {
        copyBtn.textContent = copied ? "Скопировано!" : "Выдели вручную";
      }
    });

    const closeBtn = document.createElement("button");
    closeBtn.textContent = "Закрыть";
    closeBtn.style.cssText =
      "padding:6px 10px;border:none;border-radius:6px;background:#363b4d;color:#fff;cursor:pointer;";
    closeBtn.addEventListener("click", () => panel.remove());

    btnRow.appendChild(copyBtn);
    btnRow.appendChild(closeBtn);
    panel.appendChild(title);
    panel.appendChild(area);
    panel.appendChild(btnRow);

    (document.body || document.documentElement).appendChild(panel);
  };

  setTimeout(() => {
    const bodyText = (document.body && document.body.innerText) || "";
    const links = Array.from(document.querySelectorAll("a[href]")).map((a) => a.href);
    const petLinks = links.filter((h) => /pet/i.test(h));

    const dump = {
      url: location.href,
      title: document.title,
      bodyLength: bodyText.length,
      petLinksCount: petLinks.length,
      samplePetLinks: petLinks.slice(0, 15),
      textPreview: bodyText.replace(/\s+/g, " ").trim().slice(0, 2000),
    };

    renderDebugPanel(dump);
  }, 1500);
})();
