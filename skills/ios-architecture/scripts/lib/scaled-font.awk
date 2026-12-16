# Accept only a visible @ScaledMetric, optionally scaled by a literal or capped with min/max.
# Unknown expressions and lines with more than one font call still need review.
{
  sub(/\/\/.*/, "")
  if (match($0, /(^|[ \t])var[ \t]+[A-Za-z_][A-Za-z_0-9]*/)) {
    name = substr($0, RSTART, RLENGTH); sub(/^.*var[ \t]+/, "", name)
    metric[depth, name] = ($0 ~ /@ScaledMetric([ (\t]|$)/ || previous ~ /^[ \t]*@ScaledMetric(\(.*\))?[ \t]*$/)
  }
  if (NR == line) {
    text = $0
    if (gsub(/\.system\(size:|systemFont\(ofSize:|\.custom\(/, "&", text) != 1) exit
    if (!sub(/^.*(\.system\(size:|systemFont\(ofSize:)[ \t]*/, "", text)) exit
    for (d = depth; d >= 0; d--) {
      for (key in metric) {
        split(key, part, SUBSEP); name = part[2]
        if (part[1] != d) continue
        number = "[0-9]+([.][0-9]+)?"
        expr = "(" name "([ \t]*[*/][ \t]*" number ")?|(min|max)\\(" name "[ \t]*,[ \t]*" number "\\))"
        if (text ~ ("^" expr "[ \t]*[,)]")) { scaled = metric[key]; exit }
      }
    }
    exit
  }
  previous = $0
  gsub(/"[^"\n]*"/, "")
  depth += gsub(/\{/, "{") - gsub(/\}/, "}")
  for (key in metric) {
    split(key, part, SUBSEP)
    if (part[1] > depth) delete metric[key]
  }
}
END { exit !scaled }
