export function clamp01(x) {
  if (x < 0) return 0
  if (x > 1) return 1
  return x
}

export function lerp(a, b, t) {
  return a + (b - a) * t
}

export function mmToMeters(mm) {
  return mm / 1000
}

export function secondsToMinutes(s) {
  return s / 60
}

/**
 * Simple 2D diffusion model on a square grid representing a cross-section through the cube.
 *
 * State:
 * - c[i] is the (dimensionless) acid concentration 0..1 at cell i
 * Boundary:
 * - edges are pinned to 1 (constant acid bath)
 * Update:
 * - explicit finite difference approximation of diffusion equation
 *
 * Notes:
 * - This is intentionally simplified for teaching SA:V effects.
 */
export class Diffusion2D {
  /**
   * @param {object} opts
   * @param {number} opts.n Grid resolution (cells per edge)
   */
  constructor({ n }) {
    this.n = n
    this.c = new Float32Array(n * n)
    this.next = new Float32Array(n * n)
  }

  reset() {
    this.c.fill(0)
    this.next.fill(0)
    this._applyBoundary(this.c)
  }

  /**
   * @param {Float32Array} arr
   */
  _applyBoundary(arr) {
    const n = this.n
    for (let x = 0; x < n; x++) {
      arr[x] = 1
      arr[(n - 1) * n + x] = 1
    }
    for (let y = 0; y < n; y++) {
      arr[y * n] = 1
      arr[y * n + (n - 1)] = 1
    }
  }

  /**
   * @param {object} opts
   * @param {number} opts.edgeMm Cube edge length (mm)
   * @param {number} opts.Dmm2PerMin Diffusivity (mm^2/min)
   * @param {number} opts.dtSec Time step (seconds)
   */
  step({ edgeMm, Dmm2PerMin, dtSec }) {
    const n = this.n
    const dtMin = secondsToMinutes(dtSec)
    const dxMm = edgeMm / n

    // Stability heuristic for explicit scheme in 2D: r = D*dt/dx^2 <= ~0.25
    // Instead of clamping r (which changes the effective physics), we sub-step.
    const rRaw = (Dmm2PerMin * dtMin) / (dxMm * dxMm)
    const rLimit = 0.24
    const substeps = Math.max(1, Math.ceil(rRaw / rLimit))
    const r = rRaw / substeps

    for (let s = 0; s < substeps; s++) {
      const c = this.c
      const next = this.next

      // interior update
      for (let y = 1; y < n - 1; y++) {
        const row = y * n
        for (let x = 1; x < n - 1; x++) {
          const i = row + x
          const lap = c[i - 1] + c[i + 1] + c[i - n] + c[i + n] - 4 * c[i]
          next[i] = clamp01(c[i] + r * lap)
        }
      }

      // boundaries pinned
      this._applyBoundary(next)

      // swap
      this.c = next
      this.next = c
    }

    return { rUsed: r, rRaw, substeps }
  }

  /**
   * Fraction of cross-section that remains pink (below threshold)
   * @param {number} threshold 0..1
   */
  pinkFraction(threshold) {
    const n = this.n
    const total = n * n
    let pink = 0
    for (let i = 0; i < total; i++) {
      if (this.c[i] <= threshold) pink++
    }
    return pink / total
  }
}
