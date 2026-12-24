'use strict';

const byId = (id) => document.getElementById(id);
const defaultHero = 'Rowan Vale';
const storageKey = 'brackenreach.last-campaign';
const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
const session = {
  campaign: null,
  journal: null,
  intents: {},
  busy: false,
  retry: null,
  clarification: null,
  feedbackTurn: null,
};

const statusNames = {
  complete: 'Quest complete',
  defeated: 'Hero defeated',
};

const sceneByLocation = {
  'Ferry Landing': 'landing',
  'The Reedbank': 'reedbank',
  'Old Tollhouse': 'tollhouse',
};

const adventurePresentation = { log: 'Adventure log', journal: 'Quest journal', narrator: 'Game Master',
  action: 'What do you do?', button: 'Act', placeholder: 'Describe your action in your own words…', icon: '◇' };
const groundedPresentations = {
  relationship: { log: 'Conversation log', journal: 'Relationship journal', narrator: 'Storyteller',
    action: 'How do you respond?', button: 'Respond', placeholder: 'Say something, ask a question, or suggest what to do together…', icon: '♥' },
  business: { log: 'Business log', journal: 'Goals and plans', narrator: 'Storyteller',
    action: 'What is your next business move?', button: 'Make a move', placeholder: 'Describe what you want to try for your business…', icon: '◆' },
  general: { log: 'Story log', journal: 'Story journal', narrator: 'Storyteller',
    action: 'What happens next?', button: 'Continue', placeholder: 'Describe what your character says or does…', icon: '✦' },
};
const openStoryPresentation = { ...groundedPresentations.general, action: 'What do you do?', button: 'Act', placeholder: '' };
const tabletopStoryPresentation = { ...openStoryPresentation, log: 'Adventure log', journal: 'Quest journal',
  narrator: 'Game Master', placeholder: 'Describe what your hero tries…', icon: '◇' };
const lifePresentation = { ...openStoryPresentation, log: 'Life journal', journal: 'Your path', theme: 'life_paths',
  action: 'How will you spend your time?', button: 'Choose', placeholder: 'Make a choice or ask about your life…', icon: '☀' };
const focusPresentations = {
  family: { log: 'Story log', journal: 'Life journal', theme: 'relationship' },
  craft: { log: 'Story log', journal: 'Work and ambitions', theme: 'business' },
  exploration: { log: 'Expedition log', journal: 'Field journal' },
  investigation: { log: 'Case log', journal: 'Case notes' },
};

function storyPresentation(campaign) {
  if (campaign.play_mode === 'life_paths') return lifePresentation;
  if (campaign.play_mode === 'tabletop') return tabletopStoryPresentation;
  if (campaign.story?.style === 'open') {
    if (!campaign.hero.grounded) return tabletopStoryPresentation;
    const focus = focusPresentations[campaign.story.character_focus];
    return focus ? { ...openStoryPresentation, ...focus } : openStoryPresentation;
  }
  return groundedPresentations[campaign.story?.mode] || adventurePresentation;
}

function element(tag, className, content) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (content !== undefined) node.textContent = content;
  return node;
}

function reportError(message = '', field = 'app-error') {
  const error = byId(field);
  error.textContent = message;
  error.hidden = !message;
}

async function request(path, body) {
  const options = { mode: 'same-origin', redirect: 'error', headers: { 'X-Brackenreach-Client': 'local-game' } };
  if (body !== undefined) {
    options.method = 'POST';
    options.headers['Content-Type'] = 'application/json';
    options.body = JSON.stringify(body);
  }
  const response = await fetch(path, options);

  let data;
  try {
    data = await response.json();
  } catch {
    throw new Error('The game server returned an unexpected response.');
  }
  if (!response.ok) {
    const error = new Error(typeof data.error === 'string' ? data.error : (data.message || 'The game server could not complete that request.'));
    error.status = response.status;
    throw error;
  }
  return data;
}

