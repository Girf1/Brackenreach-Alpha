'use strict';

window.BrackenreachPortrait = (() => {
  const size = 320;
  const ink = '#282130';
  const cool = '#4b4563';
  const warm = '#ffe3b5';
  const yaw = Math.PI / 10;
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
    cheek: [-52, 13, 25], cheekFar: [49, 8, 24],
    noseSide: [-11, 18, 46], nose: [0, 17, 65], noseFar: [10, 19, 50],
    lowerCheek: [-33, 35, 32], lowerCheekFar: [32, 32, 36],
    lip: [0, 42, 46], chin: [-1, 67, 29],
    jaw: [-44, 47, -4], jawFar: [37, 43, 17],
  };
  const shadedPlanes = [
    ['temple', 'forehead', 'brow', 'eye', 'cheek'], ['forehead', 'crownFar', 'bridge', 'brow'],
    ['crownFar', 'templeFar', 'browFar', 'bridge'], ['templeFar', 'cheekFar', 'eyeFar', 'browFar'],
    ['brow', 'bridge', 'noseSide', 'eye'], ['bridge', 'browFar', 'eyeFar', 'noseFar'],
    ['cheek', 'eye', 'noseSide', 'lowerCheek'], ['eyeFar', 'cheekFar', 'lowerCheekFar', 'noseFar'],
    ['temple', 'cheek', 'lowerCheek', 'chin', 'jaw'], ['cheekFar', 'jawFar', 'chin', 'lowerCheekFar'],
    ['noseSide', 'nose', 'noseFar', 'lowerCheekFar', 'lip', 'lowerCheek'], ['lowerCheek', 'lip', 'lowerCheekFar', 'chin'],
    ['bridge', 'noseSide', 'nose'], ['bridge', 'nose', 'noseFar'],
  ];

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
    return {path, oval};
  }

  function clothes(ctx, art, p, v, age) {
    const {path, oval} = art;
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
    path('M19 320 32 275Q41 239 69 228l54-22 60-2 57 19q38 14 56 58l14 39Z', garment.dark, ink, 2.8);
    path('M23 320 38 279Q52 246 76 237l52-23 41 16-14 90Z', garment.base);
    path('M180 225l49 1q45 14 63 54l16 40H210Z', mix(garment.base, garment.dark, .42));
    path('M34 309q26-52 77-71l-26 37-17 45H31ZM224 246q41 12 65 57l-30-19-18 36h-15Z', mix(garment.base, garment.dark, .59));
    if (hard) {
      for (let row = 0; row < (armor.look === 'mail' ? 4 : 2); row++) {
        const y = 249 + row * 15;
        path(`M39 ${y + 20}Q71 ${y - 14} 125 ${y - 19}l11 11Q75 ${y - 3} 40 ${y + 32}ZM208 ${y - 15}Q257 ${y - 10} 281 ${y + 31}l-9 4q-25-35-60-41Z`, armor.dark, armor.base, armor.look === 'mail' ? 1.25 : 2.2);
        path(`M56 ${y + 12}Q84 ${y - 9} 120 ${y - 14}M215 ${y - 11}q26 6 44 21`, null, armor.light, 1.3);
      }
    }
    if (cloak.look && cloak.look !== 'bare') {
      path('M27 287q-2-36 28-61l63-24 19 17-23 39-33-6-51 49ZM181 204l52 14q34 9 49 46l-33-8-41-7-20-18Z', cloak.base, ink, 2.5);
      path('M37 283q14-38 70-61l17-5-16 34-27-5ZM202 216q43 10 63 32l-56-10Z', mix(cloak.base, cloak.dark, .57));
      path('M38 272q19-35 75-54M210 220q36 8 50 24', null, cloak.light, 1.45);
    }
    path('M128 173l45 5 15 34q-7 19-31 36l-42-39Z', p.skinDeep, ink, 2);
    path('M132 184l26 6 8 35-9 14-29-23Z', p.skin);
    path(formal ? 'M116 203l-25 23 20 26 17-9 31 41-12-43ZM185 202l22 14-6 31-16-6-26 43 13-42Z' : 'M114 211q37 23 49 39l25-39 14 12-37 47q-30-24-56-37Z', garment.base, garment.dark, 2);
    path(formal ? 'M116 209l-17 17 15 21 13-10 19 29M191 209l9 10-4 19-13-4-17 30' : 'M115 221q32 19 48 37l30-36', null, garment.light, 1.6);
    path('M157 271l7 49M113 266l-14 30M210 263l15 33', null, garment.dark, 2);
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

  function silhouetteDetails(ctx, {path, oval}, p, v) {
    const horned = v.race === 'tiefling' || v.race === 'dragonborn';
    if (horned) {
      const talon = v.race === 'dragonborn';
      path(talon ? 'M98 81 84 33 116 51 134 80 185 74 215 36 223 72 211 90Z' : 'M101 96Q76 70 70 39l5-24q5 34 24 46l25 14ZM190 88q28-35 26-70l13 24q5 22-17 50Z', p.skinDeep, ink, 2.7);
      path('M103 80 83 50 114 73ZM203 77l17-32-3 29Z', mix(p.skin, p.skinLight, .23));
      path('m86 59 8-4m-3 13 12-4m107-1 10 3', null, p.skinLight, 1.3);
    }
    if (['long', 'braids', 'curly', 'bun'].includes(v.hair) && v.race !== 'dragonborn') {
      const long = v.hair === 'long' || v.hair === 'braids';
      if (v.hair === 'bun') oval(112, 48, 22, 18, p.hairDeep, ink, 2.5, -.35);
      path(long ? 'M79 132q-12-51 24-76 33-23 83-5 53 18 48 89l15 100-34-5-16-46-12 36-93 6-12-39-20 42Z' : 'M76 143q-19-32 3-68 25-41 81-30 54 2 68 39l10 45-26 34-104 9Z', p.hairDeep, ink, 2.6);
      if (long) path('M85 138q-13 52-8 72 18-28 23-65m118-26q-11 68 21 102', null, p.hairLight, 2);
    }
    if (p.headwear.look === 'hood') {
      path('M57 197Q48 118 73 77l26-38 42-17 43 20q44 20 57 72l7 87-44 32-106 4Z', p.headwear.dark, ink, 3);
      path('M63 191q-4 -74 38 -125l39 -34 45 20q46 37 52 123l-23 -11q-8 -74 -43 -90 -50 -27 -92 61Z', p.headwear.base, p.headwear.light, 1.6);
    }
  }

  function face(ctx, art, p, v, form, age) {
    const {path, oval} = art;
    const {model, points: f} = form;
    const taperedEars = ['elf', 'gnome', 'tiefling', 'half-orc', 'dragonborn'].includes(v.race);
    const [tx, ty] = f.temple;
    const [fx, fy] = f.templeFar;
    path(taperedEars ? `M${tx + 6} ${ty + 14}l-35-10 13 32 24 13Z` : `M${tx + 3} ${ty + 14}q-31-3-20 23 6 15 26 14Z`, p.skinDeep, ink, 2.2);
    path(taperedEars ? `M${tx + 1} ${ty + 18}l-21-7 13 22 9 3Z` : `M${tx + 1} ${ty + 20}q-16-3-10 12l12 8Z`, p.skin);
    path(`M${fx - 1} ${fy + 12}q25-20 17 6-3 12-19 22Z`, p.skinDeep, ink, 2);

    const border = `M${f.temple}Q${f.forehead[0] - 13} ${f.forehead[1] - 16} ${f.crown}Q${f.crownFar[0] + 12} ${f.crownFar[1] - 12} ${f.templeFar}L${f.cheekFar}Q${f.jawFar[0] + 5} ${f.jawFar[1] - 5} ${f.jawFar}L${f.chin[0] + 6} ${f.chin[1] - 1}q-6 5-17 0L${f.jaw}Q${f.cheek[0] - 10} ${f.cheek[1] + 16} ${f.cheek}Z`;
    const outline = path(border, p.skin, ink, 2.8);
    ctx.save();
    ctx.clip(outline);
    for (const plane of shadedPlanes) {
      const brightness = illumination(model[plane[0]], model[plane[1]], model[plane[2]]);
      const color = brightness < .55 ? mix(p.skinDeep, p.skin, .27 + brightness * 1.18) : mix(p.skin, p.skinLight, (brightness - .55) * 1.48);
      path(`M${plane.map((name) => f[name].join(',')).join('L')}Z`, color, color, 1.2);
    }
    path(`M${f.temple[0] + 3} ${f.temple[1] + 2}Q${f.forehead[0] - 6} ${f.forehead[1] - 8} ${f.forehead[0] + 14} ${f.forehead[1] - 5}M${f.cheek[0] - 1} ${f.cheek[1] + 5}l10 19`, null, mix(p.skinLight, '#9ea4cf', .20), 1.75);

    const eyes = [f.eye, f.eyeFar];
    eyes.forEach(([x, y], index) => {
      const near = index === 0;
      const w = near ? 19 : 14;
      const h = age === ages.child ? 8 : 6;
      const iris = v.eyes === 'mismatched' ? (near ? jewelColors.amber : jewelColors.blue) : jewelColors[v.eyes] || jewelColors.hazel;
      const brow = near ? -4 : -3;
      path(`M${x - w - 2} ${y + brow - 8}q${w} -${near ? 11 : 8} ${w * 2} -1l-2 4q-${w} -6 -${w * 2 - 3} 1Z`, p.hairDeep);
      path(`M${x - w} ${y}q${w} -${h * 2} ${w * 2} -1q-${w} ${h * 2 + 2} -${w * 2} 1Z`, '#eee0c7', ink, near ? 2.35 : 1.9);
      oval(x + (near ? 5 : 3), y - .4, near ? 5 : 4, h * .88, iris);
      oval(x + (near ? 6 : 3), y - .5, 2, h * .72, ink);
      oval(x + (near ? 3 : 1), y - 2.4, 1.35, 1.25, '#fff5d7');
      if (age === ages.elder) path(`M${x - w - 1} ${y + 8}q${w} 6 ${w * 2} -1`, null, p.skinDeep, 1.4);
    });
    if (v.race === 'dragonborn') {
      path(`M${f.noseSide[0] - 19} ${f.noseSide[1] + 2}l38-23 30 12 1 23-28 20-43-4Z`, p.skin, ink, 2.5);
      path(`M${f.nose[0] - 19} ${f.nose[1] - 5}l22-9 19 9-23 7Z`, p.skinLight);
      oval(f.nose[0] + 5, f.nose[1] + 3, 4, 2.2, ink);
      path(`M${f.lip[0] - 31} ${f.lip[1] + 2}q27 5 55-10`, null, ink, 2.3);
      for (const [x, y] of [f.cheek, f.templeFar, f.lowerCheek]) path(`m${x} ${y - 3} 6-5 7 4-6 6Zm8 9 6-5 7 4-6 6Z`, p.skinDeep);
    } else {
      const [nx, ny] = f.nose;
      const [mx, my] = f.lip;
      path(`M${f.bridge[0] + 2} ${f.bridge[1] + 6} ${nx} ${ny}l-8 7-9-3`, null, p.skinDeep, 2);
      path(`M${nx - 10} ${ny + 3}l8-3 5 4-5 2Z`, mix(p.skinDeep, ink, .56));
      path(`M${mx - 20} ${my}l12-4 10 2 15-4q-11 14-23 11Z`, mix(p.skin, '#b85264', .43));
      path(`M${mx - 22} ${my + 1}q19 4 40-5M${mx - 7} ${my + 8}q8 1 15-3`, null, mix(p.skinDeep, ink, .30), 1.9);
      if (v.race === 'half-orc') path(`M${mx - 16} ${my + 3}q-6-3-5-13l9 12ZM${mx + 10} ${my}q8-4 7-13l-11 13Z`, '#eedfb0', ink, 1.1);
    }
    if (v.face_detail === 'freckles') {
      for (const [x, y] of eyes) {
        for (const [dx, dy, r] of [[-11, 13, 1.5], [-5, 16, 1.3], [0, 14, 1.1], [7, 15, 1.4], [11, 12, 1.1]]) oval(x + dx, y + dy, r, r * .8, p.skinDeep);
      }
    }
    if (v.face_detail === 'scar' || v.face_detail === 'crackle') {
      const [x, y] = f.cheek;
      path(`M${x - 5} ${y - 15}l13 8-2 11 14 13${v.face_detail === 'crackle' ? 'm-14-13-9 4-4 11m13-15 13-2 5-8' : ''}`, null, v.face_detail === 'scar' ? p.skinLight : p.skinDeep, 1.9);
    }
    if (v.adornment === 'face-paint') {
      for (const [x, y] of eyes) path(`M${x - 11} ${y + 12}l24-2-4 5-18 2Zm5 10 17-1-3 5-13 1Z`, p.accent);
    }
    ctx.restore();
    if (v.race === 'dwarf') {
      const [x, y] = f.lip;
      path(`M${x - 52} ${y - 19}q10 14 22 18l14 12 30-5 13-13q4 24-11 46l-22 11-24-12q-13-12-22-57Z`, p.hairDeep, ink, 2.3);
      path(`M${x - 43} ${y + 1}q21 19 36 20l4 23-19-12ZM${x + 22} ${y + 5}q-14 14-20 15l3 25 10-15Z`, p.hair);
      path(`M${x - 31} ${y + 12}q4 22 20 29m21-27q-1 17-7 23`, null, p.hairLight, 1.6);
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
  };

  function headCover(ctx, art, p, v) {
    const {path, oval} = art;
    const hair = hairlines[v.hair || 'swept'];
    if (hair && v.race !== 'dragonborn') {
      ctx.save();
      ctx.clip(path(hair, p.hair, ink, 2.8));
      path('M69 112q5-72 77-78l36 2q-49 8-68 27-16 17-23 58ZM170 55q45-3 60 35l8 130-22-34q-14-30-9-76-4-31-37-55Z', p.hairDeep);
      path('M87 79q22-40 88-35-42 8-79 41l-7 14ZM114 72q37-17 70-25-20 24-57 31Z', p.hairLight);
      path('M87 94q22-39 75-45m-67 52q18-22 40-32m44-14q40 26 39 54', null, mix(p.hairLight, warm, .22), 1.6);
      if (v.hair === 'curly') {
        path('M89 67q-10 9-1 15t14-7m13-19q-12 10 3 15t12-11m18-6q-9 14 4 17 8 0 12-12m14 14q5-11 14-4 8 7 0 15m14 3q9-5 14 6', null, p.hairLight, 2.1);
      }
      if (v.hair === 'braids') {
        for (let y = 142; y < 215; y += 12) path(`M71 ${y}l23 12m111-9 20-11`, null, p.hairLight, 2.2);
      }
      ctx.restore();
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
    dagger: ['M69 158 53 112l3-17 14 10 11 50Z', 'm62 157 24-7 3 8-23 8Zm7 7 10-3 7 22-10 5Z', 'M59 108l15 45'],
    axe: ['M59 73q27 3 37-19l-2 47q-11 9-27 3Z', 'm52 61 8-3 32 169-9 2Z', 'M72 81q16-1 21-12'],
    hammer: ['M33 70l9-23 38-6 17 9-3 27-41 12Z', 'm62 71 10-2 21 151-10 1Z', 'M44 53l36-7 10 7'],
    staff: ['M65 64 51 48 62 24l18 11-3 27Z', 'm65 60 9 2 8 224-7 3Z', 'm68 28-10 19 14 13m-3 17 7 3m-7 8 7 3'],
    spear: ['M65 67 59 47l13-24 10 25-9 21Z', 'm66 65 8 1 11 214-8 4Z', 'M72 30l1 29m-6 21 9 2'],
    bow: ['M54 51q-8 33 20 69 16 31-2 49 29 46 8 82l-12 12q20-47-6-87 17-29-1-57-29-43-7-68Z', '', 'M54 51 68 263'],
  };

  function loadoutGear({path, oval}, p) {
    const {weapon, offhand} = p;
    const blade = weapons[weapon.look];
    if (blade) {
      path(blade[0], weapon.base, ink, 2.1);
      if (blade[1]) path(blade[1], weapon.dark, ink, 1.9);
      path(blade[2], null, weapon.light, 1.45);
    }
    if (offhand.look === 'shield') {
      path('m231 137 25-6 23 16-10 43-24 26-20-28Z', offhand.dark, ink, 2.5);
      path('m236 144 20-7 16 14-8 34-18 22-15-21Z', offhand.base, offhand.light, 1.4);
      path('m248 149 17 6-6 26-13 22Zm-8 31 11-23 9 23-12 4Z', offhand.light);
    }
    if (offhand.look === 'tome') {
      path('m221 166 30-12 17 28-29 22-11-9Z', offhand.dark, ink, 2);
      path('m225 167 27-11 15 25-28 18Z', offhand.base, offhand.light, 1.7);
      path('m238 176 10-10 9 11-9 11Z', null, offhand.light, 1.35);
    }
    if (offhand.look === 'lantern') {
      path('m241 174-3 17m-8 5 16-6 11 12-6 21-17 3-8-16Z', offhand.dark, ink, 2);
      path('m233 200 12-5 7 10-3 12-12 3Z', '#ffc975', offhand.light, 1.4);
      path('m240 202 3 15', null, '#fff4b5', 1.3);
    }
    oval(78, 167, 6.2, 8.8, p.skin, ink, 1.6, -.2);
    path('M74 165q4-3 9-1m-9 4q5-2 9-1', null, p.skinDeep, 1.2);
    if (p.accessory.look === 'ring') path('M79 164l3 3', null, p.accessory.light, 2.1);
  }

  function paintLoadout(ctx, art, p, v, form, age) {
    const {path, oval} = art;
    const build = shoulderWidths[v.build] || 1;
    const high = {elf: 1.02, dwarf: .88, halfling: .83, gnome: .85, 'half-orc': 1.03, dragonborn: 1.02};
    const body = {elf: .95, dwarf: 1.12, halfling: .91, gnome: .90, 'half-orc': 1.12, dragonborn: 1.1};
    const fabric = v.clothing_color && v.clothing_color !== 'auto' ? p.outfit : p.armor;
    const boot = p.boots;
    ctx.save();
    ctx.translate(160, 289);
    ctx.scale(body[v.race] || 1, (high[v.race] || 1) * (age === ages.child ? .78 : 1));
    ctx.translate(-160, -289);
    if (p.cloak.look && p.cloak.look !== 'bare') {
      path('M108 120q41-25 92-11 30 44 49 156l-49 13-48-29-66 27-20-16q35-79 42-140Z', p.cloak.dark, ink, 2.4);
      path('m109 143 12-8-19 118-22 13Zm97-16q27 40 34 124l-29-26Z', p.cloak.base);
    }
    if (p.offhand.look === 'quiver') {
      path('M180 139 211 73l9 1-27 71Z', p.offhand.dark, ink, 2);
      path('M209 89l11-25m-7 22 12-20m-18 20 7-24', null, p.offhand.light, 1.8);
    }
    path('M117 167l86 3-6 49 13 41-26 14-29-66-20 6-15 54-28-4 11-37Z', fabric.dark, ink, 2.6);
    path('m119 182 28 8-16 27-16 39-11-3 10-45ZM166 187l28-6-3 38 11 35-13 5-17-43Z', fabric.base);
    path('m99 249 23 5-5 21-6 8-31-1-5-7 13-9Zm85 13 25-8 3 14 19 8-4 9-37 4-8-5Z', boot.dark, ink, 2.35);
    path('m102 250 19 5-5 14-16 4-11-5Zm86 14 19-6 4 11 13 8-19 5-15-4Z', boot.base);
    path('m89 270 17 4m83 2 15-2m-110-14 19 4m75 3 15-4', null, boot.light, boot.look === 'greaves' ? 2 : 1.15);
    if (boot.look === 'sandals') path('m89 271 20 9m-15-13 15 5m87-1 9 12m-3-17 11 14', null, boot.light, 1.8);
    const left = 109 - (build - 1) * 24;
    const right = 207 + (build - 1) * 24;
    path(`M${left} 121q-20 12-20 24l-19 15 8 16 28-13 18-24ZM${right} 120q19 11 23 34l13 16-12 15-20-19-16-28Z`, fabric.base, ink, 2.15);
    path(`M${left - 5} 131q-8 5-14 18l-15 9m${right - left + 24} -20q9 10 12 20l12 10`, null, fabric.light, 1.8);
    oval(234, 177, 7.6, 7.1, p.skin, ink, 1.5, .2);
    ctx.save();
    ctx.translate(78, 10);
    ctx.scale(.51, .52);
    clothes(ctx, art, p, v, age);
    ctx.restore();
    path('M116 172q41 8 83-1l-1 10q-39 8-83 0Z', p.accessory.look === 'belt' ? p.accessory.base : '#553b32', ink, 1.8);
    path('m148 175 14 1-1 8-13-1Z', p.accent, ink, 1.5);
    ctx.save();
    ctx.translate(92, 12);
    ctx.scale(.44, .47);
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
