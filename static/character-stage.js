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
    uniform vec2 turn;
    uniform vec2 pitch;
    uniform vec2 scaleToView;
    uniform float centerY;
    uniform bool outline;
    out vec3 faceNormal;
    out vec3 pigment;
    out vec2 style;

    vec3 spin(vec3 vector) {
      return vec3(turn.x * vector.x + turn.y * vector.z, vector.y, turn.x * vector.z - turn.y * vector.x);
    }

    void main() {
      faceNormal = spin(normal);
      pigment = color;
      style = surface;
      vec3 point = spin(position);
      if (outline && surface.y > .5) point += faceNormal * .0055;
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
      vec3 key = normalize(vec3(-.50, .74, .48));
      vec3 rim = normalize(vec3(.68, .38, -.62));
      float sunlight = max(dot(normal, key), 0.0);
      // Separate shadow, turning planes and direct light. A single early step
      // flattened the cheek and brow into the same value as the forehead.
      float facet = .48 * smoothstep(-.13, .24, dot(normal, key))
                  + .34 * smoothstep(.27, .70, sunlight) + .18 * sunlight;
      vec3 fillTint = vec3(.59, .61, .73);
      vec3 keyTint = vec3(1.18, 1.13, 1.03);
      vec3 rimTint = vec3(.15, .21, .40);
      if (lightPreset == 1) {
        // Amber lamplight across the face, violet reflected light on the far cheek.
        fillTint = vec3(.61, .46, .72);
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
    gl.enable(gl.DEPTH_TEST);
    gl.enable(gl.CULL_FACE);
    gl.clearColor(0, 0, 0, 0);
    gl.useProgram(shader);
    gl.viewport(0, 0, surface.width, surface.height);
    const uniforms = Object.fromEntries(['turn', 'pitch', 'scaleToView', 'centerY', 'outline', 'lightPreset']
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

    return function draw(canvas, model, full, turn, lightPreset) {
      const destination = canvas.getContext('2d');
      if (!destination || gl.isContextLost()) return false;
      const vertices = full ? model.loadout : model.portrait;
      const elements = full ? model.loadoutIndices : model.portraitIndices;
      if (!elements.length) return false;
      if (current !== vertices) {
        gl.bufferData(gl.ARRAY_BUFFER, vertices, gl.DYNAMIC_DRAW);
        gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, elements, gl.DYNAMIC_DRAW);
        current = vertices;
      }
      const { center, zoom, pitch } = mesh.framing(model.frame, full);
      gl.uniform2f(uniforms.turn, Math.cos(turn), Math.sin(turn));
      gl.uniform2f(uniforms.pitch, Math.cos(pitch), Math.sin(pitch));
      gl.uniform1f(uniforms.centerY, center);
      gl.uniform1i(uniforms.lightPreset, lightPreset);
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

  function render(display, view) {
    const full = display.dataset.view === 'loadout';
    const canvas = display.querySelector(full ? '.loadout-illustration' : '.portrait-illustration');
    return Boolean(renderer?.(canvas, view.model, full, view.angle, view.lightPreset));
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
    const view = { angle: defaultAngle, frame: 0, pointer: null, x: 0, refresh };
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

  return { paint, refreshView, turn };
})();
