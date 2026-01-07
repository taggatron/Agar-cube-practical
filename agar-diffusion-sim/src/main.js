import './style.css'
import { AgarCubeSim } from './sim/sim.js'

document.querySelector('#app').innerHTML = `
  <div>
    <h1>Agar Cube Diffusion (Phenolphthalein) Simulator</h1>
    <p class="sub">Simulates acid diffusing into a basic agar cube: pink (basic) → clear (neutral/acidic). Explore how surface area : volume affects the time to “go clear”.</p>

    <div class="grid">
      <div class="panel">
        <h2>Controls</h2>

        <div class="row">
          <div>
            <label>
              Cube A edge (mm)
              <select id="cubeSizeA">
                <option value="5" selected>5</option>
                <option value="10">10</option>
                <option value="15">15</option>
                <option value="20">20</option>
              </select>
            </label>
          </div>
          <div>
            <label>
              Cube B edge (mm)
              <select id="cubeSizeB">
                <option value="5">5</option>
                <option value="10" selected>10</option>
                <option value="15">15</option>
                <option value="20">20</option>
              </select>
            </label>
          </div>
        </div>

        <div class="row">
          <div>
            <label>
              Cube C edge (mm)
              <select id="cubeSizeC">
                <option value="5">5</option>
                <option value="10">10</option>
                <option value="15" selected>15</option>
                <option value="20">20</option>
              </select>
            </label>
          </div>
          <div class="hidden">
            <label>
              Diffusion speed (mm²/min)
              <input id="diffusivity" type="number" min="0.05" max="20" step="0.05" value="5" />
            </label>
          </div>
        </div>

        <div class="row hidden">
          <div>
            <label>
              Time step (s)
              <input id="dt" type="number" min="0.05" max="2" step="0.05" value="0.2" />
            </label>
          </div>
          <div>
            <label>
              Animation speed
              <input id="speed" type="range" min="0.25" max="20" step="0.25" value="10" />
            </label>
          </div>
        </div>

        <div class="row hidden">
          <div>
            <label>
              “Clear” threshold (0–1)
              <input id="threshold" type="range" min="0" max="0.95" step="0.01" value="0" />
            </label>
          </div>
          <div>
            <label>
              Resolution (cells per edge)
              <input id="resolution" type="number" min="20" max="120" step="5" value="60" />
            </label>
          </div>
        </div>

        <div class="buttons">
          <button id="playPause" type="button">Play</button>
          <button id="reset" type="button">Reset</button>
        </div>

        <div class="stats" id="stats"></div>

        <div class="footerNote">
          This is a simplified model for teaching: it treats the cube as initially fully pink (basic), with acid concentration at the surface fixed at 1. Over time the acid diffuses inward and any region above the threshold is shown as clear.
        </div>
      </div>

      <div class="sim">
        <div class="viz">
          <div class="canvasWrap">
            <div class="cubeRow">
              <canvas id="cubeCanvasA" width="900" height="520"></canvas>
              <canvas id="cubeCanvasB" width="900" height="520"></canvas>
              <canvas id="cubeCanvasC" width="900" height="520"></canvas>
            </div>
          </div>
          <div class="canvasWrap">
            <canvas id="chartVolume" width="900" height="260"></canvas>
          </div>
          <div class="canvasWrap">
            <canvas id="chartCompare" width="900" height="260"></canvas>
          </div>
        </div>
      </div>
    </div>
  </div>
`

new AgarCubeSim({
  cubeCanvases: [
    document.getElementById('cubeCanvasA'),
    document.getElementById('cubeCanvasB'),
    document.getElementById('cubeCanvasC'),
  ],
  chartVolume: document.getElementById('chartVolume'),
  chartCompare: document.getElementById('chartCompare'),
  els: {
    cubeSizeA: document.getElementById('cubeSizeA'),
    cubeSizeB: document.getElementById('cubeSizeB'),
    cubeSizeC: document.getElementById('cubeSizeC'),
    diffusivity: document.getElementById('diffusivity'),
    dt: document.getElementById('dt'),
    speed: document.getElementById('speed'),
    threshold: document.getElementById('threshold'),
    resolution: document.getElementById('resolution'),
    playPause: document.getElementById('playPause'),
    reset: document.getElementById('reset'),
    stats: document.getElementById('stats'),
  },
}).init()
