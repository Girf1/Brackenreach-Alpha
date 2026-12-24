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

  const unit = v => stretch(v,1/Math.max(1e-8,Math.hypot(...v)));
  const minus = (a,b) => a.map((n,i)=>n-b[i]);
  const dot = (a,b) => a.reduce((n,v,i)=>n+v*b[i],0);
  const add = (a,b) => a.map((n,i)=>n+b[i]);

  // Two-link reach with a pole vector to choose the elbow plane. The upper
  // arm and forearm retain their lengths when grip targets move or clamp.
  function reach(shoulder, target, pole, upper, lower) {
    const delta = minus(target,shoulder);
    const axis = unit(delta);
    const distance = Math.min(upper+lower-.001,Math.max(Math.abs(upper-lower)+.001,Math.hypot(...delta)));
    const along = (upper*upper-lower*lower+distance*distance)/(2*distance);
    const bend = unit(minus(pole,stretch(axis,dot(pole,axis))));
    const radius = Math.sqrt(Math.max(0,upper*upper-along*along));
    return {elbow:add(add(shoulder,stretch(axis,along)),stretch(bend,radius)),
      wrist:add(shoulder,stretch(axis,distance))};
  }

  function armPose(side, width, height, inventory, grounded, listening) {
    const main = side < 0;
    const look = grounded ? '' : inventory[main ? 'weapon' : 'offhand']?.look;
    // Wrist goals in chest-relative coordinates. Keep the main hand clear
    // of the torso and reserve room for the guard above the knuckles.
    const poses = {
      staff:[.565,1.225,.319,.05], spear:[.549,1.192,.334,.115],
      bow:[.589,1.023,.299,.49], hammer:[.544,1.029,.314,.47],
      axe:[.57,1.018,.308,.46], sword:[.535,1.077,.332,.41],
      dagger:[.463,.996,.326,.71], shield:[.416,1.119,.349,-.14],
      tome:[.342,1.143,.304,-.18], lantern:[.535,.933,.251,-.04],
    };
    const grip = Object.hasOwn(poses,look);
    const [x,y,z,angle] = grip ? poses[look] :
      main ? [.388,.822,.070,.12] : [.385,.837,.128,-.08];
    const socket = [side*.322*width,(main?1.398:1.385)*height,.003];
    if (!main && listening && !grip) {
      const aim = [.245*width,1.558*height,.070*height];
      const {elbow,wrist}=reach(socket,aim,[.29,-1,.022],.319*height,.282*height);
      return {socket,elbow,wrist,palm:add(wrist,stretch(unit(minus(wrist,elbow)),.061*width)),
        grip:false,angle:2.97,look};
    }
    const aim = [side*x*width,y*height,z*height];
    const {elbow,wrist} = reach(socket,aim,[side*(grip ? .48 : .24),-.48,-1],.319*height,.282*height);
    const palm = add(wrist,stretch(unit(minus(wrist,elbow)),.062*width));
    return {socket,elbow,wrist,palm,grip,angle,look};
  }

  function fingers(studio,actor,pose,side,width,hide) {
    const {palm,grip,angle,look}=pose;
    const {group,ellipsoid,rod}=studio;
    const hand=group(actor,palm,[0,grip ? 0 : -side*.8,angle],stretch([1,1,1],width));
    const volume=(a,b,r,t)=>{
      rod(hand,a,b,r,t,hide,9);
      ellipsoid(hand,b,[t,t,t],hide);
    };
    if (grip) {
      // Palm behind the shaft. Four separate curled fingers return to its
      // front. The thumb crosses the index knuckle from the opposite side.
      ellipsoid(hand,[side*.012,0,-.036],[.054,.077,.036],hide);
      for(let i=0;i<4;i++) {
        const y=.044-i*.030, r=.016-i*.0008;
        const knuckle=[side*.042,y,-.021], joint=[side*.047,y,.023];
        volume(knuckle,joint,r,r);
        volume(joint,[-side*(.015-i*.003),y-.007,.041],r,r*.88);
      }
      volume([-side*.042,.038,-.025],[-side*.048,.043,.022],.022,.020);
      volume([-side*.048,.043,.022],[-side*.012,.015,.050],.020,.016);
      if (look==='shield') rod(hand,[0,-.098,0],[0,.093,0],.023,.023,studio.material('#503933'));
    } else {
      ellipsoid(hand,[0,-.008,0],[.049,.071,.030],hide);
      for (let i=0;i<4;i++) {
        const x=side*(i-1.5)*.024, length=[.080,.092,.083,.064][i];
        const start=[x,-.048,0], joint=[x*1.08,-.048-length*.59,.008];
        volume(start,joint,.014,.0125);
        volume(joint,[x*.98,-.048-length,.030],.0125,.009);
      }
      volume([-side*.029,.023,0],[-side*.062,-.025,.018],.019,.016);
      volume([-side*.062,-.025,.018],[-side*.058,-.060,.037],.016,.012);
    }
  }

  function build(studio, actor, hero) {
    const visual = hero.visual || {};
    const inventory = hero.equipment || {};
    const ancestry = visual.race || 'human';
    const stage = visual.life_stage || hero.profile?.life_stage || 'adult';
    const shape = visual.build || 'balanced';
    const height = value(STATURE, ancestry, 1) * value(AGE, stage, 1) * (shape === 'stout' ? .95 : 1);
    const width = .715 * value(BUILD, shape, 1) * height ** .65;
    const shoulders = .372 * width;
    const beltY = height * .927;
    const shoulderY = height * 1.425;
    const neckY = height * 1.505;
    const headScale = .476 * height ** .35 * (stage === 'child' ? 1.09 : 1);
    const headY = neckY + .074 * height + .293 * headScale;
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
    // Pattern measurements use the same chest-relative space for every
    // garment layer. Stature changes length independently of chest girth.
    const tailor = group(actor,[0,0,0],[0,0,0],[width,height,width]);
    if (cloak.look && cloak.look !== 'bare') drape(studio, tailor, cloak, .372, 1.425, 1);

    const poses = {};
    const sockets = {head: [0, headY, 0], belt: [0,beltY,0]};
    for (const side of SIDES) {
      const advance = side < 0 ? .064 : -.056;
      const hip = [side * .117 * width, beltY - .028 * height, .006];
      const knee = [side * .167 * width, height * .478, (.056+advance*.68)*height];
      const ankle = [side * (side<0 ? .247 : .204) * width, .116*width, advance*height];
      const leg = [
        [hip,.100],[between(hip,knee,.14),.117],[between(hip,knee,.38),.119],
        [between(hip,knee,.81),.089],[knee,.084],[between(knee,ankle,.16),.083],
        [between(knee,ankle,.34),.094],[between(knee,ankle,.60),.078],[ankle,.057],
      ];
      studio.loft(actor,leg.map(([[x,y,z],r])=>Array.from({length:20},(_,i)=>{
        const a=i*Math.PI/10;
        return [x-width*r*Math.sin(a),y,z+width*r*1.14*Math.cos(a)];
      })),trousers);
      footwear(studio, actor, boots, ankle, knee, width, skin);

      const hand = side < 0 ? 'main' : 'off';
      const pose = armPose(side,width,height,inventory,hero.grounded,hero.grounded && visual.style==='workwear');
      poses[hand] = pose;
      const {socket,elbow,wrist,palm}=pose;
      sleeve(studio, actor, socket, elbow, wrist, width, outfit);
      rod(actor, between(wrist, elbow, .37), wrist, .064 * width, .054 * width, armorLook === 'plate' ? metal : top);
      if (armorLook === 'plate') {
        ellipsoid(actor, offset(socket, side * .017, .030, .034), stretch([.168, .086, .148], width), metal, side * -.13);
      }
      sockets[hand+'Hand'] = palm;
      sockets[hand+'Wrist'] = wrist;
      sockets[hand+'Elbow'] = elbow;
      sockets[hand+'Shoulder'] = socket;
      sockets[hand+'Knee'] = knee;
      const gloved = ['plate','mail','leather'].includes(armorLook);
      const hide = gloved ? leather : skin;
      rod(actor,wrist,palm,.052*width,.042*width,hide);
      fingers(studio,actor,pose,side,width,hide);
    }
    const pattern = [
      [.789,.213,.125,.119],[.867,.251,.148,.140],[.967,.227,.143,.132],
      [1.036,.221,.144,.133],[1.154,.255,.167,.144],[1.295,.311,.191,.151],
      [1.371,.335,.177,.139],[1.418,.352,.135,.112],[1.451,.244,.105,.098],
      [1.493,.122,.091,.087],[1.51,.101,.084,.086],
    ];
    shell(tailor,pattern,outfit,48);
    // A continuous hem hides the hip seam through the whole orbit.
    const robe = armor.id==='travel-robes', coat = ['woodland','street','formal'].includes(visual.style);
    const hem = robe ? .303 : coat ? .695 : .807;
    const skirt = robe ? .415 : coat ? .345 : .304;
    const fabricEdge=material(mix(fabric,accent,.54),'matte',true);
    // Clear the forward leg at the knee and shin, including slender elves.
    const fall = robe ? .351 : coat && shape==='slender' ? .291 : .239;
    shell(tailor,[[hem,skirt,fall,.218],[hem+.031,skirt*.996,fall-.006,.214],
      [.865,.295,.207,.190],[.914,.247,.155,.146]],outfit);
    shell(tailor,[[hem,skirt+.003,fall+.004,.221],[hem+.024,skirt+.003,fall+.001,.219]],fabricEdge);
    if (robe) {
      for(const s of SIDES) lineSeam(s);
      function lineSeam(s) {
        studio.line(tailor,[[s*.022,.90,.181],[s*.031,.865,.215],[s*.036,.658,.274],[s*.084,hem,.356]],.008,fabricEdge);
      }
    }
    const hooded=inventory.head?.look==='hood';
    const neckColor=hooded ? tone(inventory.head,fabric) : fabric;
    const collar=material(darken(neckColor,.23),'matte',true);
    const collarEdge=material(lighten(neckColor,.12));
    const ribbed=visual.style==='workwear';
    const base=hooded ? .212 : .124;
    const rim=hooded ? 1.566 : ribbed ? 1.532 : 1.509;
    if (hooded) {
      const cowl = (r,y,z,drop,tilt) => Array.from({length:48},(_,i)=>{
        const a=i*Math.PI/24;
        return [r*Math.sin(a),y-drop*Math.cos(a)+tilt*Math.sin(a),z*Math.cos(a)];
      });
      shell(tailor,[[1.47,.194,.135,.171],[1.548,.144,.120,.136],
        [1.608,.146,.111,.142],[1.65,.127,.087,.122]],material(darken(neckColor,.46)),32);
      const folds=[cowl(.31,1.443,.16,.092,.014),cowl(.252,1.48,.17,.076,-.031),
        cowl(.257,1.533,.18,.115,-.036),cowl(.186,1.588,.166,.073,.012),
        cowl(.118,1.605,.107,.071,.016)];
      studio.loft(tailor,folds,collar);
      studio.line(tailor,[...folds[2],folds[2][0]],.007,collarEdge);
    } else {
      shell(tailor,[[1.454,.201,.122,.125],[1.480,base+.01,.122,.123],
        [rim,base,.124,.118],[rim+.003,base-.026,.101,.102]],collar,40);
      shell(tailor,[[rim-.011,base+.004,.127,.123],[rim+.002,base+.004,.127,.123]],collarEdge,40);
    }
    if (ribbed) {
      for(let i=0;i<34;i++) {
        const a=2*Math.PI*i/34;
        studio.rod(tailor,[(base+.01)*Math.sin(a),1.479,.124*Math.cos(a)],
          [base*Math.sin(a),rim-.010,.124*Math.cos(a)],.003,.003,collarEdge,6);
      }
    }
    const neck = Math.min(.092*width,.153*headScale);
    const neckTop = headY-.122*headScale;
    shell(actor,[[shoulderY,neck*1.42,neck*1.15,neck*1.13],
      [neckY,neck,neck*.99,neck*1.13],
      [neckY+.038*height,neck*.90,neck*.91,neck*1.05],
      [neckTop,neck*1.03,neck*1.07,neck*1.02]],skin,24);
    dressTorso(studio, tailor, {
      style: visual.style || 'simple', armor: armorLook, sigil: visual.sigil || 'rune',
      pattern, accessory, shoulders:.372, beltY:.927, shoulderY:1.425, neckY:1.505, fabric, accent, metal, metalColor,
    });
    const covering = inventory.head || {};
    const headSocket = group(actor, sockets.head, [0,hero.grounded ? .042 : -.045,hero.grounded ? -.052 : .014]);
    head.build(studio, headSocket, {...visual, life_stage: stage}, covering, tone(covering, '#706a66'), headScale);
    if (!hero.grounded) {
      equipWeapon(studio, actor, inventory.weapon || {}, poses.main, width, height);
      equipOffhand(studio, actor, inventory.offhand || {}, poses.off, shoulders, shoulderY, width);
      if (accessory.look === 'ring') {
        studio.ring(actor, offset(sockets.offHand, .005, -.018, .028), .027 * width, .009,
          material(tone(accessory, '#b78b59'), 'metal'), false);
      }
    }
    return {
      sockets,
      portrait_y: headY - .073 * headScale, portrait_size: 1.31 * headScale,
      full_y: (headY + .47 * headScale) * .49, full_size: (headY + .59 * headScale) * 1.14,
    };
  }

  function footwear({material, lighten, darken, ellipsoid, rod}, actor, boots, ankle, knee, width, skin) {
    const look = boots.look || 'shoes';
    const color = tone(boots, '#473d42');
    const upper = material(color, look === 'greaves' ? 'metal' : 'matte', true);
    const sole = material(darken(color, .41), 'matte', true);
    const trim = material(lighten(color, .22));
    const point = [ankle[0]+Math.sign(ankle[0])*.023*width, .055 * width, ankle[2]+.072*width];
    ellipsoid(actor,offset(ankle,0,-.028*width,.011*width),stretch([.074,.077,.085],width),upper);
    ellipsoid(actor, offset(point, 0, -.025 * width, 0), stretch([.099, .028, .174], width), sole);
    ellipsoid(actor, point, stretch([.093, .062, .171], width), look === 'sandals' ? skin : upper);
    if (look === 'sandals') {
      rod(actor, offset(point, ...stretch([-.069, .024, .080], width)),
        offset(point, ...stretch([.068, .034, -.031], width)), .014, .014, upper);
      rod(actor, offset(point, ...stretch([.063, .024, .067], width)),
        offset(point, ...stretch([-.058, .037, -.026], width)), .014, .014, upper);
    } else if (look === 'greaves' || look === 'boots') {
      const cuff = between(ankle, knee, look === 'greaves' ? .48 : .35);
      rod(actor, offset(ankle, 0, -.035 * width, 0), cuff, .077 * width, .090 * width, upper);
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
    const {pattern, style, armor, accessory, shoulders, beltY, shoulderY, neckY, fabric, accent, sigil, metal, metalColor} = details;
    const piping = material(mix(lighten(fabric, .24), accent, .26));
    const fold = material(darken(fabric, .25));
    const leather = material(darken(tone(accessory, '#4a3431'), .23), 'matte', true);
    let mark = material(accent, 'metal');

    shell(actor, [[beltY - .037, shoulders * .730, .190, .179], [beltY + .042, shoulders * .675, .164, .154]], leather);
    box(actor, [.008, beltY + .003, .192], [.109, .068, .029], mark);
    box(actor, [.008, beltY + .003, .208], [.063, .034, .008], leather);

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
      // Project the interlocking strokes onto the same sections as the
      // tunic. Curved strips follow the surface even at the side seam.
      const links = material(lighten(metalColor, .14),'metal');
      const linksDark = material(darken(metalColor,.34));
      const surface = (theta,y,rise)=>{
        const i=pattern.findIndex(s=>s[0]>=y);
        const lo=pattern[i-1],hi=pattern[i];
        const t=(y-lo[0])/(hi[0]-lo[0]);
        const [,w,f,b]=lo.map((v,k)=>v+(hi[k]-v)*t);
        return [(w+rise)*Math.sin(theta),y,(f-b)*.5+((f+b)*.5+rise)*Math.cos(theta)];
      };
      for (let row=0;row<9;row++) {
        const y=1.003+row*.040;
        for (let column=-6;column<=6;column++) {
          const theta=(column+(row%2)*.5)*.22;
          for (const s of SIDES) {
            const stroke=[-.003,.003].map(d=>Array.from({length:7},(_,i)=>{
              const t=(i-3)/3;
              return surface(theta+.104*t, y+s*(.019-.015*t*t)+d,.005);
            }));
            studio.patch(actor,stroke,s>0 ? links : linksDark);
          }
        }
      }
    }
    let pin = [-shoulders * .57, shoulderY - .057, .152];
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

  function equipWeapon(studio, actor, item, pose, width, height) {
    const {material, rod, group} = studio;
    const look = item.look;
    if (!['sword', 'dagger', 'bow', 'hammer', 'axe', 'staff', 'spear'].includes(look)) return;
    const size = height*.91;
    const prop = group(actor, pose.palm, [0, 0, pose.angle], stretch([1, 1, 1], size), true);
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
      equipPoleWeapon(studio, prop, item, color, tinted, grip, pose.palm[1]/(size*Math.cos(pose.angle)));
    }
  }

  function equipPoleWeapon({material, lighten, rod, box, panel, ring, ellipsoid}, prop, item, color, tinted, grip, floor) {
    const look = item.look;
    const length = look === 'staff' || look === 'spear' ? .84 : .52;
    const heel = ['staff','spear'].includes(look) ? floor : .49;
    rod(prop, [0, -heel, 0], [0, length, 0], .019, .027, grip);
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

  function equipOffhand(studio, actor, item, pose, shoulder, y, width) {
    const {palm:hand,wrist,elbow}=pose;
    const {material, lighten, group, ellipsoid, ring, panel, line, box, rod} = studio;
    const look = item.look;
    if (!['shield', 'tome', 'lantern', 'quiver'].includes(look)) return;
    const mount = look === 'quiver' ? [shoulder * .71, y - .084, -.23*width] : hand;
    const prop = group(actor, mount, [0, 0, look === 'quiver' ? -.32 : pose.angle], stretch([1, 1, 1], width), true);
    const color = tone(item, '#8f7552');
    const surface = material(color, look === 'shield' || look === 'lantern' ? 'metal' : 'matte', true);
    const shine = material(lighten(color, .25), 'metal');

    if (look === 'shield') {
      const strap = material('#684733');
      const cuff=between(wrist,elbow,.35);
      rod(actor,between(wrist,elbow,.23),cuff,.076*width,.086*width,strap);
      rod(actor,cuff,offset(hand,.073*width,-.070*width,.057*width),.027*width,.023*width,strap);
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
      ring(prop, [0, -.060, 0], .074, .016, surface);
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
