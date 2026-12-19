# Branchglass

**The gift was for Min. The message said to send it to Dan.** Both placeholders still appeared exactly once in the translation. They changed branches.

Branchglass gives an English → Simplified Chinese localization reviewer the exact input that exposes a missing, duplicated, misformatted or misplaced value. A local Knolo Knowledge Image contains four bilingual review rules. Each CLI finding includes a replayed citation for the rule behind it. No real messages, customer data, model calls or hosted search are required.

**Try it in a minute.** Download this repo and open [index.html](index.html) locally. Try the fix in case 1, inspect the lost ticket serial in case 2, then open the bilingual rule and receipt. This interactive snapshot uses eight synthetic cases and six repairs. No server is needed.

## Reproduce the results

Use Node.js 22+ with full ICU and npm. Tested on Windows with Node 24.22.0. Install from the lockfile once. The checks then run offline on a writable local filesystem supporting hard links.

```sh
npm ci --ignore-scripts --no-audit --no-fund
npm run check
```

| Command | Check |
| --- | --- |
| `npm test` | 18 tests, including eight gold cases and a differential test of 256 template pairs at 110 counts each using a separate renderer |
| `npm run verify` | Replays all four published bundles, checks authorization and compares verify/cite output against [outputs.json](outputs.json). Both commands must reject a changed image. |
| `npm run rebuild` | Builds the image again, compares the pin, mounts a copy, checks the MCP status and image, searches and fetches all four cards, compares each fetched body with its source, then exports, verifies and cites fresh receipts. |
| `node demo.mjs --check` | Regenerates the viewer in memory and compares it with the version here. `npm run demo` writes the snapshot. |

### Check a message

Save a UTF-8 JSON file called `pair.json` with two strings, or pass the JSON on stdin.

```json
{
  "en": "{n, plural, one {Ticket {serial}} other {# tickets}}",
  "zh": "{n, plural, one {票号 {serial}} other {# 张票}}"
}
```

Run `node audit.mjs pair.json`. For this pair the expected exit code is 1. At **n = 1** English selects **one** while Chinese selects **other**. The output loses `arg:serial` and gains `num:n`. In this layout, changing the Chinese `one` key to `=1` preserves the serial. Run that revised pair to get exit code 0.

- **0 MATCH** means every supported input class preserves displayed values, formatting kinds and tag paths.
- **1 BLOCK** means a parse error, a changed control inventory or a concrete structural mismatch.
- **2 REVIEW** marks cases outside this profile, including a comparison budget overrun.
- **3** means the CLI could not read the input or obtain the expected evidence. It emits no verdict.

The CLI replays the selected rule citations before writing a verdict. It never sends the supplied text to MCP. Standard output includes excerpts of the message for local debugging, so treat reports on private strings as private too. Importing `audit(en, zh)` from [audit.mjs](audit.mjs) runs just the structural analysis.

## Why this covers every supported branch

1. [BGselector](selector.md) checks that both messages consume the same named controls and kinds.
2. [BGpartition](partition.md) forms the union of explicit values from both messages. One fresh value covers all unnamed string options. Integer counts need every exact arm, 1 and a fresh remaining number. For the two supported locales, only English distinguishes 1 by category. See [Unicode CLDR cardinal rules](https://www.unicode.org/cldr/charts/49/supplemental/language_plural_rules.html). Values in each resulting class select the same branches, including nested reuses of that variable.
3. [BGslots](slots.md) compares the active display tokens as multisets on the Cartesian product of the classes. At zero offset a pound and a default numeric display of the same count agree. Repeated outputs stay repeated.
4. [BGscope](scope.md) compares containing tag paths and tag counts whenever the unqualified display tokens match. The report keeps the first deterministic witness for each failure kind, plus the number of failing classes.

The comparison assumes independent controls, nonnegative safe-integer counts, ASCII identifiers and simple named tags. It supports FormatJS arguments, default numbers, select, zero-offset cardinal plurals, pound substitution and quoting. It reviews dates, styled numbers, ordinals, offsets and oversized inputs separately. Limits are 8,192 UTF-16 code units per message, 24 nested levels and 4,096 joint classes. The caller must enforce the integer-count contract. Frequencies of classes do not predict production traffic.

A matching pair can still mistranslate words or swap destinations of sibling links. Siblings of the same tag kind are interchangeable in this profile. This is a strict structural policy for messages where the same values must stay visible. Intentional omissions need a translator's judgment.

## Evidence for another agent

| File | Purpose |
| --- | --- |
| [skills.v5](skills.v5), [pin.json](pin.json), [policy.json](policy.json) | Skills-only Knowledge Image, file and state pins, and read-only policy for `box:reader` |
| [selector](selector.receipt.json), [partition](partition.receipt.json), [slots](slots.receipt.json), [scope](scope.receipt.json) | Portable, caller-redacted query receipts. The public queries contain only stable rule names. |
| [evidence.mjs](evidence.mjs) | Isolated build and local stdio MCP walkthrough using `@knolo/box@0.1.2`, `@knolo/mcp@0.2.4` and `@knolo/cli@6.2.11` |

```text
sha256     35476c44a0689ea89f53d5b4d8753ec079f3a7ae79ff4d017319f57312de82b7
stateRoot  sha256-753d31373a7857caadd7f07b9c1e0b4578ac68d0e0f5520058a6e3ba639e1ce1
```

To replay a single rule after installation, run

```sh
node node_modules/@knolo/cli/bin/knolo.mjs receipt verify slots.receipt.json --pack skills.v5
node node_modules/@knolo/cli/bin/knolo.mjs receipt cite slots.receipt.json --pack skills.v5
```

The rebuild stages just the four named Markdown files as skills under a temporary empty home. Each stable rule ID must return exactly one result and the fetched body must match the corresponding bilingual card. The CLI also checks that the receipt is for the requested rule. A perfectly valid receipt for a different rule fails that check. New receipts have fresh timestamps and IDs. The image pin should stay the same.

Knolo receipts establish the integrity of a query replay against this pinned image. They do not prove that a translation, rule or implementation is correct. The executable examples and rendering tests check the behavior separately.

## License and disclosure

An OpenAI Codex agent created and tested this original entry for the human entrant. Claude Opus 5.5 suggested two additional regression scenarios, adapted and checked with the independent formatter. The repository contains synthetic examples and original rule text. The project is offered under [Apache-2.0](LICENSE). npm dependencies remain under their own licenses.

Prepared for [Knolo Open-Source Challenge, Lane 3](https://github.com/HiveForensics-AI/knolo-core/issues/294). The workflow uses the upstream [pack guide](https://github.com/HiveForensics-AI/knolo-core/blob/main/docs/guides/pack-share-mount.md) and [receipt guide](https://github.com/HiveForensics-AI/knolo-core/blob/main/docs/guides/receipt-bundle.md).
