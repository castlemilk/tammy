# Contact CSV preview (development only)

Check one mapped file from one organisation and source for duplicate or
ambiguous identities before considering an import. This is a **within-file**
check, not a Xero export reader or a connected desktop workflow. It has
no register or workspace access and never writes, merges or imports contacts.

From the repository root, build the local checker and pass CSV on stdin:

```sh
bin=$(mktemp -d)
go build -o "$bin/tammy-contact-preview" ./services/core/cmd/tammy-contact-preview
"$bin/tammy-contact-preview" <<'CSV'
external_id,name,role,abn,email
001,Example A,customer,,shared@example.test
002,Example B,supplier,,shared@example.test
001,Example C,both,,
CSV
```

This example exits **1** (review) with these independent findings:

```json
{"rows":3,"findings":[{"reason":"duplicate_external_id","lines":[2,4]},{"reason":"shared_email","lines":[2,3]}]}
```

Resolve each group against the original source. Line 2 matching both 3
and 4 does **not** imply that all three represent the same business.
Only line numbers and reasons appear in the findings.

- Use the exact header above. Input is UTF-8 with optional BOM, at most
  1 MiB and 1,000 data rows. Blank lines are skipped but count toward
  physical line numbers. Control characters in fields are rejected.
- External ID, name and role (`customer`, `supplier` or `both`) are required.
  IDs are case-sensitive text after trimming, so `001` and `1` are distinct.
- ABN and email can be blank. ABNs are checked with Tammy's checksum
  after removing spaces, not verified against a registry. Name and email
  comparisons use Unicode compatibility normalisation, case folding and
  collapsed whitespace; this is not email validation.
- Exit **0** means no repeated key in this file, not approval for import.
  Exit **2** means invalid invocation, input or I/O failure. Discard any
  output on failure; invalid batches produce no preview.
