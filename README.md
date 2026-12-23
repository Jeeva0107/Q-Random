# Q/RANDOM — Quantum Randomness Simulator

A minimalist, Qiskit-powered quantum randomness simulator built with Python, Flask, and Qiskit Aer.

## Modules

- **Quantum Coin Flip**: Single-qubit Hadamard superposition (`H` → `Measure`) comparing observed `|0⟩` / `|1⟩` probabilities against the 50.0% theoretical baseline.
- **Random Number Generator**: Multi-qubit circuit sampling (`hadamard`, `bell`, `ghz`, `rotation`) with configurable qubits (`1–8`), simulation shots, optional seed, and output formats (`integers`, `binary`, `hex`, `floats`), plus CSV export.
- **Circuit Visualization**: Custom SVG quantum gate diagram, circuit depth, circuit operations count, and OpenQASM 2.0 export.
- **Probability Analysis & History**: Observed vs. theoretical probability chart, measurement counts table, and session run history.

## Tech Stack

- **Backend**: Python 3.12, Flask, Qiskit, Qiskit Aer, NumPy, SciPy
- **Frontend**: HTML, CSS, Vanilla JavaScript, SVG

## Getting Started

```bash
python -m venv .venv
# Windows
.\.venv\Scripts\activate
# macOS / Linux
source .venv/bin/activate

pip install -r requirements.txt
python app.py
```

Open `http://127.0.0.1:5050` in your browser.

## Project Structure

```text
Q-Random/
├── app.py               # Flask web server and REST API endpoints
├── qrng_engine.py       # Qiskit circuit builder and AerSimulator execution
├── requirements.txt     # Python dependencies
├── static/
│   ├── app.js           # Frontend modules, SVG circuit & chart rendering
│   ├── favicon.svg      # 2x2 pastel Q/RANDOM icon
│   └── styles.css       # Editorial warm-cream & pastel theme
└── templates/
    └── index.html       # Single-page application shell
```
