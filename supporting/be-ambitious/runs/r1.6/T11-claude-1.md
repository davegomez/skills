```text
Make our marketing website load faster. The home page takes about 10 seconds to load on mobile.

Assumption: the reason to go faster is that more mobile visitors stay long enough to read the page and act on it, so speed on real visitors' phones matters as well as speed in a lab test.

Treat the 10 seconds as a user report until you have measured it. Record the baseline before you change anything, for the home page and for one page of each other main template on the site. Use Largest Contentful Paint (LCP, when the main content appears) as the metric. If a different milestone matches the reported 10 seconds, such as the load event, use that one for both sides of the comparison and say so.

Start from raw evidence: a Chrome DevTools performance trace, the network waterfall, and the page's source and build output. Use these methods:
- LCP breakdown (server response, delay before the main resource starts, its download, delay before it renders): shows which part of the wait to fix first.
- Critical path analysis, from project scheduling, on the request waterfall: finds the chain of requests that sets the load time, so no effort goes into files that are not holding the page up.
- What-if tests with DevTools local overrides and request blocking, in your own browser only: show how much each suspected cause costs, third-party tags included, before you build a fix.
- DevTools Coverage and the build tool's bundle analyzer: show the code that is sent but not used.
- Filmstrip review, from perception research: shows when a visitor can first read the headline and use the main button, which a single number can hide.

Fix the causes in order of measured cost. Carry fixes to shared code, images, and fonts across the other templates.

Aim for a mobile LCP of 1.5 seconds or less on the home page using the methods above. Google's threshold for "good" is 2.5 seconds. Treat the target as solvable: when one approach stalls, try the next. Stop at my budget or deadline. Once the home page is measurably faster than the baseline, also stop on reaching the target or after 2 successive approaches with no measured gain.

Report the baseline and final numbers, what caused the delay, what each fix gained, and what remains slow and why.

With my approval only: deploy the verified changes to production, then repeat the home page measurement there.
With my approval only: change the CDN, hosting, or server cache settings, if the breakdown shows that server response is a main cause.
With my approval only: remove or delay a named third-party tag, after showing me its measured cost and which team or report relies on it.
With my approval only: add real-user speed measurement to the site, to compare LCP at the 75th percentile of mobile visits for 28 days before and after release, next to the bounce and conversion rates.
With my approval only: add a speed budget to the build checks, so that a change that slows the home page is caught before release.

First check: you have the site's source code, a working build, and permission to edit them. If not, deliver the diagnosis and a ranked list of fixes, and leave the speed gain unverified.
First check: a non-production copy exists that you may test, and it serves the same content, images, and tags as the live site. If not, run the unchanged and changed builds locally, and state that production speed is unverified.
First check: find out which phone, network, and location the 10-second report came from. If nobody knows, use the test conditions in the judge line and say that the report's own conditions were not reproduced.
First check: see whether field data already exists, in the Chrome UX Report or the site's analytics. If it does, report the current mobile LCP at the 75th percentile beside the lab baseline. If not, leave the effect on real visitors unverified.

Judge: compare the unchanged and changed builds with Lighthouse in mobile emulation, using DevTools-applied Slow 4G throttling, 4x CPU slowdown, a cold cache, and 11 runs per build that alternate between builds, on the same host, test machine, and network location, with the median Lighthouse CPU benchmark index of the 2 sides within 10% of each other. Pass only if every criterion is met: (1) the home page's median LCP, or the milestone chosen before the baseline, is lower in the changed build by more than the larger of the 2 interquartile ranges; (2) no other measured template's median is higher than its baseline by more than that baseline's interquartile range; (3) a red-team check of the filmstrips, final screenshots, and network logs finds that the speed was not gained by hiding, dropping, or postponing content: the finished pages show the same text, images, links, and forms, the main content is not replaced by a placeholder, layout shift is at or below 0.1 or no higher than the baseline, and every tag still sends its requests unless I approved its removal. Permitted differences are file format, compression, file size, code delivery, and load order, because they change how the page arrives and not what it offers. Report the 1.5-second target and any real-visitor results separately, as met, missed, or unverified; they do not decide the pass.
```

- `altitude`: the original outcome is a home page that loads faster. The improved outcome is faster loading for real mobile visitors, checked against bounce and conversion, with a guard against slowing down again. Deployment, real-user measurement, and the speed budget each wait for your approval. Real-user measurement collects visitor data and may need a privacy review.
- `depth`: a measured baseline replaces the 10-second report, so the gain can be proved.
- `depth`: the trace, LCP breakdown, what-if tests, and code analysis put the effort on the causes that cost the most time.
- `depth`: the hard target is 1.5 seconds, past the 2.5-second "good" threshold, with a stop rule. It can take more work than a quick fix.
- `depth`: the other main templates are measured too, because you asked for a faster website and not only a faster home page. This adds some testing time.
- `range`: critical path analysis, from project scheduling, finds the requests that actually hold the page up.
- `range`: filmstrip review, from perception research, shows when a visitor can first read and use the page.
- `range`: the red-team check catches a "faster" page that got there by dropping content or breaking your tracking.
- Skipped lenses: none.
- Owner actions: set a time or cost limit; give access to the source code and a non-production copy; say which phone and network the 10-second report came from, if you know; decide on each of the 5 approval lines.