function lastCampaign(value) {
  try {
    if (value !== undefined) localStorage.setItem(storageKey, String(value));
    return localStorage.getItem(storageKey);
  } catch {
    return null;
  }
}

function campaignPath(campaignId) {
  return `/api/campaigns/${encodeURIComponent(campaignId)}`;
}

function setBusy(busy, message = '') {
  session.busy = busy;
  for (const id of ['close-hero', 'return-to-title', 'new-after-end', 'send-action', 'action',
    'roam-edit-key', 'roam-edit-value', 'roam-edit-save']) {
    byId(id).disabled = busy;
  }
  window.BrackenreachCharacter.setBusy(busy);
  window.BrackenreachMenu.setBusy(busy);
  window.BrackenreachStorySetup.setBusy(busy);
  for (const button of document.querySelectorAll('#suggestions button, #life-choices button, #clarification-choices button')) {
    button.disabled = busy;
  }
  for (const button of document.querySelectorAll('#hero-magic button, #hero-check-actions button')) {
    button.disabled = busy || button.dataset.unavailable === 'true';
  }
  window.BrackenreachEncounter.setBusy(busy);
  const indicator = byId('busy-indicator');
  indicator.textContent = message;
  indicator.hidden = !message;
}

function describeIntent(intent) {
  if (!intent) return '';
  return session.intents[intent] || intent;
}

function formatModifier(modifier) {
  return Number(modifier) < 0 ? `−${Math.abs(modifier)}` : `+${modifier}`;
}

function fillList(id, items) {
  byId(id).replaceChildren(...items.map((item) => element('li', '', item)));
}

function renderCharacter(hero, magic, openStory, canAct) {
  byId('character-panel').hidden = false;
  byId('hero-name').textContent = hero.name;
  const role = [hero.level && `Level ${hero.level}`, hero.race, hero.class].filter(Boolean).join(' ');
  byId('hero-class').textContent = [role, hero.subclass].filter(Boolean).join(' · ');
  const health = byId('health');
  health.max = hero.max_hp;
  health.value = hero.hp;
  health.dataset.low = hero.hp <= hero.max_hp / 3;
  byId('hit-points').textContent = `${hero.hp} / ${hero.max_hp}`;

  const abilities = Object.entries(hero.abilities || {});
  byId('abilities').hidden = !abilities.length;
  byId('abilities').replaceChildren(...abilities.map(([name, modifier]) => {
    const pair = element('div');
    pair.append(element('dt', '', name), element('dd', '', formatModifier(modifier)));
    return pair;
  }));
  byId('hero-checks').hidden = !openStory || !abilities.length;
  byId('hero-check-actions').replaceChildren(...(openStory ? abilities : []).map(([ability]) => {
    const button = element('button', 'button button-outline', `Roll ${ability}`);
    button.type = 'button';
    button.dataset.unavailable = String(!canAct);
    button.disabled = session.busy || !canAct;
    button.addEventListener('click', () => sendAction(`Roll ${ability}`));
    return button;
  }));
  const worn = window.BrackenreachCharacter.renderSheet(hero);
  const packed = (hero.inventory || []).filter((item) => !worn.has(item));
  fillList('inventory', packed.length ? packed : ['Empty']);
  renderSpellbook(hero.spellbook, magic, canAct);
}

function renderSpellbook(spells, magic, canAct) {
  byId('hero-magic').hidden = !magic || !spells?.length;
  if (byId('hero-magic').hidden) return;
  byId('hero-focus').textContent = `${magic.focus} / ${magic.max_focus} focus`;
  const controls = spells.map((spell) => {
    const row = element('div', 'spell-row');
    const button = element('button', 'button button-outline', `Cast ${spell.name}`);
    button.type = 'button';
    button.dataset.unavailable = String(!canAct || spell.cost > magic.focus);
    button.disabled = session.busy || button.dataset.unavailable === 'true';
    button.addEventListener('click', () => sendAction(`Cast ${spell.name}`));
    row.append(button, element('p', 'muted', `${spell.description} ${spell.cost ? `${spell.cost} focus.` : 'No focus cost.'}`));
    return row;
  });
  byId('hero-spells').replaceChildren(...controls);
  const recovery = byId('recover-focus');
  recovery.dataset.unavailable = String(!canAct || magic.focus === magic.max_focus);
  recovery.disabled = session.busy || recovery.dataset.unavailable === 'true';
}

