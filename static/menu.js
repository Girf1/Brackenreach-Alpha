'use strict';

window.BrackenreachMenu = (() => {
  const byId = (id) => document.getElementById(id);
  const menuButtons = ['menu-continue', 'menu-new', 'menu-load', 'menu-credits'];
  const progressNames = { complete: 'Story complete', defeated: 'Run ended' };
  const stampFormatter = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' });

  let catalog = null;
  let hooks;
  let mode = 'load';
  let busy = false;
  let restartEntry = null;

  function node(tag, className, text) {
    const result = document.createElement(tag);
    if (className) result.className = className;
    if (text !== undefined) result.textContent = text;
    return result;
  }

  function heroName(entry) {
    return (typeof entry.hero === 'string' ? entry.hero : entry.hero?.name) || 'Unnamed hero';
  }

  function lastSave() {
    const campaigns = catalog?.campaigns || [];
    const remembered = hooks.lastCampaign();
    return campaigns.find(({ id }) => id === remembered) || campaigns[0];
  }

  function setMessage(id, text = '') {
    const message = byId(id);
    message.textContent = text;
    message.hidden = !text;
  }

  function setBusy(value) {
    busy = value;
    for (const id of menuButtons) byId(id).disabled = value;
    byId('menu-continue').disabled = value || !lastSave();
    for (const button of byId('save-slots').querySelectorAll('button')) button.disabled = value;
    for (const id of ['close-saves', 'cancel-restart']) byId(id).disabled = value;
    byId('confirm-restart').disabled = value || !restartEntry;
  }

  function renderProject() {
    const { studio, copyright, github_url: github, title } = catalog?.project || {};
    if (title) {
      byId('menu-title').textContent = title;
      document.title = title;
    }
    byId('studio-name').textContent = studio || '';
    byId('credits-studio').hidden = !studio;
    setMessage('credits-copyright', copyright);
    setMessage('title-copyright', copyright ? `${copyright}  ·  Beta` : 'Beta');
    const repository = byId('project-repository');
    repository.hidden = true;
    repository.removeAttribute('href');
    if (!github) return;
    try {
      const url = new URL(github);
      if (url.protocol === 'https:' && url.hostname === 'github.com' && !url.username && !url.password) {
        repository.href = url.href;
        repository.hidden = false;
      }
    } catch {
      // A missing or malformed link leaves the credits self-contained.
    }
  }

  async function refresh() {
    catalog = await hooks.request('/api/campaigns');
    hooks.onCatalog(catalog);
    const resume = lastSave();
    setMessage('menu-continue-save', resume ? `Slot ${resume.slot} · ${heroName(resume)}` : '');
    const narration = catalog.ai?.enabled === false
      ? 'Built-in narration is active. Open stories have limited narration in this mode.' : '';
    const status = byId('menu-narration');
    if (status.textContent !== narration) status.textContent = narration;
    renderProject();
    setBusy(busy);
  }

  function finishNavigation(campaign, options) {
    for (const id of ['restart-dialog', 'saves-dialog']) {
      const dialog = byId(id);
      if (dialog.open) dialog.close();
    }
    setMessage('menu-error');
    return hooks.enterCampaign(campaign, options);
  }

  async function load(entry) {
    if (!entry || busy) return;
    const slotsOpen = byId('saves-dialog').open;
    const message = slotsOpen ? 'saves-status' : 'menu-error';
    setMessage(message, slotsOpen ? 'Opening save…' : '');
    hooks.setBusy(true);
    try {
      await finishNavigation(await hooks.request(`/api/campaigns/${encodeURIComponent(entry.id)}`));
    } catch (error) {
      if (error.status === 404 || error.status === 409) {
        try {
          await refresh();
          if (slotsOpen) renderSlots();
        } catch { /* Keep the original load error for the player. */ }
      }
      setMessage(message, error.message);
    } finally {
      hooks.setBusy(false);
    }
  }

  function button(text, style, label, action) {
    const control = node('button', `button ${style}`, text);
    control.type = 'button';
    control.disabled = busy;
    control.setAttribute('aria-label', label);
    control.addEventListener('click', action);
    return control;
  }

  function showRestart(entry) {
    restartEntry = entry;
    byId('confirm-restart').disabled = false;
    byId('restart-title').textContent = `Restart Slot ${entry.slot}?`;
    byId('restart-description').textContent = `${heroName(entry)} will start this story again with their original character choices. This clears the current progress in this slot.`;
    setMessage('restart-error');
    byId('restart-dialog').showModal();
    byId('cancel-restart').focus();
  }

  function describeSlot(slot, entry) {
    const card = node('li', 'save-slot');
    card.dataset.occupied = String(Boolean(entry));
    const content = node('div', 'save-slot-content');
    content.append(node('p', 'save-slot-label', `Slot ${slot}`));
    if (entry) {
      content.append(node('h3', 'save-slot-name', heroName(entry)));
      const status = [window.BrackenreachStorySetup.modeName(entry.play_mode), entry.chapter,
        entry.location, progressNames[entry.status]].filter(Boolean).join(' · ');
      if (status) content.append(node('p', 'save-slot-status', status));
      const savedAt = new Date(entry.updated_at);
      if (entry.updated_at && Number.isFinite(savedAt.valueOf())) {
        const timestamp = node('time', 'save-slot-time', stampFormatter.format(savedAt));
        timestamp.dateTime = savedAt.toISOString();
        content.append(timestamp);
      }
    } else {
      content.append(node('h3', 'save-slot-name', 'Empty'));
    }
    card.append(content);

    const actions = node('div', 'save-slot-actions');
    if (entry && mode === 'load') {
      actions.append(
        button('Load', 'button-primary', `Load Slot ${slot} for ${heroName(entry)}`, () => load(entry)),
        button('Restart', 'button-quiet', `Restart Slot ${slot} for ${heroName(entry)}`, () => showRestart(entry)),
      );
    } else if (!entry && mode === 'new') {
      actions.append(button('Select', 'button-outline', `Select Slot ${slot}`, () => {
        byId('saves-dialog').close();
        hooks.buildHero(slot);
      }));
    }
    if (actions.childElementCount) card.append(actions);
    return card;
  }

  function renderSlots() {
    const entries = new Map((catalog?.campaigns || []).map((entry) => [entry.slot, entry]));
    const count = Math.max(6, catalog?.slot_count || 0, ...entries.keys());
    const list = byId('save-slots');
    list.replaceChildren(...Array.from({ length: count }, (_, index) => describeSlot(index + 1, entries.get(index + 1))));
    if (mode === 'new') {
      setMessage('saves-status', entries.size < count ? 'Choose an empty slot.' : 'Every slot is occupied. Choose Load Game to play a saved adventure.');
    } else {
      setMessage('saves-status', entries.size ? 'Progress saves after every turn.' : 'Start a new game to create your first save.');
    }
  }

  async function openSaves(action) {
    if (busy) return;
    mode = action;
    byId('saves-title').textContent = mode === 'new' ? 'New Game' : 'Load Game';
    byId('save-slots').replaceChildren();
    setMessage('saves-status', 'Checking saves…');
    byId('saves-dialog').showModal();
    hooks.setBusy(true);
    try {
      await refresh();
      renderSlots();
    } catch (error) {
      setMessage('saves-status', error.message);
    } finally {
      hooks.setBusy(false);
    }
  }

  async function restart(event) {
    event.preventDefault();
    if (busy || !restartEntry) return;
    const { slot, id: campaign_id, version } = restartEntry;
    setMessage('restart-error');
    hooks.setBusy(true);
    try {
      await finishNavigation(await hooks.request(`/api/saves/${slot}/restart`, { campaign_id, version }), { revealOpening: true });
    } catch (error) {
      if (error.status === 404 || error.status === 409) {
        restartEntry = null;
        try {
          await refresh();
          renderSlots();
        } catch { /* The restart error still describes what happened. */ }
      }
      setMessage('restart-error', error.message);
    } finally {
      hooks.setBusy(false);
    }
  }

  function init(options) {
    hooks = options;
    byId('menu-continue').addEventListener('click', () => load(lastSave()));
    byId('menu-new').addEventListener('click', () => openSaves('new'));
    byId('menu-load').addEventListener('click', () => openSaves('load'));
    byId('menu-credits').addEventListener('click', () => byId('credits-dialog').showModal());
    byId('restart-form').addEventListener('submit', restart);
    byId('restart-dialog').addEventListener('close', () => { restartEntry = null; });
    for (const id of ['saves-dialog', 'restart-dialog']) {
      byId(id).addEventListener('cancel', (event) => {
        if (busy) event.preventDefault();
      });
    }
  }

  return { init, refresh, setBusy, openSaves };
})();
