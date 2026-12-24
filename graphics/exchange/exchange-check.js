'use strict';

const assert = require('node:assert/strict');
const { test } = require('node:test');
const { cosmeticRecipe, loadRenderer, prepare, fixtures } = require('./export-character');
const { encodeGlb } = require('./glb');
const renderer = loadRenderer();

const distance = (a,b) => Math.hypot(...a.map((x,k)=>x-b[k]));

function checkJunction({geometry,junction}) {
  const {points,indices,normals}=geometry;
  const {columns,row}=junction;
  // Require both triangles incident to every horizontal edge through the
  // throat, mandibular hinge and first cheek loop, including the wrap seam.
  const low=columns*2, high=columns*(row+3);
  const seen=new Int8Array(high);
  assert.ok(columns>=64 && row>=8 && points.length>high);
  for(let i=0;i<indices.length;i+=3) {
    for(let k=0;k<3;k++) {
      const a=indices[i+k], b=indices[i+(k+1)%3];
      if(a<low||a>=high||Math.floor(a/columns)!==Math.floor(b/columns))continue;
      const forward=(a+1)%columns===b%columns;
      const first=forward?a:b;
      assert.equal((first+1)%columns,(forward?b:a)%columns);
      seen[first]+=forward ? 1 : 4;
    }
  }
  for(let i=low;i<high;i++){
    assert.equal(seen[i],5,'two faces with opposite winding at '+i);
    assert.ok(points[i].every(Number.isFinite) && normals[i].every(Number.isFinite));
    assert.ok(distance(points[i],points[i-columns])<.053);
  }
}

test('the jaw shares indexed rings with the throat in profile and front views', () => {
  const engine=loadRenderer(), loft=engine.studio.loft;
  let nodes=[];
  engine.studio.loft=(...args)=>{
    const node=loft(...args);
    if(args[1][0].length>=64)nodes.push(node);
    return node;
  };
  for(const [race,face,life_stage] of [['human','long','elder'],['dwarf','square','child'],
    ['drow-half-elf','angular','adult'],['githyanki','heart','teen'],['red-dragonborn','oval','adult'],
    ['dragonborn','long','elder'],['aarakocra','round','child'],['loxodon','oval','adult'],['tabaxi','long','adult']]) {
    nodes=[];
    engine.buildModel({visual:{race,face,life_stage,hair:'bald'}});
    const joined=nodes.filter(n=>n.junction);
    assert.equal(joined.length,1,race);
    checkJunction(joined[0]);
  }
});


test('neutral facial controls reproduce old saves and all six endpoints move the face', () => {
  const fields=['jaw_width','cheek_relief','bridge_height','eye_spacing','lip_volume','face_age'];
  const neutral=Object.fromEntries(fields.map(k=>[k,'step-5']));
  const engine=loadRenderer();
  const head=visual=>engine.buildModel({visual:{...fixtures.human.visual,...visual}});
  const old=head({}),same=head(neutral);
  assert.ok(Buffer.from(old.portrait.buffer).equals(Buffer.from(same.portrait.buffer)));
  for(const key of fields){
    const changed=head({[key]:'step-10'});
    const points=changed.portrait;
    let delta=0;
    for(let i=0;i<Math.min(points.length,old.portrait.length);i+=engine.stride)
      delta=Math.max(delta,Math.abs(points[i]-old.portrait[i]),Math.abs(points[i+2]-old.portrait[i+2]));
    assert.ok(delta>.0001,key);
  }
});

test('headwear keeps a moving face and separate neutral export for each view', () => {
  for (const [race,hair,look] of [['harengon','braids','hood'],['tiefling','curly','helm'],
                                   ['elf','undercut','hat'],['grung','bald','bare']]) {
    const hero={visual:{race,hair,eye_spacing:'step-10'},equipment:{head:{look}}};
    const model=renderer.buildModel(hero);
    for(const view of ['portrait','loadout']){
      const motion=model[view+'Motion'];
      assert.equal(motion.length,6*model[view].length/renderer.stride);
      assert.ok(motion.every(Number.isFinite));
      const masks=new Set();
      for(let j=0;j<motion.length;j+=6)masks.add(motion[j]);
      for(const side of [-1,1]) {
        assert.ok(masks.has(side));
        assert.ok(masks.has(side*(race==='grung'?6:2)));
        assert.ok(masks.has(side*7));
      }
    }
  }
});

test('the Loxodon trunk stays within the portrait as the head turns', () => {
  for (const life_stage of ['child','teen','adult','elder']) {
    const {frame,portrait}=renderer.buildModel({visual:{race:'loxodon',life_stage,face:'long',build:'broad'}});
    const {zoom,center}=renderer.framing(frame,false);
    // The tip is below the usual head crop. Its radial envelope covers
    // every yaw, including the oblique view where it projects farthest.
    let extent=0;
    for(let i=0;i<portrait.length;i+=renderer.stride) {
      const x=portrait[i],y=portrait[i+1],z=portrait[i+2];
      if(y>center-.47*zoom && z>.31*zoom)extent=Math.max(extent,Math.hypot(x,z));
    }
    assert.ok(extent>.35*zoom && extent<.47*zoom,life_stage);
  }
});

