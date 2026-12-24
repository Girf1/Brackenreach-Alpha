'use strict';

const assert = require('node:assert/strict');
const { test } = require('node:test');
const { cosmeticRecipe, loadRenderer, prepare, fixtures } = require('./export-character');
const { encodeGlb } = require('./glb');
const renderer = loadRenderer();

const distance = (a,b) => Math.hypot(...a.map((x,k)=>x-b[k]));

test('arm lengths survive changes of grip, age, build and ancestry', () => {
  for (const [i, weapon] of ['sword','dagger','staff','hammer','axe','spear','bow','bare'].entries()) {
    const visual = {race:['human','elf','dwarf','halfling','gnome','dragonborn','half-orc','tiefling'][i],
      life_stage:['adult','child','teen','elder'][i%4],build:['slender','stout','broad','balanced'][i%4]};
    const equipment = {weapon:{look:weapon},offhand:{look:['shield','quiver','tome','lantern'][i%4]}};
    const model = renderer.buildModel({visual,equipment});
    const joints = model.frame.sockets;
    const height = joints.belt[1]/.927;
    for (const side of ['main','off']) {
      const [a,b,c] = ['Shoulder','Elbow','Wrist'].map(j=>joints[side+j]);
      assert.ok(Math.abs(distance(a,b)-.319*height)<1e-6);
      assert.ok(Math.abs(distance(b,c)-.282*height)<1e-6);
    }
    assert.ok(model.loadout.every(Number.isFinite));
    assert.ok(model.portrait.every(Number.isFinite));
  }
});

test('three ages and both wardrobes preserve a distinct face and a readable portrait', () => {
  const crops = new Set();
  for (const life_stage of ['teen','adult','elder']) for (const coat of [false,true]) {
    const visual = {...fixtures.keeper.visual,life_stage,style:coat?'woodland':'workwear'};
    const gear = coat ? {head:fixtures.wayfinder.equipment.head,cloak:fixtures.vanguard.equipment.cloak} : {};
    const m = renderer.buildModel({grounded:!coat,visual,equipment:gear});
    const frame = m.frame;
    const h = frame.sockets.head[1], zoom = renderer.framing(frame,false).zoom;
    assert.ok(zoom>.45 && zoom<.83 && Math.abs(h-frame.portrait_y)<.06);
    assert.ok(frame.sockets.offHand[1] > (coat ? .60 : 1.3));
    crops.add(JSON.stringify([h,zoom,m.portrait.length]));
  }
  assert.equal(crops.size,6);
});

test('draconic brow choices survive without human eyebrows', () => {
  const results = ['natural','straight','arched','skeptical'].map(brow_shape => {
    const {portrait}=renderer.buildModel({visual:{...fixtures.vanguard.visual,brow_shape,adornment:'earrings'}});
    assert.ok(portrait.every(Number.isFinite));
    return Buffer.from(portrait.buffer);
  });
  for (let i=0;i<results.length;i++) for (const earlier of results.slice(0,i)) {
    assert.ok(!results[i].equals(earlier));
  }
});

function read(bytes) {
  assert.equal(bytes.toString('ascii', 0, 4), 'glTF');
  assert.equal(bytes.readUInt32LE(4), 2);
  assert.equal(bytes.readUInt32LE(8), bytes.length);
  const jsonEnd = 20 + bytes.readUInt32LE(12);
  assert.equal(bytes.toString('ascii', 16, 20), 'JSON');
  const doc = JSON.parse(bytes.subarray(20, jsonEnd));
  const bin = bytes.subarray(jsonEnd + 8);
  assert.equal(bytes.toString('ascii', jsonEnd + 4, jsonEnd + 8), 'BIN\0');
  assert.equal(bin.length, bytes.readUInt32LE(jsonEnd));
  assert.deepEqual(doc.buffers, [{ byteLength: bin.length }]);
  assert.equal(doc.meshes.length, 1);
  assert.equal(doc.nodes.filter(item => item.mesh !== undefined).length, 1);
  function values(accessor) {
    const a = doc.accessors[accessor], view = doc.bufferViews[a.bufferView];
    const size = a.componentType === 5123 ? 2 : 4;
    const width = { SCALAR: 1, VEC3: 3, VEC4: 4 }[a.type];
    const stride = view.byteStride || width * size;
    const base = (view.byteOffset || 0) + (a.byteOffset || 0);
    assert.ok(view.byteOffset + view.byteLength <= bin.length && base + (a.count - 1) * stride + width * size <= view.byteOffset + view.byteLength);
    if (width === 1) return Array.from({ length: a.count }, (_, index) => bin.readUIntLE(base + index * stride, size));
    return Array.from({ length: a.count }, (_, index) =>
      Array.from({ length: width }, (_, axis) => bin.readFloatLE(base + index * stride + axis * 4)));
  }
  return { doc, values };
}

const linear = v => v <= .04045 ? v / 12.92 : Math.pow((v + .055) / 1.055, 2.4);
const materialKey = (finish, rgb) => [finish, ...rgb.map(v => v.toFixed(8))].join(':');

