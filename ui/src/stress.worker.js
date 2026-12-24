// The stress test's workers. 'cpu' does the same sum over and over and checks the answer never changes. 'mem' fills
// a block of memory with a pattern and reads it back. Each runs until the screen stops it.
function sum() {
  let x = 2463534242, f = 1
  for (let i = 0; i < 3e6; i++) {
    x ^= x << 13; x ^= x >>> 17; x ^= x << 5
    f = f * 1.0000001 + Math.sqrt((x >>> 0) % 1000)
    if (f > 1e9) f -= 1e9
  }
  return (x >>> 0) + ':' + f
}

function cpu() {
  const right = sum()
  let n = 0, bad = 0, last = performance.now()
  for (;;) {
    if (sum() !== right) bad++
    n++
    const now = performance.now()
    if (now - last > 250) { postMessage({ n, bad }); n = 0; last = now }
  }
}

function mem(bytes) {
  const SIZE = 64 * 1024 * 1024, blocks = []
  try { while (blocks.length * SIZE < bytes) blocks.push(new Uint32Array(SIZE / 4)) } catch { /* use what we got */ }
  let bad = 0, checked = 0
  for (let pass = 1; ; pass++) {
    const k = Math.imul(pass, 0x9E3779B1)
    blocks.forEach((b, j) => { for (let i = 0; i < b.length; i++) b[i] = Math.imul(i + j, 0x85EBCA6B) ^ k })
    blocks.forEach((b, j) => {
      for (let i = 0; i < b.length; i++) if (b[i] !== ((Math.imul(i + j, 0x85EBCA6B) ^ k) >>> 0)) bad++
      checked = Math.max(checked, pass > 1 ? blocks.length : j + 1)
      postMessage({ mb: checked * 64, bad })
    })
  }
}

onmessage = (e) => (e.data.type === 'cpu' ? cpu() : mem(e.data.bytes))
