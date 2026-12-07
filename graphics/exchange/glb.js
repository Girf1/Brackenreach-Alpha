'use strict';

// The game already bakes the fitted body, tapered rods, sockets and mirrored panels.
// Its model coordinates use the same metres, Y-up and +Z front as glTF 2.0.
const finishes = ['matte', 'metal', 'gem', 'unlit'];
const inkColor = [.125, .098, .135];
const linear = value => value <= .04045 ? value / 12.92 : ((value + .055) / 1.055) ** 2.4;
const align = length => Math.ceil(length / 4) * 4;

function surface(pigment, finish, index) {
  const rgb = pigment.map(linear);
  const [metallic, roughness] = ({ matte: [0, .86], metal: [.75, .34], gem: [.12, .22],
    unlit: [0, 1], ink: [0, 1] })[finish];
  const result = {
    name: finish + '_' + index,
    pbrMetallicRoughness: { baseColorFactor: [...rgb, 1], metallicFactor: metallic, roughnessFactor: roughness },
  };
  if (finish === 'unlit' || finish === 'ink') result.extensions = { KHR_materials_unlit: {} };
  if (finish === 'gem') result.emissiveFactor = rgb.map(value => value * .16);
  return result;
}

function collect(vertices, elements, stride) {
  const groups = new Map();
  function group(key, finish, pigment) {
    if (!groups.has(key)) groups.set(key, { finish, pigment, vertices: [], indices: [], remap: new Map() });
    return groups.get(key);
  }
  function addVertex(batch, index, faceNormal) {
    if (batch.remap.has(index)) return batch.remap.get(index);
    const start = index * stride;
    const position = Array.from(vertices.subarray(start, start + 3));
    let normal = Array.from(vertices.subarray(start + 3, start + 6));
    if (Math.hypot(...normal) < .000001) normal = faceNormal;
    if (batch.finish === 'ink') {
      for (let axis = 0; axis < 3; axis++) {
        position[axis] += normal[axis] * .0055;
        normal[axis] *= -1;
      }
    }
    const local = batch.vertices.length / 6;
    batch.vertices.push(...position, ...normal);
    batch.remap.set(index, local);
    return local;
  }
  const byVertex = new Map();
  for (let i = 0; i < elements.length; i += 3) {
    const a = elements[i], b = elements[i + 1], c = elements[i + 2];
    const ia = a * stride, ib = b * stride, ic = c * stride;
    const ux = vertices[ib] - vertices[ia], uy = vertices[ib + 1] - vertices[ia + 1], uz = vertices[ib + 2] - vertices[ia + 2];
    const vx = vertices[ic] - vertices[ia], vy = vertices[ic + 1] - vertices[ia + 1], vz = vertices[ic + 2] - vertices[ia + 2];
    const normal = [uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx];
    const length = Math.hypot(...normal);
    // A sphere pole or a pinched cloth seam can collapse in the Float32 stage.
    if (length <= 1e-12) continue;
    const unitNormal = normal.map(value => value / length);
    let batch = byVertex.get(a);
    if (!batch) {
      const pigment = Array.from(vertices.subarray(ia + 6, ia + 9));
      const finish = finishes[vertices[ia + 9]];
      batch = group(finish + ':' + pigment.join(','), finish, pigment);
      byVertex.set(a, batch);
    }
    batch.indices.push(addVertex(batch, a, unitNormal), addVertex(batch, b, unitNormal), addVertex(batch, c, unitNormal));
    if (vertices[ia + 10] > .5) {
      const ink = group('ink', 'ink', inkColor);
      ink.indices.push(addVertex(ink, a, unitNormal), addVertex(ink, c, unitNormal), addVertex(ink, b, unitNormal));
    }
  }
  return groups.values();
}

function writeChunk(file, offset, type, bytes) {
  file.writeUInt32LE(align(bytes.length), offset);
  file.write(type, offset + 4, 4, 'ascii');
  bytes.copy(file, offset + 8);
  if (type === 'JSON') file.fill(0x20, offset + 8 + bytes.length, offset + 8 + align(bytes.length));
  return offset + 8 + align(bytes.length);
}