function renderStoryFrame(campaign, presentation) {
  const grounded = presentation !== adventurePresentation;
  const showSheet = !grounded || (campaign.story?.style === 'open' && !campaign.hero.grounded);
  const mode = presentation.theme || (presentation === tabletopStoryPresentation ? 'adventure' : campaign.story?.mode);
  if (mode) byId('main').dataset.storyMode = mode;
  else delete byId('main').dataset.storyMode;
  byId('table-title').textContent = presentation.log;
  byId('transcript').setAttribute('aria-label', campaign.story ? 'Story turns' : 'Adventure turns');
  byId('quest-title').textContent = presentation.journal;
  byId('action-label').textContent = presentation.action;
  byId('send-action').textContent = presentation.button;
  byId('action').placeholder = presentation.placeholder;

  const dashboard = campaign.dashboard;
  byId('story-dashboard').hidden = !dashboard?.stats?.length;
  byId('story-dashboard-title').textContent = dashboard?.heading || '';
  byId('story-dashboard-icon').textContent = presentation.icon;
  byId('story-dashboard-stats').replaceChildren(...(dashboard?.stats || []).map(({ label, value, max }) => {
    const row = element('div');
    row.append(element('dt', '', label), element('dd', '', typeof value === 'number' && max ? `${value} / ${max}` : value));
    if (typeof value === 'number' && typeof max === 'number' && max > 0) {
      const meter = element('progress');
      meter.max = max;
      meter.value = value;
      meter.setAttribute('aria-label', label);
      row.append(meter);
    }
    return row;
  }));

  byId('character-panel').hidden = !showSheet;
  byId('story-profile').hidden = showSheet;
  const editor = byId('roam-edits');
  editor.hidden = campaign.play_mode !== 'free_roam' || campaign.status !== 'active';
  if (editor.dataset.campaign !== campaign.id) {
    editor.open = false;
    editor.dataset.campaign = campaign.id;
    byId('roam-edit-key').selectedIndex = 0;
  }
  byId('coach-mount').hidden = grounded || !campaign.coach;
  if (showSheet) {
    renderCharacter(campaign.hero, campaign.magic, campaign.story?.style === 'open', campaign.status === 'active');
  } else {
    byId('story-profile-name').textContent = campaign.hero.name;
    const gender = campaign.hero.gender || window.BrackenreachStorySetup.presentGender(campaign.hero.gender_id);
    byId('story-profile-gender').textContent = gender;
    byId('story-profile-gender').hidden = !gender;
    const portrait = byId('story-profile-portrait');
    portrait.hidden = !window.BrackenreachCharacter.renderPortrait?.(portrait, campaign.hero);
    const details = byId('story-profile-details');
    const displayed = new Set(dashboard?.stats?.map((stat) => stat.value));
    const profile = window.BrackenreachStorySetup.profileRows(campaign.hero.profile, [], campaign.story?.character_focus)
      .filter(([, value]) => !displayed.has(value));
    details.hidden = profile.length === 0;
    details.replaceChildren(...profile.map(([label, value]) => {
      const row = element('div');
      row.append(element('dt', '', label), element('dd', '', value));
      return row;
    }));
  }
}

function renderRoll(roll) {
  const line = element('div', 'roll');
  line.dataset.success = roll.success;
  const ability = `${formatModifier(roll.modifier - (roll.bonus || 0))}${roll.ability ? ` ${roll.ability}` : ''}`;
  const bonus = roll.bonus ? ` ${formatModifier(roll.bonus)} brace` : '';
  line.append(
    element('span', '', roll.label || 'Ability check'),
    element('strong', '', String(roll.total)),
    element('span', '', `(${roll.die} ${ability}${bonus}) against ${roll.target}`),
    element('span', '', roll.success ? 'Success' : 'Miss'),
  );
  return line;
}

