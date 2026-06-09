/* ═══════════════════════════════════════════════════
   WAVEFORM RENDERER
   Canvas-based animated signal visualization
   ═══════════════════════════════════════════════════ */

const WaveformRenderer = (() => {
  // ── State ──
  let animId = null;
  let timeOffset = 0;
  let playing = true;
  let canvases = { message: null, carrier: null, modulated: null };
  let currentType = 'AM';
  let currentSignal = 'voice';

  // ── Colors ──
  const COLORS = {
    message:  '#38bdf8',  // cyan
    carrier:  '#a78bfa',  // purple
    modulated:'#34d399',  // green
    grid:     'rgba(255,255,255,0.04)',
    axis:     'rgba(255,255,255,0.12)',
    text:     'rgba(255,255,255,0.5)'
  };

  // ── Signal Definitions ──
  const TWO_PI = 2 * Math.PI;

  const signals = {
    voice: {
      fn: t => Math.sin(TWO_PI * t),
      label: 'Voice Signal (1 kHz Tone)'
    },
    music: {
      fn: t => 0.55 * Math.sin(TWO_PI * t) +
               0.28 * Math.sin(TWO_PI * 2.2 * t) +
               0.17 * Math.sin(TWO_PI * 3.8 * t),
      label: 'Music Signal (Multi-Harmonic)'
    },
    radio: {
      fn: t => 0.6 * Math.sin(TWO_PI * t) +
               0.25 * Math.sin(TWO_PI * 1.6 * t) +
               0.15 * Math.sin(TWO_PI * 0.4 * t),
      label: 'Radio Broadcast Signal'
    },
    telemetry: {
      fn: t => 0.85 * Math.tanh(4 * Math.sin(TWO_PI * 0.6 * t)),
      label: 'Telemetry Signal (Quasi-Digital)'
    },
    video: {
      fn: t => 0.45 * Math.sin(TWO_PI * t) +
               0.30 * Math.sin(TWO_PI * 2.8 * t) +
               0.15 * Math.sin(TWO_PI * 5.2 * t) +
               0.10 * Math.sin(TWO_PI * 7.1 * t),
      label: 'Video Signal (Wideband Composite)'
    }
  };

  const CARRIER_FREQ = 8;  // Normalized carrier frequency

  // ── Message value at time t ──
  function msg(t) {
    return signals[currentSignal].fn(t);
  }

  // ── Modulated signal value ──
  // For FM we use a running integral approach per-frame
  let fmAccum = 0;
  let prevPixelT = 0;

  function modulatedValue(t, pixelIndex, totalPixels) {
    const m = msg(t);
    const wc = TWO_PI * CARRIER_FREQ;

    switch (currentType) {
      case 'AM':
        // DSB-FC: s(t) = [1 + μ·m(t)]·cos(ωc·t),  μ = 0.7
        return (1 + 0.7 * m) * Math.cos(wc * t);

      case 'FM': {
        // Accumulate integral of message over visible window
        const dt = 4 / totalPixels;  // time step per pixel
        if (pixelIndex === 0) { fmAccum = 0; }
        fmAccum += m * dt;
        return Math.cos(wc * t + 5.5 * fmAccum);
      }

      case 'PM':
        // s(t) = cos(ωc·t + kp·m(t)), kp = 2.5
        return Math.cos(wc * t + 2.5 * m);

      default:
        return Math.cos(wc * t);
    }
  }

  // ── Canvas creation helpers ──
  function createPanel(container, label, color) {
    const panel = document.createElement('div');
    panel.className = 'waveform-panel';

    const header = document.createElement('div');
    header.className = 'waveform-header';
    header.innerHTML =
      `<span class="waveform-dot" style="background:${color};color:${color}"></span>` +
      `<span class="waveform-label">${label}</span>`;

    const canvas = document.createElement('canvas');
    canvas.className = 'waveform-canvas';

    panel.appendChild(header);
    panel.appendChild(canvas);
    container.appendChild(panel);
    return canvas;
  }

  function sizeCanvas(canvas) {
    const rect = canvas.getBoundingClientRect();
    const dpr = window.devicePixelRatio || 1;
    canvas.width  = rect.width * dpr;
    canvas.height = rect.height * dpr;
    const ctx = canvas.getContext('2d');
    ctx.scale(dpr, dpr);
    return { w: rect.width, h: rect.height, ctx };
  }

  // ── Drawing ──
  function drawGrid(ctx, w, h) {
    ctx.strokeStyle = COLORS.grid;
    ctx.lineWidth = 1;
    // Horizontal lines
    for (let i = 1; i < 4; i++) {
      const y = (h / 4) * i;
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(w, y);
      ctx.stroke();
    }
    // Center axis
    ctx.strokeStyle = COLORS.axis;
    ctx.setLineDash([4, 4]);
    ctx.beginPath();
    ctx.moveTo(0, h / 2);
    ctx.lineTo(w, h / 2);
    ctx.stroke();
    ctx.setLineDash([]);
  }

  function drawWave(ctx, w, h, signalFn, color) {
    const mid = h / 2;
    const amp = h * 0.38;

    // Glow layer
    ctx.save();
    ctx.shadowBlur = 14;
    ctx.shadowColor = color + '80';
    ctx.strokeStyle = color;
    ctx.lineWidth = 2.2;
    ctx.globalAlpha = 0.35;
    ctx.beginPath();
    for (let x = 0; x < w; x++) {
      const val = signalFn(x, w);
      const y = mid - amp * clamp(val, -1, 1);
      x === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y);
    }
    ctx.stroke();
    ctx.restore();

    // Main line
    ctx.save();
    ctx.shadowBlur = 6;
    ctx.shadowColor = color + '60';
    ctx.strokeStyle = color;
    ctx.lineWidth = 2;
    ctx.beginPath();
    for (let x = 0; x < w; x++) {
      const val = signalFn(x, w);
      const y = mid - amp * clamp(val, -1, 1);
      x === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y);
    }
    ctx.stroke();
    ctx.restore();
  }

  function clamp(v, min, max) { return v < min ? min : v > max ? max : v; }

  // ── Render a single frame ──
  function renderFrame() {
    // Message signal
    {
      const { w, h, ctx } = sizeCanvas(canvases.message);
      ctx.clearRect(0, 0, w, h);
      drawGrid(ctx, w, h);
      drawWave(ctx, w, h, (x, total) => {
        const t = (x / total) * 4 + timeOffset;
        return msg(t);
      }, COLORS.message);
    }

    // Carrier signal
    {
      const { w, h, ctx } = sizeCanvas(canvases.carrier);
      ctx.clearRect(0, 0, w, h);
      drawGrid(ctx, w, h);
      drawWave(ctx, w, h, (x, total) => {
        const t = (x / total) * 4 + timeOffset;
        return Math.cos(TWO_PI * CARRIER_FREQ * t);
      }, COLORS.carrier);
    }

    // Modulated signal
    {
      const { w, h, ctx } = sizeCanvas(canvases.modulated);
      ctx.clearRect(0, 0, w, h);
      drawGrid(ctx, w, h);
      drawWave(ctx, w, h, (x, total) => {
        const t = (x / total) * 4 + timeOffset;
        return modulatedValue(t, x, total);
      }, COLORS.modulated);
    }

    if (playing) {
      timeOffset += 0.012;
      animId = requestAnimationFrame(renderFrame);
    }
  }

  // ── Public API ──
  function init(type, signalType) {
    stop();

    currentType = type;
    currentSignal = signalType;
    timeOffset = 0;
    playing = true;

    const container = document.getElementById('waveform-container');
    container.innerHTML = '';

    // Create three canvases
    canvases.message   = createPanel(container, signals[signalType].label, COLORS.message);
    canvases.carrier   = createPanel(container, `Carrier Signal (fc = ${CARRIER_FREQ}× fm)`, COLORS.carrier);
    canvases.modulated = createPanel(container, `${type} Modulated Signal`, COLORS.modulated);

    // Start animation
    animId = requestAnimationFrame(renderFrame);

    // Toggle button
    const toggleIcon = document.getElementById('waveform-toggle-icon');
    if (toggleIcon) toggleIcon.textContent = '⏸';
  }

  function stop() {
    if (animId) {
      cancelAnimationFrame(animId);
      animId = null;
    }
  }

  function togglePlayPause() {
    const toggleIcon = document.getElementById('waveform-toggle-icon');
    if (playing) {
      playing = false;
      if (toggleIcon) toggleIcon.textContent = '▶';
    } else {
      playing = true;
      if (toggleIcon) toggleIcon.textContent = '⏸';
      animId = requestAnimationFrame(renderFrame);
    }
  }

  return { init, stop, togglePlayPause };
})();
