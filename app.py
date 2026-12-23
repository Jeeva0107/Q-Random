"""Flask web server for the Q-Random Qiskit research workbench."""

from __future__ import annotations

import csv
import io
import math
from typing import Any

from flask import Flask, Response, jsonify, render_template, request

from qrng_engine import (
    SUPPORTED_FORMATS,
    SUPPORTED_TOPOLOGIES,
    build_qrng_circuit,
    run_qrng_experiment,
    serialize_circuit,
)

app = Flask(__name__)


def _parse_params(payload: dict[str, Any]) -> dict[str, Any]:
    topology = str(payload.get("topology", "hadamard")).lower()
    if topology not in SUPPORTED_TOPOLOGIES:
        topology = "hadamard"

    num_qubits = max(1, min(12, int(payload.get("num_qubits", 4))))
    shots = max(16, min(8192, int(payload.get("shots", 1024))))
    output_format = str(payload.get("output_format", "binary")).lower()
    if output_format not in SUPPORTED_FORMATS:
        output_format = "binary"

    theta = float(payload.get("theta", math.pi / 2))
    phi = float(payload.get("phi", 0.0))
    use_noise = bool(payload.get("use_noise", False))

    raw_seed = payload.get("seed", None)
    seed = int(raw_seed) if raw_seed not in (None, "", "null") else None

    return {
        "topology": topology,
        "num_qubits": num_qubits,
        "shots": shots,
        "output_format": output_format,
        "theta": theta,
        "phi": phi,
        "use_noise": use_noise,
        "seed": seed,
    }


@app.route("/")
def index() -> str:
    return render_template("index.html")


@app.route("/api/health")
def health() -> Response:
    return jsonify({"status": "ok", "engine": "qiskit-aer"})


@app.route("/api/circuit", methods=["POST"])
def preview_circuit() -> Response:
    payload = request.get_json(silent=True) or {}
    params = _parse_params(payload)
    qc = build_qrng_circuit(
        topology=params["topology"],
        num_qubits=params["num_qubits"],
        theta=params["theta"],
        phi=params["phi"],
    )
    return jsonify({"circuit": serialize_circuit(qc)})


@app.route("/api/run", methods=["POST"])
def run_experiment() -> Response:
    payload = request.get_json(silent=True) or {}
    try:
        params = _parse_params(payload)
        result = run_qrng_experiment(**params)
        return jsonify(result)
    except Exception as exc:
        return jsonify({"error": str(exc)}), 400


@app.route("/api/export", methods=["POST"])
def export_samples() -> Response:
    payload = request.get_json(silent=True) or {}
    export_type = str(payload.get("export_type", "csv")).lower()
    params = _parse_params(payload)
    result = run_qrng_experiment(**params)
    samples = result["samples"]

    if export_type == "json":
        return Response(
            jsonify(result).get_data(as_text=True),
            mimetype="application/json",
            headers={"Content-Disposition": "attachment; filename=qrandom_experiment.json"},
        )

    buf = io.StringIO()
    writer = csv.writer(buf)
    writer.writerow(["index", "value", "format", "topology", "qubits"])
    for idx, val in enumerate(samples):
        writer.writerow([idx, val, params["output_format"], params["topology"], params["num_qubits"]])

    return Response(
        buf.getvalue(),
        mimetype="text/csv",
        headers={"Content-Disposition": "attachment; filename=qrandom_samples.csv"},
    )


if __name__ == "__main__":
    app.run(host="127.0.0.1", port=5050, debug=False)
