```text
Fix this TypeScript function: function formatLabel(value: string | null) { return value.trim(); }
It throws for null. Return the literal em dash "—" for null and preserve current trimming for every non-null string. Keep the public signature. No new dependencies and no changes outside this helper and its tests.
```

Unchanged: this is one small, fully specified change whose null result, trimming behavior (including empty and whitespace-only strings), signature, and scope are already stated and directly testable, so no altitude, depth, or range lens adds anything beyond the tests an executor would write anyway.
