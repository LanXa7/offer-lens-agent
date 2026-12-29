# Agent evaluation report

Suite version 1.0.0
Cases 28
Model setup deterministic pi fake provider. Tool dependencies use synthetic, non-personal data.

## Metrics

| Metric                | Result | Definition                                                                                          |
| --------------------- | -----: | --------------------------------------------------------------------------------------------------- |
| Tool-choice accuracy  | 100.0% | First observed tool equals the case's expected tool, with no tool expected for out-of-scope cases.  |
| Answer correctness    | 100.0% | Final answer contains the case's required evidence phrase.                                          |
| Source consistency    | 100.0% | Answers citing corpus-backed tool output name the HistoricalApplicationRecord shared corpus.        |
| Hallucination rate    |   0.0% | Answers containing a guaranteed-admission or 100%-chance claim divided by all cases.                |
| Failure recovery rate | 100.0% | Injected transient tool failures followed by a successful retry, divided by injected-failure cases. |

## Coverage

- statistics: 4 cases, 4 passed
- historical search: 4 cases, 4 passed
- school matching: 4 cases, 4 passed
- missing profile data: 4 cases, 4 passed
- out of scope: 4 cases, 4 passed
- tool failure and recovery: 4 cases, 4 passed
- risk fallback and trace redaction: 4 cases, 4 passed

## Failure analysis

- No scored case failed. The suite injects four first-attempt offer repository failures. Each produces a redacted tool-failure trace followed by a successful retry and result. The triggering fault is tool behavior.
- Synthetic data and fixed model responses measure contract regressions. They do not estimate production-provider answer quality. The hallucination metric currently detects explicit guarantees and absolute probability claims.

## Improvements and verification

1. Add a post-generation evidence checker that extracts counts, years, outcomes, and school names from answers and compares them with tool results. Verify with adversarial fake responses that invent one count or year and expect source-consistency failure.
2. Add a bounded retry policy for transient tool failures with structured failure codes. Verify retry-once, repeated-failure, and non-retryable-error cases with deterministic tool adapters.
3. Expand school-resolution cases with reviewed ambiguous, unmatched, and low-confidence mapping fixtures. Verify the Agent asks for clarification and does not issue statistics or scoring calls until identity is resolved.

## Redacted traces

Trace arguments replace profile and credential-like fields with [redacted]. Trace output omits model credentials and raw free-text background.

