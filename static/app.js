/* Q-Random Editorial Workbench Frontend */

const state = {
  lastResult: null,
  history: [],
};

const els = {
  navLinks: document.querySelectorAll(".nav-link"),
  modules: document.querySelectorAll(".module"),
  // Coin Flip
  coinShotsSelect: document.getElementById("coinShotsSelect"),
  flipCoinBtn: document.getElementById("flipCoinBtn"),
  coinMetricShots: document.getElementById("coinMetricShots"),
  coinHeadsCount: document.getElementById("coinHeadsCount"),
  coinTailsCount: document.getElementById("coinTailsCount"),
  coinHeadsProbText: document.getElementById("coinHeadsProbText"),
  coinTailsProbText: document.getElementById("coinTailsProbText"),
  coinHeadsBar: document.getElementById("coinHeadsBar"),
  coinTailsBar: document.getElementById("coinTailsBar"),
  coinOutcomeStream: document.getElementById("coinOutcomeStream"),
  coinCircuitWrap: document.getElementById("coinCircuitWrap"),
  // RNG
  rngTopology: document.getElementById("rngTopology"),
  rngQubits: document.getElementById("rngQubits"),
  rngQubitsVal: document.getElementById("rngQubitsVal"),
  rngShots: document.getElementById("rngShots"),
  rngFormat: document.getElementById("rngFormat"),
  rngSeed: document.getElementById("rngSeed"),
  runRngBtn: document.getElementById("runRngBtn"),
  exportCsvBtn: document.getElementById("exportCsvBtn"),
  rngMetricQubits: document.getElementById("rngMetricQubits"),
  rngMetricShots: document.getElementById("rngMetricShots"),
  rngMetricUnique: document.getElementById("rngMetricUnique"),
  rngMetricTheory: document.getElementById("rngMetricTheory"),
  rngOutputStream: document.getElementById("rngOutputStream"),
  copyRngBtn: document.getElementById("copyRngBtn"),
  // Circuit Visualization
  circMetricQubits: document.getElementById("circMetricQubits"),
  circMetricDepth: document.getElementById("circMetricDepth"),
  circMetricGates: document.getElementById("circMetricGates"),
  circMetricTopo: document.getElementById("circMetricTopo"),
  mainCircuitWrap: document.getElementById("mainCircuitWrap"),
  qasmOutput: document.getElementById("qasmOutput"),
  copyQasmBtn: document.getElementById("copyQasmBtn"),
  // Probability Analysis & History
  analysisCaption: document.getElementById("analysisCaption"),
  analysisChartWrap: document.getElementById("analysisChartWrap"),
  probTableBody: document.getElementById("probTable").querySelector("tbody"),
  historyTableBody: document.getElementById("historyTable").querySelector("tbody"),
  clearHistoryBtn: document.getElementById("clearHistoryBtn"),
  tooltip: document.getElementById("chartTooltip"),
};

function showTooltip(evt, text) {
  els.tooltip.textContent = text;
  els.tooltip.style.left = `${evt.clientX + 12}px`;
  els.tooltip.style.top = `${evt.clientY - 28}px`;
  els.tooltip.classList.add("visible");
}

function hideTooltip() {
  els.tooltip.classList.remove("visible");
}

/* Horizontal Navigation */
els.navLinks.forEach((btn) => {
  btn.addEventListener("click", () => {
    const view = btn.dataset.view;
    els.navLinks.forEach((b) => b.classList.toggle("active", b === btn));
    els.modules.forEach((m) => m.classList.toggle("active", m.id === `view-${view}`));
  });
});

function getRngParams() {
  return {
    topology: els.rngTopology.value,
    num_qubits: Number(els.rngQubits.value),
    shots: Number(els.rngShots.value),
    output_format: els.rngFormat.value,
    seed: els.rngSeed.value ? Number(els.rngSeed.value) : null,
  };
}

