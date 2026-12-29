```text
Make our marketing website load faster. The home page is reported to take about 10 seconds to load on mobile. Treat that figure as a user report until you have measured it.
Assumption: the larger goal is that more mobile visitors stay and take the site's main action (sign up, buy, or get in touch), instead of leaving while the page loads.

Baseline before any change: reproduce the slow load on a production-mode build of the home page, using a mid-range phone profile, throttled 4G, and an empty cache. Record which event matches the reported 10 seconds (largest content visible, usable page, or load finished). Fix that event as the complaint metric. Also baseline one page of each main template.
Start from raw evidence, not a Lighthouse score: the network waterfall, the Chrome performance trace, and real-visitor timings if they are kept. Split Largest Contentful Paint (LCP) into server response, resource load delay, resource download, and render delay, to show which part holds the time.
Treat the load as a project schedule and apply critical path analysis to the request chain. Only work on the longest dependent chain shortens the load, so this separates fixes that matter from fixes that only improve a score.
Block each third-party script in turn on the non-production copy, to show what each one costs in load time and main-thread work.
Use the filmstrip and Speed Index, as perception researchers would, to find when a visitor first sees the headline and main action. Make those appear first.
Fix causes in order of measured time saved, and re-measure after each fix. Where other templates share a cause, fix it there too.
Aim for mobile LCP under 1.5 s on the home page using critical-path reduction; the usual "good" threshold is 2.5 s. When one approach stalls, try the next. Once the complaint metric has improved beyond run-to-run spread, stop at the target or after 2 successive approaches with no measured gain. Stop earlier if my budget or deadline runs out.
If analytics history is kept, compare mobile bounce and main-action rates across load-time bands, within the same traffic source, country, and device class. Report this as an association that sizes the opportunity, not as proof that speed caused the difference.
Deliver the fixes, a before/after table, and a list of remaining delays ranked by measured cost, each with the decision it needs from me.

Keep visible content, links, forms, and analytics events working as they do now.
With my approval only: release the changes to the production site.
With my approval only: remove or replace a third-party script, naming its measured cost and who relies on it.
With my approval only: change shared hosting, CDN, or server-wide settings.
With my approval only: run a live A/B test of the old and new home page, measuring main-action rate, to test whether speed causes the gain.
With my approval only: add a performance budget to CI that fails a build when mobile LCP regresses.
First check: the site's source, a production-mode build, and a non-production copy with the same content and third-party scripts are available. Without a comparable copy, leave the before/after result unverified.
First check: real-visitor timings, analytics history, and a list of the analytics events that must keep firing are available. Skip only the work that depends on whichever is missing, and say so.
Judge: on the same non-production host, compare the original and changed builds in alternating order, at least 9 runs each, with the same phone profile, CPU and network throttling, browser version, region, empty cache, consent state, page content, and third-party scripts, allowing only the fixes and any approved script changes to differ (visitors still get the same page and functions); discard and repeat the comparison if median server response for an unchanged static test file differs by more than 10% between the 2 sides. Pass only if the home page's median complaint metric is lower after the change by more than the larger side's interquartile range; median LCP, load time, Total Blocking Time, and layout shift are no worse on the home page or any baselined template beyond that same spread; a screenshot, link, form, and analytics-event comparison shows no unapproved difference; and a red-team pass on the copy with slow 3G, a low-end CPU, a repeat visit, and consent both accepted and declined finds no broken function and no case slower than the original beyond spread. Report separately, met or missed, the 1.5 s LCP target and any main-action result; live speed stays unverified until an approved release is measured.
```

- `altitude`: from a faster home page to a site where more mobile visitors stay and act. The analytics comparison sizes the opportunity, and the gated A/B test can show cause. It needs analytics access, and the test affects live visitors.
- `depth`: a reproduced baseline fixes what "10 seconds" means before any change, so the result can't be claimed on a more convenient metric.
- `depth`: raw traces and the LCP breakdown locate the delay, where a Lighthouse score only summarizes it.
- `depth`: the stretch target of LCP under 1.5 s goes past the 2.5 s "good" threshold, with a stop rule to limit effort. A miss does not fail the task.
- `depth`: shared causes are fixed on other templates too, because you asked about the website as well as the home page. This adds some measurement work.
- `depth`: the judge compares both builds under matched conditions and checks that content, forms, and tracking still work. It needs a comparable non-production copy.
- `depth`: the gated CI budget keeps later changes from undoing the gain. It can block builds for everyone who ships to the site.
- `range`: critical path analysis, from project scheduling, shows which fixes can shorten the load at all.
- `range`: filmstrip and Speed Index review, from perception research, puts the headline and main action on screen first.
- `range`: a red-team pass looks for visitors the fix leaves behind, such as those on slow networks, weak phones, or different consent choices.
- Skipped: none; all three lenses fit.
- Owner actions: set a time or cost limit; provide source, build, and non-production access; confirm whether visitor timings and analytics history are kept; name the site's main action and the analytics events that must survive; decide each approval line (release, third-party scripts, shared hosting settings, A/B test, CI budget).
