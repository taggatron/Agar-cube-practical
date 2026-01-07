import Chart from 'chart.js/auto'
import { Diffusion2D } from './model.js'
import { CubeRenderer } from './render.js'

function nowMs() {
  return performance.now()
}

function fmtPct(x) {
  return `${(x * 100).toFixed(1)}%`
}

function clamp(x, lo, hi) {
  return Math.max(lo, Math.min(hi, x))
}

function parseNumber(el, fallback) {
  const v = Number(el.value)
  return Number.isFinite(v) ? v : fallback
}

export class AgarCubeSim {
  /**
   * @param {object} opts
   * @param {HTMLCanvasElement[]} opts.cubeCanvases
   * @param {HTMLCanvasElement} opts.chartVolume
   * @param {HTMLCanvasElement} opts.chartCompare
   * @param {Record<string, HTMLElement>} opts.els
   */
  constructor({ cubeCanvases, chartVolume, chartCompare, els }) {
    this.cubeCanvases = cubeCanvases
    this.chartVolumeCanvas = chartVolume
    this.chartCompareCanvas = chartCompare
    this.els = els

    this.renderers = cubeCanvases.map((c) => new CubeRenderer(c))

    this.models = []
    this.tMin = 0
    this.isRunning = false
    this._raf = null
    this._lastFrameMs = 0
    this._accumSec = 0

    this._chartVolume = null
    this._chartCompare = null

    this._seriesT = []
    this._seriesPinkA = []
    this._seriesPinkB = []
    this._seriesPinkC = []

    this._compareCurves = new Map() // key -> {t:[], pink:[]}
  }

  init() {
    this._wireControls()
    this._rebuildModel()
    this._buildCharts()
    this._renderOnce()
    return this
  }

  _wireControls() {
    const els = this.els

    if (els.playPause) {
      els.playPause.addEventListener('click', () => {
        if (this.isRunning) {
          this.pause()
        } else {
          this.play()
        }
      })
    }

    if (els.reset) {
      els.reset.addEventListener('click', () => this.reset())
    }

    const rebuildOnChange = ['cubeSizeA', 'cubeSizeB', 'cubeSizeC', 'resolution']
    for (const key of rebuildOnChange) {
      els[key].addEventListener('change', () => {
        this.reset()
      })
    }

    const rerenderOnInput = ['diffusivity', 'dt', 'speed', 'threshold']
    for (const key of rerenderOnInput) {
      els[key].addEventListener('input', () => {
        this._renderOnce()
      })
    }

    window.addEventListener('resize', () => {
      this._renderOnce()
    })
  }

  _readParams() {
    const els = this.els
    const edgeMmA = parseNumber(els.cubeSizeA, 5)
    const edgeMmB = parseNumber(els.cubeSizeB, 10)
    const edgeMmC = parseNumber(els.cubeSizeC, 15)
    const Dmm2PerMin = parseNumber(els.diffusivity, 2.5)
    const dtSec = parseNumber(els.dt, 0.2)
    const speed = parseNumber(els.speed, 1)
    const threshold = parseNumber(els.threshold, 0.5)
    const n = clamp(Math.round(parseNumber(els.resolution, 60)), 20, 160)

    return {
      edgesMm: [edgeMmA, edgeMmB, edgeMmC],
      Dmm2PerMin: Math.max(0.001, Dmm2PerMin),
      dtSec: clamp(dtSec, 0.02, 5),
      speed: clamp(speed, 0.1, 12),
      threshold: clamp(threshold, 0, 0.99),
      n,
    }
  }

  _rebuildModel() {
    const { n } = this._readParams()
    this.models = [new Diffusion2D({ n }), new Diffusion2D({ n }), new Diffusion2D({ n })]
    for (const m of this.models) m.reset()
  }

