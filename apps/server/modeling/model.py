"""Reproducible, interpretable categorical logistic baseline for historical US outcomes."""

import json
import math
from collections import Counter

FEATURE_FIELDS = (
    "degree",
    "major",
    "school_name",
    "result_school_country",
    "undergraduate_school_rank",
    "undergraduate_school_name",
    "undergraduate_major",
    "undergraduate_gpa_rank",
    "graduate_school_name",
    "graduate_major",
    "graduate_gpa_rank",
    "graduate_school_rank",
    "specific_program_name",
    "t_individual_total",
    "g_individual_total",
    "admission_semester",
)
FREE_TEXT_FIELD = "additional_background_info"
MISSING = "__MISSING__"
MIN_CATEGORY_COUNT = 10
SUPPORTED_CATEGORY_LABELS = ("AD小奖", "AD无奖", "Offer", "Reject")
MODEL_VERSION = "admission-risk-logistic-v1"


def clean_category(value):
    if value is None or value == "":
        return MISSING
    return str(value).strip() or MISSING


def any_admission_target(label):
    if label == "Waiting":
        return None
    if label == "Reject":
        return 0
    if label == "Offer" or (isinstance(label, str) and label.startswith("AD")):
        return 1
    raise ValueError("Unknown application_result label: %r" % (label,))


def build_dataset(records):
    dataset = []
    for record in records:
        label = record.get("application_result")
        target = any_admission_target(label)
        if target is None:
            continue
        if record.get(FREE_TEXT_FIELD) is not None:
            raise ValueError("Model input must exclude free-text background")
        sample = {"source_label": label, "any_admission": target}
        sample["admission_year"] = str(record.get("admission_year") or MISSING)
        sample["features"] = {field: clean_category(record.get(field)) for field in FEATURE_FIELDS}
        dataset.append(sample)
    return dataset


def _make_vocabulary(dataset):
    vocabulary = []
    for field in FEATURE_FIELDS:
        counts = Counter(sample["features"][field] for sample in dataset)
        categories = sorted(value for value, count in counts.items() if count >= MIN_CATEGORY_COUNT or value == MISSING)
        vocabulary.extend((field, value) for value in categories)
    return vocabulary


def _active_indices(features, vocabulary):
    category_indexes = {item: index + 1 for index, item in enumerate(vocabulary)}
    active = [0]
    for field in FEATURE_FIELDS:
        category = clean_category(features.get(field))
        index = category_indexes.get((field, category))
        if index is not None:
            active.append(index)
    return active


def _sigmoid(value):
    if value < -35:
        return 0.0
    if value > 35:
        return 1.0
    return 1.0 / (1.0 + math.exp(-value))


def fit_binary_model(dataset):
    if not dataset:
        raise ValueError("Cannot train with no resolved outcomes")
    labels = [sample["any_admission"] for sample in dataset]
    if len(set(labels)) < 2:
        raise ValueError("Binary model requires both admitted and rejected examples")
    vocabulary = _make_vocabulary(dataset)
    vectors = [_active_indices(sample["features"], vocabulary) for sample in dataset]
    weights = [0.0] * (len(vocabulary) + 1)
    learning_rate = 0.2
    regularization = 0.02
    for _ in range(350):
        gradients = [0.0] * len(weights)
        for vector, label in zip(vectors, labels):
            error = _sigmoid(sum(weights[index] for index in vector)) - label
            for index in vector:
                gradients[index] += error
        for index in range(len(weights)):
            penalty = 0.0 if index == 0 else regularization * weights[index]
            weights[index] -= learning_rate * (gradients[index] / len(dataset) + penalty)
    return {
        "modelVersion": MODEL_VERSION,
        "featureFields": list(FEATURE_FIELDS),
        "vocabulary": [list(item) for item in vocabulary],
        "weights": weights,
        "trainingRows": len(dataset),
        "positiveRate": sum(labels) / len(labels),
    }


def predict_probability(model, features):
    active = _active_indices(features, [tuple(item) for item in model["vocabulary"]])
    return _sigmoid(sum(model["weights"][index] for index in active))


