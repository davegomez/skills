```text
Make our marketing website load faster. The home page is reported to take about 10 seconds to load on mobile.
Assumption: the speed matters because phone visitors leave before they see the offer, so the headline and main call to action should appear first.

Start from raw evidence, not a summary score. Record a Chrome DevTools performance trace, a HAR request waterfall, and a filmstrip of the home page on a throttled phone profile. Use them to split the wait into server response, resource discovery, download, and rendering. Identify which milestone the reported 10 seconds matches: Largest Contentful Paint (LCP), the load event, or the end of long main-thread tasks. That milestone is the judged metric; use LCP if none matches. Save the original version and its measurements before changing anything.

Find the causes by ablation, a method from experimental science: use DevTools request blocking to remove one script, font, image, or tag at a time and measure the seconds each one really costs. Use critical-path analysis, from project scheduling, to separate the requests that delay the judged metric from those that only add bytes. Fix the largest measured cause first and measure again after each fix.

Where a cause sits in a shared template, stylesheet, script, or image pipeline, fix it there so the rest of the website gains too.

Aim for a home page LCP of 1.5 s under the judge's conditions using the ablation results to choose each next fix. Treat this as solvable: when one approach stalls, try the next. Stop at my budget or deadline, or, once the judge's pass condition is met, at the target or after 2 successive approaches with no measured gain. Report the stretch target separately, as met or missed.

Keep the visible content, design, forms, and analytics events. Do the work and the measurements on a non-production copy.

Report the before and after numbers, the measured cost of each cause, what changed, and what remains slow.

With my approval only: release the finished change to the live site and repeat the judged measurement there.
With my approval only: remove or delay a third-party tag, naming the tag, its measured cost, and what its owner would lose.
With my approval only: change shared hosting, CDN, or server settings, naming the setting and the seconds it is expected to save.
With my approval only: add a performance budget to CI with Lighthouse CI, so a change that slows the home page fails its build.

First check: the website's source and a way to build it are available, and a non-production copy can serve both the original and changed versions with the same content and third-party tags. Name anything missing, continue only with supported, authorized work, and leave the affected result unverified.
First check: real-visitor speed data, such as the Chrome UX Report or existing analytics, is available for this site. If so, compare it with the lab baseline and report any disagreement; if not, describe all results as lab results.
First check: list the page templates, forms, and analytics events the site has, and choose one page per template for the regression check.

Judge: run Lighthouse with applied throttling on the original and changed versions, alternating between them, with 9 cold-cache runs each on the same machine, browser version, and non-production host, a 412 px wide phone viewport, 150 ms round trip, 1.6 Mbps down, 750 Kbps up, 4x CPU slowdown, the same content and third-party tags (except a tag change I approved, reported separately), and median Lighthouse benchmarkIndex values within 10% of each other. Pass only if the home page's median judged metric falls by more than the interquartile range of the original's runs; its median LCP does not rise by more than that metric's original interquartile range; the same LCP limit holds for one page per template; settled full-page screenshots at phone and desktop widths differ only in image compression and font rendering; and, as a red-team check against speed gained by breaking the page, every listed form submits and every listed analytics event fires as it did on the original.
```

- `altitude`: from a faster home page to a faster website, by fixing causes in shared templates and assets. This can touch more pages, so the judge checks one page per template.
- `altitude`: from a one-time speedup to one that lasts, through a CI performance budget. It adds a recurring check to your builds, so it needs approval.
- `depth`: traces, a request waterfall, and a filmstrip test the reported 10 seconds and show which part of loading it describes.
- `depth`: a hard target of 1.5 s LCP, past the 2.5 s "good" threshold, with a stop rule. It adds effort, and missing it does not fail the work.
- `depth`: a matched before/after judge makes the speedup provable. Results cover the non-production copy until you approve a release.
- `depth`: tag, hosting, and release changes are named separately because they may hold large gains but affect other people's work or the live site. Each needs approval.
- `range`: ablation from experimental science shows what each resource really costs, and critical-path analysis from project scheduling shows which requests are worth fixing.
- `range`: a red-team check catches speed gained by breaking forms, tracking, or design.
- Skipped: none.
- Owner actions: set a time or cost limit; confirm access to the source, a non-production copy, and any real-visitor data; confirm that content, design, forms, and analytics must stay as they are; decide on the four approval lines.
