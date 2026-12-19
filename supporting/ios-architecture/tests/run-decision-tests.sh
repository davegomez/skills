#!/bin/sh
# Offline tests for scripts/check, route, migration-sort, and decide.
# A fake curl and a fake security command in PATH stand in for the network and the Keychain.
set -u
here=$(cd "$(dirname "$0")" && pwd -P)
S=$(cd "$here/../../../skills/ios-architecture/scripts" && pwd -P)
fx=$here/fixtures
pass=0
fail=0

work=$(mktemp -d) || exit 2
trap 'rm -rf "$work"' EXIT HUP INT TERM
unset XDG_STATE_HOME
export HOME=$work/home
mkdir -p "$HOME"

ok() { pass=$((pass + 1)); }
bad() { fail=$((fail + 1)); printf 'FAIL: %s\n' "$1"; }
# expect <name> <actual> <expected>
expect() { if [ "$2" = "$3" ]; then ok; else bad "$1"; printf '  expected: %s\n  actual:   %s\n' "$3" "$2"; fi; }
# has <name> <text> <fixed-string>
has() { if printf '%s\n' "$2" | grep -qF -- "$3"; then ok; else bad "$1"; printf '  missing: %s\n' "$3"; fi; }
hasnt() { if printf '%s\n' "$2" | grep -qF -- "$3"; then bad "$1"; printf '  unexpected: %s\n' "$3"; else ok; fi; }

