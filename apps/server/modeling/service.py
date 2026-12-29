import json
import os
from http.server import BaseHTTPRequestHandler, HTTPServer

from model import MODEL_VERSION, predict_probability

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "../../.."))
MODEL_DIRECTORY = os.path.join(ROOT, "data/derived/admission-risk")


def load_scoring_assets():
    with open(os.path.join(MODEL_DIRECTORY, "binary-model.json"), encoding="utf-8") as stream:
        model = json.load(stream)
    with open(os.path.join(MODEL_DIRECTORY, "report.json"), encoding="utf-8") as stream:
        report = json.load(stream)
    return model, report


def score(model, report, request):
    if not isinstance(request, dict):
        return {"status": "refused", "reason": "invalid_request", "modelVersion": MODEL_VERSION}
    if request.get("modelVersion") not in (None, MODEL_VERSION):
        return {"status": "refused", "reason": "unsupported_model_version", "modelVersion": MODEL_VERSION}
    application = request.get("application")
    if not isinstance(application, dict):
        return {"status": "refused", "reason": "invalid_application", "modelVersion": MODEL_VERSION}
    if application.get("result_school_country") != "美国":
        return {"status": "refused", "reason": "destination_outside_validated_scope", "modelVersion": MODEL_VERSION}
    decision = report["availabilityDecision"]
    if not decision["validatedForScoring"]:
        return {"status": "refused", "reason": "validation_gate_not_met", "modelVersion": MODEL_VERSION}
    probability = predict_probability(model, application)
    known = {(field, value) for field, value in model["vocabulary"]}
    supplied = [(field, application.get(field)) for field in model["featureFields"] if application.get(field) not in (None, "")]
    known_count = sum((field, str(value).strip()) in known for field, value in supplied)
    if len(supplied) < 3:
        return {"status": "refused", "reason": "insufficient_prediction_context", "modelVersion": MODEL_VERSION}
    if known_count == 0:
        return {"status": "refused", "reason": "outside_training_category_support", "modelVersion": MODEL_VERSION}
    confidence = "moderate" if known_count >= 3 and len(supplied) >= 5 else "low"
    return {
        "status": "scored",
        "modelVersion": MODEL_VERSION,
        "admissionReferenceProbability": probability,
        "confidence": confidence,
        "evidence": {"temporalHoldoutRows": report["targetComparison"]["anyAdmission"]["temporalHoldout"]["metrics"]["rows"], "rocAuc": report["targetComparison"]["anyAdmission"]["temporalHoldout"]["metrics"]["rocAuc"], "brierScore": report["targetComparison"]["anyAdmission"]["temporalHoldout"]["metrics"]["brierScore"], "knownFeatureCount": known_count, "suppliedFeatureCount": len(supplied)},
    }


class Handler(BaseHTTPRequestHandler):
    def do_POST(self):
        if self.path != "/v1/score":
            self.send_error(404)
            return
        try:
            body = self.rfile.read(int(self.headers.get("Content-Length", "0")))
            result = score(self.server.model, self.server.report, json.loads(body.decode("utf-8")))
        except (ValueError, UnicodeDecodeError, json.JSONDecodeError):
            result = {"status": "refused", "reason": "invalid_json", "modelVersion": MODEL_VERSION}
        payload = json.dumps(result, ensure_ascii=False).encode("utf-8")
        self.send_response(200)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(payload)))
        self.end_headers()
        self.wfile.write(payload)

    def log_message(self, format, *args):
        return


def serve():
    model, report = load_scoring_assets()
    server = HTTPServer((os.environ.get("MODEL_HOST", "127.0.0.1"), int(os.environ.get("MODEL_PORT", "8091"))), Handler)
    server.model = model
    server.report = report
    server.serve_forever()


if __name__ == "__main__":
    serve()
