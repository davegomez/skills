# Validate human dispositions and their original Jev evidence. Keep confident flags
# distinct from disputes: an existing dispute still requires its opposing review.
$spec[0] as $s | ($s.questions | keys) as $labels | .probabilities as $p |
def flags: type == "array" and . == unique and (. - $labels == []);
def metadata:
  type == "string" and length <= 240 and test("\\S")
  and (test("[\\p{C}\\p{Zl}\\p{Zp}]|(^|\\s)/|" + $secret) | not);
$s.primitive == "noul" and $s.input == "file" and .input == $scope.input
and keys == ((($scope | keys) + (if has("flag_id") then ["flag_id","file_sha256"] else ["dispute_id"] end)
             + ["source","model","probabilities","jev_answer","fallback_answer"]
             + (if .source == "operator" then ["answer","rationale","evidence"] else [] end)) | sort)
and (.flag_id // .dispute_id) == $digest and ($digest | length == 64)
and (.model == null or (.model | metadata and test("^[a-zA-Z0-9._-]+$")))
and ($p | type == "object" and keys == $labels and all(.[]; type == "number" and . >= 0 and . <= 1))
and (if has("flag_id") then
       ($s.id | startswith("check-")) and (.jev_answer | length > 0)
       and .file_sha256 == $file_sha256 and ($file_sha256 | length == 64)
       and all($labels[]; $p[.] >= $s.thresholds[.].yes or $p[.] <= $s.thresholds[.].no)
     else
       $protected and any($labels[]; $p[.] > $s.thresholds[.].no and $p[.] < $s.thresholds[.].yes)
       and (.jev_answer - .fallback_answer != [])
     end)
and .jev_answer == ($labels | map(select($p[.] >= $s.thresholds[.].yes)))
and (.fallback_answer | flags)
and (if .source == "operator" then
       (.rationale | metadata) and (.evidence | metadata) and (.answer | flags)
       and (.fallback_answer - .answer == [])
     else .source == (if has("flag_id") then "flag" else "dispute" end) end)
