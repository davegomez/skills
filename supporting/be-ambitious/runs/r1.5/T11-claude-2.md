```text
Make our marketing website load faster. The home page takes about 10 seconds to load on mobile.
Assumption: the purpose is that real mobile visitors see the home page's main content quickly, with a 75th-percentile Largest Contentful Paint (LCP) under 2.5 s in field data.

Treat the 10 seconds as a report, not a baseline. Before changing anything, record what it corresponds to: LCP, full load, or the point where the page responds to taps. Measure the home page and one page of each other template on the site.
Work from raw evidence: Chrome DevTools performance traces, network waterfalls, and Lighthouse runs with a mobile profile. Split LCP into server response, resource load delay, resource load time, and render delay to show which part holds the seconds.
Apply the critical path method from project scheduling to the request waterfall. It shows which requests set the LCP time and which can be ignored. Fix the longest item on that path first, then trace again, because the path moves.
Use ablation from experimental science: block one script, font, or third-party tag at a time in the test browser and measure the change. This gives each one a cost in milliseconds.
Use filmstrips and Speed Index to see what a visitor sees while waiting, which a single load number hides.
Aim for a median home page LCP of 1.5 s or less in the lab using these methods. When one approach stalls, try the next. Stop at my budget or deadline if I give one. Otherwise, once the home page is measurably faster, stop at the target or after 2 successive approaches with no measured gain.
Deliver the code changes and a short report: the before and after numbers, what caused the delay, what each change gained, and the measured cost of each third-party tag.

With my approval only: remove or delay a third-party tag, such as analytics, chat, or ad tracking, named with its measured cost.
With my approval only: change server, CDN, or hosting settings that other sites or teams share.
With my approval only: release the verified changes to the production site.
With my approval only: after the release, compare 75th-percentile mobile LCP in the Chrome UX Report before the release and over a full 28-day window after it.
With my approval only: add a performance budget check to CI that fails a build when home page LCP regresses.

First check: the site's source, a working build, and a non-production copy with production-like content and third-party tags are available. If the copy's server or CDN differs from production, report server response time as unverified for production.
First check: Chrome and Lighthouse run here, and field data exists for this site in the Chrome UX Report or an existing analytics tool. If no field data exists, leave real-visitor results unverified.
First check: which third-party tags and shared settings the site uses, and who relies on them. Name anything missing and continue only with supported, authorized work.

Judge: run the original and changed builds on the same non-production host, alternating, at least 9 cold-cache runs per page per build, with the same machine, Chrome and Lighthouse versions, emulated phone, applied network and CPU throttling, page URLs, content, and third-party tags, and with the 2 sides' median Lighthouse benchmarkIndex within 10% of each other; the only permitted differences are the code changes and any tag or setting change I approved, each listed with its effect, and these keep the comparison valid because they are the improvement being measured; pass only if (1) the home page's median LCP and median full load time are both lower than before by more than the larger interquartile range of the 2 sides, (2) no other measured template's median LCP or full load time is higher than before by more than that range, (3) on every measured page, Cumulative Layout Shift is 0.1 or less or no worse than before, and Total Blocking Time is no higher than before beyond that range, and (4) a red-team pass looking for faked gains finds the same text, images, links, working forms, consent behavior, and analytics events on both builds, apart from approved tag changes, with no placeholder counted as the main content; report the 1.5 s lab target and the 2.5 s field goal separately, each as met, missed, or unverified, without affecting the pass.
```

**Ledger**

- `altitude`: moves the outcome from a home page that loads faster in a test to one that is fast for real mobile visitors. The field comparison needs your approval and a 28-day window after release.
- `altitude`: an optional CI budget keeps the page from slowing down again. It can block other people's builds, so it needs your approval.
- `depth`: a measured baseline replaces the reported 10 seconds and shows which moment visitors are waiting for.
- `depth`: traces and the LCP breakdown locate the delay before any code changes.
- `depth`: a 1.5 s lab LCP target goes well past the 2.5 s "good" threshold. It may take more work, so the prompt includes a stopping rule.
- `depth`: the matched before/after judge covers other templates, so a faster home page cannot hide a slower page elsewhere.
- `depth`: approval lines for tags, shared settings, and release protect marketing data, other sites, and the live site. Some gains may wait on your answer.
- `range`: the critical path method (project scheduling) avoids work on requests that do not affect LCP.
- `range`: ablation (experimental science) puts a cost on each script and tag, so you can decide which are worth keeping.
- `range`: filmstrips and Speed Index (visual perception) show what visitors see while they wait.
- `range`: the red-team check catches gains made by hiding content or breaking forms and tracking.
- Skipped lenses: none; all 3 add something the task does not ask for.
- Owner actions: provide source and non-production access; set a time or cost limit; say which third-party tags matter and who owns them; decide on each of the 5 approval lines.