function renderTurn(turn, hero, presentation) {
  const item = element('li', 'turn');
  item.dataset.turnId = turn.id;
  if (turn.action) {
    const player = element('div', 'player-line');
    player.append(element('div', 'speaker', hero.name), element('p', '', turn.action));
    item.append(player);
  }

  const dm = element('div', 'dm-line');
  const speaker = element('div', 'speaker');
  const icon = element('span', 'speaker-icon', '◈');
  icon.setAttribute('aria-hidden', 'true');
  speaker.append(icon, element('span', '', presentation.narrator));
  dm.append(speaker, element('p', 'narration', turn.narration));
  item.append(dm);
  if (turn.roll && (presentation === adventurePresentation || presentation === tabletopStoryPresentation)) {
    item.append(renderRoll(turn.roll));
  }

  if (turn.action) {
    const footer = element('div', 'turn-meta');
    const feedback = element('button', 'button button-quiet', turn.feedback ? 'Edit feedback' : 'Give feedback');
    feedback.type = 'button';
    feedback.setAttribute('aria-label', `${feedback.textContent} for “${turn.action}”`);
    feedback.addEventListener('click', () => showFeedback(turn));
    footer.append(feedback);
    item.append(footer);
  }

  return item;
}

function olderTurnsLink(campaign, journal, presentation) {
  const item = element('li', 'turn');
  const button = element('button', 'button button-quiet', 'Load earlier turns');
  button.type = 'button';
  button.addEventListener('click', async () => {
    if (session.busy) return;
    button.disabled = true;
    reportError();
    try {
      const page = await request(`${campaignPath(campaign.id)}/history/${journal.before}`);
      if (!item.isConnected || session.journal !== journal) return;
      journal.turns = [...page.turns, ...journal.turns];
      journal.before = page.before_turn_id;
      journal.expanded = true;
      const turns = page.turns.map((turn) => renderTurn(turn, campaign.hero, presentation));
      const items = journal.before ? [olderTurnsLink(campaign, journal, presentation), ...turns] : turns;
      item.replaceWith(...items);
      if (turns.length) {
        turns[0].tabIndex = -1;
        turns[0].focus();
      }
      byId('turn-announcement').textContent = `${turns.length} earlier turns loaded.`;
    } catch (error) {
      if (item.isConnected) {
        reportError(error.message);
        button.disabled = false;
        button.focus();
      }
    }
  });
  item.append(button);
  return item;
}

function renderJournal(campaign, presentation, { preserveScroll, revealLatest, turnFeedback }) {
  const previous = session.journal;
  // Keep a continuous journal. A large jump in another tab can leave a gap between the pages.
  const overlap = previous?.campaignId === campaign.id && previous.expanded
    ? previous.turns.findIndex(({ id }) => id === campaign.turns[0]?.id) : -1;
  const expanded = overlap >= 0;
  const earlier = expanded ? previous.turns.slice(0, overlap) : [];
  if (turnFeedback) {
    const index = earlier.findIndex(({ id }) => id === turnFeedback.id);
    if (index >= 0) earlier[index] = { ...earlier[index], feedback: turnFeedback.feedback };
  }
  const journal = session.journal = { campaignId: campaign.id, expanded,
    before: expanded ? previous.before : campaign.before_turn_id, turns: [...earlier, ...campaign.turns] };
  const transcript = byId('transcript');
  const oldTop = transcript.scrollTop;
  transcript.hidden = false;
  const turns = journal.turns.map((turn) => renderTurn(turn, campaign.hero, presentation));
  if (journal.before) turns.unshift(olderTurnsLink(campaign, journal, presentation));
  transcript.replaceChildren(...turns);
  if (revealLatest && transcript.lastElementChild) {
    window.BrackenreachStoryReveal?.start(transcript.lastElementChild, transcript);
  }
  transcript.scrollTop = preserveScroll ? oldTop : transcript.scrollHeight;
}

