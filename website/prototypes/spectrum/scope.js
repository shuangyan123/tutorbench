/* Teachometry · the kaleidoscope of issue 2: one the reader really turns.
   Three layers of glass (sheets of streaky glass, millefiori and petals, cut crystal and beads) were
   rendered in Blender (Cycles) without mirrors, by render/chamber.py. Here they lie over each other and
   turn at speeds of their own. The mirrors are held in the shader: every pixel is folded into one wedge
   of 30°, light is bent through the cut pieces the way it was in the render, and the colours multiply.
   So the pattern is never a film: nearly every turn, and every reader's, is one nobody has seen.
   The glass can be clear in a fan that opens from twelve o'clock; the rest is breathed on. */
/* global window, performance, Image */
(function () {
  "use strict";
  var VS = "#version 300 es\nin vec2 a;out vec2 v;void main(){v=a;gl_Position=vec4(a,0.,1.);}";
  var FS = `#version 300 es
precision highp float;
in vec2 v; out vec4 o;
uniform sampler2D tB, tM, tF, bM, bF;
uniform vec4 lB, lM, lF;                    // each layer: cos and sin of its turn, and where the mirrors meet on it
uniform float fan, px, lod; uniform vec2 light;
const float TH = 0.5235987755982988, REACH = .70, RIM = .968;
vec2 at(vec4 l, vec2 q) { return vec2(l.x*q.x - l.y*q.y, l.y*q.x + l.x*q.y) + l.zw; }
vec2 home(vec4 l, vec2 d) { return vec2(l.x*d.x + l.y*d.y, -l.y*d.x + l.x*d.y); }
vec2 uv(vec2 c) { return vec2(c.x, -c.y)*.5 + .5; }
vec3 tint(sampler2D t, vec2 c, float m) { return textureLod(t, uv(c), m).rgb*1.35; }
// where the light came from (signed square root of the offset) and how much light the piece gives itself
vec3 bend(sampler2D t, vec2 c, float m) { vec3 b = textureLod(t, uv(c), m).rgb; vec2 e = b.rg*2. - 1.; e *= step(.012, abs(e)); return vec3(sign(e)*e*e*.25, b.b); }
float hash(vec2 p) { return fract(sin(dot(p, vec2(41.3, 289.1)))*45758.5453); }
vec3 sky(vec2 q) { return mix(vec3(.90, .95, 1.04), vec3(1.07, 1.045, 1.02), smoothstep(-.5, .9, dot(q, light)*1.6 + .35)); }  // a window, not a lamp
// one look down the tube, at a place in the wedge. wide: how much coarser to look through the crystal and
// the petals, where neighbouring rays part so far that single points would only sparkle as noise
vec3 glass(vec2 q, float m, float on, vec2 wide) {
  vec2 cF = at(lF, q); vec3 f = tint(tF, cF, m), eF = bend(bF, cF, max(m - .58, 0.));
  vec2 dF = home(lF, eF.xy)*on; vec3 under = vec3(0.);
  for (int i = 0; i < 3; i++) {             // red, green and blue part a little on the way
    float s = 1. + (float(i) - 1.)*.05;
    vec2 q1 = q + dF*s, cM = at(lM, q1); vec3 t = tint(tM, cM, m + wide.x), eM = bend(bM, cM, max(m + wide.x - .58, 0.));
    vec2 q2 = q1 + home(lM, eM.xy)*on*s;
    under[i] = t[i]*mix(tint(tB, at(lB, q2), m + wide.y)[i]*sky(q2)[i], 1., eM.z*.92);
  }
  return f*mix(under, vec3(1.), eF.z*.7);
}
float apart(vec2 d) { return clamp(log2(length(fwidth(d))/(px*REACH) + .5), 0., 4.5); }
void main() {
  float r = length(v); if (r > 1.) { o = vec4(0.); return; }
  float rim = smoothstep(RIM - px, RIM + px, r), t = clamp((r - RIM)/(1. - RIM), 0., 1.);
  float R = mix(r, RIM - .16*t*t - .02, rim);                    // the rounded edge of the lens looks back in
  float a = atan(v.x, v.y), w = a + TH*.5, k = mod(floor(w/TH), 12.);   // from twelve o'clock, clockwise
  float f = mod(w, 2.*TH); f = min(f, 2.*TH - f);
  vec2 q = R*vec2(cos(f), sin(f))*REACH;
  float seam = min(mod(w, TH), TH - mod(w, TH))*r;
  float edge = (fan*.5 - abs(a))*max(r, .02), clear = fan > 6.27 ? 1. : fan < .001 ? 0. : smoothstep(-px, px, edge);
  vec2 d1 = home(lF, bend(bF, at(lF, q), max(lod - .58, 0.)).xy), d2 = d1 + home(lM, bend(bM, at(lM, q + d1), max(lod - .58, 0.)).xy);
  vec2 wide = vec2(apart(d1), apart(d2)); vec3 c = vec3(0.), g = vec3(0.);
  if (clear > 0.) c = glass(q, lod + rim*1.5, 1., wide)*pow(.985, min(k, 12. - k));   // each mirror keeps a little of the light
  if (clear < 1.) {                         // breath on the glass: the pattern is there, but only as light
    float j = hash(gl_FragCoord.xy)*6.2832, j2 = hash(gl_FragCoord.yx + 7.); vec2 s = vec2(cos(j), sin(j))*sqrt(j2)*.026;
    g = glass(q + s, lod + 4., 0., vec2(0.))*.62 + glass(q - s.yx*.8, lod + 5., 0., vec2(0.))*.38;
    g = mix(vec3(dot(g, vec3(.25, .62, .13))), g, 1.55); g = mix(g, vec3(.93, .965, 1.), .22 + .12*r) + (j2 - .5)*.020;
    g *= 1. + .10*exp(-abs(edge)/.012);     // where the breath ends, its edge takes the light
  }
  c = mix(g, c, clear);
  c = mix(c, vec3(1.), .17*exp(-pow(seam/(px*1.2), 2.))*smoothstep(.02, .12, r)*(1. - rim));
  c *= 1. - .14*pow(smoothstep(.70, RIM, r), 2.)*(1. - rim);
  float lit = dot(v/max(r, .001), normalize(light + 1e-4));
  c = mix(c, c*(.80 + .34*lit) + vec3(.16, .17, .19) + vec3(1.)*.55*pow(max(lit, 0.), 6.)*exp(-pow((t - .42)/.22, 2.)) + vec3(.9, .95, 1.)*.30*pow(max(-lit, 0.), 4.)*exp(-pow((t - .74)/.16, 2.)), rim);
  c = c*(1. + .10*c)/1.10;                  // a little light left in the highlights
  c = mix(vec3(dot(c, vec3(.25, .62, .13))), c, mix(1.10, 1.24, clear));
  c = pow(clamp(c, 0., 1.), vec3(1./2.2)); c = mix(c, c*c*(3. - 2.*c), mix(.25, .62, clear));
  float al = smoothstep(1., 1. - px*1.6, r);
  o = vec4(c*al, al);
}`;
  var FILES = [["tB", 1], ["tM", 1], ["tF", 1], ["bM", 0], ["bF", 0]];   // the name in the shader, and whether it holds colors
  var OFF = .285;                           // how far from the middle of the chamber the mirrors meet

  // opts: files (the pictures, in the order above), ready(scope), failed()
  window.kaleidoscope = function (canvas, opts) {
    var gl = null;
    try { gl = canvas.getContext("webgl2", { alpha: true, antialias: false, premultipliedAlpha: true, preserveDrawingBuffer: true, powerPreference: "high-performance" }); } catch { /* no WebGL here */ }
    // a processor drawing in place of a graphics card would only hold the page up (?k=NUMBER asks for the glass anyway)
    var info = gl && gl.getExtension("WEBGL_debug_renderer_info"), by = gl ? String(gl.getParameter(info ? info.UNMASKED_RENDERER_WEBGL : gl.RENDERER)) : "";
    if (!gl || /SwiftShader|llvmpipe|softpipe|Basic Render/i.test(by) && !/[?&]k=\d/.test(window.location.search)) { opts.failed(); return; }
    var prog, U, size = 1024, textures = [], images = [];
    function shader(type, src) { var s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); return s; }
    function build() {
      prog = gl.createProgram(); gl.attachShader(prog, shader(gl.VERTEX_SHADER, VS)); gl.attachShader(prog, shader(gl.FRAGMENT_SHADER, FS)); gl.linkProgram(prog);
      if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) return false;
      gl.useProgram(prog); gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
      var a = gl.getAttribLocation(prog, "a"); gl.enableVertexAttribArray(a); gl.vertexAttribPointer(a, 2, gl.FLOAT, false, 0, 0);
      U = {}; ["tB", "tM", "tF", "bM", "bF", "lB", "lM", "lF", "fan", "px", "lod", "light"].forEach(function (n) { U[n] = gl.getUniformLocation(prog, n); });
      textures = []; images.forEach(upload); return true;
    }
    function upload(im, i) {
      gl.activeTexture(gl.TEXTURE0 + i); textures[i] = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, textures[i]);
      gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.NONE);
      gl.texImage2D(gl.TEXTURE_2D, 0, FILES[i][1] ? gl.SRGB8_ALPHA8 : gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, im); gl.generateMipmap(gl.TEXTURE_2D);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      gl.uniform1i(U[FILES[i][0]], i);
    }
    if (!build()) { opts.failed(); return; }
    function fr(x) { return x - Math.floor(x); }
    function layer(u, turn, round) { gl.uniform4f(u, Math.cos(turn), Math.sin(turn), OFF * Math.cos(round), OFF * Math.sin(round)); }
    // s.n: the pattern's number, s.turn: how far the tube is turned (radians), s.fan: how wide the clear fan is, s.light: where the window is
    function draw(s, w) {
      w = w || canvas.width; gl.viewport(0, 0, w, w);
      var a = fr(.137 + s.n * .618034), b = fr(.411 + s.n * .7548777), c = fr(.733 + s.n * .5698403), t = s.turn;
      layer(U.lB, a * 6.2832 + t, a * 41 + t * .31); layer(U.lM, b * 6.2832 - t * .62, b * 37 - t * .47); layer(U.lF, c * 6.2832 + t * 1.7, c * 53 + t * .83);
      gl.uniform1f(U.fan, s.fan); gl.uniform1f(U.px, 2 / w); gl.uniform1f(U.lod, Math.max(0, Math.log2(size * .35 / (w / 2)) - .15)); gl.uniform2f(U.light, s.light[0], s.light[1]);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    }
    // of a few throws of the glass, the one with the most light and shade and a little warmth in it
    function best(tries) {
      var W = 72, buf = new Uint8Array(W * W * 4), top = -1, pick = 1;
      for (var i = 0; i < tries; i++) {
        var n = 1 + Math.floor(Math.random() * 999982), sum = 0, sq = 0, warm = 0, count = 0;
        draw({ n: n, turn: 0, fan: 7, light: [-.5, .8] }, W); gl.readPixels(0, 0, W, W, gl.RGBA, gl.UNSIGNED_BYTE, buf);
        for (var k = 0; k < buf.length; k += 4) if (buf[k + 3] > 250) {
          var l = .25 * buf[k] + .62 * buf[k + 1] + .13 * buf[k + 2]; sum += l; sq += l * l; count++;
          if (buf[k] > buf[k + 2] + 14) warm++;
        }
        var mean = sum / count, score = Math.sqrt(sq / count - mean * mean) + 90 * Math.min(.16, warm / count) - .25 * Math.abs(mean - 178);
        if (score > top || top < 0) { top = score; pick = n; }
      }
      return pick;
    }
    // how long one frame of this width takes, in milliseconds: reading a pixel back waits until it is drawn
    function cost(w) {
      var one = new Uint8Array(4), at = 0, i;
      for (i = 0; i < 3; i++) { if (i === 1) at = performance.now(); draw({ n: 7 + i, turn: i, fan: 7, light: [-.5, .8] }, w); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, one); }
      return (performance.now() - at) / 2;
    }
    var left = FILES.length, broken = false;
    FILES.forEach(function (f, i) {
      var im = new Image(); im.decoding = "async";
      im.src = opts.files[i];
      im.decode().then(function () {        // decoded off the page's own thread, then handed to the graphics card
        images[i] = im; upload(im, i); if (i === 0) size = im.naturalWidth;
        if (!--left && !broken) opts.ready({ draw: draw, best: best, cost: cost });
      }).catch(function () { if (!broken) { broken = true; opts.failed(); } });
    });
    canvas.addEventListener("webglcontextlost", function (e) { e.preventDefault(); });
    canvas.addEventListener("webglcontextrestored", function () { if (build() && opts.again) opts.again(); });
  };
})();