  _buildCharts() {
    this._destroyCharts()

    this._chartVolume = new Chart(this.chartVolumeCanvas, {
      type: 'line',
      data: {
        labels: [],
        datasets: [
          {
            label: 'Cube A: pink fraction',
            data: [],
            borderWidth: 2,
            pointRadius: 0,
            tension: 0.2,
          },
          {
            label: 'Cube B: pink fraction',
            data: [],
            borderWidth: 2,
            pointRadius: 0,
            tension: 0.2,
          },
          {
            label: 'Cube C: pink fraction',
            data: [],
            borderWidth: 2,
            pointRadius: 0,
            tension: 0.2,
          },
        ],
      },
      options: {
        responsive: true,
        animation: false,
        scales: {
          x: { title: { display: true, text: 'Time (min)' } },
          y: { title: { display: true, text: 'Pink fraction' }, min: 0, max: 1 },
        },
        plugins: {
          legend: { display: true },
        },
      },
    })

    this._chartCompare = new Chart(this.chartCompareCanvas, {
      type: 'line',
      data: {
        datasets: [],
      },
      options: {
        responsive: true,
        animation: false,
        scales: {
          x: { type: 'linear', title: { display: true, text: 'Time (min)' } },
          y: { title: { display: true, text: 'Pink fraction' }, min: 0, max: 1 },
        },
        plugins: {
          legend: { display: true },
        },
      },
    })

    this._recomputeCompareCurves()
  }

  _destroyCharts() {
    if (this._chartVolume) this._chartVolume.destroy()
    if (this._chartCompare) this._chartCompare.destroy()
    this._chartVolume = null
    this._chartCompare = null
  }

  reset() {
    this.pause()
    this.tMin = 0

    this._rebuildModel()

    this._seriesT = []
    this._seriesPinkA = []
    this._seriesPinkB = []
    this._seriesPinkC = []

    this._recomputeCompareCurves()
    this._renderOnce(true)

    return this
  }

  play() {
    if (this.isRunning) return
    this.isRunning = true
    if (this.els.playPause) this.els.playPause.textContent = 'Pause'

    this._lastFrameMs = nowMs()
    this._accumSec = 0

    const tick = () => {
      this._raf = requestAnimationFrame(tick)
      this._frame()
    }

    this._raf = requestAnimationFrame(tick)
  }

  pause() {
    if (!this.isRunning) return
    this.isRunning = false
    if (this.els.playPause) this.els.playPause.textContent = 'Play'
    if (this._raf) cancelAnimationFrame(this._raf)
    this._raf = null
  }

  _frame() {
    const params = this._readParams()
    const frameMs = nowMs()
    const dtFrameSec = (frameMs - this._lastFrameMs) / 1000
    this._lastFrameMs = frameMs

    // Allow pausing / tab switching without huge jumps
    const cappedFrame = clamp(dtFrameSec, 0, 0.2)

    this._accumSec += cappedFrame * params.speed

    // step the PDE with fixed dt
    let didStep = false
    let lastStability = null
    while (this._accumSec >= params.dtSec) {
      // Step each cube with its own edge length but shared diffusion params.
      for (let i = 0; i < 3; i++) {
        lastStability = this.models[i].step({
          edgeMm: params.edgesMm[i],
          Dmm2PerMin: params.Dmm2PerMin,
          dtSec: params.dtSec,
        })
      }
      this._accumSec -= params.dtSec
      this.tMin += params.dtSec / 60
      didStep = true

      // stop if fully clear
      const allClear = this.models.every((m) => m.pinkFraction(params.threshold) <= 0.001)
      if (allClear) {
        this.pause()
        break
      }

      // Avoid runaway loops if dtSec is tiny
      if (this._accumSec > 5) this._accumSec = 0
    }

    this._renderOnce(false, { didStep, lastStability })
  }

  _renderOnce(forceSeries = false, extra = {}) {
    const params = this._readParams()

    const pinks = this.models.map((m) => m.pinkFraction(params.threshold))

    const maxEdge = Math.max(...params.edgesMm)

    for (let i = 0; i < 3; i++) {
      const r = this.renderers[i]
      r.ensureSize()
      r.draw(this.models[i].c, {
        n: this.models[i].n,
        threshold: params.threshold,
        edgeMm: params.edgesMm[i],
        scale: maxEdge > 0 ? params.edgesMm[i] / maxEdge : 1,
      })
    }

    const shouldSample = forceSeries || extra.didStep
    if (shouldSample) {
      // Sample frequently enough to show differences for small cubes.
      // Cap history length rather than sampling too sparsely.
      const minSampleMin = Math.max(params.dtSec / 60, 0.001)
      const lastT = this._seriesT.length ? this._seriesT[this._seriesT.length - 1] : -Infinity
      if (this.tMin - lastT >= minSampleMin || this._seriesT.length === 0) {
        this._seriesT.push(Number(this.tMin.toFixed(3)))
        this._seriesPinkA.push(pinks[0])
        this._seriesPinkB.push(pinks[1])
        this._seriesPinkC.push(pinks[2])

        const maxPoints = 2000
        if (this._seriesT.length > maxPoints) {
          this._seriesT.shift()
          this._seriesPinkA.shift()
          this._seriesPinkB.shift()
          this._seriesPinkC.shift()
        }

        if (this._chartVolume) {
          this._chartVolume.data.labels = this._seriesT
          this._chartVolume.data.datasets[0].data = this._seriesPinkA
          this._chartVolume.data.datasets[1].data = this._seriesPinkB
          this._chartVolume.data.datasets[2].data = this._seriesPinkC
          this._chartVolume.update('none')
        }
      }
    }

    this._updateStats({ params, pinks, stability: extra.lastStability })
  }