function renderSuggestions(suggestions, active, encounter) {
  const battleActions = new Set(encounter?.moves?.map(({ action }) => action));
  const actions = active ? (suggestions || []).filter((action) => !battleActions.has(action)) : [];
  byId('suggestions').replaceChildren(...actions.map(actionButton));
}

function actionButton(action) {
  const button = element('button', 'button', action);
  button.type = 'button';
  button.disabled = session.busy;
  button.addEventListener('click', () => {
    byId('action').value = action;
    sendAction(action);
  });
  return button;
}

function renderLifeChoices(campaign, active) {
  const list = byId('life-choices');
  const groups = active && campaign.play_mode === 'life_paths' ? campaign.life_choices || [] : [];
  const expanded = new Set(list.dataset.campaign === campaign.id
    ? Array.from(list.querySelectorAll('details[open] summary'), (heading) => heading.textContent) : []);
  list.dataset.campaign = campaign.id;
  list.hidden = !groups.length;
  list.replaceChildren(...groups.map(({ label, actions }) => {
    const group = element('details');
    group.open = expanded.has(label);
    const buttons = element('div', 'suggestions');
    buttons.append(...actions.map(actionButton));
    group.append(element('summary', '', label), buttons);
    return group;
  }));
}

function renderCampaign(campaign, journalOptions = {}) {
  window.BrackenreachStoryReveal?.finish();
  if (session.clarification && (session.clarification.campaignId !== campaign.id || session.clarification.version !== campaign.version)) {
    clearClarification();
  }
  session.campaign = campaign;
  const presentation = storyPresentation(campaign);
  const grounded = presentation !== adventurePresentation;
  lastCampaign(campaign.id);
  byId('game-slot').textContent = [window.BrackenreachStorySetup.modeName(campaign.play_mode),
    campaign.slot && `Slot ${campaign.slot}`].filter(Boolean).join(' · ');
  const active = campaign.status === 'active';
  const limitedNarration = active && campaign.story?.style === 'open' && campaign.ai?.enabled === false;
  byId('composer').hidden = false;
  byId('action-form').hidden = !active;
  byId('end-state').hidden = active;
  const statusName = grounded && campaign.status === 'complete' ? 'Story complete' : statusNames[campaign.status];
  byId('end-message').textContent = campaign.outcome || statusName || '';
  const status = byId('campaign-status');
  status.dataset.status = campaign.status;
  status.textContent = limitedNarration ? 'Built-in narration' : (statusName || '');
  status.hidden = active && !limitedNarration;
  byId('location').textContent = campaign.location;
  byId('chapter').dataset.location = sceneByLocation[campaign.location] || 'landing';
  byId('chapter-title').textContent = campaign.chapter || campaign.title || 'Your story';
  const description = byId('chapter-description');
  description.textContent = campaign.description || '';
  description.hidden = !campaign.description;
  byId('objective').textContent = campaign.objective;
  const clues = campaign.clues || [];
  const clueLabel = campaign.play_mode === 'life_paths' ? 'Milestones' : 'Clues';
  byId('clue-title').textContent = clueLabel;
  byId('clue-section').setAttribute('aria-label', clueLabel);
  byId('clue-section').hidden = !clues.length;
  fillList('clues', clues);
  renderStoryFrame(campaign, presentation);
  window.BrackenreachEncounter.render(campaign, session.busy, (action) => {
    byId('action').value = action;
    sendAction(action, { encounterMove: true });
  });
  renderSuggestions(campaign.suggestions, active, campaign.encounter);
  renderLifeChoices(campaign, active);

  renderJournal(campaign, presentation, journalOptions);
  if (journalOptions.revealLatest) {
    const turn=campaign.turns.at(-1);
    requestAnimationFrame(()=>{
      const speaker=document.querySelectorAll('.narration');
      for(const node of document.querySelectorAll('.campaign-portrait .character-display')) {
        if(node.getClientRects().length)window.BrackenreachCharacterStage?.listen?.(node,speaker[speaker.length-1]?.previousElementSibling,turn);
      }
    });
  }

  if (!grounded && campaign.coach) window.BrackenreachCoach?.render(campaign, request);
}

