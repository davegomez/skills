```text
In README.md replace the single exact string "npm instal" with "npm install". Change no other byte. Verify that the diff contains exactly that one replacement. Do not add a test file, run an install, or reformat the document.
```

Unchanged: the task already names one exact edit, its boundaries, and a diff check that judges the result, so no lens adds a permitted improvement; when running it, note that "npm instal" is also a prefix of any correct "npm install", so the match must be the misspelled occurrence only.
