```text
Make our marketing website load faster. The home page is reported to take about 10 seconds to load on mobile.
Assumption: the goal behind the speed is that mobile visitors see the main content and can act on it before they give up.
Assumption: visible content, design, analytics, consent behavior, forms, and search metadata should keep working as they do now.

Start from raw evidence. Before changing anything, record repeated mobile loads of the home page and one page per main template, using fixed device, network, and cache settings. Keep the network waterfalls, performance traces, and filmstrips. Identify which event happens at about 10 seconds (main content visible, page usable, or everything finished), because each has a different fix. That event's timing is the "reported metric". If nothing reproduces the 10 seconds, say so and use Largest Contentful Paint (LCP). If real-visitor data is available, compare it with the lab runs to see whether they represent actual visitors.

Use these methods to choose the fixes:
- LCP breakdown (server response, resource load delay, resource load time, render delay): shows which phase holds the main content back.
- Critical path analysis, from project scheduling: finds the chain of requests and scripts that sets the finish time. Work off that chain does not make the page appear sooner.
- Ablation, from experimental science: block one script, font, image, or third-party tag at a time in a test browser and re-measure. This gives each item's actual cost in seconds.
- Filmstrip review, from perception research: shows when a visitor would judge the page ready, which a single number can miss.

Fix the largest measured costs first, at their source. Prefer fixes in shared templates and assets so that the rest of the site benefits too. Re-measure after each change and drop changes that bring no gain.

Aim for a median home page mobile LCP below 1.5 s using the critical path and ablation results. The commonly used "good" threshold is 2.5 s. When one approach stalls, try the next. Stop at my budget or deadline if I gave one. Otherwise, once the home page is measurably faster, stop at the target or after 2 successive approaches with no measured gain.

Deliver the code changes, before and after measurements under the same conditions, and a short table of what each fix saved. List each third-party tag with its measured cost in seconds, so I can decide which ones are worth keeping.

With my approval only: deploy the changes to production.
With my approval only: change shared hosting, CDN, or server settings.
With my approval only: remove or replace a third-party tag, naming the tag and its measured cost.
With my approval only: add a performance budget check to CI that flags changes that make the home page slower.
With my approval only: after release, compare 75th-percentile LCP for real mobile visitors with the period before release, using existing real-visitor data.

First check: the home page URL, the site's source code, and a way to build and preview it are available.
First check: a browser with performance tracing and mobile throttling is available, and before and after builds can be measured in the same environment. If the preview differs from production, measure production's server response separately with ordinary page loads.
First check: whether real-visitor performance data exists and I have given access to it. If not, report lab results only and leave the effect on real visitors unverified.
If a check fails, name what is missing, continue only with supported, authorized work, and leave the affected result unverified.

Judge: compare at least 5 mobile loads per page before and after, with identical device, network, cache, and hosting conditions; pass only if the home page's median reported metric improves by more than the run-to-run spread, its median LCP is no worse beyond that spread, no other measured template is slower beyond its own spread, and before/after screenshots plus checks of navigation, forms, analytics events, consent, and search metadata show no unapproved change; report the 1.5 s LCP stretch separately as met or missed.
```

- `altitude`: moves from "the home page loads faster" to "mobile visitors can see and use the page quickly, and you can decide which third-party tags are worth their cost". The tag list only informs you; removing a tag needs approval.
- `altitude`: an optional CI budget helps keep the site from slowing down again. It adds a recurring check to your workflow, so it needs approval.
- `altitude`: an optional post-release comparison shows whether real visitors benefited. It needs approval and access to visitor data.
- `depth`: raw waterfalls, traces, and filmstrips test what "10 seconds" actually measures, so the work targets the right delay.
- `depth`: the LCP breakdown shows which phase to fix.
- `depth`: a hard target of LCP below 1.5 s, past the usual 2.5 s threshold, with a stopping rule. The pass condition is still a measurably faster home page.
- `depth`: the judge separates real gains from measurement noise and catches speedups that break something. It costs repeated test runs.
- `depth`: production deployment and shared hosting changes are held for approval because they affect the live site.
- `range`: critical path analysis (project scheduling) avoids effort on files that don't delay the page.
- `range`: ablation (experimental science) measures each item's cost. It runs only in a test browser, so visitors are unaffected.
- `range`: filmstrip review (perception research) checks that the page looks ready sooner as well as scoring better.
- Skipped: none.
- Owner actions: set a time or cost limit; provide the URL, source code, and preview access; confirm the two assumptions; say whether real-visitor data exists and can be used; and decide on each of the five approval lines.
