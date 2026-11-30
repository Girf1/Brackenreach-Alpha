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
    jaw: [-11, 1, 3], chinSide: [-5, 3, 0], lowerCheek: [-6, 1, 0],
    mouthCorner: [-2, 2, 0],
  });
  const squareJaw = target({chin: [0, 1, 2], jawFloor: [0, 2, 1]}, {
    jaw: [10, 3, 4], chinSide: [8, 1, 1], lowerCheek: [6, 1, 1], mouthCorner: [2, 0, 1],
    cheek: [3, 1, 0], brow: [0, 1, 2],
  });
  const softFace = target({philtrum: [0, -4, 0], lip: [0, -6, 0], lowerLip: [0, -6, 0],
    chin: [0, -10, 0], jawFloor: [0, -9, 0]}, {
    cheekEdge: [4, 1, 0], cheek: [4, 0, 3], lowerCheek: [5, -3, 3], jaw: [3, -6, 4],
    mouthCorner: [0, -6, 0], chinSide: [1, -10, 0], lidTop: [0, -1, 0],
  });
  const longFace = target({crown: [0, -5, 1], noseBase: [0, 3, 0], philtrum: [0, 5, 0],
    lip: [0, 7, 1], lowerLip: [0, 8, 1], chin: [0, 14, 1], jawFloor: [0, 12, 0]}, {
    forehead: [-4, -4, 0], cheekEdge: [-5, 2, 1], cheek: [-4, 2, 1], lowerCheek: [-4, 6, 0],
    jaw: [-4, 10, 0], mouthCorner: [-1, 7, 0], chinSide: [-2, 13, 0], noseSide: [0, 3, 0],
  });
  const highCheek = target({bridge: [0, -2, 3], noseRoot: [0, 0, 3]}, {
    forehead: [5, -1, 1], brow: [0, -2, 1], cheek: [2, -6, 4], lowerCheek: [-3, 0, -2],
    cheekEdge: [1, -1, 1], canthusOut: [1, -2, 0],
  });
  const youngFace = target({crown: [0, -5, 0], noseRoot: [0, 3, -3], nose: [0, -1, -10], noseBase: [0, -3, -3],
    philtrum: [0, -4, 0], lip: [0, -7, -1], lowerLip: [0, -7, -2], chin: [0, -12, -3], jawFloor: [0, -10, 0]}, {
    forehead: [3, -2, 0], eye: [1, 1, 1], lidTop: [1, -2, 1], lidBottom: [1, 3, 0],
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

  const lineage = {
    elf: [[narrowJaw, .25], [highCheek, .28]],
    dwarf: [[squareJaw, .38], [softFace, .25]],
    halfling: [[softFace, .32]],
    gnome: [[narrowJaw, .19], [softFace, .12]],
    'half-orc': [[squareJaw, .36], [highCheek, .12]],
    dragonborn: [[squareJaw, .25], [highCheek, .20]],
    tiefling: [[highCheek, .25]],
  };

  function mix(first, second, amount) {
    const channels = [1, 3, 5].map((offset) => {
      const a = parseInt(first.slice(offset, offset + 2), 16);
      const b = parseInt(second.slice(offset, offset + 2), 16);
      return Math.round(a + (b - a) * amount).toString(16).padStart(2, '0');
    });
    return `#${channels.join('')}`;
  }

  function translucent(color, alpha) {
    const channels = [1, 3, 5].map((offset) => parseInt(color.slice(offset, offset + 2), 16));
    return `rgba(${channels.join(', ')}, ${alpha})`;
  }

  function illumination(a, b, c) {
    const u = b.map((part, i) => part - a[i]);
    const v = c.map((part, i) => part - a[i]);
    const n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
    const facing = n[2] < 0 ? -1 : 1;
    return Math.max(0, facing * n.reduce((sum, part, i) => sum + part * light[i], 0) / (Math.hypot(...n) || 1));
  }

  function palette(picture) {
    const styles = getComputedStyle(picture);
    const color = (name) => styles.getPropertyValue(`--${name}`).trim();
    const material = (slot) => {
      const node = picture.querySelector(`.piece-${slot}`);
      const colors = getComputedStyle(node);
      return {look: node.dataset.look, tone: node.dataset.tone, base: colors.getPropertyValue('--gear').trim(),
        dark: colors.getPropertyValue('--gear-dark').trim(), light: colors.getPropertyValue('--gear-glint').trim()};
    };
    return {
      skin: color('skin'), skinLight: color('skin-light'), skinDeep: mix(color('skin-shade'), cool, .22),
      hair: color('hair'), hairLight: color('hair-light'), hairDeep: mix(color('hair'), ink, .66),
      cloth: color('class-light'), clothDeep: color('class-dark'), accent: color('school'),
      outfit: {base: color('outfit-mid'), dark: color('outfit-dark'), light: color('outfit-light')},
      armor: material('armor'), headwear: material('head'), cloak: material('cloak'), accessory: material('accessory'),
      weapon: material('weapon'), offhand: material('offhand'), boots: material('boot'),
    };
  }

  function figure(visual, age) {
    const morphs = [...(faceProfiles[visual.face] || faceProfiles.oval), ...(lineage[visual.race] || []),
      [youngFace, age.development]];
    const model = Object.fromEntries(Object.entries(baseHead).map(([name, neutral]) => [
      name, neutral.map((value, axis) => morphs.reduce((result, [shape, weight]) =>
        result + (shape[name][axis] - value) * weight, value)),
    ]));
    const cos = Math.cos(yaw);
    const sin = Math.sin(yaw);
    const project = ([x, y, z]) => {
      const depth = z * cos - x * sin;
      return [147 + x * cos + z * sin, 127 + age.drop + y - depth * cameraPitch];
    };
    const points = Object.fromEntries(Object.entries(model).map(([name, point]) => [name, project(point)]));
    return {model, points, project};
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
    paintNeck(art, p, form, age);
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

  function faceOutline(f) {
    return `M${f.crown}Q${offset(f.foreheadFar, 10, -21)} ${f.templeFar}
      Q${offset(f.cheekEdgeFar, 5, -13)} ${f.cheekEdgeFar}
      Q${offset(f.earHingeFar, 3, 20)} ${f.jawFar}
      C${f.chinSideFar} ${offset(f.chin, 10, 3)} ${f.chin}
      C${offset(f.chin, -11, 1)} ${f.chinSide} ${f.jaw}
      Q${offset(f.earHinge, -2, 22)} ${f.cheekEdge}
      Q${offset(f.temple, -1, 29)} ${f.temple}
      Q${offset(f.forehead, -16, -13)} ${f.crown}Z`;
  }

  function facePlanes({path, wash}, p, {model, points: f}) {
    const upperKey = illumination(model.forehead, model.brow, model.bridge);
    const cheekKey = illumination(model.eye, model.cheek, model.noseSide);
    const lightSkin = mix(p.skin, p.skinLight, .47 + upperKey * .25);
    const cheekLight = mix(p.skin, p.skinLight, .26 + cheekKey * .20);
    const reflected = mix(p.skin, mix(p.skinDeep, '#68768e', .23), .52);
    const cheekWarm = mix(p.skin, '#bd766b', .15);
    const nearTurn = mix(p.skin, p.skinDeep, .37);

    path(`M${f.crown}Q${offset(f.forehead, -17, -17)} ${f.temple}
      Q${offset(f.cheekEdge, -8, -5)} ${f.cheekEdge}
      Q${offset(f.earHinge, -4, 16)} ${f.jaw}L${f.chin}
      Q${offset(f.lowerCheek, 3, 20)} ${f.lowerCheek}
      Q${offset(f.cheek, -12, 10)} ${offset(f.cheek, -11, -4)}
      Q${offset(f.brow, -20, 6)} ${f.brow}Q${offset(f.forehead, 28, -10)} ${f.crown}Z`,
      wash(...f.forehead, ...f.jaw, nearTurn, p.skin, nearTurn, reflected));
    path(`M${f.forehead}Q${offset(f.crown, 4, -4)} ${f.foreheadFar}
      Q${offset(f.browFar, 8, -14)} ${f.bridge}
      Q${offset(f.brow, -6, -8)} ${offset(f.temple, 12, 2)}
      Q${offset(f.forehead, -9, -2)} ${f.forehead}Z`,
      wash(...f.forehead, ...f.browFar, lightSkin, mix(lightSkin, p.skin, .47), p.skin));
    path(`M${offset(f.canthusOut, -3, 7)}Q${offset(f.eye, -1, 11)} ${offset(f.canthusIn, -1, 6)}
      Q${offset(f.noseSide, 2, 1)} ${offset(f.noseSide, -4, 7)}
      Q${offset(f.mouthCorner, -9, -4)} ${f.lowerCheek}
      Q${offset(f.cheek, -9, 20)} ${offset(f.canthusOut, -3, 7)}Z`,
      wash(...f.canthusOut, ...f.lowerCheek, cheekLight, cheekWarm, p.skin));
    path(`M${f.foreheadFar}Q${offset(f.templeFar, 19, -19)} ${f.templeFar}
      L${f.cheekEdgeFar}Q${offset(f.jawFar, 12, -9)} ${f.jawFar}
      Q${offset(f.chinSideFar, 14, 7)} ${f.chin}
      Q${offset(f.lowerLip, 13, 10)} ${f.lowerCheekFar}
      Q${offset(f.cheekFar, 2, -1)} ${f.canthusOutFar}
      Q${offset(f.browFar, 2, -13)} ${f.foreheadFar}Z`,
      wash(...f.foreheadFar, ...f.jawFar, p.skin, mix(p.skin, p.skinDeep, .44), reflected));
    path(`M${f.jaw}Q${f.chinSide} ${f.jawFloor}Q${f.chinSideFar} ${f.jawFar}
      Q${offset(f.chinSideFar, 13, 10)} ${f.chin}Q${offset(f.chinSide, -8, 7)} ${f.jaw}Z`,
      wash(...f.jawFloor, ...offset(f.chin, 0, 5), p.skin, nearTurn));

    path(`M${offset(f.temple, 4, 1)}Q${offset(f.forehead, -13, -2)} ${offset(f.forehead, 5, -7)}
      M${offset(f.cheekEdge, 2, 0)}Q${offset(f.earHinge, -1, 10)} ${offset(f.jaw, 3, -4)}`,
      null, mix(cheekLight, '#a9adc9', .29), detailInk);
  }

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
    path(`M${offset(left, -2, -8)}Q${offset(brow, -4, -8)} ${offset(right, 1, -6)}
      l-1 3Q${offset(brow, -4, -3)} ${offset(left, -2, -5)}Z`, mix(p.hair, p.skinDeep, .66));
    const eyeShape = path(`${upper}Q${lidBottom} ${left}Z`,
      wash(x, y - 6, x, y + 7, '#b49e90', '#eddfc9'));
    ctx.save();
    ctx.clip(eyeShape);
    const pupilX = x + span * .13;
    const pupilY = y - 1;
    const irisWidth = Math.min(6.6, span * .4);
    const irisHeight = Math.max(4.9, rise * .65);
    oval(pupilX, pupilY, irisWidth, irisHeight, mix(iris, ink, .45));
    oval(pupilX, pupilY + .6, irisWidth * .85, irisHeight * .82, wash(pupilX, pupilY - 5, pupilX, pupilY + 5,
      mix(iris, ink, .4), iris, mix(iris, warm, .42)));
    oval(pupilX, pupilY - .3, irisWidth * (v.race === 'dragonborn' ? .31 : .53), irisHeight * .71, ink);
    oval(pupilX - 1.65, pupilY - 2.1, near ? 1.55 : 1.18, near ? 1.2 : .9, '#fff6df');
    ctx.restore();

    path(upper, null, mix(p.skinDeep, ink, .7), near ? edgeInk + .31 : edgeInk);
    path(`M${between(left, lidBottom, .38)}Q${offset(lidBottom, 0, 2)} ${between(right, lidBottom, .33)}`,
      null, mix(p.skin, p.skinDeep, .46), detailInk);
    if (age === ages.elder) {
      path(`M${offset(left, -3, 2)}q1 3 6 5M${offset(lidBottom, -6, 4)}q5 3 12 1`,
        null, mix(p.skinDeep, p.skin, .41), detailInk);
    }
  }

  function noseAndMouth({path, oval, wash}, p, v, f) {
    const [nx, ny] = f.nose;
    const [bx, by] = f.bridge;
    const seam = mix(p.skinDeep, ink, .36);
    const upperLip = mix(p.skinDeep, '#9a5660', .26);
    const lowerLip = mix(p.skin, '#c38484', .26);
    const lipJoin = `M${f.mouthCorner}Q${offset(f.lip, 1, 5)} ${f.mouthCornerFar}`;

    path(`M${offset(f.bridge, 0, 7)}Q${offset(f.noseRoot, 7, 1)} ${offset(f.nose, 4, -2)}
      Q${offset(f.noseSideFar, 6, -2)} ${f.noseSideFar}
      Q${offset(f.noseBase, 5, 2)} ${f.noseBase}
      Q${offset(f.noseSide, 1, 2)} ${f.noseSide}
      Q${offset(f.noseRoot, 0, 12)} ${offset(f.bridge, 0, 7)}Z`,
      wash(bx - 3, by, nx + 4, ny + 9, p.skin, mix(p.skin, p.skinDeep, .31), p.skinDeep));
    path(`M${offset(f.bridge, -3, 8)}Q${offset(f.noseRoot, -5, 3)} ${offset(f.nose, -4, -4)}
      Q${offset(f.nose, -4, -1)} ${offset(f.noseSide, -1, -2)}
      Q${offset(f.noseRoot, -9, 3)} ${offset(f.bridge, -3, 8)}Z`,
      wash(...f.bridge, ...f.nose, p.skin, mix(p.skin, p.skinLight, .52), mix(p.skin, p.skinLight, .35)));
    path(`M${offset(f.noseSide, -3, 1)}q4 4 7 0M${offset(f.noseBase, 2, 0)}Q${offset(f.noseSideFar, -3, -1)} ${offset(f.noseSideFar, 1, 1)}
      M${offset(f.philtrum, 0, -1)}l-1 2`, null, seam, edgeInk);
    oval(nx - 4, ny - 3.2, 3.6, 1.45, mix(p.skinLight, warm, .17), null, 1, -.24);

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

  function muzzle({path, oval, wash}, p, {model, points: f, project}) {
    const [nx, ny, nz] = model.nose;
    const ridge = project([nx + 12, ny - 10, nz + 27]);
    const tip = project([nx + 29, ny + 6, nz + 72]);
    const mouthTip = project([nx + 30, ny + 20, nz + 62]);
    const chinTip = project([nx + 19, ny + 31, nz + 43]);
    const nostril = project([nx + 18, ny + 4, nz + 69]);
    const border = `M${offset(f.cheek, -2, 11)}Q${offset(f.noseSide, -6, -10)} ${ridge}
      Q${offset(tip, -6, -14)} ${tip}Q${offset(tip, 4, 7)} ${mouthTip}
      Q${offset(chinTip, 17, 3)} ${chinTip}Q${f.chinSideFar} ${f.chin}
      Q${offset(f.jaw, 12, 1)} ${offset(f.cheek, -2, 11)}Z`;
    path(border, wash(...ridge, ...f.chin, mix(p.skin, p.skinLight, .63), p.skin, p.skinDeep), ink, outlineInk);
    path(`M${f.lowerCheek}Q${offset(f.lip, 3, -3)} ${mouthTip}Q${offset(chinTip, 15, 4)} ${chinTip}
      Q${f.chinSideFar} ${f.chin}Q${offset(f.lowerCheek, -4, 16)} ${f.lowerCheek}Z`, mix(p.skin, p.skinDeep, .46));
    path(`M${f.lowerCheek}Q${offset(f.lip, 3, -3)} ${mouthTip}`, null, mix(p.skinDeep, ink, .55), edgeInk);
    oval(nostril[0], nostril[1], 4.1, 2, p.skinDeep, null, 1, -.22);
    for (const [sx, sy] of [offset(f.cheek, -6, -5), offset(f.cheek, 4, 1), offset(f.cheek, 13, 8),
      offset(f.cheekFar, -1, -7), offset(f.cheekFar, -3, 2)]) {
      path(`M${sx} ${sy}l4-3 5 2-3 4-4 1Z`, mix(p.skin, p.skinDeep, .54), mix(p.skin, p.skinLight, .44), detailInk - .14);
    }
    path(`M${offset(ridge, 5, -1)}Q${offset(tip, -14, -11)} ${offset(tip, -5, -4)}
      M${offset(f.chin, 3, -6)}Q${offset(chinTip, -8, -2)} ${offset(chinTip, -2, -2)}`,
      null, mix(p.skinLight, warm, .16), edgeInk - .4);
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
    const border = faceOutline(f);
    const outline = path(border, wash(...f.forehead, ...f.jawFar, mix(p.skin, p.skinLight, .32),
      p.skin, mix(p.skin, p.skinDeep, .39)));
    ctx.save();
    ctx.clip(outline);
    facePlanes(art, p, form);
    if (cover.shadow !== undefined) {
      const cast = mix(p.skin, p.skinDeep, .60);
      path(`M0 0H320L320 ${cover.shadow + 8}Q${offset(f.bridge, 7, 17)} 0 ${cover.shadow + 11}Z`,
        wash(0, cover.shadow - 7, 0, cover.shadow + 16,
          translucent(cast, .7), translucent(cast, .24), translucent(cast, 0)));
    }
    eye(ctx, art, p, v, age, f, true);
    eye(ctx, art, p, v, age, f, false);
    if (v.race !== 'dragonborn') noseAndMouth(art, p, v, f);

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
      path(`M${offset(f.lowerCheek, -9, -6)}l5 10m-8-8 4 8`,
        null, mix(p.skin, p.skinDeep, .51), detailInk);
    }
    ctx.restore();
    path(border, null, mix(p.skinDeep, ink, .6), outlineInk);
    if (v.race === 'dragonborn') muzzle(art, p, form);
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

  function ropeLocks(ctx, {path, wash}, p) {
    const shadow = mix(p.hair, p.hairDeep, .70);
    for (const [x, y, tilt, length] of [[91, 76, .22, 140], [79, 104, .19, 120], [108, 86, .12, 117],
      [196, 72, -.12, 130], [209, 90, -.18, 139], [221, 103, -.21, 110]]) {
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(tilt);
      const drop = `M-7 3q3-11 11-7c10 3 8 29 8 46q1 17-1 30
        Q11 ${length - 20} 8 ${length - 9}q-2 13-9 8-5-4-5-18
        Q-8 76-8 53-11 22-7 3Z`;
      path(drop, wash(-8, 47, 12, 48, shadow, p.hair, mix(p.hair, p.hairLight, .37), p.hair, p.hairDeep), ink, 1.2);
      for (let i = 17; i < length - 12; i += 11) {
        const offset = i % 3;
        path(`M${-5 + offset} ${i}q3-1 7 2m-5 2q2 0 4 1`, null, mix(p.hair, p.hairLight, .52), .85);
      }
      path(`M-3 16q-3 17-1 29m1 5q0 13 1 22m-1 7q1 12 2 17m-.9 5q.5 5 0 ${Math.max(2, length - 114)}`,
        null, mix(p.hair, p.hairLight, .48), 1.05);
      ctx.restore();
    }
  }

  function frontHair(ctx, art, p, v) {
    const {path, wash} = art;
    const hair = hairlines[v.hair || 'swept'];
    if (hair && v.race !== 'dragonborn') {
      if (v.hair === 'undercut') {
        path('M91 87q18-20 38-23l-13 47-16 26-14 2q-3-29 5-52Z', mix(p.hair, p.skin, .47), p.skinDeep, 1.15);
        path('M91 114q9-11 22-20m-25 25q14-12 20-16m-20 22q9-8 16-11m-14 18 9-9', null, mix(p.hairDeep, p.hair, .6), 1.2);
      }
      if (v.hair === 'locs') ropeLocks(ctx, art, p);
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
      ctx.restore();
      path(hair, null, ink, 2.15);
    }
  }

  function hatShape(form, cap) {
    const {model, project} = form;
    const y = model.brow[1] - (cap ? 7 : 16);
    const brimRadius = cap ? 83 : 102;
    const point = (x, up, z) => project([x, y + up + x * .05, z]);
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

  function hoodShape({points: f}) {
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
    const open = `M${upper}Q${nearUpper} ${nearOpening}
      Q${offset(nearOpening, -2, 27)} ${offset(nearHem, 13, -14)}
      Q${innerHem} ${offset(farHem, -16, -15)}
      Q${offset(farOpening, 2, 22)} ${farOpening}Q${farUpper} ${upper}Z`;
    const shell = `M${peak}Q${offset(nearUpper, -25, -7)} ${nearOutside}
      Q${offset(nearOutside, -1, 37)} ${nearHem}
      Q${offset(innerHem, -10, 13)} ${farHem}
      Q${offset(farOutside, -3, 33)} ${farOutside}
      Q${offset(farUpper, 26, -7)} ${peak}Z`;
    return {look: 'hood', peak, nearOutside, farOutside, nearHem, farHem, nearOpening, farOpening, upper, nearUpper,
      farUpper, innerHem, shell, hairMask: open, faceMask: open, shadow: f.brow[1] - 3};
  }

  function helmShape({points: f}) {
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
    const mask = `M0 ${nearGuard[1]}L${nearGuard}L${offset(nearGuard, 16, 6)}
      L${offset(f.brow, -17, -3)}Q${front} ${offset(f.browFar, 15, -4)}
      L${offset(farGuard, -13, -7)}L${farGuard}H320V320H0Z`;
    return {look: 'helm', crest, nearWing, farWing, nearGuard, front, shell, hairMask: mask, shadow: f.brow[1]};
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
      const {peak, nearOutside, farOutside, nearHem, farHem, nearOpening, farOpening, upper, nearUpper, farUpper,
        innerHem} = cover;
      path(`M${peak}Q${offset(nearUpper, -25, -7)} ${nearOutside}
        Q${offset(nearOutside, -1, 37)} ${nearHem}L${offset(nearHem, 13, -14)}
        Q${offset(nearOpening, -2, 27)} ${nearOpening}Q${nearUpper} ${upper}Z`,
        wash(...nearUpper, ...nearHem, material.light, material.base, material.dark), ink, edgeInk);
      path(`M${upper}Q${farUpper} ${farOpening}
        Q${offset(farOpening, 2, 22)} ${offset(farHem, -16, -15)}
        L${farHem}Q${offset(farOutside, -3, 33)} ${farOutside}
        Q${offset(farUpper, 26, -7)} ${peak}Z`,
        wash(...farUpper, ...farHem, material.base, material.dark, material.base), ink, edgeInk);
      path(`M${nearHem}Q${offset(innerHem, -10, 13)} ${farHem}
        L${offset(farHem, -16, -15)}Q${innerHem} ${offset(nearHem, 13, -14)}Z`,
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

  function crownLayer(ctx, form, draw) {
    // Hair is fitted at the cranium anchor. Face morphs never stretch the template.
    ctx.save();
    ctx.translate(form.points.crown[0] - 144.3, form.points.crown[1] - 50.8);
    draw();
    ctx.restore();
  }

  function paintBehindHead(ctx, art, p, v, form, cover) {
    crownLayer(ctx, form, () => horns(ctx, art, p, v));
    ctx.save();
    if (cover.hairMask) ctx.clip(art.path(cover.hairMask));
    crownLayer(ctx, form, () => rearHair(ctx, art, p, v));
    ctx.restore();
    if (cover.look === 'hood') {
      art.path(cover.shell, art.wash(...cover.peak, ...cover.nearHem, p.headwear.base,
        p.headwear.dark, '#28283d'), ink, outlineInk);
    }
  }

  function paintNeck({path, wash}, p, form, age) {
    const f = form.points;
    const root = between(f.jaw, f.chinSide, .16);
    const farRoot = between(f.jawFar, f.chinSideFar, .22);
    const collarNear = [125, 217 + age.drop * .45];
    const collarFar = [184, 213 + age.drop * .45];
    const base = [160, 249 + age.drop * .45];
    path(`M${root}Q${f.jawFloor} ${farRoot}
      Q${offset(f.chinSideFar, -8, 11)} ${collarFar}Q177 234 ${base}
      L${collarNear}Q136 202 ${root}Z`,
      wash(...root, ...collarFar, p.skinDeep, p.skin, p.skinDeep), ink, edgeInk);
    path(`M${root}Q${f.jawFloor} ${farRoot}Q${offset(f.chinSideFar, -4, 6)} ${offset(f.chinSideFar, 3, 14)}
      Q${offset(f.chin, -15, 13)} ${offset(f.jaw, 12, 18)}Z`,
      wash(...f.jaw, ...base, mix(p.skinDeep, ink, .22), mix(p.skin, p.skinDeep, .45), p.skin));
    path(`M${offset(f.jaw, 15, 23)}Q142 213 155 222`, null, mix(p.skin, p.skinLight, .42), detailInk);
  }

  function paintHead(ctx, art, p, v, form, age, cover) {
    ctx.save();
    if (cover.faceMask) ctx.clip(art.path(cover.faceMask));
    face(ctx, art, p, v, form, age, cover);
    if (v.adornment === 'spectacles') spectacles(art, form);
    ctx.restore();

    const f = form.points;
    ctx.save();
    if (cover.hairMask) ctx.clip(art.path(cover.hairMask));
    // Bangs can cross the forehead. The protected face below follows the rig.
    const faceKeepout = `M0 0H320V320H0Z M${offset(f.canthusOut, -2, -4)}
      Q${offset(f.bridge, 0, -1)} ${offset(f.canthusOutFar, 4, -5)}
      L${offset(f.cheekEdgeFar, 1, 0)}Q${offset(f.jawFar, 5, 4)} ${offset(f.chin, 0, 3)}
      Q${offset(f.jaw, -5, 2)} ${offset(f.cheekEdge, -1, 3)}Z`;
    ctx.clip(art.path(faceKeepout), 'evenodd');
    crownLayer(ctx, form, () => frontHair(ctx, art, p, v));
    ctx.restore();
    paintHeadgear(ctx, art, p, form, cover);
  }

  const weapons = {
    sword: ['M66 161 47 62l7-25 13 19 12 101Z', 'M58 156l23-5 3 8-22 6-4-3Zm10 6 8-2 7 27-8 4Z', 'M55 53l19 100'],
    rapier: ['M70 158 52 46l2-13 5 12 18 112Z', 'M64 150q-8 12 6 19l9-6q-16-1-9-12Zm8 11 7-2 6 24-8 3Z', 'M55 46l18 105'],
    dagger: ['M69 158 53 112l3-17 14 10 11 50Z', 'm62 157 24-7 3 8-23 8Zm7 7 10-3 7 22-10 5Z', 'M59 108l15 45'],
    axe: ['M59 73q27 3 37-19l-2 47q-11 9-27 3Z', 'm52 61 8-3 32 169-9 2Z', 'M72 81q16-1 21-12'],
    hammer: ['M33 70l9-23 38-6 17 9-3 27-41 12Z', 'm62 71 10-2 21 151-10 1Z', 'M44 53l36-7 10 7'],
    staff: ['M65 64 51 48 62 24l18 11-3 27Z', 'm65 60 9 2 8 224-7 3Z', 'm68 28-10 19 14 13m-3 17 7 3m-7 8 7 3'],
    spear: ['M65 67 59 47l13-24 10 25-9 21Z', 'm66 65 8 1 11 214-8 4Z', 'M72 30l1 29m-6 21 9 2'],
    bow: ['M54 51q-8 33 20 69 16 31-2 49 29 46 8 82l-12 12q20-47-6-87 17-29-1-57-29-43-7-68Z', '', 'M54 51 68 263'],
  };

  function loadoutGear({path, oval, wash}, p) {
    const {weapon, offhand} = p;
    const blade = weapons[weapon.look === 'sword' && weapon.tone === 'green' ? 'rapier' : weapon.look];
    if (blade) {
      const material = ['bow', 'staff'].includes(weapon.look) ?
        wash(47, 45, 80, 129, weapon.light, weapon.base, weapon.dark) :
        wash(50, 51, 82, 132, weapon.base, weapon.light, weapon.dark, weapon.base);
      path(blade[0], material, ink, 2.1);
      if (blade[1]) path(blade[1], weapon.dark, ink, 1.9);
      path(blade[2], null, weapon.light, 1.45);
    }
    if (offhand.look === 'shield') {
      const circular = offhand.tone === 'bronze';
      const metal = wash(225, 137, 258, 194, offhand.light, offhand.base, offhand.dark);
      if (circular) {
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
    oval(78, 167, 6.2, 8.8, wash(74, 161, 82, 173, p.skinLight, p.skin, p.skinDeep), ink, 1.6, -.2);
    path('M74 165q4-3 9-1m-9 4q5-2 9-1', null, p.skinDeep, 1.2);
    if (p.accessory.look === 'ring') path('M79 164l3 3', null, p.accessory.light, 2.1);
  }

  function loadoutHead(ctx, draw) {
    ctx.save();
    ctx.translate(98, 24);
    ctx.scale(.405, .412);
    draw();
    ctx.restore();
  }

  function paintLoadout(ctx, art, p, v, form, age, cover) {
    const {path, oval, wash} = art;
    const build = shoulderWidths[v.build] || 1;
    const high = {elf: 1.02, dwarf: .88, halfling: .83, gnome: .85, 'half-orc': 1.03, dragonborn: 1.02};
    const body = {elf: .95, dwarf: 1.12, halfling: .91, gnome: .90, 'half-orc': 1.12, dragonborn: 1.1};
    const fabric = v.clothing_color && v.clothing_color !== 'auto' ? p.outfit : p.armor;
    const trousers = wash(106, 182, 196, 272, mix(fabric.base, fabric.dark, .35), fabric.dark, '#312d3a');
    const calf = wash(103, 210, 171, 268, fabric.light, fabric.base, fabric.dark);
    const boot = p.boots;
    ctx.save();
    ctx.translate(160, 289);
    ctx.scale(body[v.race] || 1, (high[v.race] || 1) * age.bodyHeight);
    ctx.translate(-160, -289);
    loadoutHead(ctx, () => paintBehindHead(ctx, art, p, v, form, cover));
    if (p.cloak.look && p.cloak.look !== 'bare') {
      path('M108 120q41-25 92-11 30 44 49 156l-49 13-48-29-66 27-20-16q35-79 42-140Z',
        wash(101, 137, 222, 266, p.cloak.light, p.cloak.dark, '#312537'), ink, 2.4);
      path('M109 143q8 9 10-6l-6 62-12 54-24 12 26-56ZM205 126q30 41 35 125l-28-27q4-54-7-98Z', p.cloak.base);
      path('M81 252q22-37 26-82m108 21q17 27 21 49', null, mix(p.cloak.base, p.cloak.light, .60), 1.4);
    }
    if (p.offhand.look === 'quiver') {
      path('M180 139 211 73l9 1-27 71Z', p.offhand.dark, ink, 2);
      path('M209 89l11-25m-7 22 12-20m-18 20 7-24', null, p.offhand.light, 1.8);
    }
    path('M117 165q43 9 85 4l-7 48 13 43 -22 11 -19 -34 -16 -39 -16 21 -14 46 -26 -5 10 -39Z', trousers, ink, 2.4);
    path('M121 184q14-3 27 3l-18 29-14 41-11-2 9-41Zm52 3 20-6-4 38 12 36-12 5q-16-32-16-73Z', calf);
    path('M111 223q7-5 17-7m51 6q9 2 14-3m-78 22q4-4 7-10m67 2q3 8 7 12', null, mix(fabric.light, fabric.base, .45), 1.22);
    const bootBody = wash(93, 252, 211, 284, boot.dark, boot.base, boot.dark);
    if (boot.look === 'sandals') {
      path('M100 252 120 256l-9 20-12 5-23-1-1-7 19-7Zm87 8 21-6 2 13 20 10-2 7-29 2-15-8Z', p.skin, ink, 2.05);
      path('m96 260 18 10m-22-5 19 9m76-5 21-9m-19 14 23-8m-128 9 18 3m109 0 11 4', null, boot.base, 2.8);
    } else {
      const highBoot = boot.look === 'boots' || boot.look === 'greaves';
      path(highBoot ? 'M102 242q8 4 22 5l-9 27-10 9H81l-6-6 6-8 16-7Zm80 9 23-6 7 22 18 8q6 5-2 10l-32 2-11-6-5-14Z' :
        'M99 257 121 260l-7 19-11 6-20-2q-11-2-7-9l22-10Zm87 6 21-5 5 10 18 8q5 5-2 9l-31 2-13-7Z', bootBody, ink, 2.15);
      path('M83 272q4-2 16-3l9-11 8 2q1 15-8 19-13 2-26 0Zm105-7 15-5 7 11 13 7-21 3q-10-3-14-9Z', boot.base);
      path('m81 278 24 1m92 3 28-3m-119-16 10 2m73 2 17-4', null, boot.light, boot.look === 'greaves' ? 1.85 : 1.15);
      if (highBoot) {
        path('M102 247q10 4 20 4m62 4 19-5m-103 4 18 3m66 3 20-4', null, boot.light, boot.look === 'greaves' ? 1.9 : 1.22);
      }
    }
    const left = 109 - (build - 1) * 24;
    const right = 207 + (build - 1) * 24;
    path(`M${left} 115q-16 6-20 23l-14 14-3 16 12 7 16-15 12-13 11-19Z
      M${right} 116q15 4 24 24l14 15 8 18-14 12 -13 -15 -15 -13 -12 -22Z`,
      wash(left - 20, 142, right + 14, 165, fabric.base, fabric.dark, fabric.base, fabric.dark), ink, 2.15);
    path(`M${left + 1} 122q-9 5-14 15m-8 9-11 14m${right - left + 48} -21q14 8 19 21m-3-6 11 10`, null, fabric.light, 1.48);
    path('M74 158l11-4 7 10-8 10-13-6Zm153 8 11-8 11 9 2 9-13 7Z', fabric.dark, ink, 1.5);
    path('m76 158 8-3 5 6m139 5 9-7 10 10', null, fabric.light, 1.15);
    oval(234, 177, 7.6, 7.1, p.skin, ink, 1.5, .2);
    ctx.save();
    ctx.translate(94, 20);
    ctx.scale(.42, .478);
    clothes(ctx, art, p, v, age, form);
    ctx.restore();
    path('M116 172q41 8 83-1l-1 10q-39 8-83 0Z', p.accessory.look === 'belt' ? p.accessory.base : '#553b32', ink, 1.8);
    path('m148 175 14 1-1 8-13-1Z', p.accent, ink, 1.5);
    loadoutHead(ctx, () => paintHead(ctx, art, p, v, form, age, cover));
    loadoutGear(art, p);
    ctx.restore();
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
    const p = palette(picture);
    const v = hero.visual;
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
