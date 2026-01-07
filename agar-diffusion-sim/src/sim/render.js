import { lerp } from './model.js'

function dpr() {
  return Math.max(1, Math.floor(window.devicePixelRatio || 1))
}

function resizeCanvasToCSS(canvas) {
  const ratio = dpr()
  const rect = canvas.getBoundingClientRect()
  const w = Math.max(1, Math.floor(rect.width * ratio))
  const h = Math.max(1, Math.floor(rect.height * ratio))
  if (canvas.width !== w || canvas.height !== h) {
    canvas.width = w
    canvas.height = h
    return true
  }
  return false
}

function hexToRgb(hex) {
  const h = hex.replace('#', '')
  const n = parseInt(h, 16)
  return {
    r: (n >> 16) & 255,
    g: (n >> 8) & 255,
    b: n & 255,
  }
}

function mixRgb(a, b, t) {
  return {
    r: Math.round(lerp(a.r, b.r, t)),
    g: Math.round(lerp(a.g, b.g, t)),
    b: Math.round(lerp(a.b, b.b, t)),
  }
}

function rgbToCss({ r, g, b }, alpha = 1) {
  return `rgba(${r}, ${g}, ${b}, ${alpha})`
}

export class CubeRenderer {
  /**
   * @param {HTMLCanvasElement} canvas
   */
  constructor(canvas) {
    this.canvas = canvas
    this.ctx = canvas.getContext('2d')

    this.colors = {
      pink: hexToRgb('#ff4da6'),
      clear: hexToRgb('#eaeaea'),
      edge: hexToRgb('#000000'),
    }

    this._img = null
    this._imgSize = 0

    this._offscreen = document.createElement('canvas')
    this._offscreenCtx = this._offscreen.getContext('2d')
  }

  ensureSize() {
    resizeCanvasToCSS(this.canvas)
  }

  /**
   * Render a pseudo-3D cube with a 2D cross-section on its front face.
   *
   * @param {Float32Array} c acid concentration field
   * @param {object} opts
   * @param {number} opts.n grid resolution
   * @param {number} opts.threshold 0..1
   * @param {number} opts.edgeMm cube edge length
   * @param {number} [opts.scale=1] relative scale (0..1)
   */
  draw(c, { n, threshold, edgeMm, scale = 1 }) {
    const ctx = this.ctx
    const w = this.canvas.width
    const h = this.canvas.height

    ctx.clearRect(0, 0, w, h)

    // Layout
    const pad = Math.floor(w * 0.04)
    const baseSize = Math.min(w - pad * 2, h - pad * 2)
    const cubeSize = Math.max(1, Math.floor(baseSize * Math.max(0.05, Math.min(1, scale))))
    const faceSize = Math.floor(cubeSize * 0.72)
    const depth = Math.floor(faceSize * 0.28)

    const faceX = Math.floor((w - faceSize - depth) / 2)
    const faceY = Math.floor((h - faceSize - depth) / 2)

    // Faces (simple shading)
    ctx.fillStyle = 'rgba(255,255,255,0.06)'
    ctx.beginPath()
    ctx.moveTo(faceX + faceSize, faceY)
    ctx.lineTo(faceX + faceSize + depth, faceY + depth)
    ctx.lineTo(faceX + faceSize + depth, faceY + faceSize + depth)
    ctx.lineTo(faceX + faceSize, faceY + faceSize)
    ctx.closePath()
    ctx.fill()

    ctx.fillStyle = 'rgba(255,255,255,0.035)'
    ctx.beginPath()
    ctx.moveTo(faceX, faceY)
    ctx.lineTo(faceX + depth, faceY + depth)
    ctx.lineTo(faceX + faceSize + depth, faceY + depth)
    ctx.lineTo(faceX + faceSize, faceY)
    ctx.closePath()
    ctx.fill()

    // Front face image (cross-section)
    this._drawFieldOnFace(c, { n, threshold, x: faceX, y: faceY, size: faceSize })

    // Outline
    ctx.strokeStyle = 'rgba(255,255,255,0.22)'
    ctx.lineWidth = Math.max(1, Math.floor((window.devicePixelRatio || 1)))

    // Front square
    ctx.strokeRect(faceX, faceY, faceSize, faceSize)

    // Top
    ctx.beginPath()
    ctx.moveTo(faceX, faceY)
    ctx.lineTo(faceX + depth, faceY + depth)
    ctx.lineTo(faceX + faceSize + depth, faceY + depth)
    ctx.lineTo(faceX + faceSize, faceY)
    ctx.closePath()
    ctx.stroke()

    // Right
    ctx.beginPath()
    ctx.moveTo(faceX + faceSize, faceY)
    ctx.lineTo(faceX + faceSize + depth, faceY + depth)
    ctx.lineTo(faceX + faceSize + depth, faceY + faceSize + depth)
    ctx.lineTo(faceX + faceSize, faceY + faceSize)
    ctx.closePath()
    ctx.stroke()

    // Dimension label
    ctx.fillStyle = 'rgba(255,255,255,0.85)'
    ctx.font = `${Math.max(12, Math.floor(faceSize * 0.05))}px system-ui, -apple-system, Segoe UI, Roboto, Helvetica, Arial`;
    ctx.fillText(`Edge: ${edgeMm} mm`, pad, Math.floor(h - pad * 0.6))
  }

  _ensureImage(n) {
    if (this._img && this._imgSize === n) return
    const ctx = this.ctx
    this._img = ctx.createImageData(n, n)
    this._imgSize = n

    this._offscreen.width = n
    this._offscreen.height = n
  }

  _drawFieldOnFace(c, { n, threshold, x, y, size }) {
    const ctx = this.ctx
    this._ensureImage(n)

    const img = this._img
    const data = img.data

    // Color mapping:
    // - c >= threshold => clear
    // - c < threshold => pink
    // Use a slight gradient near threshold for smoother front.
    const pink = this.colors.pink
    const clear = this.colors.clear

    for (let i = 0; i < n * n; i++) {
      const value = c[i]
      const t = value <= threshold ? 0 : 1
      const m = mixRgb(pink, clear, t)
      const off = i * 4
      data[off] = m.r
      data[off + 1] = m.g
      data[off + 2] = m.b
      data[off + 3] = 255
    }

    // Draw the field scaled up (use cached offscreen canvas)
    this._offscreenCtx.putImageData(img, 0, 0)

    ctx.imageSmoothingEnabled = false
    ctx.drawImage(this._offscreen, x, y, size, size)
    ctx.imageSmoothingEnabled = true
  }
}
