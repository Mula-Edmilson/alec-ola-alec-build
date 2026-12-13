"""Acceptance benchmark: real pinned model, synthetic texts, loopback only."""
import json
import os
import subprocess
import sys
import threading
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from time import perf_counter
from pathlib import Path

import torch
from transformers import AutoModel, AutoTokenizer

MODEL = "intfloat/multilingual-e5-small"
REVISION = "fd1525a9fd15316a2d503bf26ab031a61d056e98"
torch.set_num_threads(2)
tokenizer = AutoTokenizer.from_pretrained(MODEL, revision=REVISION, trust_remote_code=False)
model = AutoModel.from_pretrained(MODEL, revision=REVISION, trust_remote_code=False, use_safetensors=True).eval()

class Handler(BaseHTTPRequestHandler):
    def do_POST(self):
        try:
            if self.path != "/v1/embeddings":
                self.send_error(404)
                return
            length = int(self.headers.get("Content-Length", 0))
            if not 0 < length <= 65536:
                self.send_error(413)
                return
            req = json.loads(self.rfile.read(length))
            inputs = req["input"]
            if req["model"] != MODEL or not 2 <= len(inputs) <= 25:
                raise ValueError("invalid request")
            if not inputs[0].startswith("query: ") or not all(x.startswith("passage: ") for x in inputs[1:]):
                raise ValueError("missing E5 prefixes")
            tokens = tokenizer(inputs, max_length=512, padding=True, truncation=True, return_tensors="pt")
            with torch.inference_mode():
                hidden = model(**tokens).last_hidden_state
                mask = tokens["attention_mask"].unsqueeze(-1)
                vectors = torch.nn.functional.normalize((hidden * mask).sum(1) / mask.sum(1), p=2, dim=1)
            data = json.dumps({"data": [{"index": i, "embedding": v} for i, v in enumerate(vectors.tolist())]}).encode()
            self.send_response(200)
            self.send_header("Content-Type", "application/json")
            self.send_header("Content-Length", str(len(data)))
            self.end_headers()
            self.wfile.write(data)
        except Exception:
            self.send_error(500)

server = ThreadingHTTPServer(("127.0.0.1", 0), Handler)
thread = threading.Thread(target=server.serve_forever, daemon=True)
thread.start()
try:
    env = dict(os.environ, ALEC_BENCHMARK_PORT=str(server.server_port))
    result = subprocess.run(["node", str(Path(__file__).with_name("memory-acceptance.mjs"))], env=env, check=True, timeout=120)
finally:
    server.shutdown()
    server.server_close()