/* SVG Quantum Circuit Renderer */
function renderCircuitSVG(circuit, container) {
  const n = circuit.num_qubits;
  const cols = circuit.columns;
  const leftPad = 56;
  const rightPad = 24;
  const topPad = 22;
  const rowGap = 36;
  const colWidth = 54;
  const boxSize = 26;

  const width = Math.max(380, leftPad + cols.length * colWidth + rightPad);
  const clbitY = topPad + n * rowGap + 12;
  const height = clbitY + 26;

  const svgNS = "http://www.w3.org/2000/svg";
  const svg = document.createElementNS(svgNS, "svg");
  svg.setAttribute("viewBox", `0 0 ${width} ${height}`);
  svg.setAttribute("width", width);
  svg.setAttribute("height", height);

  const addEl = (tag, attrs) => {
    const el = document.createElementNS(svgNS, tag);
    Object.entries(attrs).forEach(([k, v]) => el.setAttribute(k, v));
    svg.appendChild(el);
    return el;
  };

  for (let q = 0; q < n; q++) {
    const y = topPad + q * rowGap;
    addEl("text", {
      x: 10,
      y: y + 4,
      fill: "#5D626B",
      "font-family": "JetBrains Mono, monospace",
      "font-size": "11.5",
    }).textContent = `q[${q}]`;

    addEl("line", {
      x1: leftPad - 8,
      y1: y,
      x2: width - rightPad + 6,
      y2: y,
      stroke: "#2F333A",
      "stroke-width": "1.2",
    });
  }

  addEl("text", {
    x: 10,
    y: clbitY + 4,
    fill: "#8A8E96",
    "font-family": "JetBrains Mono, monospace",
    "font-size": "11",
  }).textContent = `c[${n}]`;

  addEl("line", { x1: leftPad - 8, y1: clbitY - 1.5, x2: width - rightPad + 6, y2: clbitY - 1.5, stroke: "#B8B2A6", "stroke-width": "1" });
  addEl("line", { x1: leftPad - 8, y1: clbitY + 1.5, x2: width - rightPad + 6, y2: clbitY + 1.5, stroke: "#B8B2A6", "stroke-width": "1" });

  cols.forEach((colOps, cIdx) => {
    const cx = leftPad + cIdx * colWidth + colWidth / 2;

    colOps.forEach((op) => {
      if (op.type === "barrier") {
        addEl("line", {
          x1: cx,
          y1: topPad - 12,
          x2: cx,
          y2: topPad + (n - 1) * rowGap + 12,
          stroke: "#B8B2A6",
          "stroke-width": "1.2",
          "stroke-dasharray": "4 3",
        });
        return;
      }

      if (op.type === "cx" && op.qubits.length === 2) {
        const yCtrl = topPad + op.qubits[0] * rowGap;
        const yTgt = topPad + op.qubits[1] * rowGap;
        addEl("line", { x1: cx, y1: yCtrl, x2: cx, y2: yTgt, stroke: "#2F333A", "stroke-width": "1.3" });
        addEl("circle", { cx, cy: yCtrl, r: 4, fill: "#2F333A" });
        addEl("circle", { cx, cy: yTgt, r: 9, fill: "#DDD6F3", stroke: "#2F333A", "stroke-width": "1.2" });
        addEl("line", { x1: cx - 5, y1: yTgt, x2: cx + 5, y2: yTgt, stroke: "#2F333A", "stroke-width": "1.2" });
        addEl("line", { x1: cx, y1: yTgt - 5, x2: cx, y2: yTgt + 5, stroke: "#2F333A", "stroke-width": "1.2" });
        return;
      }

      if (op.type === "measure") {
        const y = topPad + op.qubits[0] * rowGap;
        addEl("line", { x1: cx, y1: y + boxSize / 2, x2: cx, y2: clbitY - 1.5, stroke: "#98BEAA", "stroke-width": "1.1" });
        addEl("rect", {
          x: cx - boxSize / 2,
          y: y - boxSize / 2,
          width: boxSize,
          height: boxSize,
          rx: 5,
          fill: "#D4E5DA",
          stroke: "#2F333A",
          "stroke-width": "1.2",
        });
        addEl("path", { d: `M ${cx - 6} ${y + 3} A 6 6 0 0 1 ${cx + 6} ${y + 3}`, fill: "none", stroke: "#2F333A", "stroke-width": "1.2" });
        addEl("line", { x1: cx, y1: y + 4, x2: cx + 4.5, y2: y - 4, stroke: "#2F333A", "stroke-width": "1.2" });
        return;
      }

      const y = topPad + op.qubits[0] * rowGap;
      const label = op.type.toUpperCase();
      const boxW = label.length > 2 ? boxSize + 8 : boxSize;
      addEl("rect", {
        x: cx - boxW / 2,
        y: y - boxSize / 2,
        width: boxW,
        height: boxSize,
        rx: 5,
        fill: "#DDD6F3",
        stroke: "#2F333A",
        "stroke-width": "1.2",
      });
      addEl("text", {
        x: cx,
        y: y + 4,
        "text-anchor": "middle",
        fill: "#2F333A",
        "font-family": "JetBrains Mono, monospace",
        "font-size": label.length > 2 ? "10" : "11.5",
        "font-weight": "600",
      }).textContent = label;
    });
  });

  container.innerHTML = "";
  container.appendChild(svg);
}

