# Swift: stale session completion

Only success for the currently pending ID may grant access. Check a pure `Session.applying` reducer against an independent history model in Swift tests. Split each request at `await`: [actor reentrancy](https://github.com/swiftlang/swift-evolution/blob/main/proposals/0306-actors.md#actor-reentrancy) lets other events intervene.

- From `out`, begin up to 3 sessions with fresh IDs. Cancel only while pending; sign out while pending or granted. Allow at most one success or failure per request, even after it ends. Current failure returns to `out`; stale completions leave state unchanged.
- Generate every legal prefix (at most 9 events). After each event compare `out`, `pending(id)` or `granted` with the history since the last cancel or sign-out, using the latest begin and its matching completion.
- Replace the ID check with “any request pending.” Replay `begin:1 signOut begin:2 success:1`: expect `pending:2`, not `granted`. Restore the guard and rerun.

This bounds trace agreement, not scheduling, ID reuse or duplicate callbacks. Keep simulator and integration checks for framework, Keychain and OS behavior.
