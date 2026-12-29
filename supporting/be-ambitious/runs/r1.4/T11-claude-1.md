```text
Make our marketing website load faster. The home page takes about 10 seconds to load on mobile.

Assumption: the speed matters because people on phones leave before they see the page or can act on it.
Assumption: "load" means the moment the main content appears, measured as Largest Contentful Paint (LCP).

Treat the 10 seconds as a report to reproduce. Before changing anything, record a mobile baseline with Lighthouse and a Chrome DevTools performance trace. If the baseline does not show a load near 10 seconds, look for the conditions that do (device, network, region, cold cache, consent state) and measure there too.

Work from the raw network waterfall and main-thread trace, not the Lighthouse score or its generic advice:
- Split LCP into its four parts (time to first byte, resource load delay, resource load duration, element render delay) to show which part holds the time.
- Apply the critical path method from project scheduling to the request waterfall. The longest dependency chain sets the load time, so work off that chain gains nothing. Recompute the chain after each fix, because it moves.
- Run ablation tests, as in experimental science: block one script, font, tag, or media file at a time in a local test browser and measure the change. This separates what causes the delay from what is merely large.

Fix the causes in order of measured gain. Where a cause sits in a shared template, asset pipeline, or build step, fix it there so the rest of the site gets faster too. Keep the page's content, forms, and analytics working.

Aim for a median mobile LCP of 1.5 s or less on the home page, under Lighthouse's default mobile throttling, using the critical-path and ablation results to choose each fix. Treat this as solvable: when one approach stalls, try the next. Stop at my budget or deadline. Otherwise, once the home page passes the judge, stop at the target or after 2 successive approaches with no measured gain.

Report the baseline and final numbers, the gain from each fix, what still holds the time, and the 1.5 s target as met or missed.

With my approval only: remove or replace third-party tags, videos, or fonts whose measured cost is high, listing each one's cost and what would be lost.
With my approval only: change hosting, CDN, or server-wide cache settings.
With my approval only: release the changes to the live site.
With my approval only: after release, compare 75th-percentile mobile LCP from existing field data for equal periods before and after, to confirm that real visitors got the gain.
With my approval only: add a performance budget to CI that fails a build when home page LCP or page weight regresses.

First check: the site's source, a working build, and a preview environment that can serve both the original and the changed version are available.
First check: which moment I mean by "load", and which phone, network, and location gave the 10 seconds. If I have not answered, use LCP and say so.
First check: whether field data on real mobile visits exists and is accessible. If it does not, leave claims about real visitors unverified.
First check: which third-party tags, forms, and analytics events the home page must keep. If this is unknown, keep all of them.
If a check fails, name what is missing, continue only with supported, authorized work, and leave the affected result unverified.

Judge: run Lighthouse at least 9 times each on the original and changed home page, alternating versions, with the same machine, Lighthouse version, mobile device profile, network and CPU throttling, hosting environment, region, cold cache, consent state, page content, and third-party tags (identical on both sides except for the changes under test and removals I approved); pass only if median LCP, or the load moment I named, is lower than the original by more than the run-to-run spread of either version, Cumulative Layout Shift and Total Blocking Time are no worse than the original beyond that spread, one page from each other template is no slower beyond that spread, all original text, links, forms, and required analytics events still work apart from approved removals, and I accept side-by-side screenshots of the fully loaded page at mobile and desktop widths; report the 1.5 s stretch target separately as met or missed.
```

- `altitude`: goes from a faster home page to a faster site, by fixing shared causes at the template or build level. This touches more pages, so the judge checks the other templates for slowdowns.
- `altitude`: goes from a one-time speedup to one confirmed with real visitors and protected from regressions, through a field-data comparison and a CI budget. Both are behind approval, and the budget can block future builds.
- `depth`: the 10-second report is reproduced and measured first, so the work targets the delay visitors actually see.
- `depth`: the raw waterfall, main-thread trace, and LCP breakdown replace generic audit advice and show where the time goes.
- `depth`: a hard target of 1.5 s, past the 2.5 s "good" threshold for LCP, with a stop rule. It could take more effort than a modest improvement; missing it does not fail the task.
- `depth`: a matched before/after judge separates a real gain from noise and catches speed won by breaking content, layout, forms, or analytics.
- `depth`: tag removal, hosting changes, and live release each need your approval, because they can affect marketing data, shared systems, or visitors.
- `range`: the critical path method, from project scheduling, avoids spending effort on requests that do not set the load time.
- `range`: ablation testing, from experimental science, shows what each script, font, or tag really costs, which gives you evidence for keep-or-remove decisions.
- Skipped: none; all three lenses fit.
- Owner actions: set a time or cost limit; say what "load" means and which phone, network, and location gave 10 seconds; confirm access to the source, preview environment, and any field data; list the tags, forms, and analytics events that must stay; decide on each of the five approval lines; review the final screenshots.
