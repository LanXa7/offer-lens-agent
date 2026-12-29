import hashlib
import json
import os
from collections import Counter

from model import (
    MODEL_VERSION, build_dataset, category_baseline_report, evaluate_binary,
    evaluate_categories, fit_binary_model, fit_category_models, read_jsonl, write_json,
)

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "../../.."))
INPUT = os.path.join(ROOT, "data/derived/historical-applications.jsonl")
MANIFEST = os.path.join(ROOT, "data/derived/manifest.json")
OUTPUT = os.path.join(ROOT, "data/derived/admission-risk")


def sha256(path):
    digest = hashlib.sha256()
    with open(path, "rb") as stream:
        for block in iter(lambda: stream.read(65536), b""):
            digest.update(block)
    return digest.hexdigest()


def train():
    records = read_jsonl(INPUT)
    source_manifest = json.load(open(MANIFEST, encoding="utf-8"))
    dataset = build_dataset(records)
    train_rows = [sample for sample in dataset if sample["admission_year"].isdigit() and int(sample["admission_year"]) <= 2022]
    test_rows = [sample for sample in dataset if sample["admission_year"].isdigit() and int(sample["admission_year"]) >= 2023]
    if not train_rows or not test_rows:
        raise ValueError("Temporal split requires labeled rows through 2022 and from 2023 onward")
    binary_model = fit_binary_model(train_rows)
    category_models = fit_category_models(train_rows)
    binary_metrics = evaluate_binary(binary_model, test_rows)
    category_metrics = evaluate_categories(category_models, test_rows)
    labels = Counter(sample["source_label"] for sample in dataset)
    waiting = sum(1 for row in records if row.get("application_result") == "Waiting")
    validation_sufficient = binary_metrics["rows"] >= 100 and binary_metrics["rocAuc"] is not None and binary_metrics["rocAuc"] >= 0.55 and binary_metrics["brierScore"] <= 0.25
    artifacts = {
        "binary-model.json": binary_model,
        "category-models.json": category_models,
        "dataset.json": [{"source_label": sample["source_label"], "any_admission": sample["any_admission"], "admission_year": sample["admission_year"], "features": sample["features"]} for sample in dataset],
        "report.json": {
            "modelVersion": MODEL_VERSION,
            "datasetVersion": source_manifest["datasetVersion"],
            "inputSha256": sha256(INPUT),
            "targetComparison": {
                "anyAdmission": {"positiveLabels": ["Offer", "AD-prefixed labels"], "negativeLabels": ["Reject"], "waitingExcluded": waiting, "counts": {label: labels.get(label, 0) for label in sorted(labels)}, "temporalHoldout": {"trainThroughYear": 2022, "testFromYear": 2023, "trainRows": len(train_rows), "metrics": binary_metrics}},
                "resultCategory": {"labels": sorted(labels), "temporalHoldout": {"trainRows": len(train_rows), "metrics": category_metrics}, "classCounts": category_baseline_report(dataset)["labels"]},
            },
            "featureAudit": [{"field": field, "availableAtPredictionTime": True, "leakageCheck": "Application context available before outcome; outcome, record ID, and free text excluded", "missingHandling": "Explicit __MISSING__ category", "categoryHandling": "One-hot categories with training frequency below 10 mapped to all-zero unknown"} for field in binary_model["featureFields"]],
            "imbalance": {"positiveRate": binary_model["positiveRate"], "handling": "Unweighted logistic loss; report prevalence, PR-AUC, and confusion matrix"},
            "availabilityDecision": {"validatedForScoring": validation_sufficient, "minimumHoldoutRows": 100, "minimumRocAuc": 0.55, "maximumBrierScore": 0.25, "reason": "Temporal holdout sample count, discrimination, and calibration gate"},
            "limitations": ["Historical observational data is self-selected and does not represent all applicants.", "Source outcome definitions are unclear, so all AD-prefixed labels and Offer are treated as admission for the binary comparison.", "No usable prediction-time timestamp exists beyond admission year.", "No group-level fairness or causal interpretation is claimed.", "Unknown and rare categories do not receive learned category effects."],
        },
    }
    os.makedirs(OUTPUT, exist_ok=True)
    for name, value in artifacts.items():
        write_json(os.path.join(OUTPUT, name), value)
    return artifacts["report.json"]


if __name__ == "__main__":
    report = train()
    print(json.dumps({"modelVersion": report["modelVersion"], "validatedForScoring": report["availabilityDecision"]["validatedForScoring"], "binaryMetrics": report["targetComparison"]["anyAdmission"]["temporalHoldout"]["metrics"]}, indent=2))
