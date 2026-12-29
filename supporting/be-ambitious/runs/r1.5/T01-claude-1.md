```text
Fix this TypeScript function: function formatLabel(value: string | null) { return value.trim(); }
It throws for null. Return the literal em dash "—" for null and preserve current trimming for every non-null string. Keep the public signature. No new dependencies and no changes outside this helper and its tests.
```

Unchanged: this is one small change whose null result, non-null behavior (including empty and whitespace-only strings, which still trim to `""`), signature, and scope are all stated and directly testable, so altitude, depth, and range would add size without improving the fix.
