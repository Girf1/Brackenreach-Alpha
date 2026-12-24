'use strict';

window.BrackenreachMesh = (() => {
  const tau = Math.PI * 2;
  const origin = [0, 0, 0];
  const unit = [1, 1, 1];
  const identity = [[1, 0, 0], [0, 1, 0], [0, 0, 1]];
  const stride = 11;
  const shapeCache = new Map();
  const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
  const subtract = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
  const scaleBy = (v, s) => [v[0] * s, v[1] * s, v[2] * s];
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const normalized = (v) => scaleBy(v, 1 / (Math.hypot(...v) || 1));
  const interpolate = (a, b, fraction) => a.map((value, i) => value + (b[i] - value) * fraction);

  function color(value) {
    if (Array.isArray(value)) return value.slice(0, 3);
    const hex = String(value).replace(/^#/, '');
    if (!/^[0-9a-f]{6}(?:[0-9a-f]{2})?$/i.test(hex)) return [.45, .43, .42];
    return [0, 2, 4].map((offset) => parseInt(hex.slice(offset, offset + 2), 16) / 255);
  }

  const mix = (a, b, fraction) => interpolate(color(a), color(b), fraction);
  const lighten = (value, fraction) => mix(value, unit, fraction);
  const darken = (value, fraction) => mix(value, origin, fraction);
  const material = (value, finish = 'matte', inked = false) => ({ rgb: color(value), finish, inked });

  function group(parent, position = origin, rotation = origin, scale = unit, fullOnly = false) {
    const node = { position: [...position], rotation: [...rotation], scale: [...scale], fullOnly, children: [] };
    if (parent) parent.children.push(node);
    return node;
  }

  function attach(parent, geometry, surface, position, rotation, scale) {
    const node = group(parent, position, rotation, scale);
    node.geometry = geometry;
    node.surface = surface;
    return node;
  }

  function cached(key, makeGeometry) {
    if (!shapeCache.has(key)) shapeCache.set(key, makeGeometry());
    return shapeCache.get(key);
  }

  function ringSurface(sections, divisions, point, normal, descending = false) {
    const indices = [];
    const points = [];
    const normals = [];
    for (let row = 0; row < sections; row++) {
      for (let column = 0; column < divisions; column++) {
        const angle = tau * column / divisions;
        points.push(point(row, angle));
        normals.push(normal(row, angle));
        if (row === sections - 1) continue;
        const current = row * divisions + column;
        const next = row * divisions + (column + 1) % divisions;
        const upper = current + divisions;
        const upperNext = next + divisions;
        if (descending) indices.push(current, upper, next, next, upper, upperNext);
        else indices.push(current, next, upper, next, upperNext, upper);
      }
    }
    return { points, normals, indices };
  }

  function sphere() {
    function point(row, angle) {
      const latitude = (row / 10 - .5) * Math.PI;
      const width = Math.cos(latitude);
      return [Math.sin(angle) * width, Math.sin(latitude), Math.cos(angle) * width];
    }
    return ringSurface(11, 20, point, point);
  }

  function ellipsoid(parent, position, radii, surface, tilt = 0) {
    return attach(parent, cached('sphere', sphere), surface, position, [0, 0, tilt], radii);
  }

  function cylinder(divisions) {
    const point = (row, angle) => [Math.sin(angle), row - .5, Math.cos(angle)];
    const mesh = ringSurface(2, divisions, point, (_, angle) => [Math.sin(angle), 0, Math.cos(angle)]);
    for (let top = 0; top < 2; top++) {
      const center = mesh.points.length;
      const edge = top - .5;
      const normal = [0, top ? 1 : -1, 0];
      mesh.points.push([0, edge, 0]);
      mesh.normals.push(normal);
      for (let index = 0; index < divisions; index++) {
        mesh.points.push(point(top, tau * index / divisions));
        mesh.normals.push(normal);
        const current = center + 1 + index;
        const next = center + 1 + (index + 1) % divisions;
        if (top) mesh.indices.push(center, current, next);
        else mesh.indices.push(center, next, current);
      }
    }
    return mesh;
  }

  function rod(parent, from, to, heel, tip, surface, facets = 12) {
    const axis = subtract(to, from);
    const length = Math.hypot(...axis);
    if (length < .000001) return group(parent, from);
    const up = scaleBy(axis, 1 / length);
    const guide = Math.abs(up[1]) > .94 ? [0, 0, 1] : [0, 1, 0];
    const right = normalized(cross(up, guide));
    const forward = cross(right, up);
    const mesh = cached(`cylinder-${facets}`, () => cylinder(facets));
    const node = attach(parent, mesh, surface, interpolate(from, to, .5));
    node.basis = [right, up, forward];
    node.radii = [heel, tip, length];
    return node;
  }

  function line(parent, points, width, surface) {
    for (let i = 1; i < points.length; i++) rod(parent, points[i - 1], points[i], width, width, surface, 8);
  }

  function ring(parent, position, radius, width, surface, faceForward = true, heightRatio = 1) {
    const mesh = cached('torus', () => {
      function normal(row, angle) {
        const vertical = tau * row / 6;
        return [Math.sin(angle) * Math.cos(vertical), Math.sin(vertical), Math.cos(angle) * Math.cos(vertical)];
      }
      const geometry = ringSurface(7, 16, normal, normal);
      return geometry;
    });
    const rotation = faceForward ? [Math.PI / 2, 0, 0] : origin;
    const node = attach(parent, mesh, surface, position, rotation, [1, 1, heightRatio]);
    node.torus = [radius, width * .5];
    return node;
  }

  function shell(parent, rings, surface, divisions = 28) {
    function point(row, angle) {
      const [y, width, front, back] = rings[row];
      return [width * Math.sin(angle), y, (front - back + (front + back) * Math.cos(angle)) * .5];
    }
    const descending = rings[0][0] > rings.at(-1)[0];
    function normal(row, angle) {
      const tangent = subtract(point(row, angle + .005), point(row, angle - .005));
      const vertical = subtract(point(Math.min(row + 1, rings.length - 1), angle), point(Math.max(0, row - 1), angle));
      return normalized(descending ? cross(vertical, tangent) : cross(tangent, vertical));
    }
    return attach(parent, ringSurface(rings.length, divisions, point, normal, descending), surface);
  }

  function loft(parent, loops, surface, closeBack = false) {
    const divisions = loops[0].length;
    const column = (angle) => Math.round(angle * divisions / tau) % divisions;
    const point = (row, angle) => loops[row][column(angle)];
    function normal(row, angle) {
      const index = column(angle);
      const left = loops[row][(index + divisions - 1) % divisions];
      const right = loops[row][(index + 1) % divisions];
      const front = loops[Math.max(0, row - 1)][index];
      const back = loops[Math.min(loops.length - 1, row + 1)][index];
      return normalized(cross(subtract(right, left), subtract(back, front)));
    }
    const geometry = ringSurface(loops.length, divisions, point, normal);
    if (closeBack) {
      const rim = loops.at(-1);
      const center = scaleBy(rim.reduce(add, origin), 1 / divisions);
      const last = geometry.points.length;
      geometry.points.push(center);
      geometry.normals.push([0, 0, -1]);
      for (let i = 0; i < divisions; i++) {
        geometry.indices.push(last - divisions + i, last - divisions + (i + 1) % divisions, last);
      }
    }
    return attach(parent, geometry, surface);
  }

  const area2 = (a, b, c) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);

  function faces(outline) {
    const area = outline.reduce((sum, point, index) => {
      const neighbor = outline[(index + 1) % outline.length];
      return sum + point[0] * neighbor[1] - point[1] * neighbor[0];
    }, 0);
    const remaining = outline.map((_, index) => area > 0 ? index : outline.length - 1 - index);
    const perimeter = remaining.slice();
    const triangles = [];
    while (remaining.length > 2) {
      const ear = remaining.findIndex((index, offset) => {
        const previous = remaining.at(offset - 1);
        const next = remaining[(offset + 1) % remaining.length];
        const [a, b, c] = [outline[previous], outline[index], outline[next]];
        if (area2(a, b, c) <= .000000001) return false;
        return !remaining.some((other) => {
          if (other === previous || other === index || other === next) return false;
          const point = outline[other];
          return area2(a, b, point) >= 0 && area2(b, c, point) >= 0 && area2(c, a, point) >= 0;
        });
      });
      if (ear < 0) break;
      triangles.push([remaining.at(ear - 1), remaining[ear], remaining[(ear + 1) % remaining.length]]);
      remaining.splice(ear, 1);
    }
    return { triangles, perimeter };
  }

  function facet(mesh, a, b, c) {
    const normal = normalized(cross(subtract(b, a), subtract(c, a)));
    if (!Math.hypot(...normal)) return;
    const index = mesh.points.length;
    mesh.points.push(a, b, c);
    mesh.normals.push(normal, normal, normal);
    mesh.indices.push(index, index + 1, index + 2);
  }

  function panel(parent, outline, surface, depth = .014) {
    const mesh = { points: [], normals: [], indices: [] };
    const back = outline.map(([x, y, z]) => [x, y, z - depth]);
    const { triangles, perimeter } = faces(outline);
    for (const [a, b, c] of triangles) {
      facet(mesh, outline[a], outline[b], outline[c]);
      facet(mesh, back[c], back[b], back[a]);
    }
    for (let i = 0; i < perimeter.length; i++) {
      const a = perimeter[i];
      const b = perimeter[(i + 1) % perimeter.length];
      facet(mesh, outline[b], outline[a], back[a]);
      facet(mesh, outline[b], back[a], back[b]);
    }
    return attach(parent, mesh, surface);
  }

  // Open, curved surfaces attached to a face or scalp. Columns run along the
  // surface and rows run upward; shared normals keep painted bands continuous.
  function patch(parent, rows, surface) {
    const columns = rows[0].length;
    const mesh = { points: rows.flat(), normals: [], indices: [] };
    for (let r = 0; r < rows.length; r++) {
      for (let c = 0; c < columns; c++) {
        const across = subtract(rows[r][Math.min(c + 1, columns - 1)], rows[r][Math.max(c - 1, 0)]);
        const above = rows[Math.min(r + 1, rows.length - 1)], below = rows[Math.max(r - 1, 0)];
        let along = subtract(above[c], below[c]);
        // At an eyelid tip the two rows intentionally meet. The nearest open
        // column supplies the tangent that the continuous surface approaches.
        for (let radius = 1; radius < columns && dot(along,along) < 1e-18; radius++) {
          const left = Math.max(0,c-radius), right = Math.min(columns-1,c+radius);
          along = add(subtract(above[left], below[left]), subtract(above[right], below[right]));
        }
        mesh.normals.push(normalized(cross(across, along)));
        if (r + 1 < rows.length && c + 1 < columns) {
          const i = r * columns + c;
          mesh.indices.push(i, i + 1, i + columns, i + 1, i + columns + 1, i + columns);
        }
      }
    }
    return attach(parent, mesh, surface);
  }

  function box(parent, position, sides, surface) {
    const geometry = cached('box', () => {
      const mesh = { points: [], normals: [], indices: [] };
      for (const direction of [...identity, ...identity.map((axis) => scaleBy(axis, -1))]) {
        const up = Math.abs(direction[1]) ? [0, 0, -1] : [0, 1, 0];
        const right = cross(up, direction);
        const center = scaleBy(direction, .5);
        const corners = [[-.5, -.5], [.5, -.5], [.5, .5], [-.5, .5]]
          .map(([x, y]) => add(center, add(scaleBy(right, x), scaleBy(up, y))));
        facet(mesh, corners[0], corners[1], corners[2]);
        facet(mesh, corners[0], corners[2], corners[3]);
      }
      return mesh;
    });
    return attach(parent, geometry, surface, position, origin, sides);
  }

  const studio = { group, material, color, mix, lighten, darken, ellipsoid, rod, line, ring, shell, loft, panel, patch, box };

  const transform = ([x, y, z], basis) => [
    x * basis[0][0] + y * basis[1][0] + z * basis[2][0],
    x * basis[0][1] + y * basis[1][1] + z * basis[2][1],
    x * basis[0][2] + y * basis[1][2] + z * basis[2][2],
  ];

  function rotate([x, y, z], rotation) {
    const [sX, sY, sZ] = rotation.map(Math.sin);
    const [cX, cY, cZ] = rotation.map(Math.cos);
    const offZ = [x * cZ - y * sZ, x * sZ + y * cZ, z];
    const offX = [offZ[0], offZ[1] * cX - offZ[2] * sX, offZ[1] * sX + offZ[2] * cX];
    return [offX[0] * cY + offX[2] * sY, offX[1], -offX[0] * sY + offX[2] * cY];
  }

  function collect(node, records, parentBasis = identity, parentPosition = origin, parentFull = false) {
    const position = add(transform(node.position, parentBasis), parentPosition);
    const basis = (node.basis || identity).map((axis, index) => transform(
      rotate(scaleBy(axis, node.scale[index]), node.rotation), parentBasis));
    const fullOnly = Boolean(parentFull || node.fullOnly);
    let rig;
    if(node.motion) {
      const {anchor,...bind}=node.motion;
      rig={...bind,origin:add(transform(anchor,parentBasis),parentPosition),scale:Math.hypot(...parentBasis[1])};
    }
    if (node.geometry?.indices.length) records.push({ node, position, basis, fullOnly,rig });
    for (const child of node.children) collect(child, records, basis, position, fullOnly);
  }

  function bake(records) {
    const vertices = new Float32Array(stride * records.reduce((sum, { node }) => sum + node.geometry.points.length, 0));
    const indices = new Uint32Array(records.reduce((sum, { node }) => sum + node.geometry.indices.length, 0));
    let vertexOffset = 0;
    let indexOffset = 0;
    const motion=new Float32Array(vertices.length/stride*6);
    for (const { node, position, basis, rig } of records) {
      const { points, normals, indices: elements } = node.geometry;
      const [x, y, z] = basis;
      const normalBasis = [cross(y, z), cross(z, x), cross(x, y)];
      const mirrored = dot(x, normalBasis[0]) < 0;
      const sign = mirrored ? -1 : 1;
      const { rgb, finish, inked } = node.surface;
      const finishCode = { metal: 1, gem: 2, unlit: 3 }[finish] ?? 0;
      for (let i = 0; i < points.length; i++) {
        let point = points[i];
        let normal = normals[i];
        if (node.radii) {
          const [heel, tip, length] = node.radii;
          const radius = heel + (tip - heel) * (point[1] + .5);
          point = [point[0] * radius, point[1] * length, point[2] * radius];
          if (!normal[1]) normal = normalized([normal[0], (heel - tip) / length, normal[2]]);
        } else if (node.torus) {
          const [radius, thickness] = node.torus;
          const angle = (i % 16) * tau / 16;
          point = [radius * Math.sin(angle) + point[0] * thickness, point[1] * thickness,
            radius * Math.cos(angle) + point[2] * thickness];
        }
        const at = (vertexOffset + i) * stride;
        vertices.set(add(transform(point, basis), position), at);
        vertices.set(scaleBy(normalized(transform(normal, normalBasis)), sign), at + 3);
        vertices.set(rgb, at + 6);
        vertices[at + 9] = finishCode;
        vertices[at + 10] = Number(inked);
        if(rig) {
          const q=(vertexOffset+i)*6,dx=vertices[at]-rig.origin[0];
          motion[q]=rig.kind*rig.side;
          motion[q+1]=dx*rig.side/(rig.scale*rig.width);
          motion[q+2]=vertices[at+1]-rig.origin[1]-dx*rig.slope;
          motion[q+3]=rig.scale;
          motion[q+4]=Math.max(-1.3,Math.min(1.3,rig.depth*.58));
          motion[q+5]=rig.width;
        }
      }
      for (let i = 0; i < elements.length; i += 3) {
        indices[indexOffset++] = vertexOffset + elements[i];
        indices[indexOffset++] = vertexOffset + elements[i + (mirrored ? 2 : 1)];
        indices[indexOffset++] = vertexOffset + elements[i + (mirrored ? 1 : 2)];
      }
      vertexOffset += points.length;
    }
    return { vertices, indices, motion };
  }

  function framingExtent(vertices, center, pitch, footInFrame, headFloor) {
    let radius = 0;
    let vertical = 0;
    for (let i = 0; i < vertices.length; i += stride) {
      const y = vertices[i + 1];
      if (!footInFrame && y < headFloor) continue;
      const distance = Math.hypot(vertices[i], vertices[i + 2]);
      radius = Math.max(radius, distance);
      const offset = (y - center) * Math.cos(pitch);
      vertical = Math.max(vertical, (footInFrame ? Math.abs(offset) : offset) + distance * Math.sin(pitch));
    }
    return { radius, vertical };
  }

  function buildModel(hero) {
    const actor = group(null);
    const frame = window.BrackenreachMeshBody.build(studio, actor, hero);
    // Centre the stand under all four hooves for equine bodies.
    const base = frame.platformDepth;
    const platform = group(actor, [0,0,-.36*base], origin, [1,1,Math.max(1,1.21*base)], true);
    rod(platform, [0, -.119, 0], [0, -.026, 0], .718, .743, material('34263f', 'matte', true), 56);
    rod(platform, [0, -.028, 0], [0, -.004, 0], .742, .723, material('685065', 'matte', true), 56);
    ring(platform, [0, -.006, 0], .648, .015, material('ae8064', 'metal'), false);
    const records = [];
    collect(actor, records);
    const portrait = bake(records.filter((record) => !record.fullOnly));
    const loadout = bake(records);
    frame.portraitExtent = framingExtent(portrait.vertices, frame.portrait_y, Math.atan(.14 / 5), false,
      frame.portrait_y - frame.portrait_size * .22);
    frame.loadoutExtent = framingExtent(loadout.vertices, frame.full_y, Math.atan(.48 / 5), true);
    return { frame, portrait: portrait.vertices, portraitIndices: portrait.indices, loadout: loadout.vertices, loadoutIndices: loadout.indices,
      portraitMotion:portrait.motion, loadoutMotion:loadout.motion };
  }

  function framing(frame, full, aspect = 1) {
    const center = frame[full ? 'full_y' : 'portrait_y'];
    const size = frame[full ? 'full_size' : 'portrait_size'];
    const extent = full ? frame.loadoutExtent : frame.portraitExtent;
    const zoom = Math.max(size, 2 * extent.radius / (.94 * aspect), 2 * extent.vertical / .94);
    return { center, zoom, pitch: Math.atan((full ? .48 : .14) / 5) };
  }

  function projectPosition(point, frame, full, turn, aspect = 1) {
    const { center, zoom, pitch } = framing(frame, full, aspect);
    const spun = rotate(point, [0, turn, 0]);
    const [x, y, z] = rotate(subtract(spun, [0, center, 0]), [pitch, 0, 0]);
    return [x * 2 / (zoom * aspect), y * 2 / zoom, -z / 4];
  }

  return { buildModel, framing, projectPosition, stride, studio };
})();