function setTitleVisible(visible) {
  byId('title-screen').hidden = !visible;
  byId('game-header').hidden = visible;
  byId('main').hidden = visible;
  window.scrollTo(0, 0);
}

function changeScreen(update) {
  if (reducedMotion.matches || typeof document.startViewTransition !== 'function') {
    document.documentElement.dataset.screenMotion = 'fade';
    update();
    return;
  }
  delete document.documentElement.dataset.screenMotion;
  const transition = document.startViewTransition(update);
  transition.ready.catch(() => {});
  transition.finished.catch(() => {});
  return transition.updateCallbackDone;
}

function enterCampaign(campaign, { revealOpening = false } = {}) {
  return changeScreen(() => {
    byId('action').value = '';
    clearClarification();
    reportError();
    setTitleVisible(false);
    renderCampaign(campaign, { revealLatest: revealOpening });
    byId('turn-announcement').textContent = revealOpening ? campaign.turns.at(-1)?.narration || '' : '';
    byId('chapter-title').focus({ preventScroll: true });
  });
}

async function returnToTitle(newGame = false) {
  if (session.busy) return;
  setBusy(true);
  window.BrackenreachStoryReveal?.finish();
  try {
    await changeScreen(() => {
      session.campaign = null;
      session.journal = null;
      session.feedbackTurn = null;
      clearClarification();
      setTitleVisible(true);
      byId('menu-title').focus({ preventScroll: true });
    });
  } finally {
    setBusy(false);
  }
  if (newGame) await window.BrackenreachMenu.openSaves('new');
  else await launch();
}

async function startCampaign(body) {
  if (session.busy) return;
  reportError('', 'story-review-error');
  setBusy(true);
  let started = false;
  try {
    const campaign = await request('/api/campaigns', body);
    window.BrackenreachStorySetup.complete();
    await enterCampaign(campaign, { revealOpening: true });
    started = true;
  } catch (error) {
    reportError(error.message, 'story-review-error');
  } finally {
    setBusy(false);
    if (started) byId('action').focus({ preventScroll: true });
  }
}

function clearClarification() {
  session.retry = null;
  session.clarification = null;
  byId('clarification').hidden = true;
  byId('clarification-choices').replaceChildren();
}

function renderClarification(reply, pending) {
  const choices = reply.clarification.choices;
  session.clarification = { campaignId: reply.id, version: reply.version };
  const controls = choices.map((choice) => {
    const button = element('button', 'button button-outline', choice.label);
    button.type = 'button';
    button.disabled = session.busy;
    button.addEventListener('click', () => sendAction(pending.action, { intent: choice.id }));
    return button;
  });
  const edit = element('button', 'button button-quiet', 'Edit action');
  edit.type = 'button';
  edit.disabled = session.busy;
  edit.addEventListener('click', () => {
    clearClarification();
    reportError();
    byId('action').focus();
  });
  byId('clarification-choices').replaceChildren(...controls, edit);
  byId('clarification').hidden = false;
}

function focusClarification() {
  byId('clarification-choices').querySelector('button')?.focus();
}

