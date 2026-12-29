```text
In README.md replace the single exact string "npm instal" with "npm install". Change no other byte. Verify that the diff contains exactly that one replacement. Do not add a test file, run an install, or reformat the document.
```

Unchanged: the task already fixes the target, the edit, the boundaries, and an exact diff check, so no lens adds anything within "Change no other byte"; when you run it, note that "npm instal" also matches inside any correct "npm install", so the one replacement must land on the misspelled occurrence.
