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
  const streakColors = {crimson: '#d34851', silver: '#d4d8e0', gold: '#d9a348', teal: '#44a6a5'};
  const stages = {child: [.85,1.12,.78], teen: [.95,1.05,.91], adult: [1,1,1], elder: [1.04,.88,1.06]};
  const partAngles = {left: .64, center: 0, right: -.64, natural: -.38};
  // Profiles remain in skull-local space as the character grows or turns.
  const noses = {
    // ridge bend, tip offset, bridge height, tip height, tip projection, wingspan
    straight: [0, 0, .023, -.055, .064, .051],
    aquiline: [0, 0, .058, -.087, .097, .049],
    button: [0, 0, .017, -.032, .053, .043],
    broad: [0, 0, .023, -.055, .056, .080],
    crooked: [-.021, .036, .049, -.068, .084, .056],
  };
  const lids = {
    // half-width, upper and lower opening, outer-corner lift
    almond: [.059, .028, .018, .010], hooded: [.065, .010, .018, .002],
    round: [.054, .039, .030, .001], upturned: [.064, .026, .018, .029],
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
  // A compact sculpting brush with a smooth edge, measured in skull space.
  function prominence(x, y, cx, cy, span, rise) {
    const u = (x - cx) / span;
    const v = (y - cy) / rise;
    const radius = Math.max(0, 1 - u * u - v * v);
    return radius * radius;
  }

  function landmarks(visual) {
    const [faceWidth, chinWidth, faceHeight] = select(proportions, visual.face, 'oval');
    const width = faceWidth * (['dragonborn', 'half-orc'].includes(visual.race) ? 1.1 : 1);
    const jaw = chinWidth * (['dwarf', 'dragonborn', 'half-orc'].includes(visual.race) ? 1.09 : 1);
    const height = faceHeight * (['child', 'teen'].includes(visual.life_stage) ? .92 : 1);
    const [chin] = select(stages, visual.life_stage, 'adult');
    const level = (y) => y * height * (y < 0 ? chin : 1);
    const rings = skull.map(([y, w, front, back]) => [level(y), w * blend(width, jaw, bounded(-y / .25)), front, back]);

    function sectionAt(y) {
      const upper = rings.findIndex(([ringY]) => ringY >= y);
      if (upper === -1) return rings.at(-1);
      const index = Math.max(1, upper);
      const lower = rings[index - 1];
      const top = rings[index];
      return between(lower, top, bounded((y - lower[0]) / (top[0] - lower[0])));
    }

    const youth = visual.life_stage === 'child' ? 1 : visual.life_stage === 'teen' ? .50 : 0;
    const aged = visual.life_stage === 'elder';
    // Sculpt the cheek, muzzle bed, orbital hollow and chin into one surface.
    // Use the same function for the underlying skin and all attached features.
    function relief(x, y, forward) {
      const u = Math.abs(x) / width;
      const v = y / (height * (y < 0 ? chin : 1));
      const cheek = prominence(u, v, .156, -.025 - youth * .026, .100, .084);
      const hollow = prominence(u, v, .174, -.119, .090, .091);
      const socket = prominence(u, v, .116, .048, .075, .042);
      const brow = prominence(u, v, .113, .100, .100, .044);
      const mouth = prominence(u, v, .012, -.145, .110, .082);
      const mental = prominence(u, v, .016, -.235, .118, .057);
      return bounded(forward * 2.8) * ((.027 + .013 * youth) * cheek
        - (aged ? .043 : .024 * (1 - youth)) * hollow - .019 * socket
        + .017 * brow + .015 * mouth + .021 * mental);
    }
    function pin(x, y, rise = .005) {
      const pointX = x * width;
      const pointY = level(y);
      const [, w, front, back] = sectionAt(pointY);
      const forward = Math.sqrt(Math.max(0, 1 - (pointX / w) ** 2));
      const z = (front - back) * .5 + (front + back) * .5 * forward;
      return [pointX, pointY, z + relief(pointX, pointY, forward) + rise];
    }

    // Keep the original contour stations exactly, adding rows only in the face.
    const sculpt = [];
    for (let row = 0; row < rings.length; row++) {
      const lower = rings[row], upper = rings[row + 1];
      const sections = upper && lower[0] < level(.222) ? 4 : 1;
      for (let i = 0; i < sections; i++) {
        const [y, w, front, back] = upper ? between(lower, upper, i / sections) : lower;
        sculpt.push(Array.from({length: 48}, (_, j) => {
          const a = j * Math.PI / 24, c = Math.cos(a), x = w * Math.sin(a);
          return [x, y, (front - back + (front + back) * c) * .5 + relief(x, y, c)];
        }));
      }
    }
    return {rings, sculpt, width, height, pin, sectionAt};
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
        // The helix narrows toward the lobe. The inset opens towards the temple.
        const ear = studio.group(parent, center, [-.11, side * .38, -side * .14]);
        studio.shell(ear, [[-.087,.009,.008,.010],[-.076,.031,.027,.024],[-.051,.042,.037,.033],
          [-.016,.052,.043,.043],[.034,.063,.048,.043],[.070,.054,.039,.038],
          [.091,.028,.024,.025],[.094,.004,.004,.006]], outer, 20);
        const earPin = (x,y,z) => [side*x,y,z];
        const fold = [[-.018,.034,.045],[.009,.057,.045],[.033,.046,.039],
          [.037,.021,.039],[.020,-.002,.044],[.006,-.026,.042],[-.014,-.023,.042]];
        studio.panel(ear, fold.map(p => earPin(...p)), inset, .006);
        studio.line(ear, [[-.009,-.032,.045],[.011,-.006,.050],[.014,.012,.049],[.026,.029,.046]]
          .map(p => earPin(...p)), .004, outer);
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

  function facePlanes(studio, parent, pin, visual, skin) {
    const shadow = studio.material(studio.mix(studio.darken(skin, .10), '#845a72', .055));
    const cheek = studio.material(studio.mix(skin, '#a96657', .11));
    const light = studio.material(studio.lighten(skin, .065));
    const aged = visual.life_stage === 'elder';
    for (const side of sides) {
      // Short patches follow the convex cheek. The narrow ends taper into the skin.
      const stroke = (stations, pigment) => {
        const rows = [0, 1].map((top) => stations.map(([x, y, thickness]) =>
          pin(side * x, y + top * thickness, .0045)));
        if (side < 0) rows.forEach((row) => row.reverse());
        studio.patch(parent, rows, pigment);
      };
      stroke([[.056,-.010,.001], [.097,-.028,.011], [.147,-.033,.017],
        [.180,-.014,.011], [.198,.007,.001]], shadow);
      stroke([[.084,-.055,.001], [.117,-.061,.012], [.158,-.048,.016],
        [.185,-.032,.009], [.203,-.023,.001]], side < 0 ? light : cheek);
      if (aged) {
        const crease = studio.material(studio.mix(studio.darken(skin,.25),'#503548',.08));
        stroke([[.057,.014,.001],[.087,-.006,.004],[.118,-.012,.007],[.149,-.005,.005],[.168,.002,.001]], crease);
        stroke([[.169,.045,.001],[.185,.046,.005],[.201,.055,.002]], crease);
        stroke([[.164,.021,.001],[.183,.009,.005],[.198,.006,.001]], crease);
        stroke([[.059,-.106,.001], [.077,-.122,.007], [.088,-.143,.006], [.094,-.164,.001]], shadow);
        stroke([[.155,.018,.001], [.174,.030,.004], [.197,.032,.001]], shadow);
      }
    }
  }

  function eyes(studio, parent, pin, visual, hair, dark, skin) {
    const [span, top, bottom, tilt] = select(lids, visual.eye_shape, 'almond');
    const hooded = visual.eye_shape === 'hooded';
    const [, aperture] = select(stages, visual.life_stage, 'adult');
    const brow = studio.material(studio.mix(studio.darken(hair, .23), studio.darken(skin, .55), .15));
    const fold = studio.material(studio.darken(skin, hooded ? .17 : .10));
    const white = studio.material('#ece1d2');
    for (const side of sides) {
      const center = side * .115;
      const middle = .053;
      // Sclera, iris, pupil and lash share the same aperture and rounded surface.
      const limits = (x) => {
        const t = Math.max(-1, Math.min(1, (x - center) / span));
        const curve = Math.cos(t * Math.PI / 2);
        const line = middle + side * t * tilt;
        return [line - bottom * aperture * curve, line + top * aperture * curve];
      };
      const socket = (x, y, layer = 0) => pin(x, y, .014 + layer +
        .021 * Math.max(0, 1 - ((x - center) / span) ** 2 - ((y - middle) / .056) ** 2));
      const strip = (left, right, edges, material, layer) => {
        const rows = [0, .5, 1].map((v) => Array.from({length: 15}, (_, i) => {
          const x = blend(left, right, i / 14);
          const [low, high] = edges(x);
          return socket(x, blend(low, high, v), layer);
        }));
        studio.patch(parent, rows, material);
      };
      strip(center - span, center + span, limits, white, 0);
      const irisX = center + .003;
      const irisY = middle + (hooded ? .003 : 0);
      const disk = (rx, ry, color, layer) => strip(irisX - rx, irisX + rx, (x) => {
        const [low, high] = limits(x);
        const chord = ry * Math.sqrt(Math.max(.0001, 1 - ((x - irisX) / rx) ** 2));
        return [Math.max(low, irisY - chord), Math.min(high, irisY + chord)];
      }, studio.material(color), layer);
      const iris = visual.eyes === 'mismatched' && side > 0 ? '#83beca' : select(eyeColors, visual.eyes, 'hazel');
      disk(.026, .030, studio.darken(iris, .53), .0018);
      disk(.021, .026, iris, .0034);
      disk(.010, .020, '#211c27', .0050);
      const catchY = Math.min(irisY + .008, limits(irisX - .006)[1] - .005);
      studio.ellipsoid(parent, socket(irisX - .006, catchY, .007), [.005, .004, .002],
        studio.material('#ffeecf', 'unlit'));
      const border = (upper, thickness, layer, surface) => strip(center - span, center + span, (x) => {
        const [low, high] = limits(x);
        const u = (x - center) / span;
        const width = thickness * (.20 + .80 * Math.cos(u * 1.14));
        return upper ? [high - .001, high + width] : [low - width, low + .001];
      }, surface, layer);
      border(true, hooded ? .012 : .007, .008, dark);
      border(false, .003, .006, dark);
      strip(center - span * .90, center + span * .95, (x) => {
        const high = limits(x)[1], t = Math.max(0, 1 - ((x - center) / span) ** 2);
        const y = high + (hooded ? .012 : .010) + .005 * t;
        return [y, y + (hooded ? .008 : .004) * t];
      }, fold, -.004);

      // Brow stations run from the nose toward the temple. Each side of the
      // skeptical pair has its own arch, height and inclination.
      const shape = visual.brow_shape;
      const lifted = shape === 'skeptical' && side > 0;
      const arch = shape === 'straight' ? .003 : shape === 'arched' || lifted ? .037 : .017;
      const height = .104 + (lifted ? .026 : shape === 'skeptical' ? -.007 : 0);
      const thick = shape === 'straight' ? .023 : lifted ? .013 : .018;
      const stations = [[-.059, 0, .55], [-.039, .005, 1], [.005, arch * .72, .92],
        [.030, arch, .68], [.067, .005, .09]];
      const rows = [-.20, .80].map((v) => stations.map(([offset, rise, weight]) =>
        pin(center + side * offset, height + rise + thick * v * weight, .014)));
      if (side < 0) rows.forEach((row) => row.reverse());
      studio.patch(parent, rows, brow);
    }
  }

  function noseAndMouth(studio, parent, pin, skin, dark, visual) {
    const [bend, offset, ridge, tipY, reach, wing] = select(noses, visual.nose_shape, 'straight');
    const [, , growth] = select(stages, visual.life_stage, 'adult');
    const tip = pin(offset, tipY, reach * growth);
    // A single continuous crest connects the bridge, tip and underside to the
    // wings. The crooked profile moves the crest through the medial plane.
    const stations = [[tipY - .027, offset * .62, wing * .59, reach * .20],
      [tipY - .008, offset * .78, wing, reach * .65],
      [tipY + .012, offset, wing * .81, reach], [.007, bend, wing * .59, ridge + .022],
      [.058, bend * .69, wing * .53, ridge], [.094, bend * .12, wing * .55, .007]];
    const grid = stations.map(([y, x, width, projection]) =>
      [-1,-.55,0,.55,1].map((u) => pin(x + u * width, y, .002 + projection * growth * (1 - Math.abs(u) ** 1.45))));
    studio.patch(parent, grid, studio.material(skin));
    for (const side of sides) {
      const wingX = offset * .74 + side * wing * .73;
      const nostril = pin(wingX, tipY - .008, reach * .33 * growth);
      studio.ellipsoid(parent, nostril, [wing * .27,.012,.011], studio.material(skin), side * .17);
      studio.ellipsoid(parent, shift(nostril, 0,-.004,.008), [wing * .17,.0036,.004], dark, side * .14);
    }
    const gleam = studio.material(studio.lighten(skin, .075));
    studio.panel(parent, [pin(offset - .013, tipY + .012, reach * growth * .86), shift(tip,0,.014,.004),
      pin(offset + .012, tipY + .010, reach * growth * .88)], gleam, .002);
    const upperLip = studio.material(studio.mix(studio.darken(skin,.20), '#994757', .16));
    const lowerLip = studio.material(studio.mix(skin, '#a05761', .18));
    const lips = [[-.086,-.155,.001,.001],[-.053,-.158,.013,.011],[-.023,-.159,.020,.018],
      [0,-.156,.011,.020],[.022,-.156,.019,.018],[.054,-.155,.012,.011],[.085,-.151,.001,.001]];
    const seam = lips.map(([x,y]) => pin(x,y,.014));
    const lipSurface = (upper) => [0,.52,1].map(v => lips.map(([x,y,peak,depth]) => {
      const t = upper ? v : 1-v, volume = Math.max(0,1 - Math.abs(x)/.086);
      return pin(x, y + (upper ? peak : -depth)*t, .005+.009*(1-t)+.010*volume*Math.sin(Math.PI*t));
    }));
    studio.patch(parent,lipSurface(true),upperLip);
    studio.patch(parent,lipSurface(false),lowerLip);
    studio.line(parent,seam,.0027,dark);
    if (visual.race === 'half-orc') {
      const ivory = studio.material('#e1d5b5');
      for (const side of sides) {
        studio.rod(parent, pin(side * .065, -.164, .013), pin(side * .077, -.101, .025), .017, .002, ivory);
      }
    }
  }

  function muzzle(studio, parent, pin, skin, dark, visual) {
    const [bend, offset, ridge, tipY, reach, wing] = select(noses, visual.nose_shape, 'straight');
    const jaw = studio.group(parent, [offset * .44, (tipY + .055) * .34, .012],
      [(ridge - .023) * .8, bend * 2, 0], [.86 + wing * 2.75, 1, .78 + reach * 2.98]);
    const snout = studio.ellipsoid(jaw, [0, -.083, .216], [.194, .108, .167],
      studio.material(studio.lighten(skin, .034), 'matte', true));
    snout.rotation[0] = -.085;
    studio.ellipsoid(jaw, [0, -.154, .200], [.173, .076, .153], studio.material(studio.darken(skin, .09)));
    studio.line(jaw, [[-.158, -.137, .282], [-.078, -.152, .339], [0, -.150, .361],
      [.083, -.151, .334], [.159, -.132, .283]], .006, dark);
    const scale = studio.material(studio.darken(skin, .16));
    for (const side of sides) {
      studio.ellipsoid(jaw, [side * .066, -.060, .368], [.022, .009, .009], dark, side * .24);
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

  function hangingHair(studio, parent, width, style, color, underCover, rim, streak, streakSide) {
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
        const strandColor = streak && side === streakSide && strand === 0 ? streak : color;
        const material = studio.material(studio.lighten(strandColor, strand * .026), 'matte', true);
        for (let i = 0; i < 6; i += 1) {
          const point = between(start, finish, (i + .5) / 6);
          const tuft = shift(point, 0, 0, Math.sin(i * .48) * .024);
          studio.ellipsoid(parent, tuft, [.036 * (1 - i * .07), .080, .036], material, -side * .08);
        }
      }
    }
  }

  function braids(studio, parent, {width, height}, gear, color, streak, streakSide) {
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
        const dyed = streak && side === streakSide && strand === 2;
        studio.loft(parent, loops, dyed ? studio.material(streak) : materials[strand]);
      }
      studio.ring(parent, center(.9), .040 * taper(.9) + .004, .010, tie, false);
    }
  }

  function hairstyle(studio, parent, form, visual, color, gear) {
    const style = visual.hair || 'swept';
    if (style === 'bald') return;
    const {width, height, rings, sectionAt} = form;
    const streak = select(streakColors, visual.hair_streak, 'none');
    const part = select(partAngles, visual.hair_part, 'natural');
    const streakSide = part < 0 ? 1 : -1;
    const covered = ['hat','hood','helm'].includes(gear.look);
    const rim = gear.look === 'helm' ? helmetBrow : gear.look === 'hood' ? .215 :
      gear.id === 'scarlet-cap' ? .225 : .262;
    const top = rings.at(-1)[0];
    const close = ['cropped','undercut','mohawk'].includes(style);
    const partedLocks = ['swept','bob','long'].includes(style);
    const base = studio.material(color, 'matte', true);
    // Each longitude starts at its own hairline and follows the actual skull.
    // The parted front has a high notch and a longer bang on its sweeping side.
    function surface(angle, t, rise = 0) {
      const c = Math.cos(angle), sn = Math.sin(angle);
      const delta = Math.atan2(Math.sin(angle - part), Math.cos(angle - part));
      const front = Math.max(c, 0);
      const notch = Math.exp(-(delta ** 2) / .052);
      const sweep = .5 + .5 * Math.tanh(delta * (part > 0 ? -3 : 3));
      let line = (.025 + .174 * c + (close ? .065 : 0)) * height;
      if (!close) line += (.050 * notch - .060 * sweep) * front * height;
      if (partedLocks && !covered) {
        // Divide the hairline into unequal locks and leave a visible part.
        const wave = 4.5*delta + .75*Math.sin(2*delta);
        line -= .022*(.3+.7*front)*Math.max(0,Math.sin(wave))**2;
        if (visual.life_stage === 'elder') line += .027*front*(1-notch);
      }
      let crown = top;
      let volume = close ? .021 : .041;
      if (covered) {
        crown = (rim - .005) * height - (gear.look === 'hat' ? .015 * sn : 0);
        line = Math.min(line, crown - .022);
        volume = gear.look === 'helm' ? .004 : .013;
      }
      const level = blend(line, crown, t);
      const [, w, near, back] = sectionAt(level);
      const cap = covered ? 1 : Math.sqrt(1 - t);
      const depth = volume * cap * (.75 + .37 * sweep - .45 * notch * front);
      const radius = depth + rise;
      const lift = covered ? 0 : (.018 + volume * .68) * Math.sin(t * Math.PI / 2);
      return [(w + radius) * sn, level + lift, (near - back) / 2 + ((near + back) / 2 + radius) * c];
    }
    const count = 56;
    if (style !== 'mohawk') {
      const shell = Array.from({length: 15}, (_, y) => Array.from({length: count}, (_, i) =>
        surface(i * 2 * Math.PI / count, y / 14)));
      studio.loft(parent, shell, base, !covered);
      // Painted tapered locks converge toward the part and wrap with the hair.
      const strokes = [-2.65,-1.92,-1.30,-.83,-.43,.34,.73,1.16,1.78,2.47];
      for (const [index, relative] of strokes.entries()) {
        const dyed = Boolean(streak) && (part <= 0 ? index === 6 : index === 3);
        if (partedLocks && !covered) continue;
        const pigment = dyed ? streak : studio.lighten(color, index % 3 === 0 ? .12 : .064);
        const rows = Array.from({length: 13}, (_, i) => {
          const v = i / 12;
          const t = .022 + v * (covered ? .97 : .93);
          const curl = style === 'curly' ? .12 * Math.sin(v * 7) : 0;
          const theta = part + relative * (1 - .50 * t) + curl;
          const brush = (dyed ? .14 : .058) * (.10 + .90 * Math.sin(Math.PI * v) ** .65);
          return [surface(theta - brush,t,.006), surface(theta,t,.007), surface(theta + brush,t,.006)];
        });
        studio.patch(parent, rows, studio.material(pigment));
      }
      if (partedLocks && !covered) {
        // Each lock is a curved ribbon with thickness across its center. The
        // tips fan out from the part and taper at different points on the brow.
        for (const [i, root] of [-2.55,-1.70,-1.05,-.59,-.29,.24,.57,1.06,1.68,2.48].entries()) {
          const bend = Math.sign(root), span = .15+.035*(i%3);
          const end = .002+.018*(i%3), tip = .018+.032*Math.max(0,Math.cos(part+root));
          const rows = Array.from({length:16}, (_,row) => {
            const v = row/15, t = end+(.91-end)*v;
            const envelope = .04+.96*Math.sin(Math.PI*v)**.75;
            const theta = part+root*(1-.65*v)+bend*.31*Math.sin(Math.PI*v);
            return [-1,-.51,0,.51,1].map(u => {
              const bulge = envelope*(1-u*u);
              const point = surface(theta+span*envelope*u,t,.003+.022*bulge);
              point[1] -= tip*(1-v)**4*(1-.35*Math.abs(u));
              return point;
            });
          });
          const dyed = streak && (part <= 0 ? i === 6 : i === 3);
          const pigment = dyed ? streak : i%3 === 1 ? studio.darken(color,.065) : studio.lighten(color,.025*(i%3));
          studio.patch(parent,rows,studio.material(pigment));
        }
      }
    }
    if (!covered && style === 'mohawk') {
      for (let i = 0; i < 6; i++) {
        const crest = studio.ellipsoid(parent, [Math.sin(part) * .045, top - .013 + Math.sin(i * .62) * .046,
          .139 - i * .065], [.053, .100 - i * .008, .072],
          studio.material(i < 2 && streak ? streak : color, 'matte', true), -part / 3);
        crest.rotation[0] = -.32;
      }
    } else if (!covered && style === 'curly') {
      for (let i = 0; i < 13; i++) {
        const angle = i * Math.PI * 2 / 13 + part;
        const center = surface(angle, .29 + .043 * Math.cos(i * 3));
        studio.ellipsoid(parent, center, [.061, .064 + .010 * Math.sin(i), .060],
          studio.material(streak && i === 1 ? streak : studio.lighten(color, (i % 3) * .032)), angle * .13);
      }
    } else if (!covered && style === 'bun') {
      studio.ellipsoid(parent, [0, top + .055, -.144], [.124,.112,.115], base);
      studio.ring(parent, [0, top - .012, -.137], .081,.009, studio.material(studio.lighten(color,.14)), false);
    }
    if (['long','locs','bob'].includes(style)) {
      hangingHair(studio, parent, width, style, color, covered, covered ? rim * height : Infinity, streak, streakSide);
      if (style !== 'locs') for (const side of sides) {
        const lower = style === 'long' ? -.345 : -.202;
        const start = Math.min(.207, rim - .043) * height;
        const loops = Array.from({length: 10}, (_, i) => {
          const t = i / 9;
          const bulk = (.42 + .58 * Math.sin(Math.PI * t) ** .6) * (1 - .92 * t ** 4);
          const x = side * (.205 + .061 * Math.sin(t * 2.3)) * width;
          const z = .142 - .035 * t + .025 * Math.sin(t * 4);
          return Array.from({length: 10}, (_, j) => {
            const angle = j * Math.PI / 5;
            return [x - .033 * bulk * Math.sin(angle), blend(start,lower,t), z + .027 * bulk * Math.cos(angle)];
          });
        });
        studio.loft(parent, loops, studio.material(streak && side === streakSide ? streak : studio.lighten(color,.06)));
      }
    }
    if (style === 'braids') braids(studio, parent, form, gear, color, streak, streakSide);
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
    const parts = studio.group(head, [0, 0, 0], [0, 0, 0], [scale, scale, scale]);
    studio.loft(parts, form.sculpt, studio.material(skin, 'matte', true));
    if (!['hood', 'helm'].includes(gear.look)) {
      ears(studio, parts, form, race, skin);
      horns(studio, parts, race);
    }
    hairstyle(studio, parts, form, visual, hair, gear);

    const dark = studio.material(studio.mix(studio.darken(skin, .52), '#292130', .32));
    facePlanes(studio, parts, form.pin, visual, skin);
    eyes(studio, parts, form.pin, visual, hair, dark, skin);
    if (race === 'dragonborn') muzzle(studio, parts, form.pin, skin, dark, visual);
    else noseAndMouth(studio, parts, form.pin, skin, dark, visual);
    details(studio, parts, form, visual, skin, dark);
    headwear(studio, parts, form, gear, tone);
  }

  window.BrackenreachMeshHead = Object.freeze({build, SKIN: skinColors});
})();
