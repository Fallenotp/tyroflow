# Tyroflow walkthrough

## Example plan

Paste this brief into a new plan called **Saturday bread pickup**.

<!-- demo-brief -->
> I want a page where people can reserve a loaf for Saturday pickup. We have twenty loaves. People pay at the counter. If a loaf is sold out, offer the next pickup day. Staff need a list to pack the right bread.
<!-- /demo-brief -->

We have a paper tally and a rough sketch. Use the tally to set the stock for the day. Keep the first version to bread reservations and counter pickup. Keep the staff list private. Take one loaf off the count only when a reservation is saved. If two people reach the last loaf together, only one gets it. When a loaf is sold out, tell the customer no order was made and show the next pickup day.

| Step | What the builder must show |
| --- | --- |
| Set the stock | Staff can start Saturday with twenty loaves. |
| Choose a loaf | A customer can pick a loaf and see the pickup day on a phone. |
| A loaf left? | Simultaneous requests for the last loaf produce one yes and one sold-out message. |
| Save the reservation | A saved reservation reduces the stock by one and shows the pickup day and a pickup code. |
| Offer the next day | A sold-out request makes no reservation and offers Sunday. |
| Pack for pickup | Only staff can open the packing list. They can match a pickup code to the right loaf. |

The stock count and the customer's choice go into the stock check. A yes gives the reservation step permission to use one loaf. If that permission is no longer good when the order is saved, show the sold-out choice. A saved reservation hands one pickup code and one loaf to the packing list. Staff can check the page and one test reservation before opening orders.

The first outside check catches the last-loaf race. The independent check catches the missing staff-only rule. The final plan includes both fixes. The seven written pages carry the same decisions, the jobs in order, and how to check them.

## Narration and shot list

Target **3:56**. Read only the block quotes in this section. Say **AI** as one spoken word, **“eye”**. Keep **AI** in captions. The demo uses prepared AI replies so each take shows the same example. Label those replies on screen during the demo. Hold on the result of each action long enough to read it.

### 01 · Tour · 0:00–0:26

> Say you run a bakery and want people to reserve bread for Saturday. Tyroflow helps you talk that idea through, see each step, and give someone a plan they can build. The tour shows you where to start. Pick how the chart moves, how big the chat box gets, and what the plan pages are called.

Show the first-open offer and the tour stops on chat, chart, panels, and broom. Show the motion, chat-box size, and page-name choices. Show **Take the tour** in Settings later. Include the first-open usage notice and tour choice on the finished build.

### 02 · Idea and design · 0:26–1:02

> Start a new plan and say what you want in your own words. We have twenty loaves. People pay when they pick up. What happens when the last loaf goes? That question gives us a second path on the chart. You can add a sketch or notes, speak, or type. The green dots show where you are. The guide takes you through what you need, what you already have, and how the pieces fit.

Create the plan, send the brief, and show the interview, an attachment, the waiting line, and the chart drawing itself. Show the proof for making two requests for the last loaf. Cut across the early guide steps. Pick up a stick-figure wait once that branch lands. Capture dictation with a disposable voice setup and use narration over the clip.

### 03 · Chart and steps · 1:02–1:44

> Tap a box to see what that step does. Open its details to see the checklist, the proof, and what comes in and goes out. Ask about that step, or go back to the whole chat. Split a big step into smaller ones. Tap an arrow to see what must reach the next step and what to do if it falls short. Drag things around, use the broom to space them out, or undo a change. You can read the same steps in a list.

Show a box's quick read and speaker, Details, checklist and status, owner and importance, proof, deeper explanation, and step chat title. Return to **Whole chat**. Enter a step's chart and return by the trail. Open an arrow and edit its words, purpose, passing check, and rework choice. Show the handoff questions and AI fill option. In quick cuts show add, move, edit, connect, remove, undo, redo, direction, zoom, fit, key, and tidy. Pick up pinning a tool, moving a group, and the deliberate delete, grapple, and place flicks on the finished build.

