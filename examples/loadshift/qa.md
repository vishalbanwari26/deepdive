# loadshift: likely follow-up questions

Facts come from commits 39c3cb1 and 941bece (both 2026-11-21). There are no agent session logs for this repo.

1. **Why a sliding window and not an optimiser?**
   For one contiguous block the sliding window is exact and O(n). For a pausable load the n cheapest slots in any order are optimal, so sorting is enough. A solver only pays off once there are coupled constraints (ramps, minimum run or pause times), which the tool does not model. *docs/plan.js:11-25*

2. **How do you know the savings are real?**
   I only know they are real against the baseline I chose: start as early as allowed, on one weekend of DE-LU prices (192 slots, 21-22 Nov). I have no interval and I would not present 8% as a general figure. *deepdive/img/full.png, docs/prices.json*

3. **What does it refuse to do, and why those four cases?**
   Zero or negative inputs, a window that runs past the published prices, holes in the 15-minute series, and a window shorter than the run. Each is a case where a plan would look confident and be wrong. *docs/plan.js:38-46*

4. **What is wrong with it? (limits)**
   It models energy price only. Grid fees, taxes, peak-load charges, ramp limits, minimum run and pause times and storage levels are excluded, and in a real plant they often decide the answer. One zone, one load, no forecast. *README.md:17-20*

5. **Is there a bug or sloppy edge in the planner?**
   Two I can see. First, the coverage check counts slots, so a window that starts before the first published price gets the message "only published up to ...", which is misleading. Second, run times like 0.1 h round to zero slots and get the "above zero" message. I have not fixed either. *docs/plan.js:37-43*

6. **What happens on a clock-change day?**
   Slots are unix seconds and the gap check uses a fixed 900 s step, so a 23 or 25 hour day should work. I have not tested it, and the hourly pickers in the UI step by 3600 s. *docs/plan.js:29, docs/index.html:87*

7. **What is tested, and what is not?**
   Eight unit tests, all passing when I ran `npm test`: both selectors, the saving arithmetic, three refusals, run merging, and the no-point explanation. Not tested: negative prices, daylight-saving days, the fetch script and the UI. *test/plan.test.mjs*

8. **How does the data stay fresh, and what if the fetch fails?**
   A daily Action (12:30 UTC) runs the tests, fetches, and commits only if the file changed. The fetch throws on fewer than 96 prices, so the old file stays. The page does not currently warn when the snapshot is old; in this checkout it ends on 22 Nov, and the planner refuses windows past that. I have not checked the live site's freshness. *.github/workflows/prices.yml, scripts/fetch-prices.mjs:11*

9. **How much did the agent write, and how did you check it?**
   The README says it was built in about 30 minutes with Claude Code. I directed it and checked it through the unit tests and by running the planner on real prices; the captures in this deck are from those runs. I cannot show session logs because none exist for this repo. *README.md:5*

10. **Why no backend?**
    The data is public, one day of 15-minute prices, and the logic is pure. A committed JSON file plus static hosting means nothing to run or secure, and price history is in git. The cost is that freshness depends on the Action. *docs/index.html:80, prices.yml*

11. **What would you build next?**
    A per-slot extra cost (peak or grid charge), minimum run and pause lengths for pausable loads, a stale-data banner, and a UI test. In that order, because the first two change the answer and the others protect it.

12. **Why does the tool say "avoids the peak"? Is that meaningful?**
    It reports the window's single highest price slot (243 €/MWh on Sun 17:00 here) as context. It does not mean the plan optimises against peaks; the optimisation is total cost only. *docs/plan.js:71-75*
