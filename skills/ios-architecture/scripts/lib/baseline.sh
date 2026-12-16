# Compare both trees with this copy of the checker. Never execute the base branch's scripts.
prepare_baseline() {
  ref=$(git rev-parse --verify --end-of-options "$1^{commit}") || die 'check: invalid baseline ref'
  base=$(git merge-base HEAD "$ref") || die 'check: no merge base. Fetch the base history.'
  prefix=$(git rev-parse --show-prefix) || die 'check: not a git project'
  root=$(git rev-parse --show-toplevel) || die 'check: not a git project'
  mkdir "$tmp/base" || exit 2
  # A new project has no baseline. A separate index leaves the caller's staged files alone.
  if git cat-file -e "$base:${prefix%/}" 2>/dev/null; then
    (
      cd "$root" || exit 2
      export GIT_INDEX_FILE="$tmp/index"
      git read-tree "$base:${prefix%/}" && git checkout-index --all --prefix="$tmp/base/"
    ) || die 'check: cannot materialize baseline'
    rc=0
    (unset GIT_DIR GIT_WORK_TREE GIT_INDEX_FILE; GIT_CEILING_DIRECTORIES="$tmp" "$here/check" "$tmp/base") >"$tmp/before" || rc=$?
    case $rc in 0|1) ;; *) die 'check: baseline scan failed' ;; esac
  else
    : >"$tmp/before"
  fi
  git -c core.quotePath=false diff --no-renames --relative --name-only "$base" -- . >"$tmp/paths" || exit 2
  git -c core.quotePath=false ls-files --others --exclude-standard -- . >>"$tmp/paths" || exit 2
  sort -u "$tmp/paths" | while IFS= read -r path; do
    if [ -f "$path" ] && [ ! -L "$path" ]; then printf '%s\n' "$path"; fi
  done >"$tmp/changed"
}

# Only match unchanged lines. A replacement with the same rule and line number is new.
compare_baseline() {
  : >"$tmp/new"
  last=
  sort -u "$out" >"$tmp/current"
  while IFS= read -r v; do
    f=${v%%:*}; rest=${v#*:}; n=${rest%%:*}; msg=${rest#*: }
    rule=${msg%%:*}
    if ! is_protected "$rule" && [ -f "$tmp/base/$f" ] && [ ! -L "$tmp/base/$f" ]; then
      if [ "$last" != "$f" ]; then
        last=$f
        rc=0
        git diff --no-index --no-ext-diff --no-textconv --no-color --unified=0 -- "$tmp/base/$f" "$f" >"$tmp/diff" || rc=$?
        case $rc in 0|1) ;; *) die 'check: cannot compare source lines' ;; esac
      fi
      old=$(awk -v n="$n" '
        /^@@ / {
          split($2, a, ","); split($3, b, ",")
          added = ($3 ~ /,/ ? b[2] : 1); removed = ($2 ~ /,/ ? a[2] : 1)
          start = b[1] + (added == 0)
          if (n < start) exit
          if (n < start + added) { changed = 1; exit }
          offset += removed - added
        }
        END { if (!changed) print n + offset }' "$tmp/diff") || exit 2
      if [ -n "$old" ] && grep -Fxq -- "$f:$old: $msg" "$tmp/before"; then
        printf 'existing: %s\n' "$v"
        continue
      fi
    fi
    printf '%s\n' "$v" >>"$tmp/new"
  done <"$tmp/current"
  mv "$tmp/new" "$out" || exit 2
}