async function sendAction(action, { intent, encounterMove = false } = {}) {
  const campaign = session.campaign;
  const trimmed = action.trim();
  if (session.busy || !trimmed || campaign?.status !== 'active') return;

  const version = campaign.version;
  const matchesPending = session.retry?.action === trimmed && session.retry?.version === version;
  if (intent && (!session.clarification || !matchesPending)) return;
  if (session.clarification && !intent && matchesPending) {
    focusClarification();
    return;
  }
  if (!matchesPending) {
    clearClarification();
    session.retry = { action: trimmed, version, request_id: crypto.randomUUID() };
  }

  const pending = session.retry;
  const body = intent ? { ...pending, intent } : pending;
  const narrator = storyPresentation(campaign).narrator;
  let focus = 'composer';
  reportError();
  window.BrackenreachStoryReveal?.finish();
  byId('turn-announcement').textContent = '';
  setBusy(true, `The ${narrator} is considering your move…`);
  try {
    const updated = await request(`${campaignPath(campaign.id)}/turns`, body);
    if (updated.clarification) {
      if (updated.id !== campaign.id || updated.version !== version) throw new Error('The adventure changed. Open the campaign again to refresh it.');
      renderClarification(updated, pending);
      byId('turn-announcement').textContent = `The ${narrator} needs you to clarify your move.`;
      focus = 'clarification';
      return;
    }
    clearClarification();
    byId('action').value = '';
    renderCampaign(updated, { revealLatest: updated.version === version + 1 });
    byId('turn-announcement').textContent = updated.turns.at(-1)?.narration || '';
    if (updated.encounter && (encounterMove || !campaign.encounter)) focus = 'encounter';
  } catch (error) {
    reportError(error.status === 404 ? 'This save is no longer open. Load it again from the Main Menu.' : error.message);
    if (error.status === 409) {
      clearClarification();
      try {
        renderCampaign(await request(campaignPath(campaign.id)));
      } catch {
        reportError(`${error.message} Return to the Main Menu and load this save again.`);
      }
    } else if (session.clarification) {
      focus = 'clarification';
    } else if (encounterMove) {
      focus = 'encounter';
    }
  } finally {
    setBusy(false);
    if (focus === 'clarification') {
      focusClarification();
    } else if (focus === 'encounter') {
      window.BrackenreachEncounter.focus(encounterMove ? trimmed : null);
    } else if (session.campaign?.status === 'active' && !byId('feedback-dialog').open) {
      byId('action').focus({ preventScroll: true });
    }
  }
}

function showFeedback(turn) {
  if (session.busy) return;
  session.feedbackTurn = turn;
  const grounded = storyPresentation(session.campaign) !== adventurePresentation;
  byId('feedback-action').textContent = turn.action;
  const interpreted = describeIntent(turn.intent).toLowerCase();
  const corrected = turn.feedback?.intent && describeIntent(turn.feedback.intent).toLowerCase();
  const interpretation = interpreted ? `${turn.confirmed_intent ? 'Confirmed as' : 'Interpreted as'} ${interpreted}.` : '';
  byId('feedback-interpreted').textContent = [interpretation, corrected && `Corrected to ${corrected}.`].filter(Boolean).join(' ');
  const mode = { fallback: 'Local narration used after model fallback.', model: 'Model narration.', local: 'Local narration.' };
  byId('feedback-mode').textContent = mode[turn.source] || '';
  const { corrections = 0, notes = 0 } = session.campaign.learning || {};
  byId('learning-count').textContent = `${corrections} ${corrections === 1 ? 'example' : 'examples'} learned · ${notes} ${notes === 1 ? 'note' : 'notes'} saved`;
  byId('feedback-details').open = false;
  const select = byId('feedback-intent');
  select.hidden = grounded;
  byId('feedback-intent-label').hidden = grounded;
  select.replaceChildren(new Option('Keep the original interpretation', ''), ...Object.entries(session.intents)
    .filter(([id]) => id !== turn.intent)
    .map(([id, label]) => new Option(label, id)));
  select.value = turn.feedback?.intent || '';
  byId('feedback-rating').value = turn.feedback?.rating || '';
  byId('feedback-note').value = turn.feedback?.note || '';
  reportError('', 'feedback-error');
  byId('feedback-dialog').showModal();
}

