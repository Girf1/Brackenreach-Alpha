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
    'half-orc': 1.05, dragonborn: 1.08, tiefling: 1, orc:1.12, goliath:1.24,
    'half-elf':1.015, drow:1.035, githyanki:1.074, githzerai:1.045, firbolg:1.19,
    loxodon:1.22, giff:1.14, leonin:1.08, minotaur:1.175, bugbear:1.18, warforged:1.08,
    grung:.69, kender:.76, kithkin:.74, fairy:.64, kobold:.71, goblin:.72, autognome:.73};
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

  function sleeve(studio, actor, shoulder, elbow, wrist, width, fabric, armor, steel, trim) {
    // Round the sleeve cap along the upper arm itself. A horizontal
    // approach from the collar would rotate the first loop into a spike.
    const axis=unit(minus(elbow,shoulder));
    const cap=(d,r)=>[add(shoulder,stretch(axis,d*width)),r];
    const path = [
      cap(-.105,.009),cap(-.096,.052),cap(-.074,.083),
      cap(-.041,.107),cap(0,.116),cap(.039,.118),
      [between(shoulder,elbow,.25),.112],[between(shoulder,elbow,.56),.096],
      [between(shoulder,elbow,.80),.087],[between(shoulder,elbow,.87),.093],
      [between(shoulder,elbow,.93),.080],[elbow,.085],
      [between(elbow,wrist,.12),.077],[between(elbow,wrist,.22),.080],
      [between(elbow,wrist,.5),.070],[between(elbow,wrist,.76),.059],[wrist,.048],
    ];
    const loops = path.map(([center,radius], i) => {
      const a = path[Math.max(0,i-1)][0], b = path[Math.min(path.length-1,i+1)][0];
      const tangent = b.map((v,k) => v-a[k]);
      const [x,y,z] = stretch(tangent,1/Math.hypot(...tangent));
      const yz = Math.hypot(y,z);
      const side = [yz,-x*y/yz,-x*z/yz], across = [0,z/yz,-y/yz];
      return Array.from({length:16}, (_, j) => {
        const angle = j * Math.PI/8;
        const fold = (i === 9 || i === 11) ? .06*Math.cos(3*angle+.45*i) : 0;
        const r = radius*width*(1+fold);
        return center.map((v,k) => v+r*(side[k]*Math.cos(angle)+.91*across[k]*Math.sin(angle)));
      });
    });
    studio.loft(actor, loops, fabric);
    const {material,lighten,darken,mix} = studio;
    const gild=material(mix('#f0c677',trim,.32),'metal');
    const hide=material('#53312a','matte',true);
    const edge=material(lighten(fabric.rgb,.24));
    // Offset only the radial component of the fitted sleeve. The cuff and
    // articulated shoulder pieces follow both arm angles and elbow creases.
    const ringAt=(i,scale)=>loops[i].map(p=>add(path[i][0],stretch(minus(p,path[i][0]),scale)));
    const section=(first,last,t)=>first.map((p,i)=>between(p,last[i],t));
    function band(bottom,top,cloth,welt){
      const turn=(loop,f)=>loop.map(p=>between(p,loop.reduce((c,q)=>add(c,stretch(q,1/loop.length)),[0,0,0]),f));
      const one=section(bottom,top,.1),two=section(bottom,top,.88);
      studio.loft(actor,[turn(bottom,.23),bottom,one,two,top,turn(top,.23)],cloth);
      studio.loft(actor,[turn(two,-.024),turn(top,-.024)],welt);
    }
    const hard=armor==='plate',guarded=hard||armor==='leather'||armor==='mail';
    const a=ringAt(14,guarded?1.16:1.09),b=ringAt(16,1.21);
    band(section(a,b,guarded?.12:.42),b,hard?steel:guarded?hide:material(darken(fabric.rgb,.32)),guarded?gild:edge);
    if(guarded){
      band(a,section(a,b,.15),hide,gild);
      for (const [i,j,lo,hi] of [[6,8,1.23,1.34],[4,7,1.28,1.41],[1,5,1.41,1.41]]){
        if(!hard&&i!==4)continue;
        const piece=[];
        for(let k=i;k<=j;k++)piece.push(ringAt(k,lo+(hi-lo)*(k-i)/(j-i)));
        const end=piece.at(-1);
        const face=hard?material(lighten(steel.rgb,.025*(7-i)),'metal',true):hide;
        studio.loft(actor,[ringAt(i,.9),...piece,ringAt(j,.98)],face);
        studio.loft(actor,[section(piece.at(-2),end,.82).map((v,l)=>between(v,path[j][0],-.023)),
                           ringAt(j,hi+.023)],gild);
      }
    }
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

  // Work in the same tailoring space as armour. The second pair of legs
  // follows the hindquarters, while the front knees retain their sockets.
  function lowerBody(studio,root,race,pigment) {
    const {ellipsoid,material,lighten,darken,loft,rod}=studio;
    const horse=race==='centaur', ram=race==='bariaur', four=horse||ram;
    const hair=material(darken(pigment,.59),'matte',true);
    const coat=material(ram ? '#c6ad8d' : darken(pigment,.24),'matte',true);
    const horn=material('#3b3030','matte',true);
    if(four){
      ellipsoid(root,[0,.737,-.446],[.329,.253,.632],coat);
      ellipsoid(root,[0,.79,-.852],[.326,.272,.346],coat);
      ellipsoid(root,[0,.716,-.037],[.303,.250,.297],coat);
      studio.shell(root,[[.875,.288,.255,.256],[.899,.28,.251,.243],[.948,.264,.189,.184]],hair,40);
      for(let j=0;j<5;j++){
        const start=[(j-2)*.023,.902,-1.103], mid=[(j-2)*.038,.66,-1.249];
        const tip=[(j-2)*.058,.23+j*.021,-1.272-.045*Math.sin(j)];
        rod(root,start,mid,.051,.074,hair);
        rod(root,mid,tip,.074,.002,hair);
      }
      if(ram)for(let j=0;j<7;j++)for(const s of SIDES)
        ellipsoid(root,[s*.229,.836,-.195-.137*j],[.126,.151,.149],
          material(lighten('#c6ad8d',.054*(j%3))));
    }
    for(const s of SIDES)for(const back of (four ? [false,true] : [false])){
      const shift=back?-.847:.027;
      const leg=[[.88,.123,0],[.74,.149,0],[.594,.129,.043],[.48,.081,.078],
        [.382,.068,.012],[.303,.063,-.048],[.161,.045,-.024],[.102,.06,.006],[.083,.043,.015]];
      loft(root,leg.map(([y,r,z])=>Array.from({length:20},(_,i)=>{
        const a=i*Math.PI/10, t=(.88-y)/.8;
        return [s*(.148+.073*t)-r*Math.sin(a),y,shift+z*(back||!four?1:.55)+r*Math.cos(a)+s*.052*t];
      })),coat);
      const z=shift+s*.052;
      const hoof=studio.group(root,[s*.221,0,z]);
      for(const k of (horse?[0]:SIDES)){
        const foot=studio.group(hoof,[k*.042,0,.034],[0,k*.079,0]);
        studio.shell(foot,[[.002,horse?.096:.052,.133,.082],[.029,horse?.091:.049,.13,.081],
          [.099,horse?.062:.038,.069,.079],[.115,horse?.045:.031,.041,.067]],horn,20);
      }
    }
  }

  function backFeatures(studio,root,race,pigment) {
    const {material,ellipsoid,rod,darken,lighten}=studio;
    if(race==='tortle') {
      const rim=material('#a0754c','matte',true);
      ellipsoid(root,[0,1.123,-.147],[.431,.482,.253],rim);
      ellipsoid(root,[0,1.134,-.175],[.405,.439,.262],material('#4f4738','matte',true));
      for(let j=0;j<8;j++){
        const a=j*Math.PI/4;
        ellipsoid(root,[.254*Math.sin(a),1.134+.282*Math.cos(a),-.338],[.107,.121,.049],rim,-a);
      }
      ellipsoid(root,[0,1.134,-.423],[.158,.182,.047],rim);
    }
    for(const s of SIDES) {
      if(race==='thri-kreen'){
        const shell=material(darken(pigment,.28),'matte',true);
        const elbow=[s*.655,.977,-.069], hand=[s*.716,1.158,.239];
        rod(root,[s*.183,1.209,-.043],elbow,.073,.056,shell);
        rod(root,elbow,hand,.063,.039,shell);
        for(const t of SIDES)rod(root,hand,offset(hand,-s*.071,t*.064,.104),.026,.004,shell);
      }
      if(race==='fairy'){
        const edge=material('#547578','matte',true), inside=material('#8cc9bd');
        for(const top of [true,false]){
          const wing=studio.group(root,[s*(top?.496:.428),top?1.526:1.019,-.246],
            [0,s*.21,-s*(top?.879:2.17)]);
          ellipsoid(wing,[0,0,0],[.187,top?.537:.397,.037],edge);
          ellipsoid(wing,[0,0,.011],[.158,top?.488:.341,.035],inside);
          rod(wing,[0,-.33,.029],[0,.302,.044],.012,.003,edge);
        }
      }
      if(race==='owlin'||race==='aarakocra'){
        const rootJoint=[s*.159,1.267,-.118], shoulder=[s*.548,1.513,-.219];
        const tip=[s*.926,1.276,-.29];
        const edge=material(darken(pigment,.28),'matte',true);
        rod(root,rootJoint,shoulder,.134,.094,edge);
        rod(root,shoulder,tip,.094,.048,edge);
        for(let j=0;j<11;j++){
          const t=j/10, origin=t<.46?between(rootJoint,shoulder,t/.46):between(shoulder,tip,(t-.46)/.54);
          const wing=studio.group(root,origin,[.112,0,s*(.095+.406*t)]);
          const size=.466-.21*t*t;
          ellipsoid(wing,[0,-size+.025,0],[.088,size,.046],edge);
          ellipsoid(wing,[0,-size*.511,.037],[.087,size*.649,.038],
            material(lighten(pigment,.032*(j%4)),'matte',true));
          ellipsoid(wing,[0,-size*.186,.072],[.093,size*.369,.049],material(darken(pigment,.074)));
        }
      }
    }
  }

  function build(studio, actor, hero) {
    const visual = hero.visual || {};
    const inventory = hero.equipment || {};
    const ancestry = window.BrackenreachMeshHead.family(visual.race);
    const stage = visual.life_stage || hero.profile?.life_stage || 'adult';
    const shape = visual.build || 'balanced';
    const height = value(STATURE, ancestry, 1) * value(AGE, stage, 1) * (shape === 'stout' ? .95 : 1);
    const width = .715 * value(BUILD, shape, 1) * height ** .65;
    const shoulders = .372 * width;
    const beltY = height * .927;
    const shoulderY = height * 1.425;
    const neckY = height * 1.505;
    const headScale = .476 * height ** .35 * (stage === 'child' ? 1.09 : 1);
    const headY = neckY + headScale * (.151 + window.BrackenreachMeshHead.chinHeight({...visual,life_stage:stage}));
    const {material, lighten, darken, mix, shell, rod, ellipsoid, group} = studio;
    const head = window.BrackenreachMeshHead;
    const skin = material(value(head.SKIN, visual.skin, head.SKIN.tawny), 'matte', true);
    const {armor = {}, cloak = {}, accessory = {}, boots = {}} = inventory;
    const armorLook = armor.look || 'cloth';
    const accent = value(CLASS_COLORS, visual.class, '#ab9a73');
    const fabric = value(CLOTH, visual.clothing_color, tone(armor, '#796952'));
    const outfit = material(fabric, 'matte', true);
    const trousers = material(mix(darken(fabric, .52), '#343441', .49), 'matte', true);
    const leather = material('#554037', 'matte', true);
    const metalColor = tone(armor, '#8a9c9b');
    const metal = material(metalColor, 'metal', true);
    // Pattern measurements use the same chest-relative space for every
    // garment layer. Stature changes length independently of chest girth.
    const tailor = group(actor,[0,0,0],[0,0,0],[width,height,width]);
    const hoofed=['centaur','bariaur','satyr'].includes(ancestry);
    const mounted=hoofed && ancestry!=='satyr';
    const pigment=value(head.SKIN, visual.skin, head.SKIN.tawny);
    const lower=group(tailor,[0,0,0],[0,0,0],[1,1,1],true);
    if(hoofed)lowerBody(studio,lower,ancestry,pigment);
    backFeatures(studio,lower,ancestry,pigment);
    if (!mounted && ancestry!=='tortle' && cloak.look && cloak.look !== 'bare') drape(studio, tailor, cloak, .372, 1.425, 1);

    const poses = {};
    const sockets = {head: [0, headY, 0], belt: [0,beltY,0]};
    for (const side of SIDES) {
      const advance = side < 0 ? .064 : -.056;
      const hip = [side * .117 * width, beltY - .028 * height, .006];
      const knee = [side * .167 * width, height * .478, (.056+advance*.68)*height];
      const ankle = [side * (side<0 ? .247 : .204) * width, .116*width, advance*height];
      if(!hoofed) {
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
      }

      const hand = side < 0 ? 'main' : 'off';
      const pose = armPose(side,width,height,inventory,hero.grounded,hero.grounded && visual.style==='workwear');
      poses[hand] = pose;
      const {socket,elbow,wrist,palm}=pose;
      sleeve(studio, actor, socket, elbow, wrist, width, outfit, armorLook, metal, accent);
      sockets[hand+'Hand'] = palm;
      sockets[hand+'Wrist'] = wrist;
      sockets[hand+'Elbow'] = elbow;
      sockets[hand+'Shoulder'] = socket;
      sockets[hand+'Knee'] = hoofed ? [side*.183*width,.48*height,(.027+.078*(mounted?.55:1)+side*.026)*width] : knee;
      const gloved = ['plate','mail','leather'].includes(armorLook);
      const hide = gloved ? leather : skin;
      rod(actor,wrist,palm,.052*width,.042*width,hide);
      fingers(studio,actor,pose,side,width,hide);
    }
    const pattern = [
      [.789,.213,.125,.119],[.867,.251,.148,.140],[.967,.227,.143,.132],
      [1.036,.221,.144,.133],[1.154,.255,.167,.144],[1.295,.311,.191,.151],
      [1.371,.359,.177,.156],[1.418,.377,.151,.135],[1.435,.367,.144,.131],
      [1.450,.344,.136,.128],[1.460,.293,.128,.124],[1.469,.225,.119,.116],
      [1.493,.122,.091,.087],[1.51,.101,.084,.086],
    ];
    shell(tailor,pattern,outfit,48);
    // A continuous hem hides the hip seam through the whole orbit.
    const robe = !mounted && armor.id==='travel-robes', coat = !mounted && ['woodland','street','formal'].includes(visual.style);
    const hem = robe ? .303 : coat ? .695 : .807;
    const skirt = robe ? .415 : coat ? .345 : .304;
    const fabricEdge=material(mix(fabric,accent,.54),'matte',true);
    // Clear the forward leg at the knee and shin, including slender elves.
    const fall = robe ? .351 : coat && shape==='slender' ? .291 : .239;
    // Continue the waist pattern down in tapered flutes. Keep the
    // inside of the hem visible as the figure turns.
    const hang=tailorSurface([[hem,skirt,fall,.218],[hem+.031,skirt*.996,fall-.006,.214],
      [.865,.295,.207,.190],[.914,.247,.155,.146]]);
    const drapeRing=(t,extra=0)=>Array.from({length:64},(_,i)=>{
      const a=i*Math.PI/32;
      const pleat=(.5+.5*Math.cos(10*a+.9*t))**2;
      const delta=(robe?.03:coat?.019:.009)*pleat*(1-t);
      return hang(a,hem+t*(.914-hem),delta+extra);
    });
    const folds=Array.from({length:13},(_,i)=>drapeRing(i/12));
    studio.loft(tailor,[drapeRing(.012,-.016),...folds],outfit);
    studio.loft(tailor,[drapeRing(.01,.004),drapeRing(robe?.042:coat?.092:.16,.004)],fabricEdge);
    if(robe||coat)for(const s of SIDES){
      studio.line(tailor,folds.map(r=>offset(r[s<0?62:2],0,0,.003)),.005,fabricEdge);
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
    // The neck is part of the facial surface and ends inside the collar.
    const seat={floor:(neckY-headY)/headScale,
      radius:Math.min(.180,.098*width/headScale)};
    dressTorso(studio, tailor, {
      grounded: hero.grounded, style: visual.style || 'simple', armor: armorLook, sigil: visual.sigil || 'rune',
      pattern, accessory, shoulders:.372, beltY:.927, shoulderY:1.425, neckY:1.505, fabric, accent, metal, metalColor,
    });
    const covering = inventory.head || {};
    const headSocket = group(actor,sockets.head);
    head.build(studio, headSocket, {...visual, life_stage: stage}, covering, tone(covering, '#706a66'), headScale, seat);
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
      platformDepth: mounted ? width : 0,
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

  // One elliptical cutting pattern for the body, jacket, mail and plate.
  // Height stays in torso space. A radial offset gives every seam the same
  // clearance at the back as at the breastbone.
  function tailorSurface(pattern) {
    return (angle,y,lift=0)=>{
      const j=Math.max(1,pattern.findIndex(s=>s[0]>=y));
      const a=pattern[j-1],b=pattern[j];
      const [w,front,back]=between(a.slice(1),b.slice(1),(y-a[0])/(b[0]-a[0]));
      const cs=Math.cos(angle);
      return [(w+lift)*Math.sin(angle),y,(front-back)*.5+((front+back)*.5+lift)*cs];
    };
  }

  function drape(studio, actor, cloak, shoulder, y) {
    const {material, darken, lighten, mix, patch}=studio;
    const color=tone(cloak,'#7d5d50');
    const textile=material(darken(color,.12),'matte',true);
    const lining=material(darken(color,.47));
    const seam=material(mix(lighten(color,.26),'#cc9e50',.56),'metal');
    const trim=['mantle','shawl'].includes(cloak.look);
    const hem=trim?.656:.341;
    // Pleats spread from the neck to a weighted hem. Give the inside and
    // outside different radii so the cape has a visible lining at the edges.
    const sample=(u,t,inside=0)=>{
      const x=(2*u-1);
      const width=.278+.226*Math.pow(1.002-t,.6);
      const drop=(1-t)**1.9*(.055*x*x+.016*Math.cos(3*x));
      return [x*width,hem+(y+.021-hem)*t+drop,
        -.201-.134*(1-t)+.062*x*x*(1-t)+(.005+.032*(1-t))*Math.cos(5*Math.PI*x+.35*t)+inside];
    };
    const strip=(lo,hi,lining)=>Array.from({length:hi-lo+1},(_,i)=>Array.from({length:49},(_,j)=>sample(j/48,(i+lo)/24,lining)));
    const outer=strip(0,24,0),inside=strip(0,24,.017);
    patch(actor,outer.map(a=>a.slice().reverse()),textile);
    patch(actor,inside,lining);
    for(const j of [0,48])patch(actor,outer.map((r,i)=>j?[inside[i][j],r[j]]:[r[j],inside[i][j]]),lining);
    patch(actor,[outer[0],inside[0]],lining);
    patch(actor,[inside[24],outer[24]],lining);
    patch(actor,[.019,.037].map(t=>outer[0].map((_,j)=>sample(1-j/48,t,-.003))),seam);
    for(const s of SIDES){
      const at=(v,u)=>{
        const anchor=sample(.5+s*(.16+.32*v),1);
        const falloff=trim?.127:.041;
        const t=Math.sin(u*1.57);
        const span=.107+(trim?.273:.108)*v;
        return [anchor[0]*(1-t)+s*span*t,anchor[1]+(.074-.042*v)*Math.sin(Math.PI*u)
             -falloff*(1-.44*v)*u**4+.009*(1-v)*t,
          anchor[2]*(1-u)+(.254-.056*v)*u];
      };
      const rows=Array.from({length:17},(_,i)=>Array.from({length:10},(_,j)=>at(s>0?1-j/9:j/9,i/16)));
      const under=rows.map(r=>r.map(([x,h,z])=>[x,h-.022,z-.012]));
      patch(actor,rows,textile);
      patch(actor,under.map(r=>r.slice().reverse()),lining);
      for(const j of [0,9])patch(actor,rows.map((r,i)=>j?[r[j],under[i][j]]:[under[i][j],r[j]]),lining);
      patch(actor,[rows[16],under[16]],lining);
      studio.line(actor,rows.at(-1),.007,seam);
      studio.ellipsoid(actor,at(.19,1),[.027,.021,.019],seam);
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

    const surface=tailorSurface(pattern);
    const steel=armor==='plate', chain=armor==='mail', hide=armor==='leather';
    const bullion=material(mix('#efc278',accent,.2),'metal');
    const ink=material(darken(fabric,.55));
    const facing=material(mix(darken(fabric,.36),'#283345',.18));
    const cloth=material(lighten(fabric,.095));
    const bolt=(p,size=.009)=>ellipsoid(actor,p,[size,size*.84,size],bullion);
    const lineOn=(fn,n=14)=>Array.from({length:n+1},(_,i)=>fn(i/n));
    // A bound panel has two end returns plus the turned edge. Each row
    // bends around the chest even on a thin or very broad character.
    function piece(fn,mat,edge,thickness=.012,n=18,m=9){
      const rows=lineOn(t=>lineOn(u=>fn(u,t,0),n),m);
      const inner=lineOn(t=>lineOn(u=>fn(u,t,-thickness),n),m);
      studio.patch(actor,rows,mat);
      studio.patch(actor,inner.map(row=>row.slice().reverse()),ink);
      studio.patch(actor,[inner[0],rows[0]],ink);
      studio.patch(actor,[rows[m],inner[m]],ink);
      for(const j of [0,n])studio.patch(actor,rows.map((r,i)=>j?[r[j],inner[i][j]]:[inner[i][j],r[j]]),ink);
      if(edge)studio.patch(actor,[.014,.085].map(t=>lineOn(u=>fn(u,t,.0025),n)),edge);
    }
    const gore=(s,a,b,mat,lift,d=.019)=>{
      const fn=(u,t,p)=>{
        const theta=a(t)+(u-.5)*b(t)*s;
        return surface(s*theta,.968+.493*t,lift+p+.009*Math.sin(Math.PI*u));
      };
      piece(fn,mat,null,d,6,16);
      studio.patch(actor,lineOn(t=>[.08,.154].map(u=>fn(s===1?u:1-u,t,.003)),18),piping);
    };
    const fall=(u,t,p)=>{
      const theta=(u-.5)*3.16;
      const y=.968+t*.483;
      const wrinkle=.007*Math.sin(5*theta-4*t)*Math.sin(Math.PI*t);
      return surface(theta,y,p+.009+wrinkle);
    };
    if(steel){
      // Sliding abdominal lames. Each upper plate laps the lower one.
      for(let i=0;i<4;i++){
        const fn=(u,t,p)=>{
          const a=2*u-1;
          const y=.976+i*.073+.095*t+.062*Math.abs(a)**1.38;
          return surface(a*1.94,y,.019+p+.017*(1-t)+.014*(1-a*a));
        };
        piece(fn,material(lighten(metalColor,.037*i),'metal'),bullion,.016,32,5);
        for(const u of [.215,.785])bolt(fn(u,.24,.004));
      }
      const chest=(u,t,p)=>{
        const a=2*u-1,q=Math.abs(a);
        const y=1.246+.116*q**1.35+t*(.182-.082*q+.025*Math.sin(Math.PI*q));
        return surface(a*(1.43-.39*t),y,.047+.042*(1-q*q)*(.69+.31*Math.sin(t*3.14))
          +.012*Math.exp(-a*a*88)-.038*t*t+p);
      };
      piece(chest,metal,bullion,.036,38,15);
      for(const s of SIDES){
        const fn=(u,t,p)=>surface(s*(.76+.325*t)+(u-.5)*.226,1.19+.264*t,.033+p);
        piece(fn,leather,bullion,.016,6,12);
        for(const k of [0,.55,1])bolt(chest(.5+s*(.43-k*.15),.22+.62*k,.003));
        line(actor,lineOn(t=>chest(.5+s*(.32-.26*t),.87-.57*t,.003),10),.004,bullion);
      }
      // Backplate and raised spine under the cape.
      piece((u,t,p)=>surface(Math.PI+(u-.5)*3.52,1.055+.353*t,.022+p+.012*Math.sin(t*3.14)),
        material(darken(metalColor,.13),'metal'),bullion,.018,32);
    }else if(!chain){
      piece(fall,cloth,null,.009,32,15);
      for(const s of SIDES){
        const tailored=style==='formal'||style==='street';
        gore(s,t=>.76+.165*t-(tailored?.33:0)*(1-t),t=>hide?.64:.52+.15*t,
          hide||style==='woodland'?facing:fold,.023);
        const flap=(u,t,p)=>{
          const a=(s<0?1-u:u);
          const edge=.041+.478*t;
          const angle=edge+a*(.043+.435*Math.sin(Math.PI*t)**.8);
          return surface(s*angle,(tailored?1.11:1.25)+(tailored?.374:.234)*t+.025*a*t,
            .037+.013*a+.012*Math.sin(Math.PI*t)+p);
        };
        piece(flap,style==='formal'?piping:facing,null,.023,7,16);
        line(actor,lineOn(t=>flap(s>0?0:1,t,.003),14),.0055,hide?bullion:piping);
        // Darted shoulder seams and tapered folds pulled toward the belt.
        for(const k of [0,1,2]){
          const ridge=(v,r)=>surface(s*(.17+.135*k+.39*v)+r*(.037+.065*v),
            .959+v*(.15+.054*k),.009+.018*Math.sin(Math.PI*v)*(1-Math.abs(r)));
          studio.patch(actor,lineOn(t=>[-1,0,1].map(u=>ridge(t,u)),6),cloth);
        }
      }
      if(hide||style==='workwear'||style==='woodland'){
        const strap=(u,t,p)=>surface(-.95+1.92*t+(u-.5)*.285,.944+.502*t,.012+.043*Math.sin(Math.PI*t)**.55+p);
        piece(strap,leather,bullion,.019,6,28);
        for(const t of [.17,.5,.87])bolt(strap(.5,t,.006),.014);
      }else{
        for(const h of [1.015,1.095,1.175,1.255])bolt(surface(0,h,.019),.013);
      }
    }
    if(chain) {
      // Project the interlocking strokes onto the same sections as the
      // tunic. Curved strips follow the surface even at the side seam.
      const links = material(lighten(metalColor, .14),'metal');
      const linksDark = material(darken(metalColor,.34));
      for (let row=0;row<11;row++) {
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
    // Raised gorget and contrasting piping at the throat.
    const gorget=steel?metal:chain?leather:facing;
    const cut=steel||chain?1.73:1.54;
    piece((u,t,p)=> {
      const theta=(u-.5)*2*cut;
      const c=Math.max(0,Math.cos(theta));
      const y=1.464+.036*t-(steel||chain?.071:.031)*c**3*(1-t);
      const pt=surface(theta,y,.024+p);
      pt[0]*=.82;
      pt[2]+=.049*c*(1-t);
      return pt;
    },gorget,steel||chain?bullion:piping,.018,32,9);
    if(details.grounded)return;
    let pin=surface(-.79,1.36,steel?.071:chain?.021:.038);
    pin[2]+=.006;
    if (accessory.look === 'amulet') {
      pin=surface(0, shoulderY - .257, steel?.063:.054);
      line(actor, [[-.096, neckY - .014, .081], pin, [.096, neckY - .014, .081]], .006, mark);
    } else if (accessory.look === 'brooch') {
      mark = material(lighten(tone(accessory, '#718454'), .18), 'metal');
    }
    ellipsoid(actor,offset(pin,0,0,-.014),[.035,.035,.031],leather);
    bolt(offset(pin,0,0,.017),.011);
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
