```text
Make our marketing website load faster. The home page takes about 10 seconds to load on mobile.
Assumption: the point of the speed is that mobile visitors see the main message and can act on it before they give up.
Assumption: the site's content, design, forms, and analytics should keep working as they do now.

Treat the 10 seconds as a report, not a baseline. Before changing anything, record a baseline with Lighthouse's mobile profile and a Chrome DevTools performance trace: cold cache, fixed device and network throttling, repeated runs, median and spread. Set the pass metric at this point: Largest Contentful Paint (LCP), unless the 10 seconds describes a different moment, in which case use that moment and report LCP beside it.

Work from the raw network waterfall and main-thread trace, not the Lighthouse score or its generic advice. Split LCP into server response, resource load delay, resource load time, and render delay, so that effort goes to the part that holds most of the seconds.

Use critical path analysis, from project scheduling, on the request waterfall: find the chain of dependent requests and scripts that sets the load time. Work off that chain cannot make the page appear sooner.

Use ablation, from experimental science, to test each suspected cause before building its fix: block or stub one script, font, image, or third-party tag at a time with DevTools request blocking or local overrides, and measure the seconds it accounts for. Fix causes in order of measured seconds.

Where a cause sits in a shared template, component, or asset, fix it there so the site's other pages gain too, and measure one page per affected template before and after.

Aim for a home page median mobile LCP under 1.5 s using these methods. When one approach stalls, try the next largest measured cause. Stop at my budget or deadline if I gave one, or, once the home page is measurably faster than the baseline, at the target or after 2 successive approaches with no measured gain.

Report the baseline, each cause with its measured seconds, each fix with its measured gain, the final result, and the 1.5 s target as met or missed. List each third-party tag with its cost in seconds, so I can decide which ones are worth keeping.

With my approval only: publish the faster build to the live site, then compare 75th-percentile mobile LCP from real visitors before and after release, using existing field data.
With my approval only: change CDN, caching, compression, or server settings that other pages or services share.
With my approval only: remove or delay a third-party tag that marketing, analytics, or consent handling relies on.
With my approval only: add a performance budget check to CI that fails a build when the home page's mobile LCP regresses.
First check: the home page URL, the site's source and build, an environment that can serve the old and new builds under the same conditions, and what the 10 seconds refers to (device, network, and the moment counted as loaded). For approved work, also check access to hosting settings, the tag manager, CI, and real-visitor data such as the Chrome UX Report. Name anything missing, continue only with supported, authorized work, and leave affected results unverified.
Judge: serve the old and new builds from the same environment and measure both with the same Lighthouse version, mobile profile, throttling, cold cache, and number of runs; pass only if the home page's median on the pass metric is lower than the baseline by more than the run-to-run spread, Cumulative Layout Shift and Total Blocking Time are no worse beyond their spread, the page measured for each other affected template is no slower beyond its spread, and mobile and desktop screenshots, form submissions, and analytics events match the old build except for changes I approved; report the 1.5 s LCP target separately as met or missed.
```

- `altitude`: from a faster home page to fixes made in shared templates and assets, so other pages gain too; this touches more pages, and the judge checks each affected template.
- `altitude`: from a lab improvement to a confirmed gain for real mobile visitors, behind approval; it requires a live release and enough visitor traffic for field data.
- `altitude`: from a one-time fix to a site that stays fast, through a CI budget check, behind approval; it can block builds.
- `depth`: a measured baseline replaces the reported 10 seconds and settles which moment counts as "loaded".
- `depth`: raw waterfalls, main-thread traces, and the LCP breakdown show where the seconds go, which a Lighthouse score only summarizes.
- `depth`: a hard target of 1.5 s, past the 2.5 s "good" threshold for LCP, with a stop rule; your bar of "faster" remains the pass condition.
- `depth`: the judge compares both builds under equal conditions and catches speed gained by breaking layout, forms, or analytics.
- `depth`: shared server settings go behind approval, since they can yield large gains but affect other pages or services.
- `range`: critical path analysis, from project scheduling, reveals which requests set the load time and which fixes would not help.
- `range`: ablation, from experimental science, proves each cause and its cost before anyone builds a fix.
- `range`: a cost in seconds for each third-party tag turns tag cleanup into a business decision; removing or delaying one needs approval because it can affect tracking or consent.
- Skipped: none.
- Owner actions: set a time or cost limit; say which device, network, and moment the 10 seconds refers to; provide the URL, source, and a test environment; decide on the four approval lines.
