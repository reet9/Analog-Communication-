/* ═══════════════════════════════════════════════════
   APP.JS — Core Logic
   Recommendation Engine + UI Orchestration
   ═══════════════════════════════════════════════════ */

(() => {
  'use strict';

  // ═══════════════ RECOMMENDATION ENGINE ═══════════════

  /** Weighted scoring tables for each parameter. Higher = more suitable. */
  const SCORING = {
    signal: {
      voice:     { AM: 7, FM: 8, PM: 6 },
      music:     { AM: 4, FM: 9, PM: 6 },
      radio:     { AM: 6, FM: 9, PM: 5 },
      telemetry: { AM: 5, FM: 5, PM: 9 },
      video:     { AM: 3, FM: 8, PM: 7 },
    },
    bandwidth: {
      0: { AM: 9, FM: 3, PM: 4 },  // narrow
      1: { AM: 6, FM: 7, PM: 7 },  // medium
      2: { AM: 4, FM: 9, PM: 8 },  // wide
    },
    noise: {
      low:    { AM: 8, FM: 5, PM: 5 },
      medium: { AM: 5, FM: 7, PM: 7 },
      high:   { AM: 2, FM: 9, PM: 8 },
    },
    distance: {
      0: { AM: 8, FM: 5, PM: 5 },  // short
      1: { AM: 6, FM: 7, PM: 6 },  // medium
      2: { AM: 3, FM: 9, PM: 7 },  // long
    },
    power: {
      low:      { AM: 9, FM: 4, PM: 4 },
      standard: { AM: 6, FM: 7, PM: 7 },
      high:     { AM: 4, FM: 9, PM: 8 },
    }
  };

  /** Weights for each factor (how important it is in the decision). */
  const WEIGHTS = {
    signal:    1.2,
    bandwidth: 1.3,
    noise:     1.5,
    distance:  1.0,
    power:     0.8
  };

  function recommend(params) {
    const scores = { AM: 0, FM: 0, PM: 0 };

    for (const [factor, weight] of Object.entries(WEIGHTS)) {
      const table = SCORING[factor][params[factor]];
      scores.AM += table.AM * weight;
      scores.FM += table.FM * weight;
      scores.PM += table.PM * weight;
    }

    // Normalize to 0-100
    const maxPossible = Object.values(WEIGHTS).reduce((a, b) => a + b, 0) * 9;
    for (const key of ['AM', 'FM', 'PM']) {
      scores[key] = Math.round((scores[key] / maxPossible) * 100);
    }

    // Determine winner
    let best = 'AM';
    if (scores.FM >= scores.AM && scores.FM >= scores.PM) best = 'FM';
    if (scores.PM > scores.FM && scores.PM > scores.AM) best = 'PM';

    return { best, scores };
  }

  // ═══════════════ EXPLANATION GENERATOR ═══════════════

  const BANDWIDTH_LABELS = ['Narrow (≤10 kHz)', 'Medium (10–100 kHz)', 'Wide (100+ kHz)'];
  const DISTANCE_LABELS  = ['Short (<1 km)', 'Medium (1–50 km)', 'Long (50+ km)'];

  const SIGNAL_LABELS = {
    voice: 'Voice', music: 'Music', radio: 'Radio Broadcast',
    telemetry: 'Telemetry Data', video: 'Video Signal'
  };

  const BANDWIDTH_ESTIMATE = {
    AM: { voice: '10 kHz', music: '30 kHz', radio: '20 kHz', telemetry: '10 kHz', video: '12 MHz' },
    FM: { voice: '150 kHz', music: '200 kHz', radio: '200 kHz', telemetry: '50 kHz', video: '30 MHz' },
    PM: { voice: '150 kHz', music: '200 kHz', radio: '180 kHz', telemetry: '40 kHz', video: '28 MHz' },
  };

  function generateExplanation(best, params) {
    const reasons = [];

    // Noise reasoning
    if (params.noise === 'high') {
      if (best === 'FM') reasons.push('FM provides superior noise immunity through its capture effect and inherent noise reduction, which is critical in your high-noise environment.');
      else if (best === 'PM') reasons.push('PM offers excellent noise performance due to constant envelope transmission, well-suited for high-noise channels.');
      else reasons.push('Although AM is less noise-immune, your other constraints make it the most practical choice.');
    } else if (params.noise === 'low') {
      if (best === 'AM') reasons.push('With low channel noise, AM\'s simpler implementation becomes advantageous without significant noise penalty.');
    }

    // Bandwidth reasoning
    const bw = parseInt(params.bandwidth);
    if (bw === 0) {
      if (best === 'AM') reasons.push('AM is ideal for narrow bandwidth constraints as it requires only 2× the message bandwidth (DSB-FC), the lowest among all analog modulation schemes.');
      else reasons.push(`Despite narrow bandwidth availability, ${best} is recommended because other factors outweigh the bandwidth limitation.`);
    } else if (bw === 2) {
      if (best !== 'AM') reasons.push(`Wide bandwidth availability allows ${best} to utilize its full noise-immunity advantage without spectrum constraints.`);
    }

    // Signal type reasoning
    if (params.signal === 'music' && best === 'FM') reasons.push('FM excels at music transmission due to its high fidelity and wide dynamic range reproduction.');
    if (params.signal === 'telemetry' && best === 'PM') reasons.push('PM is particularly well-suited for telemetry data because of its superior phase-coherent detection and compatibility with digital-like signals.');
    if (params.signal === 'voice' && best === 'AM') reasons.push('For voice-grade signals, AM provides adequate quality with significantly simpler and cheaper hardware.');
    if (params.signal === 'video') reasons.push(`Video transmission with ${best} modulation provides the necessary bandwidth for composite video signals, including luminance and chrominance information.`);

    // Distance reasoning
    const dist = parseInt(params.distance);
    if (dist === 2) {
      if (best === 'FM') reasons.push('For long-distance transmission, FM\'s constant-envelope signal maintains better SNR over extended propagation paths.');
      else if (best === 'AM') reasons.push('Despite the long distance, AM\'s power efficiency at the transmitter helps compensate for path loss.');
    }

    // Power reasoning
    if (params.power === 'low' && best === 'AM') reasons.push('Under low-power constraints, AM\'s simpler transmitter architecture requires less operating power than FM/PM modulators.');

    if (reasons.length === 0) {
      reasons.push(`${best} modulation provides the best overall balance of signal quality, noise performance, and complexity for your specific combination of parameters.`);
    }

    return reasons.join(' ');
  }

  // ── Advantages & Disadvantages ──
  const PROS_CONS = {
    AM: {
      pros: [
        'Simple transmitter and receiver circuitry',
        'Low bandwidth requirement (2× message BW)',
        'Easy to implement with basic components',
        'Low cost of hardware and deployment',
        'Wide compatibility with existing AM receivers',
        'Suitable for voice-grade communication'
      ],
      cons: [
        'Poor noise immunity — susceptible to amplitude noise',
        'Low power efficiency (carrier wastes ~66% of power)',
        'Limited signal fidelity for complex signals',
        'Signal quality degrades rapidly with distance',
        'Prone to interference from atmospheric and man-made noise'
      ]
    },
    FM: {
      pros: [
        'Excellent noise immunity via capture effect',
        'High-fidelity signal reproduction',
        'Constant envelope — efficient power amplification',
        'Better SNR performance than AM at same power',
        'Inherent noise reduction through frequency deviation',
        'Widely used in broadcast and professional audio'
      ],
      cons: [
        'Requires wide bandwidth (Carson\'s Rule: BW = 2(Δf + fm))',
        'More complex transmitter and receiver circuits',
        'Threshold effect — performance drops sharply below certain SNR',
        'Higher hardware cost compared to AM',
        'Not spectrum-efficient in congested bands'
      ]
    },
    PM: {
      pros: [
        'Good noise immunity (similar to FM)',
        'Constant envelope signal — power efficient',
        'Excellent for data and telemetry signals',
        'Easy to generate from digital sources',
        'Phase-coherent detection enables precise recovery',
        'Compatible with modern digital modulation (PSK)'
      ],
      cons: [
        'Requires coherent (synchronous) detection — complex receiver',
        'Phase ambiguity problem in demodulation',
        'Wide bandwidth requirement (similar to FM)',
        'Sensitive to channel phase distortion',
        'Higher implementation complexity than both AM and FM'
      ]
    }
  };

  // ═══════════════ PERFORMANCE RATINGS ═══════════════

  function getPerformance(best, params) {
    const perf = {
      'Signal Quality': { rating: 3, note: '' },
      'Noise Resistance': { rating: 3, note: '' },
      'Power Efficiency': { rating: 3, note: '' }
    };

    // Signal Quality
    if (best === 'FM') {
      perf['Signal Quality'].rating = params.signal === 'music' || params.signal === 'video' ? 5 : 4;
      perf['Signal Quality'].note = 'FM provides excellent signal fidelity with wide dynamic range.';
    } else if (best === 'PM') {
      perf['Signal Quality'].rating = params.signal === 'telemetry' ? 5 : 4;
      perf['Signal Quality'].note = 'PM delivers high-quality signal recovery through coherent detection.';
    } else {
      perf['Signal Quality'].rating = params.signal === 'voice' ? 3 : 2;
      perf['Signal Quality'].note = 'AM provides adequate quality for voice but limited fidelity for complex signals.';
    }

    // Noise Resistance
    const noiseMap = { low: 1, medium: 0, high: -1 };
    if (best === 'FM') {
      perf['Noise Resistance'].rating = 4 + noiseMap[params.noise];
      perf['Noise Resistance'].note = 'FM\'s capture effect provides strong noise immunity even in noisy channels.';
    } else if (best === 'PM') {
      perf['Noise Resistance'].rating = 4 + noiseMap[params.noise];
      perf['Noise Resistance'].note = 'PM constant-envelope transmission resists amplitude noise effectively.';
    } else {
      perf['Noise Resistance'].rating = Math.max(1, 3 + noiseMap[params.noise]);
      perf['Noise Resistance'].note = 'AM is inherently susceptible to amplitude noise — use in low-noise environments.';
    }

    // Power Efficiency
    if (best === 'AM') {
      perf['Power Efficiency'].rating = params.power === 'low' ? 2 : 3;
      perf['Power Efficiency'].note = 'AM wastes ~66% of power on the carrier. DSB-SC or SSB variants improve this.';
    } else {
      perf['Power Efficiency'].rating = params.power === 'high' ? 5 : 4;
      perf['Power Efficiency'].note = `${best}'s constant envelope allows Class-C amplification for high efficiency.`;
    }

    // Clamp ratings
    for (const key of Object.keys(perf)) {
      perf[key].rating = Math.max(1, Math.min(5, perf[key].rating));
    }

    return perf;
  }

  // ═══════════════ DOM RENDERING ═══════════════

  // ── Read inputs ──
  function readParams() {
    return {
      signal:    document.getElementById('signal-type').value,
      bandwidth: document.getElementById('bandwidth').value,
      noise:     document.getElementById('noise-group').dataset.selected,
      distance:  document.getElementById('distance').value,
      power:     document.getElementById('power-group').dataset.selected
    };
  }

  // ── Render recommendation card ──
  function renderRecommendation(best, scores, params) {
    const card = document.getElementById('recommendation-card');
    const bwEstimate = BANDWIDTH_ESTIMATE[best][params.signal];

    card.innerHTML = `
      <div class="rec-header">
        <div class="rec-badge">✓ ${best}</div>
        <div class="rec-label">
          Recommended Modulation: <strong>${best === 'AM' ? 'Amplitude Modulation' : best === 'FM' ? 'Frequency Modulation' : 'Phase Modulation'}</strong>
        </div>
      </div>
      <div class="rec-reason">${generateExplanation(best, params)}</div>
      <div class="rec-specs">
        <div class="rec-spec"><span class="spec-label">Signal:</span><span class="spec-value">${SIGNAL_LABELS[params.signal]}</span></div>
        <div class="rec-spec"><span class="spec-label">Est. Bandwidth:</span><span class="spec-value">${bwEstimate}</span></div>
        <div class="rec-spec"><span class="spec-label">Score:</span><span class="spec-value">AM ${scores.AM}% · FM ${scores.FM}% · PM ${scores.PM}%</span></div>
        <div class="rec-spec"><span class="spec-label">Distance:</span><span class="spec-value">${DISTANCE_LABELS[parseInt(params.distance)]}</span></div>
        <div class="rec-spec"><span class="spec-label">Noise:</span><span class="spec-value">${params.noise.charAt(0).toUpperCase() + params.noise.slice(1)}</span></div>
      </div>
    `;
  }

  // ── Render comparison table ──
  function renderComparison(best) {
    const container = document.getElementById('comparison-table-container');

    const params = [
      { label: 'Bandwidth Requirement', AM: 'Low',      FM: 'High',     PM: 'High',     amQ: 'good', fmQ: 'poor', pmQ: 'poor' },
      { label: 'Noise Immunity',        AM: 'Poor',     FM: 'Excellent',PM: 'Good',      amQ: 'poor', fmQ: 'good', pmQ: 'good' },
      { label: 'Signal Fidelity',       AM: 'Moderate', FM: 'High',     PM: 'High',      amQ: 'moderate', fmQ: 'good', pmQ: 'good' },
      { label: 'Transmitter Complexity',AM: 'Low',      FM: 'Medium',   PM: 'Medium',    amQ: 'good', fmQ: 'moderate', pmQ: 'moderate' },
      { label: 'Receiver Complexity',   AM: 'Low',      FM: 'Medium',   PM: 'High',      amQ: 'good', fmQ: 'moderate', pmQ: 'poor' },
      { label: 'Power Efficiency',      AM: 'Poor',     FM: 'Good',     PM: 'Good',      amQ: 'poor', fmQ: 'good', pmQ: 'good' },
      { label: 'Spectrum Efficiency',   AM: 'Good',     FM: 'Poor',     PM: 'Moderate',  amQ: 'good', fmQ: 'poor', pmQ: 'moderate' },
    ];

    let html = `<table class="comparison-table">
      <thead><tr>
        <th>Parameter</th>
        <th class="${best === 'AM' ? 'col-recommended' : ''}">AM</th>
        <th class="${best === 'FM' ? 'col-recommended' : ''}">FM</th>
        <th class="${best === 'PM' ? 'col-recommended' : ''}">PM</th>
      </tr></thead><tbody>`;

    for (const p of params) {
      html += `<tr>
        <td>${p.label}</td>
        <td class="${best === 'AM' ? 'col-recommended' : ''} quality-${p.amQ}">${p.AM}</td>
        <td class="${best === 'FM' ? 'col-recommended' : ''} quality-${p.fmQ}">${p.FM}</td>
        <td class="${best === 'PM' ? 'col-recommended' : ''} quality-${p.pmQ}">${p.PM}</td>
      </tr>`;
    }

    html += '</tbody></table>';
    container.innerHTML = html;
  }

  // ── Render performance stars ──
  function renderPerformance(best, params) {
    const perf = getPerformance(best, params);
    const container = document.getElementById('performance-container');
    let html = '';

    for (const [label, { rating, note }] of Object.entries(perf)) {
      let stars = '';
      for (let i = 1; i <= 5; i++) {
        stars += i <= rating
          ? `<span class="star-filled" style="animation-delay:${(i * 0.08).toFixed(2)}s">★</span>`
          : `<span class="star-empty">★</span>`;
      }
      html += `
        <div class="perf-card">
          <div class="perf-label">${label}</div>
          <div class="perf-stars">${stars}</div>
          <div class="perf-note">${note}</div>
        </div>`;
    }

    container.innerHTML = html;
  }

  // ── Render analysis (pros/cons + explanation) ──
  function renderAnalysis(best, params) {
    const container = document.getElementById('analysis-container');
    const data = PROS_CONS[best];

    const prosHTML = data.pros.map(p => `<li>${p}</li>`).join('');
    const consHTML = data.cons.map(c => `<li>${c}</li>`).join('');

    container.innerHTML = `
      <div class="analysis-box pros">
        <h3>✅ Advantages of ${best}</h3>
        <ul class="analysis-list">${prosHTML}</ul>
      </div>
      <div class="analysis-box cons">
        <h3>⚠️ Disadvantages of ${best}</h3>
        <ul class="analysis-list">${consHTML}</ul>
      </div>
      <div class="analysis-explanation">
        <h3>💡 Design Rationale</h3>
        <p>${generateExplanation(best, params)}</p>
        <p style="margin-top:12px;color:var(--text-muted);font-size:0.85rem;">
          <strong>Configuration Summary:</strong>
          Signal = ${SIGNAL_LABELS[params.signal]},
          Bandwidth = ${BANDWIDTH_LABELS[parseInt(params.bandwidth)]},
          Noise = ${params.noise},
          Distance = ${DISTANCE_LABELS[parseInt(params.distance)]},
          Power = ${params.power}
        </p>
      </div>
    `;
  }

  // ═══════════════ UI ORCHESTRATION ═══════════════

  // ── Toggle group handler ──
  function initToggleGroup(groupId) {
    const group = document.getElementById(groupId);
    const buttons = group.querySelectorAll('.toggle-btn');

    buttons.forEach(btn => {
      btn.addEventListener('click', () => {
        buttons.forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
        group.dataset.selected = btn.dataset.value;
      });
    });
  }

  // ── Slider label updater ──
  function initSlider(sliderId, valueId, labels) {
    const slider = document.getElementById(sliderId);
    const valueEl = document.getElementById(valueId);

    function update() {
      const val = parseInt(slider.value);
      valueEl.innerHTML = labels[val];
    }

    slider.addEventListener('input', update);
    update();
  }

  // ── Design button click ──
  function handleDesign() {
    const params = readParams();
    const { best, scores } = recommend(params);

    // Render all result sections
    renderRecommendation(best, scores, params);
    renderComparison(best);
    renderPerformance(best, params);
    renderAnalysis(best, params);

    // Render block diagram (from diagrams.js)
    DiagramRenderer.render(best, document.getElementById('block-diagram-container'));

    // Render waveforms (from waveforms.js)
    WaveformRenderer.init(best, params.signal);

    // Show results, hide inputs
    document.getElementById('input-section').style.display = 'none';
    const results = document.getElementById('results-section');
    results.classList.remove('hidden');

    // Re-trigger animations by forcing reflow
    results.querySelectorAll('.anim-target').forEach(el => {
      el.style.animation = 'none';
      el.offsetHeight; // reflow
      el.style.animation = '';
    });

    // Scroll to top
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  // ── Redesign button ──
  function handleRedesign() {
    WaveformRenderer.stop();
    document.getElementById('results-section').classList.add('hidden');
    document.getElementById('input-section').style.display = '';
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  // ═══════════════ INITIALIZATION ═══════════════

  document.addEventListener('DOMContentLoaded', () => {
    // Init toggle groups
    initToggleGroup('noise-group');
    initToggleGroup('power-group');

    // Init sliders
    initSlider('bandwidth', 'bandwidth-value', [
      'Narrow <span class="mono">(≤10 kHz)</span>',
      'Medium <span class="mono">(10–100 kHz)</span>',
      'Wide <span class="mono">(100+ kHz)</span>'
    ]);
    initSlider('distance', 'distance-value', [
      'Short <span class="mono">(<1 km)</span>',
      'Medium <span class="mono">(1–50 km)</span>',
      'Long <span class="mono">(50+ km)</span>'
    ]);

    // Buttons
    document.getElementById('design-btn').addEventListener('click', handleDesign);
    document.getElementById('redesign-btn').addEventListener('click', handleRedesign);

    // Waveform play/pause toggle
    document.getElementById('waveform-toggle').addEventListener('click', () => {
      WaveformRenderer.togglePlayPause();
    });
  });

})();