/* Observed vs Theoretical Probability Chart */
function renderProbabilityChart(histogram, shots, numQubits, container) {
  const width = 760;
  const height = 185;
  const pad = { top: 22, right: 20, bottom: 34, left: 52 };
  const plotW = width - pad.left - pad.right;
  const plotH = height - pad.top - pad.bottom;

  const theoryProb = 1 / Math.pow(2, numQubits);
  const obsProbs = histogram.map((d) => ({ state: d.state, count: d.count, prob: d.count / shots }));
  const maxProb = Math.max(theoryProb * 1.45, ...obsProbs.map((d) => d.prob), 0.1);

  const svgNS = "http://www.w3.org/2000/svg";
  const svg = document.createElementNS(svgNS, "svg");
  svg.setAttribute("viewBox", `0 0 ${width} ${height}`);

  const addEl = (tag, attrs) => {
    const el = document.createElementNS(svgNS, tag);
    Object.entries(attrs).forEach(([k, v]) => el.setAttribute(k, v));
    svg.appendChild(el);
    return el;
  };

  [0, 0.25, 0.5, 0.75, 1].forEach((frac) => {
    const y = pad.top + plotH * (1 - frac);
    addEl("line", {
      x1: pad.left,
      y1: y,
      x2: width - pad.right,
      y2: y,
      stroke: frac === 0 ? "#D4CEC1" : "#EFECE4",
      "stroke-width": "1",
    });
    addEl("text", {
      x: pad.left - 8,
      y: y + 4,
      "text-anchor": "end",
      fill: "#8A8E96",
      "font-family": "JetBrains Mono, monospace",
      "font-size": "10",
    }).textContent = `${(maxProb * frac * 100).toFixed(1)}%`;
  });

  const step = plotW / Math.max(obsProbs.length, 1);
  const barW = Math.max(6, Math.min(34, step * 0.62));

  obsProbs.forEach((d, idx) => {
    const barH = (d.prob / maxProb) * plotH;
    const x = pad.left + idx * step + (step - barW) / 2;
    const y = pad.top + plotH - barH;
    const isEven = idx % 2 === 0;

    const bar = addEl("rect", {
      x,
      y,
      width: barW,
      height: Math.max(1.5, barH),
      rx: 3,
      fill: isEven ? "#DDD6F3" : "#D4E5DA",
      stroke: isEven ? "#B8ABD9" : "#98BEAA",
      "stroke-width": "1",
    });
    bar.addEventListener("mousemove", (e) => {
      showTooltip(e, `|${d.state}⟩: ${d.count} shots (${(d.prob * 100).toFixed(2)}% vs ${(theoryProb * 100).toFixed(2)}% theory)`);
    });
    bar.addEventListener("mouseleave", hideTooltip);

    if (obsProbs.length <= 16) {
      addEl("text", {
        x: x + barW / 2,
        y: Math.max(pad.top + 9, y - 4),
        "text-anchor": "middle",
        fill: "#5D626B",
        "font-family": "JetBrains Mono, monospace",
        "font-size": "9",
      }).textContent = `${(d.prob * 100).toFixed(1)}%`;
    }

    if (obsProbs.length <= 16 || idx % Math.ceil(obsProbs.length / 12) === 0) {
      addEl("text", {
        x: x + barW / 2,
        y: height - 10,
        "text-anchor": "middle",
        fill: "#5D626B",
        "font-family": "JetBrains Mono, monospace",
        "font-size": obsProbs.length > 16 ? "8.5" : "9.5",
      }).textContent = d.state;
    }
  });

  if (theoryProb <= maxProb) {
    const expY = pad.top + plotH - (theoryProb / maxProb) * plotH;
    addEl("line", {
      x1: pad.left,
      y1: expY,
      x2: width - pad.right,
      y2: expY,
      stroke: "#2F333A",
      "stroke-width": "1.2",
      "stroke-dasharray": "4 4",
    });
    addEl("text", {
      x: width - pad.right - 2,
      y: expY - 5,
      "text-anchor": "end",
      fill: "#2F333A",
      "font-family": "JetBrains Mono, monospace",
      "font-size": "9.5",
      "font-weight": "500",
    }).textContent = `Theoretical (${(theoryProb * 100).toFixed(2)}%)`;
  }

  container.innerHTML = "";
  container.appendChild(svg);
}

