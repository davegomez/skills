```text
Make our marketing website load faster. The home page takes about 10 seconds to load on mobile.

Assumption: speed matters here because mobile visitors leave before they can read the page and act on it, so the headline, main image and main button should appear first.

Start from raw evidence. Treat the 10 seconds as a report until you have reproduced it. Record Chrome performance traces, network waterfalls (HAR files) and filmstrips of the unchanged site, and say which moment the 10 seconds matches: main content visible (Largest Contentful Paint, LCP), page usable, or everything finished. Keep an unchanged build for the final comparison.

Find the cause before fixing anything:
- Split LCP into its 4 parts: server response, delay before the main content starts loading, its download, and delay before it is drawn. This shows which stage holds the time.
- Apply critical path analysis, from project scheduling, to the waterfall. It separates the requests that hold up the main content from those that are large but delay nothing.
- Use Chrome's Coverage panel to find JavaScript and CSS the first screen does not use.
- Use request blocking in the test build to measure what each third-party script costs, one at a time.

Fix the causes in order of measured time saved, keeping the content, design, forms and analytics working as they do now. Apply fixes to shared templates where the evidence supports it, so the rest of the site gets faster too.

Aim for a home page mobile LCP of 1.5 seconds or less (the usual "good" threshold is 2.5 seconds) using the critical path to pick each next fix. When one approach stalls, try the next. Stop at the owner's budget or deadline or, once the "Judge:" line's speed condition is met, at the target or after 2 successive approaches with no measured gain.

Deliver the code changes and a short report: the cause of the slow load, before and after numbers, the seconds saved by each fix, whether the 1.5 second target was met or missed, and a table of third-party scripts with each one's cost in seconds and a recommendation to keep, delay or remove it, so the owner can decide which are worth their cost.

With my approval only: publish the changes to the live site, then repeat the home page measurement there.
With my approval only: remove or delay a named third-party script, after showing its measured cost and what would stop working or be recorded differently.
With my approval only: change the hosting, server or CDN settings for caching and compression.
With my approval only: make a named visible change to the home page design, such as replacing a video or carousel with a still image.
With my approval only: add real-visitor speed measurement with the web-vitals library, and report mobile LCP at the 75th percentile alongside the rate of clicks on the main button.

First check: the site's source is available, and a production build of it runs locally or on a non-production copy. Without this, deliver only the diagnosis from ordinary visits to the public page, and leave any speed gain unverified.
First check: whether that copy loads the same third-party scripts, images and server-rendered content as the live site. Name each difference, and leave the results it affects unverified for the live site.
First check: Lighthouse and Chrome are available, and which main page templates the site has besides the home page.
First check: whether real-visitor speed data already exists, such as the Core Web Vitals report in Search Console. If it does, use it to see whether the lab result matches what visitors get.

Judge: run Lighthouse with applied (DevTools) throttling, not simulated, on the unchanged and changed production builds, 15 runs each in alternating order, on the same machine, server setup, Lighthouse version and Chrome version, with a 412 x 823 mobile screen, 4x CPU slowdown, 150 ms round trip, 1.6 Mbps down, 750 Kbps up and an empty cache, where every setting must be identical, the 2 sides' median Lighthouse benchmarkIndex values must be within 10% of each other, and the only permitted differences are the site changes themselves and normal variation in third-party responses, which visitors also get; pass only if the home page's median LCP falls by more than the larger of the 2 sides' interquartile ranges, its median Total Blocking Time and Cumulative Layout Shift and the median LCP of each other main template are no worse than before beyond that same measure of spread, the filmstrips show the headline, main image and main button (those the page has) appearing no later than before so that the gain does not come from hiding content or swapping in a placeholder, full-page screenshots match apart from differences the owner approved, and every form and analytics event that worked in the unchanged build still works; report the 1.5 second target separately as met or missed, and leave the live site's speed unverified until the changes are published and measured there.
```

**Ledger**

- `altitude`: the original outcome is a faster page. The improved outcome also includes a costed keep, delay or remove decision for each third-party script. Measuring this adds test runs, and removing or delaying a script needs your approval.
- `altitude`: the original outcome stops at lab speed. With your approval, the improved outcome shows whether real mobile visitors get the speed and click the main button. This adds a small script and ongoing data collection, and may need a privacy or consent review.
- `depth`: traces, waterfalls and the 4-part LCP split find the cause first, so effort goes to what actually slows the page. This needs access to the source and a working build.
- `depth`: the 1.5 second target goes well past the 2.5 second "good" threshold, with a stop rule. It does not decide pass or fail.
- `depth`: the judge compares both builds under matched conditions and checks that the design, forms, analytics and other templates did not suffer.
- `depth`: publishing, hosting or CDN changes, and visible design changes may be needed for the full gain. Each has its own approval line because it affects the live site.
- `range`: critical path analysis, from project scheduling, shows which requests really delay the main content.
- `range`: a red-team check in the judge uses filmstrips to catch a better score that visitors would not see.
- Skipped lenses: none.
- Owner actions:
  - Set a time or cost limit, since the task gives none.
  - Provide access to the source and a non-production copy.
  - Provide any existing speed data.
  - Decide on each of the 5 approval lines.
