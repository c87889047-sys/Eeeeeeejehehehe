// ==UserScript==
// @name         AdoptFromMe RP Collector
// @namespace    https://adoptfrom.me/
// @version      1.2
// @description  Collects RP entries while scrolling and exports as text or file
// @match        *://*.adoptfrom.me/*
// @match        *://adoptfrom.me/*
// @grant        none
// ==/UserScript==

(function () {
  'use strict';

  if (!window.__rpCollectorSet) {
    window.__rpCollectorSet = new Set();
  }

  function cleanText(str) {
    return (str || '').replace(/\s+/g, ' ').trim();
  }

  function harvest() {
    const candidates = document.querySelectorAll('a, li, article, button, div, span');
    for (const el of candidates) {
      if (el.id && el.id.startsWith('rp-collector-')) continue;
      if (el.children.length > 8) continue;

      const text = cleanText(el.innerText);
      if (!text) continue;
      if (!text.includes('RP')) continue;
      if (text.length < 4 || text.length > 220) continue;

      window.__rpCollectorSet.add(text);
    }
    updateCounter();
  }

  function updateCounter() {
    const badge = document.getElementById('rp-collector-count');
    if (badge) {
      badge.textContent = String(window.__rpCollectorSet.size);
    }
  }

  function downloadDump() {
    harvest();
    const content = [...window.__rpCollectorSet].join('\n');
    const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'adoptfromme-rp.txt';
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  function openPreviewModal() {
    harvest();
    if (document.getElementById('rp-collector-modal')) return;

    const modal = document.createElement('div');
    modal.id = 'rp-collector-modal';
    modal.style.cssText =
      'position:fixed;inset:12px;z-index:2147483647;background:#14131c;color:#f5f3ff;' +
      'border:1px solid #8b5cf6;border-radius:14px;padding:12px;display:flex;flex-direction:column;gap:8px;' +
      'box-shadow:0 12px 32px rgba(0,0,0,0.55);font-family:-apple-system,sans-serif;';

    const topBar = document.createElement('div');
    topBar.style.cssText = 'display:flex;gap:8px;flex-wrap:wrap;align-items:center;justify-content:space-between;';

    const title = document.createElement('strong');
    title.textContent = `Собрано записей: ${window.__rpCollectorSet.size}`;
    title.style.fontSize = '14px';

    const actions = document.createElement('div');
    actions.style.cssText = 'display:flex;gap:8px;flex-wrap:wrap;';

    const copyBtn = document.createElement('button');
    copyBtn.textContent = 'Копировать';
    copyBtn.style.cssText =
      'padding:6px 12px;border-radius:8px;border:none;background:#7c3aed;color:#fff;font-weight:600;';
    copyBtn.onclick = async () => {
      try {
        await navigator.clipboard.writeText(area.value);
        copyBtn.textContent = 'Скопировано';
      } catch (_) {
        area.select();
        document.execCommand('copy');
        copyBtn.textContent = 'Выделено';
      }
    };

    const dlBtn = document.createElement('button');
    dlBtn.textContent = 'Скачать .txt';
    dlBtn.style.cssText =
      'padding:6px 12px;border-radius:8px;border:none;background:#059669;color:#fff;font-weight:600;';
    dlBtn.onclick = downloadDump;

    const clearBtn = document.createElement('button');
    clearBtn.textContent = 'Очистить';
    clearBtn.style.cssText =
      'padding:6px 12px;border-radius:8px;border:none;background:#d97706;color:#fff;font-weight:600;';
    clearBtn.onclick = () => {
      window.__rpCollectorSet.clear();
      area.value = '';
      updateCounter();
      title.textContent = 'Собрано записей: 0';
    };

    const closeBtn = document.createElement('button');
    closeBtn.textContent = 'Закрыть';
    closeBtn.style.cssText =
      'padding:6px 12px;border-radius:8px;border:none;background:#dc2626;color:#fff;font-weight:600;';
    closeBtn.onclick = () => modal.remove();

    const area = document.createElement('textarea');
    area.value = [...window.__rpCollectorSet].join('\n');
    area.style.cssText =
      'flex:1;width:100%;background:#0b0a10;color:#e9d5ff;border:1px solid #4c1d95;' +
      'border-radius:10px;padding:10px;font-size:12px;line-height:1.4;resize:none;';

    actions.append(copyBtn, dlBtn, clearBtn, closeBtn);
    topBar.append(title, actions);
    modal.append(topBar, area);
    document.body.appendChild(modal);
  }

  function mountBar() {
    if (document.getElementById('rp-collector-bar')) return;

    const bar = document.createElement('div');
    bar.id = 'rp-collector-bar';
    bar.style.cssText =
      'position:fixed;bottom:14px;right:14px;z-index:2147483646;display:flex;align-items:center;gap:6px;' +
      'background:#1e1b4b;color:#fff;padding:6px 10px;border-radius:12px;border:1px solid #8b5cf6;' +
      'box-shadow:0 6px 20px rgba(0,0,0,0.35);font-family:-apple-system,sans-serif;font-size:12px;';

    const openBtn = document.createElement('button');
    openBtn.id = 'rp-collector-open
