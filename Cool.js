// ==UserScript==
// @name         AMVGG Debug & Dump
// @namespace    https://amvgg.com/
// @version      8.0.0
// @description  Показывает, что скрипт запустился на amvgg.com, и выгружает текст/карточки
// @match        *://*/*
// @run-at       document-end
// @grant        none
// ==/UserScript==

(() => {
  if (!location.hostname.includes("amvgg.com")) return;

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

    window.__amvggDebug = dump;
    const textOut = JSON.stringify(dump, null, 2);

    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(textOut).catch(() => {});
    }

    alert(
      `AMVGG Debug сработал!\nURL: ${location.href}\nСимволов текста: ${dump.bodyLength}\nСсылок с "pet": ${dump.petLinksCount}\nДанные скопированы в буфер и сохранены в window.__amvggDebug.`
    );
  }, 1500);
})();
