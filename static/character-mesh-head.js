(() => {
  'use strict';

  const skinColors = Object.freeze({
    fair: '#e0a484', tawny: '#c08461', brown: '#9d6546', deep: '#694036',
    ash: '#92978e', moss: '#7e925d', crimson: '#a65550', azure: '#648f9d',
    porcelain: '#bdcacf', plum: '#8f6090', gold: '#bb8546',
  });
  const hairColors = {
    night: '#252630', chestnut: '#563629', straw: '#bc985a', copper: '#a8523b',
    silver: '#838d94', white: '#c1cbd1', indigo: '#37346b', jade: '#295d56', rose: '#a7546b',
  };
  const eyeColors = {
    hazel: '#9c9657', amber: '#cc9e52', blue: '#78b6c9', green: '#7eae73',
    silver: '#b8c4ca', violet: '#b28ac7', red: '#dd756e', white: '#d8ddd6', mismatched: '#cda05c',
  };
  const proportions = {
    heart: [1.05, .81, .94], oval: [1, .98, 1.03], square: [1.04, 1.23, .98],
    angular: [.96, .90, 1.06], round: [1.10, 1.08, .87], long: [.93, .97, 1.15],
  };
  // Each ring is a height, half-width and the depth to the front and back of the skull.
  const skull = [
    [-.307, .005, .133, -.120], [-.286, .089, .161, .060],
    [-.250, .150, .184, .106], [-.180, .202, .195, .172],
    [-.082, .250, .213, .206], [.028, .252, .212, .216],
    [.129, .237, .222, .221], [.222, .214, .196, .204],
    [.302, .159, .155, .171], [.342, .080, .079, .098], [.357, .004, .002, .006],
  ];
  const sides = [-1, 1];
  const helmetBrow = .156;
  const select = (palette, option, fallback) => Object.hasOwn(palette, option) ? palette[option] : palette[fallback];
  const blend = (from, to, amount) => from + (to - from) * amount;
  const shift = (point, x, y, z) => [point[0] + x, point[1] + y, point[2] + z];
  const between = (a, b, amount) => a.map((value, axis) => blend(value, b[axis], amount));
  const bounded = (value) => Math.min(1, Math.max(0, value));

  function landmarks(visual) {
    const [faceWidth, chinWidth, faceHeight] = select(proportions, visual.face, 'oval');
    const width = faceWidth * (['dragonborn', 'half-orc'].includes(visual.race) ? 1.1 : 1);
    const jaw = chinWidth * (['dwarf', 'dragonborn', 'half-orc'].includes(visual.race) ? 1.09 : 1);
    const height = faceHeight * (['child', 'teen'].includes(visual.life_stage) ? .92 : 1);
    const rings = skull.map(([y, w, front, back]) => [y * height, w * blend(width, jaw, bounded(-y / .25)), front, back]);

    function sectionAt(y) {
      const upper = rings.findIndex(([ringY]) => ringY >= y);
      if (upper === -1) return rings.at(-1);
      const index = Math.max(1, upper);
      const lower = rings[index - 1];
      const top = rings[index];
      return between(lower, top, bounded((y - lower[0]) / (top[0] - lower[0])));
    }

    // Eyes, nostrils, mouth and face paint are pinned to the current curved face surface.
    function pin(x, y, rise = .005) {
      const pointX = x * width;
      const pointY = y * height;
      const [, w, front, back] = sectionAt(pointY);
      const z = (front - back) * .5 + (front + back) * .5 * Math.sqrt(Math.max(0, 1 - (pointX / w) ** 2));
      return [pointX, pointY, z + rise];
    }

    return {rings, width, height, pin, sectionAt};
  }

  function ears(studio, parent, form, lineage, skin) {
    const pointed = ['elf', 'gnome', 'half-orc', 'tiefling'].includes(lineage);
    const outer = studio.material(skin);
    const inset = studio.material(studio.mix(studio.darken(skin, .26), '#a15a6b', .08));
    for (const side of sides) {
      const outerX = side * .240 * form.width;
      const center = [outerX, -.040 * form.height, .011];
      if (pointed) {
        const reach = ['elf', 'gnome'].includes(lineage) ? .145 : .083;
        const tip = [outerX + side * reach, .083, -.015];
        studio.panel(parent, [shift(center, 0, -.071, .022), tip,
          shift(center, 0, .037, .025), shift(center, -side * .045, 0, 0)], outer, .052);
        studio.panel(parent, [shift(center, 0, -.035, .029), shift(between(tip, center, .28), 0, 0, .023),
          shift(center, 0, .027, .031)], inset, .006);
      } else {
        studio.ellipsoid(parent, center, [.065, .093, .050], outer, -side * .14);
        studio.ellipsoid(parent, shift(center, side * .020, .001, .034), [.031, .054, .021], inset, -side * .14);
      }
    }
  }

  function horns(studio, parent, lineage) {
    if (!['dragonborn', 'tiefling'].includes(lineage)) return;
    const material = studio.material(lineage === 'tiefling' ? '#5b4c52' : '#8e7e83', 'matte', true);
    const widths = [.066, .048, .028, .003];
    for (const side of sides) {
      const stations = [[side * .142, .287, -.037], [side * .209, .348, -.070],
        [side * .253, .436, -.105], [side * .225, .504, -.124]];
      for (let i = 0; i < stations.length - 1; i += 1) {
        studio.rod(parent, stations[i], stations[i + 1], widths[i], widths[i + 1], material);
        if (i > 0) studio.ellipsoid(parent, stations[i], Array(3).fill(widths[i]), material);
      }
    }
  }

  function eyes(studio, parent, pin, visual, hair, dark) {
    const brow = studio.material(studio.darken(hair, .19));
    const white = studio.material('#dedace');
    const pupil = studio.material('#211c27');
    const glint = studio.material('#f9e4bf', 'unlit');
    for (const side of sides) {
      const x = side * .114;
      const slope = side * .008;
      const left = pin(x - .051, .054 - slope, .014);
      const right = pin(x + .053, .054 + slope, .014);
      const upper = [left, pin(x - .032, .073 - slope * .5, .026), pin(x, .080, .032),
        pin(x + .031, .073 + slope * .5, .025), right];
      const lower = [left, pin(x - .030, .040 - slope * .5, .023), pin(x, .035, .030),
        pin(x + .032, .041 + slope * .5, .023), right];
      studio.panel(parent, [...upper, lower[3], lower[2], lower[1]], white, .014);
      studio.line(parent, upper, .0055, dark);
      studio.line(parent, lower, .0032, dark);
      const irisColor = visual.eyes === 'mismatched' && side > 0 ? '#83beca' : select(eyeColors, visual.eyes, 'hazel');
      const iris = pin(x + .006, .054, .031);
      studio.ellipsoid(parent, iris, [.020, .022, .010], studio.material(irisColor));
      studio.ellipsoid(parent, shift(iris, .001, 0, .009), [.008, .014, .003], pupil);
      studio.ellipsoid(parent, shift(iris, -.006, .008, .011), [.0048, .0048, .0048], glint);
      studio.panel(parent, [pin(x - side * .056, .105, .012), pin(x - side * .036, .120, .014),
        pin(x + side * .018, .138, .016), pin(x + side * .068, .117, .008),
        pin(x + side * .018, .122, .016), pin(x - side * .033, .107, .014)], brow, .010);
      if (visual.life_stage === 'elder') {
        studio.line(parent, [pin(x - side * .014, .022), pin(x + side * .029, .018),
          pin(x + side * .055, .030)], .003, dark);
      }
    }
  }

  function noseAndMouth(studio, parent, pin, skin, dark, hasTusks) {
    const bridge = pin(0, .076, .010);
    const tip = pin(0, -.055, .056);
    const left = pin(-.049, -.064, .009);
    const right = pin(.049, -.064, .009);
    const base = pin(0, -.091, .026);
    studio.panel(parent, [bridge, left, tip, base], studio.material(studio.lighten(skin, .025)), .012);
    studio.panel(parent, [bridge, tip, base, right], studio.material(studio.darken(skin, .04)), .012);
    studio.ellipsoid(parent, shift(tip, 0, 0, -.008), [.031, .020, .020], studio.material(skin));
    for (const edge of [left, right]) {
      studio.ellipsoid(parent, shift(between(edge, base, .44), 0, 0, .006), [.012, .005, .005], dark);
    }
    const cornerL = pin(-.080, -.155, .007);
    const cornerR = pin(.081, -.151, .007);
    const seam = pin(0, -.164, .015);
    const upperLip = studio.material(studio.mix(studio.darken(skin, .15), '#a76b6a', .09));
    studio.panel(parent, [cornerL, pin(-.023, -.145, .010), pin(.024, -.145, .010), cornerR, seam], upperLip, .008);
    studio.panel(parent, [cornerL, seam, cornerR, pin(.003, -.181, .010)], studio.material(studio.lighten(skin, .04)), .008);
    studio.line(parent, [cornerL, seam, cornerR], .0045, dark);
    if (hasTusks) {
      const ivory = studio.material('#e1d5b5');
      for (const side of sides) {
        studio.rod(parent, pin(side * .065, -.164, .013), pin(side * .077, -.101, .025), .017, .002, ivory);
      }
    }
  }

  function muzzle(studio, parent, pin, skin, dark) {
    const snout = studio.ellipsoid(parent, [0, -.083, .216], [.194, .108, .167],
      studio.material(studio.lighten(skin, .034), 'matte', true));
    snout.rotation[0] = -.085;
    studio.ellipsoid(parent, [0, -.154, .200], [.173, .076, .153], studio.material(studio.darken(skin, .09)));
    studio.line(parent, [[-.158, -.137, .282], [-.078, -.152, .339], [0, -.150, .361],
      [.083, -.151, .334], [.159, -.132, .283]], .006, dark);
    const scale = studio.material(studio.darken(skin, .16));
    for (const side of sides) {
      studio.ellipsoid(parent, [side * .066, -.060, .368], [.022, .009, .009], dark, side * .24);
      for (let i = 0; i < 3; i += 1) {
        studio.ellipsoid(parent, pin(side * (.199 + i * .009), -.078 + i * .030, .009),
          [.023, .012, .009], scale, -side * .22);
      }
    }
  }

  function details(studio, parent, form, visual, skin, dark) {
    const {pin, width} = form;
    if (visual.adornment === 'spectacles') {
      const frame = studio.material('#b89a5d', 'metal');
      for (const side of sides) {
        const center = pin(side * .114, .058, .080);
        studio.ring(parent, center, .070, .012, frame, true, .82);
        studio.rod(parent, shift(center, side * .071, .006, 0), [side * .258 * width, .040, .034], .006, .005, frame);
      }
      studio.line(parent, [pin(-.042, .063, .068), pin(0, .089, .069), pin(.042, .063, .068)], .007, frame);
    } else if (visual.adornment === 'earrings') {
      const gold = studio.material('#d1a866', 'metal');
      for (const side of sides) studio.ring(parent, [side * .272 * width, -.105, .048], .028, .009, gold);
    } else if (visual.adornment === 'face-paint') {
      const paint = studio.material(studio.mix(studio.lighten(skin, .34), '#b7dbd5', .27));
      for (const side of sides) {
        studio.line(parent, [pin(side * .121, -.065), pin(side * .177, -.073), pin(side * .213, -.052)], .009, paint);
      }
    }

    if (visual.face_detail === 'freckles') {
      for (const side of sides) {
        for (let i = 0; i < 6; i += 1) {
          studio.ellipsoid(parent, pin(side * (.087 + (i % 3) * .039), -.030 - i / 3 * .025), [.005, .004, .002], dark);
        }
      }
    } else if (['scar', 'crackle'].includes(visual.face_detail)) {
      const crack = visual.face_detail === 'crackle';
      const scar = studio.material(crack ? studio.darken(skin, .26) : studio.lighten(skin, .15));
      studio.line(parent, [pin(-.179, -.023), pin(-.165, -.071), pin(-.138, -.116)], .005, scar);
      if (crack) studio.line(parent, [pin(-.165, -.071), pin(-.116, -.084)], .003, scar);
    }
  }

  function hangingHair(studio, parent, width, style, color, underCover, rim = Infinity) {
    for (const side of sides) {
      if (style === 'long' || style === 'bob') {
        const length = style === 'bob' ? .211 : .321;
        const lower = -length * 1.08;
        const upper = Math.min(length * .92, rim - .018);
        studio.ellipsoid(parent, [side * .206 * width, (upper + lower) * .5, -.071], [.098, (upper - lower) * .5, .130],
          studio.material(color, 'matte', true), -side * .12);
        continue;
      }
      for (let strand = 0; strand < 3; strand += 1) {
        const start = [side * (.222 + strand * .019) * width, Math.min(underCover ? .17 : .222, rim - .050),
          .025 - strand * .053];
        const finish = [side * (.279 + strand * .025) * width, -.351 + strand * .023, .016 - strand * .057];
        const material = studio.material(studio.lighten(color, strand * .026), 'matte', true);
        for (let i = 0; i < 6; i += 1) {
          const point = between(start, finish, (i + .5) / 6);
          const tuft = shift(point, 0, 0, Math.sin(i * .48) * .024);
          studio.ellipsoid(parent, tuft, [.036 * (1 - i * .07), .080, .036], material, -side * .08);
        }
      }
    }
  }

  function braids(studio, parent, {width, height}, gear, color) {
    const materials = [studio.material(studio.darken(color, .22), 'matte', true),
      studio.material(studio.darken(color, .13)), studio.material(color), studio.material(studio.lighten(color, .13))];
    const tie = studio.material('#bb9962', 'metal');
    const taper = (t) => (.34 + .66 * Math.min(1, t / .14)) * (1 - .44 * t)
      * (1 - .92 * Math.max(0, (t - .87) / .13) ** 2);
    const hat = gear.look === 'hat';
    const hood = gear.look === 'hood';
    const helm = gear.look === 'helm';
    const anchor = hat ? .218 : hood || helm ? .159 : .180;
    const depth = hat ? .075 : hood ? .050 : helm ? .021 : -.032;
    const drape = hood ? .172 : hat ? .042 : .068;
    for (const side of sides) {
      const rootX = side * anchor * width;
      let rootY = .225 * height;
      if (hat) {
        const brim = gear.id === 'scarlet-cap' ? .225 : .262;
        rootY = brim * height - .056 * rootX - .008;
      } else if (helm || hood) {
        rootY = (helm ? helmetBrow : .215) * height - .016;
      }
      function center(t) {
        const curve = Math.sin(t * Math.PI);
        return [rootX + side * width * ((.289 - anchor) * t + .052 * curve), blend(rootY, -.378, t),
          blend(depth, .169, t * t) + drape * curve];
      }

      // The three phase-shifted strands cross in front of and behind the center curve.
      const path = Array.from({length: 43}, (_, i) => center(i / 42));
      for (let strand = 0; strand < materials.length; strand += 1) {
        const loops = path.map((point, i) => {
          const t = i / 42;
          const weight = taper(t);
          const phase = 2 * Math.PI * (3.1 * t + (strand - 1) / 3);
          const core = strand === 0;
          const radius = (core ? .021 : .016) * weight;
          const x = point[0] + (core ? 0 : side * .024 * Math.cos(phase) * weight);
          const z = point[2] + (core ? 0 : .017 * Math.sin(2 * phase) * weight);
          return Array.from({length: 8}, (_, j) => {
            const angle = j * Math.PI / 4;
            return [x - radius * Math.sin(angle), point[1], z + radius * Math.cos(angle)];
          });
        });
        studio.loft(parent, loops, materials[strand]);
      }
      studio.ring(parent, center(.9), .040 * taper(.9) + .004, .010, tie, false);
    }
  }

  function hairstyle(studio, parent, form, style, color, underHat) {
    if (style === 'bald') return;
    const {width, height} = form;
    const top = .275 * height;
    if (!underHat) {
      const scalp = studio.material(color, 'matte', true);
      if (style !== 'mohawk') {
        const closeCut = style === 'undercut';
        studio.ellipsoid(parent, [0, top * .53, -.066],
          [(closeCut ? .229 : .251) * width, .235, .177], scalp);
      }
      if (style === 'mohawk') {
        const highlight = studio.material(studio.lighten(color, .08));
        for (let i = 0; i < 5; i += 1) {
          studio.ellipsoid(parent, [0, top + .080 + Math.sin(i * .62) * .050, .130 - i * .065],
            [.079, .109 - i * .012, .073], highlight, -.22);
        }
      } else if (style === 'curly') {
        for (let i = 0; i < 11; i += 1) {
          const angle = 2 * Math.PI * i / 11;
          studio.ellipsoid(parent, [Math.sin(angle) * .201 * width, top - Math.abs(Math.sin(angle)) * .047,
            Math.cos(angle) * .142], [.089, .103 + Math.sin(i * 2) * .011, .080],
            studio.material(studio.lighten(color, (i % 4) * .026)));
        }
      } else {
        const sweep = ['cropped', 'bun'].includes(style) ? .14 : .225;
        for (let i = 0; i < 5; i += 1) {
          studio.ellipsoid(parent, [-.146 * width + i * .048, top - .024 + i * .015, .132 - i * .017],
            [sweep - i * .010, .075 + i * .004, .078], studio.material(studio.lighten(color, i * .024)),
            style === 'cropped' ? -.10 : -.37);
        }
        if (style === 'bun') {
          studio.ellipsoid(parent, [.019, top + .09, -.179], [.127, .116, .109], scalp);
          studio.ring(parent, [.019, top + .014, -.154], .083, .012, studio.material(studio.lighten(color, .08)), false);
        }
      }
    }
    if (['long', 'locs', 'bob'].includes(style)) hangingHair(studio, parent, width, style, color, underHat);
  }

  function helmetDome({rings, width, height, sectionAt}) {
    const brow = helmetBrow * height;
    const [top, , front, back] = rings.at(-1);
    const sections = [sectionAt(brow), ...rings.filter(([y]) => y > brow)];
    // Preserve the head's cross-section and raise the metal crown away from the scalp.
    const dome = sections.map(([y, w, frontDepth, backDepth]) => [y + (y - brow) / (top - brow) * .040,
      w + .026 * width, frontDepth + .024, backDepth + .024]);
    dome.push([top + .052, .003, front, back]);
    return dome;
  }

  function hood(studio, parent, {width, height}, color) {
    // The open face edge and the back of the hood use the same continuous cloth surface.
    const stations = [
      [.276, .354, -.308, .162, .035], [.291, .373, -.326, .174, .035],
      [.341, .428, -.354, .104, .029], [.354, .458, -.365, -.042, .012],
      [.314, .429, -.359, -.188, 0], [.223, .343, -.317, -.265, 0],
      [.104, .176, -.149, -.309, 0], [.002, .025, .021, -.318, 0],
    ];
    const loops = stations.map(([w, crown, hem, depth, fold]) => Array.from({length: 32}, (_, index) => {
      const angle = index * Math.PI / 16;
      const rise = Math.cos(angle);
      const center = (crown + hem) * .5;
      const taper = 1 - .21 * Math.max(0, rise) - .24 * Math.max(0, -rise);
      return [Math.sin(angle) * width * w * taper, (center + (crown - hem) * .5 * rise) * height,
        depth + fold * rise];
    }));
    const lining = [loops[0], ...loops.slice(2).map((loop) => {
      const center = (loop[0][1] + loop[16][1]) * .5;
      return loop.map(([x, y, z]) => [x * .955, blend(y, center, .045), blend(z, -.04, .045)]);
    })].map((loop) => [...loop].reverse());
    studio.loft(parent, lining, studio.material(studio.darken(color, .40)));
    studio.loft(parent, loops.slice(0, 2), studio.material(studio.lighten(color, .17)));
    studio.loft(parent, loops.slice(1), studio.material(color, 'matte', true), true);
  }

  function headwear(studio, parent, form, gear, color) {
    const {width, height} = form;
    const style = gear.look;
    if (!['hood', 'helm', 'hat', 'circlet'].includes(style)) return;
    const cloth = studio.material(color, 'matte', true);
    const seam = studio.material(studio.lighten(color, .25));
    const metal = studio.material(color, 'metal', true);
    if (style === 'hood') {
      hood(studio, parent, form, color);
    } else if (style === 'helm') {
      studio.shell(parent, helmetDome(form), metal);
      for (const side of sides) {
        const cheek = [[side * .228 * width, .176 * height, .167], [side * .304 * width, .126, .133],
          [side * .284 * width, -.174, .137], [side * .226 * width, -.213, .153],
          [side * .214 * width, -.026, .175]];
        studio.panel(parent, cheek, metal, .112);
        studio.line(parent, [cheek[0], cheek[4], cheek[3]], .007, seam);
      }
      studio.ellipsoid(parent, [0, .162 * height, .178], [.261 * width, .034, .067], metal);
      studio.ellipsoid(parent, [0, .106 * height, .211], [.021, .053, .036], metal);
    } else if (style === 'hat') {
      const cap = gear.id === 'scarlet-cap';
      const brim = (cap ? .225 : .262) * height;
      studio.ellipsoid(parent, [0, brim, .010], [(cap ? .334 : .431) * width, .029, cap ? .316 : .338], cloth, -.056);
      studio.shell(parent, [[brim, .273 * width, .240, .240], [brim + .052, .255 * width, .232, .221],
        [brim + (cap ? .131 : .200), .171 * width, .171, .152],
        [brim + (cap ? .146 : .241), .005, .018, .002]], cloth);
      // Match the taper and keep the band outside the crown throughout the orbit.
      studio.shell(parent, [[brim + .018, .272 * width, .245, .242], [brim + .046, .262 * width, .240, .230]], seam);
    } else {
      const band = studio.ring(parent, [0, .158 * height, 0], .251 * width, .030, metal, false, .94);
      band.rotation[2] = .045;
      studio.ellipsoid(parent, [0, .170 * height, .251], [.036, .056, .022], studio.material('#4daea6', 'gem'));
    }
  }

  function build(studio, head, visual = {}, gear = {}, tone = '#706a66', scale = 1) {
    const race = visual.race || 'human';
    const form = landmarks(visual);
    const skin = select(skinColors, visual.skin, 'tawny');
    const hair = select(hairColors, visual.hair_color, 'chestnut');
    const style = visual.hair || 'swept';
    const parts = studio.group(head, [0, 0, 0], [0, 0, 0], [scale, scale, scale]);
    studio.shell(parts, form.rings, studio.material(skin, 'matte', true));
    if (!['hood', 'helm'].includes(gear.look)) {
      ears(studio, parts, form, race, skin);
      hairstyle(studio, parts, form, style, hair, gear.look === 'hat');
      horns(studio, parts, race);
    } else if (['locs', 'long'].includes(style)) {
      const rim = (gear.look === 'helm' ? helmetBrow : .215) * form.height;
      hangingHair(studio, parts, form.width, style, hair, true, rim);
    }
    if (style === 'braids') braids(studio, parts, form, gear, hair);

    const dark = studio.material(studio.mix(studio.darken(skin, .52), '#292130', .32));
    eyes(studio, parts, form.pin, visual, hair, dark);
    if (race === 'dragonborn') muzzle(studio, parts, form.pin, skin, dark);
    else noseAndMouth(studio, parts, form.pin, skin, dark, race === 'half-orc');
    details(studio, parts, form, visual, skin, dark);
    headwear(studio, parts, form, gear, tone);
  }

  window.BrackenreachMeshHead = Object.freeze({build, SKIN: skinColors});
})();
