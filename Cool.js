// ==UserScript==
// @name         AdoptFromMe Value Dumper
// @namespace    http://tampermonkey.net/
// @version      1.0
// @description  Dump visible pet/item values on adoptfrom.me
// @match        *://*.adoptfrom.me/*
// @match        *://adoptfrom.me/*
// @grant        none
// ==/UserScript==

(function() {
  'use strict';

  function createDumperButton() {
    if (document.getElementById('afm-dump-btn')) return;

    const btn = document.createElement('button');
    btn.id = 'afm-dump-btn';
    btn.textContent = 'Dump RP';
    btn.style.cssText = 'position:fixed;bottom:16px;right:16px;z-index:2147483647;padding:10px 14px;border-radius:10px;border:none;background:#7c3aed;color:#fff;font-weight:700;font-size:13px;box-shadow:0 4px 14px rgba(0,0,0,0.3);';

    btn.onclick = () => {
      const cards = [...document.querySelectorAll('a, article, li, div')]
        .map(el => el.innerText ? el.innerText.trim().replace(/\s+/g, ' ') : '')
        .filter(txt => txt.includes('RP') && txt.length < 180);

      const unique = [...new Set(cards)];
      const output = unique.length ? unique.join('\n') : document.body.innerText;

      const box = document.createElement('textarea');
      box.value = output;
      box.style.cssText = 'position:fixed;inset:16px;z-index:2147483647;background:#11131a;color:#f4f4f5;padding:14px;border-radius:12px;border:1px solid #7c3aed;font-size:12px;';

      const close = document.createElement('button');
      close.textContent = 'Закрыть';
      close.style.cssText = 'position:fixed;top:24px;right:24px;z-index:2147483647;padding:8px 12px;border-radius:8px;border:none;background:#ef4444;color:#fff;font-weight:700;';
      close.onclick = () => {
        box.remove();
        close.remove();
      };

      document.body.append(box, close);
    };

    document.body.appendChild(btn);
  }

  const obs = new MutationObserver(createDumperButton);
  obs.observe(document.documentElement, { childList: true, subtree: true });
  createDumperButton();
})();
