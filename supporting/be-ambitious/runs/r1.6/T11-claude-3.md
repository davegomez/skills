```text
Make our marketing website load faster. The home page takes about 10 seconds to load on mobile.
Assumption: a faster page should keep more mobile visitors long enough to read the message and act on it.

Treat the 10 seconds as a report, not a measurement. Before changing anything, record Lighthouse and Chrome performance traces of the home page and of one page per other template. Find which milestone matches the 10 seconds (Largest Contentful Paint, fully loaded, or first working tap) and use it as the main metric; use LCP if none matches. If real-visitor data is available, use it to see which devices and networks are slow.
Work from the raw traces and network waterfall:
- Split LCP into server response, resource load delay, resource load time, and render delay to show which part holds the seconds.
- Use critical path analysis, from project scheduling, on the request chain. It shows which files actually hold up the page, and which would save nothing if made smaller.
- Use ablation, from experimental science: on the non-production copy, block each third-party tag, font, and large media file one at a time with Chrome request blocking. It shows what each one really costs.
Fix the causes in the largest measured order, starting with those shared across templates. Keep visible content, design, forms, and analytics working as they do now.
Aim for a home page LCP of 1.5 s or less under the Judge's test conditions, using responsive AVIF or WebP images, a prioritized hero image, inlined critical CSS, subsetted fonts, and deferred or split JavaScript, as the traces justify. When one approach stalls, try the next. Stop at my time limit, or, once the main metric passes the Judge, at the target or after 2 successive approaches with no measured gain.
Deliver the code changes, the before and after measurements, and a one-page list of the tags and media that still slow the page, ranked by seconds cost, with a keep, replace, or remove recommendation for each, so I can decide which are worth their delay.

With my approval only: release the changes to the live site.
With my approval only: change hosting, CDN, caching, or compression settings.
With my approval only: remove or replace the third-party tags or content I select from the ranked list.
With my approval only: add a page-speed budget to the build pipeline using Lighthouse CI, so later changes cannot quietly slow the site.

First check: the site's source and build, or its site-builder settings, are available and editable.
First check: a non-production copy can run both the original and changed versions, and shows the slowness seen in a few ordinary visits to the live page. If it does not, look for the cause in hosting, CDN, or live-only tags, and leave the affected result unverified.
First check: test destinations exist for forms and analytics, so checks do not send false leads or visits.
First check: real-visitor speed data exists, in the Chrome UX Report or our own analytics, and may be read.
If a check fails, name what is missing and continue only with the supported, authorized work.

Judge: run Lighthouse on the original and changed versions on the same non-production copy, 9 alternating runs each per page, with the same machine, Chrome version, and consent state, a 412 px wide emulated phone, 4x CPU slowdown, 1.6 Mbps down, 750 Kbps up, 150 ms round trip, an empty cache, and median Lighthouse benchmark index within 10% between the 2 sides. Pass only if (1) the home page's median main metric falls by more than the interquartile range of its original runs; (2) median LCP on the home page and each other tested template is no higher than its original median plus that page's original interquartile range; (3) fully loaded screenshots with animations paused show the same content and layout, permitting only compression differences not visible at normal size, because these leave the design intact; (4) as a red-team check against a page that looks ready but is not, the menu and main call to action respond to a tap no later after navigation starts than in the original, within the original's run-to-run range; (5) every form submission and analytics event that worked in the original still works, permitting later tag loading because the event still arrives; and (6) every item in the ranked list has a measured time with and without it. Report the 1.5 s stretch target separately as met or missed, and report the live site's speed as unverified until an approved release is measured.
```

**Ledger**

- `altitude`: the original outcome is a faster home page. The improved one is a faster site, plus a ranked list that lets you decide which tags and media are worth their delay. Removing any of them needs your approval and may affect marketing tools.
- `altitude`: an optional speed budget keeps the site from slowing down again. It changes your build pipeline, so it needs approval.
- `depth`: traces, an LCP breakdown, and a check of what "10 seconds" refers to replace guesswork about the cause. This needs access to the source and a non-production copy.
- `depth`: the hard target is 1.5 s LCP, well past the 2.5 s "good" threshold, with a stopping rule. It adds effort but does not decide pass or fail.
- `depth`: the judge compares both versions under matched phone and network conditions, and catches broken forms, tracking, or design.
- `depth`: live releases and hosting changes are separated behind approval, since both affect the running site.
- `range`: critical path analysis, from project scheduling, avoids work on files that do not hold up the page.
- `range`: ablation, from experimental science, measures what each tag or media file really costs. It runs only on the non-production copy.
- `range`: a red-team tap test catches a page that looks loaded but does not respond.
- Skipped: none.
- Owner actions: set a time or cost limit; confirm access to the source, a non-production copy, test destinations, and any visitor speed data; decide on the 4 approval lines.
