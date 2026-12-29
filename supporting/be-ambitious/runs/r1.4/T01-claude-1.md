```text
Fix this TypeScript function: function formatLabel(value: string | null) { return value.trim(); }
It throws for null. Return the literal em dash "—" for null and preserve current trimming for every non-null string. Keep the public signature. No new dependencies and no changes outside this helper and its tests.
```

Unchanged: this is one small fix with its cause, exact result, and boundaries already stated, and "every non-null string" already covers empty and whitespace-only input, so no altitude, depth, or range lens adds anything beyond the tests the executor would write anyway.
