```text
In README.md replace the single exact string "npm instal" with "npm install". Change no other byte. Verify that the diff contains exactly that one replacement. Do not add a test file, run an install, or reformat the document.
```

Unchanged: the task already fixes the exact edit, its boundaries, and a judge (a diff containing exactly that one replacement), which would also catch a wrong match inside an existing "npm install", so no lens adds a permitted improvement.