/* Shared Circuit & Analysis Updater */
function updateCircuitAndAnalysis(data, moduleLabel) {
  state.lastResult = data;
  const { config, circuit, histogram, samples } = data;
  const totalGates = Object.values(circuit.gate_counts).reduce((a, b) => a + b, 0);

  // Circuit Visualization Module
  els.circMetricQubits.textContent = config.num_qubits;
  els.circMetricDepth.textContent = circuit.depth;
  els.circMetricGates.textContent = totalGates;
  els.circMetricTopo.textContent = config.topology;
  renderCircuitSVG(circuit, els.mainCircuitWrap);
  els.qasmOutput.textContent = circuit.qasm;

  // Probability Analysis Module
  const theoryProb = 1 / Math.pow(2, config.num_qubits);
  els.analysisCaption.textContent = `${config.num_qubits} qubits · ${config.shots} shots · theoretical ${(theoryProb * 100).toFixed(2)}% per state`;
  renderProbabilityChart(histogram, config.shots, config.num_qubits, els.analysisChartWrap);

  els.probTableBody.innerHTML = histogram
    .slice(0, 16)
    .map((d) => {
      const obsProb = ((d.count / config.shots) * 100).toFixed(2);
      const thProb = (theoryProb * 100).toFixed(2);
      return `<tr>
        <td class="mono">|${d.state}⟩</td>
        <td class="mono">${d.count}</td>
        <td class="mono">${obsProb}%</td>
        <td class="mono">${thProb}%</td>
      </tr>`;
    })
    .join("");

  // History
  const top = [...histogram].sort((a, b) => b.count - a.count)[0];
  state.history.unshift({
    time: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit" }),
    module: moduleLabel,
    qubits: config.num_qubits,
    shots: config.shots,
    topState: top ? `|${top.state}⟩ (${top.count})` : "—",
  });
  renderHistory();
}

function renderHistory() {
  if (!state.history.length) {
    els.historyTableBody.innerHTML = `<tr><td colspan="5" class="empty-row">No runs recorded yet.</td></tr>`;
    return;
  }
  els.historyTableBody.innerHTML = state.history
    .map(
      (h) => `<tr>
      <td class="mono">${h.time}</td>
      <td>${h.module}</td>
      <td class="mono">${h.qubits}</td>
      <td class="mono">${h.shots}</td>
      <td class="mono">${h.topState}</td>
    </tr>`
    )
    .join("");
}

