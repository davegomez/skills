```text
Fix this TypeScript function: function formatLabel(value: string | null) { return value.trim(); }
It throws for null. Return the literal em dash "—" for null and preserve current trimming for every non-null string. Keep the public signature. No new dependencies and no changes outside this helper and its tests.
```

Unchanged: this is one small change that already states its result for null and non-null inputs, its boundaries, and behavior that the helper's own tests can check, so no lens adds anything the executor wouldn't already do.