def _auc(labels, probabilities):
    positives = sum(labels)
    negatives = len(labels) - positives
    if not positives or not negatives:
        return None
    ordered = sorted(zip(probabilities, labels))
    ranks = {}
    index = 0
    while index < len(ordered):
        end = index + 1
        while end < len(ordered) and ordered[end][0] == ordered[index][0]:
            end += 1
        average_rank = (index + 1 + end) / 2.0
        for position in range(index, end):
            ranks[position] = average_rank
        index = end
    positive_rank_sum = sum(ranks[position] for position, item in enumerate(ordered) if item[1] == 1)
    return (positive_rank_sum - positives * (positives + 1) / 2.0) / (positives * negatives)


def _pr_auc(labels, probabilities):
    positives = sum(labels)
    if not positives:
        return None
    ordered = sorted(zip(probabilities, labels), reverse=True)
    true_positives = 0
    area = 0.0
    previous_recall = 0.0
    for index, (_, label) in enumerate(ordered, 1):
        true_positives += label
        recall = true_positives / positives
        precision = true_positives / index
        area += (recall - previous_recall) * precision
        previous_recall = recall
    return area


def evaluate_binary(model, dataset):
    labels = [sample["any_admission"] for sample in dataset]
    probabilities = [predict_probability(model, sample["features"]) for sample in dataset]
    predictions = [int(probability >= 0.5) for probability in probabilities]
    matrix = {"tn": 0, "fp": 0, "fn": 0, "tp": 0}
    for label, prediction in zip(labels, predictions):
        key = ("tp" if label else "fp") if prediction else ("fn" if label else "tn")
        matrix[key] += 1
    brier = sum((probability - label) ** 2 for probability, label in zip(probabilities, labels)) / len(labels)
    bins = []
    for lower in (0.0, 0.2, 0.4, 0.6, 0.8):
        selected = [(probability, label) for probability, label in zip(probabilities, labels) if lower <= probability < lower + 0.2 or (lower == 0.8 and probability == 1.0)]
        bins.append({"lower": lower, "upper": round(lower + 0.2, 1), "count": len(selected), "meanProbability": _mean([item[0] for item in selected]), "observedRate": _mean([item[1] for item in selected])})
    return {
        "rows": len(dataset),
        "positiveRate": sum(labels) / len(labels),
        "rocAuc": _auc(labels, probabilities),
        "prAuc": _pr_auc(labels, probabilities),
        "confusionMatrixAt0_5": matrix,
        "brierScore": brier,
        "calibrationBins": bins,
    }


def _mean(values):
    return sum(values) / len(values) if values else None


def category_baseline_report(dataset):
    counts = Counter(sample["source_label"] for sample in dataset)
    total = len(dataset)
    return {"rows": total, "labels": {label: {"count": counts.get(label, 0), "rate": counts.get(label, 0) / total} for label in SUPPORTED_CATEGORY_LABELS}}


def read_jsonl(path):
    with open(path, encoding="utf-8") as stream:
        return [json.loads(line) for line in stream if line.strip()]


def write_json(path, value):
    with open(path, "w", encoding="utf-8") as stream:
        json.dump(value, stream, ensure_ascii=False, indent=2, sort_keys=True)
        stream.write("\n")


def fit_category_models(dataset):
    models = {}
    for label in SUPPORTED_CATEGORY_LABELS:
        binary_dataset = [dict(sample, any_admission=int(sample["source_label"] == label)) for sample in dataset]
        models[label] = fit_binary_model(binary_dataset)
    return {"modelVersion": MODEL_VERSION, "labels": list(SUPPORTED_CATEGORY_LABELS), "models": models}


def evaluate_categories(models, dataset):
    confusion = {actual: {predicted: 0 for predicted in models["labels"]} for actual in models["labels"]}
    correct = 0
    for sample in dataset:
        features = sample["features"]
        probabilities = {label: predict_probability(models["models"][label], features) for label in models["labels"]}
        predicted = max(models["labels"], key=lambda label: probabilities[label])
        actual = sample["source_label"]
        confusion[actual][predicted] += 1
        correct += int(actual == predicted)
    return {"rows": len(dataset), "accuracy": correct / len(dataset), "confusionMatrix": confusion}
