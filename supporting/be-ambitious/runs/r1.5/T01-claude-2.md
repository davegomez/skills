```text
Fix this TypeScript function: function formatLabel(value: string | null) { return value.trim(); }
It throws for null. Return the literal em dash "—" for null and preserve current trimming for every non-null string. Keep the public signature. No new dependencies and no changes outside this helper and its tests.
```

Unchanged: the task already states the one change, its exact result for both null and non-null input (which covers empty and whitespace-only strings), and its boundaries, so no altitude, depth, or range addition would improve the outcome or its verification.
