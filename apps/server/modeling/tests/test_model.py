import os
import sys
import unittest

sys.path.insert(0, os.path.dirname(os.path.dirname(__file__)))
from model import FEATURE_FIELDS, any_admission_target, build_dataset, fit_binary_model, predict_probability
from service import score


class ModelContractTests(unittest.TestCase):
    def test_waiting_is_unresolved_and_original_labels_are_preserved(self):
        records = [
            {"application_result": "Offer", "admission_year": "2021", "degree": "MS"},
            {"application_result": "Reject", "admission_year": "2021", "degree": "MS"},
            {"application_result": "Waiting", "admission_year": "2021", "degree": "MS"},
        ]
        dataset = build_dataset(records)
        self.assertEqual([item["source_label"] for item in dataset], ["Offer", "Reject"])
        self.assertEqual([item["any_admission"] for item in dataset], [1, 0])
        self.assertEqual(any_admission_target("AD小奖"), 1)

    def test_prediction_features_exclude_outcomes_ids_and_free_text(self):
        self.assertNotIn("application_result", FEATURE_FIELDS)
        self.assertNotIn("id", FEATURE_FIELDS)
        self.assertNotIn("additional_background_info", FEATURE_FIELDS)

    def test_training_is_deterministic_and_probabilities_are_bounded(self):
        records = [
            {"application_result": "Offer", "admission_year": "2021", "degree": "MS", "major": "CS"},
            {"application_result": "Reject", "admission_year": "2021", "degree": "MS", "major": "History"},
            {"application_result": "Offer", "admission_year": "2022", "degree": "MS", "major": "CS"},
            {"application_result": "Reject", "admission_year": "2022", "degree": "MS", "major": "History"},
        ]
        dataset = build_dataset(records)
        first = fit_binary_model(dataset)
        second = fit_binary_model(dataset)
        self.assertEqual(first, second)
        probability = predict_probability(first, {"degree": "MS", "major": "CS"})
        self.assertGreaterEqual(probability, 0)
        self.assertLessEqual(probability, 1)

    def test_scoring_refuses_non_us_and_unseen_category_requests(self):
        records = [
            {"application_result": "Offer", "admission_year": "2021", "degree": "MS", "major": "CS"},
            {"application_result": "Reject", "admission_year": "2021", "degree": "MS", "major": "History"},
            {"application_result": "Offer", "admission_year": "2022", "degree": "MS", "major": "CS"},
            {"application_result": "Reject", "admission_year": "2022", "degree": "MS", "major": "History"},
        ]
        model = fit_binary_model(build_dataset(records))
        report = {"availabilityDecision": {"validatedForScoring": True}, "targetComparison": {"anyAdmission": {"temporalHoldout": {"metrics": {"rows": 120, "rocAuc": 0.6, "brierScore": 0.2}}}}}
        response = score(model, report, {"application": {"result_school_country": "Canada"}})
        self.assertEqual(response["status"], "refused")
        self.assertEqual(response["reason"], "destination_outside_validated_scope")

    def test_scoring_refuses_insufficient_prediction_context(self):
        model = fit_binary_model(build_dataset([
            {"application_result": "Offer", "admission_year": "2021", "degree": "MS"},
            {"application_result": "Reject", "admission_year": "2021", "degree": "BS"},
        ]))
        report = {"availabilityDecision": {"validatedForScoring": True}, "targetComparison": {"anyAdmission": {"temporalHoldout": {"metrics": {"rows": 120, "rocAuc": 0.6, "brierScore": 0.2}}}}}
        response = score(model, report, {"application": {"result_school_country": "美国", "degree": "MS"}})
        self.assertEqual(response["status"], "refused")
        self.assertEqual(response["reason"], "insufficient_prediction_context")


if __name__ == "__main__":
    unittest.main()