/* Module 1: Quantum Coin Flip */
async function runCoinFlip() {
  els.flipCoinBtn.disabled = true;
  els.flipCoinBtn.textContent = "Flipping…";
  const shots = Number(els.coinShotsSelect.value);

  try {
    const res = await fetch("/api/run", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ topology: "hadamard", num_qubits: 1, shots, output_format: "binary" }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || "Simulation error");

    const heads = data.histogram.find((d) => d.state === "0")?.count || 0;
    const tails = data.histogram.find((d) => d.state === "1")?.count || 0;
    const pHeads = (heads / shots) * 100;
    const pTails = (tails / shots) * 100;

    els.coinMetricShots.textContent = shots;
    els.coinHeadsCount.textContent = heads;
    els.coinTailsCount.textContent = tails;
    els.coinHeadsProbText.textContent = `Observed ${pHeads.toFixed(1)}% · Theoretical 50.0%`;
    els.coinTailsProbText.textContent = `Observed ${pTails.toFixed(1)}% · Theoretical 50.0%`;
    els.coinHeadsBar.style.width = `${pHeads}%`;
    els.coinTailsBar.style.width = `${pTails}%`;
    els.coinOutcomeStream.textContent = data.samples
      .slice(0, 80)
      .map((b) => (b === "0" ? "H(0)" : "T(1)"))
      .join("  ");

    renderCircuitSVG(data.circuit, els.coinCircuitWrap);
    updateCircuitAndAnalysis(data, "Coin Flip");
  } finally {
    els.flipCoinBtn.disabled = false;
    els.flipCoinBtn.textContent = "Flip Quantum Coin";
  }
}

/* Module 2: Random Number Generator */
async function runRng() {
  els.runRngBtn.disabled = true;
  els.runRngBtn.textContent = "Generating…";

  try {
    const params = getRngParams();
    const res = await fetch("/api/run", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(params),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || "Simulation error");

    const uniqueMeasured = data.histogram.filter((d) => d.count > 0).length;
    const theoryPct = (100 / Math.pow(2, data.config.num_qubits)).toFixed(2);

    els.rngMetricQubits.textContent = data.config.num_qubits;
    els.rngMetricShots.textContent = data.config.shots;
    els.rngMetricUnique.textContent = `${uniqueMeasured} / ${Math.pow(2, data.config.num_qubits)}`;
    els.rngMetricTheory.textContent = `${theoryPct}%`;
    els.rngOutputStream.textContent = data.samples.join("  ");

    updateCircuitAndAnalysis(data, `RNG (${data.config.topology})`);
  } finally {
    els.runRngBtn.disabled = false;
    els.runRngBtn.textContent = "Generate Numbers";
  }
}

/* Live Circuit Preview when RNG controls change */
async function previewRngCircuit() {
  els.rngQubitsVal.textContent = els.rngQubits.value;
  const res = await fetch("/api/circuit", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(getRngParams()),
  });
  const data = await res.json();
  if (!data.circuit) return;
  const totalGates = Object.values(data.circuit.gate_counts).reduce((a, b) => a + b, 0);
  els.circMetricQubits.textContent = data.circuit.num_qubits;
  els.circMetricDepth.textContent = data.circuit.depth;
  els.circMetricGates.textContent = totalGates;
  els.circMetricTopo.textContent = els.rngTopology.value;
  renderCircuitSVG(data.circuit, els.mainCircuitWrap);
  els.qasmOutput.textContent = data.circuit.qasm;
}

els.rngQubits.addEventListener("input", previewRngCircuit);
els.rngTopology.addEventListener("change", previewRngCircuit);
els.flipCoinBtn.addEventListener("click", runCoinFlip);
els.runRngBtn.addEventListener("click", runRng);

els.exportCsvBtn.addEventListener("click", async () => {
  const res = await fetch("/api/export", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ ...getRngParams(), export_type: "csv" }),
  });
  const blob = await res.blob();
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = "qrandom_samples.csv";
  a.click();
  URL.revokeObjectURL(url);
});

els.copyRngBtn.addEventListener("click", () => {
  if (!state.lastResult) return;
  navigator.clipboard.writeText(state.lastResult.samples.join(", "));
  els.copyRngBtn.textContent = "Copied";
  setTimeout(() => (els.copyRngBtn.textContent = "Copy Sequence"), 1200);
});

els.copyQasmBtn.addEventListener("click", () => {
  navigator.clipboard.writeText(els.qasmOutput.textContent);
  els.copyQasmBtn.textContent = "Copied";
  setTimeout(() => (els.copyQasmBtn.textContent = "Copy OpenQASM"), 1200);
});

els.clearHistoryBtn.addEventListener("click", () => {
  state.history = [];
  renderHistory();
});

/* Initial load */
runCoinFlip();
