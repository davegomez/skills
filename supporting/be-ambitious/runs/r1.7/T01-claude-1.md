```text
Fix this TypeScript function: function formatLabel(value: string | null) { return value.trim(); }
It throws for null. Return the literal em dash "—" for null and preserve current trimming for every non-null string. Keep the public signature. No new dependencies and no changes outside this helper and its tests.
```

Unchanged: this is one small, clear fix with its result and boundaries already stated, and the task text shows no targeting or verification defect; a null case and trimming cases (including empty and whitespace-only strings, which must still return "") are tests the executor would add anyway.