byId('feedback-form').addEventListener('submit', async (event) => {
  event.preventDefault();
  const campaign = session.campaign;
  const turn = session.feedbackTurn;
  if (session.busy || !campaign || !turn) return;
  const intent = byId('feedback-intent').value;
  const note = byId('feedback-note').value.trim();
  const rating = byId('feedback-rating').value;
  if (!intent && !note && !rating && !turn.feedback) {
    reportError('Choose a correction or rating, or leave a note.', 'feedback-error');
    return;
  }
  reportError('', 'feedback-error');
  const button = byId('save-feedback');
  button.disabled = true;
  setBusy(true);
  let saved = false;
  try {
    const updated = await request(`${campaignPath(campaign.id)}/turns/${encodeURIComponent(turn.id)}/feedback`, { intent, note, rating });
    byId('feedback-dialog').close();
    renderCampaign(updated, { preserveScroll: true, turnFeedback: updated.turn_feedback });
    saved = true;
  } catch (error) {
    reportError(error.message, 'feedback-error');
  } finally {
    button.disabled = false;
    setBusy(false);
    if (saved) {
      const control = byId('transcript').querySelector(`[data-turn-id="${turn.id}"] .turn-meta button`);
      (control || byId('action')).focus({ preventScroll: true });
    }
  }
});

for (const button of document.querySelectorAll('[data-close]')) {
  button.addEventListener('click', () => byId(button.dataset.close).close());
}

byId('return-to-title').addEventListener('click', () => returnToTitle());
byId('new-after-end').addEventListener('click', () => returnToTitle(true));
byId('recover-focus').addEventListener('click', () => sendAction('Recover spell focus'));

function loadRoamDetail() {
  const detail = byId('roam-edit-key').value;
  const field = detail === 'family' ? 'ties' : detail;
  byId('roam-edit-value').value = session.campaign?.hero.profile?.[field] || '';
}

byId('roam-edits').addEventListener('toggle', () => {
  if (byId('roam-edits').open) loadRoamDetail();
});
byId('roam-edit-key').addEventListener('change', loadRoamDetail);
byId('roam-edit-form').addEventListener('submit', async (event) => {
  event.preventDefault();
  const campaign = session.campaign;
  const value = byId('roam-edit-value').value.trim().replace(/\s+/g, ' ');
  if (session.busy || campaign?.play_mode !== 'free_roam' || !value) return;
  const detail = byId('roam-edit-key').value;
  await sendAction(`Set my ${detail} to ${value}`);
  const field = detail === 'family' ? 'ties' : detail;
  if (session.campaign?.id === campaign.id && session.campaign.version > campaign.version
      && session.campaign.hero.profile?.[field] === value) byId('roam-edits').open = false;
});

byId('action-form').addEventListener('submit', (event) => {
  event.preventDefault();
  sendAction(byId('action').value);
});

byId('action').addEventListener('keydown', (event) => {
  if (event.key === 'Enter' && !event.shiftKey && !event.isComposing) {
    event.preventDefault();
    byId('action-form').requestSubmit();
  }
});

function clearEditedClarification() {
  if (session.clarification && byId('action').value.trim() !== session.retry?.action) clearClarification();
}

byId('action').addEventListener('input', clearEditedClarification);
byId('action').addEventListener('focus', clearEditedClarification);

async function launch() {
  reportError('', 'menu-error');
  setBusy(true);
  try {
    await window.BrackenreachMenu.refresh();
  } catch (error) {
    reportError(error.message, 'menu-error');
  } finally {
    setBusy(false);
  }
}

window.BrackenreachCharacter.init({ request, defaultHero });
window.BrackenreachStorySetup.init({ request, reportError, setBusy, startCampaign });
window.BrackenreachMenu.init({
  request, lastCampaign, setBusy, enterCampaign, buildHero: window.BrackenreachStorySetup.open,
  onCatalog(data) { session.intents = data.intents || {}; },
});
launch();