function compareTriangles(prepared, view) {
  const vertices = prepared.model[view], elements = prepared.model[view + 'Indices'], stride = prepared.stride;
  const position = index => Array.from(vertices.subarray(index * stride, index * stride + 3));
  const expected = new Map();
  for (let i = 0; i < elements.length; i += 3) {
    const ids = elements.subarray(i, i + 3);
    const [a, b, c] = Array.from(ids, position);
    const u = b.map((v, k) => v - a[k]), v = c.map((n, k) => n - a[k]);
    if (Math.hypot(u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]) <= 1e-12) continue;
    const offset = ids[0] * stride;
    const finish = ['matte', 'metal', 'gem', 'unlit'][vertices[offset + 9]];
    const key = materialKey(finish, Array.from(vertices.subarray(offset + 6, offset + 9), linear));
    if (!expected.has(key)) expected.set(key, []);
    expected.get(key).push(...ids);
  }
  const { doc, values } = read(encodeGlb(prepared, view));
  let triangles = 0;
  for (const prim of doc.meshes[0].primitives) {
    const material = doc.materials[prim.material], finish = material.name.split('_')[0];
    const local = values(prim.indices), positions = values(prim.attributes.POSITION), normals = values(prim.attributes.NORMAL);
    assert.ok(normals.every(normal => Math.abs(Math.hypot(...normal) - 1) < .0001));
    const tangents = values(prim.attributes.TANGENT);
    assert.ok(tangents.every(([x, y, z, w], i) => w === 1 && Math.abs(Math.hypot(x, y, z) - 1) < .0001 &&
      Math.abs(x * normals[i][0] + y * normals[i][1] + z * normals[i][2]) < .0001));
    if (finish === 'ink') {
      assert.ok(local.length > 0 && material.extensions.KHR_materials_unlit);
      continue;
    }
    const key = materialKey(finish, material.pbrMetallicRoughness.baseColorFactor.slice(0, 3));
    const original = expected.get(key);
    assert.ok(original);
    assert.equal(local.length, original.length);
    for (let i = 0; i < original.length; i++) {
      const offset = original[i] * stride, pt = positions[local[i]], normal = normals[local[i]];
      for (let axis = 0; axis < 3; axis++) assert.equal(pt[axis], vertices[offset + axis]);
      if (Math.hypot(...vertices.subarray(offset + 3, offset + 6)) > .000001) {
        for (let axis = 0; axis < 3; axis++) assert.equal(normal[axis], vertices[offset + 3 + axis]);
      }
    }
    triangles += original.length / 3;
    expected.delete(key);
  }
  assert.equal(expected.size, 0);
  assert.ok(triangles > 1000);
  const converted = Object.fromEntries(doc.nodes.slice(1).map(item => [item.name.slice(7), item.translation]));
  const native = JSON.parse(JSON.stringify(prepared.model.frame.sockets));
  assert.deepEqual(converted, native);
  assert.ok(converted.head[1] > converted.mainHand[1] && converted.mainHand[1] > converted.mainKnee[1]);
  return triangles;
}

test('both GLB views preserve source positions, winding, normals, pigments and equipment anchors', t => {
  for (const [name, hero] of Object.entries(fixtures)) {
    const prepared = prepare(renderer, hero);
    const portrait = compareTriangles(prepared, 'portrait');
    const loadout = compareTriangles(prepared, 'loadout');
    assert.ok(loadout > portrait);
    t.diagnostic(name + ' reproduced ' + portrait + ' portrait and ' + loadout + ' full-body triangles before ink.');
  }
});

test('private hero fields cannot enter the mesh, metadata or fingerprint', () => {
  assert.throws(() => cosmeticRecipe({ campaign: 'not a visual' }), /visual/);
  const hero = { ...fixtures.keeper, name: 'Private test text', profile: { appearance: 'Private test text' },
    visual: { ...fixtures.keeper.visual, biography: 'Private test text' } };
  const first = prepare(renderer, hero), second = prepare(renderer, fixtures.keeper);
  assert.equal(first.metadata.recipeDigest, second.metadata.recipeDigest);
  const bytes = encodeGlb(first, 'portrait');
  assert.ok(!bytes.includes(Buffer.from('Private test text')));
  assert.ok(bytes.equals(encodeGlb(second, 'portrait')));
  assert.deepEqual(cosmeticRecipe({ visual: {}, profile: { life_stage: 'elder' } }),
    cosmeticRecipe({ visual: { life_stage: 'elder' } }));
});

test('lighting changes the studio preset and preserves the mesh', () => {
  const hero = fixtures.keeper;
  const make = lighting => encodeGlb(prepare(renderer, { ...hero, visual: { ...hero.visual, lighting } }), 'portrait');
  const a = make('amber'), b = make('overcast');
  assert.equal(read(b).doc.asset.extras.brackenreach.lighting, 'overcast');
  assert.ok(a.subarray(28 + a.readUInt32LE(12)).equals(b.subarray(28 + b.readUInt32LE(12))));
});

test('large single-material meshes use 32-bit indices before a reserved index can occur', () => {
  for (const count of [65535, 65538]) {
    const vertices = new Float32Array(count * renderer.stride), elements = new Uint32Array(count);
    for (let i = 0; i < count; i++) {
      const corner = i % 3, offset = i * renderer.stride;
      vertices[offset] = Math.floor(i / 3) + (corner === 1 ? .25 : 0);
      vertices[offset + 1] = corner === 2 ? .25 : 0;
      vertices[offset + 5] = 1;
      elements[i] = i;
    }
    const prepared = { model: { frame: {}, portrait: vertices, portraitIndices: elements },
      metadata: {}, stride: renderer.stride };
    const { doc, values } = read(encodeGlb(prepared, 'portrait'));
    const index = doc.meshes[0].primitives[0].indices;
    assert.equal(doc.accessors[index].componentType, count === 65535 ? 5123 : 5125);
    assert.equal(values(index).at(-1), count - 1);
  }
});
