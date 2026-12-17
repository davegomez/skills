# Validate both newly recorded and replayed disputes. Scores must show a Jev flag
# and an open question: otherwise there was no fallback review to dispute it.
$spec[0] as $s | ($s.questions | keys) as $labels | .probabilities as $p |
def flags: type == "array" and . == unique and (. - $labels == []);
def metadata:
  type == "string" and length <= 240 and test("\\S")
  and (test("[\\p{C}\\p{Zl}\\p{Zp}]|(^|\\s)/|" + $secret) | not);
$s.primitive == "noul" and $s.input == "file" and .input == $scope.input
and keys == ((($scope | keys) + ["dispute_id","source","model","probabilities","jev_answer","fallback_answer"]
             + (if .source == "operator" then ["answer","rationale","evidence"] else [] end)) | sort)
and .dispute_id == $digest and ($digest | length == 64)
and (.model == null or (.model | metadata and test("^[a-zA-Z0-9._-]+$")))
and ($p | type == "object" and keys == $labels and all(.[]; type == "number" and . >= 0 and . <= 1))
and any($labels[]; $p[.] > $s.thresholds[.].no and $p[.] < $s.thresholds[.].yes)
and .jev_answer == ($labels | map(select($p[.] >= $s.thresholds[.].yes)))
and (.fallback_answer | flags) and (.jev_answer - .fallback_answer != [])
and (if .source == "operator" then
       (.rationale | metadata) and (.evidence | metadata) and (.answer | flags)
       and (.fallback_answer - .answer == [])
     else .source == "dispute" end)