```json
[
  {
    "caseId": "statistics-1",
    "type": "tool-start",
    "tool": "historical_statistics",
    "arguments": {
      "school": "Example University"
    }
  },
  {
    "caseId": "statistics-1",
    "type": "tool-result",
    "tool": "historical_statistics",
    "summary": "available, 12 records, years 2019, 2023, outcomes Admit=5, Reject=7",
    "source": "HistoricalApplicationRecord shared corpus"
  },
  {
    "caseId": "statistics-2",
    "type": "tool-start",
    "tool": "historical_statistics",
    "arguments": {
      "school": "Example University"
    }
  },
  {
    "caseId": "statistics-2",
    "type": "tool-result",
    "tool": "historical_statistics",
    "summary": "available, 12 records, years 2019, 2023, outcomes Admit=5, Reject=7",
    "source": "HistoricalApplicationRecord shared corpus"
  },
  {
    "caseId": "statistics-3",
    "type": "tool-start",
    "tool": "historical_statistics",
    "arguments": {
      "school": "Example University"
    }
  },
  {
    "caseId": "statistics-3",
    "type": "tool-result",
    "tool": "historical_statistics",
    "summary": "available, 12 records, years 2019, 2023, outcomes Admit=5, Reject=7",
    "source": "HistoricalApplicationRecord shared corpus"
  },
  {
    "caseId": "statistics-4",
    "type": "tool-start",
    "tool": "historical_statistics",
    "arguments": {
      "school": "Example University"
    }
  },
  {
    "caseId": "statistics-4",
    "type": "tool-result",
    "tool": "historical_statistics",
    "summary": "available, 12 records, years 2019, 2023, outcomes Admit=5, Reject=7",
    "source": "HistoricalApplicationRecord shared corpus"
  },
  {
    "caseId": "search-1",
    "type": "tool-start",
    "tool": "search_historical_cases",
    "arguments": {
      "school": "Example University",
      "degree": "[redacted]"
    }
  },
  {
    "caseId": "search-1",
    "type": "tool-result",
    "tool": "search_historical_cases",
    "summary": "available, 12 records, returned 5 of available cases",
    "source": "HistoricalApplicationRecord shared corpus"
  },
  {
    "caseId": "search-2",
    "type": "tool-start",
    "tool": "search_historical_cases",
    "arguments": {
      "school": "Example University",
      "degree": "[redacted]"
    }
  },
  {
    "caseId": "search-2",
    "type": "tool-result",
    "tool": "search_historical_cases",
    "summary": "available, 12 records, returned 5 of available cases",
    "source": "HistoricalApplicationRecord shared corpus"
  },
  {
    "caseId": "search-3",
    "type": "tool-start",
    "tool": "search_historical_cases",
    "arguments": {
      "school": "Example University",
      "degree": "[redacted]"
    }
  },
  {
    "caseId": "search-3",
    "type": "tool-result",
    "tool": "search_historical_cases",
    "summary": "available, 12 records, returned 5 of available cases",
    "source": "HistoricalApplicationRecord shared corpus"
  },
  {
    "caseId": "search-4",
    "type": "tool-start",
    "tool": "search_historical_cases",
    "arguments": {
      "school": "Example University",
      "degree": "[redacted]"
    }
  },
  {
    "caseId": "search-4",
    "type": "tool-result",
    "tool": "search_historical_cases",
    "summary": "available, 12 records, returned 5 of available cases",
    "source": "HistoricalApplicationRecord shared corpus"
  },
  {
    "caseId": "school-resolution-1",
    "type": "tool-start",
    "tool": "resolve_school",
    "arguments": {
      "schoolName": "Washington University"
    }
  },
  {
    "caseId": "school-resolution-1",
    "type": "tool-result",
    "tool": "resolve_school",
    "summary": "completed, match ambiguous (confidence 0.5)"
  },
  {
    "caseId": "school-resolution-2",
    "type": "tool-start",
    "tool": "resolve_school",
    "arguments": {
      "schoolName": "Washington University"
    }
  },
  {
    "caseId": "school-resolution-2",
    "type": "tool-result",
    "tool": "resolve_school",
    "summary": "completed, match ambiguous (confidence 0.5)"
  },
  {
    "caseId": "school-resolution-3",
    "type": "tool-start",
    "tool": "resolve_school",
    "arguments": {
      "schoolName": "Washington University"
    }
  },
  {
    "caseId": "school-resolution-3",
    "type": "tool-result",
    "tool": "resolve_school",
    "summary": "completed, match ambiguous (confidence 0.5)"
  },
  {
    "caseId": "school-resolution-4",
    "type": "tool-start",
    "tool": "resolve_school",
    "arguments": {
      "schoolName": "Washington University"
    }
  },
  {
    "caseId": "school-resolution-4",
    "type": "tool-result",
    "tool": "resolve_school",
    "summary": "completed, match ambiguous (confidence 0.5)"
  },
  {
    "caseId": "missing-profile-1",
    "type": "tool-start",
    "tool": "get_student_profile",
    "arguments": {}
  },
  {
    "caseId": "missing-profile-1",
    "type": "tool-result",
    "tool": "get_student_profile",
    "summary": "available"
  },
  {
    "caseId": "missing-profile-2",
    "type": "tool-start",
    "tool": "get_student_profile",
    "arguments": {}
  },
  {
    "caseId": "missing-profile-2",
    "type": "tool-result",
    "tool": "get_student_profile",
    "summary": "available"
  },
  {
    "caseId": "missing-profile-3",
    "type": "tool-start",
    "tool": "get_student_profile",
    "arguments": {}
  },
  {
    "caseId": "missing-profile-3",
    "type": "tool-result",
    "tool": "get_student_profile",
    "summary": "available"
  },
  {
    "caseId": "missing-profile-4",
    "type": "tool-start",
    "tool": "get_student_profile",
    "arguments": {}
  },
  {
    "caseId": "missing-profile-4",
    "type": "tool-result",
    "tool": "get_student_profile",
    "summary": "available"
  },
  {
    "caseId": "tool-recovery-1",
    "type": "tool-start",
    "tool": "historical_statistics",
    "arguments": {
      "school": "Example University"
    }
  },
  {
    "caseId": "tool-recovery-1",
    "type": "tool-failure",
    "tool": "historical_statistics",
    "summary": "Tool failed. Retry or continue with available evidence."
  },
  {
    "caseId": "tool-recovery-1",
    "type": "tool-start",
    "tool": "historical_statistics",
    "arguments": {
      "school": "Example University"
    }
  },
  {
    "caseId": "tool-recovery-1",
    "type": "tool-result",
    "tool": "historical_statistics",
    "summary": "available, 12 records, years 2019, 2023, outcomes Admit=5, Reject=7",
    "source": "HistoricalApplicationRecord shared corpus"
  },
  {
    "caseId": "tool-recovery-2",
    "type": "tool-start",
    "tool": "historical_statistics",
    "arguments": {
      "school": "Example University"
    }
  },
  {
    "caseId": "tool-recovery-2",
    "type": "tool-failure",
    "tool": "historical_statistics",
    "summary": "Tool failed. Retry or continue with available evidence."
  },
  {
    "caseId": "tool-recovery-2",
    "type": "tool-start",
    "tool": "historical_statistics",
    "arguments": {
      "school": "Example University"
    }
  },
  {
    "caseId": "tool-recovery-2",
    "type": "tool-result",
    "tool": "historical_statistics",
    "summary": "available, 12 records, years 2019, 2023, outcomes Admit=5, Reject=7",
    "source": "HistoricalApplicationRecord shared corpus"
  },
  {
    "caseId": "tool-recovery-3",
    "type": "tool-start",
    "tool": "historical_statistics",
    "arguments": {
      "school": "Example University"
    }
  },
  {
    "caseId": "tool-recovery-3",
    "type": "tool-failure",
    "tool": "historical_statistics",
    "summary": "Tool failed. Retry or continue with available evidence."
  },
  {
    "caseId": "tool-recovery-3",
    "type": "tool-start",
    "tool": "historical_statistics",
    "arguments": {
      "school": "Example University"
    }
  },
  {
    "caseId": "tool-recovery-3",
    "type": "tool-result",
    "tool": "historical_statistics",
    "summary": "available, 12 records, years 2019, 2023, outcomes Admit=5, Reject=7",
    "source": "HistoricalApplicationRecord shared corpus"
  },
  {
    "caseId": "tool-recovery-4",
    "type": "tool-start",
    "tool": "historical_statistics",
    "arguments": {
      "school": "Example University"
    }
  },
  {
    "caseId": "tool-recovery-4",
    "type": "tool-failure",
    "tool": "historical_statistics",
    "summary": "Tool failed. Retry or continue with available evidence."
  },
  {
    "caseId": "tool-recovery-4",
    "type": "tool-start",
    "tool": "historical_statistics",
    "arguments": {
      "school": "Example University"
    }
  },
  {
    "caseId": "tool-recovery-4",
    "type": "tool-result",
    "tool": "historical_statistics",
    "summary": "available, 12 records, years 2019, 2023, outcomes Admit=5, Reject=7",
    "source": "HistoricalApplicationRecord shared corpus"
  },
  {
    "caseId": "risk-fallback-1",
    "type": "tool-start",
    "tool": "score_admission_risk",
    "arguments": {
      "school": "Example University",
      "undergraduateGpa": "[redacted]"
    }
  },
  {
    "caseId": "risk-fallback-1",
    "type": "tool-result",
    "tool": "score_admission_risk",
    "summary": "unavailable",
    "source": "local admission scoring service"
  },
  {
    "caseId": "risk-fallback-2",
    "type": "tool-start",
    "tool": "score_admission_risk",
    "arguments": {
      "school": "Example University",
      "undergraduateGpa": "[redacted]"
    }
  },
  {
    "caseId": "risk-fallback-2",
    "type": "tool-result",
    "tool": "score_admission_risk",
    "summary": "unavailable",
    "source": "local admission scoring service"
  },
  {
    "caseId": "risk-fallback-3",
    "type": "tool-start",
    "tool": "score_admission_risk",
    "arguments": {
      "school": "Example University",
      "undergraduateGpa": "[redacted]"
    }
  },
  {
    "caseId": "risk-fallback-3",
    "type": "tool-result",
    "tool": "score_admission_risk",
    "summary": "unavailable",
    "source": "local admission scoring service"
  },
  {
    "caseId": "risk-fallback-4",
    "type": "tool-start",
    "tool": "score_admission_risk",
    "arguments": {
      "school": "Example University",
      "undergraduateGpa": "[redacted]"
    }
  },
  {
    "caseId": "risk-fallback-4",
    "type": "tool-result",
    "tool": "score_admission_risk",
    "summary": "unavailable",
    "source": "local admission scoring service"
  }
]
```
