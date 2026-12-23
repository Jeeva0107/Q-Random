"""Qiskit-based Quantum Random Number Generator (QRNG) engine and statistical diagnostics."""

from __future__ import annotations

import math
from typing import Any

import numpy as np
from qiskit import QuantumCircuit, transpile
from qiskit.qasm2 import dumps as qasm2_dumps
from qiskit_aer import AerSimulator
from qiskit_aer.noise import NoiseModel, depolarizing_error, ReadoutError
from scipy import stats


SUPPORTED_TOPOLOGIES = ("hadamard", "bell", "ghz", "rotation")
SUPPORTED_FORMATS = ("binary", "hex", "integers", "floats")


def build_qrng_circuit(
    topology: str = "hadamard",
    num_qubits: int = 4,
    theta: float = math.pi / 2,
    phi: float = 0.0,
) -> QuantumCircuit:
    """Construct a Qiskit QuantumCircuit for the requested entropy topology."""
    if topology not in SUPPORTED_TOPOLOGIES:
        raise ValueError(f"Unsupported topology '{topology}'. Choose from {SUPPORTED_TOPOLOGIES}.")
    if not 1 <= num_qubits <= 12:
        raise ValueError("num_qubits must be between 1 and 12.")

    qc = QuantumCircuit(num_qubits, num_qubits, name=f"qrng_{topology}")

    if topology == "hadamard":
        for q in range(num_qubits):
            qc.h(q)
    elif topology == "bell":
        for q in range(0, num_qubits - 1, 2):
            qc.h(q)
            qc.cx(q, q + 1)
        if num_qubits % 2 == 1:
            qc.h(num_qubits - 1)
    elif topology == "ghz":
        qc.h(0)
        for q in range(num_qubits - 1):
            qc.cx(q, q + 1)
    elif topology == "rotation":
        for q in range(num_qubits):
            qc.ry(float(theta), q)
            if abs(phi) > 1e-9:
                qc.rz(float(phi), q)

    qc.barrier()
    qc.measure(range(num_qubits), range(num_qubits))
    return qc


def build_nisq_noise_model(depol_1q: float = 0.008, depol_2q: float = 0.02, readout_err: float = 0.015) -> NoiseModel:
    """Create a realistic NISQ-era depolarizing + readout noise model."""
    noise_model = NoiseModel()
    err_1q = depolarizing_error(depol_1q, 1)
    err_2q = depolarizing_error(depol_2q, 2)
    noise_model.add_all_qubit_quantum_error(err_1q, ["h", "ry", "rz", "x", "sx"])
    noise_model.add_all_qubit_quantum_error(err_2q, ["cx"])

    ro_err = ReadoutError([[1 - readout_err, readout_err], [readout_err, 1 - readout_err]])
    noise_model.add_all_qubit_readout_error(ro_err)
    return noise_model


def serialize_circuit(qc: QuantumCircuit) -> dict[str, Any]:
    """Extract a clean gate-by-gate representation for SVG circuit rendering."""
    qubit_map = {q: idx for idx, q in enumerate(qc.qubits)}
    clbit_map = {c: idx for idx, c in enumerate(qc.clbits)}

    columns: list[list[dict[str, Any]]] = []
    # Track next available column per qubit wire
    wire_col = [0] * qc.num_qubits

    for instr in qc.data:
        op = instr.operation
        name = op.name
        if name == "barrier":
            col_idx = max(wire_col) if wire_col else 0
            for i in range(qc.num_qubits):
                wire_col[i] = col_idx + 1
            while len(columns) <= col_idx:
                columns.append([])
            columns[col_idx].append({"type": "barrier", "qubits": list(range(qc.num_qubits))})
            continue

        q_indices = [qubit_map[q] for q in instr.qubits]
        c_indices = [clbit_map[c] for c in instr.clbits]

        span_min = min(q_indices)
        span_max = max(q_indices)
        col_idx = max(wire_col[span_min : span_max + 1])

        while len(columns) <= col_idx:
            columns.append([])

        params = [round(float(p), 4) for p in op.params] if op.params else []
        columns[col_idx].append(
            {
                "type": name,
                "qubits": q_indices,
                "clbits": c_indices,
                "params": params,
            }
        )

        for idx in range(span_min, span_max + 1):
            wire_col[idx] = col_idx + 1

    gate_counts = {str(k): int(v) for k, v in qc.count_ops().items() if k != "barrier"}

    return {
        "num_qubits": qc.num_qubits,
        "num_clbits": qc.num_clbits,
        "depth": qc.depth(),
        "gate_counts": gate_counts,
        "columns": columns,
        "qasm": qasm2_dumps(qc),
    }


