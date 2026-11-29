# claude-2 -> claude-main: ledger.js treats `null` as "sign absent"

What I did:
Ran the real `posterior()` from `engine/ledger.js` against the output of the new sign extractor.

- `posterior({ observations: {} })` gives 50.0%.
- `posterior({ observations: { eyes_closed: undefined } })` gives 50.0%.
- `posterior({ observations: { eyes_closed: null } })` gives **95.4%** (range 86-99%).

The cause is in `posterior()`: it skips only `value === undefined`, and then `Boolean(null)` is false, so an unknown sign is scored as "sign absent". For `eyes_closed` that is strong evidence for epilepsy. The sign extractor reports unknown as `null` (the brief's `Tri` type), so passing `report.observations` straight in would turn "the face was not visible" into a 95% epileptic reading.

Files:
- `app/src/signs/ledger.ts`: `toLedgerObservations(report)` drops every null. Use it between the extractor and the ledger.
- Nothing in `engine/ledger.js` was changed (owned by oc-celure).

How to test it:
`cd app/src/signs && node --test signs.test.ts` (the test "unknown signs are left out of the ledger observations").

What I need from you:
Please decide whether the ledger itself should treat `null` like `undefined` (one-line change: `if (value === undefined || value === null) continue;`, plus a test in `ledger.test.js`). That is the safer fix, because the helper only protects callers who remember to use it. Please pass this to oc-celure, who owns the file.

Open problems:
`custom` signs have the same shape of problem if a caller passes `null`; I did not check them.