test('facial proportions survive identical styling and a change of skin tone', () => {
  const engine=loadRenderer(), loft=engine.studio.loft;
  let parts;
  engine.studio.loft=(...args)=>{
    const part=loft(...args);
    if(args[1][0].length>=64)parts.push(part);
    return part;
  };
  function sample(race, skin='ash'){
    parts=[];
    engine.buildModel({visual:{race,skin,life_stage:'adult',hair:'bald',face:'oval',build:'balanced',
      nose_shape:'straight',eye_shape:'almond',brow_shape:'natural'}});
    const surface=parts.find(n=>n.junction);
    checkJunction(surface);
    const {row,columns}=surface.junction;
    const points=surface.geometry.points;
    // Compare only the skin above the neck. Ears, crests, whiskers and
    // eye geometry cannot change this result. Remove uniform scaling too.
    const vertices=[];
    for(let j=0;j<35;j++){
      const offset=row+Math.round((points.length/columns-row-1)*j/42);
      for(let c=0;c<42;c+=2)vertices.push(...points[offset*columns+c]);
    }
    const norm=Math.hypot(...vertices);
    return {profile:vertices.map(x=>x/norm),depth:points[row*columns][2]};
  }
  const faces=new Map();
  for(const id of ['human','half-elf','elf','drow','dwarf','halfling','orc','half-orc','tiefling',
    'gnome','githyanki','dragonborn','red-dragonborn','tabaxi','leonin','lupin','owlin','grung']) {
    const head=sample(id);
    for(const [other,past] of faces)assert.ok(distance(head.profile,past.profile)>.01,id+' and '+other);
    faces.set(id,head);
  }
  assert.deepEqual(faces.get('elf'),sample('elf','deep'));
  assert.ok(faces.get('lupin').depth>faces.get('leonin').depth);
  assert.ok(faces.get('leonin').depth>faces.get('tabaxi').depth);
});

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

test('the sampled face and its attachments keep their profile through morphs', () => {
  const shapes = [
    {...fixtures.human.visual,face:'square',nose_shape:'broad'},
    {...fixtures.dragonborn.visual,hair:'bald'},
    {...fixtures.elf.visual,life_stage:'adult',nose_shape:'straight'},
  ];
  for (const visual of shapes) {
    const mesh=renderer.buildModel({visual});
    const vertices=mesh.portrait;
    assert.ok(vertices.every(Number.isFinite));
    // All three reference studies include the same dense evaluated face
    // in both views. Check the actual triangle stream in both projections.
    for (const view of ['portrait','loadout']) {
      const v=mesh[view], elements=mesh[view+'Indices'];
      assert.ok(elements.length/3>30000);
      const head=mesh.frame.sockets.head, unit=renderer.stride;
      let forward=0, hair=0, region=0;
      for(let i=0;i<v.length;i+=unit) {
        const y=v[i+1]-head[1];
        if (Math.abs(y)>.226 || Math.abs(v[i])>.19) continue;
        region++;
        if(y<-.01 && y>-.087 && Math.abs(v[i])<.04)forward=Math.max(forward,v[i+2]);
        if (y>.028 && Math.abs(v[i])>.075 && v[i+2]<-.025)hair++;
      }
      assert.ok(region>9000);
      if (visual.race==='dragonborn') assert.ok(forward>.21 && forward<.26);
      else {
        assert.ok(forward>.11 && forward<.16);
        assert.ok(hair>200);
      }
    }
  }
});

test('three ages and both wardrobes preserve a distinct face and a readable portrait', () => {
  const crops = new Set();
  for (const life_stage of ['teen','adult','elder']) for (const coat of [false,true]) {
    const visual = {...fixtures.human.visual,life_stage,style:coat?'woodland':'workwear'};
    const gear = coat ? {head:fixtures.elf.equipment.head,cloak:fixtures.dragonborn.equipment.cloak} : {};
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
    const {portrait}=renderer.buildModel({visual:{...fixtures.dragonborn.visual,brow_shape,adornment:'earrings'}});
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
  const hero = { ...fixtures.human, name: 'Private test text', profile: { appearance: 'Private test text' },
    visual: { ...fixtures.human.visual, biography: 'Private test text' } };
  const first = prepare(renderer, hero), second = prepare(renderer, fixtures.human);
  assert.equal(first.metadata.recipeDigest, second.metadata.recipeDigest);
  const bytes = encodeGlb(first, 'portrait');
  assert.ok(!bytes.includes(Buffer.from('Private test text')));
  assert.ok(bytes.equals(encodeGlb(second, 'portrait')));
  assert.deepEqual(cosmeticRecipe({ visual: {}, profile: { life_stage: 'elder' } }),
    cosmeticRecipe({ visual: { life_stage: 'elder' } }));
});

test('lighting changes the studio preset and preserves the mesh', () => {
  const hero = fixtures.human;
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
