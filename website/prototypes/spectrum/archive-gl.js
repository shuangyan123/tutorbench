/* global document, window, location, Image, DOMMatrix, DOMPoint, IntersectionObserver, ResizeObserver, URL */
// The Archive's postcards as real paper (archive home page only; archive.js loads this where WebGL 2
// works). The cards on the page stay what they were: the links, their hover and focus, the arc's
// turning, dragging and opening, all in archive.js and archive.css. This draws the same cards, read
// from the page's own transforms and --o (how far each is in sight) every frame, as thin bowed upright
// cards with rounded corners and a paper edge, lit by one soft key light and the sky, with a soft
// shadow on the ground under each card, a gloss on the print side that moves as the arc turns, and a
// little lag when the arc speeds up or stops. The page's card pictures are hidden while it draws; if
// WebGL is missing or lost, they stay.
(function () {
  "use strict";
  var ring = document.querySelector(".ax-ring.live");
  if (!ring || ring.querySelector(".ax-gl")) return;
  var cam = ring.querySelector(".ax-cam");
  var spin = ring.querySelector(".ax-spin");
  var pcs = Array.prototype.slice.call(ring.querySelectorAll(".ax-pc"));
  var here = document.currentScript ? document.currentScript.src : location.href;
  if (!cam || !spin || !pcs.length) return;

  var canvas = document.createElement("canvas");
  canvas.className = "ax-gl";
  canvas.setAttribute("aria-hidden", "true");
  // a software renderer is too slow for this: the page's own cards stay (?gl=1 draws anyway, for testing)
  var force = /[?&]gl=1(&|$)/.test(location.search);
  var gl = canvas.getContext("webgl2", { alpha: true, premultipliedAlpha: true, antialias: true, depth: true, failIfMajorPerformanceCaveat: !force });
  if (!gl) return;

  // ------------------------------------------------------------ the card, in the page's card pixels
  var W = 189, H = 266.4, HW = W / 2, HH = H / 2;   // upright
  var BW = 266.4, BH = 189;                          // the written side is printed across the card
  var CR = 3.6;        // corner radius
  var THICK = 1.15;    // paper thickness
  var GAP = 12;        // the ground is this far under the cards (card pixels)
  var COLS = 24, ARC = 8;

  function buildCard() {
    var v = [], idx = [];
    // the face: rows that follow the rounded outline, each cut into COLS so the card can bow
    var rows = [], k, phi;
    for (k = 0; k <= ARC; k++) { phi = k / ARC * Math.PI / 2; rows.push([-HH + CR * (1 - Math.cos(phi)), -HW + CR * (1 - Math.sin(phi))]); }
    for (k = ARC; k >= 0; k--) { phi = k / ARC * Math.PI / 2; rows.push([HH - CR * (1 - Math.cos(phi)), -HW + CR * (1 - Math.sin(phi))]); }
    [1, -1].forEach(function (side) {
      var first = v.length / 5;
      rows.forEach(function (r) {
        for (var c = 0; c <= COLS; c++) v.push(r[1] + (-2 * r[1]) * c / COLS, r[0], side, 0, 0);
      });
      for (var r = 0; r < rows.length - 1; r++) {
        for (var c = 0; c < COLS; c++) {
          var a = first + r * (COLS + 1) + c, b = a + COLS + 1;
          idx.push(a, b, a + 1, a + 1, b, b + 1);
        }
      }
    });
    // the edge: round the outline, with the long sides cut like the face so it bows with it
    var ring = [];
    function arc(cx, cy, from) {
      for (var j = 0; j <= ARC; j++) { var t = (from + j / ARC * 90) * Math.PI / 180; ring.push([cx + CR * Math.cos(t), cy + CR * Math.sin(t), Math.cos(t), Math.sin(t)]); }
    }
    function edge(x0, x1, y, ny) {
      for (var j = 1; j < COLS; j++) ring.push([x0 + (x1 - x0) * j / COLS, y, 0, ny]);
    }
    arc(-HW + CR, -HH + CR, 180); edge(-HW + CR, HW - CR, -HH, -1);
    arc(HW - CR, -HH + CR, 270);
    arc(HW - CR, HH - CR, 0); edge(HW - CR, -HW + CR, HH, 1);
    arc(-HW + CR, HH - CR, 90);
    var start = v.length / 5;
    ring.forEach(function (p) { v.push(p[0], p[1], 2, p[2], p[3], p[0], p[1], -2, p[2], p[3]); });
    for (var j = 0; j < ring.length; j++) {
      var a = start + 2 * j, b = start + 2 * ((j + 1) % ring.length);
      idx.push(a, a + 1, b, b, a + 1, b + 1);
    }
    return { v: new Float32Array(v), i: new Uint16Array(idx) };
  }

  // ------------------------------------------------------------ shaders
  var CARD_VS = [
    "#version 300 es",
    "precision highp float;",
    "layout(location = 0) in vec3 aPos;      // x, y on the card; z: 1 print side, -1 written side, ±2 edge",
    "layout(location = 1) in vec2 aEdge;     // the edge's outward direction",
    "uniform mat4 uModel, uProj;",
    "uniform float uBow, uThick, uHalfW;",
    "out vec3 vWorld; out vec3 vNormal; out vec2 vCard; flat out float vKind;",
    "void main() {",
    "  float side = aPos.z > 0.0 ? 1.0 : -1.0;",
    "  float t = aPos.x / uHalfW;",
    "  float z = uBow * (1.0 - t * t) + side * uThick * 0.5;",
    "  float dz = -2.0 * uBow * t / uHalfW;",
    "  vec3 n = abs(aPos.z) > 1.5 ? vec3(aEdge, -dz * aEdge.x) : vec3(-dz * side, 0.0, side);",
    "  vec4 w = uModel * vec4(aPos.xy, z, 1.0);",
    "  vWorld = w.xyz; vNormal = mat3(uModel) * n; vCard = aPos.xy; vKind = aPos.z;",
    "  gl_Position = uProj * w;",
    "}"
  ].join("\n");

  var LIGHT = [
    "uniform vec3 uEye, uKey, uKeyCol, uSky, uFloor, uBoxDir, uBoxCol, uHaze;",
    "uniform vec2 uDepth;    // z of the nearest card and the ring's depth: far cards fade into the air",
    "vec3 sky(vec3 r) { return mix(uFloor, uSky, smoothstep(-0.35, 0.75, -r.y)); }",
    "// a tall window: narrow side to side, so its reflection is an upright band that crosses a print as it turns",
    "vec3 pane(vec3 r, float rough) {",
    "  float across = max(dot(normalize(r.xz + 1e-5), normalize(uBoxDir.xz)), 0.0);",
    "  float sharp = mix(320.0, 18.0, rough);",
    "  float tall = smoothstep(-0.75, -0.2, -r.y) * (1.0 - smoothstep(0.35, 0.8, -r.y));",
    "  return uBoxCol * pow(across, sharp) * tall * (1.0 - 0.7 * rough);",
    "}",
    "vec3 shade(vec3 albedo, vec3 n, vec3 p, float rough, float sheen) {",
    "  vec3 v = normalize(uEye - p);",
    "  float nv = max(dot(n, v), 1e-3);",
    "  float nl = dot(n, uKey);",
    "  vec3 ambient = mix(uFloor, uSky, 0.5 - 0.5 * n.y);",
    "  vec3 diffuse = albedo * (ambient + uKeyCol * max((nl + 0.3) / 1.3, 0.0));",
    "  vec3 through = albedo * uKeyCol * max(-nl, 0.0) * 0.16;   // thin paper lets some light through",
    "  vec3 h = normalize(uKey + v);",
    "  float a = rough * rough, a2 = a * a;",
    "  float nh = max(dot(n, h), 0.0);",
    "  float d = a2 / (3.14159 * pow(nh * nh * (a2 - 1.0) + 1.0, 2.0));",
    "  float f = 0.04 + 0.96 * pow(1.0 - max(dot(v, h), 0.0), 5.0);",
    "  vec3 spec = uKeyCol * d * f * max(nl, 0.0) / (4.0 * nv + 0.6);",
    "  float fr = 0.04 + 0.96 * pow(1.0 - nv, 5.0);",
    "  float fe = fr * (1.0 - rough) * (1.0 - rough);",
    "  vec3 r = reflect(-v, n);",
    "  vec3 c = diffuse * (1.0 - fe) + through + (spec + sky(r) * fe + pane(r, rough) * fr) * sheen;",
    "  float haze = clamp((uDepth.x - p.z) / uDepth.y, 0.0, 1.0);",
    "  return mix(c, uHaze, haze * 0.12);",
    "}",
    "vec3 finish(vec3 c) {",
    "  c *= 1.28;",
    "  c = mix(c, 0.82 + 0.18 * (1.0 - exp(-(c - 0.82) / 0.18)), step(0.82, c));   // a soft shoulder, no clipped white",
    "  return mix(12.92 * c, 1.055 * pow(c, vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c));",
    "}"
  ].join("\n");

  var CARD_FS = [
    "#version 300 es",
    "precision highp float;",
    "in vec3 vWorld; in vec3 vNormal; in vec2 vCard; flat in float vKind;",
    "uniform sampler2D uFront, uBack;",
    "uniform vec2 uHalf;",
    "uniform vec4 uPrint;    // the photograph inside the white border, in card UV",
    "uniform float uAlpha;   // how far the card is in sight",
    LIGHT,
    "out vec4 o;",
    "void main() {",
    "  vec3 n = normalize(vNormal);",
    "  vec2 uv = vCard / uHalf * 0.5 + 0.5;",
    "  vec3 albedo; float rough = 0.85, sheen = 0.5;",
    "  if (vKind > 1.5 || vKind < -1.5) { albedo = vec3(0.80, 0.80, 0.78); rough = 0.9; }",
    "  else if (vKind > 0.0) {",
    "    albedo = texture(uFront, uv).rgb;",
    "    vec2 q = step(uPrint.xy, uv) * step(uv, uPrint.zw);",
    "    float photo = q.x * q.y;",
    "    rough = mix(0.78, 0.36, photo); sheen = mix(0.5, 1.0, photo);",
    "  } else albedo = texture(uBack, vec2(1.0 - uv.x, uv.y)).rgb;",
    "  o = vec4(finish(shade(albedo, n, vWorld, rough, sheen)) * uAlpha, uAlpha);",
    "}"
  ].join("\n");

  var SHADOW_VS = [
    "#version 300 es",
    "precision highp float;",
    "uniform mat4 uSpin, uProj;",
    "uniform vec4 uBox;      // the ground under one card, min x, min z, max x, max z",
    "uniform float uGround;",
    "out vec2 vQ; out float vZ;",
    "void main() {",
    "  vec2 c = vec2(gl_VertexID & 1, gl_VertexID >> 1);",
    "  vQ = mix(uBox.xy, uBox.zw, c);",
    "  vec4 w = uSpin * vec4(vQ.x, uGround, vQ.y, 1.0);",
    "  vZ = w.z;",
    "  gl_Position = uProj * w;",
    "}"
  ].join("\n");

  var SHADOW_FS = [
    "#version 300 es",
    "precision highp float;",
    "in vec2 vQ; in float vZ;",
    "uniform vec2 uP[4];     // the card's outline on the ground along the key light: bottom left, bottom right, top right, top left",
    "uniform vec2 uLift;     // height of the card's bottom edge and its top edge over the ground",
    "uniform vec2 uDepth;",
    "uniform float uStrength;",
    "out vec4 o;",
    "float side(vec2 q, vec2 a, vec2 b, float turn) { vec2 e = b - a; vec2 n = normalize(vec2(e.y, -e.x) * turn + 1e-6); return dot(q - a, n); }",
    "float segment(vec2 q, vec2 a, vec2 b) { vec2 e = b - a; float t = clamp(dot(q - a, e) / max(dot(e, e), 1e-4), 0.0, 1.0); return length(q - a - e * t); }",
    "void main() {",
    "  vec2 e0 = uP[1] - uP[0], e1 = uP[3] - uP[0];",
    "  float turn = sign(e0.x * e1.y - e0.y * e1.x); turn = turn == 0.0 ? 1.0 : turn;   // edge normals point out",
    "  float d = max(max(side(vQ, uP[0], uP[1], turn), side(vQ, uP[1], uP[2], turn)), max(side(vQ, uP[2], uP[3], turn), side(vQ, uP[3], uP[0], turn)));",
    "  vec2 m0 = (uP[0] + uP[1]) * 0.5, m1 = (uP[2] + uP[3]) * 0.5;",
    "  float w = clamp(dot(vQ - m0, m1 - m0) / max(dot(m1 - m0, m1 - m0), 1.0), 0.0, 1.0);",
    "  float lift = mix(uLift.x, uLift.y, w);",
    "  float blur = 2.0 + lift * 0.5;",
    "  float shade = (1.0 - smoothstep(-blur, blur, d)) * mix(0.26, 0.04, w);",
    "  float near = segment(vQ, uP[0], uP[1]);",
    "  float r = uLift.x * 1.6 + 6.0;",
    "  float touch = exp(-near * near / (2.0 * r * r)) * 0.22;",
    "  float a = (shade + touch * (1.0 - 0.5 * shade)) * uStrength;",
    "  a *= 1.0 - smoothstep(0.12, 0.55, (uDepth.x - vZ) / uDepth.y);   // the far side's shadows are lost behind the near cards",
    "  o = vec4(vec3(0.11, 0.12, 0.25) * a, a);",
    "}"
  ].join("\n");

  function program(vs, fs) {
    function part(type, src) {
      var s = gl.createShader(type);
      gl.shaderSource(s, src);
      gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s) || "shader");
      return s;
    }
    var p = gl.createProgram();
    gl.attachShader(p, part(gl.VERTEX_SHADER, vs));
    gl.attachShader(p, part(gl.FRAGMENT_SHADER, fs));
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p) || "program");
    var u = {}, n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS);
    for (var i = 0; i < n; i++) {
      var name = gl.getActiveUniform(p, i).name.replace(/\[0\]$/, "");
      u[name] = gl.getUniformLocation(p, name);
    }
    return { p: p, u: u };
  }

  var cardProg, shadowProg, mesh, vao, count;
  try {
    cardProg = program(CARD_VS, CARD_FS);
    shadowProg = program(SHADOW_VS, SHADOW_FS);
  } catch (error) {
    if (force) window.console.warn(error);
    return;   // the page's own cards stay
  }
  mesh = buildCard();
  count = mesh.i.length;
  vao = gl.createVertexArray();
  gl.bindVertexArray(vao);
  var vbo = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, vbo);
  gl.bufferData(gl.ARRAY_BUFFER, mesh.v, gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 20, 0);
  gl.enableVertexAttribArray(1);
  gl.vertexAttribPointer(1, 2, gl.FLOAT, false, 20, 12);
  var ibo = gl.createBuffer();
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ibo);
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, mesh.i, gl.STATIC_DRAW);
  gl.bindVertexArray(null);
  var empty = gl.createVertexArray();

  // ------------------------------------------------------------ the light (page pixels: x right, y down, z towards the reader)
  function unit(x, y, z) { var l = Math.hypot(x, y, z); return [x / l, y / l, z / l]; }
  function lin(c) { c /= 255; return c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4); }
  var KEY = unit(-0.7, -1.2, 0.45);     // from above on the left, a little in front
  var OVER = unit(-0.15, -1, -0.62);    // the broad light overhead, a little behind the ring: it lays each card's soft shadow on the ground towards the reader
  var BOX = unit(-0.75, 0.08, 0.65);    // a tall soft window to the left of the reader: each print catches it as it turns past
  // a card square to the reader comes out at its picture's own colours; turned away from the key it darkens
  var LIGHTS = {
    uKey: KEY, uKeyCol: [0.64, 0.63, 0.61],
    uSky: [0.68, 0.68, 0.69], uFloor: [0.4, 0.4, 0.43],
    uBoxDir: BOX, uBoxCol: [6, 6, 6.1],
    uHaze: [lin(204), lin(214), lin(236)]
  };

  // ------------------------------------------------------------ textures: the print side from the card's picture, the written side drawn here
  var aniso = gl.getExtension("EXT_texture_filter_anisotropic");
  var maxAniso = aniso ? Math.min(8, gl.getParameter(aniso.MAX_TEXTURE_MAX_ANISOTROPY_EXT)) : 0;
  function upload(tex, source) {
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.SRGB8_ALPHA8, gl.RGBA, gl.UNSIGNED_BYTE, source);
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    if (aniso) gl.texParameterf(gl.TEXTURE_2D, aniso.TEXTURE_MAX_ANISOTROPY_EXT, maxAniso);
  }
  // the card's face inside the 648 × 432 picture files (render/archive_parts.py frames), and inside the
  // pictures stood upright (432 × 648, turned a quarter clockwise), with the photograph inside its border
  var CROP = [40, 32, 532, 377];
  var CROP_TALL = [23, 40, 377, 532];
  var PRINT = [0.042, 0.033, 0.948, 0.969];
  var images = {};
  // the page's stylesheet names the same pictures, on the published site with a version (?v=…): the same address, so
  // that nothing is fetched twice
  var sheets = Array.prototype.map.call(document.querySelectorAll("style[data-sheet]"), function (el) { return el.textContent; }).join("");
  function part(name) {
    var file = "assets/archive/parts/" + name, at = sheets.indexOf(file + "?v=");
    return new URL(at < 0 ? file : file + /^\?v=\w+/.exec(sheets.slice(at + file.length, at + file.length + 24))[0], here).href;
  }
  function picture(name) {
    if (!images[name]) {
      images[name] = new Promise(function (done, fail) {
        var img = new Image();
        img.decoding = "async";
        img.onload = function () { done(img); };
        img.onerror = fail;
        img.src = part(name);
      });
    }
    return images[name];
  }
  function kind(pc, prefix) {
    var m = new RegExp("(^|\\s)" + prefix + "-([\\w-]+)").exec(pc.className);
    return m ? m[2] : "";
  }
  var scratch = document.createElement("canvas");
  var sx = scratch.getContext("2d");
  var upright = document.createElement("canvas");
  var ux = upright.getContext("2d");
  var cards = pcs.map(function (pc, i) {
    var r = Math.sin(i * 12.9898 + 4.1) * 43758.5453; r -= Math.floor(r);
    var q = Math.sin(i * 78.233 + 1.7) * 43758.5453; q -= Math.floor(q);
    return {
      pc: pc, front: gl.createTexture(), back: gl.createTexture(),
      pic: "card-pic-" + kind(pc, "p") + "-tall.webp", type: kind(pc, "k") || "research",
      bow: 1.1 + 0.9 * r,                // each card bows a little differently
      jitter: (q - 0.5) * 5,             // and sits a little askew in the stack
      nudge: [(r - 0.5) * 7, (q - 0.5) * 5],
      spring: 0.85 + 0.3 * q, sway: 0, swayV: 0
    };
  });

  // the written side: the card's own back picture, then the words the page puts on it
  var BACK_K = 2.4;
  function textOf(el) {
    if (!el) return [];
    var lang = document.documentElement.getAttribute("data-lang") === "zh" ? ".zh" : ".en";
    var pickEl = el.querySelector(lang) || el;
    var runs = [];
    (function walk(node, italic) {
      Array.prototype.forEach.call(node.childNodes, function (child) {
        if (child.nodeType === 3) runs.push({ t: child.nodeValue, i: italic });
        else if (child.nodeType === 1) walk(child, italic || child.tagName === "EM");
      });
    })(pickEl, false);
    return runs;
  }
  function plain(el) { return textOf(el).map(function (r) { return r.t; }).join(""); }
  function spaced(ctx, text, x, y, spacing, align) {
    var widths = Array.prototype.map.call(text, function (ch) { return ctx.measureText(ch).width + spacing; });
    var total = widths.reduce(function (a, b) { return a + b; }, 0) - spacing;
    var at = align === "center" ? x - total / 2 : x;
    Array.prototype.forEach.call(text, function (ch, k) { ctx.fillText(ch, at, y); at += widths[k]; });
  }
  // words (or, in Chinese, characters) laid into lines no wider than the measure; the last shown line
  // ends in an ellipsis when the text runs on, as the page's line clamp does
  var NO_START = "，。、？！：；）」\u300f》\u3009…·,.?!:;)"; // two brackets escaped: no page sets them, so the subset fonts need not carry them
  function lines(ctx, runs, width, max, zh, fontFor) {
    var tokens = [];
    runs.forEach(function (run) {
      var parts = zh ? run.t.match(/[A-Za-z0-9’'\-–]+|\s+|[^\sA-Za-z0-9]/g) : run.t.match(/\S+|\s+/g);
      (parts || []).forEach(function (t) { tokens.push({ t: t, i: run.i }); });
    });
    var out = [], line = [], w = 0;
    function measure(tok) { ctx.font = fontFor(tok.i); return ctx.measureText(tok.t).width + (zh ? tok.t.length * 0.26 : 0); }
    tokens.forEach(function (tok) {
      var space = /^\s+$/.test(tok.t);
      if (space && !line.length) return;
      var tw = measure(tok);
      if (!space && w + tw > width && line.length && NO_START.indexOf(tok.t) < 0) {
        while (line.length && /^\s+$/.test(line[line.length - 1].t)) line.pop();
        out.push(line); line = []; w = 0;
      }
      line.push(tok); w += tw;
    });
    while (line.length && /^\s+$/.test(line[line.length - 1].t)) line.pop();
    if (line.length) out.push(line);
    if (out.length > max) {
      out = out.slice(0, max);
      var last = out[max - 1];
      var ell = { t: "…", i: last.length ? last[last.length - 1].i : false };
      var lw = function () { return last.reduce(function (a, t) { return a + measure(t); }, 0) + measure(ell); };
      while (last.length && lw() > width) last.pop();
      while (last.length && /^\s+$/.test(last[last.length - 1].t)) last.pop();
      last.push(ell);
    }
    return out;
  }
  function drawBack(card, base) {
    var k = BACK_K, cw = Math.round(BW * k), ch = Math.round(BH * k);
    scratch.width = cw; scratch.height = ch;
    sx.clearRect(0, 0, cw, ch);
    sx.drawImage(base, CROP[0], CROP[1], CROP[2], CROP[3], 0, 0, cw, ch);
    sx.save();
    sx.scale(k, k);
    var root = window.getComputedStyle(document.documentElement);
    var text = root.getPropertyValue("--f-text").trim() || "serif";
    var mono = root.getPropertyValue("--f-mono").trim() || "monospace";
    var zh = document.documentElement.getAttribute("data-lang") === "zh";
    var pc = card.pc;
    sx.textBaseline = "middle";
    // the record's number
    sx.fillStyle = "#6a6c7a";
    sx.font = "500 8.5px " + mono;
    spaced(sx, plain(pc.querySelector(".ax-pc-id")), 14.6, 17 + 5.1, 8.5 * 0.14);
    // its title
    sx.fillStyle = "rgba(42, 45, 59, .94)";
    var size = zh ? 13 : 13.5, lh = zh ? 20.8 : 13.5 * 1.32;
    var fontFor = function (italic) { return (italic ? "italic " : "") + (zh ? "500 " : "400 ") + size + "px " + text; };
    var top = 17 + 10.2 + 7;
    lines(sx, textOf(pc.querySelector(".ax-pc-t")), 124, zh ? 5 : 6, zh, fontFor).forEach(function (line, n) {
      var x = 14.6, y = top + n * lh + lh / 2;
      line.forEach(function (tok) {
        sx.font = fontFor(tok.i);
        if (zh) { spaced(sx, tok.t, x, y, 0.26); x += sx.measureText(tok.t).width + tok.t.length * 0.26; }
        else { sx.fillText(tok.t, x, y); x += sx.measureText(tok.t).width; }
      });
    });
    // the two address lines
    sx.fillStyle = "#3a3d50";
    sx.font = (zh ? "400 10.5px " : "italic 400 11px ") + text;
    Array.prototype.forEach.call(pc.querySelectorAll(".ax-pc-to > span"), function (span, n) {
      var s = plain(span), x = 165.8, room = 90;
      while (s.length > 1 && sx.measureText(s).width > room) s = s.slice(0, -2) + "…";
      sx.fillText(s, x, (n ? 123.6 : 99) + 5.5);
    });
    // the postmark's date
    var pm = pc.querySelector(".ax-pc-pm");
    if (pm) {
      sx.save();
      sx.translate(210.5, 49.1);
      sx.rotate(-8 * Math.PI / 180);
      sx.fillStyle = "rgba(52, 50, 82, .82)";
      sx.font = "500 6.4px " + mono;
      // the postmark's lines, as its line breaks divide them
      var parts = [""];
      Array.prototype.forEach.call(pm.childNodes, function (node) {
        if (node.nodeName === "BR") parts.push("");
        else parts[parts.length - 1] += node.textContent;
      });
      parts.forEach(function (s, n) { spaced(sx, s, 0, (n - (parts.length - 1) / 2) * 7.68, 0.384, "center"); });
      sx.restore();
    }
    sx.restore();
    // stood upright, the card's written side is turned a quarter, as the page's own card turns it
    upright.width = ch; upright.height = cw;
    ux.setTransform(1, 0, 0, 1, 0, 0);
    ux.clearRect(0, 0, ch, cw);
    ux.translate(ch, 0);
    ux.rotate(Math.PI / 2);
    ux.drawImage(scratch, 0, 0);
    upload(card.back, upright);
  }
  function drawFront(card, img) {
    scratch.width = CROP_TALL[2]; scratch.height = CROP_TALL[3];
    sx.clearRect(0, 0, CROP_TALL[2], CROP_TALL[3]);
    sx.drawImage(img, CROP_TALL[0], CROP_TALL[1], CROP_TALL[2], CROP_TALL[3], 0, 0, CROP_TALL[2], CROP_TALL[3]);
    upload(card.front, scratch);
  }
  // one card after another, with room between them for the page to answer the reader; a newer round stops an older one
  var round = 0;
  function rest() { return new Promise(function (done) { window.setTimeout(done, 0); }); }
  function backs() {
    var mine = ++round;
    return cards.reduce(function (before, card) {
      return before.then(function () { return picture("card-" + card.type + "-bare.webp"); }).then(function (base) {
        if (mine !== round) return undefined;
        drawBack(card, base);
        return rest();
      });
    }, Promise.resolve()).then(function () { if (mine === round) { dirty = true; wake(); } });
  }
  // the words wait for their typefaces; drawn again when the language changes or a face arrives late
  function fontsFor() {
    var root = window.getComputedStyle(document.documentElement);
    var text = root.getPropertyValue("--f-text").trim(), mono = root.getPropertyValue("--f-mono").trim();
    var sample = cards.map(function (c) { return plain(c.pc.querySelector(".ax-pc-t")) + plain(c.pc.querySelector(".ax-pc-to")); }).join("");
    if (!document.fonts || !document.fonts.load) return Promise.resolve();
    return Promise.all([
      document.fonts.load("400 13.5px " + text, sample), document.fonts.load("500 13px " + text, sample),
      document.fonts.load("italic 400 11px " + text, sample), document.fonts.load("500 8.5px " + mono, "RESEARCH-0123456789·")
    ]).catch(function () { /* draw with what there is */ });
  }

  // ------------------------------------------------------------ matrices
  var M = function (s) { return s && s !== "none" ? new DOMMatrix(s) : new DOMMatrix(); };
  var proj = new Float32Array(16);
  function projection(w, h, d, ox, oy) {
    var n = 10, f = d + 6000, A = (f + n) / (f - n), B = -2 * f * n / (f - n);
    // the page's perspective, as a camera: a point at z lands where the browser would put it
    proj.set([2 * d / w, 0, 0, 0, 0, -2 * d / h, 0, 0, 1 - 2 * ox / w, 2 * oy / h - 1, -A, -1, -d, d, A * d + B, d]);
  }

  // ------------------------------------------------------------ size
  var dpr = 1, cssW = 0, cssH = 0;
  function fit() {
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    cssW = ring.clientWidth; cssH = ring.clientHeight;
    var w = Math.max(1, Math.round(cssW * dpr)), h = Math.max(1, Math.round(cssH * dpr));
    if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
    dirty = true;
  }

  // ------------------------------------------------------------ a frame
  var dirty = true, visible = true, raf = 0, lastKey = "", lastA = null, lastT = 0, ready = false, lost = false;
  var idle = 0, sliding = 0;   // frames with nothing new to draw; card transitions under way
  function num(el, name) { return parseFloat(el.style.getPropertyValue(name)) || 0; }
  function frame(now) {
    raf = 0;
    if (lost || !visible || document.hidden) return;
    if ((window.devicePixelRatio || 1) !== dpr && Math.min(window.devicePixelRatio || 1, 2) !== dpr) fit();
    var camStyle = window.getComputedStyle(cam);
    var e = spin.style.getPropertyValue("--e"); e = e === "" ? 1 : parseFloat(e);
    var a = num(spin, "--a");
    var dt = lastT ? Math.min(0.05, (now - lastT) / 1000) : 0;
    lastT = now;
    // the ring's speed: the cards lag a little behind it, like paper in moving air, and settle when it stops
    var omega = dt && lastA !== null ? (a - lastA) / dt : 0;
    lastA = a;
    var moving = false;
    cards.forEach(function (c) {
      var target = Math.max(-9, Math.min(9, -omega * 0.03)) * e;
      if (dt) {
        var k = 90 * c.spring, damp = 11;
        c.swayV += (k * (target - c.sway) - damp * c.swayV) * dt;
        c.sway += c.swayV * dt;
      }
      if (Math.abs(c.sway) > 0.01 || Math.abs(c.swayV) > 0.01) moving = true;
    });
    var transforms = pcs.map(function (pc) { return window.getComputedStyle(pc).transform; });
    var alphas = pcs.map(function (pc) { return pc.classList.contains("out") ? 0 : Math.max(0, Math.min(1, pc.style.getPropertyValue("--o") === "" ? 1 : num(pc, "--o"))); });
    var key = window.getComputedStyle(spin).transform + transforms.join("") + alphas.join() + camStyle.perspectiveOrigin + cssW + "x" + cssH;
    if (key !== lastKey || moving || dirty) {
      lastKey = key;
      dirty = false;
      idle = 0;
      draw(camStyle, transforms, alphas, e);
    } else idle++;
    // when the ring has been still for a while the loop rests, until the page changes it again
    if (idle > 20 && !sliding) { lastT = 0; return; }
    raf = window.requestAnimationFrame(frame);
  }
  function wake() { idle = 0; if (!raf && visible && !lost) raf = window.requestAnimationFrame(frame); }

  function draw(camStyle, transforms, alphas, e) {
    var d = parseFloat(camStyle.perspective) || 1300;
    var origin = camStyle.perspectiveOrigin.split(" ").map(parseFloat);
    var w = cam.clientWidth, h = cam.clientHeight;
    projection(w, h, d, origin[0], origin[1]);
    var dy = num(ring, "--dy"), s = parseFloat(window.getComputedStyle(ring).getPropertyValue("--s")) || 0.62;
    var R = parseFloat(window.getComputedStyle(ring).getPropertyValue("--r")) || 400;
    var grown = (pcs[0].offsetWidth || W) / W;   // the page grows with a large window, and the cards with it
    var spinM = new DOMMatrix().translate(w / 2, h / 2 + dy).multiply(M(window.getComputedStyle(spin).transform));
    var spinA = spinM.toFloat32Array();
    // the shadows come from the broad light overhead, seen from inside the ring, where its ground is
    var inv = spinM.inverse();
    var o = inv.transformPoint(new DOMPoint(0, 0, 0, 0));
    var kl = inv.transformPoint(new DOMPoint(OVER[0], OVER[1], OVER[2], 0));
    var Lp = unit(kl.x - o.x, kl.y - o.y, kl.z - o.z);

    var models = cards.map(function (c, i) {
      var m = M(transforms[i]);
      return m.rotateAxisAngle(0, 1, 0, c.sway).translate(c.nudge[0] * (1 - e), c.nudge[1] * (1 - e)).rotateAxisAngle(0, 0, 1, c.jitter * (1 - e)).rotateAxisAngle(1, 0, 0, c.sway * 0.08).scale(grown, grown, grown);
    });
    var zs = models.map(function (m) { return spinM.multiply(m).transformPoint(new DOMPoint(0, 0, 0)).z; });
    var zFront = Math.max.apply(null, zs.filter(function (z, i) { return alphas[i] > 0.004; }).concat([-1e9]));
    var depth = [zFront, Math.max(1, 2 * R)];

    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.clearColor(0, 0, 0, 0);
    gl.clearDepth(1);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.enable(gl.DEPTH_TEST);
    gl.depthFunc(gl.LEQUAL);
    gl.depthMask(true);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);   // premultiplied: a card going out of sight fades
    gl.disable(gl.CULL_FACE);

    // the cards
    var u = cardProg.u;
    gl.useProgram(cardProg.p);
    gl.uniformMatrix4fv(u.uProj, false, proj);
    gl.uniform1f(u.uThick, THICK);
    gl.uniform1f(u.uHalfW, HW);
    gl.uniform2f(u.uHalf, HW, HH);
    gl.uniform4fv(u.uPrint, PRINT);
    gl.uniform3f(u.uEye, origin[0], origin[1], d);
    gl.uniform2fv(u.uDepth, depth);
    Object.keys(LIGHTS).forEach(function (name) { if (u[name]) gl.uniform3fv(u[name], LIGHTS[name]); });
    gl.uniform1i(u.uFront, 0);
    gl.uniform1i(u.uBack, 1);
    gl.bindVertexArray(vao);
    var order = cards.map(function (c, i) { return i; }).filter(function (i) { return alphas[i] > 0.004; });
    order.sort(function (x, y) { return zs[x] - zs[y]; });   // far to near, so a fading card shows what is behind it
    order.forEach(function (i) {
      var c = cards[i];
      gl.uniform1f(u.uAlpha, alphas[i]);
      gl.uniformMatrix4fv(u.uModel, false, spinM.multiply(models[i]).toFloat32Array());
      gl.uniform1f(u.uBow, c.bow * (0.25 + 0.75 * e));   // a stack presses the cards flat
      gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, c.front);
      gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, c.back);
      gl.drawElements(gl.TRIANGLES, count, gl.UNSIGNED_SHORT, 0);
    });
    gl.bindVertexArray(null);

    // their shadows on the ground under the ring, behind whatever card stands in front of them
    var su = shadowProg.u;
    gl.useProgram(shadowProg.p);
    gl.depthMask(false);
    gl.enable(gl.BLEND);
    gl.blendEquation(gl.MAX);   // one light: where shadows overlap, the ground is no darker than the darkest
    gl.uniformMatrix4fv(su.uProj, false, proj);
    gl.uniformMatrix4fv(su.uSpin, false, spinA);
    gl.uniform2fv(su.uDepth, depth);
    var ground = (HH + GAP) * s * grown;
    gl.uniform1f(su.uGround, ground);

    gl.bindVertexArray(empty);
    var down = Math.max(0.2, -Lp[1]);   // the key is above: y up is negative
    cards.forEach(function (c, i) {
      if (alphas[i] <= 0.004) return;
      gl.uniform1f(su.uStrength, alphas[i]);
      var m = models[i];
      var pts = [[-HW, HH], [HW, HH], [HW, -HH], [-HW, -HH]].map(function (p) {
        var q = m.transformPoint(new DOMPoint(p[0], p[1], 0));
        var t = (ground - q.y) / down;   // away from the light, down to the ground
        return [q.x - Lp[0] * t, q.z - Lp[2] * t, ground - q.y];
      });
      var lift = [(pts[0][2] + pts[1][2]) / 2, (pts[2][2] + pts[3][2]) / 2];
      var pad = 6 + lift[1] * 0.5;
      var xs = pts.map(function (p) { return p[0]; }), zz = pts.map(function (p) { return p[1]; });
      gl.uniform4f(su.uBox, Math.min.apply(null, xs) - pad, Math.min.apply(null, zz) - pad, Math.max.apply(null, xs) + pad, Math.max.apply(null, zz) + pad);
      gl.uniform2fv(su.uP, [pts[0][0], pts[0][1], pts[1][0], pts[1][1], pts[2][0], pts[2][1], pts[3][0], pts[3][1]]);
      gl.uniform2f(su.uLift, lift[0], lift[1]);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    });
    gl.bindVertexArray(null);
    gl.blendEquation(gl.FUNC_ADD);
    gl.depthMask(true);
    if (!ready) {
      ready = true;
      ring.classList.add("gl");
      ring.dispatchEvent(new window.CustomEvent("paper"));   // archive.js makes room under the ring for the shadows
    }
  }

  // ------------------------------------------------------------ start: the pictures first, then the canvas takes over
  canvas.addEventListener("webglcontextlost", function (event) {
    event.preventDefault();
    lost = true;
    ring.classList.remove("gl");
    ring.dispatchEvent(new window.CustomEvent("paper"));
  });
  Promise.all(cards.map(function (card) { return picture(card.pic).then(function (img) { drawFront(card, img); }); }))
    .then(function () { return fontsFor(); })
    .then(function () { return backs(); })
    .then(function () {
      if (lost) return;
      ring.insertBefore(canvas, ring.firstChild);
      fit();
      if (window.ResizeObserver) new ResizeObserver(function () { fit(); wake(); }).observe(ring);
      if ("IntersectionObserver" in window) {
        new IntersectionObserver(function (entries) { visible = entries[0].isIntersecting; wake(); }, { rootMargin: "120px" }).observe(ring);
      }
      document.addEventListener("visibilitychange", wake);
      // archive.js turns and opens the ring through styles and classes; hover and the chosen card move by transition
      new window.MutationObserver(wake).observe(ring, { attributes: true, subtree: true, attributeFilter: ["style", "class"] });
      ring.addEventListener("transitionrun", function () { sliding++; wake(); });
      ring.addEventListener("transitionend", function () { sliding = Math.max(0, sliding - 1); });
      ring.addEventListener("transitioncancel", function () { sliding = Math.max(0, sliding - 1); });
      document.addEventListener("langchange", function () { fontsFor().then(backs); });
      if (document.fonts && document.fonts.addEventListener) document.fonts.addEventListener("loadingdone", function () { backs(); });
      wake();
    })
    .catch(function (error) { if (force) window.console.warn(error); });   // a picture did not load: the page's own cards stay
})();
