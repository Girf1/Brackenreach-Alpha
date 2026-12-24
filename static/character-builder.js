'use strict';

window.BrackenreachCharacter = (() => {
  const find = (id) => document.getElementById(id);
  const slotLabels = {
    weapon: 'Weapon', armor: 'Armor', offhand: 'Off hand', head: 'Headgear',
    cloak: 'Cloak', boots: 'Footwear', accessory: 'Accessory',
  };
  const basicAppearance = {
    hair: 'Hair style', hair_color: 'Hair color', eyes: 'Eyes', skin: 'Skin tone', face: 'Face shape',
    face_detail: 'Face detail', adornment: 'Adornment', build: 'Body build', style: 'Outfit', clothing_color: 'Outfit color',
  };
  const fineAppearance = {
    nose_shape: 'Nose profile', eye_shape: 'Eyelids', brow_shape: 'Brows',
    hair_part: 'Hair part', hair_streak: 'Hair streak', lighting: 'Portrait light',
  };
  const appearanceLabels = { ...basicAppearance, ...fineAppearance,
    jaw_width: 'Jaw width',
    cheek_relief: 'Cheekbones',
    bridge_height: 'Nose or muzzle',
    eye_spacing: 'Eye spacing',
    lip_volume: 'Lips or muzzle pad',
    face_age: 'Facial aging',
  };
  const portraitLayers = [
    'cloak', 'neck', 'leg left', 'leg right', 'boot left', 'boot right',
    'arm left', 'arm right', 'armor', 'outfit', 'sigil', 'ear left', 'ear right',
    'horns', 'back-hair', 'face', 'beard', 'hair', 'head', 'adornment', 'weapon', 'offhand', 'accessory',
  ];
  const portraitTraits = ['race', 'class', 'subclass', 'sigil', 'gender', ...Object.keys(appearanceLabels)];
  let request;
  let defaultName;
  let catalog;
  let loadInProgress;
  let draft;
  let previewHero;
  let busy = false;
  let previewTimer;
  let previewGeneration = 0;
  let builderMode = 'adventure';
  let playMode;
  let setup;
  let lookUndo;
  let lookGeneration = 0;
  let interpretingLook = false;

  const defaultForMode = () => builderMode === 'adventure' ? defaultName : 'Your character';
  const lifeStages = [
    { id: '', name: 'Unspecified' }, { id: 'child', name: 'Child' }, { id: 'teen', name: 'Teen' },
    { id: 'adult', name: 'Adult' }, { id: 'elder', name: 'Elder' },
  ];
  const profileLabels = {
    role: 'Role', goal: 'Goal', ties: 'Important people', starting_resources: 'Starting resources',
    sex: 'Sex', preferences: 'Personal preferences',
  };
  const profileHeadings = {
    family: 'Home and family', craft: 'Work and ambitions', exploration: 'Your starting point', investigation: 'Your leads',
  };

  function node(tag, className, value) {
    const result = document.createElement(tag);
    if (className) result.className = className;
    if (value !== undefined) result.textContent = value;
    return result;
  }

  function updateView(display) {
    const picture = display.querySelector('.character-art');
    const portraitOnly = picture.dataset.grounded === 'true' && picture.dataset.renderer !== 'mesh';
    const view = portraitOnly ? 'portrait' : display.dataset.requestedView;
    if (display.dataset.view === view) return;
    display.dataset.view = view;
    for (const button of display.querySelectorAll('[data-view-choice]')) {
      button.setAttribute('aria-pressed', String(button.dataset.viewChoice === view));
    }
    if (picture.dataset.renderer === 'mesh') {
      window.BrackenreachCharacterStage.refreshView(display);
    }
  }

  function selectView(display, view) {
    display.dataset.requestedView = view;
    updateView(display);
  }

  function makePortrait() {
    const display = node('div', 'character-display');
    const picture = node('figure', 'character-art');
    const crest = node('span', 'portrait-crest');
    crest.append(node('span', 'portrait-mark'));

    const stage = node('div', 'character-stage');
    stage.setAttribute('role', 'img');
    const artworkSize = Math.round(320 * Math.min(3, Math.max(2, window.devicePixelRatio || 1)));
    const illustration = node('canvas', 'portrait-illustration');
    illustration.width = illustration.height = artworkSize;
    illustration.setAttribute('aria-hidden', 'true');
    const loadout = node('canvas', 'loadout-illustration');
    loadout.width = loadout.height = artworkSize;
    loadout.setAttribute('aria-hidden', 'true');
    const pose = node('div', 'character-pose');
    for (const layer of portraitLayers) {
      const [part, side] = layer.split(' ');
      const piece = node('span', `piece piece-${part}${side ? ` piece-${side}` : ''}`);
      if (part === 'face') {
        piece.append(node('span', 'portrait-detail'));
        for (const side of ['left', 'right']) {
          piece.append(node('span', `portrait-brow brow-${side}`), node('span', `portrait-eye eye-${side}`));
        }
      }
      if (part === 'adornment') piece.append(node('span', 'adornment-bridge'));
      pose.append(piece);
    }
    stage.append(node('span', 'character-halo'), node('span', 'character-ground'), pose, illustration, loadout, crest);
    picture.append(stage);

    const views = node('div', 'character-views');
    views.setAttribute('role', 'group');
    views.setAttribute('aria-label', 'Character preview');
    for (const [id, label] of [['portrait', 'Portrait'], ['loadout', 'Loadout']]) {
      const button = node('button', 'character-view', label);
      button.type = 'button';
      button.dataset.viewChoice = id;
      button.addEventListener('click', () => selectView(display, id));
      views.append(button);
    }
    const rotation = node('div', 'character-rotation');
    rotation.hidden = true;
    rotation.setAttribute('role', 'group');
    rotation.setAttribute('aria-label', 'Rotate character');
    for (const [direction, text, label] of [[-1, '←', 'Rotate left'], [0, 'Reset angle', 'Reset angle'], [1, '→', 'Rotate right']]) {
      const button = node('button', 'character-view', text);
      button.type = 'button';
      button.setAttribute('aria-label', label);
      button.addEventListener('click', () => window.BrackenreachCharacterStage.turn(display, direction));
      rotation.append(button);
    }
    display.append(picture, views, rotation);
    if(window.BrackenreachCharacterStage?.expressions){
      const field=node('label','expression-preview');
      const select=node('select');
      select.setAttribute('aria-label','Preview expression');
      for(const name of window.BrackenreachCharacterStage.expressions)
        select.add(new Option(name[0].toUpperCase()+name.slice(1),name));
      select.addEventListener('change',()=>window.BrackenreachCharacterStage.perform(display,select.value));
      field.append(node('span','','Expression'),select);
      display.append(field);
    }
    selectView(display, 'portrait');
    return display;
  }

  function paintPortrait(container, hero) {
    if (!hero?.visual) {
      container.replaceChildren();
      return false;
    }
    let display = container.querySelector('.character-display');
    if (!display) {
      display = makePortrait();
      container.replaceChildren(display);
    }
    const picture = display.querySelector('.character-art');
    picture.dataset.grounded = String(Boolean(hero.grounded));
    if (hero.studio_look) picture.dataset.studioLook = hero.studio_look; else delete picture.dataset.studioLook;
    picture.dataset.lifeStage = hero.visual.life_stage || hero.profile?.life_stage || 'adult';
    const identity = [hero.name, hero.race, hero.class, hero.subclass, hero.gender].filter(Boolean).join(', ');
    const features = Array.isArray(hero.visual_summary) ? hero.visual_summary.join(', ') : '';
    const label = [`Illustration of ${identity}`, features].filter(Boolean).join('. ');
    picture.querySelector('.character-stage').setAttribute('aria-label', label);
    picture.querySelector('.portrait-crest').hidden = Boolean(hero.grounded);
    for (const trait of portraitTraits) picture.setAttribute(`data-${trait.replaceAll('_', '-')}`, hero.visual[trait] || '');
    for (const slot of Object.keys(slotLabels)) {
      const item = hero.equipment?.[slot];
      const part = slot === 'boots' ? 'boot' : slot;
      for (const piece of picture.querySelectorAll(`.piece-${part}`)) {
        piece.dataset.look = item?.look || (slot === 'armor' && hero.grounded ? 'shirt' : 'bare');
        piece.dataset.tone = item?.tone || '';
      }
    }
    const illustration = picture.querySelector('.portrait-illustration');
    const loadout = picture.querySelector('.loadout-illustration');
    const mesh = window.BrackenreachCharacterStage?.paint(display, hero, () => {
      if (container.contains(display)) paintPortrait(container, hero);
    });
    const illustrated = !mesh && window.BrackenreachPortrait?.render(illustration, hero.grounded ? null : loadout, picture, hero);
    picture.dataset.renderer = mesh ? 'mesh' : illustrated ? 'illustrated' : 'paper';
    display.querySelector('.character-rotation').hidden = !mesh;
    display.querySelector('.character-views').hidden = Boolean(hero.grounded && !mesh);
    display.querySelector('[data-view-choice="loadout"]').textContent = hero.grounded ? 'Full body' : 'Loadout';
    updateView(display);
    return true;
  }

  function statRow(label, value) {
    const pair = node('div');
    pair.append(node('dt', '', label), node('dd', '', value));
    return pair;
  }

  function renderSheet(hero) {
    const portrait = find('hero-portrait');
    const loadout = find('hero-loadout');
    const list = find('hero-equipment');
    portrait.hidden = !paintPortrait(portrait, hero);
    find('hero-title').closest('.panel').dataset.hasPortrait = String(!portrait.hidden);
    const equipped = Object.entries(hero.equipment || {}).filter(([, item]) => item && !['empty', 'bare'].includes(item.look));
    loadout.hidden = equipped.length === 0;
    const rows = equipped.map(([slot, item]) => statRow(slotLabels[slot] || slot, item.name));
    if (hero.combat) rows.push(statRow('Attack', `${hero.combat.ability} · ${hero.combat.damage} damage`), statRow('Protection', hero.combat.protection));
    list.replaceChildren(...rows);
    return new Set(equipped.map(([, item]) => item.name));
  }

  function showPreview() {
    const name = find('hero-input').value.trim() || defaultForMode();
    find('builder-hero-name').textContent = name;
    if (!previewHero) return;
    const hero = { ...previewHero, name };
    const drawn = paintPortrait(find('builder-portrait'), hero);
    find('builder-portrait').hidden = !drawn;
    find('hero-dialog').dataset.portraitChosen = String(drawn);
    if (hero.grounded) {
      find('builder-hero-identity').textContent = [hero.profile?.role, hero.gender,
        lifeStages.find((stage) => stage.id === hero.profile?.life_stage)?.name].filter(Boolean).join(' · ');
      return;
    }
    find('builder-hero-identity').textContent = [[hero.race, hero.class].filter(Boolean).join(' '), hero.subclass, hero.gender].filter(Boolean).join(' · ');
    const stats = [statRow('Hit points', hero.max_hp)];
    if (hero.combat) {
      stats.push(statRow('Attack damage', hero.combat.damage), statRow('Protection', hero.combat.protection));
    }
    for (const [name, modifier] of Object.entries(hero.abilities || {})) {
      stats.push(statRow(name, modifier >= 0 ? `+${modifier}` : `−${Math.abs(modifier)}`));
    }
    if (hero.combat?.ability) stats.push(statRow('Attack check', hero.combat.ability));
    find('builder-stats').replaceChildren(...stats);
  }

  function showStatus(message = '') {
    const status = find('builder-status');
    status.textContent = message;
    status.hidden = !message;
  }

  function schedulePreview(delay = 100) {
    const snapshot = structuredClone(draft);
    const generation = ++previewGeneration;
    clearTimeout(previewTimer);
    previewTimer = setTimeout(async () => {
      try {
        const name = find('hero-input').value.trim() || defaultForMode();
        const result = await request('/api/characters/preview',
          { hero: name, character: snapshot, mode: builderMode, play_mode: playMode });
        if (generation !== previewGeneration) return;
        previewHero = result.hero;
        showPreview();
        showStatus();
      } catch (error) {
        if (generation === previewGeneration) showStatus(`Character preview unavailable. ${error.message}`);
      }
    }, delay);
  }

  function itemById(options, id) {
    return options.find((option) => option.id === id);
  }

  function choiceField(id, title, options, selected, change) {
    const field = node('div', 'builder-field');
    const label = node('label', '', title);
    const select = node('select');
    const description = node('p', 'builder-choice-description');
    const effects = node('p', 'builder-effects');
    label.htmlFor = select.id = `builder-${id}`;
    description.id = `builder-${id}-description`;
    effects.id = `builder-${id}-effects`;
    select.setAttribute('aria-describedby', `${description.id} ${effects.id}`);
    const groups = new Map();
    for (const option of options) {
      const group = id === 'race' && option.category;
      if (group && !groups.has(group)) {
        const section = node('optgroup');
        section.label = group;
        groups.set(group, section);
        select.append(section);
      }
      (groups.get(group) || select).append(new Option(option.name, option.id));
    }
    select.value = selected;
    function describe() {
      const option = itemById(options, select.value);
      description.textContent = option?.description || '';
      effects.textContent = (option?.effects || []).join(' · ');
    }
    select.addEventListener('change', () => {
      change(select.value);
      describe();
      schedulePreview();
    });
    describe();
    field.append(label, select, description, effects);
    return field;
  }

  function useClass(classId) {
    const previous = itemById(catalog.classes, draft.class);
    const current = itemById(catalog.classes, classId);
    for (const [slot, item] of Object.entries(current.starting_equipment || {})) {
      if (draft.equipment[slot] === previous.starting_equipment?.[slot]) draft.equipment[slot] = item;
    }
    draft.class = classId;
    draft.subclass = current.default_subclass || current.subclasses[0].id;
    draft.spells = null;
    find('builder-subclass').closest('.builder-field').replaceWith(subclassField());
    renderEquipment();
    renderSpells();
  }

  function subclassField() {
    const group = itemById(catalog.classes, draft.class);
    return choiceField('subclass', 'Subclass', group.subclasses, draft.subclass, (value) => {
      draft.subclass = value;
      if (draft.spells === null) renderSpells();
    });
  }

  function ancestryFields() {
    const selected = itemById(catalog.races, draft.race);
    const roots = catalog.races.filter(r => !r.origin || r.origin === r.id)
      .sort((a,b) => (a.id === 'human' ? -1 : b.id === 'human' ? 1 : a.name.localeCompare(b.name)));
    const primary = choiceField('race', 'Ancestry', roots, selected.origin || draft.race, value => {
      useRace(value);
      find('builder-lineage')?.closest('.builder-field').remove();
      find('builder-race').closest('.builder-field').after(...lineageFields(value));
    });
    return [primary, ...lineageFields(selected.origin || draft.race)];
  }

  function lineageFields(origin) {
    const branches = catalog.races.filter(r => r.origin === origin && r.id !== origin);
    if (!branches.length) return [];
    const options = [itemById(catalog.races, origin), ...branches].map(r => ({
      ...r, description: '', effects: [], name: r.id === origin ? 'Standard' : r.name,
    }));
    return [choiceField('lineage', 'Lineage', options, draft.race, useRace)];
  }

  function useRace(raceId) {
    const previous = itemById(catalog.races, draft.race);
    const current = itemById(catalog.races, raceId);
    for (const [key, item] of Object.entries(current.starting_appearance || {})) {
      if (draft.appearance[key] === previous.starting_appearance?.[key]) draft.appearance[key] = item;
    }
    draft.race = raceId;
    renderAppearance();
  }

  function renderEquipment() {
    const equipment = find('builder-equipment');
    const fields = Object.entries(slotLabels).map(([slot, label]) => choiceField(`equip-${slot}`, label,
      catalog.equipment[slot], draft.equipment[slot], (value) => { draft.equipment[slot] = value; }));
    equipment.replaceChildren(...fields);
    const loadout = itemById(catalog.classes, draft.class).starting_equipment;
    if (loadout) {
      const resetGear = node('button', 'button button-outline builder-reset-gear', 'Use class loadout');
      resetGear.type = 'button';
      resetGear.addEventListener('click', () => {
        draft.equipment = { ...loadout };
        renderEquipment();
        find('builder-equipment').querySelector('button').focus();
        schedulePreview(0);
      });
      equipment.append(resetGear);
    }
  }

  function appearanceFields(labels) {
    return Object.entries(labels).filter(([key]) => catalog.appearance[key]).map(([key, label]) =>
      choiceField(`style-${key}`, label, catalog.appearance[key], draft.appearance[key], (value) => {
        draft.appearance[key] = value;
        if (lookUndo) delete lookUndo.traits[key];
        showLookStatus();
      }));
  }

  function sculptPanel(open) {
    const controls=Object.entries(catalog.face_controls || {});
    const panel=node('details','builder-portrait-details face-sculpt');
    panel.open=open;
    const grid=node('div','builder-option-grid');
    const reset=node('button','button button-quiet','Reset proportions');
    reset.type='button';
    const fields=[];
    function refresh() {
      if(previewHero) {
        previewHero={...previewHero,visual:{...previewHero.visual,
          ...Object.fromEntries(controls.map(([key])=>[key,draft.appearance[key]]))}};
        showPreview();
      }
      schedulePreview(170);
    }
    for(const [key,[label,low,high]] of controls){
      const field=node('label','sculpt-field');
      const row=node('span','sculpt-line'),out=node('output');
      const input=node('input');
      input.type='range'; input.min='0'; input.max='10'; input.step='1';
      input.id='style-'+key;input.setAttribute('aria-label',label);
      out.setAttribute('for',input.id);
      const legend=node('span','sculpt-line sculpt-endpoints');
      legend.append(node('span','',low),node('span','',high));
      row.append(node('span','',label),out);
      const set=(value,edit)=>{
        const choice=catalog.appearance[key][value];
        input.value=String(value);
        input.setAttribute('aria-valuetext',choice.name);
        out.value=choice.name;
        if(edit) {
          draft.appearance[key]=choice.id;
          if(lookUndo)delete lookUndo.traits[key];
        }
      };
      const index=catalog.appearance[key].findIndex(item=>item.id===draft.appearance[key]);
      set(index<0?5:index,false);
      fields.push(set);
      input.addEventListener('input',()=>{set(Number(input.value),true);refresh()});
      field.append(row,input,legend);
      grid.append(field);
    }
    reset.addEventListener('click',()=>{ for(const set of fields)set(5,true);refresh() });
    const footer=node('div','sculpt-actions');
    footer.append(node('small','','Facial aging affects appearance only.'),reset);
    panel.append(node('summary','','Sculpt the face'),grid,footer);
    panel.hidden=!controls.length;
    return panel;
  }

  function renderAppearance() {
    const options = find('builder-appearance-options');
    const details = node('details', 'builder-portrait-details');
    details.open = Boolean(options.querySelector('details:not(.face-sculpt)[open]'));
    const grid = node('div', 'builder-option-grid');
    grid.append(...appearanceFields(fineAppearance));
    details.append(node('summary', '', 'Facial features, hair accents and light'), grid);
    const sculpt=sculptPanel(Boolean(options.querySelector('.face-sculpt[open]')));
    options.replaceChildren(sculpt,details, ...appearanceFields(basicAppearance));
  }

  function showLookStatus(message = '', error = false) {
    const status = find('builder-look-status');
    status.dataset.error = String(error);
    status.textContent = message;
  }

  function setLookText(description) {
    if (description) draft.profile.appearance = description;
    else delete draft.profile.appearance;
    find('builder-look-description').value = description;
  }

  async function applyLook({ pendingOnly = false } = {}) {
    if (!draft || interpretingLook) return;
    const description = find('builder-look-description').value.trim();
    const previousDescription = draft.profile.appearance || '';
    if (pendingOnly && description === previousDescription) return;
    const generation = ++lookGeneration;
    interpretingLook = true;
    setBusy(busy);
    showLookStatus('Reading your description…');
    try {
      const result = description ? await request('/api/characters/appearance', { description, assist: true }) :
        { appearance: {}, matched: [], unresolved: [], description: '' };
      if (generation !== lookGeneration) return;
      const traits = {};
      for (const [key, value] of Object.entries(result.appearance)) {
        if (!Object.hasOwn(appearanceLabels, key) || !itemById(catalog.appearance[key] || [], value)) continue;
        if (draft.appearance[key] === value) continue;
        traits[key] = draft.appearance[key];
        draft.appearance[key] = value;
      }
      if (Object.keys(traits).length || previousDescription !== result.description) {
        lookUndo = { description: previousDescription, traits };
      }
      setLookText(result.description);
      renderAppearance();
      schedulePreview(0);
      const names = result.matched.filter(({ field }) => Object.hasOwn(traits, field)).map(({ name }) => name);
      const message = names.length ? `Portrait updated with ${names.join(' · ')}.` : 'Portrait details stayed as selected.';
      const notes = result.unresolved.slice(0, 3);
      showLookStatus(notes.length ? `${message} Saved in the story notes too${notes.map((note) => ` · ${note}`).join('')}.` : message);
    } catch (error) {
      if (generation !== lookGeneration) return;
      showLookStatus(error.message, true);
      throw error;
    } finally {
      if (generation === lookGeneration) {
        interpretingLook = false;
        setBusy(busy);
      }
    }
  }

  function undoLook() {
    if (!lookUndo || interpretingLook) return;
    Object.assign(draft.appearance, lookUndo.traits);
    setLookText(lookUndo.description);
    lookUndo = null;
    renderAppearance();
    setBusy(busy);
    schedulePreview(0);
    showLookStatus('Restored the previous description and its portrait changes.');
    find('builder-look-description').focus();
  }

  function openAppearance() {
    if (!draft) return;
    activateTab(find('builder-appearance-tab'));
    find('builder-look-description').focus();
  }

  function renderSpells() {
    const group = find('builder-spells');
    const tab = find('builder-spells-tab');
    const ids = catalog.magic?.classes[draft.class] || [];
    tab.hidden = ids.length === 0;
    if (!ids.length) {
      group.replaceChildren();
      return;
    }
    const defaults = [ids[0], catalog.magic.specialties[draft.subclass] || ids[1]];
    const selected = draft.spells || defaults;
    const fields = selected.map((id, index) => {
      const options = ids.filter((item) => item !== selected[1 - index]).map((item) => {
        const spell = catalog.magic.spells[item];
        return { ...spell, effects: [spell.cost ? `${spell.cost} focus` : 'No focus cost'] };
      });
      return choiceField(`spell-${index}`, `Prepared spell ${index + 1}`, options, id, (value) => {
        draft.spells = [...selected];
        draft.spells[index] = value;
        renderSpells();
        find(`builder-spell-${index}`).focus();
      });
    });
    group.replaceChildren(...fields);
  }

  function renderProfile() {
    const section = find('builder-profile');
    section.hidden = false;
    find('builder-profile-title').textContent = profileHeadings[setup?.focus] || 'Story details';
    const stage = choiceField('life-stage', 'Life stage', lifeStages, draft.profile.life_stage || '', (value) => {
      if (value && isHumanProfile() && Number.isInteger(draft.profile.age) && stageForAge(draft.profile.age) !== value) {
        delete draft.profile.age;
        find('builder-profile-age').value = '';
      }
      if (value) draft.profile.life_stage = value;
      else delete draft.profile.life_stage;
    });
    const age = profileField('age', 'Age', 4);
    const fields = (setup?.fields || []).filter(({ id }) => Object.hasOwn(profileLabels, id));
    const visibleFields = [...fields];
    for (const [id, label] of Object.entries(profileLabels)) {
      if (draft.profile[id] && !fields.some((item) => item.id === id)) visibleFields.push({ id, label });
    }
    find('builder-profile-fields').replaceChildren(stage, age, ...visibleFields.map(({ id, label, max_length }) =>
      profileField(id, label || profileLabels[id], max_length || 120)));
  }

  function isHumanProfile() {
    return builderMode !== 'adventure' || draft.race === 'human';
  }

  function stageForAge(age) {
    if (age < 13) return 'child';
    if (age < 18) return 'teen';
    return age >= 65 ? 'elder' : 'adult';
  }

  function profileField(id, label, maximum) {
    const field = node('div', 'builder-field');
    const title = node('label', '', label);
    const control = node('input');
    title.htmlFor = control.id = `builder-profile-${id}`;
    control.value = draft.profile[id] ?? '';
    if (id === 'age') {
      control.type = 'number';
      control.min = '0';
      control.max = String(catalog.max_age);
      control.step = '1';
      control.inputMode = 'numeric';
    } else {
      control.type = 'text';
      control.maxLength = maximum;
    }
    control.addEventListener('input', () => {
      const value = control.type === 'number' ? control.valueAsNumber : control.value.trim();
      if (value !== '' && control.validity.valid && !Number.isNaN(value)) draft.profile[id] = value;
      else delete draft.profile[id];
      if (id === 'age' && isHumanProfile() && Number.isInteger(draft.profile.age)) {
        draft.profile.life_stage = stageForAge(draft.profile.age);
        find('builder-life-stage').value = draft.profile.life_stage;
      }
      schedulePreview();
    });
    field.append(title, control);
    return field;
  }

  function renderFields() {
    find('builder-gender')?.closest('.builder-field').remove();
    const genderOptions = [{ id: '', name: 'Unspecified' }, ...catalog.genders];
    const gender = choiceField('gender', 'Gender', genderOptions, draft.gender ?? '', (value) => { draft.gender = value || null; });
    gender.classList.add('builder-gender-field');
    find('hero-input').closest('.builder-name-field').after(gender);
    renderProfile();
    renderAppearance();
    const tabletop = builderMode === 'adventure';
    const options = find('builder-fields');
    const profile = find('builder-profile');
    if (tabletop) options.after(profile);
    else options.before(profile);
    find('builder-identity-tab').hidden = !tabletop;
    find('builder-equipment-tab').hidden = !tabletop;
    find('builder-spells-tab').hidden = true;
    activateTab(find(tabletop ? 'builder-identity-tab' : 'builder-appearance-tab'));
    if (!tabletop) return;
    const identity = find('builder-identity');
    identity.replaceChildren(
      ...ancestryFields(),
      choiceField('class', 'Class', catalog.classes, draft.class, useClass),
      subclassField(),
    );
    renderEquipment();
    renderSpells();
  }

  function setBusy(value) {
    busy = value;
    find('builder-fields').disabled = busy || !draft || interpretingLook;
    find('builder-profile').disabled = busy || !draft;
    find('hero-input').disabled = busy;
    find('create-hero').disabled = busy || !draft || interpretingLook;
    find('builder-edit-appearance').disabled = busy || interpretingLook;
    find('builder-edit-appearance').hidden = !draft;
    find('builder-apply-look').disabled = !find('builder-look-description').value.trim() && !draft?.profile.appearance;
    find('builder-undo-look').hidden = !lookUndo;
    const gender = find('builder-gender');
    if (gender) gender.disabled = busy;
  }

  function activateTab(tab, focus = false) {
    const tabs = find('builder-fields').querySelectorAll('[role="tab"]');
    for (const candidate of tabs) {
      const active = candidate === tab && !candidate.hidden;
      candidate.setAttribute('aria-selected', String(active));
      candidate.tabIndex = active ? 0 : -1;
      find(candidate.getAttribute('aria-controls')).hidden = !active;
    }
    const display = find('builder-portrait').querySelector('.character-display');
    if (display) selectView(display, tab.id === 'builder-equipment-tab' ? 'loadout' : 'portrait');
    if (focus) tab.focus();
  }

  function init(context) {
    ({ request, defaultHero: defaultName } = context);
    find('hero-input').addEventListener('input', showPreview);
    find('builder-edit-appearance').addEventListener('click', openAppearance);
    find('builder-apply-look').addEventListener('click', async (event) => {
      const button = event.currentTarget;
      try { await applyLook(); } catch { /* The portrait status already shows the error. */ }
      if (find('hero-dialog').open && document.activeElement === document.body) button.focus();
    });
    find('builder-undo-look').addEventListener('click', undoLook);
    find('builder-look-description').addEventListener('input', () => {
      showLookStatus();
      setBusy(busy);
    });
    const tabs = Array.from(find('builder-fields').querySelectorAll('[role="tab"]'));
    tabs.forEach((tab) => {
      tab.addEventListener('click', () => activateTab(tab));
      tab.addEventListener('keydown', (event) => {
        const visible = tabs.filter((button) => !button.hidden);
        const i = visible.indexOf(tab);
        const destinations = { ArrowLeft: (i - 1 + visible.length) % visible.length,
          ArrowRight: (i + 1) % visible.length, Home: 0, End: visible.length - 1 };
        if (!Object.hasOwn(destinations, event.key)) return;
        event.preventDefault();
        activateTab(visible[destinations[event.key]], true);
      });
    });
  }

  function reset() {
    clearTimeout(previewTimer);
    previewGeneration++;
    lookGeneration++;
    lookUndo = null;
    interpretingLook = false;
    builderMode = 'adventure';
    setup = null;
    playMode = null;
    draft = previewHero = null;
    find('builder-gender')?.closest('.builder-field').remove();
    find('builder-portrait').replaceChildren();
    find('builder-appearance-options').replaceChildren();
    find('hero-dialog').dataset.portraitChosen = 'false';
    find('builder-stats').replaceChildren();
    find('builder-hero-identity').textContent = '';
    find('hero-input').value = '';
    find('builder-look-description').value = '';
    showLookStatus();
    find('builder-fields').hidden = true;
    find('builder-profile').hidden = true;
    showStatus();
    showPreview();
    setBusy(busy);
  }

  async function open({ mode, characterSetup, playMode: selectedMode }) {
    const dialog = find('hero-dialog');
    if (draft && mode !== builderMode) reset();
    builderMode = mode;
    playMode = selectedMode;
    setup = characterSetup;
    const grounded = builderMode !== 'adventure';
    dialog.dataset.characterMode = grounded ? 'grounded' : 'adventure';
    find('builder-portrait').hidden = !previewHero;
    find('builder-stats').hidden = grounded;
    const nameInput = find('hero-input');
    nameInput.labels[0].textContent = grounded ? 'Character name' : 'Hero name';
    if (!draft) nameInput.value = setup?.name ?? '';
    if (!dialog.open) dialog.showModal();
    nameInput.focus();
    nameInput.select();
    if (draft) return;
    const generation = previewGeneration;
    try {
      if (!catalog) {
        showStatus('Loading character options…');
        loadInProgress ||= request('/api/characters');
        catalog = await loadInProgress;
      }
      if (draft || !dialog.open || builderMode !== mode || previewGeneration !== generation) return;
      const selected = setup?.choices || {};
      const defaults = structuredClone(catalog.defaults);
      const race = itemById(catalog.races, selected.race) || catalog.races[0];
      const role = itemById(catalog.classes, selected.class) || catalog.classes[0];
      const appearance = { ...(grounded ? defaults.appearance : race.starting_appearance), ...selected.appearance };
      const profile = structuredClone(selected.profile || setup?.defaults || {});
      if (!grounded && !profile.life_stage && !Number.isInteger(profile.age)) profile.life_stage = 'adult';
      const gender = selected.gender ?? null;
      draft = { gender, appearance, profile };
      find('builder-look-description').maxLength = catalog.appearance_description_limit ?? 320;
      find('builder-look-description').value = profile.appearance || '';
      if (!grounded) {
        Object.assign(draft, { race: race.id, class: role.id,
          subclass: itemById(role.subclasses, selected.subclass)?.id || role.default_subclass,
          equipment: { ...role.starting_equipment, ...selected.equipment }, spells: selected.spells ?? null });
      }
      renderFields();
      find('builder-fields').hidden = false;
      setBusy(busy);
      schedulePreview(0);
    } catch (error) {
      if (builderMode !== mode || previewGeneration !== generation) return;
      draft = null;
      loadInProgress = null;
      setBusy(busy);
      showStatus(`Couldn’t load character options. ${error.message} Close this dialog and try again.`);
    }
  }

  return { init, open, reset, setBusy, renderSheet, renderPortrait: paintPortrait, openAppearance, applyLook,
    choices: () => draft && structuredClone(draft) };
})();
