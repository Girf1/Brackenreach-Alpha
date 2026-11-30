'use strict';

window.BrackenreachStorySetup = (() => {
  const byId = (id) => document.getElementById(id);
  let hooks;
  let draft;
  let character;
  let busy = false;

  const storyDialog = () => byId('story-setup-dialog');
  const characterDialog = () => byId('hero-dialog');
  const reviewDialog = () => byId('story-review-dialog');
  const input = () => byId('story-premise');

  function setBusy(value) {
    busy = value;
    for (const id of ['close-story-setup', 'story-premise', 'story-setup-continue', 'character-customization',
      'back-to-premise', 'close-story-review', 'story-change-character', 'story-review-begin']) {
      byId(id).disabled = value;
    }
  }

  function open(slot) {
    draft = { slot, premise: '', characterMode: 'general', characterDrafts: {} };
    character = null;
    input().value = '';
    hooks.reportError('', 'story-setup-error');
    window.BrackenreachCharacter.reset();
    storyDialog().showModal();
    input().focus();
  }

  function showBuilder() {
    storyDialog().close();
    reviewDialog().close();
    hooks.reportError('', 'hero-error');
    byId('character-customization').value = draft.characterMode;
    window.BrackenreachCharacter.open({ mode: draft.characterMode, characterSetup: draft.setup });
  }

  function changeCustomization(event) {
    const mode = event.currentTarget.value;
    if (!draft?.premise || busy || mode === draft.characterMode) return;
    const name = byId('hero-input').value.trim();
    const builder = window.BrackenreachCharacter;
    const choices = builder.choices();
    if (choices) draft.characterDrafts[draft.characterMode] = choices;
    draft.characterMode = mode;
    character = null;
    const visibleProfile = new Set(['age', 'life_stage', 'appearance', ...draft.setup.fields.map(({ id }) => id)]);
    const profile = Object.fromEntries(Object.entries(choices?.profile ?? draft.setup.defaults)
      .filter(([key]) => visibleProfile.has(key)));
    hooks.reportError('', 'hero-error');
    builder.open({
      mode, name, focusName: false, characterSetup: draft.setup, lookEditor: choices ? builder.lookEditor() : undefined,
      choices: { ...draft.setup.choices, ...draft.characterDrafts[mode],
        appearance: choices?.appearance ?? draft.setup.choices.appearance,
        gender: choices ? choices.gender : (draft.setup.choices.gender ?? null), profile },
    });
  }

  async function submitPremise(event) {
    event.preventDefault();
    if (!draft || busy) return;
    const premise = input().value.trim();
    if (!premise) {
      hooks.reportError('Enter a premise for your story.', 'story-setup-error');
      return;
    }
    hooks.reportError('', 'story-setup-error');
    hooks.setBusy(true);
    const continueButton = byId('story-setup-continue');
    continueButton.textContent = 'Matching your character setup…';
    try {
      const preview = await hooks.request('/api/story/preview', { premise });
      if (draft.premise !== premise) {
        draft.setup = preview.character_setup;
        draft.characterMode = draft.setup.mode;
        draft.characterDrafts = {};
        window.BrackenreachCharacter.reset();
      }
    } catch (error) {
      hooks.reportError(error.message, 'story-setup-error');
      return;
    } finally {
      continueButton.textContent = 'Create my character';
      hooks.setBusy(false);
    }
    draft.premise = premise;
    character = null;
    showBuilder();
  }

  function presentGender(gender) {
    return { male: 'Male', female: 'Female', nonbinary: 'Non-binary' }[gender] || '';
  }

  function profileRows(profile, fields = [], focus) {
    if (!profile) return [];
    const labels = { role: 'Role', goal: 'Goal', ties: focus === 'family' ? 'Family and caregivers' : 'Important people',
      appearance: 'Distinctive details', starting_resources: 'Starting resources' };
    for (const { id, label } of fields) if (Object.hasOwn(labels, id)) labels[id] = label;
    const stage = { child: 'Child', teen: 'Teen', adult: 'Adult', elder: 'Elder' }[profile.life_stage];
    return [['Life stage', stage], ['Age', profile.age ?? ''],
      ...Object.entries(labels).map(([id, label]) => [label, profile[id]])]
      .filter(([, value]) => value === 0 || Boolean(value));
  }

  function renderReview(hero) {
    byId('story-review-premise').textContent = draft.premise;
    const portrait = byId('story-review-portrait');
    portrait.hidden = !window.BrackenreachCharacter.renderPortrait?.(portrait, hero);
    const rows = [['Name', hero.name], ['Gender', hero.gender || presentGender(hero.gender_id || character.character.gender)]];
    rows.push(...profileRows(hero.profile, draft.setup.fields, draft.setup.focus));
    if (draft.characterMode === 'adventure') {
      rows.push(['Ancestry', hero.race], ['Class', hero.class], ['Specialization', hero.subclass]);
      const gear = Object.values(hero.equipment || {}).map((item) => item.name).filter(Boolean);
      if (gear.length) rows.push(['Starting gear', gear.join(', ')]);
      if (hero.spellbook?.length) rows.push(['Prepared spells', hero.spellbook.map((spell) => spell.name).join(', ')]);
    }
    const list = byId('story-review-character');
    list.replaceChildren(...rows.filter(([, value]) => value === 0 || Boolean(value)).map(([label, value]) => {
      const row = document.createElement('div');
      const term = document.createElement('dt');
      const detail = document.createElement('dd');
      term.textContent = label;
      detail.textContent = value;
      row.append(term, detail);
      return row;
    }));
  }

  async function submitCharacter(event) {
    event.preventDefault();
    if (!draft?.premise || busy) return;
    const name = byId('hero-input').value.trim();
    const builder = window.BrackenreachCharacter;
    if (!name || !builder.choices()) {
      if (!name) hooks.reportError('Enter a name for your character.', 'hero-error');
      return;
    }

    hooks.reportError('', 'hero-error');
    hooks.setBusy(true);
    let applying = true;
    try {
      await builder.applyLook({ pendingOnly: true });
      applying = false;
      const choices = builder.choices();
      const preview = await hooks.request('/api/characters/preview', { hero: name, character: choices, mode: draft.characterMode });
      character = { hero: name, character: choices, character_mode: draft.characterMode, character_focus: draft.setup.focus };
      renderReview(preview.hero);
      characterDialog().close();
      hooks.reportError('', 'story-review-error');
      reviewDialog().showModal();
    } catch (error) {
      hooks.reportError(error.message, 'hero-error');
    } finally {
      hooks.setBusy(false);
      if (applying) builder.openAppearance();
    }
    if (reviewDialog().open) byId('story-change-character').focus();
  }

  function begin(event) {
    event.preventDefault();
    if (!draft || !character || busy) return;
    hooks.startCampaign({ ...character, slot: draft.slot, premise: draft.premise });
  }

  function complete() {
    storyDialog().close();
    characterDialog().close();
    reviewDialog().close();
    draft = character = null;
    window.BrackenreachCharacter.reset();
  }

  function init(options) {
    hooks = options;
    byId('story-setup-form').addEventListener('submit', submitPremise);
    byId('hero-form').addEventListener('submit', submitCharacter);
    byId('character-customization').addEventListener('change', changeCustomization);
    byId('story-review-form').addEventListener('submit', begin);
    byId('story-change-character').addEventListener('click', showBuilder);
    byId('back-to-premise').addEventListener('click', () => {
      characterDialog().close();
      storyDialog().showModal();
      input().focus();
    });
    for (const dialog of [storyDialog(), reviewDialog(), characterDialog()]) {
      dialog.addEventListener('cancel', (event) => { if (busy) event.preventDefault(); });
    }
  }

  return { init, open, complete, setBusy, presentGender, profileRows };
})();