function encodeGlb({ model, metadata, stride }, view) {
  if (!['portrait', 'loadout'].includes(view)) throw new Error('Unknown mesh view.');
  const document = {
    asset: { version: '2.0', generator: 'Brackenreach', extras: { brackenreach: { ...metadata, view } } },
    scene: 0, scenes: [{ nodes: [0] }], nodes: [{ name: 'Character', mesh: 0 }],
    meshes: [{ name: 'Character', primitives: [] }], materials: [], buffers: [], bufferViews: [], accessors: [],
  };
  for (const [name, translation] of Object.entries(model.frame.sockets || {})) {
    const node = document.nodes.push({ name: 'Socket_' + name, translation: [...translation] }) - 1;
    (document.nodes[0].children ??= []).push(node);
  }
  const buffers = [];
  let offset = 0;
  function bufferView(bytes, target, byteStride) {
    const index = document.bufferViews.length;
    const entry = { buffer: 0, byteOffset: offset, byteLength: bytes.length, target };
    if (byteStride) entry.byteStride = byteStride;
    document.bufferViews.push(entry);
    buffers.push(bytes, Buffer.alloc(align(bytes.length) - bytes.length));
    offset += align(bytes.length);
    return index;
  }
  const accessor = entry => document.accessors.push(entry) - 1;
  for (const batch of collect(model[view], model[view + 'Indices'], stride)) {
    const count = batch.vertices.length / 6;
    const data = Buffer.allocUnsafe(count * 40);
    const min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity];
    for (let vertex = 0; vertex < count; vertex++) {
      const source = vertex * 6, offset = vertex * 40;
      for (let field = 0; field < 6; field++) {
        const value = Math.fround(batch.vertices[source + field]);
        data.writeFloatLE(value, offset + field * 4);
        if (field < 3) {
          min[field] = Math.min(min[field], value);
          max[field] = Math.max(max[field], value);
        }
      }
      // Pigment surfaces have no UV charts. Supply a right-handed tangent frame
      // from the authored normal so the importer need not derive one from empty UVs.
      const nx = batch.vertices[source + 3], ny = batch.vertices[source + 4], nz = batch.vertices[source + 5];
      const tangent = Math.abs(ny) < .9 ? [nz, 0, -nx] : [-ny, nx, 0];
      const length = Math.hypot(...tangent);
      for (let axis = 0; axis < 3; axis++) data.writeFloatLE(tangent[axis] / length, offset + 24 + 4 * axis);
      data.writeFloatLE(1, offset + 36);
    }
    const vertexView = bufferView(data, 34962, 40);
    const position = accessor({ bufferView: vertexView, componentType: 5126, count, type: 'VEC3', min, max });
    const normal = accessor({ bufferView: vertexView, byteOffset: 12, componentType: 5126, count, type: 'VEC3' });
    const tangent = accessor({ bufferView: vertexView, byteOffset: 24, componentType: 5126, count, type: 'VEC4' });
    // All-ones is the reserved primitive restart index, even for ordinary triangle lists.
    const size = count > 65535 ? 4 : 2;
    const indices = Buffer.allocUnsafe(batch.indices.length * size);
    for (let i = 0; i < batch.indices.length; i++) indices.writeUIntLE(batch.indices[i], i * size, size);
    const indexView = bufferView(indices, 34963);
    const index = accessor({ bufferView: indexView, componentType: size === 4 ? 5125 : 5123,
      count: batch.indices.length, type: 'SCALAR' });
    const material = document.materials.length;
    document.materials.push(surface(batch.pigment, batch.finish, material));
    document.meshes[0].primitives.push({ attributes: { POSITION: position, NORMAL: normal, TANGENT: tangent },
      indices: index, material });
  }
  if (document.materials.some(material => material.extensions)) document.extensionsUsed = ['KHR_materials_unlit'];
  const binary = Buffer.concat(buffers);
  document.buffers.push({ byteLength: binary.length });
  const json = Buffer.from(JSON.stringify(document), 'utf8');
  const file = Buffer.alloc(28 + align(json.length) + align(binary.length));
  file.write('glTF', 0, 4, 'ascii');
  file.writeUInt32LE(2, 4);
  file.writeUInt32LE(file.length, 8);
  const next = writeChunk(file, 12, 'JSON', json);
  writeChunk(file, next, 'BIN\0', binary);
  return file;
}

module.exports = { encodeGlb };
