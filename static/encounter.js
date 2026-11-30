'use strict';

window.BrackenreachEncounter = (() => {
  const byId = (id) => document.getElementById(id);

  function create(tag, className, content) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (content !== undefined) node.textContent = content;
    return node;
  }

  function vital(label, value, total, side) {
    const stat = create('div', 'battle-vital');
    stat.dataset.side = side;
    const detail = create('div', 'battle-vital-detail');
    detail.append(create('span', '', label), create('strong', '', `${value} / ${total}`));
    const meter = create('progress', 'battle-meter');
    meter.max = total;
    meter.value = value;
    meter.setAttribute('aria-label', label);
    stat.append(detail, meter);
    return stat;
  }

  function token(label, side) {
    const piece = create('span', 'battle-token');
    piece.dataset.side = side;
    piece.append(create('span', 'battle-token-mark'), create('span', '', label));
    return piece;
  }

  function zone({ id, label }, encounter) {
    const cell = create('li', 'battle-zone');
    cell.dataset.zone = id;
    const positions = create('div', 'battle-position');
    if (encounter.hero_zone === id) positions.append(token('You', 'hero'));
    if (encounter.foe_zone === id) positions.append(token(encounter.name, 'foe'));
    positions.dataset.occupied = String(positions.childElementCount > 0);
    cell.append(create('strong', 'battle-zone-name', label), positions);
    return cell;
  }

  function moveButton(move, index, busy, play) {
    const button = create('button', 'button battle-move');
    const description = create('span', 'battle-move-description', move.description);
    description.id = `battle-move-help-${index}`;
    button.type = 'button';
    button.dataset.action = move.action;
    button.dataset.kind = move.kind || '';
    button.disabled = busy;
    button.setAttribute('aria-label', move.label);
    button.setAttribute('aria-describedby', description.id);
    button.append(create('strong', '', move.label), description);
    button.addEventListener('click', () => play(move.action));
    return button;
  }

  function render(campaign, busy, play) {
    const encounter = campaign.encounter;
    const board = byId('encounter');
    board.hidden = !encounter || campaign.status !== 'active';
    if (board.hidden) return;

    byId('encounter-title').textContent = encounter.name;
    byId('encounter-round').textContent = `Round ${encounter.round}`;
    byId('encounter-vitals').replaceChildren(
      vital('Your hit points', campaign.hero.hp, campaign.hero.max_hp, 'hero'),
      vital('Enemy stamina', encounter.stamina, encounter.max_stamina, 'foe'),
    );
    byId('encounter-zones').replaceChildren(...encounter.zones.map((area) => zone(area, encounter)));
    const distance = typeof encounter.reach === 'string' && /^[0-2]$/.test(encounter.reach)
      ? Number(encounter.reach) : encounter.reach;
    const reach = Number.isInteger(distance) ? ['Your zone', 'Within 1 zone', 'Within 2 zones'][distance] : null;
    const gear = byId('encounter-gear');
    gear.replaceChildren();
    if (reach) gear.append(create('span', 'battle-reach', `Weapon reach · ${reach.toLowerCase()}`));
    if (encounter.prepared) gear.append(create('strong', 'battle-prepared', 'Braced · +2 to next strike'));
    gear.hidden = !gear.childElementCount;
    const stance = byId('encounter-stance');
    stance.textContent = encounter.stance || '';
    stance.hidden = !encounter.stance;
    byId('encounter-moves').replaceChildren(...encounter.moves.map((move, index) => moveButton(move, index, busy, play)));
  }

  function setBusy(busy) {
    for (const button of byId('encounter-moves').querySelectorAll('button')) button.disabled = busy;
  }

  function focus(action) {
    if (byId('encounter').hidden) return;
    const current = Array.from(byId('encounter-moves').querySelectorAll('button')).find((button) => button.dataset.action === action);
    (current || byId('encounter-title')).focus();
  }

  return { render, setBusy, focus };
})();
