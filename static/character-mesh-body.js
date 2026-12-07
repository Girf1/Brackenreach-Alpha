'use strict';

window.BrackenreachMeshBody = (() => {
  const TONES = {
    iron: '#8a9c9b', bronze: '#b78b59', leather: '#916344', green: '#718454',
    crimson: '#a04b4c', blue: '#597fa3', violet: '#835f98', ivory: '#c4b68e',
    gold: '#bd9550', black: '#4e555c',
  };
  const CLOTH = {
    cream: '#b69b72', umber: '#855f4a', burgundy: '#9a445c', forest: '#597a53',
    navy: '#4c678e', violet: '#865d9e', black: '#555968',
  };
  const CLASS_COLORS = {
    fighter: '#a85f50', rogue: '#8972ac', wizard: '#a886c5', cleric: '#cfa56e',
    ranger: '#91ad78', bard: '#cf796d', barbarian: '#c28558', paladin: '#c6aa73',
    druid: '#90b66f', monk: '#7ab5b4', sorcerer: '#b689c8', warlock: '#8baabf',
  };
  const BUILD = {slender: .89, balanced: 1, broad: 1.15, stout: 1.10};
  const STATURE = {dwarf: .86, elf: 1.05, halfling: .75, gnome: .76,
    'half-orc': 1.05, dragonborn: 1.08, tiefling: 1};
  const AGE = {child: .69, teen: .88, adult: 1, elder: .94};
  const SIDES = [-1, 1];

  function value(options, key, fallback) {
    return Object.hasOwn(options, key) ? options[key] : fallback;
  }

  function tone(item, fallback) {
    return value(TONES, item.tone, fallback);
  }

  function stretch(vector, scale) {
    return vector.map(component => component * scale);
  }

  function offset([x, y, z], dx, dy, dz) {
    return [x + dx, y + dy, z + dz];
  }

  function between([x, y, z], [tx, ty, tz], amount) {
    return [x + (tx - x) * amount, y + (ty - y) * amount, z + (tz - z) * amount];
  }

  function sleeve(studio, actor, shoulder, elbow, wrist, width, fabric) {
    // Cross sections follow the bent arm continuously through its elbow.
    const path = [
      [[shoulder[0]*.77,shoulder[1]+.021*width,shoulder[2]], .062],
      [[shoulder[0]*.91,shoulder[1]+.012*width,shoulder[2]], .099],
      [shoulder, .116], [between(shoulder, elbow, .23), .115],
      [between(shoulder, elbow, .54), .098], [between(shoulder, elbow, .86), .083],
      [elbow, .079], [between(elbow, wrist, .22), .080],
      [between(elbow, wrist, .50), .069], [between(elbow, wrist, .76), .059], [wrist, .048],
    ];
    const loops = path.map(([center,radius], i) => {
      const a = path[Math.max(0,i-1)][0], b = path[Math.min(path.length-1,i+1)][0];
      const tangent = b.map((v,k) => v-a[k]);
      const [x,y,z] = stretch(tangent,1/Math.hypot(...tangent));
      const yz = Math.hypot(y,z);
      const side = [yz,-x*y/yz,-x*z/yz], across = [0,z/yz,-y/yz];
      return Array.from({length:16}, (_, j) => {
        const angle = j * Math.PI/8;
        const fold = (i === 6 || i === 7) ? .06*Math.cos(3*angle+.45*i) : 0;
        const r = radius*width*(1+fold);
        return center.map((v,k) => v+r*(side[k]*Math.cos(angle)+.91*across[k]*Math.sin(angle)));
      });
    });
    studio.loft(actor, loops, fabric);
  }

  function build(studio, actor, hero) {
    const visual = hero.visual || {};
    const inventory = hero.equipment || {};
    const ancestry = visual.race || 'human';
    const stage = visual.life_stage || hero.profile?.life_stage || 'adult';
    const shape = visual.build || 'balanced';
    const height = value(STATURE, ancestry, 1) * value(AGE, stage, 1) * (shape === 'stout' ? .95 : 1);
    const width = value(BUILD, shape, 1) * height ** .53;
    const shoulders = .372 * width;
    const beltY = height * .89;
    const shoulderY = height * 1.399;
    const neckY = height * 1.48;
    const headScale = height ** .38;
    const headY = neckY + .243 * headScale;
    const {material, lighten, darken, mix, shell, rod, ellipsoid, group} = studio;
    const head = window.BrackenreachMeshHead;
    const skin = material(value(head.SKIN, visual.skin, head.SKIN.tawny), 'matte', true);
    const {armor = {}, cloak = {}, accessory = {}, boots = {}} = inventory;
    const armorLook = armor.look || 'cloth';
    const accent = value(CLASS_COLORS, visual.class, '#ab9a73');
    const fabric = value(CLOTH, visual.clothing_color, tone(armor, '#796952'));
    const outfit = material(fabric, 'matte', true);
    const top = material(lighten(fabric, .12));
    const trousers = material(mix(darken(fabric, .52), '#343441', .49), 'matte', true);
    const leather = material('#554037', 'matte', true);
    const metalColor = tone(armor, '#8a9c9b');
    const metal = material(metalColor, 'metal', true);
    if (cloak.look && cloak.look !== 'bare') drape(studio, actor, cloak, shoulders, shoulderY, height);

    const sockets = {head: [0, headY, 0], belt: [0,beltY,0]};
    for (const side of SIDES) {
      const hip = [side * .121 * width, beltY - .024, .008];
      const knee = [side * .165 * width, height * .474, .042];
      const ankle = [side * .199 * width, height * .125, .002];
      rod(actor, hip, knee, .13 * width, .082 * width, trousers);
      ellipsoid(actor, knee, stretch([.080, .079, .081], width), trousers);
      rod(actor, knee, ankle, .081 * width, .064 * width, trousers);
      footwear(studio, actor, boots, ankle, knee, width, skin);

      const near = side < 0;
      const socket = [side * shoulders * .91, shoulderY - .035 * height, 0];
      const elbow = [side * (shoulders + .126 * width), height * (near ? 1.213 : 1.131), .041];
      const wrist = [side * (shoulders + .164 * width), height * (near ? 1.185 : 1.038), near ? .247 : .166];
      sleeve(studio, actor, socket, elbow, wrist, width, outfit);
      rod(actor, between(wrist, elbow, .37), wrist, .064 * width, .054 * width, armorLook === 'plate' ? metal : top);
      if (armorLook === 'plate') {
        ellipsoid(actor, offset(socket, side * .017, .030, .034), stretch([.168, .086, .148], width), metal, side * -.13);
      }
      const forearm = Math.hypot(wrist[0] - elbow[0], wrist[1] - elbow[1], wrist[2] - elbow[2]);
      const palm = between(elbow, wrist, 1 + .048 * width / forearm);
      const hand = near ? 'main' : 'off';
      sockets[hand+'Hand'] = palm;
      sockets[hand+'Wrist'] = wrist;
      sockets[hand+'Elbow'] = elbow;
      sockets[hand+'Shoulder'] = socket;
      sockets[hand+'Knee'] = knee;
      const gloved = ['plate','mail','leather'].includes(armorLook);
      const palmGroup = group(actor,palm,[0,-side*.22,-side*.13],stretch([1,1,1],width));
      const hide = gloved ? leather : skin;
      shell(palmGroup,[[-.054,.021,.014,.025],[-.044,.042,.033,.031],[-.016,.049,.041,.037],
        [.018,.047,.035,.038],[.052,.035,.027,.031],[.060,.020,.022,.024]],hide,14);
      const thumb = ellipsoid(palmGroup,[-side*.034,.006,.027],[.022,.043,.020],hide,side*.69);
      thumb.rotation[0] = -.39;
      for (let finger=0;finger<3;finger++) {
        ellipsoid(palmGroup,[side*(.004+finger*.004),.018-finger*.024,.029-finger*.003],
          [.038-finger*.003,.016,.018],hide,-side*.11);
      }
    }
    shell(actor, [
      [beltY - .102, .216 * width, .104, .122], [beltY - .039, .247 * width, .130, .132],
      [beltY + .075, .231 * width, .137, .129], [1.118 * height, .263 * width, .163, .142],
      [1.304 * height, .321 * width, .192, .144], [shoulderY, shoulders, .126, .115],
      [neckY + .012, .082 * width, .065, .083],
    ], outfit);
    rod(actor, [0, shoulderY - .005, .012], [0, headY - .169 * headScale, .014], .091 * width, .086 * width, skin);
    dressTorso(studio, actor, {
      style: visual.style || 'simple', armor: armorLook, sigil: visual.sigil || 'rune',
      accessory, shoulders, beltY, shoulderY, neckY, fabric, accent, metal, metalColor,
    });
    const covering = inventory.head || {};
    const headSocket = group(actor, sockets.head);
    head.build(studio, headSocket, {...visual, life_stage: stage}, covering, tone(covering, '#706a66'), headScale);
    if (!hero.grounded) {
      equipWeapon(studio, actor, inventory.weapon || {}, sockets.mainHand, width, height);
      equipOffhand(studio, actor, inventory.offhand || {}, sockets.offHand, shoulders, shoulderY, width);
      if (accessory.look === 'ring') {
        studio.ring(actor, offset(sockets.offHand, .005, -.018, .028), .027 * width, .009,
          material(tone(accessory, '#b78b59'), 'metal'), false);
      }
    }
    return {
      sockets,
      portrait_y: headY + .067 * headScale, portrait_size: 1.08 * headScale,
      full_y: (headY + .47 * headScale) * .49, full_size: (headY + .59 * headScale) * 1.14,
    };
  }

  function footwear({material, lighten, darken, ellipsoid, rod}, actor, boots, ankle, knee, width, skin) {
    const look = boots.look || 'shoes';
    const color = tone(boots, '#473d42');
    const upper = material(color, look === 'greaves' ? 'metal' : 'matte', true);
    const sole = material(darken(color, .41), 'matte', true);
    const trim = material(lighten(color, .22));
    const point = [ankle[0], .061 * width, .088];
    ellipsoid(actor, offset(point, 0, -.025 * width, 0), stretch([.102, .028, .148], width), sole);
    ellipsoid(actor, point, stretch([.094, .056, .143], width), look === 'sandals' ? skin : upper);
    if (look === 'sandals') {
      rod(actor, offset(point, ...stretch([-.069, .024, .080], width)),
        offset(point, ...stretch([.068, .034, -.031], width)), .014, .014, upper);
      rod(actor, offset(point, ...stretch([.063, .024, .067], width)),
        offset(point, ...stretch([-.058, .037, -.026], width)), .014, .014, upper);
    } else if (look === 'greaves' || look === 'boots') {
      const cuff = between(ankle, knee, look === 'greaves' ? .48 : .35);
      rod(actor, offset(ankle, 0, -.035, 0), cuff, .077 * width, .090 * width, upper);
      rod(actor, offset(cuff, 0, -.029 * width, 0), cuff, .091 * width, .090 * width, trim);
      if (look === 'greaves') {
        rod(actor, offset(ankle, 0, 0, .078 * width), offset(cuff, 0, 0, .090 * width), .008 * width, .012 * width, trim);
      }
    }
  }

  function drape({material, darken, lighten, mix, panel, line}, actor, cloak, shoulder, y, height) {
    const color = tone(cloak, '#7d5d50');
    const textile = material(darken(color, .18), 'matte', true);
    const seam = material(mix(lighten(color, .33), '#bb9662', .31));
    const hasTrim = cloak.look === 'mantle' || cloak.look === 'shawl';
    const hem = height * (hasTrim ? .68 : .35);
    const cape = [
      [0, y + .032, -.075], [-shoulder, y - .010, -.078], [-shoulder * 1.32, hem + .067, -.214],
      [-shoulder * .68, hem, -.239], [0, hem + .027, -.336], [shoulder * .78, hem - .012, -.272],
      [shoulder * 1.23, hem + .059, -.185], [shoulder, y - .010, -.072],
    ];
    panel(actor, cape, textile, .029);
    if (hasTrim) {
      const overcoat = material(color, 'matte', true);
      for (const side of SIDES) {
        const edge = [
          [side * .094, y + .067, .078], [side * shoulder * .88, y + .040, .110],
          [side * shoulder * 1.08, y - .067, .101], [side * shoulder * .57, y - .118, .193],
          [side * .116, y - .024, .167],
        ];
        panel(actor, edge, overcoat, .075);
        line(actor, edge.slice(2), .010, seam);
      }
      line(actor, cape.slice(2, 7), .009, seam);
    }
  }

  function dressTorso(studio, actor, details) {
    const {material, lighten, darken, mix, shell, box, panel, rod, line, ring, ellipsoid} = studio;
    const {style, armor, accessory, shoulders, beltY, shoulderY, neckY, fabric, accent, sigil, metal, metalColor} = details;
    const piping = material(mix(lighten(fabric, .24), accent, .26));
    const fold = material(darken(fabric, .25));
    const leather = material(darken(tone(accessory, '#4a3431'), .23), 'matte', true);
    let mark = material(accent, 'metal');

    shell(actor, [[beltY - .037, shoulders * .680, .148, .137], [beltY + .042, shoulders * .666, .155, .146]], leather);
    box(actor, [.008, beltY + .003, .166], [.109, .068, .029], mark);
    box(actor, [.008, beltY + .003, .182], [.063, .034, .008], leather);

    for (const side of SIDES) {
      const collar = [
        [side * .077, neckY, .093], [side * shoulders * .72, shoulderY - .027, .119],
        [side * .122, shoulderY - .159, .178], [0, shoulderY - .228, .199],
      ];
      if (style === 'formal') {
        panel(actor, collar, piping);
        line(actor, collar.slice(1), .008, fold);
      } else if (style === 'street' || style === 'woodland') {
        const coat = [
          collar[0], [side * shoulders * .95, shoulderY - .062, .127],
          [side * shoulders * .69, beltY + .062, .134], [side * shoulders * .45, beltY - .119, .142],
          [0, beltY + .048, .174], [side * .081, shoulderY - .198, .191],
        ];
        panel(actor, coat, fold, .021);
        line(actor, [coat[3], coat[4], coat[5], coat[0]], .010, piping);
        if (style === 'woodland') {
          for (const spacing of [.24, .49, .74]) {
            const stitch = between(coat[4], coat[5], spacing);
            rod(actor, stitch, offset(stitch, side * .092, .051, -.010), .0055, .0025, piping);
          }
        }
      } else {
        line(actor, [collar[0], collar[2], collar[3]], .009, piping);
        if (style === 'workwear') {
          for (const spacing of [.25, .5, .75]) {
            const stitch = between(collar[2], collar[3], spacing);
            rod(actor, stitch, offset(stitch, side * .027, .018, 0), .004, .003, fold);
          }
        }
      }
    }
    if (armor === 'plate') {
      for (let layer = 0; layer < 3; layer++) {
        const y = shoulderY - .116 - layer * .071;
        const span = shoulders * (.91 - layer * .14);
        const ridge = [
          [-span, y + .040, .104], [0, y - .051, .214 - layer * .010],
          [span, y + .040, .104], [span * .76, y - .027, .145],
          [0, y - .110, .202 - layer * .008], [-span * .76, y - .027, .145],
        ];
        panel(actor, ridge, metal, .025);
        line(actor, ridge.slice(0, 3), .006, piping);
      }
    } else if (armor === 'mail') {
      const links = material(lighten(metalColor, .19), 'metal');
      for (let row = 0; row < 7; row++) {
        const y = beltY + .064 + (shoulderY - .105 - beltY - .064) * row / 6;
        for (let column = 0; column < 8; column++) {
          const x = (column - 3.75 + (row % 2) * .41) * shoulders * .195;
          const z = .192 - Math.abs(x) * .21 + row * .005;
          ring(actor, [x, y, z], .027, .009, links, true, .75);
        }
      }
    }
    let pin = [-shoulders * .57, shoulderY - .057, .160];
    if (accessory.look === 'amulet') {
      pin = [0, shoulderY - .257, .211];
      line(actor, [[-.096, neckY - .014, .081], pin, [.096, neckY - .014, .081]], .006, mark);
    } else if (accessory.look === 'brooch') {
      mark = material(lighten(tone(accessory, '#718454'), .18), 'metal');
    }
    if (sigil === 'star') {
      const star = Array.from({length: 10}, (_, i) => {
        const angle = Math.PI * i / 5;
        const radius = i % 2 === 0 ? .043 : .018;
        return offset(pin, Math.sin(angle) * radius, Math.cos(angle) * radius, .018);
      });
      panel(actor, star, mark);
    } else if (sigil === 'gem') {
      ellipsoid(actor, pin, [.036, .047, .022], mark);
    } else {
      ring(actor, pin, .030, .013, mark);
      rod(actor, offset(pin, 0, -.017, 0), offset(pin, 0, .017, 0), .006, .006, mark);
    }
  }

  function equipWeapon(studio, actor, item, hand, width, height) {
    const {material, rod, group} = studio;
    const look = item.look;
    if (!['sword', 'dagger', 'bow', 'hammer', 'axe', 'staff', 'spear'].includes(look)) return;
    const size = width + (height - width) * .35;
    const prop = group(actor, hand, [0, 0, look === 'bow' ? .14 : .25], stretch([1, 1, 1], size), true);
    const color = tone(item, '#9b8464');
    const tinted = material(color, 'metal', true);
    const grip = material('#49373a', 'matte', true);
    if (look === 'bow') {
      const stave = [
        [.137, -.479, -.032], [.038, -.384, -.018], [-.038, -.216, 0], [0, 0, 0],
        [-.042, .219, 0], [.047, .407, -.018], [.159, .502, -.033],
      ];
      const wood = material(color, 'matte', true);
      for (let tip = 1; tip < stave.length; tip++) rod(prop, stave[tip - 1], stave[tip], .024, .023, wood);
      rod(prop, stave[0], stave[stave.length - 1], .005, .005, material('#ccbd8b'));
      rod(prop, [0, -.073, 0], [0, .073, 0], .032, .032, grip);
    } else if (look === 'sword' || look === 'dagger') {
      equipBlade(studio, prop, item, tinted, grip);
    } else {
      equipPoleWeapon(studio, prop, item, color, tinted, grip);
    }
  }

  function equipPoleWeapon({material, lighten, rod, box, panel, ring, ellipsoid}, prop, item, color, tinted, grip) {
    const look = item.look;
    const length = look === 'staff' || look === 'spear' ? .84 : .52;
    rod(prop, [0, -.63, 0], [0, length, 0], .019, .027, grip);
    rod(prop, [0, -.105, 0], [0, .105, 0], .033, .033, tinted);
    if (look === 'hammer') {
      box(prop, [0, length, 0], [.253, .115, .120], tinted);
      for (const side of SIDES) box(prop, [side * .112, length, 0], [.069, .135, .138], tinted);
    } else if (look === 'axe') {
      panel(prop, [
        [-.012, length + .039, .024], [.108, length + .086, .026], [.171, length + .156, .033],
        [.194, length - .066, .035], [.124, length - .113, .033], [-.009, length - .060, .024],
      ], tinted, .076);
    } else if (look === 'spear') {
      panel(prop, [[0, length + .228, .009], [.057, length + .075, .009],
        [0, length - .028, .027], [-.057, length + .075, .009]], tinted, .043);
    } else if (item.id === 'lantern-staff' || item.tone === 'violet') {
      ring(prop, [0, length, 0], .064, .028, tinted);
      ellipsoid(prop, [0, length + .021, 0], [.043, .084, .043], material(lighten(color, .30), 'gem'));
    } else {
      ellipsoid(prop, [0, length - .014, 0], [.038, .064, .038], tinted);
      for (const y of [.091, .060, .029]) ring(prop, [0, y, 0], .036, .008, tinted, false);
    }
  }

  function equipBlade({material, rod, ellipsoid, ring, panel}, prop, item, tinted, grip) {
    const rapier = item.id === 'reed-rapier' || (item.look === 'sword' && item.tone === 'green');
    const duelingKnife = item.id === 'bright-dagger' || (item.look === 'dagger' && item.tone === 'ivory');
    const blade = material(duelingKnife ? '#d6d1b0' : '#a6b9bc', 'metal', true);
    const bladeHeight = item.look === 'dagger' ? (duelingKnife ? .445 : .384) : .76;
    const bladeWidth = rapier ? .024 : .053;
    rod(prop, [0, -.155, 0], [0, .103, 0], .024, .026, grip);
    ellipsoid(prop, [0, -.139, 0], [.042, .042, .042], tinted);
    rod(prop, [-.102, .083, 0], [.105, .085, 0], .019, .019, tinted);
    if (rapier) ring(prop, [.020, .006, .027], .095, .024, tinted, true, .77);
    panel(prop, [
      [-bladeWidth, .103, .010], [-bladeWidth * .62, bladeHeight - .078, .010],
      [duelingKnife ? .022 : 0, bladeHeight, .016], [bladeWidth * .64, bladeHeight - .077, .010],
      [bladeWidth, .109, .010],
    ], blade, .030);
    rod(prop, [0, .114, .030], [0, bladeHeight * .87, .025], .006, .003, material('#769499', 'metal'));
  }

  function equipOffhand(studio, actor, item, hand, shoulder, y, width) {
    const {material, lighten, group, ellipsoid, ring, panel, line, box, rod} = studio;
    const look = item.look;
    if (!['shield', 'tome', 'lantern', 'quiver'].includes(look)) return;
    const mount = look === 'quiver' ? [shoulder * .48, y - .111, -.252] : hand;
    const prop = group(actor, mount, [0, 0, -.22], stretch([1, 1, 1], width), true);
    const color = tone(item, '#8f7552');
    const surface = material(color, look === 'shield' || look === 'lantern' ? 'metal' : 'matte', true);
    const shine = material(lighten(color, .25), 'metal');

    if (look === 'shield') {
      if (item.id === 'copper-buckler' || item.tone === 'bronze') {
        ellipsoid(prop, [0, -.032, .087], [.185, .185, .048], surface);
        ring(prop, [0, -.032, .111], .157, .015, shine);
      } else {
        const shield = [
          [0, .205, .125], [-.167, .121, .090], [-.148, -.071, .094],
          [0, -.312, .153], [.151, -.066, .094], [.164, .127, .089],
        ];
        panel(prop, shield, surface, .077);
        line(prop, [...shield, shield[0]], .014, shine);
      }
      ellipsoid(prop, [0, -.037, .154], [.058, .064, .028], shine);
    } else if (look === 'tome') {
      const center = [.017, -.069, .075];
      box(prop, center, [.197, .250, .061], material('#c6b79b'));
      for (const side of SIDES) box(prop, offset(center, 0, 0, side * .035), [.209, .261, .018], surface);
      box(prop, offset(center, -.092, 0, 0), [.036, .261, .089], surface);
      ring(prop, offset(center, .009, 0, .052), .048, .013, shine);
    } else if (look === 'lantern') {
      ring(prop, [0, -.029, 0], .074, .016, surface);
      const low = [0, -.361, .015];
      const high = [0, -.117, .015];
      rod(prop, low, high, .069, .053, material('#d99154', 'gem'), 6);
      for (const point of [low, high]) rod(prop, point, offset(point, 0, -.043, 0), .072, .090, surface, 6);
      for (const side of SIDES) {
        rod(prop, offset(low, side * .067, 0, .044), offset(high, side * .054, 0, .045), .012, .009, shine);
      }
    } else {
      rod(prop, [0, -.531, 0], [0, .034, 0], .064, .092, surface);
      rod(prop, [0, -.033, 0], [0, .040, 0], .096, .096, shine);
      for (let arrow = 0; arrow < 3; arrow++) {
        const x = (arrow - 1) * .043;
        const tip = [x, .222 + arrow * .031, .012];
        rod(prop, [x, -.142, .012], tip, .010, .007, shine);
        box(prop, offset(tip, 0, -.031, 0), [.040, .059, .016], material('#9fa691'));
      }
    }
  }

  return {build};
})();
