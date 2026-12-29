# Historical Offer cards product note

## C1 user-visible value

Students can search and compare anonymized historical US application outcomes by school, program, degree, major, admission cycle, and result. Each card summarizes available structured academic and test context, shows the filtered sample count and year coverage, and makes school-mapping review status visible. Missing values stay out of the card, and background free text is excluded.

## Risks

- Source labels and academic descriptions are inconsistent, so matching and comparisons can be noisy.
- The corpus is historical and its cycle coverage is uneven, so counts and years must remain visible.
- Some school mappings still require review, so the UI exposes the status and match method.

## Success indicators

- Students can reach a relevant record through search and filters and open its complete structured detail.
- Filtered count and year coverage agree with the matching records.
- Search, empty, error, long-content, and narrow-screen states remain usable.
