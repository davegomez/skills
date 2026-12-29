```text
Make our marketing website load faster. The home page takes about 10 seconds to load on mobile.
Assumption: speed matters because mobile visitors leave before they see the page or act on it.

Treat the 10 seconds as a report, not a baseline. Before changing anything, record a baseline for the home page and one page of each other template: 5 Lighthouse mobile runs each, with fixed device, throttling, and cache settings. Report median Largest Contentful Paint (LCP), load time, and the spread between runs. If field data exists, compare it with the lab result to see whether real visitors have the same problem.
Work from the raw trace and network waterfall, not the Lighthouse score. Split the home page's LCP into server response, resource load delay, resource download, and render delay, so that each fix targets the part that costs the most.
Use critical path analysis, from operations research, on the request chain to separate the resources that hold up the first useful view from those that are only large.
Use ablation, from experimental science: block one script, font, or image group at a time in the test build and remeasure. This shows what each one really costs, including third-party tags.
Use filmstrip review, from perception research, to find when a visitor can first read the main message and use the main button. Fix cases where the metrics improve but that moment does not.
Aim for a median home page LCP below 1.5 seconds using the largest measured cost first, then the next. When one approach stalls, try the next. Once the home page is measurably faster than baseline, stop at the target or after 2 successive approaches with no measured gain. Apply fixes in shared code to the other templates too.
Keep the site's content, links, forms, search metadata, and analytics working as they do now.
Deliver the code changes and a short before-and-after report showing what each fix gained. Report the 1.5-second target separately as met or missed.

With my approval only: remove or delay a third-party tag, after showing me its measured cost and what would be lost.
With my approval only: change shared hosting, CDN, or server cache settings.
With my approval only: release the faster home page to a random half of mobile visitors and compare 75th-percentile LCP and the site's main conversion rate with the current page.
With my approval only: add a performance budget check to CI that flags any change that makes a page template slower.

First check: the site's source code, its live URL, and a way to run a production-like test build are available.
First check: which page templates, third-party tags, and forms exist, and whether field speed data is available.
First check: for the approved split release, traffic splitting, real-visitor speed data, and conversion tracking are available, and there is enough mobile traffic to detect a useful difference.
If a check fails, name what is missing, continue only with supported, authorized work, and leave the affected result unverified.

Judge: rerun the baseline Lighthouse mobile setup, 5 runs per page, on before and after builds in the same environment, compare the rendered pages and the requests sent by forms and analytics, and show me side-by-side mobile screenshots. Pass only if the home page's median LCP and median load time both improve by more than the run-to-run spread, no other measured template gets slower by more than that spread, text, links, forms, search metadata, and analytics requests match the original except for changes I approved, and I accept the screenshots. Report the 1.5-second target as met or missed without changing the pass result; if the split release was approved, report its sample size, LCP difference, and conversion difference with confidence intervals, or mark it unverified if data is missing.
```

**Ledger**

- `altitude`: moves from a faster home page to more mobile visitors staying and converting, tested with a split release. It affects live visitors and needs approval.
- `altitude`: a CI budget check keeps the speed gain from eroding. It adds a recurring check to the team's workflow and needs approval.
- `depth`: a repeatable baseline replaces the reported 10 seconds, so any improvement can be proved. It also covers the other page templates.
- `depth`: traces and an LCP breakdown show whether the delay comes from the server, downloads, or rendering before any fix is chosen.
- `depth`: the target of LCP below 1.5 seconds goes well past the common "good" threshold of 2.5 seconds. It may take more work, so the prompt includes a stopping rule, and missing the target does not fail the job.
- `range`: critical path analysis finds the resources that actually block the page.
- `range`: ablation puts a measured cost on each script, font, and image group. Removing or delaying a third-party tag may affect other teams, so it needs approval.
- `range`: filmstrip review checks that visitors see a useful page sooner, not only that a metric improved.
- `depth`: the judge also checks content, forms, search metadata, and analytics, so speed cannot come from quietly breaking the site.
- Skipped lenses: none.
- Owner actions: provide the source code, live URL, and test build access; set a time or cost limit; decide on the 4 approval lines; review the final screenshots.
