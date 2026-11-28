# auditfix: likely follow-up questions

**1. Why two models instead of one?**
The writer should never grade its own work. gpt-oss-20b writes the migration, and gpt-oss-120b judges findings and rechecks the result, so one model's blind spot is less likely to pass twice.
Source: README.md:141

**2. Why run a deterministic allowlist before the judge?**
It is cheap and it cannot be argued with. A report that cites a clause that does not exist, or an outside standard like GDPR, is rejected before any model reads it.
Source: README.md:60, README.md:140, app/policy/grounding.py

**3. How do you know the sandbox works?**
`python -m examples.sandbox_demo` runs five migrations with no model and no network. One passes and four are refused: an orphan row, lost rows, ATTACH and a runaway query. Each refusal has its own test.
Source: README.md:11, tests/test_sandbox.py

**4. What happens if the server restarts mid-job? (hard)**
The job was saved before the task started, so it is not lost, but it is not resumed either. On startup every pending or running job is marked failed with "interrupted by restart". Resuming would need a real queue like Celery.
Source: README.md:137, session 898a38d7 (9 Nov)

**5. Is 86% judge accuracy good enough? (hard)**
Not on its own. It accepted 6 of 42 unsupported claims, about one in seven, which is the dangerous error. That is why the judge sits between the allowlist and the sandbox and is never the only gate. And 100 rows gives a wide interval, 78 to 91.
Source: README.md:165-170

**6. What is the worst thing it got wrong? (hard)**
Run 4. The engineer changed a column from TEXT to DATETIME, which does nothing in SQLite, and the judge counted the finding as resolved. The judge reads schema text, not behaviour. The fix is a check on stored values.
Source: README.md:55

**7. Why SQLite and asyncio instead of Postgres and Celery?**
It runs as one process with one file, and that was enough for this scope. I would switch when jobs need to survive restarts or run on several workers.
Source: README.md:137-138

**8. Why `reasoning_effort="low"` for the engineer?**
With full reasoning, gpt-oss-20b failed Groq's JSON mode 3 times out of 3. With low effort it worked 3 times out of 3. It's a small sample, but the gap was complete.
Source: README.md:144

**9. How much of this did you write yourself?**
I made the design decisions and checked each step. A coding agent wrote much of the code under my direction. The session log shows each decision as a choice I made between options, for example how failed jobs and declined findings are handled.
Source: session 898a38d7

**10. What would you build next?**
A hand-labelled eval set on this project's own policy, since the public benchmark measures a generic fact-checker. After that, a judge pass on the engineer's declines and a column-content check in the sandbox.
Source: README.md:172-177

## Conflict found while building this deck

The README gives three different test counts: 176 (lines 111 and 196) and 189 (line 159). `pytest --collect-only` collects 189, and the source has 174 test functions, some of which are parametrised. The deck uses 189. Fix the README before an interview, because a panel member who opens the repo may notice.
