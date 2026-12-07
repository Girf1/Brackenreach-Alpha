'use strict';

// Development tool. Only the appearance used by the game passes into the GLB.
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { createHash, randomUUID } = require('node:crypto');
const { encodeGlb } = require('./glb');

const root = path.resolve(__dirname, '../..');
const outputDirectory = path.join(root, '.runtime', 'unreal-exchange');
const visualKeys = [
  'race', 'class', 'subclass', 'sigil', 'gender', 'life_stage', 'face', 'skin', 'eyes', 'hair',
  'build', 'hair_color', 'face_detail', 'adornment', 'style', 'clothing_color', 'nose_shape',
  'eye_shape', 'brow_shape', 'hair_part', 'hair_streak', 'lighting',
];
const slots = ['weapon', 'offhand', 'armor', 'head', 'cloak', 'boots', 'accessory'];
const gear = (id, look, tone) => ({ id, look, tone });
const fixtures = {
  keeper: {
    grounded: true,
    visual: { race: 'human', life_stage: 'elder', face: 'long', skin: 'deep', hair: 'swept',
      hair_color: 'chestnut', eyes: 'hazel', nose_shape: 'crooked', eye_shape: 'hooded',
      brow_shape: 'skeptical', hair_part: 'left', hair_streak: 'crimson', lighting: 'amber',
      style: 'workwear', clothing_color: 'forest' },
  },
  vanguard: {
    visual: { race: 'dragonborn', class: 'fighter', sigil: 'rune', life_stage: 'adult',
      face: 'square', skin: 'gold', eyes: 'amber', hair: 'cropped', build: 'broad', lighting: 'studio' },
    equipment: { weapon: gear('oath-hammer', 'hammer', 'gold'), offhand: gear('watch-shield', 'shield', 'iron'),
      armor: gear('riveted-mail', 'mail', 'iron'), head: gear('iron-helm', 'helm', 'iron'),
      cloak: gear('warden-mantle', 'mantle', 'blue'), boots: gear('iron-greaves', 'greaves', 'iron') },
  },
  wayfinder: {
    visual: { race: 'elf', class: 'ranger', sigil: 'star', life_stage: 'teen',
      face: 'heart', skin: 'tawny', eyes: 'green', hair: 'braids', hair_color: 'night',
      nose_shape: 'aquiline', eye_shape: 'upturned', hair_part: 'center', lighting: 'overcast' },
    equipment: { weapon: gear('willow-bow', 'bow', 'leather'), offhand: gear('waxed-quiver', 'quiver', 'leather'),
      armor: gear('reed-leather', 'leather', 'green'), head: gear('wayfarer-hood', 'hood', 'green'),
      boots: gear('tracker-boots', 'boots', 'green') },
  },
};

function cosmeticFields(input, keys) {
  const fields = {};
  for (const key of keys) {
    const value = input?.[key];
    if (typeof value === 'string' && /^[a-z][a-z0-9_-]{0,47}$/.test(value)) fields[key] = value;
  }
  return fields;
}

function cosmeticRecipe(input) {
  if (!input || typeof input !== 'object' || Array.isArray(input) ||
      !input.visual || typeof input.visual !== 'object' || Array.isArray(input.visual)) {
    throw new Error('Expected a character object with a visual object.');
  }
  const visual = cosmeticFields({ ...input.visual, life_stage: input.visual.life_stage ?? input.profile?.life_stage }, visualKeys);
  const equipment = {};
  for (const slot of slots) {
    const fields = cosmeticFields(input.equipment?.[slot], ['id', 'look', 'tone']);
    if (Object.keys(fields).length) equipment[slot] = fields;
  }
  return { grounded: input.grounded === true, visual, equipment };
}

function loadRenderer() {
  const context = vm.createContext({ window: {} });
  for (const file of ['character-mesh.js', 'character-mesh-head.js', 'character-mesh-body.js']) {
    const source = fs.readFileSync(path.join(root, 'static', file), 'utf8');
    vm.runInContext(source, context, { filename: file });
  }
  return context.window.BrackenreachMesh;
}

function prepare(renderer, input) {
  const recipe = cosmeticRecipe(input);
  const model = renderer.buildModel(recipe);
  const lighting = ['amber', 'overcast'].includes(recipe.visual.lighting) ? recipe.visual.lighting : 'studio';
  const metadata = {
    lighting, recipeDigest: createHash('sha256').update(JSON.stringify(recipe)).digest('hex'),
    portrait: renderer.framing(model.frame, false), loadout: renderer.framing(model.frame, true),
  };
  return { model, metadata, stride: renderer.stride };
}

function writeFile(destination, bytes) {
  if (path.extname(destination).toLowerCase() !== '.glb') throw new Error('Choose a .glb destination.');
  fs.mkdirSync(path.dirname(destination), { recursive: true });
  const temporary = destination + '.' + randomUUID() + '.tmp';
  try {
    fs.writeFileSync(temporary, bytes, { flag: 'wx' });
    fs.renameSync(temporary, destination);
  } finally {
    if (fs.existsSync(temporary)) fs.unlinkSync(temporary);
  }
}

function main(args) {
  const { parseArgs } = require('node:util');
  const { values } = parseArgs({ args, options: {
    fixture: { type: 'string' }, input: { type: 'string' }, view: { type: 'string' },
    output: { type: 'string' }, pair: { type: 'string' }, help: { type: 'boolean' },
  } });
  if (values.help) {
    console.log('node graphics/exchange/export-character.js [--fixture keeper|vanguard|wayfinder | --input character.json] [--view portrait|loadout --output character.glb | --pair directory]');
    return;
  }
  if (values.fixture && values.input) throw new Error('Choose either --fixture or --input.');
  if (values.pair && (values.output || values.view)) throw new Error('--pair writes both views. Omit --view and --output.');
  const fixture = values.fixture ?? 'keeper';
  if (!Object.hasOwn(fixtures, fixture)) throw new Error('Unknown fixture.');
  let input = fixtures[fixture];
  if (values.input) {
    const file = fs.statSync(values.input);
    if (!file.isFile() || file.size > 65536) throw new Error('Expected one character JSON file under 64 KiB.');
    input = JSON.parse(fs.readFileSync(values.input, 'utf8').replace(/^\uFEFF/, ''));
  }
  const prepared = prepare(loadRenderer(), input);
  const views = values.pair ? ['portrait', 'loadout'] : [values.view ?? 'loadout'];
  for (const view of views) {
    if (!['portrait', 'loadout'].includes(view)) throw new Error('Choose --view portrait or --view loadout.');
    const destination = values.pair ? path.join(values.pair, view + '.glb') :
      values.output ?? path.join(outputDirectory, (values.input ? 'character' : fixture) + '.glb');
    const bytes = encodeGlb(prepared, view);
    writeFile(destination, bytes);
    console.log(`${view}: ${destination} (${bytes.length} bytes)`);
  }
}

if (require.main === module) {
  try {
    main(process.argv.slice(2));
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
module.exports = { cosmeticRecipe, loadRenderer, prepare, fixtures };
