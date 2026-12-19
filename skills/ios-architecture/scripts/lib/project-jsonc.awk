# Only normalize JSONC syntax; jq validates the resulting JSON and project shape.
# Keep source lines and replace comments with spaces so adjacent tokens stay separate.
{
  for (i = 1; i <= length($0); i++) {
    c = substr($0, i, 1)
    pair = substr($0, i, 2)
    if (block) {
      if (pair == "*/") { block = 0; lines[NR] = lines[NR] "  "; i++ }
      else lines[NR] = lines[NR] (c == "\r" ? c : " ")
      continue
    }
    if (quoted) {
      lines[NR] = lines[NR] c
      if (escaped) escaped = 0
      else if (c == "\\") escaped = 1
      else if (c == "\"") quoted = 0
      continue
    }
    if (pair == "//") {
      rest = substr($0, i)
      gsub(/[^\r]/, " ", rest)
      lines[NR] = lines[NR] rest
      break
    }
    if (pair == "/*") { block = 1; lines[NR] = lines[NR] "  "; i++; continue }
    if ((c == "}" || c == "]") && comma) {
      lines[row] = substr(lines[row], 1, col - 1) " " substr(lines[row], col + 1)
    }
    lines[NR] = lines[NR] c
    if (c !~ /^[ \t\r]$/) {
      comma = (c == "," && token != "" && index("{[:,", token) == 0)
      if (comma) { row = NR; col = length(lines[NR]) }
      token = c
    }
    if (c == "\"") quoted = 1
  }
}
END {
  if (block || quoted) exit 1
  for (n = 1; n <= NR; n++) print lines[n]
}