### 04 · Checks and planning settings · 1:44–2:22

> Keep loose ideas on the scratch pad. An expert can look at bread pickup, and Tyroflow can check the quotes it brings back. Choose a different AI to read your plan with fresh eyes. The first review spots two people trying to reserve the same loaf. The last one asks who can see the packing list. We fix both. Settings lets you choose who answers, what they can use, what to remember, and how much checking this plan needs.

Show an expert finding and the review that leads to the last-loaf rule. In Settings, show AI provider, model, address and key fields, skills and notes, and connected tools. Show guided planning, expert, documents, stricter source checks, short path, the six design checks, the four safety-net checks, and the small AI's suggestion. Show outside checker, why a different checker helps, expert source, notebook field, expert list, and memory. Capture the finished checker choices and notebook research and review flow after integration. Use fictional data or prepared findings throughout.

### 05 · Plans, devices, and reading controls · 2:22–2:59

> You can keep several plans. Make a copy to try a change, or look in History to see what changed and go back. You can start from writing or from a project folder. On a phone you see one panel at a time. In Settings you can change the voice, make the writing easier to read, and choose how to read a PDF. Other devices can join with an address and a passcode.

Show the scratch pad with a note, picture, and link. Show plan copy, rename, removal and restore, History comparison and rewind, and chart picture download. Show **Start from writing** and **Start from a folder** with the public demo notes. Pick up project progress with evidence if that design has shipped. Open the step on a phone-sized screen. Show the panel controls for opening, closing, moving, renaming, resizing, and limiting panels. In Settings show voice choices, speed, preview and server fields, motion, theme, text size, font, spacing and reset, PDF service and key field, plus the other-device address, new passcode control, and version. Show only a made-up address and passcode. Include the usage switch on the finished build.

### 06 · Plan and handoff · 2:59–3:56

> After we split the work into jobs, Tyroflow checks for loose ends. Here is the final review. We add the staff-only rule and check that the plan agrees with the chart. Open Plan to read it in order. You can also open the rules, what you want, the gaps you closed, how to build it, the wording check, the jobs, and the cross-check. Show details if you want the file names or need to edit a page. Highlight a line to ask about it. When the plan is ready, copy it or save it and give it to the agent that will build it. The agent gets the jobs, the checks, and what to do when something fails.

Show the independent review and the staff-only fix, then the green rail at **Ready to run**. Open the Plan panel, switch the shorter and fuller views, and open each of the seven page buttons. Open **Show details**, edit a page, and ask about a highlighted line. End on a handoff check and **Copy the plan** or **Save as a file**. Use the stronger of the two closing takes and hold on the exported plan.

## Rehearsal and capture

Build `app/` with `npm run build`. Use Python with Pillow, Playwright, and Playwright's Chromium installed. From the repo root, run a stills-only check into a fresh directory.

```sh
python docs/record_walkthrough.py --output ../walkthrough-check
```

The recorder starts the built Tyroflow helper on loopback, uses a new record and browser profile, and drives the real controls. Prepared replies stand in for external services. The check saves one or more stills per chapter and verifies that the bakery plan can be downloaded. Use `--port` to choose a free port from 4400 to 4409. Use `--chrome` if you want to run the rehearsal with installed Google Chrome.

After the owner approves the script and the finished screens pass rehearsal, add `--record` and give the recorder a new output directory. It captures `walkthrough.webm` and a chapter cue sheet for the voice edit. Use `--record --pickup 02` (or another chapter number) to start a headed take with a fresh demo. To hold on the waiting animation, send “Show the waiting animation.” Press Enter in the terminal to save the pickup. Cut the takes to the times above. [Playwright video capture](https://playwright.dev/python/docs/videos)

The automatic take covers the controls on the current base. Pick up the finished motion, flick, outside-check, notebook, project-reading, and usage screens on the integrated build. Use the on-screen labels on that build. Record the approved narration separately and cut the screen footage to it before making the downloadable file and YouTube copy.
