```text
Make our marketing website load faster. The home page takes about 10 seconds to load on mobile. Treat that figure as a user report until you have measured a baseline.
Assumption: the purpose of a faster site is that more mobile visitors stay and act on it.

Start from raw evidence, not a summary score: a request waterfall (WebPageTest) and a performance trace (Chrome DevTools) of the home page. Split Largest Contentful Paint (LCP) into server response, resource load delay, resource load duration and render delay, to show which phase holds the time. Use the DevTools Coverage tool to find JavaScript and CSS that is shipped but unused. If real-visitor data exists, use its slowest quarter of mobile visits to check that the lab test resembles what visitors get.
Use the critical path method from project scheduling on the waterfall. It separates the chain of requests that sets the load time from slow requests that cost visitors nothing.
Use knockout experiments, as in biology: block one suspect resource at a time in the test browser and re-measure. This shows which scripts, fonts and images cause delay, and how much each costs.
Fix causes in the order of their measured cost. Where the cause sits in a shared template or asset, fix it there so the rest of the site gains too.
Aim for a home page median mobile LCP of 1.5 s, under the test conditions in the judge, using the critical path and knockout results to choose each fix. The field's "good" threshold is 2.5 s. Treat the target as solvable: when one approach stalls, try the next. Stop at my budget or deadline, or, once the judge passes, at the target or after 2 successive approaches with no measured gain.
Report the cause of the delay, each fix with its measured gain, and the before and after results.

With my approval only: remove or delay third-party tags, such as analytics, chat or ad scripts, that the knockout experiments show to be costly.
With my approval only: change caching or compression settings on the CDN or web server.
With my approval only: deploy the finished changes to the live site.
With my approval only: release to a random half of mobile visitors first, and compare LCP, bounce rate and conversion rate between the halves.
With my approval only: add a performance budget to CI that fails a build when home page LCP regresses.

First check: you have the site's source code and can build it. If not, deliver the measured diagnosis and proposed fixes, and leave the speed gain unverified.
First check: a non-production environment can serve the original and changed builds in the same way. If not, serve both locally and state that live server and CDN time is untested.
First check: which page address, phone, network and moment (first content, main content or fully loaded) the 10-second report describes. If unknown, use the conditions in the judge.
First check: whether real-visitor speed data exists, in our own monitoring or the public Chrome UX Report. If not, make no claim about real visitors.
First check: for an approved split release, the site can assign visitors at random, and analytics records bounces and conversions. If not, leave the effect on visitors unverified.

Judge: run Lighthouse on the original and changed builds under matched conditions: the same Lighthouse version, host machine, serving environment and page content, mobile emulation at 412 x 823, 4x CPU slowdown, 1.6 Mbps down, 750 Kbps up, 150 ms round trip, cold cache, 9 runs per build in alternating order, with the host, serving location and content version recorded before the baseline, and the two builds' median Lighthouse CPU benchmark scores within 10% of each other; pass only if the home page's median LCP falls by more than the larger interquartile range of the two sets, no other page template's median LCP rises by more than its own larger interquartile range, the home page's median Total Blocking Time and Cumulative Layout Shift do not rise by more than theirs, and the visible text, links, form fields, form targets and analytics event names are identical in both builds except for tag changes I approved; report separately, without affecting the pass, the 1.5 s target as met or missed, the load-event time of both builds, and, for an approved split release, the LCP, bounce and conversion differences with 95% confidence intervals.
```

**Ledger**

- `altitude`: moves the outcome from a faster home page in a test to a faster page for real mobile visitors, with evidence on whether more of them stay and act. This needs a live deployment, random assignment and analytics, each behind approval or a check.
- `altitude`: moves the outcome from a one-time fix to a site that stays fast, through a CI performance budget. It can block other people's builds, so it needs approval.
- `depth`: starts from the waterfall, trace, LCP phases and code coverage, so fixes address measured causes instead of a generic checklist.
- `depth`: sets a 1.5 s target, past the 2.5 s "good" threshold, with a rule for when to stop. It may take more effort than the first few fixes would.
- `depth`: adds a matched before/after judge that also catches slower templates, a blocked or jumping page, and lost content or tracking.
- `range`: the critical path method, from project scheduling, avoids work on slow requests that do not affect load time.
- `range`: knockout experiments, from biology, put a measured cost on each script, font and image. Acting on third-party tags may affect marketing's data or tools, so it needs approval.
- `range`: a randomized split, from clinical trials, separates the effect of speed from campaigns and seasonality. Half of mobile visitors would keep the slower page during the test.
- Skipped lenses: none.
- Owner actions:
  - Set a time or cost limit for the search.
  - Approve or decline the five gated items: third-party tags, CDN or server settings, deployment, split release and CI budget.
  - Confirm access to the source code, a non-production environment and any real-visitor data.
  - Say which page, phone, network and moment the 10 seconds describes.
  - For a split release, confirm that random assignment and bounce and conversion tracking are available.
