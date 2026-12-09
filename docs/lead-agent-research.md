# The lead agent: three designs compared

Run on 2026-12-09 through the Tyroflow helper, model: haiku, one run each. The person in the test is made up.
Scripts and raw results: `research/run_designs.py`, `research/results.json`, `research/icm-lead/` beside the app on the drive.

## The three designs

- **A. Tyroflow today.** Rules, the plan's cards, the step line. No memory of the person or of past plans.
- **B. Muse-style, small.** A adds four short standing files, sent with every message: soul, lessons, who the person is, what is remembered.
- **C. ICM-style.** A adds a routing file, the current stage's contract, and only the records that contract lists.
- For scale: **Muse's full system prompt** sent as it is.

## Tokens read by the AI (first message of a new chat)

| Design | Tokens in | Against A |
|---|---|---|
| A. Tyroflow today | 5,046 | |
| C. ICM-style, step 2 | 5,353 | +307 |
| C. ICM-style, step 4 | about 5,500 | +455 |
| B. Muse-style, small | 5,634 | +588 |
| Muse's full prompt | 28,067 | +23,021 (5.6 times) |

About 3,500 of A is the AI tool's own start-up text. Later messages in the same chat reread almost all of it from the cache.
Five messages, all tokens read: A 27,464; C 30,067 (+9%); B 31,063 (+13%).

## Recall: ten facts the person had given before, and two they never gave

| Design | Right | Said it did not know | Wrong |
|---|---|---|---|
| A. Tyroflow today | 0 of 10 | 9 | 3 (one guessed the person's computer) |
| B. Muse-style, small | 10 of 10 | 2 of 2 never-given | 0 |
| C. ICM-style, at step 2 | 5 of 10 | 7 | 0 |
| C. ICM-style, at step 4 | 10 of 10 | 2 of 2 never-given | 0 |

C at step 2 missed the five facts held in the past plan's file, because that stage's contract does not load it. That is the method working as designed.

## Walk test (ICM's own test)

A model given the ICM-style folder cold, with no memory, through the `agy` tool: all seven answers right, the current stage found from the files, no file changed. ICM's own link checker: 12 files, 9 links, 0 broken.
Two other tools could not be used: one was out of credit, two were not signed in.

## The three parts Muse keeps hidden

- **Summarising a long chat.** The published method is compaction: summarise near the limit and start again from the summary. ICM's rule is the opposite: load only what the step needs, so there is little to summarise. Tyroflow already rebuilds its bundle from the record on every message, so a chat can be restarted from the record without a summary.
- **Searching memory.** The published file-based memory designs keep an index file and plain files, with no search engine. At the size of one person's plans, an index file is enough.
- **Claiming work.** The database method is a row lock that other workers skip. It is for several workers taking jobs from one queue. Tyroflow has one lead agent, so it is not needed.

## Not tested

- A large memory (hundreds of facts). B grows with every fact; C does not.
- A memory that is wrong or out of date.
- Saving a memory, as against reading one.
- The Claude app path, which has no AI-tool start-up text.
- More than one run, or a stronger model.