# Fake curl: records argv, stdin, and the request body, answers with $STUB_BODY/<first question id>.json and $STUB_CODE.
mkdir -p "$work/bin"
cat >"$work/bin/curl" <<'EOF'
#!/bin/sh
printf '%s\n' "$@" >"$STUB_LOG.argv"
cat >"$STUB_LOG.stdin"
out=
body=
while [ $# -gt 0 ]; do
  case $1 in -o) out=$2; shift ;; --data-binary) body=${2#@}; shift ;; esac
  shift
done
cp "$body" "$STUB_LOG.body"
jq -r '.questions | keys[0]' "$body" >>"$STUB_LOG.calls"
[ "${STUB_EXIT:-0}" = 0 ] || exit "$STUB_EXIT"
cp "$STUB_BODY/$(jq -r '.questions | keys[0]' "$body").json" "$out"
printf '%s' "${STUB_CODE:-200}"
EOF
cat >"$work/bin/security" <<'EOF'
#!/bin/sh
[ -n "${STUB_KEYCHAIN:-}" ] || exit 44
printf '%s\n' "$STUB_KEYCHAIN"
EOF
chmod +x "$work/bin/curl" "$work/bin/security"
PATH=$work/bin:$PATH
STUB_LOG=$work/curl
export PATH STUB_LOG
unset TYPESAFE_API_KEY TYPESAFE_KEYCHAIN_SERVICE STUB_KEYCHAIN STUB_EXIT STUB_CODE STUB_BODY 2>/dev/null
called() { [ -f "$STUB_LOG.argv" ] && echo yes || echo no; }
reset_stub() { rm -f "$STUB_LOG.argv" "$STUB_LOG.stdin" "$STUB_LOG.body" "$STUB_LOG.calls"; }
profile() { # dir code_may_leave_machine
  printf '{"app_name": "Fixture", "store": "files", "code_may_leave_machine": %s}\n' "$2" >"$1/ios-architecture.json"
}

# ---------- check ----------
cp -R "$fx/project-good" "$work/good"
out=$("$S/check" "$work/good")
expect "check: good project passes" "$?:$out" "0:check: 0 violations, 0 pending decisions"

cp -R "$fx/project-bad" "$work/bad"
# The secret value is built here so that no file in the repository holds it.
printf 'let awsKey = "%s%s"\n' AKIA IOSFODNN7EXAMPLE >"$work/bad/Packages/Features/Orders/Sources/OrdersFeature/Secrets.swift"
out=$("$S/check" "$work/bad")
rc=$?
expect "check: bad project exits 1" "$rc" 1
got=$(printf '%s\n' "$out" | sed -nE 's/^([^ ]+:[0-9]+: [a-z0-9-]+):.*/\1/p')
expect "check: bad project violations match project-bad.expected" "$got" "$(cat "$fx/project-bad.expected")"

rules=$("$S/check" --rules | sed -nE 's/^([a-z0-9-]+) \(references\/.*/\1/p' | sort -u)
seen=$(cut -d' ' -f2 "$fx/project-bad.expected" | sort -u)
for r in $rules; do printf '%s\n' "$seen" | grep -qx "$r" && ok || bad "check: rule $r has no bad fixture"; done
for r in $rules; do printf '%s\n' "$out" | grep -q "^[^ ]*: $r: .* (references/[a-z-]*\.md)$" || bad "check: rule $r line has no reference"; done

out=$("$S/check" "$work/bad" App/Legacy/AppDelegate.swift)
rc=$?
got=$(printf '%s\n' "$out" | sed -nE 's/^([^ ]+:[0-9]+: [a-z0-9-]+):.*/\1/p' | paste -sd' ' -)
expect "check: file mode runs file rules only" "$rc:$got" "1:App/Legacy/AppDelegate.swift:7: print-log App/Legacy/AppDelegate.swift:8: task-detached App/Legacy/AppDelegate.swift:9: http-url"

view=Packages/Features/Checkout/Sources/CheckoutFeature/CheckoutView.swift
out=$("$S/check" "$work/good" "$view")
expect "check: no profile gives pending fallback decisions" "$?" 3
has "check: a fallback pending line names its next action" "$out" "pending: $view: check-personal-data-in-log: escalate=fallback tier=medium reason=code_may_not_leave_machine; next: run scripts/decide check-personal-data-in-log $view, give only its request object to a subagent of tier medium, record that answer with scripts/decide --resolve check-personal-data-in-log $view --answer <json> --source fallback, then run scripts/check again"
hasnt "check: no decided line without Jev" "$out" "decided:"

cp -R "$fx/project-good" "$work/goodjev"
profile "$work/goodjev" true
reset_stub
out=$(TYPESAFE_API_KEY=test-key-123 STUB_BODY=$fx/responses/clear "$S/check" "$work/goodjev" "$view")
expect "check: Jev clears the change set" "$?:$(printf '%s\n' "$out" | tail -1)" "0:check: 0 violations, 0 pending decisions"
out=$(TYPESAFE_API_KEY=test-key-123 STUB_BODY=$fx/responses/flag "$S/check" "$work/goodjev" "$view")
expect "check: Jev flag is a violation" "$?" 1
has "check: Jev violation line" "$out" "$view:7: check-business-rules-in-view: Move the rule into a pure function in the domain target, and call it from the view or the model. Jev p=0.98. (references/architecture.md)"
has "check: a flag counts when another question stays open" "$out" "$view:5: check-personal-data-in-log: Mark the number privacy: .private, or remove it from the log. Jev p=0.99. (references/security-privacy.md)"
has "check: a security decision below a threshold names a fallback subagent and the record command" "$out" "pending: $view: check-personal-data-in-log: escalate=fallback tier=medium reason=below_threshold; next: run scripts/decide check-personal-data-in-log $view, give only its request object to a subagent of tier medium, record that answer with scripts/decide --resolve check-personal-data-in-log $view --answer <json> --source fallback, then run scripts/check again"
has "check: a decided line names the Jev model" "$out" "decided: $view: check-business-rules-in-view: jev model jev-1.14.0"
has "check: a pending Jev result whose flag applies names the Jev model" "$out" "decided: $view: check-personal-data-in-log: jev model jev-1.14.0"
expect "check: the decided lines come before the summary" "$(printf '%s\n' "$out" | tail -3 | cut -d: -f1 | paste -sd' ' -)" "decided decided check"

reset_stub
out=$(TYPESAFE_API_KEY=test-key-123 STUB_BODY=$fx/responses/clear "$S/check" "$work/goodjev" "$view")
expect "check: repeat keeps both decided and pending violations without a call" "$?:$(called):$(printf '%s\n' "$out" | tail -1)" "1:no:check: 1 violations, 1 pending decisions"

# A failed assessment is open work, not a review that can be resolved.
mkdir "$work/unsaved"
profile "$work/unsaved" false
printf 'let logger = Logger()\nlogger.info("age")\n' >"$work/unsaved/log.swift"
out=$(XDG_STATE_HOME=/dev/null "$S/check" "$work/unsaved" log.swift 2>&1)
expect "check: unwritable state blocks an offline decision" "$?:$(printf '%s\n' "$out" | tail -1)" "2:check: 0 violations, 1 pending decisions"
has "check: state error names the remedy" "$out" 'repair access to the same state directory'
has "check: state error warns against losing evidence" "$out" 'do not switch XDG_STATE_HOME to an empty directory'
has "check: failed decision has a next step" "$out" 'pending: log.swift: check-personal-data-in-log: reason=decide_failed; next: fix the reported error and rerun scripts/check'
hasnt "check: no resolution for unsaved evidence" "$out" '--resolve'
profile "$work/unsaved" true
reset_stub
out=$(XDG_STATE_HOME=/dev/null TYPESAFE_API_KEY=test-key-123 STUB_BODY=$fx/responses/flag "$S/check" "$work/unsaved" log.swift 2>&1)
expect "check: obviously unwritable state prevents a paid call" "$?:$(called)" 2:no

# Fail the atomic rename after a retry returns a flag. The old offline review must not survive.
out=$("$S/decide" check-personal-data-in-log "$work/unsaved/log.swift")
expect "decide: an offline review is pending before the failed save" "$?:$(printf '%s' "$out" | jq -r .reason)" 3:no_api_key
mkdir "$work/fail-save"
printf '#!/bin/sh\ncase $2 in */ios-architecture/*.json) exit 1 ;; esac\nexec /bin/mv "$@"\n' >"$work/fail-save/mv"
chmod +x "$work/fail-save/mv"
reset_stub
out=$(PATH=$work/fail-save:$PATH TYPESAFE_API_KEY=test-key-123 STUB_BODY=$fx/responses/flag "$S/check" "$work/unsaved" log.swift 2>&1)
expect "check: unsaved Jev flag still blocks" "$?:$(called):$(printf '%s\n' "$out" | tail -1)" "2:yes:check: 1 violations, 1 pending decisions"
has "check: report the unsaved finding" "$out" 'log.swift:1: check-personal-data-in-log: Mark the number privacy: .private, or remove it from the log. Jev p=0.99.'
for text in 'logger.info' 'test-key-123' '--resolve' 'resolved:' 'decided:'; do
  hasnt "check: failed save omits $text" "$out" "$text"
done
out=$(PATH=$work/fail-save:$PATH TYPESAFE_API_KEY=test-key-123 STUB_BODY=$fx/responses/flag "$S/decide" check-personal-data-in-log "$work/unsaved/log.swift" 2>/dev/null)
expect "decide: unsaved flags contain only diagnostic fields" "$?:$(printf '%s' "$out" | jq -c '[keys, .reason, .answer]')" '2:[["answer","decision","probabilities","reason","source"],"evidence_not_saved",["number_sensitive"]]'
err=$("$S/decide" --resolve check-personal-data-in-log "$work/unsaved/log.swift" --answer '[]' --source fallback 2>&1)
expect "decide: failed save cannot authorize a resolution" "$?" 2
out=$(TYPESAFE_API_KEY=test-key-123 STUB_BODY=$fx/responses/flag "$S/check" "$work/unsaved" log.swift)
expect "check: repaired state permits normal escalation" "$?" 1
has "check: saved pending evidence permits review" "$out" 'escalate=fallback'

reset_stub
err=$(PATH=$work/fail-save:$PATH TYPESAFE_API_KEY=test-key-123 STUB_BODY=$fx/responses/clear "$S/decide" --resolve check-personal-data-in-log "$work/unsaved/log.swift" --answer '[]' --source fallback 2>&1)
expect "resolve: an unsaved disagreement blocks without a call" "$?:$(called)" 2:no
has "resolve: unsaved disagreement still needs a human" "$err" 'report the disagreement to the human operator'
has "resolve: repair the original state after a failed dispute save" "$err" 'repair access to the same state directory'
has "resolve: no fresh state after a failed dispute save" "$err" 'do not switch XDG_STATE_HOME to an empty directory'
out=$(TYPESAFE_API_KEY=test-key-123 STUB_BODY=$fx/responses/clear "$S/check" "$work/unsaved" log.swift)
expect "check: the original flag survives a failed dispute save" "$?:$(called):$(printf '%s\n' "$out" | tail -1)" '1:no:check: 1 violations, 1 pending decisions'

# ---------- deviation markers ----------
cp -R "$fx/project-deviation" "$work/dev"
shop=Packages/Features/Shop/Sources/ShopFeature
out=$("$S/check" "$work/dev" "$shop/ShopReducer.swift")
expect "deviation: a marker suppresses the TCA import" "$?:$out" "0:suppressed: $shop/ShopReducer.swift:2: feature-vendor-import: deviation large-team
check: 0 violations, 0 pending decisions, 1 suppressed by deviation markers"
out=$("$S/check" "$work/dev" "$shop/ShopClient.swift")
expect "deviation: the marker suppresses the TCA module only" "$?:$out" "1:$shop/ShopClient.swift:3: feature-vendor-import: Feature code imports a third-party module. Wrap the vendor API behind a protocol. (references/project-setup.md)
suppressed: $shop/ShopClient.swift:2: feature-vendor-import: deviation large-team
check: 1 violations, 0 pending decisions, 1 suppressed by deviation markers"
out=$("$S/check" "$work/dev" "$shop/TokenCache.swift")
expect "deviation: a marker does not suppress a security rule" "$?:$(printf '%s\n' "$out" | sed -nE 's/^([^ ]+:[0-9]+: [a-z0-9-]+):.*/\1/p'):$(printf '%s\n' "$out" | grep -c '^suppressed:')" "1:$shop/TokenCache.swift:5: userdefaults-secret:0"
printf '// ios-architecture: deviation tca\nimport ComposableArchitecture\n' >"$work/dev/$shop/Unknown.swift"
out=$("$S/check" "$work/dev" "$shop/Unknown.swift")
expect "deviation: an unknown threshold id is a violation" "$?:$(printf '%s\n' "$out" | sed -nE 's/^([^ ]+:[0-9]+: [a-z0-9-]+):.*/\1/p' | paste -sd' ' -)" "1:$shop/Unknown.swift:1: deviation-unknown-threshold $shop/Unknown.swift:2: feature-vendor-import"
has "deviation: the unknown id line names the id" "$out" "unknown threshold: tca."

table=$(grep -v '^#' "$S/lib/deviation-rules.tsv" | cut -f1 | sort -u)
doc=$(sed -nE 's/^\| `([a-z0-9-]+)` \|.*/\1/p' "$S/../references/deviations.md" | sort -u)
expect "deviation: the table and references/deviations.md have the same ids" "$table" "$doc"
cp -R "$S/.." "$work/skill"
cp "$S/lib/deviation-rules.tsv" "$work/table.tsv"
for rule in userdefaults-secret check-personal-data-in-log check-trust-boundary-input keychain-accessible-always secret-value; do
  { cat "$work/table.tsv"; printf 'large-team\t%s\t-\n' "$rule"; } >"$work/skill/scripts/lib/deviation-rules.tsv"
  err=$("$work/skill/scripts/check" "$work/dev" "$shop/ShopReducer.swift" 2>&1 >/dev/null)
  expect "deviation: check refuses a table that lists $rule" "$?:$err" "2:check: invalid deviation table: large-team: $rule is a security or privacy rule"
done
{ cat "$work/table.tsv"; printf 'large-team\tno-such-rule\t-\n'; } >"$work/skill/scripts/lib/deviation-rules.tsv"
err=$("$work/skill/scripts/check" "$work/dev" "$shop/ShopReducer.swift" 2>&1 >/dev/null)
expect "deviation: check refuses a table with an unknown rule" "$?:$err" "2:check: invalid deviation table: large-team: unknown rule: no-such-rule"
cp "$work/table.tsv" "$work/skill/scripts/lib/deviation-rules.tsv"

# ---------- route ----------
rows() { printf '%s\n' "$1" | sed -n "s|^# $2: ||p"; }
out=$("$S/route" "$work/good" "$view" Packages/Features/Checkout/Package.swift App/MyApp/Info.plist App/MyApp/Resources/Localizable.xcstrings Packages/Features/Checkout/Sources/CheckoutDomain/Cart.swift)
expect "route: exit 0" "$?" 0
expect "route: view rows" "$(rows "$out" "$view")" "accessibility architecture localization navigation performance security-privacy testing ui-framework"
expect "route: manifest rows" "$(rows "$out" Packages/Features/Checkout/Package.swift)" "architecture concurrency project-setup testing"
expect "route: Info.plist rows" "$(rows "$out" App/MyApp/Info.plist)" "project-setup security-privacy"
expect "route: string catalog rows" "$(rows "$out" App/MyApp/Resources/Localizable.xcstrings)" "localization"
expect "route: domain rows" "$(rows "$out" Packages/Features/Checkout/Sources/CheckoutDomain/Cart.swift)" "architecture concurrency testing"
has "route: prints reference files" "$out" "references/accessibility.md"
has "route: prints the UI framework reference" "$out" "references/ui-framework.md"
hasnt "route: no external skill" "$out" "skill:"
hasnt "route: help lists no external skill" "$("$S/route" --help)" "skill:"

for line in 'class Details: UIViewController {}' 'var body: some  View { EmptyView() }'; do
  printf '%s\n' "$line" >"$work/good/Screen.swift"
  out=$("$S/route" "$work/good" Screen.swift)
  expect "route: UI without an import: $line" "$?:$(rows "$out" Screen.swift)" "0:accessibility testing ui-framework"
done
rm "$work/good/Screen.swift"

printf 'struct Helper {\n    let x = 1\n}\n' >"$work/good/Helper.swift"
reset_stub
out=$("$S/route" "$work/good" Helper.swift)
expect "route: unrouted file without profile is pending" "$?:$(called)" "3:no"
has "route: unrouted pending line names its next action" "$out" "pending: Helper.swift: route: escalate=fallback tier=small reason=code_may_not_leave_machine; next: run scripts/decide route Helper.swift, give only its request object to a subagent of tier small, record that answer with scripts/decide --resolve route Helper.swift --answer <json> --source fallback, then run scripts/route again"

cp "$work/good/Helper.swift" "$work/goodjev/Helper.swift"
out=$(TYPESAFE_API_KEY=test-key-123 STUB_BODY=$fx/responses/route "$S/route" "$work/goodjev" Helper.swift)
expect "route: Jev routes an unrouted file" "$?:$(rows "$out" Helper.swift)" "0:architecture concurrency localization security-privacy testing"
has "route: a decided line names the Jev model" "$out" "decided: Helper.swift: route: jev model jev-1.14.0"

cat >"$work/good/BookCache.swift" <<'EOF'
struct BookCache {
    static let standard = BookCache(fileURL: URL.cachesDirectory.appending(path: "reading-list.json"))
    let fileURL: URL
    func load() throws -> [Book] {
        return try JSONDecoder().decode([Book].self, from: Data(contentsOf: fileURL))
    }
    func save(_ data: Data) throws {
        try data.write(to: fileURL, options: [.atomic, .completeFileProtectionUntilFirstUserAuthentication])
    }
}
EOF
out=$("$S/route" "$work/good" BookCache.swift)
has "route: a file cache routes to persistence" "$(rows "$out" BookCache.swift)" "persistence"
for line in 'let u = URL.documentsDirectory' 'let u = .applicationSupportDirectory' 'let d = Data(contentsOf: u)' 'try s.write(to: u, atomically: true, encoding: .utf8)' 'let p = NSFileProtectionComplete'; do
  printf '%s\n' "$line" >"$work/good/Store.swift"
  has "route: persistence pattern: $line" "$(rows "$("$S/route" "$work/good" Store.swift)" Store.swift)" "persistence"
done
printf 'struct Echo {\n    func emit(into output: inout String) { value.write(to: &output) }\n}\n' >"$work/good/Echo.swift"
out=$("$S/route" "$work/good" Echo.swift Helper.swift)
hasnt "route: a stream write has no persistence row" "$(rows "$out" Echo.swift)" "persistence"
hasnt "route: a file with no pattern has no persistence row" "$(rows "$out" Helper.swift)" "persistence"
rm "$work/good/BookCache.swift" "$work/good/Store.swift" "$work/good/Echo.swift"

cp -R "$fx/project-good" "$work/repo"
git -C "$work/repo" init -q
git -C "$work/repo" add -A
git -C "$work/repo" -c user.name=test -c user.email=test@example.com -c commit.gpgsign=false commit -qm base
printf '\n' >>"$work/repo/$view"
printf '# Notes\n' >"$work/repo/Notes.md"
out=$("$S/route" "$work/repo")
expect "route: default file set is the git change set" "$?:$(printf '%s\n' "$out" | grep '^# ' | cut -d: -f1 | paste -sd' ' -)" "0:# Notes.md # $view"
expect "route: a Markdown file has no row" "$(rows "$out" Notes.md)" "none"

cp -R "$fx/project-good" "$work/clean"
git -C "$work/clean" init -q
git -C "$work/clean" add -A
git -C "$work/clean" -c user.name=test -c user.email=test@example.com -c commit.gpgsign=false commit -qm base
planned=Packages/Features/Orders/Sources/OrdersDomain/Order.swift
reset_stub
out=$("$S/route" "$work/clean" "$view" "$planned" App/MyApp/MyApp.entitlements)
expect "route: pre-edit on a clean tree routes existing and planned files" "$?:$(called):$(printf '%s\n' "$out" | grep '^# ' | cut -d: -f1 | paste -sd' ' -)" "0:no:# $view # $planned # App/MyApp/MyApp.entitlements"
expect "route: an existing file routes by content" "$(rows "$out" "$view")" "accessibility architecture localization navigation performance security-privacy testing ui-framework"
expect "route: a planned file routes by path" "$(rows "$out" "$planned")" "architecture testing"
expect "route: a planned file routes by name" "$(rows "$out" App/MyApp/MyApp.entitlements)" "project-setup"
out=$("$S/route" "$work/clean" App/MyApp.xcodeproj/project.xcproj)
expect "route: project.xcproj has a static setup route" "$?:$(rows "$out" App/MyApp.xcodeproj/project.xcproj)" "0:project-setup"
"$S/route" "$work/clean" ../Outside.swift >/dev/null 2>&1
expect "route: a planned path outside the project exits 2" "$?" 2
mkdir -p "$work/clean/${planned%/*}"
printf 'import Foundation\n\npublic struct Order: Sendable {\n    public let total: Decimal\n    public func formattedTotal() -> String { total.formatted(.currency(code: "USD")) }\n}\n' >"$work/clean/$planned"
out=$("$S/route" "$work/clean")
expect "route: post-edit routes the change set by content" "$?:$(rows "$out" "$planned")" "0:architecture concurrency localization testing"
has "route: post-edit prints the new reference" "$out" "references/localization.md"

# ---------- resolutions ----------
store=.ios-architecture/resolutions.jsonl
lines() { if [ -f "$1" ]; then wc -l <"$1" | tr -d ' '; else echo 0; fi; }
# resolve_all <project> <check-output> <source> <answer>: record 1 answer for each pending decision.
resolve_all() {
  printf '%s\n' "$2" | sed -n 's/^pending: \([^ ]*\): \([a-z-]*\):.*/\2 \1/p' | while read -r id file; do
    (cd "$1" && "$S/decide" --resolve "$id" "$file" --answer "$4" --source "$3" >/dev/null) || echo "resolve failed: $id $file"
  done
}

# Exit 3: the fallback answers, the record clears the check, and the rerun makes no call.
cp -R "$fx/project-good" "$work/res3"
profile "$work/res3" false
out=$("$S/check" "$work/res3" "$view")
expect "resolve: no profile permission gives exit 3" "$?" 3
err=$(cd "$work/res3" && "$S/decide" --resolve check-business-rules-in-view "$view" --answer '["no_such_label"]' --source fallback 2>&1)
expect "resolve: an invalid label is refused" "$?:$err:$(lines "$work/res3/$store")" "2:invalid answer for check-business-rules-in-view: use the labels of decisions/check-business-rules-in-view.json:0"
err=$(cd "$work/res3" && "$S/decide" --resolve check-business-rules-in-view "$view" --answer '[]' --source orchestrator 2>&1)
expect "resolve: a source that does not match the escalation is refused" "$?:$err" "2:decision check-business-rules-in-view escalates to fallback: --source orchestrator does not match"
err=$(cd "$work/res3" && "$S/decide" --resolve check-business-rules-in-view "$view" --answer '[] []' --source fallback 2>&1)
expect "resolve: an answer of 2 JSON values is refused" "$?" 2
expect "resolve: no failed resolve" "$(resolve_all "$work/res3" "$out" fallback '[]')" ""
expect "resolve: 1 record per pending decision" "$(lines "$work/res3/$store")" 2
expect "resolve: the record keys" "$(head -1 "$work/res3/$store" | jq -c '[keys, (.decision_sha256 | length), (.input_sha256 | length), .input, .source]')" '[["answer","decision","decision_sha256","input","input_sha256","source"],64,64,"'"$view"'","fallback"]'
reset_stub
out=$(TYPESAFE_API_KEY=test-key-123 "$S/check" "$work/res3" "$view")
expect "resolve: a recorded clear passes without a call" "$?:$(called)" "0:no"
expect "resolve: check prints each resolution and counts them" "$out" "resolved: $view: check-business-rules-in-view: source fallback
resolved: $view: check-personal-data-in-log: source fallback
check: 0 violations, 0 pending decisions, 2 resolved by recorded answers"

# A recorded flag still blocks.
cp -R "$fx/project-good" "$work/resflag"
profile "$work/resflag" false
out=$("$S/check" "$work/resflag" "$view")
(cd "$work/resflag" && "$S/decide" --resolve check-business-rules-in-view "$view" --answer '["business_rule_in_ui"]' --source fallback >/dev/null)
out=$("$S/check" "$work/resflag" "$view")
expect "resolve: an advisory flag does not override a pending security decision" "$?" 3
has "resolve: the violation names the recorded source" "$out" "$view:7: check-business-rules-in-view: Move the rule into a pure function in the domain target, and call it from the view or the model. Recorded fallback answer. (references/architecture.md)"

# A stale record: the file changes, so the input hash changes and the decision escalates again.
printf '// logger.info("changed")\n' >>"$work/res3/$view"
out=$("$S/check" "$work/res3" "$view")
expect "resolve: a stale record escalates again" "$?:$(printf '%s\n' "$out" | grep -c '^pending: '):$(printf '%s\n' "$out" | grep -c '^resolved:')" "3:2:0"
resolve_all "$work/res3" "$out" fallback '[]' >/dev/null
expect "resolve: a new answer replaces the record of the same file" "$(lines "$work/res3/$store")" 2
jq -c '.decision_sha256 = ("0" * 64)' "$work/res3/$store" >"$work/stale.jsonl"
expect "resolve: the new records pass" "$("$S/check" "$work/res3" "$view" | tail -1)" "check: 0 violations, 0 pending decisions, 2 resolved by recorded answers"
cp "$work/stale.jsonl" "$work/res3/$store"
out=$("$S/check" "$work/res3" "$view")
expect "resolve: a record of another decision file is stale" "$?:$(printf '%s\n' "$out" | grep -c '^resolved:')" "3:0"

# A static violation wins over a resolved clear.
dbg=Packages/Features/Checkout/Sources/CheckoutFeature/Debug.swift
printf 'import os\n\nlet logger = Logger()\n\nfunc debugTotal(_ total: Int) {\n    logger.info("total \\(total)")\n    print(total)\n}\n' >"$work/res3/$dbg"
out=$("$S/check" "$work/res3" "$dbg")
resolve_all "$work/res3" "$out" fallback '[]' >/dev/null
out=$("$S/check" "$work/res3" "$dbg")
expect "resolve: a static violation wins over a resolved clear" "$?:$(printf '%s\n' "$out" | sed -nE 's/^([^ ]+:[0-9]+: [a-z0-9-]+):.*/\1/p')" "1:$dbg:7: print-log"
has "resolve: the resolved clear still shows" "$out" "resolved: $dbg: check-personal-data-in-log: source fallback"

# A security decision in the Jev band: the author (often the orchestrator) only flags; a fallback subagent clears.
mixed=$work/stub-mixed
mkdir "$mixed"
cp "$fx/responses/clear/business_rule_in_ui.json" "$fx/responses/band/number_sensitive.json" "$mixed/"
cp -R "$fx/project-good" "$work/res4"
profile "$work/res4" true
out=$(TYPESAFE_API_KEY=test-key-123 STUB_BODY=$mixed "$S/check" "$work/res4" "$view")
expect "resolve: a security decision in the Jev band escalates to fallback, not to the orchestrator" "$?:$(printf '%s\n' "$out" | grep -c 'check-personal-data-in-log: escalate=fallback tier=medium reason=below_threshold'):$(printf '%s\n' "$out" | grep -c 'escalate=orchestrator')" "3:1:0"
err=$(cd "$work/res4" && TYPESAFE_API_KEY=test-key-123 STUB_BODY=$mixed "$S/decide" --resolve check-personal-data-in-log "$view" --answer '[]' --source orchestrator 2>&1)
expect "resolve: an orchestrator clear of a security decision is refused" "$?:$err:$(lines "$work/res4/$store")" "2:decision check-personal-data-in-log is a security or privacy decision: the orchestrator can only flag it; a fallback subagent of tier medium that did not write the code clears it:0"
(cd "$work/res4" && TYPESAFE_API_KEY=test-key-123 STUB_BODY=$mixed "$S/decide" --resolve check-personal-data-in-log "$view" --answer '[]' --source fallback >/dev/null)
expect "resolve: a fallback clear of a pending security decision is recorded" "$?:$(jq -r '.source + " " + (.answer | tostring)' "$work/res4/$store")" "0:fallback []"
reset_stub
out=$(TYPESAFE_API_KEY=test-key-123 STUB_BODY=$mixed "$S/check" "$work/res4" "$view")
expect "resolve: band then fallback clear then exit 0" "$?:$(called):$(printf '%s\n' "$out" | tail -3 | paste -sd'|' -)" "0:yes:resolved: $view: check-personal-data-in-log: source fallback|decided: $view: check-business-rules-in-view: jev model jev-1.14.0|check: 0 violations, 0 pending decisions, 1 resolved by recorded answers"
expect "resolve: the rerun asks Jev only the unresolved decision" "$(cat "$STUB_LOG.calls")" business_rule_in_ui
log=check-personal-data-in-log
cp "$fx/calibration/log/age-number.swift" "$work/res4/log.swift"
out=$(TYPESAFE_API_KEY=test-key-123 STUB_BODY=$mixed "$S/decide" "$log" "$work/res4/log.swift")
expect "resolve: log has one undecided label" "$?" 3
reset_stub
err=$("$S/decide" --resolve "$log" "$work/res4/log.swift" --answer '["public_value_sensitive"]' --source orchestrator 2>&1)
expect "resolve: a different flag cannot clear the undecided label" "$?" 2
"$S/decide" --resolve "$log" "$work/res4/log.swift" --answer '["number_sensitive"]' --source orchestrator >/dev/null
expect "resolve: an orchestrator flag of a security decision is recorded" "$?:$(jq -r 'select(.input == "log.swift") | .source + " " + (.answer | tostring)' "$work/res4/$store")" '0:orchestrator ["number_sensitive"]'
out=$(TYPESAFE_API_KEY=test-key-123 STUB_BODY=$mixed "$S/check" "$work/res4" log.swift)
expect "resolve: a recorded orchestrator flag is a violation" "$?:$(printf '%s\n' "$out" | grep -c 'check-personal-data-in-log: .*Recorded orchestrator answer')" "1:1"
err=$(TYPESAFE_API_KEY=test-key-123 STUB_EXIT=1 "$S/decide" --resolve "$log" "$work/res4/log.swift" --answer '[]' --source fallback 2>&1)
expect "resolve: a recorded answer cannot be replaced" "$?:$(called):$(jq -c 'select(.input == "log.swift") | .answer' "$work/res4/$store")" '2:no:["number_sensitive"]'

# An otherwise identical project and a damaged local record cannot authorize a review.
mkdir "$work/other"
profile "$work/other" true
cp "$work/res4/log.swift" "$work/other/log.swift"
reset_stub
out=$(HOME=$work/private TYPESAFE_API_KEY=test-key-123 STUB_BODY=$fx/responses/flag "$S/decide" "$log" "$work/other/log.swift")
expect "resolve: original review pending in isolated state" "$?" 3
cp -R "$work/other" "$work/copy"
reset_stub
err=$(HOME=$work/private TYPESAFE_API_KEY=test-key-123 STUB_EXIT=1 "$S/decide" --resolve "$log" "$work/copy/log.swift" --answer '["number_sensitive"]' --source fallback 2>&1)
expect "resolve: pending review belongs to one project" "$?:$(called)" 2:no
evidence=$(find "$work/private" -name '*.json' -type f)
jq 'del(.answer)' "$evidence" >"$work/broken"
mv "$work/broken" "$evidence"
err=$(HOME=$work/private TYPESAFE_API_KEY=test-key-123 STUB_EXIT=1 "$S/decide" --resolve "$log" "$work/other/log.swift" --answer '[]' --source fallback 2>&1)
expect "resolve: incomplete evidence cannot authorize a clear" "$?:$(called):$(lines "$work/other/$store")" 2:no:0
out=$(HOME=$work/private "$S/check" "$work/other" log.swift 2>/dev/null)
expect "check: invalid evidence also leaves a decision open" "$?:$(printf '%s\n' "$out" | tail -1)" "2:check: 0 violations, 1 pending decisions"
hasnt "check: invalid evidence cannot be resolved" "$out" '--resolve'

# A teammate resolved the same request offline before sharing the project record.
out=$(TYPESAFE_API_KEY=test-key-123 STUB_EXIT=28 "$S/decide" "$log" "$work/copy/log.swift")
expect "resolve: timeout offers a fallback" "$?:$(printf '%s' "$out" | jq -r .reason)" 3:network
reset_stub
out=$(TYPESAFE_API_KEY=test-key-123 STUB_BODY=$fx/responses/flag "$S/decide" --resolve "$log" "$work/copy/log.swift" --answer '[]' --source fallback)
expect "resolve: restored access does not recheck an offline review" "$?:$(called):$(lines "$work/copy/$store")" 0:no:1
out=$(TYPESAFE_API_KEY=test-key-123 STUB_BODY=$fx/responses/flag "$S/decide" "$log" "$work/copy/log.swift")
expect "decide: restored access does not reopen a recorded review" "$?:$(called):$(printf '%s' "$out" | jq -r .source)" 0:no:fallback

# The teammate flags a different label. Replay both findings without rewriting Jev's evidence.
out=$("$S/decide" "$log" "$work/other/log.swift")
out=$("$S/decide" --resolve "$log" "$work/other/log.swift" --answer '["public_value_sensitive"]' --source fallback)
expect "resolve: teammate records an offline positive" "$?" 0
both='["number_sensitive","public_value_sensitive"]'
for scenario in preserve oppose prior; do
  project=$work/import-$scenario
  mkdir -p "$project/.ios-architecture"
  profile "$project" true
  cp "$work/other/log.swift" "$project/log.swift"
  out=$(TYPESAFE_API_KEY=test-key-123 STUB_BODY=$fx/responses/flag "$S/decide" "$log" "$project/log.swift")
  reset_stub
  if [ "$scenario" = prior ]; then
    err=$("$S/decide" --resolve "$log" "$project/log.swift" --answer '[]' --source fallback 2>&1)
    prior=$(jq -r .dispute_id "$project/$store")
  fi
  cp "$work/other/$store" "$project/$store"
  if [ "$scenario" = preserve ]; then
    out=$("$S/decide" "$log" "$project/log.swift")
    expect "decide: both flags with the original review" "$?:$(printf '%s' "$out" | jq -c '[.answer,.escalate,has("request")]')" "3:[$both,\"fallback\",true]"
    out=$("$S/check" "$project" log.swift)
    expect "check: both flags block while pending" "$?:$(called):$(printf '%s' "$out" | tail -1)" '1:no:check: 2 violations, 1 pending decisions'
    has "check: credit the imported flag" "$out" 'change privacy: .public to privacy: .private. Recorded fallback answer.'
    has "check: credit the local flag" "$out" 'remove it from the log. Jev p=0.99.'
    for answer in '["number_sensitive"]' '[]'; do
      err=$("$S/decide" --resolve "$log" "$project/log.swift" --answer "$answer" --source fallback 2>&1)
      expect "resolve: cannot drop imported positive ($answer)" "$?:$(cmp -s "$project/$store" "$work/other/$store"; echo $?)" 2:0
      has "resolve: report the conflict" "$err" 'human operator'
    done
    out=$("$S/decide" --resolve "$log" "$project/log.swift" --answer "$both" --source fallback)
    expect "resolve: accept both flags" "$?:$(jq -c .answer "$project/$store")" "0:$both"
    cp "$work/other/$store" "$project/$store"
    out=$("$S/decide" "$log" "$project/log.swift")
    expect "decide: both flags after the review is consumed" "$?:$(printf '%s' "$out" | jq -c .answer)" "0:$both"
    continue
  fi
  if [ "$scenario" = oppose ]; then
    err=$("$S/decide" --resolve "$log" "$project/log.swift" --answer '["public_value_sensitive"]' --source fallback 2>&1)
    prior=$(jq -r .dispute_id "$project/$store")
    expect "resolve: dispute preserves separate findings" "$(jq -c '[.jev_answer,.fallback_answer]' "$project/$store")" '[["number_sensitive"],["public_value_sensitive"]]'
  fi
  out=$("$S/check" "$project" log.swift)
  has "check: report both findings during dispute ($scenario)" "$out" 'check: 2 violations, 1 pending decisions'
  err=$("$S/decide" --adjudicate "$prior" "$log" "$project/log.swift" --answer '[]' --rationale reason --evidence PR-45 2>&1)
  expect "adjudicate: imported finding survives ($scenario)" "$?:$(called)" 2:no
done

# Each fallback must see the original pending decision even if Jev would now fail or change its mind.
for response in network band agree; do
  project=$work/$response
  mkdir "$project"
  profile "$project" true
  cp "$work/res4/log.swift" "$project/log.swift"
  original=$(TYPESAFE_API_KEY=test-key-123 STUB_BODY=$fx/responses/flag "$S/decide" "$log" "$project/log.swift")
  expect "resolve: Jev flags a label and leaves one open ($response)" "$?:$(printf '%s' "$original" | jq -c .answer)" '3:["number_sensitive"]'
  reset_stub
  out=$(TYPESAFE_API_KEY=test-key-123 STUB_BODY=$fx/responses/clear "$S/decide" "$log" "$project/log.swift")
  expect "resolve: retrieving the request preserves the original result ($response)" "$?:$(called):$out" "3:no:$original"
  err=$("$S/decide" --resolve "$log" "$project/log.swift" --answer '["number_sensitive"]' --source orchestrator 2>&1)
  expect "resolve: orchestrator cannot implicitly clear the other label ($response)" "$?" 2
  if [ "$response" = agree ]; then
    mkdir "$project/.ios-architecture"
    jq -c '.answer = ["number_sensitive"]' "$work/copy/$store" >"$project/$store"
    err=$("$S/decide" --resolve "$log" "$project/log.swift" --answer '[]' --source fallback 2>&1)
    expect "resolve: a teammate's preserving record is final" "$?:$err" "2:decision $log is not pending: nothing to resolve"
    cp "$work/copy/$store" "$project/$store"
    out=$(TYPESAFE_API_KEY=test-key-123 STUB_BODY=$fx/responses/clear "$S/decide" "$log" "$project/log.swift")
    expect "decide: a teammate's clear cannot suppress a local pending flag" "$?:$(called):$out" "3:no:$original"
    err=$("$S/decide" --resolve "$log" "$project/log.swift" --answer '["invalid"]' --source fallback 2>&1)
    expect "resolve: an invalid label is not a disagreement" "$?" 2
    out=$(TYPESAFE_API_KEY=test-key-123 STUB_BODY=$fx/responses/clear "$S/decide" --resolve "$log" "$project/log.swift" --answer '["number_sensitive"]' --source fallback)
    expect "resolve: matching fallback replaces only the conflicting answer" "$?:$(called):$(lines "$project/$store"):$(jq -c .answer "$project/$store")" '0:no:1:["number_sensitive"]'
    out=$("$S/check" "$project" log.swift)
    expect "check: recorded agreement still blocks" "$?" 1
    has "check: retained flag credited to fallback" "$out" 'Recorded fallback answer.'
    rm "$project/$store"
    err=$("$S/decide" --resolve "$log" "$project/log.swift" --answer '["number_sensitive"]' --source fallback 2>&1)
    expect "resolve: the original review has been consumed" "$?" 2
    out=$(TYPESAFE_API_KEY=test-key-123 STUB_BODY=$fx/responses/clear "$S/check" "$project" log.swift)
    expect "check: the original flag survives removal of the resolution" "$?:$(called)" 1:no
    continue
  fi
  stub_exit=0
  if [ "$response" = network ]; then
    stub_exit=1
    mkdir "$project/.ios-architecture"
    cp "$work/copy/$store" "$project/$store"  # Earlier clear cannot outlive this dispute.
  fi
  err=$(TYPESAFE_API_KEY=test-key-123 STUB_EXIT=$stub_exit STUB_BODY=$fx/responses/band "$S/decide" --resolve "$log" "$project/log.swift" --answer '[]' --source fallback 2>&1)
  expect "resolve: a fallback cannot drop a flag ($response)" "$?:$(called):$(lines "$project/$store")" 2:no:1
  has "resolve: name the dispute ($response)" "$err" "dispute_id=$(jq -r .dispute_id "$project/$store")"
  has "resolve: disagreement needs a human ($response)" "$err" 'report the disagreement to the human operator'
  err=$("$S/decide" --resolve "$log" "$project/log.swift" --answer '["number_sensitive"]' --source fallback 2>&1)
  expect "resolve: retry until agreement is blocked ($response)" "$?:$(lines "$project/$store")" 2:1
  out=$(TYPESAFE_API_KEY=test-key-123 STUB_BODY=$fx/responses/clear "$S/check" "$project" log.swift)
  expect "check: disagreement keeps original finding ($response)" "$?:$(called)" 1:no
  has "check: original Jev probability ($response)" "$out" 'Jev p=0.99.'
  has "check: disagreement replaces retry directions ($response)" "$out" 'next: report the disagreement to the human operator'
  hasnt "check: no further reviews ($response)" "$out" '--resolve'
done

# The same dispute travels to another checkout. A normal answer cannot settle it.
project=$work/network
portable=$work/portable
cp -R "$project" "$portable"
review=$portable/$store
dispute=$(jq -r .dispute_id "$review" 2>/dev/null)
expect "resolve: stable dispute ID across projects" "${#dispute}:$(jq -r .dispute_id "$work/band/$store" 2>/dev/null)" "64:$dispute"
expect "resolve: store the opposed answers and scores" "$(jq -c '[.input,.source,.jev_answer,.fallback_answer,.probabilities.number_sensitive,.model]' "$review" 2>/dev/null)" '["log.swift","dispute",["number_sensitive"],[],0.99,"jev-1.14.0"]'
# A failed lookup is not a missing review, even when a parent hides the state directory.
blocked=$work/blocked
state_home=$work/locked/state
cp -R "$project" "$blocked"
rm "$blocked/$store"
out=$(XDG_STATE_HOME=$state_home TYPESAFE_API_KEY=test-key-123 STUB_BODY=$fx/responses/flag "$S/decide" "$log" "$blocked/log.swift")
cp "$work/copy/$store" "$blocked/$store"
for dir in "$portable/.ios-architecture" "$state_home/ios-architecture" "$work/locked"; do
  reset_stub
  chmod 600 "$dir"
  if [ ! -x "$dir" ]; then
    if [ "$dir" = "$portable/.ios-architecture" ]; then
      target=$portable; remedy='repair the project store'
    else
      target=$blocked; remedy='repair access to the same state directory'
    fi
    err=$(XDG_STATE_HOME=$state_home TYPESAFE_API_KEY=test-key-123 STUB_BODY=$fx/responses/clear "$S/decide" "$log" "$target/log.swift" 2>&1)
    expect "decide: inaccessible $dir blocks replay and a new call" "$?:$(called)" 2:no
    has "decide: explain the inaccessible store" "$err" "$remedy"
  fi
  chmod 700 "$dir"
done
chmod 555 "$blocked/.ios-architecture" "$state_home/ios-architecture"
out=$(XDG_STATE_HOME=$state_home "$S/decide" "$log" "$blocked/log.swift")
expect "decide: read-only stores retain the local finding" "$?:$(printf '%s' "$out" | jq -c .answer)" '3:["number_sensitive"]'
chmod 700 "$blocked/.ios-architecture" "$state_home/ios-architecture"
reset_stub
out=$(HOME=$work/fresh TYPESAFE_API_KEY=test-key-123 STUB_BODY=$fx/responses/clear "$S/decide" "$log" "$portable/log.swift")
expect "decide: checkout replays the open dispute without a request" "$?:$(called):$(printf '%s' "$out" | jq -r '[.reason,.dispute_id,has("request"),has("escalate")]|join(":")')" "3:no:disagreement:$dispute:false:false"
profile "$portable" false
out=$(HOME=$work/fresh "$S/check" "$portable" log.swift)
expect "check: portable dispute still fails offline" "$?" 1
has "check: identify the dispute" "$out" "dispute_id=$dispute"
err=$(HOME=$work/fresh "$S/decide" --resolve "$log" "$portable/log.swift" --answer '[]' --source operator 2>&1)
expect "resolve: operator is not a regular source" "$?" 2
err=$(HOME=$work/fresh "$S/decide" --resolve "$log" "$portable/log.swift" --answer '["number_sensitive"]' --source fallback 2>&1)
expect "resolve: no fresh fallback on another checkout" "$?" 2

adjudicate() { # project dispute-id answer rationale evidence
  HOME=$work/fresh TYPESAFE_API_KEY=test-key-123 STUB_BODY=$fx/responses/clear "$S/decide" --adjudicate "$2" "$log" "$1/log.swift" --answer "$3" --rationale "$4" --evidence "$5" 2>&1
}
reject_disposition() {
  err=$(adjudicate "$@")
  expect "adjudicate: reject $6" "$?" 2
  hasnt "adjudicate: no metadata in error" "$err" 'private-note'
}
err=$("$S/decide" --adjudicate "$dispute" "$log" "$portable/log.swift" --answer '[]' --rationale reason 2>&1)
expect "adjudicate: evidence is mandatory" "$?" 2
reject_disposition "$portable" bad '[]' reason PR-42 'wrong ID'
reject_disposition "$work/copy" "$dispute" '[]' reason PR-42 'regular resolution'
reject_disposition "$portable" "$dispute" '["bogus"]' reason PR-42 'unknown flag'
reject_disposition "$portable" "$dispute" '[] []' reason PR-42 'multiple answers'
reject_disposition "$portable" "$dispute" '[]' ' ' PR-42 'blank rationale'
reject_disposition "$portable" "$dispute" '[]' reason '' 'blank evidence'
for field in "$(printf 'private-note\nx')" "$(printf 'private-note\tx')" "$(printf 'private-note%0500d' 1)" /private/private-note 'private-note test-key-123'; do
  reject_disposition "$portable" "$dispute" '[]' "$field" PR-42 'unsafe rationale'
  reject_disposition "$portable" "$dispute" '[]' reason "$field" 'unsafe evidence'
done
printf 'logger.info("changed")\n' >>"$portable/log.swift"
reject_disposition "$portable" "$dispute" '[]' reason PR-42 'changed request'
cp "$project/log.swift" "$portable/log.swift"
printf '\n' >>"$work/skill/decisions/$log.json"
err=$("$work/skill/scripts/decide" --adjudicate "$dispute" "$log" "$portable/log.swift" --answer '[]' --rationale reason --evidence PR-42 2>&1)
expect "adjudicate: changed definition cannot inherit the dispute" "$?" 2
cp "$S/../decisions/$log.json" "$work/skill/decisions/$log.json"
expect "adjudicate: invalid attempts leave the dispute untouched" "$(cmp -s "$review" "$project/$store"; echo $?)" 0
printf '#!/bin/sh\ncase $2 in */resolutions.jsonl) exit 1 ;; esac\nexec /bin/mv "$@"\n' >"$work/fail-save/mv"
out=$(PATH=$work/fail-save:$PATH adjudicate "$portable" "$dispute" '[]' 'Verified synthetic counter' PR-42)
expect "adjudicate: failed rename keeps the dispute open" "$?:$(jq -r .source "$review")" 2:dispute
has "adjudicate: report the project store error" "$out" 'resolutions.jsonl'
out=$(adjudicate "$portable" "$dispute" '[]' 'Verified synthetic counter' PR-42)
expect "adjudicate: explicitly clear a disputed flag offline" "$?:$(called)" 0:no
hasnt "adjudicate: no rationale in result" "$out" 'Verified synthetic counter'
expect "adjudicate: portable disposition retains the dispute" "$(jq -c '[.source,.answer,.jev_answer,.fallback_answer,.rationale,.evidence,.probabilities.number_sensitive]' "$review" 2>/dev/null)" '["operator",[],["number_sensitive"],[],"Verified synthetic counter","PR-42",0.99]'
for text in "$work" 'patient.age' 'request' 'test-key-123'; do
  hasnt "adjudicate: no $text in store" "$(cat "$review" 2>/dev/null)" "$text"
done
reject_disposition "$portable" "$dispute" '["number_sensitive"]' reason PR-43 'second disposition'
out=$(HOME=$work/another TYPESAFE_API_KEY=counter "$S/check" "$portable" log.swift)
expect "check: offline checkout replays the disposition" "$?:$(called)" 0:no
cp "$review" "$project/$store"
for home in "$HOME" "$work/another"; do
  out=$(HOME=$home TYPESAFE_API_KEY=test-key-123 STUB_BODY=$fx/responses/flag "$S/check" "$project" log.swift)
  expect "check: closure wins over matching local dispute or no history" "$?:$(called)" 0:no
  has "check: credit operator" "$out" "resolved: log.swift: $log: source operator"
  hasnt "check: keep metadata out of diagnostics" "$out" 'PR-42'
done
for damage in 'del(.rationale)' '.evidence=" "' '.dispute_id="bad"' '.jev_answer=[]' 'del(.fallback_answer)' '.answer=["bogus"]' '.probabilities.number_sensitive=0.1' '.request="private-note"'; do
  jq -c "$damage" "$review" >"$project/$store"
  out=$(HOME=$work/empty TYPESAFE_API_KEY=test-key-123 STUB_BODY=$fx/responses/clear "$S/decide" "$log" "$project/log.swift" 2>&1)
  expect "decide: malformed disposition blocks ($damage)" "$?:$(called)" 2:no
done
cp "$review" "$project/$store"

# Hiding the project record cannot make an observed dispute eligible for another fallback.
rm "$portable/$store"
out=$(HOME=$work/fresh "$S/decide" "$log" "$portable/log.swift")
expect "decide: local dispute survives missing project record" "$?:$(printf '%s' "$out" | jq -r .dispute_id)" "3:$dispute"
evidence=$(find "$work/fresh" -name '*.json' -type f)
jq 'del(.dispute_id,.fallback_answer)' "$evidence" >"$work/legacy.json"
cp "$work/legacy.json" "$evidence"
reject_disposition "$portable" "$dispute" '[]' reason PR-42 'legacy dispute without opposing labels'
out=$(HOME=$work/fresh "$S/decide" "$log" "$portable/log.swift")
expect "decide: legacy local dispute stays blocked" "$?:$(printf '%s' "$out" | jq -r .reason)" '3:disagreement'
cp "$project/$store" "$review"
out=$(HOME=$work/fresh "$S/decide" "$log" "$portable/log.swift" 2>&1)
expect "decide: no inferred match for legacy dispute" "$?" 2
out=$(adjudicate "$work/band" "$dispute" '["number_sensitive"]' 'Confirmed personal data' PR-55)
expect "adjudicate: uphold the finding" "$?" 0
out=$(HOME=$work/new "$S/check" "$work/band" log.swift)
expect "check: upheld finding still fails" "$?" 1
has "check: name the human disposition" "$out" 'Recorded operator answer.'

# A dispute can include a different positive from the fallback. Keep it in the final answer.
project=$work/opposed
mkdir "$project"
profile "$project" true
cp "$portable/log.swift" "$project/log.swift"
out=$(TYPESAFE_API_KEY=test-key-123 STUB_BODY=$fx/responses/flag "$S/decide" "$log" "$project/log.swift")
reset_stub
ln -s "$portable/.ios-architecture" "$project/.ios-architecture"
err=$("$S/decide" --resolve "$log" "$project/log.swift" --answer '["public_value_sensitive"]' --source fallback 2>&1)
expect "resolve: unsafe project write blocked" "$?" 2
has "resolve: report project write failure" "$err" 'resolutions.jsonl'
rm "$project/.ios-architecture"
out=$(TYPESAFE_API_KEY=test-key-123 STUB_BODY=$fx/responses/clear "$S/decide" "$log" "$project/log.swift")
other=$(printf '%s' "$out" | jq -r .dispute_id)
expect "decide: keep the local dispute after failed project write" "${#other}:$(printf '%s' "$out" | jq -r .reason):$(called)" "64:disagreement:no"
[ "$other" != "$dispute" ] && ok || bad 'decide: different opposing flags change the ID'
for final in '[]' '["public_value_sensitive"]'; do
  out=$("$S/decide" --adjudicate "$other" "$log" "$project/log.swift" --answer "$final" --rationale 'Checked both labels' --evidence PR-44 2>&1)
  rc=$?
  if [ "$final" = '[]' ]; then expect "adjudicate: keep fallback positive" "$rc" 2
  else expect "adjudicate: human can settle after store repair" "$rc:$(called)" 0:no; fi
done

cp "$review" "$project/$store"
out=$(TYPESAFE_API_KEY=test-key-123 STUB_BODY=$fx/responses/clear "$S/decide" "$log" "$project/log.swift" 2>&1)
expect "decide: different local dispute blocks a shared closure" "$?:$(called)" 2:no
has "decide: report the conflict" "$out" 'human operator'
rm "$project/$store"
jq '.answers.public_value_sensitive.noul=0.95 | .answers.number_sensitive.noul=0.27' "$fx/responses/flag/number_sensitive.json" >"$mixed/number_sensitive.json"
out=$(HOME=$work/independent TYPESAFE_API_KEY=test-key-123 STUB_BODY=$mixed "$S/decide" "$log" "$project/log.swift")
expect "decide: a different local flag" "$(printf '%s' "$out" | jq -c .answer)" '["public_value_sensitive"]'
cp "$review" "$project/$store"
reset_stub
out=$(HOME=$work/independent TYPESAFE_API_KEY=test-key-123 STUB_BODY=$fx/responses/clear "$S/decide" "$log" "$project/log.swift" 2>&1)
expect "decide: shared closure cannot erase an unrelated Jev flag" "$?:$(called)" 2:no

# A different input or decision definition needs a fresh assessment before a review can be recorded.
project=$work/agree
cp "$project/log.swift" "$project/different.swift"
out=$(TYPESAFE_API_KEY=test-key-123 STUB_BODY=$fx/responses/flag "$S/decide" "$log" "$project/different.swift")
expect "resolve: another file has its own pending review" "$?" 3
reset_stub
printf 'logger.info("changed")\n' >>"$project/different.swift"
err=$(TYPESAFE_API_KEY=test-key-123 STUB_EXIT=1 "$S/decide" --resolve "$log" "$project/different.swift" --answer '[]' --source fallback 2>&1)
expect "resolve: changed input has no pending review" "$?:$(called)" 2:no
out=$(TYPESAFE_API_KEY=test-key-123 STUB_BODY=$fx/responses/band "$S/decide" "$log" "$project/different.swift")
expect "resolve: assess a changed input" "$?:$(called)" 3:yes
printf '\n' >>"$work/skill/decisions/$log.json"
reset_stub
err=$(TYPESAFE_API_KEY=test-key-123 STUB_EXIT=1 "$work/skill/scripts/decide" --resolve "$log" "$project/different.swift" --answer '[]' --source fallback 2>&1)
expect "resolve: changed decision definition has no pending review" "$?:$(called)" 2:no
out=$(TYPESAFE_API_KEY=test-key-123 STUB_BODY=$fx/responses/clear "$work/skill/scripts/decide" "$log" "$project/different.swift")
expect "resolve: assess a changed decision definition" "$?:$(called)" 0:yes

# Choice and text decisions; the store falls back to the git work tree; route skips the store.
out=$(cd "$work/clean" && "$S/decide" out-of-bounds Read NFC tags)
expect "resolve: Choice needs a fallback" "$?" 3
out=$(cd "$work/clean" && "$S/decide" --resolve out-of-bounds Read NFC tags --answer '"nfc"' --source fallback 2>&1)
expect "resolve: a Choice answer outside the options is refused" "$?" 2
out=$(cd "$work/clean" && "$S/decide" --resolve out-of-bounds Read NFC tags --answer '"none"' --source fallback)
expect "resolve: a no_match answer is recorded in the git work tree" "$?:$(jq -r '.input + " " + .answer' "$work/clean/$store")" "0:Read NFC tags none"
out=$(cd "$work/clean" && "$S/decide" out-of-bounds Read NFC tags)
expect "resolve: decide returns the recorded answer" "$?:$(printf '%s\n' "$out" | jq -c '[.source, .answer]')" '0:["fallback","none"]'
reset_stub
out=$("$S/route" "$work/clean")
expect "route: the resolution store has no row and no decision" "$?:$(called):$(rows "$out" "$store")" "0:no:none"
printf '{"code_may_leave_machine": false}\n' >"$work/clean/ios-architecture.json"
out=$("$S/route" "$work/clean")
expect "route: the profile has no row and no decision" "$?:$(called):$(rows "$out" ios-architecture.json):$(printf '%s\n' "$out" | grep -c '^pending:')" "0:no:none:0"
rm "$work/clean/ios-architecture.json"

# Confident findings are human-only dispositions, never ordinary agent resolutions.
for id in check-business-rules-in-view check-trust-boundary-input check-personal-data-in-log; do
  project=$work/confident-$id
  mkdir "$project"
  profile "$project" true
  if [ "$id" = check-business-rules-in-view ]; then
    printf 'struct Form: View { var body: some View { Text("Form") } }\n' >"$project/input.swift"
  elif [ "$id" = check-trust-boundary-input ]; then
    printf 'func paste() { redeem(UIPasteboard.general.string ?? "") }\n' >"$project/input.swift"
  else
    cp "$fx/calibration/log/age-number.swift" "$project/input.swift"
  fi
  confident=$work/confident-response
  mkdir -p "$confident"
  cp "$fx/responses/flag/"*.json "$confident/"
  jq '.answers |= with_entries(.value.noul = 0.99)' "$fx/responses/trust-low/link_side_effect.json" >"$confident/link_side_effect.json"
  jq '.answers |= with_entries(.value.noul = 0.99)' "$fx/responses/flag/number_sensitive.json" >"$confident/number_sensitive.json"
  out=$(TYPESAFE_API_KEY=test-key-123 STUB_BODY=$confident "$S/decide" "$id" "$project/input.swift")
  expect "confident: fully decided flag ($id)" "$?" 0
  flag=$(printf '%s' "$out" | jq -r .flag_id)
  expect "confident: scoped identifier ($id)" "${#flag}" 64
  reset_stub
  out=$("$S/check" "$project" input.swift)
  rc=$?
  if [ "$id" = check-business-rules-in-view ]; then expect "confident: advisory stays nonblocking" "$rc" 0
  else expect "confident: security flags block before disposition ($id)" "$rc" 1; fi
  err=$("$S/decide" --resolve "$id" "$project/input.swift" --answer '[]' --source fallback 2>&1)
  expect "confident: fallback cannot dismiss ($id)" "$?:$(called)" 2:no
  for meta in '' ' ' /private/path "$(printf 'two\nlines')"; do
    err=$("$S/decide" --adjudicate "$flag" "$id" "$project/input.swift" --answer '[]' --rationale "$meta" --evidence PR-50 2>&1)
    expect "confident: mandatory safe rationale ($id)" "$?:$(called)" 2:no
  done
  err=$("$S/decide" --adjudicate wrong "$id" "$project/input.swift" --answer '[]' --rationale reviewed --evidence PR-50 2>&1)
  expect "confident: wrong identifier ($id)" "$?:$(called)" 2:no
  for final in '["bogus"]' '[] []'; do
    err=$("$S/decide" --adjudicate "$flag" "$id" "$project/input.swift" --answer "$final" --rationale reviewed --evidence PR-50 2>&1)
    expect "confident: invalid final answer ($id)" "$?" 2
  done
  err=$("$S/decide" --adjudicate "$flag" "$id" "$project/input.swift" --answer '[]' --rationale reviewed --evidence '' 2>&1)
  expect "confident: evidence is mandatory ($id)" "$?" 2
  # This exercises the operator CLI with synthetic data; no real finding is dismissed.
  out=$("$S/decide" --adjudicate "$flag" "$id" "$project/input.swift" --answer '[]' --rationale 'Reviewed synthetic fixture' --evidence PR-50)
  expect "confident: operator disposition without Jev ($id)" "$?:$(called)" 0:no
  out=$("$S/check" "$project" input.swift)
  expect "confident: cleared check ($id)" "$?" 0
  has "confident: resolved output ($id)" "$out" "resolved: input.swift: $id: source operator"
  has "confident: scope and metadata retained ($id)" "$(jq -c '[.source,.rationale,.evidence,(.input_sha256|length),(.decision_sha256|length)]' "$project/$store")" '["operator","Reviewed synthetic fixture","PR-50",64,64]'
  err=$("$S/decide" --adjudicate "$flag" "$id" "$project/input.swift" --answer '[]' --rationale reviewed --evidence PR-51 2>&1)
  expect "confident: disposition is final ($id)" "$?" 2
  cp "$project/$store" "$work/flag-record"
  for damage in 'del(.rationale)' '.evidence=" "' '.flag_id="wrong"' '.jev_answer=[]' '.answer=["bogus"]' '.request="source"' '.source="flag" | del(.answer,.rationale,.evidence)'; do
    jq -c "$damage" "$work/flag-record" >"$project/$store"
    out=$(HOME=$work/no-history "$S/decide" "$id" "$project/input.swift" 2>&1)
    expect "confident: malformed disposition blocks ($id, $damage)" "$?:$(called)" 2:no
  done
  cp "$work/flag-record" "$project/$store"
  cp -R "$project" "$project-copy"
  out=$(HOME=$work/no-history "$S/check" "$project-copy" input.swift)
  expect "confident: portable exact-content disposition ($id)" "$?:$(called)" 0:no
  printf '\n' >>"$work/skill/decisions/$id.json"
  err=$("$work/skill/scripts/decide" --adjudicate "$flag" "$id" "$project/input.swift" --answer '[]' --rationale reviewed --evidence PR-51 2>&1)
  expect "confident: changed definition cannot inherit a disposition ($id)" "$?:$(called)" 2:no
  cp "$S/../decisions/$id.json" "$work/skill/decisions/$id.json"
  # For the log check this comment is outside its extracted request; whole-file scope still expires.
  printf '// changed content\n' >>"$project/input.swift"
  err=$("$S/decide" --adjudicate "$flag" "$id" "$project/input.swift" --answer '[]' --rationale reviewed --evidence PR-51 2>&1)
  expect "confident: changed content cannot inherit a disposition ($id)" "$?:$(called)" 2:no
  profile "$project" false
  out=$("$S/check" "$project" input.swift)
  hasnt "confident: changed content has no resolution ($id)" "$out" 'resolved:'
done

# A confident local flag cannot erase an independently recorded fallback-positive label.
project=$work/confident-import
mkdir "$project"
profile "$project" false
cp "$fx/calibration/log/age-number.swift" "$project/log.swift"
out=$("$S/decide" "$log" "$project/log.swift")
out=$("$S/decide" --resolve "$log" "$project/log.swift" --answer '["public_value_sensitive"]' --source fallback)
cp "$project/$store" "$work/imported-flag"
rm "$project/$store"
profile "$project" true
jq '.answers.number_sensitive.noul=0.99 | .answers.public_value_sensitive.noul=0.01' "$fx/responses/flag/number_sensitive.json" >"$confident/number_sensitive.json"
out=$(TYPESAFE_API_KEY=test-key-123 STUB_BODY=$confident "$S/decide" "$log" "$project/log.swift")
expect "confident: local security flag is fully decided" "$?" 0
cp "$work/imported-flag" "$project/$store"
out=$("$S/decide" "$log" "$project/log.swift")
expect "confident: combine imported and local positives" "$(printf '%s' "$out" | jq -c .answer)" '["number_sensitive","public_value_sensitive"]'
flag=$(printf '%s' "$out" | jq -r .flag_id)
reset_stub
err=$("$S/decide" --adjudicate "$flag" "$log" "$project/log.swift" --answer '[]' --rationale reviewed --evidence PR-52 2>&1)
expect "confident: operator cannot drop fallback positive" "$?:$(called)" 2:no
out=$("$S/decide" --adjudicate "$flag" "$log" "$project/log.swift" --answer '["public_value_sensitive"]' --rationale 'Reviewed synthetic counter' --evidence PR-52)
expect "confident: operator may clear only the local flag" "$?:$(called)" 0:no
out=$("$S/check" "$project" log.swift)
expect "confident: retained fallback-positive still blocks" "$?" 1
has "confident: retained finding credits operator" "$out" 'Recorded operator answer.'
printf '// unrelated edit outside the extracted log lines\n' >>"$project/log.swift"
out=$("$S/decide" "$log" "$project/log.swift")
expect "confident: edit expires dismissal but preserves independent fallback positives" "$?:$(printf '%s' "$out" | jq -c .answer)" '0:["number_sensitive","public_value_sensitive"]'
flag=$(printf '%s' "$out" | jq -r .flag_id)
err=$("$S/decide" --adjudicate "$flag" "$log" "$project/log.swift" --answer '[]' --rationale reviewed --evidence PR-53 2>&1)
expect "confident: expired disposition cannot hide fallback flags" "$?:$(called)" 2:no
out=$("$S/check" "$project" log.swift)
expect "confident: both positives block after an unrelated edit" "$?" 1
has "confident: stale fallback remains visible" "$out" 'Recorded fallback answer.'

# An isolated business-rule flag is visible but cannot block an otherwise clean check.
project=$work/advisory
mkdir "$project"
profile "$project" true
printf 'struct Form: View { var body: some View { Text("Form") } }\n' >"$project/Form.swift"
out=$(TYPESAFE_API_KEY=test-key-123 STUB_BODY=$fx/responses/flag "$S/check" "$project" Form.swift)
expect "advisory: business-rule flag does not change exit status" "$?" 0
has "advisory: visible finding" "$out" 'advisory: Form.swift:1: check-business-rules-in-view:'
has "advisory: not counted as a violation" "$out" 'check: 0 violations, 0 pending decisions'

# ---------- existing-app profile ----------
# An existing project holds a profile with only code_may_leave_machine.
cp -R "$fx/project-good" "$work/existing"
printf '{"code_may_leave_machine": true}\n' >"$work/existing/ios-architecture.json"
reset_stub
out=$(TYPESAFE_API_KEY=test-key-123 STUB_BODY=$fx/responses/clear "$S/check" "$work/existing" "$view")
expect "profile: check calls Jev with an existing-app profile" "$?:$(called):$(printf '%s\n' "$out" | tail -1)" "0:yes:check: 0 violations, 0 pending decisions"
reset_stub
out=$(TYPESAFE_API_KEY=test-key-123 STUB_BODY=$fx/responses/clear "$S/decide" check-business-rules-in-view "$work/existing/$view")
expect "profile: decide calls Jev with an existing-app profile" "$?:$(called):$(printf '%s\n' "$out" | jq -r .source)" "0:yes:jev"
printf '{"code_may_leave_machine": false}\n' >"$work/existing/ios-architecture.json"
reset_stub
out=$(TYPESAFE_API_KEY=test-key-123 STUB_BODY=$fx/responses/flag "$S/check" "$work/existing" "$view")
expect "profile: false in an existing-app profile escalates without a call" "$?:$(called):$(printf '%s\n' "$out" | grep -c 'reason=code_may_not_leave_machine')" "3:no:2"
printf '{}\n' >"$work/existing/ios-architecture.json"
reset_stub
out=$(TYPESAFE_API_KEY=test-key-123 STUB_BODY=$fx/responses/flag "$S/decide" check-business-rules-in-view "$work/existing/$view")
expect "profile: a profile without the field escalates without a call" "$?:$(called):$(printf '%s\n' "$out" | jq -r .reason)" "3:no:code_may_not_leave_machine"
(cd "$work/existing" && "$S/decide" --resolve check-business-rules-in-view "$view" --answer '[]' --source fallback >/dev/null)
expect "profile: the resolution store is in the folder of an existing-app profile" "$?:$(lines "$work/existing/$store")" "0:1"

# ---------- migration-sort ----------
mkdir "$work/legacy"
profile "$work/legacy" false
cp "$fx/calibration/layer/"*.swift "$work/legacy/"
out=$("$S/migration-sort" "$work/legacy")
expect "migration-sort: exit 3 with 1 pending file" "$?" 3
expect "migration-sort: grep pass" "$(printf '%s\n' "$out" | grep -v '^pending' | paste -sd' ' -)" "APIClient.swift: service (script) AppDelegate.swift: shell (script) CartTotalsTests.swift: test (script) Colors.generated.swift: none (script) Money.swift: domain (script) OrdersViewController.swift: feature (script)"
has "migration-sort: ambiguous file goes to decide" "$out" "pending: CheckoutViewController.swift: migration-layer: escalate=fallback tier=small reason=code_may_not_leave_machine; next: run scripts/decide migration-layer CheckoutViewController.swift, give only its request object to a subagent of tier small, record that answer with scripts/decide --resolve migration-layer CheckoutViewController.swift --answer <json> --source fallback, then run scripts/migration-sort again"
profile "$work/legacy" true
out=$(TYPESAFE_API_KEY=test-key-123 STUB_BODY=$fx/responses/choice "$S/migration-sort" "$work/legacy" CheckoutViewController.swift)
expect "migration-sort: Jev sorts the ambiguous file and names the model" "$?:$out" "0:CheckoutViewController.swift: feature (jev)
decided: CheckoutViewController.swift: migration-layer: jev model jev-1.14.0"

# ---------- decide ----------
d=$work/dp
mkdir "$d"
profile "$d" true
cp "$fx/project-good/$view" "$d/view.swift"
cp "$d/view.swift" "$d/flagged.swift"
cp "$fx/calibration/log/age-number.swift" "$d/log.swift"
cp "$fx/calibration/layer/CheckoutViewController.swift" "$d/layer.swift"
printf 'struct Plain {}\n' >"$d/plain.swift"

reset_stub
out=$(TYPESAFE_API_KEY=test-key-123 STUB_BODY=$fx/responses/flag "$S/decide" check-business-rules-in-view "$d/flagged.swift")
expect "decide: decided exits 0" "$?" 0
expect "decide: decided result" "$(printf '%s\n' "$out" | jq -c '[.decision, .source, .model, .answer, .probabilities, has("escalate")]')" '["check-business-rules-in-view","jev","jev-1.14.0",["business_rule_in_ui"],{"business_rule_in_ui":0.98},false]'
expect "decide: key is not in curl argv" "$(grep -c test-key-123 "$STUB_LOG.argv")" 0
has "decide: curl reads its config from stdin" "$(cat "$STUB_LOG.argv")" "--config"
expect "decide: key goes to curl on stdin" "$(cat "$STUB_LOG.stdin")" 'header = "Authorization: Bearer test-key-123"'
has "decide: endpoint" "$(cat "$STUB_LOG.argv")" "https://api.typesafe.ai/v1/systemone"
hasnt "decide: key is not in the output" "$out" "test-key-123"

out=$(TYPESAFE_API_KEY=test-key-123 STUB_BODY=$fx/responses/band "$S/decide" check-personal-data-in-log "$d/log.swift")
expect "decide: a security decision below threshold exits 3" "$?" 3
expect "decide: a security decision below threshold escalates to a medium fallback" "$(printf '%s\n' "$out" | jq -c '[.source, .escalate, .fallback_tier, .reason, .answer, (.request.questions | keys)]')" '["jev","fallback","medium","below_threshold",[],["number_sensitive","public_value_sensitive"]]'

reset_stub
out=$(TYPESAFE_API_KEY=test-key-123 STUB_BODY=$fx/responses/clear "$S/decide" "$log" "$d/log.swift")
expect "decide: an undecided Jev score without flags is not retried" "$?:$(called):$(printf '%s' "$out" | jq -r .reason)" 3:no:below_threshold
cp "$d/log.swift" "$d/clear.swift"
out=$(TYPESAFE_API_KEY=test-key-123 STUB_BODY=$fx/responses/clear "$S/decide" check-personal-data-in-log "$d/clear.swift")
expect "decide: log check clears at a low score" "$?:$(printf '%s\n' "$out" | jq -c .answer)" "0:[]"

out=$(TYPESAFE_API_KEY=test-key-123 STUB_BODY=$fx/responses/log-low "$S/decide" check-personal-data-in-log "$d/clear.swift")
expect "decide: log check clears at 0.25 or less" "$?:$(printf '%s\n' "$out" | jq -c '[.answer, has("escalate")]')" '0:[[],false]'
cp "$fx/calibration/trust/parsed-deeplink.swift" "$d/trust.swift"
out=$(TYPESAFE_API_KEY=test-key-123 STUB_BODY=$fx/responses/trust-low "$S/decide" check-trust-boundary-input "$d/trust.swift")
expect "decide: trust-boundary check clears only at 0.05 or less" "$?:$(printf '%s\n' "$out" | jq -c '[.answer, .escalate, .fallback_tier]')" '3:[[],"fallback","medium"]'
err=$(cd "$d" && TYPESAFE_API_KEY=test-key-123 STUB_BODY=$fx/responses/trust-low "$S/decide" --resolve check-trust-boundary-input trust.swift --answer '[]' --source orchestrator 2>&1)
expect "decide: an orchestrator clear of the trust-boundary check is refused" "$?:$err" "2:decision check-trust-boundary-input is a security or privacy decision: the orchestrator can only flag it; a fallback subagent of tier medium that did not write the code clears it"
# The trust-boundary pre-filter sends each incoming-input API to Jev and keeps outgoing request builders out.
tb_source() { # swift-file: prints the decide source, jev or script
  TYPESAFE_API_KEY=test-key-123 STUB_BODY=$fx/responses/trust-low "$S/decide" check-trust-boundary-input "$1" | jq -r .source
}
while IFS= read -r line; do
  printf '%s\n' "$line" >"$d/tb.swift"
  expect "decide: trust-boundary input routes to Jev: $line" "$(tb_source "$d/tb.swift")" jev
done <<'EOF'
.onOpenURL { url in router.open(url) }
func application(_ app: UIApplication, open url: URL, options: [UIApplication.OpenURLOptionsKey: Any] = [:]) -> Bool {
func scene(_ scene: UIScene, openURLContexts URLContexts: Set<UIOpenURLContext>) {
let launchURL = connectionOptions.urlContexts.first?.url
func scene(_ scene: UIScene, continue userActivity: NSUserActivity) {
.onContinueUserActivity("com.example.view") { activity in open(activity) }
let activity = connectionOptions.userActivities.first
let code = UIPasteboard.general.string ?? ""
PasteButton(payloadType: String.self) { strings in redeem(strings) }
.pasteDestination(for: String.self) { strings in redeem(strings) }
.dropDestination(for: URL.self) { urls, _ in open(urls) }
.onDrop(of: [.url], isTargeted: nil) { providers in load(providers) }
func load(_ providers: [NSItemProvider]) {
let items = extensionContext?.inputItems as? [NSExtensionItem] ?? []
.fileImporter(isPresented: $importing, allowedContentTypes: [.json]) { result in load(result) }
let picker = UIDocumentPickerViewController(forOpeningContentTypes: [.json])
init(configuration: ReadConfiguration) throws {
struct OpenNoteIntent: AppIntent {
@Parameter(title: "Note") var noteID: String
struct NoteQuery: EntityQuery {
func application(_ application: UIApplication, didReceiveRemoteNotification userInfo: [AnyHashable: Any]) async -> UIBackgroundFetchResult {
func userNotificationCenter(_ center: UNUserNotificationCenter, didReceive response: UNNotificationResponse) async {
extension AppDelegate: UNUserNotificationCenterDelegate {
func userNotificationCenter(_ center: UNUserNotificationCenter, willPresent notification: UNNotification) async -> UNNotificationPresentationOptions {
let link = notification.request.content.userInfo["link"] as? String
let action = connectionOptions.shortcutItem?.type
func windowScene(_ windowScene: UIWindowScene, performActionFor shortcutItem: UIApplicationShortcutItem) async -> Bool {
let item = UIApplicationShortcutItem(type: "compose", localizedTitle: "Compose")
PhotosPicker(selection: $selection, matching: .images) { Text("Choose") }
let picker = PHPickerViewController(configuration: config)
@State private var selection: PhotosPickerItem?
let data = try await item.loadTransferable(type: Data.self)
init?(url: URL) {
guard let components = URLComponents(url: url, resolvingAgainstBaseURL: false) else { return nil }
let components = URLComponents(string: link)
let components = URLComponents(url: userActivity.webpageURL!, resolvingAgainstBaseURL: true)
EOF
while IFS= read -r line; do
  printf '%s\n' "$line" >"$d/tb.swift"
  expect "decide: an outgoing request builder skips Jev: $line" "$(tb_source "$d/tb.swift")" script
done <<'EOF'
var components = URLComponents(url: baseURL.appending(path: endpoint.path), resolvingAgainstBaseURL: false)
components?.queryItems = endpoint.query
let components = URLComponents(string: "https://api.example.com/search")
return endpoint.query.isEmpty ? url : url.appending(queryItems: endpoint.query)
let reason = (error as NSError).userInfo[NSLocalizedFailureReasonErrorKey] as? String
NotificationCenter.default.publisher(for: .didSync).compactMap { $0.userInfo?["count"] as? Int }
EOF
for f in "$fx"/calibration/trust/*.swift; do
  expect "decide: calibration fixture $(basename "$f") routes to Jev" "$(tb_source "$f")" jev
done
cp "$S/../template/Packages/Networking/Sources/Networking/LiveHTTPClient.swift" "$d/tb.swift"
expect "decide: the template HTTP client skips Jev" "$(tb_source "$d/tb.swift")" script

reset_stub
printf 'logger.info("no key")\n' >>"$d/log.swift"
out=$("$S/decide" check-personal-data-in-log "$d/log.swift")
expect "decide: no key exits 3 without a call" "$?:$(called)" "3:no"
expect "decide: no key result" "$(printf '%s\n' "$out" | jq -c '[.escalate, .fallback_tier, .reason, .answer]')" '["fallback","medium","no_api_key",null]'
expect "decide: escalation carries the exact question and input" "$(printf '%s\n' "$out" | jq -c '[.request.state.file.path, (.request.state.file.content | test("patient.age")), (.request.questions.number_sensitive.instructions | length > 0), (.request.thresholds | keys)]')" '["log.swift",true,true,["number_sensitive","public_value_sensitive"]]'

reset_stub
out=$(STUB_KEYCHAIN=kc-key-456 STUB_BODY=$fx/responses/clear "$S/decide" check-personal-data-in-log "$d/log.swift")
expect "decide: retry the same input with a key from the Keychain" "$?:$(cat "$STUB_LOG.stdin" 2>/dev/null)" '0:header = "Authorization: Bearer kc-key-456"'

reset_stub
err=$(TYPESAFE_API_KEY=test-key-123 STUB_BODY=$fx/responses/flag "$S/decide" --resolve "$log" "$d/log.swift" --answer '[]' --source fallback 2>&1)
expect "resolve: a Jev clear retires the offline review" "$?:$(called):$(lines "$d/$store"):$err" "2:no:0:decision $log is not pending: nothing to resolve"

reset_stub
out=$(TYPESAFE_API_KEY='bad key"' "$S/decide" check-business-rules-in-view "$d/view.swift")
expect "decide: invalid key exits 3 without a call" "$?:$(called):$(printf '%s\n' "$out" | jq -r .reason)" "3:no:invalid_api_key"

out=$(TYPESAFE_API_KEY=test-key-123 STUB_BODY=$fx/responses/flag STUB_CODE=500 "$S/decide" check-business-rules-in-view "$d/view.swift")
expect "decide: HTTP error escalates to fallback" "$?:$(printf '%s\n' "$out" | jq -r '[.escalate, .fallback_tier, .reason] | join(" ")')" "3:fallback small http_500"

out=$(TYPESAFE_API_KEY=test-key-123 STUB_BODY=$fx/responses/flag STUB_EXIT=28 "$S/decide" check-business-rules-in-view "$d/view.swift")
expect "decide: network error or timeout escalates to fallback" "$?:$(printf '%s\n' "$out" | jq -r .reason)" "3:network"

out=$(TYPESAFE_API_KEY=test-key-123 STUB_BODY=$fx/responses/bad "$S/decide" check-business-rules-in-view "$d/view.swift")
expect "decide: malformed answer escalates to fallback" "$?:$(printf '%s\n' "$out" | jq -r .reason)" "3:bad_response"

profile "$d" false
reset_stub
out=$(TYPESAFE_API_KEY=test-key-123 STUB_BODY=$fx/responses/flag "$S/decide" check-business-rules-in-view "$d/view.swift")
expect "decide: code_may_leave_machine false exits 3 without a call" "$?:$(called):$(printf '%s\n' "$out" | jq -r .reason)" "3:no:code_may_not_leave_machine"
rm "$d/ios-architecture.json"
out=$(TYPESAFE_API_KEY=test-key-123 STUB_BODY=$fx/responses/flag "$S/decide" check-business-rules-in-view "$d/view.swift")
expect "decide: missing profile exits 3 without a call" "$?:$(called):$(printf '%s\n' "$out" | jq -r .reason)" "3:no:code_may_not_leave_machine"
profile "$d" true

out=$(TYPESAFE_API_KEY=test-key-123 "$S/decide" check-personal-data-in-log "$d/plain.swift")
expect "decide: script pass answers without a call" "$?:$(called):$out" '0:no:{"decision":"check-personal-data-in-log","source":"script","answer":[],"probabilities":null}'

printf 'let logger = Logger()\nlogger.info("key %s%s")\n' AKIA IOSFODNN7EXAMPLE >"$d/secret.swift"
out=$(TYPESAFE_API_KEY=test-key-123 STUB_BODY=$fx/responses/flag "$S/decide" check-personal-data-in-log "$d/secret.swift")
expect "decide: a file with a secret never leaves the machine" "$?:$(called):$(printf '%s\n' "$out" | jq -r .reason)" "3:no:secret_in_input"

evidence=$(cat "$HOME"/.local/state/ios-architecture/*.json)
hasnt "decide: local evidence omits source" "$evidence" 'patient.age'
hasnt "decide: local evidence omits secret literals" "$evidence" 'IOSFODNN7EXAMPLE'
hasnt "decide: local evidence omits API credentials" "$evidence" 'test-key-123'
out=$(TYPESAFE_API_KEY=test-key-123 STUB_BODY=$fx/responses/choice "$S/decide" migration-layer "$d/layer.swift")
expect "decide: choice decided" "$?:$(printf '%s\n' "$out" | jq -c '[.answer, .probabilities.feature]')" '0:["feature",0.98]'
out=$(TYPESAFE_API_KEY=test-key-123 STUB_BODY=$fx/responses/choice-low "$S/decide" migration-layer "$d/layer.swift")
expect "decide: choice below threshold exits 4" "$?:$(printf '%s\n' "$out" | jq -r .escalate)" "4:orchestrator"
reset_stub
out=$(cd "$d" && TYPESAFE_API_KEY=test-key-123 STUB_BODY=$fx/responses/choice-low "$S/decide" --resolve migration-layer layer.swift --answer '"service"' --source orchestrator)
expect "decide: an orchestrator answer of a non-security decision is recorded" "$?:$(called):$(printf '%s\n' "$out" | jq -c '[.source, .answer]')" '0:no:["orchestrator","service"]'
out=$(TYPESAFE_API_KEY=test-key-123 STUB_BODY=$fx/responses/choice-low "$S/migration-sort" "$d" layer.swift)
expect "decide: the recorded orchestrator answer applies" "$?:$out" "0:layer.swift: service (orchestrator)"
rm "$d/$store"

reset_stub
for concern in 'Screen layout' 'Platform UI conventions' 'Flow design'; do
  out=$(cd "$d" && "$S/decide" out-of-bounds "$concern")
  expect "decide: out-of-bounds routes $concern to UI framework" "$?:$(called):$(printf '%s\n' "$out" | jq -r '.source + " " + .answer')" "0:no:script ui-framework"
done
out=$(cd "$d" && "$S/decide" out-of-bounds add a home screen widget for open orders)
expect "decide: out-of-bounds script pass" "$?:$(called):$(printf '%s\n' "$out" | jq -r '.source + " " + .answer')" "0:no:script lifecycle-extensions"
out=$(cd "$d" && TYPESAFE_API_KEY=test-key-123 STUB_BODY=$fx/responses/oob "$S/decide" out-of-bounds Let the user export all of their data as 1 file)
expect "decide: out-of-bounds below threshold exits 4" "$?:$(printf '%s\n' "$out" | jq -r '.request.state.concern')" "4:Let the user export all of their data as 1 file"
expect "decide: out-of-bounds sends the Choice and its Noul in 1 request" "$(jq -c '[.questions[].type]' "$STUB_LOG.body")" '["choice","noul"]'
expect "decide: out-of-bounds Choice has no none option" "$(jq -c '.questions.row.criteria | has("none")' "$STUB_LOG.body")" false
out=$(cd "$d" && TYPESAFE_API_KEY=test-key-123 STUB_BODY=$fx/responses/oob-row "$S/decide" out-of-bounds Remind the user of an order every morning)
expect "decide: out-of-bounds Noul high and Choice above threshold decides the row" "$?:$(printf '%s\n' "$out" | jq -c '[.source, .answer, .probabilities["lifecycle-extensions"], .probabilities.row_applies, has("escalate")]')" '0:["jev","lifecycle-extensions",0.97,0.96,false]'
out=$(cd "$d" && TYPESAFE_API_KEY=test-key-123 STUB_BODY=$fx/responses/oob-none "$S/decide" out-of-bounds Read NFC tags on product packaging)
expect "decide: out-of-bounds Noul low decides none" "$?:$(printf '%s\n' "$out" | jq -c '[.source, .answer, .probabilities.row_applies, has("escalate")]')" '0:["jev","none",0.04,false]'
out=$(cd "$d" && TYPESAFE_API_KEY=test-key-123 STUB_BODY=$fx/responses/oob-band "$S/decide" out-of-bounds Support a game controller)
expect "decide: out-of-bounds Noul in the band escalates" "$?:$(printf '%s\n' "$out" | jq -c '[.escalate, .answer, (.request.questions | keys), .request.thresholds.row_applies]')" '4:["orchestrator","lifecycle-extensions",["row","row_applies"],{"yes":0.7,"no":0.4}]'
out=$(cd "$d" && TYPESAFE_API_KEY=test-key-123 STUB_BODY=$fx/responses/oob-gate-only "$S/decide" out-of-bounds Support a second game controller)
expect "decide: an answer without the companion Noul escalates to fallback" "$?:$(printf '%s\n' "$out" | jq -r .reason)" "3:bad_response"
jq 'del(.no_match)' "$S/../decisions/out-of-bounds.json" >"$work/skill/decisions/oob-no-match.json"
err=$(cd "$d" && "$work/skill/scripts/decide" oob-no-match x 2>&1)
expect "decide: a Noul in a choice decision needs no_match" "$?:$(printf '%s' "$err" | grep -c 'invalid decision file: .*/oob-no-match.json')" "2:1"
jq '.no_match = "lifecycle-extensions"' "$S/../decisions/out-of-bounds.json" >"$work/skill/decisions/oob-no-match.json"
err=$(cd "$d" && "$work/skill/scripts/decide" oob-no-match x 2>&1)
expect "decide: no_match is not a Choice option" "$?" 2
rm "$work/skill/decisions/oob-no-match.json"

"$S/decide" no-such-decision x >/dev/null 2>&1
expect "decide: unknown decision exits 2" "$?" 2
"$S/decide" ../decisions/route x >/dev/null 2>&1
expect "decide: path in decision id exits 2" "$?" 2
"$S/decide" route "$d/view.swift" "$d/log.swift" >/dev/null 2>&1
expect "decide: 2 files exit 2" "$?" 2
"$S/decide" route "$d/missing.swift" >/dev/null 2>&1
expect "decide: missing file exits 2" "$?" 2
ln -s "$d/view.swift" "$d/link.swift"
"$S/decide" route "$d/link.swift" >/dev/null 2>&1
expect "decide: symbolic link exits 2" "$?" 2

# ---------- mktemp template guard ----------
# macOS mktemp without a template ignores TMPDIR and writes in /var/folders, which a sandbox blocks.
# The shim fails unless the last argument is a path template, so a new call without one breaks this test.
mkdir -p "$work/guard"
cat >"$work/guard/mktemp" <<'EOF'
#!/bin/sh
last=
for a do last=$a; done
case $last in */*XXX) exec /usr/bin/mktemp "$@" ;; esac
printf 'mktemp without a template: %s\n' "$*" >&2
exit 97
EOF
chmod +x "$work/guard/mktemp"
gpath=$work/guard:$PATH
expect "guard: mktemp without a template fails" "$(PATH=$gpath mktemp -d 2>/dev/null; echo $?)" 97
out=$(PATH=$gpath "$S/check" "$work/good" 2>&1)
expect "guard: check uses a mktemp template" "$?:$out" "0:check: 0 violations, 0 pending decisions"
out=$(PATH=$gpath TYPESAFE_API_KEY=test-key-123 STUB_BODY=$fx/responses/route "$S/route" "$work/goodjev" Helper.swift 2>&1)
expect "guard: route uses a mktemp template" "$?" 0
hasnt "guard: route output" "$out" "mktemp without a template"
out=$(PATH=$gpath TYPESAFE_API_KEY=test-key-123 STUB_BODY=$fx/responses/flag "$S/decide" check-business-rules-in-view "$d/view.swift" 2>&1)
expect "guard: decide uses a mktemp template" "$?:$(printf '%s\n' "$out" | jq -r .source 2>/dev/null)" "0:jev"
out=$(PATH=$gpath "$S/migration-sort" "$work/legacy" Money.swift 2>&1)
expect "guard: migration-sort uses a mktemp template" "$?:$out" "0:Money.swift: domain (script)"

# ---------- decision files ----------
for spec in "$S"/../decisions/*.json; do
  id=$(basename "$spec" .json)
  expect "decisions: $id fields" "$(jq -r --arg id "$id" '[.id == $id, (.purpose | length > 0), (.primitive | IN("noul", "choice")), (.state_fields | length > 0), (.actions | length > 0), (.fallback_tier | IN("small", "medium"))] | all' "$spec")" true
  if [ "$(jq -r .input "$spec")" = file ]; then
    err=$("$S/decide" "$id" "$work/none.swift" 2>&1)
    expect "decisions: $id passes validation" "$err" "not a regular file: $work/none.swift"
  fi
  case $id in
    check-*) expect "decisions: $id has a reference per question" "$(jq '[.questions | keys[]] - (.reference | keys) | length' "$spec")" 0 ;;
  esac
done
# Code enforces the Logger redaction rule, so the log check clears at 0.25. Trust-boundary input clears at 0.05.
for row in check-personal-data-in-log:0.25 check-trust-boundary-input:0.05; do
  id=${row%:*}
  expect "decisions: $id is a security or privacy decision" "$(jq -r --argjson no "${row#*:}" '[.fallback_tier == "medium", ([.thresholds[].no] | max <= $no)] | all' "$S/../decisions/$id.json")" true
done

printf '%s passed, %s failed\n' "$pass" "$fail"
[ "$fail" -eq 0 ]
