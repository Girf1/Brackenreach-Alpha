'use strict';

window.BrackenreachCoach = (() => {
  const topics = [
    ['hint', 'Next move'], ['rules', 'Rules'], ['character', 'My character'],
    ['equipment', 'Gear'], ['quest', 'Quest'], ['recap', 'Recap'],
  ];
  const toneKey = 'brackenreach.coach-quiet';
  let currentId;
  let panel;

  function item(tag, className, content) {
    const element = document.createElement(tag);
    if (className) element.className = className;
    if (content) element.textContent = content;
    return element;
  }

  function button(label, handler) {
    const control = item('button', 'button button-outline', label);
    control.type = 'button';
    control.addEventListener('click', handler);
    return control;
  }

  function actionButtons(container, suggestions, dialog) {
    container.replaceChildren(...(suggestions || []).map((suggestion) => button(suggestion, () => {
      if (dialog?.open) dialog.close();
      const action = document.getElementById('action');
      if (action && !action.disabled && !action.closest('[hidden]')) {
        action.value = suggestion;
        action.focus();
      }
    })));
    container.hidden = !suggestions?.length;
  }

  function makePanel(mount, request) {
    const section = item('section', 'panel detail guide-panel');
    section.setAttribute('aria-labelledby', 'guide-heading');
    const header = item('header', 'detail-heading guide-header');
    const icon = item('span', 'detail-icon', '✶');
    icon.setAttribute('aria-hidden', 'true');
    const heading = item('h2', '', 'Table guide');
    heading.id = 'guide-heading';
    header.append(icon, heading);

    const quip = item('p', 'guide-quip');
    quip.setAttribute('aria-live', 'polite');
    const hintLabel = item('h3', 'guide-hints-label', 'Try a move');
    const hints = item('div', 'guide-moves');
    const footer = item('div', 'guide-footer');
    const tone = item('label', 'guide-tone');
    const quiet = item('input');
    quiet.type = 'checkbox';
    try { quiet.checked = localStorage.getItem(toneKey) === 'yes'; } catch { /* use the default tone */ }
    quiet.addEventListener('change', () => {
      quip.hidden = quiet.checked || !quip.textContent;
      try { localStorage.setItem(toneKey, quiet.checked ? 'yes' : 'no'); } catch { /* this page retains the setting */ }
    });
    tone.append(quiet, document.createTextNode('Quiet mode'));

    const dialog = item('dialog', 'guide-dialog');
    dialog.setAttribute('aria-labelledby', 'ask-guide-title');
    const frame = item('div', 'dialog-frame');
    const dialogHeader = item('header', 'dialog-heading');
    const title = item('h2', '', 'Ask the table guide');
    title.id = 'ask-guide-title';
    const close = button('×', () => dialog.close());
    close.classList.add('close');
    close.setAttribute('aria-label', 'Close table guide');
    dialogHeader.append(title, close);
    const quick = item('div', 'guide-topics');
    quick.setAttribute('aria-label', 'Game topics');
    const form = item('form', 'guide-form');
    const label = item('label', '', 'Your game question');
    label.htmlFor = 'guide-question';
    const input = item('input');
    input.id = 'guide-question';
    input.maxLength = 240;
    input.placeholder = 'How does stealth work?';
    input.required = true;
    const actions = item('div', 'guide-form-actions');
    const submit = item('button', 'button button-primary', 'Ask');
    submit.type = 'submit';
    actions.append(input, submit);
    form.append(label, actions);
    const result = item('p', 'guide-result');
    result.setAttribute('role', 'status');
    const responseMoves = item('div', 'guide-moves');
    responseMoves.hidden = true;
    frame.append(dialogHeader, quick, form, result, responseMoves);
    dialog.append(frame);

    async function ask(question) {
      if (!question || !currentId || submit.disabled) return;
      const campaign = currentId;
      const controls = [submit, ...quick.querySelectorAll('button')];
      controls.forEach((control) => { control.disabled = true; });
      result.textContent = 'Checking the table…';
      result.removeAttribute('data-out-of-scope');
      actionButtons(responseMoves, [], dialog);
      try {
        const data = await request(`/api/campaigns/${encodeURIComponent(campaign)}/coach`, { question });
        if (campaign !== currentId) return;
        result.textContent = data.answer;
        result.toggleAttribute('data-out-of-scope', !data.in_scope);
        actionButtons(responseMoves, data.suggestions, dialog);
      } catch (error) {
        if (campaign === currentId) result.textContent = error.message;
      } finally {
        controls.forEach((control) => { control.disabled = false; });
      }
    }

    for (const [topic, titleText] of topics) quick.append(button(titleText, () => ask(topic)));
    form.addEventListener('submit', (event) => {
      event.preventDefault();
      ask(input.value.trim());
    });
    const open = button('Ask the guide', () => {
      dialog.showModal();
      input.focus();
    });
    footer.append(open, tone);
    section.append(header, quip, hintLabel, hints, footer);
    mount.replaceChildren(section, dialog);
    return { quip, quiet, hints, hintLabel, result, responseMoves, input, dialog };
  }

  function render(campaign, request) {
    const mount = document.getElementById('coach-mount');
    if (!mount || !campaign?.coach) return;
    if (!panel) panel = makePanel(mount, request);
    if (currentId !== campaign.id) {
      currentId = campaign.id;
      panel.input.value = '';
      panel.result.textContent = 'Ask about your hero, the rules, or the quest.';
      panel.result.removeAttribute('data-out-of-scope');
      actionButtons(panel.responseMoves, [], panel.dialog);
    }
    const banter = campaign.coach.banter || '';
    if (panel.quip.textContent !== banter) panel.quip.textContent = banter;
    panel.quip.hidden = panel.quiet.checked || !banter;
    const suggestions = campaign.coach.suggestions || [];
    panel.hintLabel.hidden = !suggestions.length;
    actionButtons(panel.hints, suggestions);
    mount.hidden = false;
  }

  return { render };
})();
