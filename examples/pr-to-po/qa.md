# pr-to-po: likely follow-up questions

**1. Why not let the model decide the route?**
A wrong route spends real money, and the rules are known: contract price, approved suppliers, approval limit. Code applies them the same way every time and can show the evidence. The model's job is the part code is bad at, reading free text in two languages.
Source: README.md:57

**2. How do you stop the model inventing fields?**
Every field the model returns has to appear in the request text, or it is dropped. For "3 laptops" the model gave the unit `pcs`, which the text doesn't contain, so the catalogue's own unit was used.
Source: README.md:57-58, core/extract.py: verify

**3. Is 12 of 12 an accuracy figure? (hard)**
No. I wrote the twelve requests and the rules together, so it shows the rules work as designed on the cases they were built for. The number worth keeping is the gap: the same model output makes 8 wrong orders when nothing checks it.
Source: README.md:27-31

**4. How does matching work, and where does it break? (hard)**
Word overlap against the catalogue's keywords, and a near tie is not a match. It breaks on synonyms the catalogue doesn't list. The next step would be embeddings for recall, with the same tie rule kept for precision.
Source: README.md:51, core/checks.py: match

**5. What happens with "the blue fittings we ordered last time"?**
Both the 8 mm and 10 mm fittings match equally, so it is not a match. The requester is asked which one, with their last order from that cost centre as a hint.
Source: README.md:37, captures/build.json (PR-104)

**6. Why is a duplicate order a real risk?**
ERPs often save an order and then time out. A plain retry creates it again: 532 duplicates in 1,500 sends in the test. Each order line carries a reference built from the request, and a retry asks the ERP for it first. That gave 0 duplicates and 0 missing orders.
Source: README.md:24-25, README.md:59-62, core/erp.py

**7. Why temperature 0 and a cache?**
The same request should read the same way every time, and the build and tests should run offline. A flag calls the model again.
Source: README.md:49, README.md:73-76

**8. How would this change with real traffic? (hard)**
I would measure on a labelled set of real requests, track how many go to people and how long they wait, and watch the auto-PO error rate as the number that must stay at zero. The thresholds, like the 2% price tolerance, would become settings that procurement owns.
Source: core/data.py:5-7

**9. How much of this did you write yourself?**
I directed the design and checked every result. A coding agent wrote much of the code in one session. The review page uses an open-source design kit, which the README credits.
Source: README.md:91, build session 06558800
