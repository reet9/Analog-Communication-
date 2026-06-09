/* ═══════════════════════════════════════════════════
   BLOCK DIAGRAM RENDERER
   Dynamic SVG generation for communication system
   ═══════════════════════════════════════════════════ */

const DiagramRenderer = (() => {
  const NS = 'http://www.w3.org/2000/svg';

  // ── Block definitions per modulation type ──
  const SYSTEM_BLOCKS = {
    AM: {
      modulator:   'AM Modulator',
      modSub:      'DSB-FC',
      demodulator: 'Envelope Detector',
      demodSub:    'Diode + LPF',
    },
    FM: {
      modulator:   'FM Modulator',
      modSub:      'Voltage-Controlled Oscillator',
      demodulator: 'Frequency Discriminator',
      demodSub:    'PLL / Slope Detector',
    },
    PM: {
      modulator:   'PM Modulator',
      modSub:      'Phase Shifter',
      demodulator: 'Phase Detector',
      demodSub:    'Coherent Detector',
    }
  };

  // ── Layout constants ──
  const BLOCK_W = 220;
  const BLOCK_H = 52;
  const SIDE_W  = 150;
  const CX      = 210;   // center x for main chain
  const GAP     = 90;    // vertical gap between blocks
  const START_Y = 15;

  function blockY(index) { return START_Y + index * GAP; }

  // ── SVG element helpers ──
  function el(tag, attrs = {}) {
    const e = document.createElementNS(NS, tag);
    for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v);
    return e;
  }

  function addText(parent, x, y, text, cls) {
    const t = el('text', { x, y, class: cls });
    t.textContent = text;
    parent.appendChild(t);
  }

  // ── Draw a single block ──
  function drawBlock(svg, cx, cy, w, h, label, sublabel, cssClass, groupDelay) {
    const g = el('g', { class: 'diagram-group', style: `animation-delay:${groupDelay}s` });

    const rect = el('rect', {
      x: cx - w / 2,
      y: cy - h / 2,
      width: w,
      height: h,
      class: `diagram-block ${cssClass}`,
      rx: 10
    });
    g.appendChild(rect);

    addText(g, cx, sublabel ? cy - 7 : cy, label, 'diagram-label');
    if (sublabel) addText(g, cx, cy + 11, sublabel, 'diagram-sublabel');

    svg.appendChild(g);
  }

  // ── Draw a vertical arrow between two blocks ──
  function drawArrowV(svg, fromY, toY, x, delay) {
    const g = el('g', { class: 'diagram-group', style: `animation-delay:${delay}s` });
    const line = el('line', {
      x1: x, y1: fromY + BLOCK_H / 2 + 4,
      x2: x, y2: toY - BLOCK_H / 2 - 4,
      class: 'diagram-arrow'
    });
    g.appendChild(line);
    svg.appendChild(g);
  }

  // ── Draw a horizontal dashed arrow (carrier → modulator) ──
  function drawArrowH(svg, fromX, toX, y, delay) {
    const g = el('g', { class: 'diagram-group', style: `animation-delay:${delay}s` });
    const line = el('line', {
      x1: fromX, y1: y,
      x2: toX, y2: y,
      class: 'diagram-arrow-h'
    });
    g.appendChild(line);
    svg.appendChild(g);
  }

  // ── Main render function ──
  function render(type, container) {
    container.innerHTML = '';

    const info = SYSTEM_BLOCKS[type];
    const totalH = START_Y + 5 * GAP + BLOCK_H + 10;

    const svg = el('svg', {
      viewBox: `0 0 600 ${totalH}`,
      class: 'block-diagram-svg',
      'aria-label': `${type} Communication System Block Diagram`
    });

    // ── Defs: arrowhead marker ──
    const defs = el('defs');
    const marker = el('marker', {
      id: 'arrowhead', markerWidth: 8, markerHeight: 6,
      refX: 7, refY: 3, orient: 'auto', fill: 'rgba(255,255,255,0.35)'
    });
    marker.appendChild(el('polygon', { points: '0 0, 8 3, 0 6' }));
    defs.appendChild(marker);
    svg.appendChild(defs);

    // ── Blocks (top → bottom) ──
    const y = i => blockY(i);
    const d = i => (i * 0.12).toFixed(2);  // stagger delay

    // 0: Message Source
    drawBlock(svg, CX, y(0), BLOCK_W, BLOCK_H,
      '🎙️  Message Source', 'Input Signal m(t)', 'source', d(0));

    // Arrow 0→1
    drawArrowV(svg, y(0), y(1), CX, d(1));

    // 1: Modulator
    drawBlock(svg, CX, y(1), BLOCK_W, BLOCK_H,
      info.modulator, info.modSub, 'process', d(2));

    // Carrier Oscillator (side block)
    const carrierX = CX + BLOCK_W / 2 + 30 + SIDE_W / 2;
    drawBlock(svg, carrierX, y(1), SIDE_W, BLOCK_H,
      '📡 Carrier Osc.', 'cos(2πfct)', 'carrier', d(2));

    // Horizontal arrow: carrier → modulator
    drawArrowH(svg, carrierX - SIDE_W / 2, CX + BLOCK_W / 2, y(1), d(2));

    // Arrow 1→2
    drawArrowV(svg, y(1), y(2), CX, d(3));

    // 2: Transmitter
    drawBlock(svg, CX, y(2), BLOCK_W, BLOCK_H,
      '📡  Transmitter', 'Power Amplifier + Antenna', 'process', d(3));

    // Arrow 2→3
    drawArrowV(svg, y(2), y(3), CX, d(4));

    // 3: Channel (with noise annotation)
    drawBlock(svg, CX, y(3), BLOCK_W, BLOCK_H,
      '〰️  Transmission Channel', 'Additive White Gaussian Noise', 'channel', d(4));

    // Noise annotation
    const noiseG = el('g', { class: 'diagram-group', style: `animation-delay:${d(4)}s` });
    addText(noiseG, CX + BLOCK_W / 2 + 18, y(3) - 6, '+ n(t)', 'noise-text');
    addText(noiseG, CX + BLOCK_W / 2 + 18, y(3) + 8, '(AWGN)', 'noise-text');
    svg.appendChild(noiseG);

    // Arrow 3→4
    drawArrowV(svg, y(3), y(4), CX, d(5));

    // 4: Demodulator / Detector
    drawBlock(svg, CX, y(4), BLOCK_W, BLOCK_H,
      info.demodulator, info.demodSub, 'process', d(5));

    // Arrow 4→5
    drawArrowV(svg, y(4), y(5), CX, d(6));

    // 5: Output
    drawBlock(svg, CX, y(5), BLOCK_W, BLOCK_H,
      '🔊  Output Device', 'Recovered Signal m̂(t)', 'output', d(6));

    container.appendChild(svg);
  }

  return { render };
})();