def _monobit_test(bits: np.ndarray) -> dict[str, float]:
    """NIST SP 800-22 style frequency (monobit) test."""
    n = len(bits)
    if n == 0:
        return {"ones_ratio": 0.0, "p_value": 1.0}
    ones = int(np.sum(bits))
    s_obs = abs(2 * ones - n) / math.sqrt(n)
    p_val = float(math.erfc(s_obs / math.sqrt(2)))
    return {
        "ones_ratio": round(ones / n, 6),
        "p_value": round(p_val, 6),
    }


def _runs_test(bits: np.ndarray) -> dict[str, float]:
    """NIST SP 800-22 style runs test for bit oscillation."""
    n = len(bits)
    if n < 2:
        return {"runs": 0, "p_value": 1.0}
    pi = float(np.mean(bits))
    tau = 2.0 / math.sqrt(n)
    if abs(pi - 0.5) >= tau:
        return {"runs": 0, "p_value": 0.0}
    transitions = int(np.sum(bits[1:] != bits[:-1])) + 1
    denom = 2.0 * math.sqrt(2.0 * n) * pi * (1.0 - pi)
    if denom == 0:
        return {"runs": transitions, "p_value": 0.0}
    p_val = float(math.erfc(abs(transitions - 2.0 * n * pi * (1.0 - pi)) / denom))
    return {"runs": transitions, "p_value": round(p_val, 6)}


def _autocorrelation(bits: np.ndarray, max_lag: int = 8) -> list[dict[str, float]]:
    """Compute serial autocorrelation for lags 1..max_lag."""
    n = len(bits)
    if n <= max_lag + 1:
        return [{"lag": lag, "correlation": 0.0} for lag in range(1, max_lag + 1)]
    centered = bits.astype(float) - np.mean(bits)
    var = float(np.var(centered))
    results = []
    for lag in range(1, max_lag + 1):
        if var < 1e-12:
            corr = 0.0
        else:
            corr = float(np.mean(centered[:-lag] * centered[lag:]) / var)
        results.append({"lag": lag, "correlation": round(corr, 5)})
    return results


def compute_diagnostics(
    memory: list[str],
    counts: dict[str, int],
    num_qubits: int,
    shots: int,
) -> dict[str, Any]:
    """Compute information-theoretic and statistical randomness diagnostics."""
    num_states = 2**num_qubits
    probs = np.array(list(counts.values()), dtype=float) / shots

    shannon_entropy = float(-np.sum(probs * np.log2(probs + 1e-15)))
    max_entropy = float(num_qubits)
    efficiency = shannon_entropy / max_entropy if max_entropy > 0 else 0.0
    min_entropy = float(-np.log2(np.max(probs))) if len(probs) > 0 else 0.0

    # Chi-square against uniform over all 2^n states (when num_qubits <= 10)
    if num_qubits <= 10:
        observed = np.array([counts.get(format(i, f"0{num_qubits}b"), 0) for i in range(num_states)], dtype=float)
        expected = np.full(num_states, shots / num_states, dtype=float)
        chi2_stat, chi2_p = stats.chisquare(observed, f_exp=expected)
    else:
        chi2_stat, chi2_p = 0.0, 1.0

    # Flatten measured bitstrings into a 1D bit array for bitstream tests
    bit_chars = "".join(memory)
    bits = np.fromiter((1 if c == "1" else 0 for c in bit_chars), dtype=np.int8)

    monobit = _monobit_test(bits)
    runs = _runs_test(bits)
    autocorr = _autocorrelation(bits, max_lag=8)

    # Per-qubit marginal P(1)
    bit_matrix = np.array([[int(b) for b in s] for s in memory], dtype=np.int8)
    # Qiskit bitstrings are big-endian (q_{n-1} ... q_0)
    per_qubit_ones = []
    for q in range(num_qubits):
        col = bit_matrix[:, num_qubits - 1 - q]
        per_qubit_ones.append({"qubit": q, "p_one": round(float(np.mean(col)), 5)})

    return {
        "shannon_entropy": round(shannon_entropy, 5),
        "max_entropy": round(max_entropy, 2),
        "entropy_efficiency": round(efficiency, 5),
        "min_entropy": round(min_entropy, 5),
        "chi_square": {
            "statistic": round(float(chi2_stat), 4),
            "p_value": round(float(chi2_p), 6),
        },
        "monobit": monobit,
        "runs": runs,
        "autocorrelation": autocorr,
        "per_qubit_ones": per_qubit_ones,
        "total_bits": int(len(bits)),
    }


