'use strict';

window.BrackenreachCharacterStage = (() => {
  const mesh = window.BrackenreachMesh;
  const views = new WeakMap();
  const defaultAngle = -19 * Math.PI / 180;
  const quarterTurn = Math.PI / 6;
  let renderer;
  let unavailable = false;

  const vertexSource = `#version 300 es
    layout(location=0) in vec3 position;
    layout(location=1) in vec3 normal;
    layout(location=2) in vec3 color;
    layout(location=3) in vec2 surface;
    layout(location=4) in vec4 binding;
    layout(location=5) in vec2 tangent;
    uniform vec4 signals;
    uniform vec4 brows;
    uniform vec2 turn;
    uniform vec2 pitch;
    uniform vec2 scaleToView;
    uniform float centerY;
    uniform bool outline;
    out vec3 faceNormal;
    out vec3 pigment;
    out vec2 style;

    // Motion is evaluated in object space before camera rotation.
    // The same offsets apply to ink and pigment and to both body views.
    vec3 perform(vec3 p) {
      if(binding.x==0.)return p;
      float side=sign(binding.x),part=abs(binding.x),u=binding.y;
      float scale=binding.w;
      float lift=side<0.?brows.x:brows.y;
      float openEye=clamp(1.+brows.w+lift*3.,.55,1.35);
      float shut=signals.x;
      if(part==7.) {
        p.z+=scale*.073*smoothstep(.50,.92,shut);
      } else if(part<3.5 || part==6.) {
        float blink=shut;
        float edge=clamp(1.-u*u,0.,1.);
        float iris=(part==2.||part==6.)?1.:0.;
        if(part==6.)openEye=mix(openEye,1.,.7);
        float eyeHeight=mix(openEye,part==3.?.34:.006,blink);
        p.y+=binding.z*(eyeHeight-1.)-scale*.008*edge*blink;
        p.y+=iris*scale*.004*signals.z*(1.-shut);
        if(iris>.5) {
          float travel=signals.y*min(tangent.y*.17,.011)*scale*(1.-shut);
          travel*=part==6.?.5:1.-smoothstep(.53,.97,abs(u));
          p.x+=travel;
          p.z+=travel*(tangent.x-.44*u*side)+.00065*scale*abs(signals.y);
        }
        // A closed eyelash occludes the iris and the catch light.
        p.z+=scale*blink*(part==3.?.004:part==6.?-.082:-.036);
      } else if(part==4.) {
        float dy=(lift-u*brows.z)*scale;
        p.y+=dy;
        p.z+=abs(dy)*.28;
      } else {
        float smile=signals.w*smoothstep(.05,1.02,abs(u))*(tangent.y>.125?.66:.94);
        p.y+=scale*smile;
        p.z+=scale*abs(smile)*.32;
      }
      return p;
    }
    vec3 spin(vec3 vector) {
      return vec3(turn.x * vector.x + turn.y * vector.z, vector.y, turn.x * vector.z - turn.y * vector.x);
    }

    void main() {
      faceNormal = spin(normal);
      pigment = color;
      style = surface;
      vec3 point = spin(perform(position));
      if (outline && surface.y > .5) point += faceNormal * .0034;
      point.y -= centerY;
      vec3 view = vec3(point.x, pitch.x * point.y - pitch.y * point.z, pitch.y * point.y + pitch.x * point.z);
      gl_Position = vec4(view.xy * scaleToView, -view.z * .25, 1.0);
    }`;

  const fragmentSource = `#version 300 es
    precision mediump float;
    in vec3 faceNormal;
    in vec3 pigment;
    in vec2 style;
    uniform bool outline;
    uniform int lightPreset;
    out vec4 pixel;

    void main() {
      if (outline) {
        if (style.y < .5) discard;
        pixel = vec4(mix(vec3(.10, .075, .115), pigment * .31, .37), 1.0);
        return;
      }
      if (style.x > 2.5) {
        pixel = vec4(pigment, 1.0);
        return;
      }
      vec3 normal = normalize(faceNormal);
      vec3 key = normalize(vec3(-.49, .62, .66));
      vec3 rim = normalize(vec3(.68, .38, -.62));
      float sunlight = max(dot(normal, key), 0.0);
      // Broad key and warm reflected fill retain the small changes of
      // plane around the mouth and eyes as the head turns.
      float facet = .51 * smoothstep(-.39, .64, dot(normal, key)) + .49 * sunlight;
      vec3 fillTint = vec3(.70, .57, .56);
      vec3 keyTint = vec3(1.19, 1.15, 1.09);
      vec3 rimTint = vec3(.24, .24, .30);
      if (lightPreset == 1) {
        // Amber lamplight across the face, violet reflected light on the far cheek.
        fillTint = vec3(.66, .49, .60);
        keyTint = vec3(1.29, 1.03, .80);
        rimTint = vec3(.29, .18, .40);
      } else if (lightPreset == 2) {
        // A broad sky light fills the darkest planes and softens the edge light.
        facet = .30 * smoothstep(.08, .32, sunlight) + .70 * sunlight;
        fillTint = vec3(.68, .74, .83);
        keyTint = vec3(1.02, 1.12, 1.20);
        rimTint = vec3(.11, .15, .21);
      }
      vec3 shaded = pigment * (mix(fillTint, keyTint, facet) + rimTint * max(dot(normal, rim), 0.0));
      float highlight = max(dot(normal, normalize(key + vec3(0.0, .04, 1.0))), 0.0);
      if (style.x > 1.5) shaded += pigment * .33 + smoothstep(.83, .98, highlight) * .36;
      else if (style.x > .5) shaded += vec3(.22, .20, .16) * smoothstep(.84, .95, highlight);
      pixel = vec4(clamp(shaded, 0.0, 1.0), 1.0);
    }`;

  function program(gl) {
    const linked = gl.createProgram();
    const shaders = [[gl.VERTEX_SHADER, vertexSource], [gl.FRAGMENT_SHADER, fragmentSource]].map(([type, source]) => {
      const shader = gl.createShader(type);
      gl.shaderSource(shader, source);
      gl.compileShader(shader);
      gl.attachShader(linked, shader);
      return shader;
    });
    gl.linkProgram(linked);
    for (const shader of shaders) gl.deleteShader(shader);
    if (gl.getProgramParameter(linked, gl.LINK_STATUS)) return linked;
    gl.deleteProgram(linked);
    return null;
  }

  function redrawAll() {
    for (const display of document.querySelectorAll('.character-display')) {
      const view = views.get(display);
      if (view) view.refresh();
    }
  }

  function makeRenderer() {
    const surface = document.createElement('canvas');
    surface.width = surface.height = 768;
    const gl = surface.getContext('webgl2', { alpha: true, antialias: true, stencil: false,
      depth: true, powerPreference: 'low-power' });
    if (!gl || gl.isContextLost()) return null;
    const shader = program(gl);
    if (!shader) return null;

    const vertexBuffer = gl.createBuffer();
    const indexBuffer = gl.createBuffer();
    const input = gl.createVertexArray();
    gl.bindVertexArray(input);
    gl.bindBuffer(gl.ARRAY_BUFFER, vertexBuffer);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, indexBuffer);
    for (const [index, size, offset] of [[0, 3, 0], [1, 3, 3], [2, 3, 6], [3, 2, 9]]) {
      gl.enableVertexAttribArray(index);
      gl.vertexAttribPointer(index, size, gl.FLOAT, false, mesh.stride * 4, offset * 4);
    }
    const poseBuffer=gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER,poseBuffer);
    for(const [index,size,offset] of [[4,4,0],[5,2,16]]) {
      gl.enableVertexAttribArray(index);
      gl.vertexAttribPointer(index,size,gl.FLOAT,false,24,offset);
    }
    gl.enable(gl.DEPTH_TEST);
    gl.enable(gl.CULL_FACE);
    gl.clearColor(0, 0, 0, 0);
    gl.useProgram(shader);
    gl.viewport(0, 0, surface.width, surface.height);
    const uniforms = Object.fromEntries(['turn', 'pitch', 'scaleToView', 'centerY', 'outline', 'lightPreset', 'signals', 'brows']
      .map((name) => [name, gl.getUniformLocation(shader, name)]));
    let current;

    surface.addEventListener('webglcontextlost', (event) => {
      event.preventDefault();
      unavailable = true;
      renderer = null;
      redrawAll();
    });
    surface.addEventListener('webglcontextrestored', () => {
      unavailable = false;
      redrawAll();
    });

    return function draw(canvas, model, full, turn, lightPreset, pose) {
      const destination = canvas.getContext('2d');
      if (!destination || gl.isContextLost()) return false;
      const vertices = full ? model.loadout : model.portrait;
      const elements = full ? model.loadoutIndices : model.portraitIndices;
      if (!elements.length) return false;
      if (current !== vertices) {
        gl.bindBuffer(gl.ARRAY_BUFFER,poseBuffer);
        gl.bufferData(gl.ARRAY_BUFFER,full?model.loadoutMotion:model.portraitMotion,gl.STATIC_DRAW);
        gl.bindBuffer(gl.ARRAY_BUFFER,vertexBuffer);
        gl.bufferData(gl.ARRAY_BUFFER, vertices, gl.DYNAMIC_DRAW);
        gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, elements, gl.DYNAMIC_DRAW);
        current = vertices;
      }
      const { center, zoom, pitch } = mesh.framing(model.frame, full);
      gl.uniform2f(uniforms.turn, Math.cos(turn), Math.sin(turn));
      gl.uniform2f(uniforms.pitch, Math.cos(pitch), Math.sin(pitch));
      gl.uniform1f(uniforms.centerY, center);
      gl.uniform1i(uniforms.lightPreset, lightPreset);
      gl.uniform4fv(uniforms.signals,pose,0,4);
      gl.uniform4fv(uniforms.brows,pose,4,4);
      gl.uniform2f(uniforms.scaleToView, 2 / zoom, 2 / zoom);
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      gl.uniform1i(uniforms.outline, 0);
      gl.cullFace(gl.BACK);
      gl.drawElements(gl.TRIANGLES, elements.length, gl.UNSIGNED_INT, 0);
      gl.uniform1i(uniforms.outline, 1);
      gl.cullFace(gl.FRONT);
      gl.drawElements(gl.TRIANGLES, elements.length, gl.UNSIGNED_INT, 0);
      if (gl.isContextLost()) return false;
      destination.clearRect(0, 0, canvas.width, canvas.height);
      destination.drawImage(surface, 0, 0, canvas.width, canvas.height);
      return true;
    };
  }

  // Blink, horizontal and vertical gaze, smile, left and right brow,
  // medial brow slope and eyelid opening. These never enter a save.
  const expressions=Object.freeze({
    neutral:[0,0,0,0,0,0,0,0],
    skeptical:[0,-.28,0,-.009,-.008,.029,-.005,-.14],
    amused:[0,.12,.3,.027,.008,.012,.002,-.19],
    concerned:[0,0,-.6,-.024,.012,.012,.022,-.045],
    curious:[0,.35,.5,.006,.02,.029,.004,.18],
  });
  const reduced=matchMedia('(prefers-reduced-motion: reduce)');
  const visible=display=>display.isConnected&&!document.hidden&&display.getClientRects().length>0&&
    display.querySelector('.character-art')?.dataset.renderer==='mesh';
  const mix=(a,b,t)=>a+(b-a)*t*t*(3-2*t);
  const clamp=t=>Math.max(0,Math.min(1,t));

  function perform(display, name='neutral', options={}) {
    const view=views.get(display);
    if(!view?.model||!Object.hasOwn(expressions,name))return false;
    cancelAnimationFrame(view.cue);
    cancelAnimationFrame(view.blinkFrame);
    view.pose[0]=0;
    clearTimeout(view.rest);
    const from=view.pose.slice(),to=expressions[name].slice();
    view.mood=name;
    const manual=options.manual;
    const duration=manual||reduced.matches?0:options.duration??280;
    if(Number.isFinite(options.gaze))to[1]=Math.max(-1,Math.min(1,options.gaze));
    if(Number.isFinite(options.vertical))to[2]=Math.max(-1,Math.min(1,options.vertical));
    to[0]=clamp(Number(options.blink)||0);
    const start=performance.now();
    const draw=now=>{
      if(!manual&&(!visible(display)||reduced.matches)){
        view.pose.set(expressions[name]);render(display,view);return;
      }
      const t=duration?clamp((now-start)/duration):1;
      for(let i=0;i<8;i++)view.pose[i]=mix(from[i],to[i],i===1||i===2?clamp(t*2.8):t);
      render(display,view);
      if(t<1)view.cue=requestAnimationFrame(draw);
      else if(options.hold&&!manual)view.rest=setTimeout(()=>{
        if(display.isConnected)perform(display,'neutral',{duration:420});
      },options.hold);
    };
    draw(start);
    if(!manual)scheduleBlink(display,view);
    else clearTimeout(view.blinkTimer);
    return true;
  }

  function scheduleBlink(display,view) {
    clearTimeout(view.blinkTimer);
    cancelAnimationFrame(view.blinkFrame);
    view.pose[0]=0;
    if(!display.isConnected||!display.classList.contains('character-display')||reduced.matches)return;
    view.blinkTimer=setTimeout(()=>{
      if(!display.isConnected)return;
      if(!visible(display)||display.dataset.view==='loadout')return scheduleBlink(display,view);
      const start=performance.now();
      const blink=now=>{
        const ms=now-start;
        const ends=ms>=212||!visible(display)||reduced.matches;
        view.pose[0]=ends?0:ms<79?mix(0,1,clamp(ms/79)):mix(1,0,clamp((ms-97)/115));
        render(display,view);
        if(ends)scheduleBlink(display,view);
        else view.blinkFrame=requestAnimationFrame(blink);
      };
      view.blinkFrame=requestAnimationFrame(blink);
    },2600+Math.random()*3300);
  }

  // Use the position of the current speaker label. Narrative text is
  // never evaluated as commands or used to select a DOM element.
  function listen(display,speaker,turn) {
    if(!display||!speaker||reduced.matches)return;
    const a=display.getBoundingClientRect(),b=speaker.getBoundingClientRect();
    const dx=b.x+b.width/2-a.x-a.width/2;
    const dy=a.y+a.height/2-b.y-b.height/2;
    const mood=turn?.roll ? (turn.roll.success?'amused':'concerned'):
      /[?]/.test(turn?.narration||'')?'curious':/\b(doubt|suspicious|skeptical|unlikely)\b/i.test(turn?.narration||'')?'skeptical':'neutral';
    perform(display,mood,{gaze:dx/Math.max(100,a.width),vertical:dy/Math.max(100,a.height),hold:1810});
  }
  reduced.addEventListener('change',()=>{
    for(const display of document.querySelectorAll('.character-display')) {
      const view=views.get(display);
      if(view?.model)perform(display,'neutral',{duration:0});
    }
  });

  function render(display, view) {
    const full = display.dataset.view === 'loadout';
    const canvas = display.querySelector(full ? '.loadout-illustration' : '.portrait-illustration');
    return Boolean(renderer?.(canvas, view.model, full, view.angle, view.lightPreset, view.pose));
  }

  function queue(display, view) {
    if (view.frame) return;
    view.frame = requestAnimationFrame(() => {
      view.frame = 0;
      if (display.isConnected && !render(display, view)) view.refresh();
    });
  }

  function connect(display, refresh) {
    const stage = display.querySelector('.character-stage');
    const view = { angle: defaultAngle, frame: 0, pointer: null, x: 0, refresh, pose:new Float32Array(8) };
    stage.addEventListener('pointerdown', (event) => {
      if (display.querySelector('.character-art').dataset.renderer !== 'mesh' || view.pointer !== null || event.button !== 0) return;
      view.pointer = event.pointerId;
      view.x = event.clientX;
      stage.setPointerCapture(event.pointerId);
    });
    stage.addEventListener('pointermove', (event) => {
      if (event.pointerId !== view.pointer) return;
      view.angle = (view.angle + (event.clientX - view.x) * .012) % (Math.PI * 2);
      view.x = event.clientX;
      queue(display, view);
    });
    for (const type of ['lostpointercapture', 'pointercancel', 'pointerup']) {
      stage.addEventListener(type, (event) => {
        if (event.pointerId === view.pointer) view.pointer = null;
      });
    }
    views.set(display, view);
    return view;
  }

  function paint(display, hero, refresh) {
    let view = views.get(display);
    if (view) view.refresh = refresh;
    if (!mesh || unavailable || !window.BrackenreachMeshBody || !window.BrackenreachMeshHead) return false;
    try {
      if (!renderer) renderer = makeRenderer();
      if (!renderer) {
        unavailable = true;
        return false;
      }
      view ??= connect(display, refresh);
      const { lighting, ...geometry } = hero.visual || {};
      view.lightPreset = lighting === 'amber' ? 1 : lighting === 'overcast' ? 2 : 0;
      const key = JSON.stringify([Boolean(hero.grounded), geometry, hero.equipment]);
      if (view.key !== key) {
        view.model = mesh.buildModel(hero);
        view.key = key;
        scheduleBlink(display,view);
      }
      return render(display, view);
    } catch {
      return false;
    }
  }

  function refreshView(display) {
    const view = views.get(display);
    if (view?.model && !render(display, view)) view.refresh();
  }

  function turn(display, direction) {
    const view = views.get(display);
    if (!view?.model || unavailable) return;
    view.angle = direction ? (view.angle + direction * quarterTurn) % (Math.PI * 2) : defaultAngle;
    queue(display, view);
  }

  return { paint, refreshView, turn, perform, listen, expressions:Object.keys(expressions) };
})();
