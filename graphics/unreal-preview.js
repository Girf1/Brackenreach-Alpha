'use strict';

// Loaded only by the local Unreal studio launcher.
(() => {
  const panels = new Map();
  const selector = '.character-art';
  const watched = '.character-display,' + selector;
  const waiting = 'Waiting for Unreal to render this look…';
  const browserView = 'Unreal is closed. You can keep playing and rotating your character here.';
  const missingLook = new WeakSet();
  let closed = false;
  let checkState = false;
  let timer = null;
  let request = null;

  function reset(panel, text) {
    if (panel.image) {
      panel.image.onload = panel.image.onerror = null;
      panel.image.remove();
      panel.image.removeAttribute('src');
    }
    panel.image = null;
    panel.path = '';
    if (panel.status.textContent !== text) panel.status.textContent = text;
  }

  function attach(display) {
    const details = document.createElement('details');
    details.className = 'unreal-camera';
    const summary = document.createElement('summary');
    summary.textContent = 'Unreal camera';
    const status = document.createElement('p');
    status.setAttribute('role', 'status');
    details.append(summary, status);
    display.append(details);
    return { display, details, status, look: '', view: '', active: false, epoch: 0, path: '', image: null };
  }

  function show(panel, frame, epoch) {
    if (epoch !== panel.epoch || !panel.active) return;
    if (frame?.frames !== true || frame.look !== panel.look || !Number.isSafeInteger(frame.revision) || frame.revision < 1) {
      reset(panel, frame?.look === panel.look && frame.unavailable
        ? 'Unreal could not capture this look. You can still rotate the game preview.' : waiting);
      return;
    }
    const url = '/studio-frames/' + panel.look + '/' + frame.revision + '/' + panel.view + '.png';
    if (panel.path === url) return;
    reset(panel, 'Loading the Unreal camera…');
    panel.path = url;
    const image = new Image(512, 512);
    panel.image = image;
    image.alt = panel.view === 'loadout' ? 'Unreal full-body view of this character' : 'Unreal portrait of this character';
    image.decoding = 'async';
    const current = () => panel.epoch === epoch && panel.image === image && panel.active && panel.display.isConnected;
    const failed = () => { if (current()) reset(panel, 'The camera image is unavailable. Retrying…'); };
    image.onerror = failed;
    image.onload = () => {
      if (!current()) return;
      if (image.naturalWidth !== 512 || image.naturalHeight !== 512) { failed(); return; }
      panel.status.textContent = '';
      panel.details.append(image);
    };
    image.src = url;
  }

  async function poll() {
    timer = null;
    const active = [...panels.values()].filter(panel => panel.active).map(panel => [panel, panel.epoch]);
    if (closed || (!active.length && !checkState)) return;
    checkState = false;
    const controller = new AbortController();
    request = controller;
    const timeout = setTimeout(() => controller.abort(), 5000);
    try {
      const reply = await fetch('/api/studio/frames', { headers: { 'X-Brackenreach-Client': 'local-game' },
        mode: 'same-origin', redirect: 'error', cache: 'no-store', signal: controller.signal });
      if (!reply.ok) throw new Error('Camera unavailable');
      const frame = await reply.json();
      if (frame.closed === true) {
        closed = true;
        sync();
      } else {
        for (const [panel, epoch] of active) show(panel, frame, epoch);
      }
    } catch {
      for (const [panel, epoch] of active) {
        if (panel.active && panel.epoch === epoch) reset(panel, 'The Unreal camera is unavailable. Retrying…');
      }
    } finally {
      clearTimeout(timeout);
      request = null;
      schedule(1500);
    }
  }

  function schedule(delay) {
    if (closed || document.hidden || (!checkState && ![...panels.values()].some(panel => panel.active))) {
      clearTimeout(timer);
      timer = null;
      if (closed || document.hidden) request?.abort();
    } else if (timer === null && !request) {
      timer = setTimeout(poll, delay);
    }
  }

  function sync() {
    const present = new Set();
    for (const picture of document.querySelectorAll(selector)) {
      const look = picture.dataset.studioLook;
      const display = picture.closest('.character-display');
      if (!display) continue;
      if (!closed && !/^[0-9a-f]{64}$/.test(look)) {
        if (!missingLook.has(picture)) {
          missingLook.add(picture);
          checkState = true;
        }
        continue;
      }
      missingLook.delete(picture);
      present.add(display);
      const panel = panels.get(display) || attach(display);
      panels.set(display, panel);
      if (closed) {
        panel.active = false;
        panel.epoch++;
        const summary = panel.details.firstElementChild;
        if (summary.textContent !== 'Browser view · Unreal closed') summary.textContent = 'Browser view · Unreal closed';
        reset(panel, browserView);
        continue;
      }
      const view = display.dataset.view === 'loadout' ? 'loadout' : 'portrait';
      const active = panel.details.open && !document.hidden && panel.details.getClientRects().length > 0;
      if (panel.look !== look || panel.view !== view || panel.active !== active) {
        Object.assign(panel, { look, view, active, epoch: panel.epoch + 1 });
        reset(panel, active ? waiting : '');
      }
    }
    for (const [display, panel] of panels) {
      if (!present.has(display)) {
        panel.active = false;
        panel.epoch++;
        reset(panel, '');
        panel.details.remove();
        panels.delete(display);
      }
    }
    schedule(0);
  }

  function affectsCamera(record) {
    if (record.type === 'attributes') return true;
    if (record.target.closest?.('.unreal-camera')) return false;
    const nodes = [...record.addedNodes, ...record.removedNodes];
    return nodes.some(node => node.nodeType === 1 && (node.matches(watched) || node.querySelector(watched)));
  }
  const observer = new MutationObserver(records => { if (records.some(affectsCamera)) sync(); });
  function start() {
    observer.observe(document.body, { subtree: true, childList: true, attributes: true,
      attributeFilter: ['data-studio-look', 'data-view', 'open', 'hidden'] });
    document.addEventListener('visibilitychange', sync);
    sync();
  }
  window.addEventListener('pagehide', () => {
    observer.disconnect();
    document.removeEventListener('visibilitychange', sync);
    for (const panel of panels.values()) { panel.active = false; panel.epoch++; reset(panel, ''); }
    checkState = false;
    request?.abort();
    schedule(0);
  });
  window.addEventListener('pageshow', event => { if (event.persisted) start(); });
  start();
})();
