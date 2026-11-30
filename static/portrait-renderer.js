'use strict';

window.BrackenreachPortrait = (() => {
  const size = 320;
  const ink = '#282130';
  const cool = '#4b4563';
  const warm = '#ffe3b5';
  const yaw = Math.PI / 9;
  const light = [-.53, -.47, .705];
  const shapeProfiles = {
    heart: [1.04, .80, .92], oval: [1, 1, 1], square: [1.04, 1.20, .96],
    angular: [1.07, .86, 1.02], round: [1.10, 1.13, .88], long: [.89, .91, 1.15],
  };
  const ages = {
    child: [.96, .84, .78, 19], teen: [.98, .95, .92, 7], adult: [1, 1, 1, 0], elder: [.97, 1.04, 1, 4],
  };
  const shoulderWidths = {slender: .86, balanced: 1, broad: 1.13, stout: 1.19};
  const jewelColors = {
    hazel: '#b28a52', amber: '#efae49', blue: '#79c8ea', green: '#94bc68',
    silver: '#c8d0d9', violet: '#b487e4', red: '#e57268', white: '#fff3d4',
  };

  // Shared 3D landmarks in head coordinates, with positive depth toward the viewer.
  const head = {
    crown: [0, -78, -10], forehead: [-42, -67, 30], crownFar: [40, -67, 21],
    temple: [-63, -36, -13], templeFar: [59, -36, 0],
    brow: [-30, -24, 42], browFar: [32, -27, 41], bridge: [0, -26, 51],
    eye: [-34, -10, 36], eyeFar: [32, -12, 37],
    cheek: [-54, 12, 25], cheekFar: [49, 8, 24],
    noseSide: [-11, 18, 46], nose: [1, 16, 65], noseFar: [10, 19, 50],
    lowerCheek: [-36, 34, 32], lowerCheekFar: [33, 32, 36],
    lip: [1, 39, 48], chin: [0, 65, 34],
    jaw: [-43, 45, -4], jawFar: [36, 41, 16],
  };
  function mix(first, second, amount) {
    const channels = [1, 3, 5].map((offset) => {
      const a = parseInt(first.slice(offset, offset + 2), 16);
      const b = parseInt(second.slice(offset, offset + 2), 16);
      return Math.round(a + (b - a) * amount).toString(16).padStart(2, '0');
    });
    return `#${channels.join('')}`;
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
    const [width, jaw, height] = shapeProfiles[visual.face] || shapeProfiles.oval;
    const [ageWidth, ageHeight, childJaw, down] = age;
    const racialWidth = {elf: .91, dwarf: 1.13, halfling: 1.04, gnome: .94, 'half-orc': 1.15, dragonborn: 1.09};
    const scale = [width * ageWidth * (racialWidth[visual.race] || 1), height * ageHeight];
    const model = Object.fromEntries(Object.entries(head).map(([name, [x, y, z]]) => {
      const lower = y > 32 ? jaw * childJaw : 1;
      return [name, [x * scale[0] * lower, y * scale[1], z]];
    }));
    const project = ([x, y, z]) => [147 + x * Math.cos(yaw) + z * Math.sin(yaw), 127 + down + y - z * .053];
    return {model, scale, points: Object.fromEntries(Object.entries(model).map(([name, point]) => [name, project(point)]))};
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

  function clothes(ctx, art, p, v, age) {
    const {path, oval, wash} = art;
    const {armor, cloak, accessory} = p;
    const styled = v.clothing_color && v.clothing_color !== 'auto';
    const formal = v.style === 'formal';
    const hard = armor.look === 'mail' || armor.look === 'plate';
    const garment = styled ? p.outfit : (armor.look === 'shirt' ? {base: p.cloth, dark: p.clothDeep, light: '#b8b9a0'} : armor);
    const shoulder = (shoulderWidths[v.build] || 1) * (v.race === 'dwarf' ? 1.13 : 1) * (age === ages.child ? .73 : 1);

    ctx.save();
    ctx.translate(160, age[3] * .45);
    ctx.scale(shoulder, 1);
    ctx.translate(-160, 0);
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
    path('M129 172q20 7 47 5l10 35q-9 24-27 36l-43-39Z',
      wash(123, 188, 173, 227, p.skinDeep, p.skin, p.skinDeep), ink, 1.9);
    path('M130 183q17 12 41 7l3 8q-20 16-48 0Z', mix(p.skinDeep, ink, .38));
    path('M128 204q15 13 29 17m11-4 9-12', null, mix(p.skin, p.skinLight, .39), 1.3);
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

  function silhouetteDetails(ctx, {path, oval, wash}, p, v) {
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
    if (p.headwear.look === 'hood') {
      path('M57 191Q48 118 73 77l26-38 42-17 43 20q44 20 57 72l7 80q-21 27-49 30l-22-13q-21 8-40 0l-17-11q-18 18-36 16Z',
        wash(69, 55, 241, 215, p.headwear.base, p.headwear.dark, '#28283d'), ink, 3);
      path('M63 191q-4-74 38-125l39-34 45 20q46 37 52 123l-23-11q-8 -74 -43 -90 -50 -27 -92 61Z',
        wash(74, 54, 214, 178, p.headwear.light, p.headwear.base, p.headwear.dark), ink, 1.4);
      path('M65 166Q68 91 142 40q46 11 68 47M81 68q18-15 33-18m80 29 17 25m-13 7q15 14 23 41', null,
        mix(p.headwear.base, p.headwear.light, .65), 1.3);
      path('M60 186q26 24 56 13l17-9q17 15 38 13l11-5 19 13q21-1 40-15-14 23-42 28l-20-12q-27 6-58-12-22 21-40 14Z',
        wash(67, 195, 199, 222, p.headwear.base, p.headwear.dark, '#28283d'));
      path('M62 187q19 25 46 16m84 2q22 11 45-8', null, p.headwear.light, 1.1);
    }
  }

  function facePlanes({path, wash}, p, {model, points: f}) {
    const key = mix(p.skin, p.skinLight, .44 + .35 * illumination(model.forehead, model.brow, model.bridge));
    const bounce = mix(p.skinDeep, '#68748a', .26);
    const warmth = mix(p.skin, '#c67467', .26);

    path(`M${f.crown}Q${f.forehead[0] + 9} ${f.forehead[1] - 7} ${f.forehead}
      Q${f.temple[0] + 15} ${f.temple[1] - 5} ${f.temple}
      L${f.cheek}Q${f.lowerCheek[0] - 7} ${f.lowerCheek[1]} ${f.jaw}
      L${f.chin}Q${f.lowerCheek[0] + 5} ${f.lowerCheek[1] + 13} ${f.lowerCheek}
      Q${f.cheek[0] + 1} ${f.cheek[1] + 2} ${f.cheek[0] + 2} ${f.cheek[1] - 11}
      Q${f.eye[0] - 25} ${f.eye[1] - 25} ${f.brow}Q${f.bridge[0] - 3} ${f.bridge[1] - 24} ${f.crown}Z`,
      wash(...f.forehead, ...f.jaw, p.skin, p.skinDeep, bounce));
    path(`M${f.forehead}Q${f.bridge[0] - 16} ${f.forehead[1] - 15} ${f.crownFar}
      Q${f.browFar[0] + 6} ${f.browFar[1] - 16} ${f.bridge}
      Q${f.brow[0] + 2} ${f.brow[1] - 10} ${f.brow[0] - 16} ${f.brow[1] + 1}
      Q${f.temple[0] + 15} ${f.temple[1] - 2} ${f.forehead}Z`,
      wash(...f.forehead, ...f.bridge, key, mix(key, p.skin, .42)));
    path(`M${f.eye[0] - 22} ${f.eye[1] + 11}Q${f.eye[0] + 5} ${f.eye[1] + 17} ${f.noseSide}
      Q${f.lip[0] - 23} ${f.lip[1] - 7} ${f.lowerCheek}
      Q${f.cheek[0] + 6} ${f.cheek[1] + 14} ${f.eye[0] - 22} ${f.eye[1] + 11}Z`,
      wash(...f.eye, ...f.lowerCheek, key, warmth));
    path(`M${f.crownFar}Q${f.templeFar[0] + 14} ${f.templeFar[1] - 21} ${f.templeFar}
      L${f.cheekFar}Q${f.jawFar[0] + 9} ${f.jawFar[1] - 14} ${f.jawFar}
      Q${f.chin[0] + 13} ${f.chin[1] + 7} ${f.chin}Q${f.lip[0] + 15} ${f.lip[1] + 14} ${f.lowerCheekFar}
      Q${f.eyeFar[0] + 12} ${f.eyeFar[1] + 11} ${f.browFar}
      Q${f.browFar[0] + 2} ${f.browFar[1] - 23} ${f.crownFar}Z`,
      wash(...f.crownFar, ...f.jawFar, p.skin, mix(p.skin, p.skinDeep, .55), bounce));
    path(`M${f.temple[0] + 4} ${f.temple[1] - 1}Q${f.forehead[0] - 10} ${f.forehead[1] - 5} ${f.forehead[0] + 7} ${f.forehead[1] - 7}
      M${f.cheek[0] + 2} ${f.cheek[1] + 5}Q${f.cheek[0] + 4} ${f.cheek[1] + 17} ${f.jaw[0] + 8} ${f.jaw[1] - 3}`,
      null, mix(p.skinLight, '#a9adc9', .29), 1.45);
    path(`M${f.lowerCheek[0] + 2} ${f.lowerCheek[1] - 7}q8 0 15-4m-19-1 12-4`,
      null, mix(p.skin, p.skinLight, .57), 1);
  }

  function eye(ctx, {path, oval, wash}, p, v, age, [x, y], near) {
    const w = (near ? 18 : 13) * (age === ages.child ? 1.09 : 1);
    const h = age === ages.child ? 8.5 : age === ages.elder ? 5.7 : 7;
    const tilt = v.face === 'angular' || v.race === 'elf' ? 2.2 : .7;
    const iris = v.eyes === 'mismatched' ? (near ? jewelColors.amber : jewelColors.blue) : jewelColors[v.eyes] || jewelColors.hazel;
    const brow = mix(p.hair, p.skinDeep, .67);
    const upper = `M${x - w} ${y + tilt}C${x - w * .47} ${y - h * 1.27} ${x + w * .36} ${y - h * 1.24} ${x + w} ${y}`;

    path(`M${x - w - 3} ${y - 1}Q${x} ${y - h * 2.1} ${x + w + 5} ${y - 2}
      Q${x + w * .25} ${y + 14} ${x - w - 3} ${y - 1}Z`,
      wash(x, y - 12, x, y + 13, mix(p.skinDeep, p.skin, .29), p.skin));
    const eyeShape = path(`${upper}Q${x} ${y + h * 1.51} ${x - w} ${y + tilt}Z`,
      wash(x, y - 5, x, y + 6, '#af9b8d', '#eee4ce'));
    ctx.save();
    ctx.clip(eyeShape);
    const pupilX = x + w * .19;
    const pupilY = y + .15;
    const r = near ? h * .86 : h * .72;
    oval(pupilX, pupilY, r, h, mix(iris, ink, .48));
    oval(pupilX, pupilY + 1.1, r * .84, h * .78,
      wash(pupilX, y - h, pupilX, y + h, mix(iris, ink, .42), iris, mix(iris, warm, .46)));
    oval(pupilX, pupilY - .37, r * (v.race === 'dragonborn' ? .29 : .50), h * .70, ink);
    oval(pupilX - 1.7, pupilY - 2.5, 1.65, 1.3, '#fff8e7');
    oval(pupilX + 1.6, pupilY + 3, .6, .58, mix(iris, warm, .67));
    ctx.restore();
    path(upper, null, mix(p.skinDeep, ink, .80), near ? 2.15 : 1.65);
    path(`M${x - w * .67} ${y + 4}q${w * .67} ${h * .72} ${w * 1.4} -1.4`, null, p.skinDeep, .9);
    path(`M${x - w - 2} ${y - h - 5}Q${x - 3} ${y - h - 14} ${x + w + 1} ${y - h - 6}
      l-1.3 3Q${x - 2} ${y - h - 9} ${x - w - 2} ${y - h - 3}Z`, brow);
    if (age === ages.elder) {
      path(`M${x - w - 3} ${y + 6}q5 5 9 5m0 1q${w * .71} 4 ${w + 3} -1`, null, mix(p.skinDeep, p.skin, .22), .9);
    }
  }

  function noseAndMouth({path, oval, wash}, p, v, f) {
    const [nx, ny] = f.nose;
    const [bx, by] = f.bridge;
    const [mx, my] = f.lip;
    const upperLip = mix(p.skinDeep, '#a04b59', .31);
    const lowerLip = mix(p.skin, '#c9797c', .29);
    const wide = v.race === 'half-orc' || v.face === 'square';
    const mouth = wide ? 21 : 18;

    path(`M${bx - 2} ${by + 4}Q${bx + 5} ${ny - 16} ${nx + 5} ${ny - 2}
      Q${nx + 7} ${ny + 3} ${nx} ${ny + 7}l-12 1Q${nx - 2} ${ny + 2} ${nx - 5} ${ny - 4}Z`,
      wash(nx - 3, by, nx + 3, ny + 8, p.skin, p.skinDeep));
    path(`M${bx - 3} ${by + 8}Q${nx - 5} ${ny - 17} ${nx - 3} ${ny - 6}
      Q${nx - 5} ${ny - 3} ${nx - 13} ${ny + 1}l-5 4Q${nx - 14} ${ny - 5} ${bx - 3} ${by + 8}Z`, mix(p.skin, p.skinLight, .59));
    path(`M${nx - 19} ${ny + 5}q4 4 9 1m3-1q4-3 8-2m-6 11-1 3`, null, mix(p.skinDeep, ink, .43), 1.5);
    oval(nx - 7, ny - 3, 3.6, 1.35, mix(p.skinLight, warm, .19), null, 1, -.22);
    path(`M${mx - mouth} ${my + 1}Q${mx - 8} ${my - 3} ${mx - 4} ${my - 4}
      l5 1q5-3 8-2Q${mx + mouth - 5} ${my - 5} ${mx + mouth} ${my - 2}
      Q${mx + 5} ${my + 6} ${mx - mouth} ${my + 1}Z`, upperLip);
    path(`M${mx - mouth} ${my + 1}q${mouth} 4 ${mouth * 2} -3
      Q${mx + 6} ${my + 9} ${mx - mouth} ${my + 1}Z`,
      wash(mx, my, mx, my + 8, lowerLip, mix(lowerLip, p.skinLight, .46), p.skin));
    path(`M${mx - mouth - 1} ${my + 1}Q${mx + 2} ${my + 4} ${mx + mouth} ${my - 2}
      M${mx - 8} ${my + 12}q8 1 14-2`, null, mix(p.skinDeep, ink, .35), 1.4);
    path(`M${mx - 8} ${my + 6}q6 .7 12-1`, null, mix(lowerLip, p.skinLight, .43), 1);
    if (v.race === 'half-orc') {
      path(`M${mx - 18} ${my + 3}q-6-3-5-13 5 8 10 11Z
        M${mx + 11} ${my + 1}q8-2 8-12 2 7-1 12Z`, '#eedfb0', p.skinDeep, 1.1);
    }
  }

  function muzzle({path, oval, wash}, p, f) {
    const [x, y] = f.nose;
    const [nearX, nearY] = f.lowerCheek;
    const [farX, farY] = f.cheekFar;
    const border = `M${nearX - 6} ${nearY - 5}Q${x - 16} ${y - 7} ${x + 8} ${y - 11}
      L${farX + 14} ${y - 8}q12 2 11 11l-5 16q-7 11-25 14
      L${f.chin[0] + 6} ${f.chin[1] - 2}Q${nearX + 8} ${nearY + 13} ${nearX - 6} ${nearY - 5}Z`;
    path(border, wash(nearX, nearY, farX + 18, y + 8, p.skinDeep, p.skin, p.skinLight), ink, 2.45);
    path(`M${nearX - 4} ${nearY - 5}Q${x + 12} ${y + 14} ${farX + 22} ${y + 4}
      l-5 12q-16 13-34 14Q${nearX + 9} ${nearY + 12} ${nearX - 4} ${nearY - 5}Z`, mix(p.skin, p.skinDeep, .37));
    path(`M${nearX + 2} ${nearY + 4}Q${x + 10} ${nearY + 4} ${farX + 20} ${y + 9}`, null, ink, 1.9);
    oval(farX + 10, y + 1.5, 4, 2, p.skinDeep, null, 1, -.37);
    for (const [sx, sy] of [[nearX - 7, nearY - 13], [nearX + 7, nearY - 19], [nearX + 19, nearY - 22],
      [farX - 10, farY - 19], [farX - 15, farY - 10], [nearX + 10, nearY + 15]]) {
      path(`M${sx} ${sy}l5-4 6 2-3 5-5 1Z`, mix(p.skin, p.skinDeep, .57), mix(p.skin, p.skinLight, .55), .75);
    }
    path(`M${x + 6} ${y - 9}l31 1 6 4M${x - 12} ${nearY + 15}q12-1 24-7`, null, mix(p.skinLight, warm, .20), 1.2);
  }

  function face(ctx, art, p, v, form, age) {
    const {path, oval, wash} = art;
    const f = form.points;
    const taperedEars = ['elf', 'gnome', 'tiefling', 'half-orc', 'dragonborn'].includes(v.race);
    const [tx, ty] = f.temple;
    const [fx, fy] = f.templeFar;
    const extension = v.race === 'elf' ? 46 : (v.race === 'gnome' ? 39 : 30);
    const ear = wash(tx - 26, ty + 11, tx + 6, ty + 40, p.skinLight, p.skin, p.skinDeep);
    path(taperedEars ? `M${tx + 12} ${ty + 14}Q${tx - 14} ${ty + 13} ${tx - extension} ${ty - 1}
      Q${tx - 26} ${ty + 40} ${tx - 9} ${ty + 42}l18-5Z` :
      `M${tx + 10} ${ty + 16}q-23-10-29 2-4 10 9 25 8 10 19 7Z`, ear, ink, 2.2);
    path(taperedEars ? `M${tx - extension * .66} ${ty + 11}Q${tx - 6} ${ty + 21} ${tx + 1} ${ty + 34}q-12 1-15-7Z` :
      `M${tx - 12} ${ty + 22}q5-7 12 0l-6 7 6 8q-14-6-12-15Z`, p.skinDeep);
    path(`M${fx - 4} ${fy + 14}q24-18 20-3-3 15-19 23Z`, p.skinDeep, ink, 1.8);

    const border = `M${f.temple}Q${f.forehead[0] - 21} ${f.forehead[1] - 14} ${f.crown}
      Q${f.crownFar[0] + 13} ${f.crownFar[1] - 13} ${f.templeFar}
      Q${f.cheekFar[0] + 7} ${f.cheekFar[1] - 12} ${f.cheekFar}
      Q${f.jawFar[0] + 9} ${f.jawFar[1] - 2} ${f.jawFar}
      Q${f.chin[0] + 14} ${f.chin[1] + 7} ${f.chin}
      Q${f.chin[0] - 13} ${f.chin[1] + 1} ${f.jaw}
      Q${f.cheek[0] - 8} ${f.cheek[1] + 14} ${f.cheek}Q${tx - 2} ${ty + 19} ${f.temple}Z`;
    const outline = path(border, wash(...f.forehead, ...f.jawFar, mix(p.skin, p.skinLight, .36), p.skin, mix(p.skin, p.skinDeep, .37)));
    ctx.save();
    ctx.clip(outline);
    facePlanes(art, p, form);
    eye(ctx, art, p, v, age, f.eye, true);
    eye(ctx, art, p, v, age, f.eyeFar, false);
    if (v.race !== 'dragonborn') noseAndMouth(art, p, v, f);

    const eyes = [f.eye, f.eyeFar];
    if (v.face_detail === 'freckles') {
      for (const [x, y] of eyes) {
        for (const [dx, dy, r] of [[-11, 13, 1.5], [-5, 16, 1.3], [0, 14, 1.1], [7, 15, 1.4], [11, 12, 1.1]]) {
          oval(x + dx, y + dy, r, r * .8, mix(p.skinDeep, p.skin, .18));
        }
      }
    }
    if (v.face_detail === 'scar' || v.face_detail === 'crackle') {
      const [x, y] = f.cheek;
      const trace = `M${x - 5} ${y - 15}l13 8-2 11 14 13${v.face_detail === 'crackle' ? 'm-14-13-9 4-4 11m13-15 13-2 5-8' : ''}`;
      path(trace, null, mix(p.skin, p.skinDeep, .65), 2.5);
      path(trace, null, v.face_detail === 'scar' ? p.skinLight : p.accent, .83);
    }
    if (v.adornment === 'face-paint') {
      for (const [x, y] of eyes) {
        path(`M${x - 11} ${y + 12}l24-2-4 5-18 2Zm5 10 17-1-3 5-13 1Z`, p.accent);
        path(`M${x - 11} ${y + 12}l24-2m-19 12 15-1`, null, mix(p.accent, warm, .45), .65);
      }
    }
    ctx.restore();
    path(border, null, mix(p.skinDeep, ink, .65), 2.25);
    if (v.race === 'dragonborn') muzzle(art, p, f);
    if (v.race === 'dwarf') {
      const [x, y] = f.lip;
      path(`M${x - 48} ${y - 20}q12 18 22 22l6 7q23 8 38-1l8-9 12-18
        q10 28-13 56l-16 17-13-4-15 4-22-18q-9-10-18-56Z`,
        wash(x - 33, y - 5, x + 16, y + 44, p.hair, p.hairDeep, p.hair), ink, 2.5);
      path(`M${x - 39} ${y + 6}q19 14 31 13l5 25-21-10ZM${x + 26} ${y + 7}
        q-14 12-18 17l-5 25q17-12 23-42Z`, mix(p.hair, p.hairLight, .27));
      path(`M${x - 31} ${y + 15}q4 19 19 28m-7-25q3 16 12 26m26-27q-4 17-12 27m20-32q-5 16-13 22`,
        null, mix(p.hair, p.hairLight, .68), 1.25);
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

  function headCover(ctx, art, p, v) {
    const {path, oval, wash} = art;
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
    const {headwear} = p;
    if (headwear.look === 'hat') {
      const cap = headwear.tone === 'crimson';
      path(cap ? 'M67 91q16-51 56-58l58 4 43 29 8 26Q150 77 67 91Z' : 'M90 78l13-42 28-23 50 10 22 42-9 15Z', headwear.base, ink, 2.6);
      path('M103 67q39 4 101-12l7 12-107 12Z', headwear.dark);
      path(cap ? 'M59 91q106-24 177-7l18 10-32 10-117-9Z' : 'M46 105q47-37 131-43l58 4 31 16q-69 21-123 18Z', headwear.base, ink, 2.7);
      path('M58 99q78-25 163-27', null, headwear.light, 1.7);
    }
    if (headwear.look === 'helm') {
      path('M76 102q-2-50 41-66l51-6 45 30 14 62-17 9-10-37-61-8-41 15-5 29Z', headwear.dark, ink, 2.8);
      path('M86 95q13-51 54-51l34-2 29 25-59-12-35 34Zm57-51 9 39-14 4-10-29Z', headwear.base, headwear.light, 1.5);
      path('M145 80l17-4 2 61-9 10-6-24Z', headwear.base, ink, 1.6);
    }
    if (headwear.look === 'circlet') path('M82 93q37 2 69-11l12-14 15 10 38-12 2 8-42 15-10 11-13-8-67 9Z', headwear.base, headwear.light, 1.8);
  }

  function faceAccessories({path, oval}, p, v, f, age) {
    if (v.adornment === 'spectacles') {
      const [x, y] = f.eye;
      const [farX, farY] = f.eyeFar;
      oval(x, y + 1, 22, 15, null, '#e2c58d', 2.5, -.13);
      oval(farX, farY + 1, 16, 14, null, '#e2c58d', 2.5, -.10);
      path(`M${x + 21} ${y - 2}q13-9 ${farX - x - 36} -1m-${farX - x + 9} 0-13-4`, null, '#e2c58d', 2.2);
      path(`M${x - 12} ${y + 5}l8-8m${farX - x - 3} 5 7-7`, null, '#c6ddec99', 1.6);
    }
    if (v.adornment === 'earrings' && p.headwear.look !== 'helm') {
      const [x, y] = f.temple;
      oval(x - 7, y + 42, 4, 8, null, '#e9bd73', 2.1, -.16);
      path(`M${x - 9} ${y + 49}l5 5-3 7-4-5Z`, p.accent, ink, 1);
    }
    if (age === ages.elder) {
      const [x, y] = f.lowerCheek;
      path(`M${x - 8} ${y - 6}l6 10m-8-7 4 8`, null, p.skinDeep, 1.3);
    }
  }

  function headLayer(ctx, art, p, v, form, age, draw) {
    ctx.save();
    ctx.translate(147, 127 + age[3]);
    ctx.scale(...form.scale);
    ctx.translate(-147, -127);
    draw(ctx, art, p, v);
    ctx.restore();
  }

  function paintHead(ctx, art, p, v, form, age) {
    headLayer(ctx, art, p, v, form, age, silhouetteDetails);
    face(ctx, art, p, v, form, age);
    headLayer(ctx, art, p, v, form, age, headCover);
    faceAccessories(art, p, v, form.points, age);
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

  function paintLoadout(ctx, art, p, v, form, age) {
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
    ctx.scale(body[v.race] || 1, (high[v.race] || 1) * (age === ages.child ? .78 : age === ages.teen ? .92 : 1));
    ctx.translate(-160, -289);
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
    clothes(ctx, art, p, v, age);
    ctx.restore();
    path('M116 172q41 8 83-1l-1 10q-39 8-83 0Z', p.accessory.look === 'belt' ? p.accessory.base : '#553b32', ink, 1.8);
    path('m148 175 14 1-1 8-13-1Z', p.accent, ink, 1.5);
    ctx.save();
    ctx.translate(98, 24);
    ctx.scale(.405, .412);
    paintHead(ctx, art, p, v, form, age);
    ctx.restore();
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
    const art = prepare(ctx, portrait);
    clothes(ctx, art, p, v, age);
    paintHead(ctx, art, p, v, form, age);
    if (loadoutContext) paintLoadout(loadoutContext, prepare(loadoutContext, loadout), p, v, form, age);
    return true;
  }

  return {render};
})();