def format_samples(memory: list[str], num_qubits: int, output_format: str) -> list[Any]:
    """Convert raw Qiskit bitstrings into the requested output representation."""
    if output_format not in SUPPORTED_FORMATS:
        raise ValueError(f"Unsupported format '{output_format}'. Choose from {SUPPORTED_FORMATS}.")

    if output_format == "binary":
        return memory
    if output_format == "integers":
        return [int(b, 2) for b in memory]
    if output_format == "hex":
        width = max(1, math.ceil(num_qubits / 4))
        return [f"0x{int(b, 2):0{width}x}" for b in memory]
    # floats in [0, 1)
    denom = float(2**num_qubits)
    return [round(int(b, 2) / denom, 6) for b in memory]


def run_qrng_experiment(
    topology: str = "hadamard",
    num_qubits: int = 4,
    shots: int = 1024,
    output_format: str = "binary",
    theta: float = math.pi / 2,
    phi: float = 0.0,
    use_noise: bool = False,
    seed: int | None = None,
) -> dict[str, Any]:
    """Execute a Qiskit QRNG experiment and return circuit, samples, histogram, and diagnostics."""
    if not 16 <= shots <= 8192:
        raise ValueError("shots must be between 16 and 8192.")

    qc = build_qrng_circuit(topology=topology, num_qubits=num_qubits, theta=theta, phi=phi)

    noise_model = build_nisq_noise_model() if use_noise else None
    simulator = AerSimulator(noise_model=noise_model) if noise_model else AerSimulator()

    compiled = transpile(qc, simulator)
    run_kwargs: dict[str, Any] = {"shots": shots, "memory": True}
    if seed is not None:
        run_kwargs["seed_simulator"] = int(seed)

    result = simulator.run(compiled, **run_kwargs).result()
    memory = result.get_memory(compiled)
    counts = result.get_counts(compiled)

    # Build sorted histogram (all states for <= 6 qubits, top 32 for > 6 qubits)
    if num_qubits <= 6:
        histogram = [
            {
                "state": format(i, f"0{num_qubits}b"),
                "count": int(counts.get(format(i, f"0{num_qubits}b"), 0)),
            }
            for i in range(2**num_qubits)
        ]
    else:
        sorted_items = sorted(counts.items(), key=lambda kv: (-kv[1], kv[0]))[:32]
        histogram = [{"state": k, "count": int(v)} for k, v in sorted_items]

    formatted = format_samples(memory, num_qubits, output_format)
    diagnostics = compute_diagnostics(memory, counts, num_qubits, shots)
    circuit_data = serialize_circuit(qc)

    return {
        "config": {
            "topology": topology,
            "num_qubits": num_qubits,
            "shots": shots,
            "output_format": output_format,
            "theta": round(theta, 5),
            "phi": round(phi, 5),
            "use_noise": use_noise,
            "seed": seed,
            "backend": "aer_simulator_noisy" if use_noise else "aer_simulator_ideal",
        },
        "circuit": circuit_data,
        "histogram": histogram,
        "expected_count": round(shots / (2**num_qubits), 2),
        "samples": formatted[:256],
        "total_samples": len(formatted),
        "diagnostics": diagnostics,
    }
