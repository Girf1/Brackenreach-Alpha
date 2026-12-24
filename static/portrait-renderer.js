'use strict';

window.BrackenreachPortrait = (() => {
  const size = 320;
  const ink = '#282130';
  const cool = '#4b4563';
  const warm = '#ffe3b5';
  const yaw = Math.PI / 9;
  const cameraPitch = .105;
  const light = [-.54, -.48, .69];
  const outlineInk = 2.2;
  const edgeInk = 1.55;
  const detailInk = .85;
  const ages = {
    child: {drop: 13, development: 1, bodyHeight: .78},
    teen: {drop: 5, development: .39, bodyHeight: .92},
    adult: {drop: 0, development: 0, bodyHeight: 1},
    elder: {drop: 3, development: -.22, bodyHeight: 1},
  };
  const shoulderWidths = {slender: .86, balanced: 1, broad: 1.13, stout: 1.19};
  const jewelColors = {
    hazel: '#b28a52', amber: '#efae49', blue: '#79c8ea', green: '#94bc68',
    silver: '#c8d0d9', violet: '#b487e4', red: '#e57268', white: '#fff3d4',
  };
  const streaks = {crimson: '#db4c60', silver: '#cfdae0', gold: '#e8b34d', teal: '#50b4ae'};
  const lights = {
    studio: {key: warm, fill: cool, direction: light},
    amber: {key: '#ffbe6b', fill: '#9478bb', direction: [-.64, -.45, .62]},
    overcast: {key: '#c7d8e8', fill: '#788899', direction: [-.29, -.72, .63]},
  };

  // Positive depth is forward. Each paired landmark has one mirrored partner.
  const center = {
    crown: [0, -77, -8], bridge: [0, -28, 50], noseRoot: [0, -6, 54], nose: [0, 15, 65],
    noseBase: [0, 23, 48], philtrum: [0, 32, 48], lip: [0, 40, 49],
    lowerLip: [0, 46, 46], chin: [0, 64, 36], jawFloor: [0, 60, 20],
  };
  const sides = {
    forehead: [43, -61, 26], temple: [58, -33, -7],
    earHinge: [55, 13, -14], earRoot: [56, -14, -15], earLobe: [57, 27, -8],
    cheekEdge: [60, 9, -4], cheek: [47, 10, 29], lowerCheek: [35, 31, 33],
    jaw: [43, 42, 0], chinSide: [18, 60, 29],
    brow: [32, -24, 43], eye: [33, -10, 39], canthusIn: [16, -9, 49],
    canthusOut: [49, -11, 26], lidTop: [33, -20, 42], lidBottom: [34, -1, 43],
    noseSide: [10, 19, 49], mouthCorner: [20, 40, 43],
  };

  function landmarks(centerPoints, sidePoints) {
    const rig = {...centerPoints};
    for (const [name, [x, y, z]] of Object.entries(sidePoints)) {
      rig[name] = [-x, y, z];
      rig[name + 'Far'] = [x, y, z];
    }
    return rig;
  }

  const baseHead = landmarks(center, sides);

  // Full target rigs share the neutral topology. Offsets only sculpt the named regions.
  function target(midline, bilateral) {
    const offsets = landmarks(midline, bilateral);
    return Object.fromEntries(Object.entries(baseHead).map(([name, point]) => [
      name, point.map((value, axis) => value + (offsets[name]?.[axis] || 0)),
    ]));
  }

  const narrowJaw = target({lip: [0, 2, 1], lowerLip: [0, 3, 1], chin: [0, 4, 1], jawFloor: [0, 3, 0]}, {
    temple: [-1.6, 0, 0], cheekEdge: [-4, 1, 0], jaw: [-11, 1, 3], chinSide: [-5, 3, 0], lowerCheek: [-6, 1, 0],
    mouthCorner: [-2, 2, 0],
  });
  const squareJaw = target({chin: [0, 1, 2], jawFloor: [0, 2, 1]}, {
    temple: [4.2, 0, 0], jaw: [10, 3, 4], chinSide: [8, 1, 1], lowerCheek: [6, 1, 1], mouthCorner: [2, 0, 1],
    cheek: [3, 1, 0], brow: [0, 1, 2],
  });
  const softFace = target({philtrum: [0, -4, 0], lip: [0, -6, 0], lowerLip: [0, -6, 0],
    chin: [0, -10, 0], jawFloor: [0, -9, 0]}, {
    temple: [3.8, 0, 0], cheekEdge: [4, 1, 0], cheek: [4, 0, 3], lowerCheek: [5, -3, 3], jaw: [3, -6, 4],
    mouthCorner: [0, -6, 0], chinSide: [1, -10, 0], lidTop: [0, -1, 0],
  });
  const longFace = target({crown: [0, -5, 1], noseBase: [0, 3, 0], philtrum: [0, 5, 0],
    lip: [0, 7, 1], lowerLip: [0, 8, 1], chin: [0, 14, 1], jawFloor: [0, 12, 0]}, {
    forehead: [-4, -4, 0], temple: [-3, 0, 0], cheekEdge: [-5, 2, 1], cheek: [-4, 2, 1], lowerCheek: [-4, 6, 0],
    jaw: [-4, 10, 0], mouthCorner: [-1, 7, 0], chinSide: [-2, 13, 0], noseSide: [0, 3, 0],
  });
  const highCheek = target({bridge: [0, -2, 3], noseRoot: [0, 0, 3]}, {
    forehead: [5, -1, 1], temple: [1.4, 0, 0], brow: [0, -2, 1], cheek: [2, -6, 4], lowerCheek: [-3, 0, -2],
    cheekEdge: [1, -1, 1], canthusOut: [1, -2, 0],
  });
  const youngFace = target({crown: [0, -5, 0], noseRoot: [0, 3, -3], nose: [0, -1, -10], noseBase: [0, -3, -3],
    philtrum: [0, -4, 0], lip: [0, -7, -1], lowerLip: [0, -7, -2], chin: [0, -12, -3], jawFloor: [0, -10, 0]}, {
    forehead: [3, -2, 0], temple: [1.6, 0, 0], eye: [1, 1, 1], lidTop: [1, -2, 1], lidBottom: [1, 3, 0],
    canthusIn: [-1, 1, 0], canthusOut: [3, 1, 0], cheek: [3, -2, 3], cheekEdge: [1, -2, 0],
    lowerCheek: [3, -3, 1], jaw: [-2, -8, 4], noseSide: [-2, -2, -2], mouthCorner: [-3, -7, 0], chinSide: [-2, -11, 0],
  });

  const faceProfiles = {
    oval: [[narrowJaw, .19], [softFace, .12]],
    heart: [[narrowJaw, .77], [highCheek, .65]],
    square: [[squareJaw, .84]],
    angular: [[narrowJaw, .51], [highCheek, .90]],
    round: [[softFace, .83]],
    long: [[longFace, .86], [narrowJaw, .23]],
  };

  const noseProfiles = {
    aquiline: target({bridge: [0, -3, 3], noseRoot: [0, -2, 13], nose: [0, 7, 12],
      noseBase: [0, 5, 4]}, {noseSide: [-1, 2, 1]}),
    button: target({bridge: [0, 3, -3], noseRoot: [0, 4, -5], nose: [0, -6, -6],
      noseBase: [0, -5, 0]}, {noseSide: [1, -3, 1]}),
    broad: target({noseRoot: [0, 1, -2], nose: [0, 0, -2]}, {noseSide: [6, 1, 4]}),
    crooked: target({noseRoot: [-5, -1, 5], nose: [7, 2, 8], noseBase: [4, 1, 1]}, {}),
  };
  const eyeProfiles = {
    hooded: target({}, {lidTop: [0, 6, -1], lidBottom: [0, -1, 0], canthusOut: [1, 1, 0]}),
    round: target({}, {lidTop: [0, -4, 1], lidBottom: [0, 5, 1], canthusOut: [-2, 0, 0]}),
    upturned: target({}, {canthusOut: [2, -6, 0], canthusIn: [0, 2, 0], lidTop: [1, -1, 0]}),
  };

  const lineage = {
    elf: [[narrowJaw, .25], [highCheek, .28]],
    dwarf: [[squareJaw, .38], [softFace, .25]],
    halfling: [[softFace, .32]],
    gnome: [[narrowJaw, .19], [softFace, .12]],
    'half-orc': [[squareJaw, .36], [highCheek, .12]],
    dragonborn: [[squareJaw, .25], [highCheek, .20]],
    tiefling: [[highCheek, .25]],
  };

  function channels(color) {
    return [1, 3, 5].map((offset) => parseInt(color.slice(offset, offset + 2), 16));
  }

  function hex(values) {
    return `#${values.map((value) => Math.round(Math.max(0, Math.min(255, value))).toString(16).padStart(2, '0')).join('')}`;
  }

  function mix(first, second, amount) {
    const end = channels(second);
    return hex(channels(first).map((value, index) => value + (end[index] - value) * amount));
  }

  function translucent(color, alpha) {
    return `rgba(${channels(color).join(', ')}, ${alpha})`;
  }

  function temperature(color, warmth) {
    const [r, g, b] = channels(color);
    return hex([r + warmth, g - warmth * .18, b - warmth * .6]);
  }

  function skinPalette(skin, skinLight, shade) {
    const pigment = channels(skin);
    const key = channels(skinLight);
    const contrast = pigment.reduce((total, value, index) => total + Math.abs(key[index] - value), 0) / 3;
    const warmth = Math.max(4, Math.min(13, contrast * .21));
    const skinDeep = temperature(shade, -warmth * .43);
    return {
      skin, skinLight, skinDeep,
      skinFlush: temperature(mix(skin, skinLight, .12), warmth),
      skinBounce: temperature(mix(skinDeep, skin, .56), -warmth * .84),
      skinRim: temperature(mix(skin, skinLight, .55), -warmth * .72),
      skinLip: temperature(mix(skin, skinDeep, .22), warmth * 1.15),
    };
  }

  function illumination(a, b, c, direction) {
    const u = b.map((part, i) => part - a[i]);
    const v = c.map((part, i) => part - a[i]);
    const n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
    const facing = n[2] < 0 ? -1 : 1;
    return Math.max(0, facing * n.reduce((sum, part, i) => sum + part * direction[i], 0) / (Math.hypot(...n) || 1));
  }

  // Tint the reflected light relative to each paint color so deeper skin keeps its value.
  function underLight(color, illuminant, strength) {
    const rgb = channels(illuminant);
    const intensity = .213 * rgb[0] + .715 * rgb[1] + .072 * rgb[2];
    return hex(channels(color).map((component, i) => component * (1 + strength * (rgb[i] / intensity - 1))));
  }

  function palette(picture, lighting) {
    const scene = lights[lighting] || lights.studio;
    const cast = scene === lights.studio ? 0 : .78;
    const styles = getComputedStyle(picture);
    const color = (name) => styles.getPropertyValue(`--${name}`).trim();
    const material = (slot) => {
      const node = picture.querySelector(`.piece-${slot}`);
      const colors = getComputedStyle(node);
      return {look: node.dataset.look, tone: node.dataset.tone, base: colors.getPropertyValue('--gear').trim(),
        dark: underLight(colors.getPropertyValue('--gear-dark').trim(), scene.fill, cast),
        light: underLight(colors.getPropertyValue('--gear-glint').trim(), scene.key, cast)};
    };
    return {
      ...skinPalette(color('skin'), underLight(color('skin-light'), scene.key, cast),
        underLight(color('skin-shade'), scene.fill, cast)), scene,
      hair: color('hair'), hairLight: underLight(color('hair-light'), scene.key, cast),
      hairDeep: underLight(mix(color('hair'), ink, .66), scene.fill, cast),
      cloth: color('class-light'), clothDeep: color('class-dark'), accent: color('school'),
      outfit: {base: color('outfit-mid'), dark: color('outfit-dark'), light: color('outfit-light')},
      armor: material('armor'), headwear: material('head'), cloak: material('cloak'), accessory: material('accessory'),
      weapon: material('weapon'), offhand: material('offhand'), boots: material('boot'),
    };
  }

  const cameraCos = Math.cos(yaw);
  const cameraSin = Math.sin(yaw);

  function projectHead([x, y, z], drop = 0) {
    const depth = z * cameraCos - x * cameraSin;
    return [147 + x * cameraCos + z * cameraSin, 127 + drop + y - depth * cameraPitch];
  }

  const neutralCrown = projectHead(baseHead.crown);
  const neutralTempleSpan = projectHead(baseHead.templeFar)[0] - projectHead(baseHead.temple)[0];

  function figure(visual, age) {
    const morphs = [...(faceProfiles[visual.face] || faceProfiles.oval), ...(lineage[visual.race] || []),
      [youngFace, age.development]];
    if (noseProfiles[visual.nose_shape]) morphs.push([noseProfiles[visual.nose_shape], 1]);
    if (eyeProfiles[visual.eye_shape]) morphs.push([eyeProfiles[visual.eye_shape], 1]);
    const model = Object.fromEntries(Object.entries(baseHead).map(([name, neutral]) => [
      name, neutral.map((value, axis) => morphs.reduce((result, [shape, weight]) =>
        result + (shape[name][axis] - value) * weight, value)),
    ]));
    const project = (point) => projectHead(point, age.drop);
    const points = Object.fromEntries(Object.entries(model).map(([name, point]) => [name, project(point)]));
    const templeFit = (points.templeFar[0] - points.temple[0]) / neutralTempleSpan;
    const snout = visual.race === 'dragonborn' ? muzzlePoints(model, project) : null;
    return {model, points, project, templeFit, snout};
  }

  function between(a, b, t) {
    return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
  }

  function offset([x, y], dx, dy) {
    return [x + dx, y + dy];
  }

  function drawing(ctx) {
    function path(data, fill, stroke, weight = 1.6) {
      const outline = new Path2D(data);
      if (fill) {
        ctx.fillStyle = fill;
        ctx.fill(outline);
      }
      if (stroke) {
        ctx.strokeStyle = stroke;
        ctx.lineWidth = weight;
        ctx.stroke(outline);
      }
      return outline;
    }
    function oval(x, y, rx, ry, fill, stroke, weight = 1.6, tilt = 0) {
      ctx.beginPath();
      ctx.ellipse(x, y, rx, ry, tilt, 0, Math.PI * 2);
      if (fill) {
        ctx.fillStyle = fill;
        ctx.fill();
      }
      if (stroke) {
        ctx.strokeStyle = stroke;
        ctx.lineWidth = weight;
        ctx.stroke();
      }
    }
    function wash(x1, y1, x2, y2, ...colors) {
      const gradient = ctx.createLinearGradient(x1, y1, x2, y2);
      colors.forEach((color, index) => gradient.addColorStop(index / (colors.length - 1), color));
      return gradient;
    }
    return {path, oval, wash};
  }

  function fitShoulders(ctx, shoulder, age) {
    ctx.translate(160, age.drop * .45);
    ctx.scale(shoulder, 1);
    ctx.translate(-160, 0);
  }

  function clothes(ctx, art, p, v, age, form) {
    const {path, oval, wash} = art;
    const {armor, cloak, accessory} = p;
    const styled = v.clothing_color && v.clothing_color !== 'auto';
    const formal = v.style === 'formal';
    const hard = armor.look === 'mail' || armor.look === 'plate';
    const garment = styled ? p.outfit : (armor.look === 'shirt' ? {base: p.cloth, dark: p.clothDeep, light: '#b8b9a0'} : armor);
    const shoulder = (shoulderWidths[v.build] || 1) * (v.race === 'dwarf' ? 1.13 : 1) * (age === ages.child ? .73 : 1);

    ctx.save();
    fitShoulders(ctx, shoulder, age);
    const torso = 'M19 321 32 278Q42 237 77 224l48-22 55 1 58 19q38 16 55 58l17 41Z';
    const coat = wash(63, 227, 251, 325, mix(garment.light, garment.base, .60), garment.base, garment.dark);
    const folds = wash(73, 242, 229, 316, mix(garment.base, garment.dark, .12), garment.dark, mix(garment.dark, cool, .51));
    path(torso, coat, ink, 2.8);
    path('M39 313q14-46 62-77-15 21-28 52l-8 32H36ZM179 219l50 7q40 12 65 57l11 37h-91q1-45-35-101Z', folds);
    path('M44 286q17-31 44-42m135-6q37 17 55 36M87 315q12-25 35-33m72-8q20 12 26 32', null,
      mix(garment.base, garment.light, .53), 1.55);
    path('M32 283q18-35 47-51l45-20', null, mix(garment.base, garment.light, .50), 1.5);
    path('M49 313q24-38 57-59m134 16q25 14 37 44', null, mix(garment.base, garment.dark, .52), 1.75);
    if (hard) {
      if (armor.look === 'mail') {
        ctx.save();
        ctx.clip(path('M38 274q33-42 75-35l7 19-30 62H39Zm174-41q35 7 64 42l17 45h-62Z',
          wash(65, 243, 244, 314, armor.dark, armor.base, armor.dark), ink, 1.55));
        for (let row = 0; row < 8; row++) {
          for (let x = 35 + (row % 2) * 4; x < 292; x += 8) {
            if (x > 120 && x < 207) continue;
            const y = 238 + row * 11;
            path(`M${x} ${y}q-1.1 5.5 2.9 6 4.5 0 4.0-5.4`, null, armor.dark, 1.65);
            path(`M${x + 1} ${y + 3}q1.5 3.5 4.3 1.8`, null, mix(armor.base, armor.light, .64), .9);
          }
        }
        ctx.restore();
      } else {
        const steel = wash(69, 228, 125, 286, armor.dark, armor.light, armor.base, armor.dark);
        const shadedSteel = wash(214, 225, 269, 281, armor.base, armor.light, armor.dark);
        path('M38 277q19-34 67-52l27 17-11 31q-22-9-57 17l-21 17Zm163-48 20-7q45 11 66 53l-18 13q-31-37-60-30Z',
          steel, ink, 2.25);
        path('M209 235q39 4 68 41l-10 5q-19-25-53-31Z', shadedSteel);
        path('M51 277q25-28 61-39l13 7m86-12q28 6 48 24M51 288q29-26 65-31m110-8q24 10 35 25', null, armor.light, 1.24);
        for (const [x, y] of [[51, 282], [110, 246], [215, 240], [270, 271]]) {
          oval(x, y, 2.5, 2.3, armor.dark, armor.light, .92);
        }
      }
    }
    if (cloak.look && cloak.look !== 'bare') {
      const soft = cloak.look === 'shawl';
      const mantle = cloak.look === 'mantle';
      path(soft ? 'M32 270q13-39 33-45l52-24 20 16-22 35-38 7-42 25Zm146-67 54 15q35 11 49 43l-40 2-41-17Z' :
        'M27 287q-2-36 28-61l63-24 19 17-23 39-33-6-51 49ZM181 204l52 14q34 9 49 46l-33-8-41-7-20-18Z',
        wash(51, 221, 219, 271, cloak.light, cloak.base, cloak.base, cloak.dark), ink, 2.4);
      path('M38 275q15-35 71-57l14-4-16 35-26-6Zm164-59q43 10 63 32l-56-10Z', mix(cloak.base, cloak.dark, .44));
      path('M38 271q22-36 79-57M210 218q38 9 56 27', null, mix(cloak.base, cloak.light, .66), 1.7);
      if (mantle) {
        path('M43 265q28-24 64-29l-6 13m117-20q25 3 43 16l7 10', null, mix(cloak.light, p.accent, .50), 2.3);
      }
    }
    ctx.restore();
    paintNeck(ctx, art, p, form, age, shoulder);
    ctx.save();
    fitShoulders(ctx, shoulder, age);
    path(formal ? 'M116 203l-25 23 20 26 17-9 31 41-12-43ZM185 202l22 14-6 31-16-6-26 43 13-42Z' : 'M114 211q37 23 49 39l25-39 14 12-37 47q-30-24-56-37Z', garment.base, garment.dark, 2);
    path(formal ? 'M116 209l-17 17 15 21 13-10 19 29M191 209l9 10-4 19-13-4-17 30' : 'M115 221q32 19 48 37l30-36', null, garment.light, 1.6);
    path('M157 271l7 49M113 266l-14 30M210 263l15 33', null, garment.dark, 2);
    if (armor.look === 'leather' || v.style === 'workwear') {
      ctx.setLineDash([1.8, 2.5]);
      path('M44 292q22-39 58-51m120-2q24 11 47 34m-152-20q22 12 36 27l5 35', null, garment.light, 1.08);
      ctx.setLineDash([]);
    }
    if (v.style === 'workwear') {
      path('M79 279l37-7 3 29-34 8Z', garment.dark, garment.light, 1.4);
      path('M91 288l19-4m-17 10 17-4', null, garment.light, 1);
    }
    if (v.style === 'street') path('M112 216q15 28 30 45m50-45q-4 28-20 50', null, garment.light, 2);
    if (v.style === 'woodland') {
      path('M132 223q-36 5-53 37 38-7 66-16l17 14-21 30q46-24 62-61-16 13-39 19Z', garment.dark, garment.light, 1.5);
      path('M86 255q30-18 48-21m18 45q23-13 39-36', null, garment.light, 1.4);
    }
    if (accessory.look === 'amulet') {
      path('M115 220q28 27 53 47l24-45', null, accessory.light, 1.6);
      path('m166 262 9 7-5 14-11-7Z', accessory.base, accessory.light, 1.6);
    }
    if (accessory.look === 'brooch' || cloak.look === 'mantle') {
      oval(111, 248, 7, 8, accessory.look === 'brooch' ? accessory.base : p.accent, ink, 2, -.3);
      path('m107 246 4-4 4 5-4 6Z', warm);
    }
    ctx.restore();
  }

  function horns(ctx, {path, wash}, p, v) {
    const horned = v.race === 'tiefling' || v.race === 'dragonborn';
    if (horned) {
      const talon = v.race === 'dragonborn';
      const hornLight = mix(p.skinLight, '#bda685', .44);
      const horns = talon ?
        'M96 89Q81 65 79 26q15 19 33 25 15 13 21 26l54-3q19-15 28-44 12 20 3 47l-11 17Z' :
        'M103 99Q78 81 67 55 59 34 70 14q-2 23 14 37 16 12 40 23ZM190 92q12-29 20-41 8-17 3-34 20 20 14 43-3 14-13 29Z';
      ctx.save();
      ctx.clip(path(horns, wash(80, 31, 131, 93, hornLight, p.skin, p.skinDeep), ink, 2.55));
      path('M74 26q-4 35 27 52l17 10M215 27q13 21-9 50', null, p.skinLight, 2.2);
      path('M69 49q10-2 18-9m-13 22q15-3 24-9m-16 19q16-3 27-11m-16 22q15-2 23-8m90-10 16 2m-12-12 16 3m-12-14 14 3', null, p.skinDeep, 2.05);
      path('M72 47q11-3 15-8m-9 23q14-4 19-9m-10 21q13-3 21-11m99 4 13 2', null, hornLight, .9);
      ctx.restore();
      path(horns, null, ink, 2.15);
    }

  }

  function rearHair(ctx, {path, oval, wash}, p, v) {
    if (['long', 'braids', 'bob', 'locs', 'curly', 'bun'].includes(v.hair) && v.race !== 'dragonborn') {
      const cascade = v.hair === 'long' || v.hair === 'braids';
      const backHair = v.hair === 'bob' ?
        'M74 132Q61 112 71 79 87 42 143 43q54-7 82 30 17 26 3 57 5 29 19 55-17 18-37 22l-12-17q-42-18-88-3l-12 14q-23 0-39-13 13-28 15-56Z' :
        cascade ? 'M79 132q-12-51 24-76 33-23 83-5 53 18 48 89l15 100-34-5q-22 -20 -26 -63 -42 -14 -74 2-9 47-36 60-7-45 0-102Z' :
          'M76 143q-19-32 3-68 25-41 81-30 54 2 68 39l10 45-26 34-104 9Z';
      if (v.hair === 'bun') {
        oval(111, 43, 27, 20, wash(92, 31, 128, 59, p.hairLight, p.hair, p.hairDeep), ink, 2.3, -.32);
        path('M89 48q8-22 32-23m-18 29q3-23 26-23m-19 20q8-18 23-16', null, mix(p.hairLight, p.hair, .48), 1.2);
      }
      path(backHair, wash(78, 88, 208, 211, p.hair, p.hairDeep), ink, 2.55);
      if (cascade) {
        path('M85 133q-11 34-11 75 9-16 15-46m124-27q-4 56 20 87', null, mix(p.hairLight, p.hairDeep, .65), 1.7);
      }
    }
  }

  function contourHandle(previous, point, next, dy) {
    const incoming = (point[0] - previous[0]) / (point[1] - previous[1]);
    const outgoing = (next[0] - point[0]) / (next[1] - point[1]);
    // At a turn, keep the shared tangent vertical. Otherwise neither segment can overshoot its edge.
    const slope = incoming * outgoing > 0 ? Math.sign(incoming) * Math.min(Math.abs(incoming), Math.abs(outgoing)) : 0;
    return offset(point, dy * slope, dy);
  }

  function sideOfFace(f, suffix) {
    const temple = f['temple' + suffix];
    const cheek = f['cheekEdge' + suffix];
    const jaw = f['jaw' + suffix];
    const chinSide = f['chinSide' + suffix];
    const upper = (cheek[1] - temple[1]) / 3;
    const lower = (jaw[1] - cheek[1]) / 3;
    return {
      temple, cheek, jaw,
      templeDown: between(temple, cheek, 1 / 3),
      cheekUp: contourHandle(temple, cheek, jaw, -upper),
      cheekDown: contourHandle(temple, cheek, jaw, lower),
      jawUp: contourHandle(cheek, jaw, chinSide, -lower),
    };
  }

  function faceOutline(f, near, far) {
    return `M${f.crown}Q${offset(f.foreheadFar, 10, -21)} ${f.templeFar}
      C${far.templeDown} ${far.cheekUp} ${far.cheek}C${far.cheekDown} ${far.jawUp} ${far.jaw}
      C${f.chinSideFar} ${offset(f.chin, 10, 3)} ${f.chin}
      C${offset(f.chin, -11, 1)} ${f.chinSide} ${f.jaw}
      C${near.jawUp} ${near.cheekDown} ${near.cheek}C${near.cheekUp} ${near.templeDown} ${near.temple}
      Q${offset(f.forehead, -16, -13)} ${f.crown}Z`;
  }

  function facePlanes({path, wash}, p, {model, points: f}, near, far) {
    const upperKey = illumination(model.forehead, model.brow, model.bridge, p.scene.direction);
    const cheekKey = illumination(model.eye, model.cheek, model.noseSide, p.scene.direction);
    const lightSkin = mix(p.skin, p.skinLight, .47 + upperKey * .25);
    const cheekLight = mix(p.skinFlush, p.skinLight, .12 + cheekKey * .24);
    const nearTurn = mix(p.skin, p.skinDeep, .37);

    path(`M${f.crown}Q${offset(f.forehead, -17, -17)} ${f.temple}
      C${near.templeDown} ${near.cheekUp} ${near.cheek}C${near.cheekDown} ${near.jawUp} ${near.jaw}
      Q${f.chinSide} ${f.chin}Q${offset(f.lowerCheek, 3, 20)} ${f.lowerCheek}
      Q${offset(f.cheek, -9, 9)} ${offset(f.cheek, -12, -3)}
      Q${offset(f.brow, -20, 5)} ${f.brow}Q${offset(f.forehead, 28, -10)} ${f.crown}Z`,
      wash(...f.forehead, ...f.jaw, nearTurn, p.skin, nearTurn, p.skinBounce));
    path(`M${f.forehead}Q${offset(f.crown, 4, -4)} ${f.foreheadFar}
      Q${offset(f.browFar, 8, -14)} ${f.bridge}
      Q${offset(f.brow, -6, -8)} ${offset(f.temple, 12, 2)}
      Q${offset(f.forehead, -9, -2)} ${f.forehead}Z`,
      wash(...f.forehead, ...f.browFar, lightSkin, mix(lightSkin, p.skin, .47), p.skin));
    path(`M${offset(f.canthusOut, -3, 8)}Q${offset(f.eye, -3, 9)} ${offset(f.canthusIn, -6, 13)}
      Q${offset(f.noseSide, -1, 0)} ${offset(f.noseSide, -6, 9)}
      Q${offset(f.mouthCorner, -4, 8)} ${f.lowerCheek}
      Q${offset(f.cheek, -14, 12)} ${offset(f.canthusOut, -3, 8)}Z`,
      translucent(cheekLight, .56));
    // A broad stroke turns over the cheekbone, with a smaller broken edge beside it.
    const cheekRidge = between(f.cheek, f.canthusIn, .58);
    path(`M${offset(f.cheek, -8, 0)}Q${offset(cheekRidge, -3, -1)} ${cheekRidge}
      L${offset(cheekRidge, -4, 4)}Q${offset(f.cheek, -1, 6)} ${offset(f.cheek, -10, 6)}Z
      M${offset(f.cheek, -8, 8)}l11-3-4 3-9 3Z`, translucent(lightSkin, .41));
    path(`M${offset(f.noseSide, -2, 5)}Q${offset(f.mouthCorner, -3, -6)} ${offset(f.mouthCorner, -5, 4)}
      Q${offset(f.lowerCheek, 8, 1)} ${offset(f.noseSide, -2, 5)}Z`, translucent(p.skinDeep, .23));
    path(`M${f.foreheadFar}Q${offset(f.templeFar, 19, -19)} ${f.templeFar}
      C${far.templeDown} ${far.cheekUp} ${far.cheek}C${far.cheekDown} ${far.jawUp} ${far.jaw}
      Q${offset(f.chinSideFar, 14, 7)} ${f.chin}
      Q${offset(f.lowerLip, 13, 10)} ${f.lowerCheekFar}
      Q${offset(f.cheekFar, 2, -1)} ${f.canthusOutFar}
      Q${offset(f.browFar, 2, -13)} ${f.foreheadFar}Z`,
      wash(...f.foreheadFar, ...f.jawFar, p.skin, mix(p.skin, p.skinDeep, .44), p.skinBounce));
    path(`M${f.jaw}Q${f.chinSide} ${f.jawFloor}Q${f.chinSideFar} ${f.jawFar}
      Q${offset(f.chinSideFar, 13, 10)} ${f.chin}Q${offset(f.chinSide, -8, 7)} ${f.jaw}Z`,
      translucent(p.skinBounce, .81));

    path(`M${offset(f.temple, 4, 1)}Q${offset(f.forehead, -13, -2)} ${offset(f.forehead, 5, -7)}`,
      null, mix(cheekLight, p.skinRim, .5), detailInk);
    path(`M${offset(near.cheek, 2, 1)}C${offset(near.cheekDown, 2, 1)} ${offset(near.jawUp, 2, 1)} ${offset(near.jaw, 2, 1)}
      Q${offset(f.chinSide, -1, -4)} ${offset(f.chin, -11, -2)}`,
      null, wash(...near.cheek, ...f.chin, translucent(p.skinRim, .09),
        translucent(p.skinRim, .73), translucent(p.skinRim, 0)), detailInk + .15);
  }

  // Ends stay tied to the socket. Expressions lift one peak independently of headgear.
  const browProfiles = {
    natural: {inside: -7, outside: -6, peak: -2, weight: 3.7},
    straight: {inside: -8, outside: -8, peak: 5, weight: 5.0},
    arched: {inside: -6, outside: -6, peak: -10, weight: 3.8},
    skeptical: {inside: -6, outside: -7, peak: -4, weight: 4.5},
  };

  function eye(ctx, {path, oval, wash}, p, v, age, f, near) {
    const suffix = near ? '' : 'Far';
    const iris = v.eyes === 'mismatched' ? (near ? jewelColors.amber : jewelColors.blue) : jewelColors[v.eyes] || jewelColors.hazel;
    const x = f['eye' + suffix][0];
    const y = f['eye' + suffix][1];
    const left = f[(near ? 'canthusOut' : 'canthusIn') + suffix];
    const right = f[(near ? 'canthusIn' : 'canthusOut') + suffix];
    const lidTop = f['lidTop' + suffix];
    const lidBottom = f['lidBottom' + suffix];
    const brow = f['brow' + suffix];
    const span = (right[0] - left[0]) / 2;
    const rise = y - lidTop[1];
    const upper = `M${left}C${between(left, lidTop, .75)} ${between(right, lidTop, .94)} ${right}`;

    // The brow, lid and iris share the same projected eye socket.
    path(`M${offset(left, -3, -2)}Q${offset(brow, -4, -5)} ${offset(right, 4, -4)}
      Q${offset(lidBottom, 3, 6)} ${offset(left, -3, -2)}Z`,
      wash(...brow, ...lidBottom, mix(p.skin, p.skinDeep, .63), mix(p.skin, p.skinDeep, .28), p.skin));
    const profile = browProfiles[v.brow_shape] || browProfiles.natural;
    const lift = v.brow_shape === 'skeptical' ? (near ? -7 : 3) : 0;
    const outer = offset(near ? left : right, near ? -3 : 2, profile.outside + lift);
    const inner = offset(near ? right : left, near ? 1 : -1, profile.inside + lift * .34);
    const peak = offset(between(brow, outer, .30), 0, profile.peak + lift);
    const underside = offset(peak, 0, profile.weight);
    path(`M${outer}Q${between(outer, peak, .7)} ${peak}
      Q${between(peak, inner, .46)} ${inner}l0 ${profile.weight}
      Q${between(underside, inner, .32)} ${underside}Q${between(outer, underside, .3)} ${outer}Z`,
      mix(p.hair, p.skinDeep, .44));
    const eyeShape = path(`${upper}Q${lidBottom} ${left}Z`,
      wash(x, y - 6, x, y + 7, '#b49e90', '#eddfc9'));
    ctx.save();
    ctx.clip(eyeShape);
    const pupilX = x + span * .13;
    const pupilY = y - 1;
    const irisWidth = Math.min(6.6, span * .4);
    const irisHeight = Math.max(5.6, rise * .65);
    oval(pupilX, pupilY, irisWidth, irisHeight, mix(iris, ink, .45));
    oval(pupilX, pupilY + .6, irisWidth * .85, irisHeight * .82, wash(pupilX, pupilY - 5, pupilX, pupilY + 5,
      mix(iris, ink, .4), iris, mix(iris, warm, .42)));
    oval(pupilX, pupilY - .3, irisWidth * (v.race === 'dragonborn' ? .31 : .53), irisHeight * .71, ink);
    oval(pupilX - 1.65, pupilY - 2.1, near ? 1.55 : 1.18, near ? 1.2 : .9, '#fff6df');
    ctx.restore();

    path(upper, null, mix(p.skinDeep, ink, .7), near ? edgeInk + .31 : edgeInk);
    if (v.eye_shape === 'hooded') {
      path(`M${offset(left, 0, -1)}Q${offset(lidTop, 0, -7)} ${offset(right, 0, -2)}
        Q${offset(lidTop, 0, -2)} ${offset(left, 0, -1)}Z`, translucent(p.skinDeep, .77));
    }
    path(`M${between(left, lidBottom, .38)}Q${offset(lidBottom, 0, 2)} ${between(right, lidBottom, .33)}`,
      null, mix(p.skin, p.skinDeep, .46), detailInk);
    if (age === ages.elder) {
      path(`M${offset(left, -3, 2)}q1 3 6 5M${offset(lidBottom, -6, 4)}q5 3 12 1`,
        null, mix(p.skinDeep, p.skin, .41), detailInk);
    }
  }

  function noseAndMouth(ctx, {path, oval, wash}, p, v, f) {
    const [nx, ny] = f.nose;
    const [bx, by] = f.bridge;
    const seam = mix(p.skinDeep, ink, .36);
    const upperLip = mix(p.skinDeep, p.skinLip, .68);
    const lowerLip = mix(p.skin, p.skinLip, .52);
    const lipJoin = `M${f.mouthCorner}Q${offset(f.lip, 1, 5)} ${f.mouthCornerFar}`;

    const nosePlane = path(`M${offset(f.bridge, -2, 6)}Q${offset(f.noseRoot, 7, 1)} ${offset(f.nose, 4, -2)}
      Q${offset(f.noseSideFar, 6, -2)} ${f.noseSideFar}
      Q${offset(f.noseBase, 5, 2)} ${f.noseBase}
      Q${offset(f.noseSide, 1, 2)} ${f.noseSide}
      Q${offset(f.noseRoot, -9, 10)} ${offset(f.bridge, -2, 6)}Z`,
      wash(bx - 3, by, nx + 4, ny + 9, p.skin, mix(p.skin, p.skinDeep, .22), p.skinBounce));
    ctx.save();
    ctx.clip(nosePlane);
    path(`M${offset(f.bridge, -3, 8)}Q${offset(f.noseRoot, -5, 3)} ${offset(f.nose, -4, -4)}
      Q${offset(f.nose, -4, -1)} ${offset(f.noseSide, -1, -2)}
      Q${offset(f.noseRoot, -9, 3)} ${offset(f.bridge, -3, 8)}Z`,
      translucent(mix(p.skinFlush, p.skinLight, .52), .83));
    path(`M${offset(f.bridge, 1, 10)}Q${offset(f.noseRoot, 4, 0)} ${offset(f.nose, 1, -2)}
      L${offset(f.nose, 4, 1)}Q${offset(f.noseRoot, 8, 3)} ${offset(f.bridge, 1, 10)}Z`, translucent(p.skinDeep, .34));
    oval(nx - 3.6, ny - 3, 2.8, 1.16, mix(p.skinFlush, p.skinLight, .66), null, 1, -.21);
    ctx.restore();
    path(`M${offset(f.noseSide, -2, 1)}q3 3 6 0M${offset(f.noseBase, 2, -1)}Q${offset(f.noseSideFar, -3, -1)} ${offset(f.noseSideFar, 1, 1)}`,
      null, mix(seam, p.skin, .28), detailInk + .31);
    path(`M${offset(f.philtrum, 0, -1)}l-1 2`, null, mix(p.skin, p.skinDeep, .43), detailInk);

    path(`M${f.mouthCorner}Q${offset(f.lip, -7, -6)} ${offset(f.lip, -3, -3)}
      Q${offset(f.lip, 1, -6)} ${offset(f.lip, 6, -3)}Q${offset(f.mouthCornerFar, -5, -3)} ${f.mouthCornerFar}
      Q${offset(f.lip, 1, 5)} ${f.mouthCorner}Z`, upperLip);
    path(`${lipJoin}Q${offset(f.lowerLip, 2, 4)} ${f.mouthCorner}Z`,
      wash(...f.lip, ...f.lowerLip, lowerLip, mix(lowerLip, p.skinLight, .3), p.skin));
    path(lipJoin, null, seam, edgeInk - .13);
    path(`M${offset(f.lowerLip, -6, 4)}q6 2 12-1`, null, mix(p.skin, p.skinDeep, .43), detailInk);
    path(`M${offset(f.lowerLip, -3, .25)}q4 1 8-.4`, null, mix(lowerLip, p.skinLight, .38), detailInk);
    if (v.race === 'half-orc') {
      path(`M${offset(f.mouthCorner, -1, 2)}q-5-5-4-13 3 7 9 12Z
        M${offset(f.mouthCornerFar, -6, 1)}q5-3 7-11 2 6-2 11Z`, '#eedfb0', p.skinDeep, detailInk);
    }
  }

  function muzzlePoints(model, project) {
    const [nx, ny, nz] = model.nose;
    return {
      ridge: project([nx + 12, ny - 10, nz + 27]),
      tip: project([nx + 29, ny + 6, nz + 72]),
      mouthTip: project([nx + 30, ny + 20, nz + 62]),
      chinTip: project([nx + 19, ny + 31, nz + 43]),
      nostril: project([nx + 18, ny + 4, nz + 69]),
    };
  }

  function muzzle(ctx, {path, oval, wash}, p, {points: f, snout}) {
    const {ridge, tip, mouthTip, chinTip, nostril} = snout;
    const border = `M${offset(f.cheek, -2, 11)}Q${offset(f.noseSide, -6, -10)} ${ridge}
      Q${offset(tip, -6, -14)} ${tip}Q${offset(tip, 4, 7)} ${mouthTip}
      Q${offset(chinTip, 17, 3)} ${chinTip}Q${f.chinSideFar} ${f.chin}
      Q${offset(f.jaw, 12, 1)} ${offset(f.cheek, -2, 11)}Z`;
    for (const [sx, sy] of [offset(f.cheek, -6, -5), offset(f.cheekFar, -1, -7)]) {
      path(`M${sx} ${sy}l4-3 5 2-3 4-4 1Z`, p.skinBounce, p.skinRim, detailInk - .2);
    }
    const surface = path(border, wash(...ridge, ...f.chin,
      mix(p.skinFlush, p.skinLight, .58), p.skin, p.skinBounce, p.skinDeep));
    ctx.save();
    ctx.clip(surface);
    path(`M${f.lowerCheek}Q${offset(f.lip, 3, -3)} ${mouthTip}Q${offset(chinTip, 15, 4)} ${chinTip}
      Q${f.chinSideFar} ${f.chin}Q${offset(f.lowerCheek, -4, 16)} ${f.lowerCheek}Z`, mix(p.skin, p.skinDeep, .46));
    path(`M${f.lowerCheek}Q${offset(f.lip, 3, -3)} ${mouthTip}`, null, mix(p.skinDeep, ink, .55), edgeInk);
    oval(nostril[0], nostril[1], 4.1, 2, p.skinDeep, null, 1, -.22);
    for (const [sx, sy] of [offset(f.cheek, 4, 1), offset(f.cheek, 13, 8), offset(f.cheekFar, -3, 2)]) {
      path(`M${sx} ${sy}l4-3 5 2-3 4-4 1Z`, mix(p.skin, p.skinDeep, .54), mix(p.skin, p.skinLight, .44), detailInk - .14);
    }
    path(`M${offset(ridge, 5, -1)}Q${offset(tip, -14, -11)} ${offset(tip, -5, -4)}
      M${offset(f.chin, 3, -6)}Q${offset(chinTip, -8, -2)} ${offset(chinTip, -2, -2)}`,
      null, mix(p.skinRim, p.skinLight, .42), edgeInk - .4);
    ctx.restore();
    path(border, null, mix(p.skinDeep, ink, .66), outlineInk);
  }

  const earShapes = {
    elf: [38, -13], gnome: [28, -9], tiefling: [24, -7], 'half-orc': [16, -3], dragonborn: [24, -8],
  };

  function paintEar({path, oval, wash}, p, v, form, near) {
    const suffix = near ? '' : 'Far';
    const root = form.points['earRoot' + suffix];
    const hinge = form.points['earHinge' + suffix];
    const lobe = form.points['earLobe' + suffix];
    const [x, y, z] = form.model['earHinge' + suffix];
    const [extension, lift] = earShapes[v.race] || [15, 0];
    const direction = near ? -1 : 1;
    const tip = form.project([x + direction * extension, y - 16 + lift, z - 2]);
    const top = offset(between(root, tip, .56), 0, -8);
    const outer = earShapes[v.race] ?
      `M${root}Q${between(root, tip, .42)} ${tip}Q${offset(tip, direction * -3, 25)} ${lobe}Q${hinge} ${root}Z` :
      `M${root}Q${top} ${tip}Q${offset(tip, direction * 4, 14)} ${lobe}Q${hinge} ${root}Z`;
    path(outer, wash(...tip, ...lobe, mix(p.skin, p.skinLight, near ? .62 : .23), p.skin, p.skinDeep),
      mix(p.skinDeep, ink, .64), near ? edgeInk + .3 : edgeInk);
    path(`M${offset(tip, direction * -3, 6)}Q${offset(hinge, direction * 4, -6)} ${offset(lobe, direction * 2, -5)}
      Q${offset(tip, direction * -2, 10)} ${offset(tip, direction * -3, 6)}Z`,
      mix(p.skin, p.skinDeep, .66));
    path(`M${offset(tip, direction * -4, 1)}Q${offset(top, 0, 1)} ${offset(root, direction, 3)}`,
      null, mix(p.skin, p.skinLight, .54), detailInk);
    if (v.adornment === 'earrings' && near) {
      const [lx, ly] = offset(lobe, -3.4, .75);
      oval(lx, ly + 5, 3.25, 6.3, null, '#e9bd73', edgeInk, -.13);
      path(`M${lx - 1} ${ly + 10}l4 4-2 6-4-4Z`, p.accent, ink, detailInk);
    }
  }

  function face(ctx, art, p, v, form, age, cover) {
    const {path, oval, wash} = art;
    const f = form.points;
    paintEar(art, p, v, form, false);
    paintEar(art, p, v, form, true);
    const near = sideOfFace(f, '');
    const far = sideOfFace(f, 'Far');
    const border = faceOutline(f, near, far);
    const outline = path(border, wash(...f.forehead, ...f.jawFar, mix(p.skin, p.skinLight, .32),
      p.skin, mix(p.skin, p.skinDeep, .39)));
    ctx.save();
    ctx.clip(outline);
    facePlanes(art, p, form, near, far);
    if (cover.shadow !== undefined) {
      const cast = mix(p.skin, p.skinDeep, .60);
      path(`M0 0H320L320 ${cover.shadow + 8}Q${offset(f.bridge, 7, 17)} 0 ${cover.shadow + 11}Z`,
        wash(0, cover.shadow - 7, 0, cover.shadow + 16,
          translucent(cast, .7), translucent(cast, .24), translucent(cast, 0)));
    }
    eye(ctx, art, p, v, age, f, true);
    eye(ctx, art, p, v, age, f, false);
    if (!form.snout) noseAndMouth(ctx, art, p, v, f);

    if (v.face_detail === 'freckles') {
      for (const [x, y] of [f.cheek, f.cheekFar]) {
        for (const [dx, dy, r] of [[-7, -1, 1.55], [-2, 2, 1.1], [4, -1, 1.1], [9, -3, 1.35], [12, -5, .9]]) {
          oval(x + dx, y + dy, r, r * .79, mix(p.skinDeep, p.skin, .21));
        }
      }
    }
    if (v.face_detail === 'scar' || v.face_detail === 'crackle') {
      const trace = `M${offset(f.cheek, -8, -10)}l11 7-2 10 12 10${v.face_detail === 'crackle' ? 'm-12-10-8 3-4 8m12-11 10-4 4-6' : ''}`;
      path(trace, null, mix(p.skin, p.skinDeep, .65), edgeInk + .55);
      path(trace, null, v.face_detail === 'scar' ? p.skinLight : p.accent, detailInk);
    }
    if (v.adornment === 'face-paint') {
      for (const [x, y] of [f.cheek, f.cheekFar]) {
        path(`M${x - 5} ${y + 1}l23-4-4 5-18 3Zm4 9 17-3-3 5-13 2Z`, p.accent);
        path(`M${x - 5} ${y + 1}l23-4m-19 13 15-3`, null, mix(p.accent, warm, .43), detailInk - .12);
      }
    }
    if (age === ages.elder) {
      const crease = mix(p.skin, p.skinDeep, .67);
      for (const [suffix, side] of [['', -1], ['Far', 1]]) {
        const ala = f['noseSide' + suffix];
        const corner = f['mouthCorner' + suffix];
        const lower = f['lowerCheek' + suffix];
        path(`M${offset(ala, side * 4, 3)}Q${offset(corner, side * 7, -8)} ${offset(corner, side * 6, 1)}
          M${offset(lower, side * 5, 0)}q${-side * 1.5} 7 ${-side * 5} 12`,
          null, crease, side < 0 ? 1.45 : .92);
      }
      path(`M${offset(f.lowerLip, -7, 8)}q8 3 16 0`, null, crease, detailInk);
    }
    ctx.restore();
    path(border, null, mix(p.skinDeep, ink, .6), outlineInk);
    if (form.snout) muzzle(ctx, art, p, form);
    if (v.race === 'dwarf') {
      const [x, y] = f.lip;
      path(`M${offset(f.cheekEdge, 3, 2)}Q${f.lowerCheek} ${offset(f.mouthCorner, -9, 0)}
        Q${offset(f.lowerLip, 1, 5)} ${offset(f.mouthCornerFar, 7, -2)}
        Q${f.lowerCheekFar} ${offset(f.cheekEdgeFar, -4, 0)}
        q3 39-29 65l-13-3-15 4-20-17q-15-18-21-46Z`,
        wash(...f.lowerCheek, ...offset(f.chin, 0, 23), p.hair, p.hairDeep, p.hair), ink, outlineInk);
      path(`M${x - 34} ${y + 6}q17 13 25 13l6 24-21-10ZM${x + 25} ${y + 7}
        q-14 12-18 17l-5 25q17-12 23-42Z`, mix(p.hair, p.hairLight, .28));
      path(`M${x - 28} ${y + 13}q6 17 14 23m-4-19q4 16 10 21m25-23q-4 17-12 25m20-31q-5 16-13 22`,
        null, mix(p.hair, p.hairLight, .63), detailInk + .36);
    }
  }

  const hairlines = {
    cropped: 'M80 108q-5-35 22-56 25-20 58-11 30 3 48 24l8 27-17-17-18 3-16-9-26 5-26-3-18 18-5 29Z',
    swept: 'M79 119q-9-51 29-69 33-22 72-10 21 3 33 23l8 24-25-21q-22 21-56 27l-32-1-14 25Z',
    long: 'M77 100q-3-41 31-52 34-19 77-6 42 11 44 49l-8 61-10 45-14 16q9-47 6-91-1-39-29-59-35 23-65 25-9 38-14 72l-24 43q11-52 6-103Z',
    braids: 'M77 99q-2-37 29-51 35-19 75-6 38 12 43 48-6 30-8 53l14 52-14 26-17-11 4-53 3-40q-2-39-30-53-28 20-64 23l-15 35 3 44-21 57-16-12 13-40 2-34Z',
    curly: 'M81 127q-16-4-13-22-12-15 3-27-4-21 15-24 7-21 26-15 16-15 34-6 21-11 35 3 23-2 26 18 22 4 20 21 16 12 6 35l-19 2q3-20-14-22-10 11-22 2-7 8-19-2-11 16-28 8-12 12-24 1-7 13-23 7Z',
    mohawk: 'M89 98 98 79 111 47 127 26l1 22 18-32 4 21 16-19 4 24 19-11-5 22 23 15 13 19-35-14-25 4-31 8-21 11-15 23Z',
    bun: 'M79 119q-9-42 19-62 28-19 71-18 37 12 49 46l-19-8q-12-18-31-21-18 31-52 34-18 2-22 23Z',
    bob: 'M77 140Q60 94 82 65 105 35 153 42q44-6 68 25 16 20 11 52l-5 34q-3 24 11 41l-37 10-20-4q18-33 22-70 5-34-22-58-20 26-61 34-10 3-13 19l-8 37-2 35q-20 7-38-10 14-19 18-47Z',
    locs: 'M76 105q-5-37 20-54 27-21 56-15 30-9 56 12 21 15 20 43-3 20-13 22-11-8-17-24-17 1-26 7-12-1-21-11-12 15-24 14-21 1-28 18-15 5-23-12Z',
    undercut: 'M75 105q-8-30 16-47 18-21 42-21 16-16 43-13 24 5 38 25l11 29q-22-17-46-14-21 23-54 24l-19 3-13 17-3 21-10-9Z',
  };

  function ropeLocks(ctx, {path, wash}, p, v) {
    for (const [x, y, tilt, length] of [[91, 76, .22, 140], [79, 104, .19, 120], [108, 86, .12, 117],
      [196, 72, -.12, 130], [209, 90, -.18, 139], [221, 103, -.21, 110]]) {
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(tilt);
      const dyed = x === (v.hair_part === 'right' ? 209 : 91) && streaks[v.hair_streak];
      const mid = dyed || p.hair;
      const lightEdge = dyed ? mix(dyed, p.scene.key, .42) : p.hairLight;
      const shadow = mix(mid, p.hairDeep, .70);
      const drop = `M-7 3q3-11 11-7c10 3 8 29 8 46q1 17-1 30
        Q11 ${length - 20} 8 ${length - 9}q-2 13-9 8-5-4-5-18
        Q-8 76-8 53-11 22-7 3Z`;
      path(drop, wash(-8, 47, 12, 48, shadow, mid, mix(mid, lightEdge, .37), mid, shadow), ink, 1.2);
      for (let i = 17; i < length - 12; i += 11) {
        const offset = i % 3;
        path(`M${-5 + offset} ${i}q3-1 7 2m-5 2q2 0 4 1`, null, mix(mid, lightEdge, .52), .85);
      }
      path(`M-3 16q-3 17-1 29m1 5q0 13 1 22m-1 7q1 12 2 17m-.9 5q.5 5 0 ${Math.max(2, length - 114)}`,
        null, mix(mid, lightEdge, .48), 1.05);
      ctx.restore();
    }
  }

  // Side names are the wearer's. Each fringe starts at the part and tapers toward a temple.
  const partRoots = {left: 178, center: 152, right: 126};
  function fringe(ctx, {path}, p, v) {
    const part = partRoots[v.hair_part];
    const streak = streaks[v.hair_streak];
    if (part === undefined && !streak) return;
    const root = part ?? 172;
    const direction = root < 152 ? 1 : -1;
    const point = (x, y) => [root + direction * x, y];
    const long = ['long', 'bob', 'braids', 'locs'].includes(v.hair);
    const textured = v.hair === 'curly' || v.hair === 'locs';
    const short = v.hair === 'cropped' || v.hair === 'mohawk';
    const end = short ? 73 : long ? 113 : 95;
    const width = short ? 33 : Math.min(64, Math.abs(root - (direction < 0 ? 89 : 207)));

    ctx.save();
    if (part !== undefined) {
      // A lifted forelock changes the hairline as well as the direction of the paint marks.
      const pointOfLock = point(width, end);
      const fold = textured ? `Q${point(19, 62)} ${point(22, 67)}q${6 * direction} 7 ${12 * direction} 0` :
        `Q${point(17, 66)} ${point(width * .66, 72)}`;
      path(`M${point(0, 50)}${fold}Q${point(width * .9, 78)} ${pointOfLock}
        Q${point(width * 1.12, 86)} ${point(width * .98, 64)}
        Q${point(width * .72, 34)} ${point(2, 47)}Z`,
        mix(p.hair, p.hairLight, .36), mix(p.hairDeep, p.hair, .28), edgeInk);
      path(`M${point(-1, 49)}Q${point(-9, 57)} ${point(-19, 65)}Q${point(-6, 60)} ${point(1, 54)}Z`,
        mix(p.hair, p.skin, .70));
      if (v.hair_part === 'center') {
        path('M153 51Q171 44 191 64q12 12 18 32 -11 -14 -26 -18 -20 -8 -30 -27Z',
          mix(p.hair, p.hairLight, .28), p.hairDeep, detailInk);
      }
    }
    if (streak) {
      // Dye follows a single lock. Clipping against the hair prevents paint crossing bare skin.
      if (part === undefined || short || textured) ctx.clip(path(hairlines[v.hair || 'cropped']));
      const stripeEnd = point(width * .95, end - 4);
      path(`M${point(2, 50)}Q${point(width * .51, 46)} ${point(width * .78, 65)}Q${point(width, 79)} ${stripeEnd}
        Q${point(width * .80, 77)} ${point(width * .58, 71)}Q${point(width * .3, 56)} ${point(2, 50)}Z`, streak);
      path(`M${point(10, 52)}Q${point(width * .58, 51)} ${point(width * .78, 71)}`, null,
        mix(streak, p.scene.key, .43), 1.4);
    }
    ctx.restore();
  }

  function frontHair(ctx, art, p, v) {
    const {path, wash} = art;
    const hair = hairlines[v.hair || 'cropped'];
    if (hair && v.race !== 'dragonborn') {
      if (v.hair === 'undercut') {
        path('M91 87q18-20 38-23l-13 47-16 26-14 2q-3-29 5-52Z', mix(p.hair, p.skin, .47), p.skinDeep, 1.15);
        path('M91 114q9-11 22-20m-25 25q14-12 20-16m-20 22q9-8 16-11m-14 18 9-9', null, mix(p.hairDeep, p.hair, .6), 1.2);
      }
      if (v.hair === 'locs') ropeLocks(ctx, art, p, v);
      ctx.save();
      ctx.clip(path(hair, wash(115, 36, 169, 131, p.hairLight, p.hair, p.hairDeep), ink, 2.55));
      path('M67 118q6-60 63-73-35 18-40 61-3 15-23 34ZM174 59q39 6 49 35l21 126-26-19q-14-36-10-78 0-41-34-64Z', p.hairDeep);
      if (['curly', 'locs'].includes(v.hair)) {
        path('M91 75q-9 9-5 26 14-19 25-11 2-12 17-15-13-4-11-14-23 1-26 14Zm36-20q-8 13 8 17 10-2 14-13 2-10-11-10Zm34-10q-12 14 1 21 18 1 19-7-1-14-20-14Zm28 18q9-13 19-2 7 6 2 17-15-6-21-15Z',
          mix(p.hair, p.hairLight, .40));
      } else {
        path('M85 92q18-37 75-51 26-8 36-3-49 11-74 34-20 23-27 37Zm46-21q31-22 52-26-16 21-43 31Z',
          wash(112, 48, 148, 99, mix(p.hairLight, warm, .22), p.hairLight, p.hair));
      }
      path('M87 98q23-39 70-51m-59 51q13-19 32-27m11-12q21-12 38-14m11 10q29 23 31 49', null,
        mix(p.hairLight, p.hair, .48), 1.22);
      if (v.hair === 'curly') {
        path('M89 67q-10 9-1 15t14-7m13-19q-12 10 3 15t12-11m18-6q-9 14 4 17 8 0 12-12m14 14q5-11 14-4 8 7 0 15m14 3q9-5 14 6',
          null, mix(p.hairLight, warm, .13), 1.9);
      }
      if (v.hair === 'braids') {
        for (let y = 141; y < 214; y += 12) {
          path(`M71 ${y}q11 8 23 12m111-9q10-7 20-11`, null, p.hairLight, 2.15);
          path(`M72 ${y + 2}q10 9 23 12m110-9q10-8 21-11`, null, p.hairDeep, 1.35);
        }
      }
      if (v.hair === 'locs') {
        path('M82 89q22-36 68-49m-51 56q19-30 56-48m-38 47q14-25 45-47m-23 38q7-15 25-28m10-12q23 12 34 32m-24-20q17 15 19 29',
          null, p.hairDeep, 2.05);
      }
      if (v.hair === 'long' || v.hair === 'bob') {
        path('M94 104q-8 58-20 81m23-67q-10 57-12 74m118-113q8 19 7 58-1 33-12 54m17-88q7 58-3 90',
          null, mix(p.hair, p.hairLight, .44), 1.6);
      }
      if (streaks[v.hair_streak] && ['long', 'bob', 'braids'].includes(v.hair)) {
        const strand = v.hair_part === 'right' ?
          'M182 58C205 63 220 90 218 122S207 172 206 191Q202 182 207 150C214 112 210 77 182 58Z' :
          'M137 53C115 59 97 77 95 109S87 161 74 191Q76 176 81 154C87 127 83 100 92 83Q108 58 137 53Z';
        path(strand, streaks[v.hair_streak]);
      }
      ctx.restore();
      path(hair, null, ink, 2.15);
      fringe(ctx, art, p, v);
    }
  }

  function hatShape(form, cap) {
    const {model, project, templeFit} = form;
    const y = model.brow[1] - (cap ? 7 : 16);
    const brimRadius = cap ? 83 : 102;
    const point = (x, up, z) => project([x * templeFit, y + up + x * templeFit * .05, z]);
    const left = point(-brimRadius, 0, 5);
    const right = point(brimRadius, 0, 7);
    const far = point(-10, -8, -60);
    const near = point(3, cap ? 23 : 26, 78);
    const lip = offset(near, 0, cap ? 8 : 12);
    const footLeft = point(-51, 0, 7);
    const footRight = point(47, 0, 10);
    const footFront = point(1, 10, 45);
    const shoulder = point(-44, cap ? -36 : -42, 1);
    const peak = point(-14, cap ? -54 : -70, -14);
    const topRight = point(36, cap ? -43 : -51, -5);
    const deck = `M${left}Q${far} ${right}Q${near} ${left}Z`;
    const underside = `M${left}Q${near} ${right}Q${lip} ${left}Z`;
    const crown = `M${footLeft}Q${offset(shoulder, -8, 0)} ${shoulder}
      C${offset(peak, -15, -3)} ${offset(peak, 13, 1)} ${topRight}
      Q${offset(footRight, -3, -16)} ${footRight}Q${footFront} ${footLeft}Z`;
    const band = `M${offset(footLeft, 2, -10)}Q${offset(footFront, 2, -9)} ${offset(footRight, -3, -11)}
      l3 9Q${offset(footFront, 0, -1)} ${footLeft}Z`;
    const belowBrim = (edge) => `M0 ${left[1]}L${left}Q${edge} ${right}H320V320H0Z`;
    return {
      look: 'hat', left, right, near, lip, peak, footFront, deck, underside, crown, band,
      hairMask: belowBrim(lip), faceMask: belowBrim(near),
      shadow: between(left, near, .5)[1],
    };
  }

  function hoodShape({points: f, snout}) {
    const peak = offset(f.crown, -6, -26);
    const nearOutside = offset(f.earHinge, -31, 9);
    const farOutside = offset(f.earHingeFar, 32, 10);
    const nearHem = offset(f.jaw, -20, 36);
    const farHem = offset(f.jawFar, 26, 37);
    const nearOpening = offset(f.earHinge, -9, -4);
    const farOpening = offset(f.earHingeFar, 11, -6);
    const upper = offset(f.crown, 6, 6);
    const nearUpper = offset(f.forehead, -18, -3);
    const farUpper = offset(f.foreheadFar, 18, -1);
    const innerHem = offset(f.chin, -3, 18);
    const nearBase = offset(nearHem, 13, -14);
    const farBase = offset(farHem, -16, -15);
    let farInner = `Q${offset(farOpening, 2, 22)} ${farOpening}Q${farUpper} ${upper}`;
    if (snout) {
      // Put the opening and the fabric hem outside the projected muzzle.
      const relief = Math.max(snout.tip[0], snout.mouthTip[0]) + 7;
      const eyeRoom = [farOpening[0] + 4, snout.tip[1] - 17];
      const noseRoom = [relief, snout.tip[1] - 2];
      const mouthRoom = [relief - 1, snout.mouthTip[1] + 4];
      farOutside[0] = Math.max(farOutside[0], relief + 20);
      farBase[0] = Math.max(farBase[0], snout.chinTip[0] + 6);
      farHem[0] = Math.max(farHem[0], farBase[0] + 16);
      farInner = `Q${offset(farBase, 5, -15)} ${mouthRoom}
        Q${offset(noseRoom, 1, 10)} ${noseRoom}
        Q${offset(noseRoom, -7, -9)} ${eyeRoom}Q${farUpper} ${upper}`;
    }
    const open = `M${upper}Q${nearUpper} ${nearOpening}
      Q${offset(nearOpening, -2, 27)} ${nearBase}Q${innerHem} ${farBase}${farInner}Z`;
    const shell = `M${peak}Q${offset(nearUpper, -25, -7)} ${nearOutside}
      Q${offset(nearOutside, -1, 37)} ${nearHem}
      Q${offset(innerHem, -10, 13)} ${farHem}
      Q${offset(farOutside, -3, 33)} ${farOutside}
      Q${offset(farUpper, 26, -7)} ${peak}Z`;
    return {look: 'hood', peak, nearOutside, farOutside, nearHem, farHem, nearOpening, upper, nearUpper,
      farUpper, innerHem, nearBase, farBase, farInner, shell, hairMask: open, faceMask: open, shadow: f.brow[1] - 3};
  }

  function helmShape({points: f, templeFit}) {
    const crest = offset(f.crown, -5, -18);
    const nearWing = offset(f.temple, -13, 7);
    const farWing = offset(f.templeFar, 14, 7);
    const nearGuard = offset(f.earHinge, -8, 29);
    const farGuard = offset(f.earHingeFar, 10, 15);
    const front = offset(f.bridge, 3, -11);
    const shell = `M${nearWing}Q${offset(f.forehead, -14, -15)} ${crest}
      Q${offset(f.foreheadFar, 24, -7)} ${farWing}
      L${farGuard}L${offset(farGuard, -13, -7)}
      L${offset(f.browFar, 15, -4)}Q${front} ${offset(f.brow, -17, -3)}
      L${offset(nearGuard, 16, 6)}L${nearGuard}Z`;
    const mask = `M0 ${nearWing[1]}L${nearWing}L${nearGuard}L${offset(nearGuard, 16, 6)}
      L${offset(f.brow, -17, -3)}Q${front} ${offset(f.browFar, 15, -4)}
      L${offset(farGuard, -13, -7)}L${farGuard}L${farWing}H320V320H0Z`;
    const headX = f.crown[0];
    const nearClearance = (headX - nearWing[0] - 5) / ((neutralCrown[0] - 72) * templeFit);
    const farClearance = (farWing[0] - headX - 5) / ((229 - neutralCrown[0]) * templeFit);
    const hairTuck = Math.min(1, nearClearance, farClearance);
    return {look: 'helm', crest, nearWing, farWing, nearGuard, front, shell, hairMask: mask, hairTuck, shadow: f.brow[1]};
  }

  function headgear(material, form) {
    if (material.look === 'hat') return hatShape(form, material.tone === 'crimson');
    if (material.look === 'hood') return hoodShape(form);
    if (material.look === 'helm') return helmShape(form);
    return {look: material.look};
  }

  function paintHeadgear(ctx, {path, oval, wash}, p, form, cover) {
    const {headwear: material} = p;
    const f = form.points;
    if (cover.look === 'hat') {
      const {left, right, near, peak, footFront} = cover;
      path(cover.deck, wash(...left, ...right, material.light, material.base, material.dark), ink, outlineInk);
      path(cover.crown, wash(...peak, ...offset(footFront, 12, 8), material.light, material.base, material.dark), ink, outlineInk);
      path(cover.band, material.dark, null);
      path(cover.underside, wash(...left, ...right, material.base, material.dark, material.base), ink, edgeInk);
      path(`M${offset(left, 5, 0)}Q${offset(near, -1, 2)} ${offset(right, -5, 1)}`, null,
        mix(material.base, material.light, .75), detailInk + .18);
      path(`M${offset(peak, -10, 7)}q-14 12-17 24M${offset(footFront, -21, -10)}q14 2 27 0`,
        null, mix(material.base, material.light, .68), detailInk);
      return;
    }
    if (cover.look === 'hood') {
      const {peak, nearOutside, farOutside, nearHem, farHem, nearOpening, upper, nearUpper, farUpper,
        innerHem, nearBase, farBase, farInner} = cover;
      path(`M${peak}Q${offset(nearUpper, -25, -7)} ${nearOutside}
        Q${offset(nearOutside, -1, 37)} ${nearHem}L${nearBase}
        Q${offset(nearOpening, -2, 27)} ${nearOpening}Q${nearUpper} ${upper}Z`,
        wash(...nearUpper, ...nearHem, material.light, material.base, material.dark), ink, edgeInk);
      path(`M${farBase}${farInner}L${peak}Q${offset(farUpper, 26, -7)} ${farOutside}
        Q${offset(farOutside, -3, 33)} ${farHem}Z`,
        wash(...farUpper, ...farHem, material.base, material.dark, material.base), ink, edgeInk);
      path(`M${nearHem}Q${offset(innerHem, -10, 13)} ${farHem}
        L${farBase}Q${innerHem} ${nearBase}Z`,
        wash(...nearHem, ...farHem, material.base, material.dark), ink, edgeInk);
      path(`M${offset(nearOutside, 5, 3)}Q${offset(nearUpper, -12, 8)} ${offset(peak, -2, 9)}
        M${offset(nearHem, 5, -2)}Q${offset(innerHem, -6, 4)} ${offset(farHem, -3, -5)}`, null,
        mix(material.base, material.light, .60), detailInk);
      return;
    }
    if (cover.look === 'helm') {
      const {crest, nearWing, farWing, nearGuard, front, shell} = cover;
      ctx.save();
      ctx.clip(path(shell, wash(...crest, ...offset(farWing, 17, 28), material.light, material.base, material.dark)));
      path(`M${offset(nearWing, 3, -6)}Q${offset(f.forehead, 0, -18)} ${offset(crest, 3, 5)}
        Q${offset(f.foreheadFar, -4, -3)} ${offset(farWing, -6, -10)}Q${front} ${nearWing}Z`,
        wash(...crest, ...nearWing, material.light, material.base, material.dark), ink, detailInk);
      path(`M${offset(nearGuard, 4, -7)}Q${offset(nearWing, 3, -6)} ${offset(f.forehead, -1, -12)}`, null, material.light, edgeInk);
      ctx.restore();
      path(shell, null, ink, outlineInk);
      path(`M${offset(front, -5, -6)}L${offset(front, 6, -5)}L${offset(f.noseRoot, 5, 7)}
        l-5 9-5-3Z`, wash(...front, ...f.noseRoot, material.light, material.base, material.dark), ink, edgeInk);
      for (const [x, y] of [offset(nearWing, 6, 8), offset(farWing, -5, 7), offset(nearGuard, 6, -8)]) {
        oval(x, y, 2, 1.7, material.dark, material.light, detailInk);
      }
      return;
    }
    if (cover.look === 'circlet') {
      const rise = offset(f.bridge, -6, -23);
      const left = offset(f.temple, -1, 8);
      const right = offset(f.templeFar, 3, 5);
      path(`M${left}Q${offset(f.brow, -13, -11)} ${offset(rise, -8, 6)}L${rise}
        L${offset(rise, 10, 7)}Q${offset(f.browFar, 17, -15)} ${right}
        l1 5Q${offset(f.browFar, 18, -6)} ${offset(rise, 11, 13)}
        L${offset(rise, 0, 20)}L${offset(rise, -9, 11)}Q${offset(f.brow, -14, -6)} ${offset(left, 0, 5)}Z`,
        wash(...left, ...right, material.light, material.base, material.dark), ink, detailInk);
      path(`M${offset(rise, 0, 5)}l4 4-3 4-5-4Z`, p.accent, material.light, detailInk);
    }
  }

  function spectacles({path, oval}, form) {
    const f = form.points;
    const near = f.eye;
    const far = f.eyeFar;
    const nearRadius = (f.canthusIn[0] - f.canthusOut[0]) * .52;
    const farRadius = (f.canthusOutFar[0] - f.canthusInFar[0]) * .58;
    const brass = '#e2c58d';
    oval(near[0], near[1] + 2, nearRadius, 13, null, brass, edgeInk + .43, -.14);
    oval(far[0], far[1] + 2, farRadius, 12, null, brass, edgeInk + .25, -.1);
    path(`M${offset(near, nearRadius - 1, 0)}Q${offset(f.noseRoot, 0, -13)} ${offset(far, -farRadius + 1, 1)}
      M${offset(near, -nearRadius, -2)}L${offset(f.earRoot, -5, 4)}`, null, brass, edgeInk);
    path(`M${offset(near, -8, 4)}l5-5M${offset(far, -3, 5)}l5-5`, null, '#c6ddec99', detailInk);
  }

  function crownLayer(ctx, form, draw, tuck = 1) {
    // Fit the overlay to the cranium. The facial landmarks and clips stay in projected space.
    ctx.save();
    ctx.translate(...form.points.crown);
    ctx.scale(form.templeFit * tuck, 1);
    ctx.translate(-neutralCrown[0], -neutralCrown[1]);
    draw();
    ctx.restore();
  }

  function paintBehindHead(ctx, art, p, v, form, cover) {
    crownLayer(ctx, form, () => horns(ctx, art, p, v));
    ctx.save();
    if (cover.hairMask) ctx.clip(art.path(cover.hairMask));
    crownLayer(ctx, form, () => rearHair(ctx, art, p, v), cover.hairTuck);
    ctx.restore();
    if (cover.look === 'hood') {
      art.path(cover.shell, art.wash(...cover.peak, ...cover.nearHem, p.headwear.base,
        p.headwear.dark, '#28283d'), ink, outlineInk);
    }
  }

  function neckFit({points: f}, age, shoulder) {
    const rear = offset(between(f.earLobe, f.jaw, .42), 6, 0);
    const throat = offset(f.jawFloor, 15, 1.5);
    const neckCenter = between(rear, throat, .5);
    const collarOpening = [160 + 3 * shoulder, 216 + age.drop * .45];
    const collarCenter = [between(neckCenter, collarOpening, .72)[0], collarOpening[1]];
    return {
      rear, throat, collarCenter,
      near: offset(collarCenter, -29 * shoulder, 2),
      far: offset(collarCenter, 34 * shoulder, -7),
      base: offset(collarCenter, 4 * shoulder, 32),
    };
  }

  function paintNeck(ctx, {path, wash}, p, form, age, shoulder) {
    const f = form.points;
    const {rear, throat, collarCenter, near, far, base} = neckFit(form, age, shoulder);
    const border = `M${rear}Q${f.jawFloor} ${throat}
      Q${offset(between(throat, far, .48), -2, 0)} ${far}Q${offset(collarCenter, 20 * shoulder, 21)} ${base}
      Q${offset(collarCenter, -16 * shoulder, 23)} ${near}
      C${offset(near, -14, -19)} ${offset(rear, 10, 19)} ${rear}Z`;
    const outline = path(border, wash(...offset(rear, 9, 11), ...far, p.skinDeep, p.skin, p.skinDeep));
    ctx.save();
    ctx.clip(outline);
    const shadow = mix(p.skinDeep, ink, .18);
    path(`M${rear}Q${f.jawFloor} ${throat}Q${offset(throat, 2, 7)} ${offset(throat, 5, 18)}
      Q${offset(f.chin, -13, 14)} ${offset(f.jaw, -4, 17)}
      Q${offset(rear, 4, 14)} ${rear}Z`,
      wash(...f.jaw, ...offset(f.chin, 2, 14), shadow, mix(p.skinDeep, p.skin, .45), translucent(shadow, 0)));
    path(`M${offset(near, 0, -14)}Q${offset(collarCenter, -13 * shoulder, -6)} ${offset(collarCenter, 2, 8)}`,
      null, mix(p.skin, p.skinLight, .40), detailInk);
    ctx.restore();
    path(border, null, mix(p.skinDeep, ink, .63), edgeInk);
  }

  function paintHead(ctx, art, p, v, form, age, cover) {
    ctx.save();
    if (cover.faceMask) ctx.clip(art.path(cover.faceMask));
    face(ctx, art, p, v, form, age, cover);
    if (v.adornment === 'spectacles') spectacles(art, form);
    ctx.restore();

    const f = form.points;
    const near = sideOfFace(f, '');
    const far = sideOfFace(f, 'Far');
    ctx.save();
    if (cover.hairMask) ctx.clip(art.path(cover.hairMask));
    // Bangs can cross the forehead. The protected face below follows the rig.
    const faceKeepout = `M0 0H320V320H0Z M${offset(f.canthusOut, -2, -4)}
      Q${offset(f.bridge, 0, -1)} ${offset(f.canthusOutFar, 4, -5)}
      L${far.cheek}C${far.cheekDown} ${far.jawUp} ${far.jaw}Q${f.chinSideFar} ${offset(f.chin, 0, 2)}
      Q${f.chinSide} ${near.jaw}C${near.jawUp} ${near.cheekDown} ${near.cheek}Z`;
    ctx.clip(art.path(faceKeepout), 'evenodd');
    crownLayer(ctx, form, () => frontHair(ctx, art, p, v), cover.hairTuck);
    ctx.restore();
    paintHeadgear(ctx, art, p, form, cover);
  }

  const weapons = {
    sword: ['M66 161 47 62l7-25 13 19 12 101Z', 'M58 156l23-5 3 8-22 6-4-3Zm10 6 8-2 7 27-8 4Z', 'M55 53l19 100'],
    rapier: ['M70 158 52 46l2-13 5 12 18 112Z', 'M64 150q-8 12 6 19l9-6q-16-1-9-12ZM72 161l5 25 8-3-6-24Z', 'M55 46l18 105'],
    dagger: ['M69 158 53 112l3-17 14 10 11 50Z', 'm62 157 24-7 3 8-23 8Zm7 7 10-3 7 22-10 5Z', 'M59 108l15 45'],
    axe: ['M59 73q27 3 37-19l-2 47q-11 9-27 3Z', 'm52 61 8-3 32 169-9 2Z', 'M72 81q16-1 21-12'],
    hammer: ['M33 70l9-23 38-6 17 9-3 27-41 12Z', 'm62 71 10-2 21 151-10 1Z', 'M44 53l36-7 10 7'],
    staff: ['M65 64 51 48 62 24l18 11-3 27Z', 'm65 60 9 2 8 224-7 3Z', 'm68 28-10 19 14 13m-3 17 7 3m-7 8 7 3'],
    spear: ['M65 67 59 47l13-24 10 25-9 21Z', 'm66 65 8 1 11 214-8 4Z', 'M72 30l1 29m-6 21 9 2'],
    bow: ['M94 51q8 33-20 69-16 31 2 49-29 46-8 82l12 12q-20-47 6-87-17-29 1-57 29-43 7-68Z', '',
      'M91 67q-2 17-10 33m-8 35q-4 10-3 17m2 29q-10 26-7 44'],
  };

  const loadoutProportions = {
    elf: {height: 1.02, shoulder: .94, hip: .91, limb: .93},
    dwarf: {height: .87, shoulder: 1.13, hip: 1.15, limb: 1.14},
    halfling: {height: .79, shoulder: .89, hip: .95, limb: .95},
    gnome: {height: .82, shoulder: .86, hip: .88, limb: .90},
    'half-orc': {height: 1.03, shoulder: 1.12, hip: 1.04, limb: 1.12},
    dragonborn: {height: 1.02, shoulder: 1.09, hip: 1.05, limb: 1.10},
    tiefling: {height: 1.01, shoulder: .98, hip: .97, limb: .96},
  };
  const neutralProportions = {height: 1, shoulder: 1, hip: 1, limb: 1};

  function loadoutRig(v, form, age) {
    const ancestry = loadoutProportions[v.race] || neutralProportions;
    const build = shoulderWidths[v.build] || 1;
    const height = ancestry.height * age.bodyHeight * (age === ages.elder ? .975 : 1);
    const frame = Math.sqrt(age.bodyHeight);
    const shoulders = ancestry.shoulder * build * frame;
    const hips = ancestry.hip * (1 + (build - 1) * .70) * frame;
    const limb = ancestry.limb * (1 + (build - 1) * .83) * age.bodyHeight;
    const at = (x, y) => [x, 273 + (y - 273) * height];
    const pelvis = at(159, 178);
    const throat = at(158, 107);
    const neck = 13 * shoulders;
    const headScale = age === ages.child ? .47 : .44 + (ancestry.height - .9) * .18;
    const headSocket = form.points.jawFloor;
    const headOrigin = offset(throat, -headSocket[0] * headScale, -headSocket[1] * headScale);
    const collar = [at(158 - neck, 115), at(158 + neck * .87, 114), at(160, 135)];

    return {
      pelvis, throat, collar, limb, headOrigin, headScale, propScale: .76 + (height - .60) * .57,
      waist: [at(159 - 22 * hips, 157), at(159 + 22 * hips, 155)],
      arms: [
        {shoulder: at(158 - 39 * shoulders, 120), elbow: at(158 - 55 * shoulders, 148), wrist: at(158 - 73 * shoulders, 164)},
        {shoulder: at(158 + 39 * shoulders, 122), elbow: at(158 + 54 * shoulders, 151), wrist: at(158 + 68 * shoulders, 172)},
      ],
      legs: [
        {hip: at(159 - 18 * hips, 177), knee: at(159 - 27 * hips, 223), ankle: at(159 - 41 * hips, 269)},
        {hip: at(159 + 19 * hips, 178), knee: at(159 + 29 * hips, 219), ankle: at(159 + 36 * hips, 266)},
      ],
    };
  }

  function jointSide(point, from, to, distance) {
    const dx = to[0] - from[0];
    const dy = to[1] - from[1];
    const length = Math.hypot(dx, dy);
    return offset(point, -dy * distance / length, dx * distance / length);
  }

  function limbRails(start, bend, end, radii, scale) {
    const rail = (side) => [
      jointSide(start, start, bend, radii[0] * scale * side),
      jointSide(bend, start, end, radii[1] * scale * side),
      jointSide(end, bend, end, radii[2] * scale * side),
    ];
    return [rail(1), rail(-1)];
  }

  function paintLimb({path, wash}, rails, fabric, seam) {
    const [bright, dark] = rails[0][0][0] < rails[1][0][0] ? rails : [rails[1], rails[0]];
    const [start, bend, end] = bright;
    const [innerStart, innerBend, innerEnd] = dark;
    const turn = (from, joint, to) => `L${between(from, joint, .70)}Q${joint} ${between(joint, to, .30)}L${to}`;
    const silhouette = `M${start}${turn(start, bend, end)}
      Q${offset(between(end, innerEnd, .5), 0, 2)} ${innerEnd}${turn(innerEnd, innerBend, innerStart)}
      Q${offset(between(innerStart, start, .5), 0, -3)} ${start}Z`;
    path(silhouette, wash(...start, ...innerEnd, fabric.light, fabric.base, fabric.dark), ink, outlineInk);
    const shoulderGlint = between(start, innerStart, .21);
    const turnGlint = between(bend, innerBend, .24);
    const cuffGlint = between(end, innerEnd, .20);
    path(`M${shoulderGlint}${turn(shoulderGlint, turnGlint, cuffGlint)}`,
      null, mix(fabric.base, fabric.light, .62), edgeInk);
    const cuffShadow = between(end, innerEnd, .76);
    const turnShadow = between(bend, innerBend, .59);
    const shoulderShadow = between(start, innerStart, .71);
    path(`M${shoulderShadow}${turn(shoulderShadow, turnShadow, cuffShadow)}L${between(end, innerEnd, .90)}
      ${turn(between(end, innerEnd, .90), between(bend, innerBend, .90), between(start, innerStart, .90))}Z`,
      mix(fabric.base, fabric.dark, .70));
    if (seam) {
      for (const t of [.72, .89]) {
        const near = between(bend, end, t);
        const far = between(innerBend, innerEnd, t);
        path(`M${near}Q${offset(between(near, far, .5), 0, 3)} ${far}`, null, mix(fabric.dark, fabric.light, .52), detailInk);
      }
    }
  }

  function paintLoadoutBoot(ctx, {path, wash}, p, {knee, ankle}, limb, direction) {
    const {boots: boot} = p;
    const tall = boot.look === 'boots' || boot.look === 'greaves';
    const sandal = boot.look === 'sandals';
    const top = -(tall ? Math.min(23, (ankle[1] - knee[1]) * .66) : 8) / limb;
    ctx.save();
    ctx.translate(...ankle);
    ctx.scale(direction * limb, limb);
    path(`M${-7},${top}Q0,${top - 2} 8,${top + 1}L8,1Q14,6 22,7Q28,9 26,15L23,17
      Q8,19 -8,16Q-11,11 -8,5Z`,
      sandal ? p.skin : wash(-9, top, 21, 16, boot.light, boot.base, boot.dark), ink, outlineInk);
    path('M-7 13Q9 17 25 13', null, sandal ? boot.dark : boot.light, edgeInk);
    if (sandal) {
      path('M-6-5 8 4M-7 1 8-1M7 6 11 15M13 8 17 15', null, boot.base, 2.5);
    } else {
      path(`M-5,${top + 3}Q2,${top + 2} 7,${top + 4}M-4 5Q1 3 6 5Q13 10 22 10`,
        null, boot.light, detailInk);
      if (boot.look === 'greaves') {
        path(`M1,${top + 5} 6,${top + 7} 4,0 -2,2 -5,-2 -5,${top + 8}Z`, boot.base, boot.light, edgeInk);
      }
    }
    ctx.restore();
  }

  function paintLoadoutCape({path, wash}, p, rig) {
    const {cloak} = p;
    const left = rig.arms[0].shoulder;
    const right = rig.arms[1].shoulder;
    const short = cloak.look === 'shawl';
    const drop = short ? rig.pelvis[1] + 11 : rig.legs[0].knee[1] + 35;
    const heel = [left[0] - 31, drop - 3];
    const hem = [right[0] + 29, drop];
    const ridge = offset(between(left, right, .5), 0, -14);
    path(`M${left}Q${ridge} ${right}Q${offset(right, 17, 18)} ${hem}
      Q${offset(between(heel, hem, .57), 0, -17)} ${heel}Q${offset(left, -11, 23)} ${left}Z`,
      wash(...left, ...hem, cloak.light, cloak.dark, mix(cloak.dark, cool, .36)), ink, outlineInk);
    path(`M${offset(left, -4, 10)}Q${offset(left, -10, 43)} ${offset(heel, 9, -5)}
      M${offset(right, 1, 5)}Q${offset(right, 19, 43)} ${offset(hem, -10, -8)}`,
      null, mix(cloak.light, cloak.dark, .31), edgeInk);
  }

  function paintLoadoutMail(ctx, {path, wash}, armor, shape, left, right, bottom, limb) {
    ctx.save();
    ctx.clip(path(shape, wash(...left, ...bottom, armor.base, armor.dark, armor.base), ink, edgeInk));
    const scale = Math.sqrt(limb);
    const spacing = 5.2 * scale;
    const rise = 3.5 * scale;
    const darkLinks = [];
    const lightLinks = [];
    let row = 0;
    for (let y = left[1] + 6; y < bottom[1] + rise; y += rise) {
      const start = left[0] + (row++ % 2) * spacing * .5;
      for (let x = start; x < right[0] + spacing; x += spacing) {
        darkLinks.push(`M${x},${y}q${-1.05 * scale},${3.3 * scale} ${1.85 * scale},${3.3 * scale}
          ${2.85 * scale},0 ${2.6 * scale},${-3.25 * scale}`);
        lightLinks.push(`M${x + .4 * scale},${y + 1.65 * scale}
          q${.9 * scale},${1.65 * scale} ${2.7 * scale},${.45 * scale}`);
      }
    }
    path(darkLinks.join(' '), null, mix(armor.dark, ink, .49), detailInk);
    path(lightLinks.join(' '), null, mix(armor.base, armor.light, .67), .7);
    ctx.restore();
  }

  function paintLoadoutStyle({path, oval}, fabric, style, points) {
    const {left, right, neckLeft, neckRight, neckline, chest, waistLeft, waistRight, pelvis, limb} = points;
    const trim = mix(fabric.base, fabric.light, .63);
    const fold = mix(fabric.base, fabric.dark, .60);
    if (style === 'formal') {
      const lapel = between(neckline, chest, .90);
      const nearNotch = between(neckLeft, left, .44);
      const farNotch = between(neckRight, right, .43);
      path(`M${neckLeft}L${offset(nearNotch, -2, 9)} ${offset(nearNotch, 4, 13)} ${offset(lapel, -9, -2)}
        ${offset(chest, -2, 8)}Z M${neckRight}L${offset(farNotch, 2, 9)} ${offset(farNotch, -4, 13)}
        ${offset(lapel, 8, -2)} ${offset(chest, -2, 8)}Z`, fold, trim, edgeInk);
      for (const depth of [0, 5, 10]) oval(...offset(chest, -2, 8 + depth * limb), 1.12, 1.12, trim, fabric.dark, .65);
    } else if (style === 'workwear') {
      const pocket = between(left, waistLeft, .73);
      const opening = offset(pocket, 5 * limb, -3);
      path(`M${opening}l${15 * limb},-2 ${1 * limb},${11 * limb} ${-14 * limb},2Z`, fold, trim, detailInk);
      path(`M${offset(opening, 2 * limb, 2)}l${11 * limb},-1
        M${offset(opening, 3 * limb, 6)}l${7 * limb},-1`, null, trim, detailInk);
    } else if (style === 'street') {
      const close = between(chest, pelvis, .67);
      const nearFlap = between(left, neckLeft, .46);
      const farFlap = between(right, neckRight, .42);
      path(`M${nearFlap}Q${offset(neckline, -15, -5)} ${offset(close, -7 * limb, 0)}
        L${offset(close, -2, 0)}Q${offset(neckline, -7, -2)} ${neckLeft}Z
        M${farFlap}Q${offset(neckline, 17, -6)} ${offset(close, 8 * limb, 0)}
        L${offset(close, 3, 0)}Q${offset(neckline, 10, -2)} ${neckRight}Z`, fold, trim, edgeInk);
      path(`M${offset(neckLeft, -3, 4)}Q${offset(neckline, -15, 2)} ${offset(chest, -11, 3)}
        M${offset(neckRight, 3, 3)}Q${offset(neckline, 16, 1)} ${offset(chest, 12, -3)}
        M${offset(close, 0, -10)}L${offset(close, 0, 1)}`, null, fabric.light, detailInk);
    } else if (style === 'woodland') {
      const wrapStart = between(left, neckLeft, .72);
      const wrapEnd = between(chest, waistRight, .75);
      const wrapKnot = between(chest, waistLeft, .42);
      path(`M${wrapStart}Q${offset(neckline, -12, -8)} ${wrapEnd}
        Q${offset(chest, 6, 12)} ${wrapKnot}L${offset(waistLeft, -1, -1)}
        Q${offset(neckline, -24, 1)} ${wrapStart}Z`, fold, trim, edgeInk);
      path(`M${offset(wrapStart, -1, 5)}Q${offset(neckline, -11, 3)} ${offset(wrapEnd, -3, 1)}`, null, trim, detailInk);
      path(`M${wrapKnot}q4,-7 9,-5 -2,6 -9,5Z`, trim);
    }
  }

  function paintLoadoutTorso(ctx, {path, oval, wash}, p, visual, form, rig, fabric) {
    const {collar, throat, waist, pelvis, limb} = rig;
    const {armor, cloak, accessory} = p;
    const [neckLeft, neckRight, neckline] = collar;
    const [waistLeft, waistRight] = waist;
    const left = offset(rig.arms[0].shoulder, -4, -6);
    const right = offset(rig.arms[1].shoulder, 5, -4);
    const hemLeft = offset(rig.legs[0].hip, -10 * limb, 3);
    const hemRight = offset(rig.legs[1].hip, 9 * limb, 2);
    const chest = between(neckline, pelvis, .42);
    const top = offset(between(neckLeft, neckRight, .5), 0, -4);
    const shape = `M${left}Q${top} ${right}Q${offset(right, 5, 14)} ${waistRight}
      Q${offset(hemRight, 1, -7)} ${hemRight}Q${offset(pelvis, 0, 13)} ${hemLeft}
      Q${offset(hemLeft, -2, -9)} ${waistLeft}Q${offset(left, -3, 13)} ${left}Z`;
    path(shape, wash(...left, ...hemRight, fabric.light, fabric.base, fabric.dark), ink, outlineInk);
    path(`M${offset(right, -4, 2)}Q${offset(chest, 20, 0)} ${offset(waistRight, -8, 2)}
      L${offset(hemRight, -5, -2)}Q${offset(pelvis, 5, 5)} ${offset(hemLeft, 15, -2)}
      Q${offset(chest, 11, 10)} ${offset(right, -4, 2)}Z`, mix(fabric.base, fabric.dark, .44));
    path(`M${offset(left, 1, 5)}Q${offset(left, 8, 0)} ${offset(neckLeft, -3, 6)}
      M${offset(waistLeft, 5, -6)}Q${between(left, neckline, .58)} ${offset(chest, -11, -4)}
      M${neckline}Q${chest} ${offset(pelvis, -1, 2)}`, null, mix(fabric.base, fabric.dark, .60), detailInk);

    const headPoint = ([x, y]) => offset(rig.headOrigin, x * rig.headScale, y * rig.headScale);
    const neckRoot = headPoint(offset(between(form.points.earLobe, form.points.jaw, .35), 4, -2));
    const throatRoot = offset(throat, 6, -3);
    const neckShade = mix(p.skinDeep, p.skin, .43);
    path(`M${neckRoot}Q${offset(throat, -4, -3)} ${throatRoot}
      Q${offset(neckRight, -8, -4)} ${neckRight}L${neckline} ${neckLeft}
      Q${offset(neckLeft, 6, -6)} ${neckRoot}Z`,
      wash(...neckLeft, ...neckRight, p.skinDeep, p.skin, neckShade), ink, edgeInk);
    path(`M${neckRoot}Q${throat} ${throatRoot}Q${offset(throat, 3, 10)} ${offset(neckLeft, 7, 6)}
      Q${offset(neckLeft, 7, -3)} ${neckRoot}Z`, neckShade);
    path(`M${offset(neckLeft, -3, 1)}Q${offset(neckline, -12, -7)} ${neckline}
      L${offset(neckRight, 3, -1)}`, null, fabric.dark, 4);
    path(`M${neckLeft}Q${offset(neckline, -12, -8)} ${neckline}L${neckRight}`, null, fabric.light, detailInk);

    if (armor.look === 'mail') {
      const mailLeft = offset(between(left, waistLeft, .86), -1, 0);
      const mailRight = offset(between(right, waistRight, .86), 1, 0);
      const bottom = offset(between(neckline, pelvis, .63), 0, 4);
      const mail = `M${offset(left, 2, 5)}Q${between(left, neckLeft, .70)} ${offset(neckline, 0, 4)}
        Q${between(neckRight, right, .39)} ${offset(right, -2, 5)}
        Q${offset(right, 1, 15)} ${mailRight}Q${bottom} ${mailLeft}Q${offset(left, -1, 15)} ${offset(left, 2, 5)}Z`;
      paintLoadoutMail(ctx, {path, wash}, armor, mail, left, right, bottom, limb);
    } else if (armor.look === 'plate') {
      const plateLeft = between(left, waistLeft, .75);
      const plateRight = between(right, waistRight, .75);
      path(`M${offset(left, 3, 7)}Q${between(left, neckLeft, .65)} ${offset(neckline, -1, 5)}
        Q${between(neckRight, right, .5)} ${offset(right, -3, 7)}L${plateRight}
        Q${offset(chest, 0, 17)} ${plateLeft}Z`,
        wash(...left, ...plateRight, armor.light, armor.base, armor.dark), armor.dark, edgeInk);
      for (const depth of [0, 4, 8]) {
        path(`M${offset(plateLeft, 2, -11 + depth)}Q${offset(chest, -8, -1 + depth)} ${offset(chest, 0, 3 + depth)}
          Q${offset(chest, 10, depth)} ${offset(plateRight, -3, -11 + depth)}`, null, armor.light, detailInk);
      }
      for (const side of [left, right]) oval(...offset(side, 0, 8), 1.55, 1.55, armor.dark, armor.light, detailInk);
    }
    paintLoadoutStyle({path, oval}, fabric, visual.style,
      {left, right, neckLeft, neckRight, neckline, chest, waistLeft, waistRight, pelvis, limb});
    if (accessory.look === 'amulet') {
      path(`M${neckLeft}Q${offset(chest, -8, 4)} ${chest}Q${offset(chest, 8, -4)} ${neckRight}`, null, accessory.light, detailInk);
      path(`M${chest}l3,3 -3,5 -3,-5Z`, accessory.base, accessory.light, detailInk);
    }
    const clasp = offset(between(left, neckLeft, .63), 0, 7);
    if (cloak.look && cloak.look !== 'bare') {
      const mantle = cloak.look === 'mantle';
      const drape = between(left, waistLeft, mantle ? .46 : .32);
      path(`M${offset(left, 1, 1)}Q${offset(clasp, -2, -6)} ${clasp}
        Q${offset(clasp, -6, 7)} ${drape}L${offset(left, -4, 7)}Z`,
        wash(...left, ...clasp, cloak.light, cloak.base, cloak.dark), ink, edgeInk);
      path(`M${offset(left, 1, 5)}Q${offset(clasp, -6, -2)} ${offset(clasp, -2, 1)}`, null, cloak.light, detailInk);
      if (mantle) {
        const farClasp = offset(between(right, neckRight, .57), 0, 7);
        const farDrape = between(right, waistRight, .37);
        const trim = mix(cloak.light, p.accent, .50);
        path(`M${offset(right, -1, 2)}Q${offset(farClasp, 2, -6)} ${farClasp}
          Q${offset(farClasp, 5, 5)} ${farDrape}L${offset(right, 2, 8)}Z`,
          wash(...farClasp, ...farDrape, cloak.base, cloak.dark, cloak.base), ink, edgeInk);
        path(`M${offset(drape, -1, -3)}Q${offset(clasp, -8, 6)} ${offset(clasp, -2, 1)}
          M${offset(farDrape, 0, -3)}Q${offset(farClasp, 8, 5)} ${offset(farClasp, 2, 1)}`,
          null, trim, edgeInk);
      }
    }
    if (accessory.look === 'brooch' || (cloak.look && cloak.look !== 'bare')) {
      oval(...clasp, 3.4 * limb, 3.2 * limb, accessory.look === 'brooch' ? accessory.base : p.accent, ink, edgeInk);
      oval(...offset(clasp, -.65, -.65), limb, limb, warm);
    }

    const beltLeft = between(waistLeft, hemLeft, .58);
    const beltRight = between(waistRight, hemRight, .58);
    const buckle = offset(between(beltLeft, beltRight, .49), 0, 6);
    path(`M${beltLeft}Q${offset(buckle, 0, -1)} ${beltRight}l0,6
      Q${offset(buckle, 0, 5)} ${offset(beltLeft, 0, 6)}Z`,
      accessory.look === 'belt' ? accessory.base : '#624238', ink, edgeInk);
    path(`M${offset(buckle, -4, -3)}h8v5h-8Z`, p.accent, ink, detailInk);
    path(`M${offset(buckle, -2, -2)}h4`, null, warm, detailInk);
  }

  function loadoutSocket(ctx, modelGrip, grip, scale, draw) {
    ctx.save();
    ctx.translate(...grip);
    ctx.scale(scale, scale);
    ctx.translate(-modelGrip[0], -modelGrip[1]);
    draw();
    ctx.restore();
  }

  const weaponGrips = {
    sword: [74, 170], rapier: [76, 164], dagger: [75, 171], axe: [77, 169],
    hammer: [79, 169], staff: [74, 169], spear: [75, 169], bow: [76, 162],
  };
  const offhandGrips = {shield: [233, 177], tome: [232, 176], lantern: [241, 175]};

  function loadoutPalm({elbow, wrist}, limb) {
    return between(elbow, wrist, 1 + 4 * limb / Math.hypot(wrist[0] - elbow[0], wrist[1] - elbow[1]));
  }

  function paintLoadoutBowstring(ctx, {path}, weapon, rig) {
    const grip = loadoutPalm(rig.arms[0], rig.limb);
    loadoutSocket(ctx, weaponGrips.bow, grip, rig.propScale, () => {
      path('M94 51L80 263', null, mix(weapon.light, weapon.dark, .44), 1.1);
    });
  }

  function paintLoadoutHand({path, oval, wash}, p, {elbow, wrist}, grip, limb, held, fingersOnly = false) {
    const [x, y] = grip;
    if (!fingersOnly) {
      const angle = Math.atan2(wrist[1] - elbow[1], wrist[0] - elbow[0]);
      oval(x, y, 6.2 * limb, 4.5 * limb, wash(x - 3, y - 3, x + 4, y + 5, p.skinLight, p.skin, p.skinDeep),
        ink, edgeInk, angle);
    }
    if (fingersOnly) {
      const direction = Math.sign(wrist[0] - elbow[0]);
      const root = offset(grip, -direction * 5.2 * limb, -1.2 * limb);
      const tip = offset(grip, direction * 3.3 * limb, -.8 * limb);
      const thumb = offset(tip, -direction * 1.5 * limb, 2.3 * limb);
      path(`M${root}Q${offset(grip, 0, -3.6 * limb)} ${tip}
        Q${offset(tip, direction * limb, 2.1 * limb)} ${thumb}
        L${offset(root, direction * 2 * limb, 2.3 * limb)}Z`, p.skin, p.skinDeep, detailInk);
    }
    if (fingersOnly || !held) {
      path(`M${offset(grip, -3 * limb, -1.5 * limb)}q${2 * limb},${-2 * limb} ${5 * limb},${-1.1 * limb}
        M${offset(grip, -2 * limb, 1.6 * limb)}l${3.8 * limb},${-.8 * limb}`, null, p.skinDeep, detailInk);
      if (p.accessory.look === 'ring' && wrist[0] < elbow[0]) {
        path(`M${offset(grip, .5 * limb, -2.6 * limb)}l1,2`, null, p.accessory.light, edgeInk);
      }
    }
  }

  function paintLoadoutOffhand({path, oval, wash}, offhand) {
    if (offhand.look === 'shield') {
      const metal = wash(225, 137, 258, 194, offhand.light, offhand.base, offhand.dark);
      if (offhand.tone === 'bronze') {
        oval(245, 177, 23, 27, metal, ink, 2.5, -.15);
        oval(245, 177, 18, 22, null, mix(offhand.base, offhand.light, .77), 1.2, -.15);
        oval(246, 177, 6, 7.3, metal, offhand.dark, 1.34);
        path('M228 170q4-13 15-16m9 45q8-7 11-16', null, offhand.light, 1.15);
      } else {
        path('m231 137 25-6 23 16-10 43-24 26-20-28Z', offhand.dark, ink, 2.5);
        path('m236 144 20-7 16 14-8 34-18 22-15-21Z', metal, offhand.light, 1.4);
        path('m248 149 17 6-6 26-13 22Zm-8 31 11-23 9 23-12 4Z', offhand.light);
      }
      for (const [x, y] of [[231, 166], [244, 156], [258, 167], [244, 195]]) oval(x, y, 1.15, 1.15, offhand.dark);
    }
    if (offhand.look === 'tome') {
      path('m221 166 30-12 17 28-29 22-11-9Z', offhand.dark, ink, 2);
      path('m227 169 28-10 12 24-26 18Z', '#e5cfaa', offhand.dark, 1);
      path('m223 165 28-12 15 26-28 18Z', wash(223, 163, 264, 191, offhand.light, offhand.base, offhand.dark), ink, 1.45);
      path('m238 176 10-10 9 11-9 11Z', null, offhand.light, 1.35);
    }
    if (offhand.look === 'lantern') {
      path('m241 174-3 17m-8 5 16-6 11 12-6 21-17 3-8-16Z', offhand.dark, ink, 2);
      path('m233 200 12-5 7 10-3 12-12 3Z', wash(231, 200, 250, 221, '#f39455', '#ffdf9d', '#d27751'), offhand.light, 1.4);
      path('m240 202 3 15', null, '#fff4b5', 1.3);
    }
  }

  function loadoutGear(ctx, art, p, rig) {
    const {path, wash} = art;
    const {weapon, offhand} = p;
    const [leftArm, rightArm] = rig.arms;
    const left = loadoutPalm(leftArm, rig.limb);
    const right = loadoutPalm(rightArm, rig.limb);
    const weaponKind = weapon.look === 'sword' && weapon.tone === 'green' ? 'rapier' : weapon.look;
    const blade = weapons[weaponKind];
    const offhandGrip = offhandGrips[offhand.look];
    const {propScale} = rig;

    paintLoadoutHand(art, p, leftArm, left, rig.limb, !!blade);
    paintLoadoutHand(art, p, rightArm, right, rig.limb, !!offhandGrip);
    if (blade) {
      loadoutSocket(ctx, weaponGrips[weaponKind], left, propScale, () => {
        const material = ['bow', 'staff'].includes(weapon.look) ?
          wash(47, 45, 80, 129, weapon.light, weapon.base, weapon.dark) :
          wash(50, 51, 82, 132, weapon.base, weapon.light, weapon.dark, weapon.base);
        path(blade[0], material, ink, outlineInk);
        if (blade[1]) path(blade[1], weapon.dark, ink, 1.9);
        path(blade[2], null, weapon.light, edgeInk);
      });
      paintLoadoutHand(art, p, leftArm, left, rig.limb, true, true);
    }
    if (offhandGrip) {
      loadoutSocket(ctx, offhandGrip, right, propScale, () => paintLoadoutOffhand(art, offhand));
      if (offhand.look !== 'shield') paintLoadoutHand(art, p, rightArm, right, rig.limb, true, true);
    }
  }

  function paintLoadout(ctx, art, p, v, form, age, cover) {
    const {path, wash} = art;
    const rig = loadoutRig(v, form, age);
    const fabric = v.clothing_color && v.clothing_color !== 'auto' ? p.outfit : p.armor;
    const trousers = {
      light: mix(fabric.light, fabric.dark, .57), base: fabric.dark, dark: mix(fabric.dark, ink, .64),
    };
    const drawHead = (draw) => loadoutSocket(ctx, form.points.jawFloor, rig.throat, rig.headScale, draw);

    if (p.weapon.look === 'bow') paintLoadoutBowstring(ctx, art, p.weapon, rig);
    if (p.cloak.look && p.cloak.look !== 'bare') paintLoadoutCape(art, p, rig);
    if (p.offhand.look === 'quiver') {
      const shoulder = rig.arms[1].shoulder;
      const top = offset(shoulder, 14 * rig.limb, -40 * rig.limb);
      const bottom = offset(shoulder, -12 * rig.limb, 24 * rig.limb);
      path(`M${offset(top, -6, 0)}L${offset(top, 6, 3)} ${offset(bottom, 5, 4)}
        ${offset(bottom, -5, 0)}Z`, wash(...top, ...bottom, p.offhand.light, p.offhand.base, p.offhand.dark), ink, edgeInk);
      path(`M${offset(top, -3, 1)}l5,-18M${offset(top, 1, 2)}l10,-18M${offset(top, 5, 3)}l11,-13`, null, p.offhand.light, edgeInk);
    }
    drawHead(() => paintBehindHead(ctx, art, p, v, form, cover));

    for (let side = 1; side >= 0; side--) {
      const leg = rig.legs[side];
      paintLimb(art, limbRails(leg.hip, leg.knee, leg.ankle, [15.5, 10.5, 7.5], rig.limb), trousers, false);
      paintLoadoutBoot(ctx, art, p, leg, rig.limb, side ? 1 : -1);
      const arm = rig.arms[side];
      paintLimb(art, limbRails(arm.shoulder, arm.elbow, arm.wrist, [11.5, 8.5, 6.2], rig.limb), fabric, true);
    }
    paintLoadoutTorso(ctx, art, p, v, form, rig, fabric);
    drawHead(() => paintHead(ctx, art, p, v, form, age, cover));
    loadoutGear(ctx, art, p, rig);
  }

  function prepare(ctx, canvas) {
    ctx.setTransform(canvas.width / size, 0, 0, canvas.height / size, 0, 0);
    ctx.clearRect(0, 0, size, size);
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    return drawing(ctx);
  }

  function render(portrait, loadout, picture, hero) {
    if (typeof Path2D !== 'function') return false;
    const ctx = portrait.getContext('2d');
    const loadoutContext = loadout?.getContext('2d');
    if (!ctx || (loadout && !loadoutContext)) return false;
    const root = window.BrackenreachMeshHead?.family?.(hero.visual.race) || hero.visual.race;
    const similar = {drow:'elf','half-elf':'elf',githyanki:'elf',githzerai:'elf',
      orc:'half-orc',kobold:'dragonborn',lizardfolk:'dragonborn',goblin:'gnome',kender:'halfling'};
    const v = {...hero.visual, race:Object.hasOwn(similar,root) ? similar[root] : root};
    const p = palette(picture, v.lighting);
    const age = ages[picture.dataset.lifeStage] || ages.adult;
    const form = figure(v, age);
    const cover = headgear(p.headwear, form);
    const art = prepare(ctx, portrait);
    paintBehindHead(ctx, art, p, v, form, cover);
    clothes(ctx, art, p, v, age, form);
    paintHead(ctx, art, p, v, form, age, cover);
    if (loadoutContext) paintLoadout(loadoutContext, prepare(loadoutContext, loadout), p, v, form, age, cover);
    return true;
  }

  return {render};
})();
