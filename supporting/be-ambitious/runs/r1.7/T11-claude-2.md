```text
Make our marketing website load faster. The home page takes about 10 seconds to load on mobile.
Assumption: the reason to go faster is that more mobile visitors stay and take the site's main next step, such as a signup or a contact request.

Start from raw evidence. Reproduce the reported 10 seconds and record a baseline before changing anything: Chrome performance traces, network waterfalls, and filmstrips of the home page and one page per other main template. If 10 seconds does not reproduce, find the device, network, or location where it does.
Split Largest Contentful Paint (LCP) into its 4 parts: server response, resource load delay, resource load time, and render delay. This shows whether the wait comes from the server, late discovery, file weight, or blocked rendering.
Use the critical path method from operations research on the waterfall: find the longest chain of dependent requests and scripts that ends at LCP. Work on that chain first, because savings outside it do not move LCP. Test the largest predicted savings with DevTools local overrides before building them.
Use zero-based budgeting from finance: every script, font, image, and third-party tag on the home page starts at zero and must justify its measured cost. List each one with its bytes, main-thread time, effect on LCP, and known purpose.
Aim for a median mobile home page LCP of 1.2 s or less, under the conditions in the judge, using the LCP breakdown and the critical path. Treat this as solvable: when one approach stalls, try the next. Stop at my deadline or budget. Otherwise, once the home page passes the judge, stop at the target or after 2 successive approaches with no measured gain.
Deliver the changes in the site's code, plus a short report: before and after numbers, what caused the delay, what each change saved, and the cost list. If analytics records load time per visit, include how mobile bounce and next-step rates vary with it, labeled as correlation, because slow visits also differ in device and network.

With my approval only: release the changes to the live site.
With my approval only: remove or delay a specific third-party tag, after showing me its measured cost and what would stop working.
With my approval only: change shared CDN, cache, or server settings.
With my approval only: release to a random half of mobile visitors first and compare next-step rates between the old and new versions, with the sample size and end date fixed in advance.
With my approval only: add a performance budget to CI that fails a build when home page LCP regresses.

First check: the site's source, build process, and a non-production environment that can serve the old and new builds with production-like content, compression, and caching are available.
First check: what "about 10 seconds" refers to (first content, main content, or everything finished), and on which device and network.
First check: whether real-visitor speed data exists, such as the Search Console Core Web Vitals report or existing monitoring. If it does, compare it with the lab baseline.
First check: whether analytics records load time and the next step per visit, and which next step matters most to me.
First check: whether I accept recompressed images with no visible quality loss, and differences in per-visit values such as timestamps and session IDs. If not confirmed, keep images pixel-identical and treat those differences as failures.
Name anything missing, continue only with supported, authorized work, and mark the affected results unverified.

Judge: build the old and new versions and serve both from the same non-production environment; run Lighthouse on each at least 9 times, alternating versions, with a cold cache, the same machine, location, Chrome and Lighthouse versions, Moto G Power emulation, 4x CPU slowdown, and applied (not simulated) throttling of 150 ms round trip, 1.6 Mbps down and 750 Kbps up, with the 2 median Lighthouse benchmark indexes within 10% of each other; pass only if (1) the new home page median LCP is lower than the old by more than the larger of the 2 interquartile ranges, (2) by the same rule, the filmstrip time at which the old version's first-screen headline and main visual (or its video poster) are both visible is also earlier, so the gain does not come from LCP landing on a lesser element, (3) no median LCP on the other measured templates, and no median Total Blocking Time or Cumulative Layout Shift on any measured page, is worse by more than the larger interquartile range, and (4) visible text, links, form submissions, and analytics events match the old version exactly, except for differences I confirmed or approved; report separately, as met or missed, the 1.2 s target and, if the split release was approved, the change in next-step rate with its 95% confidence interval; without that release, the visitor benefit stays unverified.
```

**Ledger**

- `altitude`: from a faster home page to more mobile visitors staying and taking the next step. Existing analytics can show the correlation; only the split release can show cause, and it is behind approval because it changes what live visitors see.
- `altitude`: a CI performance budget keeps the page from slowing down again. It is behind approval because it can block other people's builds.
- `depth`: raw traces and the 4-part LCP breakdown locate the delay before anyone starts fixing, and test whether the reported 10 seconds reproduces.
- `depth`: a hard target of 1.2 s LCP, well past the 2.5 s "good" threshold, with a stop rule. It may take several rounds of work, and missing it does not fail the task.
- `depth`: a matched before/after judge separates real gains from noise and catches broken forms, lost analytics, and slower pages elsewhere. It needs a production-like test environment.
- `range`: the critical path method, from operations research, steers effort away from fixes that would not change what visitors wait for.
- `range`: zero-based budgeting, from finance, exposes scripts and tags that nobody has recently justified. Removing or delaying one is behind approval because other teams may rely on it.
- `range`: a red-team criterion in the judge catches an LCP score that improves while the visible page does not.
- Skipped: none.
- Owner actions:
  - Set a time or cost limit.
  - Confirm access to the source, build process, and test environment.
  - Say what "10 seconds" measures, and on which phone and network.
  - Confirm access to speed data and analytics, and name the next step that matters most.
  - Decide whether recompressed images and per-visit differences are acceptable.
  - Approve or decline the live release, tag changes, shared CDN or server changes, split release, and CI budget.
