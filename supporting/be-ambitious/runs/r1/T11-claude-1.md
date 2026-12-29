```text
Make our marketing website load faster. The home page is reported to take about 10 seconds to load on mobile.
Assumption: the goal behind the speed is that mobile visitors see the offer and act on it before they give up.
Assumption: the other main page types matter too, with the home page first.

Reproduce the problem before changing anything. Load the home page with a cold cache under one fixed mobile profile (device, CPU slowdown, network, location), at least 5 times. Record the median and spread of time to first byte, Largest Contentful Paint (LCP), Total Blocking Time, layout shift, full load time, and bytes transferred. Identify which milestone lands near 10 seconds, since that is what the report probably describes. If none does, say so and find the conditions that produce it. Save the raw traces and network logs, and take the same baseline for one page of each main type.

Find the cause from the raw evidence, not from a Lighthouse score or its generic advice:
- Split LCP into server response, delay before the main resource starts loading, its download time, and render delay. Work on the largest part first.
- Trace the critical path, the chain of requests and scripts where any delay postpones the main content. Work off that path does not improve LCP.
- Run ablations: in a local browser, block one script, font, image group, or third-party tag at a time, reload, and measure the time returned. Rank causes by measured seconds, not file size.
- Review the loading filmstrip as a first-time visitor: when can they read the headline, and when does the main button respond? Fix cases where the metric looks good but the page is still unusable.

Fix causes in order of measured time saved, re-measuring after each change. Keep a change only if it helps beyond run-to-run spread or is needed by one that does. Apply fixes in shared templates and components where possible, so other pages benefit too.

Aim for a median home page LCP under 1.5 seconds on the same mobile profile, using the critical-path and ablation results. The commonly used "good" threshold is 2.5 seconds. When one approach stalls, try the next-ranked cause before reporting a miss.

Then try to break the result: a slower phone and network, a repeat visit, the cookie banner showing if there is one, and the longest page of each type. Fix or report what fails.

Preserve content, design, search metadata, forms, navigation, and analytics events. List any visible difference for the owner to accept.

Report a before-and-after table, the ranked causes with seconds attributed to each, the changes made, and what remains with its expected gain.

With my approval only: deploy the changes to the live site.
With my approval only: remove or delay third-party tags that other people rely on, listing each tag's measured cost in seconds.
With my approval only: change shared hosting, CDN, or server-wide cache settings.
With my approval only: add an automated performance budget to CI that fails a build when a main page type regresses.
With my approval only: add real-visitor speed measurement to the site, to confirm the gain at the 75th percentile of mobile visits.
First check: the site's source code, build process, and a preview environment comparable to the live site are available. Without a comparable preview, measure before and after in the same local environment and leave the live gain unverified.
First check: which page types, third-party tags, cookie banner, forms, and analytics events exist, and who relies on each tag.
First check: whether real-visitor speed data already exists. If so, compare it with the lab baseline; if not, label all results as lab measurements.
Judge: rerun the saved mobile profile at least 5 times per page on the original and changed versions in the same environment; pass only if the home page's median LCP and the milestone matched to the 10-second report both improve by more than run-to-run spread (LCP alone if no milestone matched), no measured page type has a worse median LCP or layout shift beyond that spread, existing forms, navigation, and analytics events work as before, and the owner has accepted every listed visible difference; report the 1.5-second stretch target separately as met or missed.
```

**Ledger**

- `altitude`: The original outcome was a faster home page. The improved outcome is main page types that are all checked for speed, with an optional CI budget to keep them fast. This adds measurement work; the CI budget needs your approval.
- `altitude`: Optional real-visitor measurement would show whether actual mobile visitors got the gain, not just a lab test. It adds a small script and has privacy implications, so it needs your approval.
- `depth`: Reproducing the 10 seconds first shows which milestone the report describes, so the work targets the delay people notice.
- `depth`: Raw traces, the LCP breakdown, and one-at-a-time blocking tests replace generic audit advice with causes ranked by seconds.
- `depth`: The 1.5-second stretch target goes well past the usual 2.5-second "good" threshold. Your own bar, "faster", remains the pass condition.
- `depth`: The judge compares both versions under the same conditions and checks that forms, navigation, analytics, and appearance survive.
- `range`: Critical-path analysis, from project scheduling, reveals which delays actually hold up the main content.
- `range`: Ablation, from experimental science, reveals what each script or tag really costs.
- `range`: The first-time-visitor filmstrip review, from usability research, catches a page that scores well but cannot yet be used.
- `range`: The red-team pass reveals whether the gain holds on slower phones, repeat visits, and heavier pages.
- Skipped lenses: none.
- Owner actions: provide the source code and a preview environment, identify who relies on each third-party tag, accept or reject visible differences, and decide on the five approval lines (deployment, tag changes, shared hosting settings, CI budget, real-visitor measurement).
