// The graphics card stress test. It draws a heavy moving picture, making it heavier until the card is flat out, and
// every two seconds has the card do a sum whose answer is known, to catch a card that makes mistakes when hot.
const VS = `#version 300 es
void main(){ vec2 p = vec2((gl_VertexID<<1)&2, gl_VertexID&2); gl_Position = vec4(p*2.-1.,0,1); }`
const HEAVY = `#version 300 es
precision highp float; uniform vec2 size; uniform float t; uniform int steps; out vec4 o;
void main(){
  vec2 p=(gl_FragCoord.xy*2.-size)/size.y; vec3 c=vec3(0); vec2 z=p*1.3; float a=t*.15;
  mat2 r=mat2(cos(a),-sin(a),sin(a),cos(a));
  for(int i=0;i<steps;i++){
    z=abs(z)/clamp(dot(z,z),.12,4.)-vec2(.72+.06*sin(t*.2),.48); z*=r;
    float d=exp(-3.*abs(length(z)-.6)); c+=d*(.5+.5*cos(vec3(0,.7,1.6)+float(i%24)*.35+t*.4));
  }
  c/=float(steps); o=vec4(pow(c*2.4,vec3(1.4))*vec3(1.25,1.,.7),1);
}`
const SUM = `#version 300 es
precision highp float; precision highp int; uniform int seed; out vec4 o;
void main(){
  uint h=uint(gl_FragCoord.x)+uint(gl_FragCoord.y)*64u+uint(seed);
  for(int i=0;i<500;i++){ h^=h<<13; h^=h>>17; h^=h<<5; h=h*1664525u+1013904223u; }
  o=vec4(float(h&255u),float((h>>8)&255u),float((h>>16)&255u),float(h>>24))/255.;
}`

function answer(seed) { // the same sum, done by the processor
  const out = new Uint32Array(64 * 64)
  for (let j = 0; j < out.length; j++) {
    let h = (j + seed) | 0
    for (let i = 0; i < 500; i++) { h ^= h << 13; h ^= h >>> 17; h ^= h << 5; h = (Math.imul(h, 1664525) + 1013904223) | 0 }
    out[j] = h
  }
  return out
}

// "ANGLE (NVIDIA, NVIDIA GeForce RTX 3060 (0x2504) Direct3D11 vs_5_0 ps_5_0, D3D11)" → "NVIDIA GeForce RTX 3060"
export function cardName(raw) {
  const m = /^ANGLE \((.*)\)$/.exec(raw || '')
  return (m ? m[1].split(', ')[1] || m[1] : raw || '').replace(/ \(0x[0-9A-F]+\)/i, '').replace(/ (Direct3D|OpenGL|vs_).*$/, '').replace(/\((R|TM)\)/g, '').trim()
}

// Starts it on a canvas. onTick gets {rate, bad, fps}; onLost runs if the card or its driver crashes.
export function startGpu(canvas, onTick, onLost) {
  const gl = canvas.getContext('webgl2', { powerPreference: 'high-performance', antialias: false })
  if (!gl) return { error: 'The graphics test wouldn’t start. The graphics driver may be missing.' }
  const info = gl.getExtension('WEBGL_debug_renderer_info')
  const raw = info ? gl.getParameter(info.UNMASKED_RENDERER_WEBGL) : ''
  const program = (fs) => {
    const p = gl.createProgram()
    for (const [type, src] of [[gl.VERTEX_SHADER, VS], [gl.FRAGMENT_SHADER, fs]]) { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); gl.attachShader(p, s) }
    gl.linkProgram(p)
    if (!gl.getProgramParameter(p, gl.LINK_STATUS) && !gl.isContextLost()) throw new Error(gl.getProgramInfoLog(p) || 'shader')
    return p
  }
  let heavy, sums
  try { heavy = program(HEAVY); sums = program(SUM) } catch (e) { return { error: 'The graphics test wouldn’t start: ' + e.message } }
  const at = (p, n) => gl.getUniformLocation(p, n)
  const u = { size: at(heavy, 'size'), t: at(heavy, 't'), steps: at(heavy, 'steps'), seed: at(sums, 'seed') }
  const tex = gl.createTexture(), fb = gl.createFramebuffer()
  gl.bindTexture(gl.TEXTURE_2D, tex); gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA8, 64, 64)
  gl.bindFramebuffer(gl.FRAMEBUFFER, fb); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0)

  const one = new Uint8Array(4), got = new Uint8Array(64 * 64 * 4), began = performance.now()
  let stopped = false, work = 24, bad = 0, seed = 1, timer
  let tickAt = began, sumAt = 0, done = 0, spent = 0, frames = 0
  const lost = (e) => { e.preventDefault(); if (!stopped) { stop(); onLost() } }
  canvas.addEventListener('webglcontextlost', lost)

  const check = () => {
    gl.bindFramebuffer(gl.FRAMEBUFFER, fb); gl.viewport(0, 0, 64, 64); gl.useProgram(sums); gl.uniform1i(u.seed, seed)
    gl.drawArrays(gl.TRIANGLES, 0, 3); gl.readPixels(0, 0, 64, 64, gl.RGBA, gl.UNSIGNED_BYTE, got)
    if (gl.isContextLost()) return
    const want = new Uint8Array(answer(seed).buffer)
    if (got.some((v, i) => v !== want[i])) bad++
    seed += 4099
  }
  const frame = () => {
    if (stopped) return
    const start = performance.now()
    // Several short draws, never one long one: Windows resets a card that's busy for two seconds on a single draw.
    const draws = Math.ceil(work / 192), steps = Math.max(1, Math.round(work / draws))
    gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, canvas.width, canvas.height); gl.useProgram(heavy)
    gl.uniform2f(u.size, canvas.width, canvas.height); gl.uniform1i(u.steps, steps)
    for (let i = 0; i < draws; i++) { gl.uniform1f(u.t, (start - began) / 1000 + i * 1e-4); gl.drawArrays(gl.TRIANGLES, 0, 3) }
    gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, one) // waits for the card to finish
    const now = performance.now(), ms = Math.max(0.5, now - start)
    done += draws * steps; spent += ms; frames++
    work = Math.min(40000, Math.max(4, work * Math.min(1.5, Math.max(0.5, 40 / ms))))
    if (now - sumAt > 2000) { sumAt = now; check() }
    if (now - tickAt >= 1000 && !stopped) { onTick({ rate: done / spent, bad, fps: Math.round(frames * 1000 / (now - tickAt)) }); done = spent = frames = 0; tickAt = now }
    timer = setTimeout(frame, 0)
  }
  const stop = () => { stopped = true; clearTimeout(timer) }
  timer = setTimeout(frame, 0)
  return { name: cardName(raw), software: /SwiftShader|Basic Render|llvmpipe|Software/i.test(raw), stop }
}
