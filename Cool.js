// ==UserScript==
// @name         AdoptFromMe Full Data Grabber
// @namespace    https://adoptfrom.me/
// @version      2.0
// @description  Intercepts JSON/API responses and DOM items on adoptfrom.me and exports JSON/TXT
// @match        *://*.adoptfrom.me/*
// @match        *://adoptfrom.me/*
// @run-at       document-start
// @grant        none
// ==/UserScript==

(function () {
  'use strict';

  const STORAGE_KEY = '__afm_grabber_v2__';

  const state = {
    apiPayloads: [],
    domLines: [],
    seenUrls: new Set(),
    seenLines: new Set()
  };

  try {
    const saved = JSON.parse(sessionStorage.getItem(STORAGE_KEY) || 'null');
    if (saved) {
      if (Array.isArray(saved.apiPayloads)) state.apiPayloads = saved.apiPayloads;
      if (Array.isArray(saved.domLines)) {
        state.domLines = saved.domLines;
        state.seenLines = new Set(saved.domLines);
      }
    }
  } catch (_) {}

  function persist() {
    try {
      sessionStorage.setItem(
        STORAGE_KEY,
        JSON.stringify({
          apiPayloads: state.apiPayloads.slice(-80),
          domLines: state.domLines.slice(-2000)
        })
      );
    } catch (_) {}
  }

  function clean(s) {
    return String(s || '').replace(/\s+/g, ' ').trim();
  }

  function looksLikePetOrValueData(obj) {
    const raw = JSON.stringify(obj);
    if (!raw || raw.length < 15) return false;
    const lower = raw.toLowerCase();
    return (
      lower.includes('value') ||
      lower.includes('rarity') ||
      lower.includes('demand') ||
      lower.includes('potion') ||
      lower.includes('pet') ||
      lower.includes('neon') ||
      lower.includes('mega') ||
      lower.includes('ride') ||
      lower.includes('fly')
    );
  }

  function recordJson(url, data) {
    if (!data || typeof data !== 'object') return;
    if (!looksLikePetOrValueData(data)) return;

    const fingerprint = `${url}::${JSON.stringify(data).slice(0, 400)}`;
    if (state.seenUrls.has(fingerprint)) return;
    state.seenUrls.add(fingerprint);

    state.apiPayloads.push({
      url: String(url || ''),
      capturedAt: new Date().toISOString(),
      data
    });
    persist();
    refreshBadge();
  }

  // Перехват fetch
  const origFetch = window.fetch;
  if (typeof origFetch === 'function') {
    window.fetch = async function (...args) {
      const res = await origFetch.apply(this, args);
      try {
        const clone = res.clone();
        const ct = clone.headers.get('content-type') || '';
        const reqUrl = typeof args[0] === 'string' ? args[0] : (args[0] && args[0].url) || '';
        if (ct.includes('application/json') || reqUrl.includes('json') || reqUrl.includes('api')) {
          clone.text().then((txt) => {
            try {
              const parsed = JSON.parse(txt);
              recordJson(reqUrl, parsed);
            } catch (_) {}
          }).catch(() => {});
        }
      } catch (_) {}
      return res;
    };
  }

  // Перехват XMLHttpRequest
  const OrigXHR = window.XMLHttpRequest;
  if (OrigXHR) {
    const origOpen = OrigXHR.prototype.open;
    const origSend = OrigXHR.prototype.send;

    OrigXHR.prototype.open = function (method, url, ...rest) {
      this.__afmUrl = url;
      return origOpen.call(this, method, url, ...rest);
    };

    OrigXHR.prototype.send = function (...args) {
      this.addEventListener('load', function () {
        try {
          const ct = this.getResponseHeader('content-type') || '';
          const txt = this.responseText || '';
          if (ct.includes('application/json') || txt.trim().startsWith('{') || txt.trim().startsWith('[')) {
            const parsed = JSON.parse(txt);
            recordJson(this.__afmUrl || '', parsed);
          }
        } catch (_) {}
      });
      return origSend.apply(this, args);
    };
  }

  function scanDom() {
    if (!document.body) return;
    const nodes = document.querySelectorAll('a, article, li, tr, div, p, span');
    let added = false;

    for (const el of nodes) {
      if (el.id && el.id.startsWith('afm-v2-')) continue;
      if (el.closest && el.closest('#afm-v2-panel, #afm-v2-modal')) continue;
      if (el.children.length > 10) continue;

      const t = clean(el.innerText);
      if (!t || t.length < 3 || t.length > 240) continue;

      if (/\bRP\b/i.test(t) || /\b(NoPot|FR|NP|Neon|Mega)\b/i.test(t)) {
        if (!state.seenLines.has(t)) {
          state.seenLines.add(t);
          state.domLines.push(t);
          added = true;
        }
      }
    }

    if (added) {
      persist();
      refreshBadge();
    }
  }

  function buildExport(mode) {
    scanDom();
    if (mode === 'json') {
      return JSON.stringify(
        {
          page: location.href,
          exportedAt: new Date().toISOString(),
          apiResponsesCount: state.apiPayloads.length,
          domLinesCount: state.domLines.length,
          apiPayloads: state.apiPayloads,
          domLines: state.domLines
        },
        null,
        2
      );
    }
    return state.domLines.join('\n');
  }

  function triggerDownload(filename, text, mime) {
    const blob = new Blob([text], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1500);
  }

  function refreshBadge() {
    const el = document.getElementById('afm-v2-badge');
    if (el) {
      el.textContent = `API:${state.apiPayloads.length} | DOM:${state.domLines.length}`;
    }
  }

  function openModal(initialMode) {
    if (document.getElementById('afm-v2-modal')) return;

    let currentMode = initialMode || 'json';

    const modal = document.createElement('div');
    modal.id = 'afm-v2-modal';
    modal.style.cssText =
      'position:fixed;inset:10px;z-index:2147483647;background:#0f172a;color:#f8fafc;' +
      'border:1px solid #38bdf8;border-radius:14px;padding:12px;display:flex;flex-direction:column;gap:8px;' +
      'box-shadow:0 16px 40px rgba(0,0,0,0.65);font-family:-apple-system,sans-serif;';

    const header = document.createElement('div');
    header.style.cssText = 'display:flex;flex-wrap:wrap;gap:6px;align-items:center;justify-content:space-between;';

    const info = document.createElement('span');
    info.style.cssText = 'font-size:12px;font-weight:700;color:#7dd3fc;';

    const btns = document.createElement('div');
    btns.style.cssText = 'display:flex;flex-wrap:wrap;gap:6px;';

    const area = document.createElement('textarea');
    area.style.cssText =
      'flex:1;width:100%;background:#020617;color:#e2e8f0;border:1px solid #1e293b;' +
      'border-radius:10px;padding:10px;font-size:11px;line-height:1.35;resize:none;';

    function syncView() {
      area.value = buildExport(currentMode);
      info.textContent = `Режим: ${currentMode.toUpperCase()} | API: ${state.apiPayloads.length} | DOM: ${state.domLines.length}`;
    }

    function makeBtn(label, bg, onClick) {
      const b = document.createElement('button');
      b.textContent = label;
      b.style.cssText = `padding:6px 10px;border-radius:8px;border:none;background:${bg};color:#fff;font-weight:700;font-size:11px;`;
      b.onclick = onClick;
      return b;
    }

    const modeBtn = makeBtn('JSON / TXT', '#0284c7', () => {
      currentMode = currentMode === 'json' ? 'txt' : 'json';
      syncView();
    });

    const copyBtn = makeBtn('Копировать', '#7c3aed', async () => {
      try {
        await navigator.clipboard.writeText(area.value);
        copyBtn.textContent = 'Скопировано';
      } catch (_) {
        area.focus();
        area.select();
        document.execCommand('copy');
        copyBtn.textContent = 'Выделено';
      }
    });

    const dlJsonBtn = makeBtn('Скачать .json', '#059669', () => {
      triggerDownload('adoptfromme-dump.json', buildExport('json'), 'application/json;charset=utf-8');
    });

    const dlTxtBtn = makeBtn('Скачать .txt', '#0d9488', () => {
      triggerDownload('adoptfromme-dump.txt', buildExport('txt'), 'text/plain;charset=utf-8');
    });

    const clearBtn = makeBtn('Сброс', '#d97706', () => {
      state.apiPayloads = [];
      state.domLines = [];
      state.seenUrls.clear();
      state.seenLines.clear();
      sessionStorage.removeItem(STORAGE_KEY);
      refreshBadge();
      syncView();
    });

    const closeBtn = makeBtn('Закрыть', '#dc2626', () => modal.remove());

    btns.append(modeBtn, copyBtn, dlJsonBtn, dlTxtBtn, clearBtn, closeBtn);
    header.append(info, btns);
    modal.append(header, area);
    document.body.appendChild(modal);
    syncView();
  }

  function mountPanel() {
    if (!document.body || document.getElementById('afm-v2-panel')) return;

    const panel = document.createElement('div');
    panel.id = 'afm-v2-panel';
    panel.style.cssText =
      'position:fixed;bottom:14px;right:14px;z-index:2147483646;display:flex;align-items:center;gap:6px;' +
      'background:#0f172a;color:#fff;padding:6px 10px;border-radius:12px;border:1px solid #38bdf8;' +
      'box-shadow:0 8px 24px rgba(0,0,0,0.45);font-family:-apple-system,sans-serif;font-size:11px;';

    const badge = document.createElement('span');
    badge.id = 'afm-v2-badge';
    badge.style.cssText = 'font-weight:700;color:#7dd3fc;padding:0 4px;';

    const openBtn = document.createElement('button');
    openBtn.textContent = 'Открыть';
    openBtn.style.cssText =
      'padding:6px 10px;border-radius:8px;border:none;background:#0284c7;color:#fff;font-weight:700;font-size:11px;';
    openBtn.onclick = () => openModal('json');

    const saveBtn = document.createElement('button');
    saveBtn.textContent = '.JSON';
    saveBtn.style.cssText =
      'padding:6px 10px;border-radius:8px;border:none;background:#059669;color:#fff;font-weight:700;font-size:11px;';
    saveBtn.onclick = () => triggerDownload('adoptfromme-dump.json', buildExport('json'), 'application/json;charset=utf-8');

    panel.append(badge, openBtn, saveBtn);
    document.body.appendChild(panel);
    refreshBadge();
  }

  window.addEventListener('DOMContentLoaded', () => {
    mountPanel();
    scanDom();
  });
  window.addEventListener('load', () => {
    mountPanel();
    scanDom();
  });
  window.addEventListener('scroll', scanDom, { passive: true });
  setInterval(() => {
    mountPanel();
    scanDom();
  }, 1500);
})();