  _updateStats({ params, pinks, stability }) {
    const statsForEdge = (edgeMm, pink) => {
      const sa = 6 * edgeMm * edgeMm
      const vol = edgeMm * edgeMm * edgeMm
      const saToV = sa / vol
      return { edgeMm, pink, sa, vol, saToV }
    }

    const a = statsForEdge(params.edgesMm[0], pinks[0])
    const b = statsForEdge(params.edgesMm[1], pinks[1])
    const c = statsForEdge(params.edgesMm[2], pinks[2])

    const stabilityText = stability
      ? ` (substeps=${stability.substeps}; r=${stability.rUsed.toFixed(3)}; raw=${stability.rRaw.toFixed(3)})`
      : ''

    this.els.stats.innerHTML = `
      <div><strong>Time:</strong> ${this.tMin.toFixed(2)} min</div>
      <div><strong>Cube A (${a.edgeMm} mm):</strong> pink ${fmtPct(a.pink)} · SA:V ${a.saToV.toFixed(4)} mm⁻¹</div>
      <div><strong>Cube B (${b.edgeMm} mm):</strong> pink ${fmtPct(b.pink)} · SA:V ${b.saToV.toFixed(4)} mm⁻¹</div>
      <div><strong>Cube C (${c.edgeMm} mm):</strong> pink ${fmtPct(c.pink)} · SA:V ${c.saToV.toFixed(4)} mm⁻¹</div>
      <div><strong>Stability:</strong> explicit diffusion${stabilityText}</div>
    `
  }

  _recomputeCompareCurves() {
    if (!this._chartCompare) return

    const params = this._readParams()
    const sizes = params.edgesMm

    // Build 4 curves by running the same model settings with different edge lengths.
    // Keep resolution proportional so each has similar cell size.
    const curves = []
    for (const edgeMm of sizes) {
      // Scale resolution relative to the middle cube so dx stays similar.
      const base = params.edgesMm[1] || params.edgesMm[0]
      const n = clamp(Math.round((params.n * edgeMm) / base), 20, 140)
      const model = new Diffusion2D({ n })
      model.reset()

      const t = []
      const pink = []

      const dtSec = params.dtSec
      const maxMin = 60 // cap for UI

      let tMin = 0
      for (let steps = 0; steps < 20000; steps++) {
        if (tMin > maxMin) break
        const p = model.pinkFraction(params.threshold)
        if (steps % 8 === 0) {
          t.push(Number(tMin.toFixed(3)))
          pink.push(p)
        }
        if (p <= 0.001) break
        model.step({ edgeMm, Dmm2PerMin: params.Dmm2PerMin, dtSec })
        tMin += dtSec / 60
      }

      // Ensure the curve ends at (t, p) even if the last step wasn't sampled.
      const pEnd = model.pinkFraction(params.threshold)
      const tEnd = Number(tMin.toFixed(3))
      const tLast = t.length ? t[t.length - 1] : null
      if (tLast === null || tEnd > tLast) {
        t.push(tEnd)
        pink.push(pEnd)
      } else {
        // If we sampled at the same time, overwrite final value.
        pink[pink.length - 1] = pEnd
      }

      curves.push({ edgeMm, t, pink })
    }

    this._chartCompare.data.datasets = curves.map((c) => ({
      label: `${c.edgeMm} mm cube`,
      data: c.t.map((x, i) => ({ x, y: c.pink[i] })),
      borderWidth: 2,
      pointRadius: 0,
      tension: 0.2,
    }))

    this._chartCompare.update('none')
  }
}
