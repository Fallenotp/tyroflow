# Tyroflow: build plan

Status: transcript read 4 times, notes in NOTES.md. Core repos downloaded and read directly (not taken from Grok).
Nothing is built yet. One decision is needed before building (see section 3).

## 1. What I checked, repo by repo

Checked by downloading the repo and reading its own files:

| Repo | Real? | Licence | What it REALLY is | Grok was... |
|---|---|---|---|---|
| tt-a1i/archify | Yes, ~103k stars | Apache-2.0 | A skill for a coding agent. The agent writes a data file, Archify turns it into a finished web page you can click through. Node links to child diagram + Back control: confirmed. It says about itself: "not a general-purpose drawing editor". You cannot draw on it. | Right about drill-down, wrong that it can be the editable base |
| openflowkit/openflowkit | Yes, ~1k stars | MIT | A full web app with a canvas you draw on. An agent can draw on the same canvas live (29 tools, one undo step per change). Has a built-in AI chat (Claude / OpenAI / Gemini / local model, with your own key), comment threads, pages, share links, auto-layout, and it is already set up to be hosted on Cloudflare. | Right, but undersold it |
| backnotprop/plannotator | Yes, ~16.6k stars | Apache-2.0 / MIT | Highlight-and-send-back tool. Its highlighter is a separate package (@plannotator/web-highlighter). It also contains a chat layer that talks through Claude Code using your subscription. | Right |
| poteto/how | Yes, ~1k stars | MIT | Four prompt files. No code. It is a recipe for "explain like a senior engineer onboarding you". | Right |
| poteto/noodle | Yes, ~840 stars | MIT | Go program. Event log folder + a "brief builder" folder: confirmed present. | Right |
| a2ui-project/a2ui | Yes, ~19k stars | Apache-2.0 | Card/form renderer. Has a ready React version (@a2ui/react). | Right |
| JayPokale/Chisle | Yes, ~1.3k stars | MIT | A plugin for coding agents (Claude Code, Codex...). Not a library you can put inside a web page. Only helps when the brain behind the app is one of those agents. | Half right |
| bytedance/flowgram.ai | Yes, ~8.6k stars | MIT | A kit developers use to build workflow editors. | Right |
| pingdotgg/t3code, stablyai/orca | Yes | MIT | They "use your subscription" by driving the agent programs already signed in ON YOUR COMPUTER. There is no login token you paste into a website. | Wrong: there is no "auth module" to copy into a website |
| Egonex-AI/Understand-Anything, OpenWhispr/openwhispr | Yes | MIT | As described. | Right |
| bvaughn/react-resizable-panels | Yes, ~5.5k stars | MIT | Drag-to-resize panels with minimum sizes and collapse. This is the "shell" piece Grok said did not exist. | (not found by Grok) |

NOT yet checked (I have not confirmed these, do not treat as fact):
- Voice in the browser: a Parakeet build that runs in a web page, and Piper or another local voice. My GitHub search found nothing under the obvious names. Needs a proper search.
- Circuit (65 stars): could not find it. Reference only, so low priority.
- GitMemo: exists (65 stars) but it is a conversation-to-git sync tool, not a scratch pad.
- Telecorvus: private, this session cannot see it.
- Colour system research (B7 in the notes).

## 2. The main finding

Grok's plan said "Archify is the skeleton". After reading both repos, that does not hold:
Archify produces a finished page you look at. OpenFlowKit is the live canvas you draw on, talk to, and host.
Most of what was listed as "custom work" already exists inside OpenFlowKit.

| Wanted (note id) | Already in OpenFlowKit? |
|---|---|
| Draw own boxes and lines (B3) | Yes |
| AI builds nodes live as you talk (B5) | Yes |
| Chat panel with a model (C1) | Yes (opens with a shortcut; needs to become a fixed side panel) |
| Click a box, AI knows what you selected (C1) | Yes (agent can read "what you selected") |
| Roll back a bad change (M2) | Yes (every change is one undo step) |
| Sharing (G2) | Yes (share links) |
| Hosting on Cloudflare (A5) | Yes (config file already in the repo) |
| Use your Claude subscription on the Mac (G3) | Yes (connect Claude Code to the canvas) |
| Own API keys for website visitors (G4) | Yes |
| Boxes rearrange when squeezed (F5) | Partly (auto-layout exists; needs triggering on resize) |
| Drill into a node with breadcrumbs (B2) | Partly (has pages; link-and-back to be wired, Archify's pattern) |
| Clickable lines with a "handoff note" (B9) | Partly (lines are real objects; the note fields to be added) |
| Plain-English explanation on every node (A2, B11) | No - add poteto/how prompt + store text with the node |
| Three resizable panels + blank panels (F2-F6) | No - react-resizable-panels |
| Highlight text in chat/node to point (C1) | No - Plannotator highlighter package |
| Scratch pad (D1) | No - simplest piece; panel + "hold that idea" tool |
| Secretary recap so the model does not re-read (C2) | No - Noodle's pattern, rewritten small in TypeScript (Noodle is Go and built for coding agents; its code cannot be dropped in as-is) |
| Voice (E1) | No - not yet researched |
| Map key, colours, dotted human nodes, error badges (B4, B7, B8, B10) | No - styling rules on top |

## 3. Decision needed before building

Base = OpenFlowKit (fork it, add the missing rows above), with Archify's drill-down pattern copied in.
This changes what was said in the Grok conversation (Archify as the base), so it is your call, not mine.

## 4. Two things that cannot work the way the transcript says

1. Subscription on the public website. A visitor's browser cannot use their Claude/ChatGPT subscription directly. T3 Code and Orca do it by running on the person's own computer. So: Mac app = your subscriptions (works). Public site = visitors use their own API key, OR run a small helper on their computer. No third way exists in those repos.
2. Chisle only applies on the Mac route (where Claude Code is the brain). It does nothing for website visitors using API keys.

## 5. Build order (each step ends with a test + screenshot before the next starts)

0. Fork OpenFlowKit, run it untouched, run its own test suite. Proof: its tests pass, screenshot of the stock app.
1. Three-panel shell (chat / canvas / scratch pad + 2 blank panels), drag to resize, minimum width, collapse, left/right chat setting, phone/iPad/desktop layouts. Test: every divider and button, 3 screen sizes.
2. Chat panel fixed in the shell, using OpenFlowKit's existing model layer. Test: send a message, node appears.
3. Click-to-pointer: clicking a node or line, or highlighting text, tags the next chat message with that spot. Test: click, ask "what is this", answer is about that node.
4. Plain-English layer: how-style explanation saved with each node at creation; play button. Test: no file names or jargon in 10 sample nodes.
5. Lines: handoff-note fields, clickable, askable. Test: click each line type.
6. Drill-down: node -> child page, breadcrumb, back. Test: 2 levels down and back.
7. Secretary: action log file + recap builder; model gets node card + last few cards. Test: token count per message before vs after.
8. Scratch pad: "hold that idea" saves to pad; view/edit. Test: say it, see it.
9. Look: colour + icon rules, dotted human nodes, map key, error badges. Test: each state rendered once.
10. Voice (after research). Test: speak, node appears, reply is spoken.
11. Mac route: connect Claude Code so your subscription drives it. Cloudflare route: deploy the site.
12. Manual: every button and function listed, each one tested and ticked.

## 6. Honest time estimate

Not 30 minutes and not 2-3 hours. Steps 0-3 are a session. The whole list is several sessions, mostly because every step gets tested and screenshotted, which is what you asked for.

---
# Plan update (after talking it through) - this replaces sections 2, 3 and 5 above

## How the pieces fit (no repo is the base)
- Archify = the flowchart's whole setup and its look: the AI writes a small data file, the page builds from it, click into child diagrams with a trail back, overview/detail zoom. It is also a skill the user's own agent already knows how to use.
- FlowGram = mechanics only, none of its visual design:
  1. Talk or draw on the same chart: AI makes the first box as you explain, then the next, and offers options for the next step.
  2. Hand-drawn boxes and lines count: the AI sees them as part of the chart.
  3. Making flowcharts, workflows and pipelines as you work through it.
  Ours to add on top: plain-English layer over its engineering-flavoured suggestions.
  Checked: the hand-drawing package lifts out cleanly (running). Not yet checked: whether the talk-to-build code in their desktop app lifts out.
- poteto/how = the actual thing (most of it), altered to suit: plain-English explanations.
- Noodle = the secretary pattern (log + recap). Plannotator = highlight-to-point + the chat layer that drives the user's own agent. A2UI = cards in drop-downs and side panels. react-resizable-panels = the frame. Chisle = token trimming on the Mac route.
- Telecorvus = the user's own voice piece, not pushed yet. Leave a clearly marked slot for it.

## Entrance
Open the app, talk in the chat panel. The chat IS the user's own agent (Claude Code, Codex, Grok...), wrapped the way T3 and Orca do it, so every skill it has works (e.g. Grill Me). The agent writes boxes into the Archify data file as the conversation goes; the chart refreshes.

## Per box
- Drop-down windows inside each box (explanation, mechanics, steps...). Each drop-down can be talked to and has ONE small speaker icon to listen.
- Skills and tools can be pinned to a box ("this step uses X").
- Archify's box format rejects extra fields, so these live in our own record beside it, matched by box id.

## Per line
- Click a line and step deeper, like a box.
- Inside: what is handed over, the goal, the passing grade the work must meet before the next step may start, what happens on failure.
- Archify lines only carry a label and a style, so the contract lives in our record; stepping into a line is a missing piece to find.

## Exit
- Saving is continuous (the log). Reopen and carry on.
- A script (no AI) turns the chart into one plan file an agent can run: per step what to do, skills/tools, what it receives, what it hands on, passing grade, on-failure. Format still to be checked (plain written plan vs T3 workflow).

## App shape
- An app on the Mac, as small as possible. Phone and tablet apps connect over Tailscale and stay in sync the way T3 does. Moving between devices mid-work is a core requirement.
- Language for the small helper (Go vs Rust vs other): to be decided on what is lightest. Not yet checked.
- Safety measures: after a working model runs on the Mac.

## Design
DESIGN.md (16 rules from Impeccable, Taste, Unslop, Vercel guidelines). Apple-clean, few controls, simple first and depth on demand. Facebook design repo still to be identified.

## Build order now
1. DONE: sliding-panel frame, 27/27 checks on desktop / iPad / phone.
2. NOW: Archify look + Archify data file driving the chart; FlowGram visuals removed; squeeze-to-a-column when narrow.
3. Drop-downs in boxes + speaker icon.
4. Lines: click, step in, contract fields.
5. Drill into a box: child diagram + trail back.
6. Chat panel wired to the user's own agent (T3/Orca way) + Archify skill writing the data file.
7. Click / highlight to point.
8. Secretary log + recap; scratch pad.
9. Colours + icons, map key, dotted hand-made boxes, error badges.
10. Exit: plan file.
11. Voice slot (Telecorvus) ; Mac app packaging; phone/tablet sync over Tailscale.
12. Manual: every button listed and tested.

## Progress log
- Step 1 DONE: frame. 27/27 checks.
- Step 2 DONE: Archify data file (validated by Archify itself) drives the chart; positions come from Archify's own layout engine; Archify's colours; FlowGram supplies drag / draw / connect only; squeezes to one column when narrow and restores on widen. 23/23 checks.
  Known gaps in step 2: lane bands (Planning / Building) not drawn; chart sits tight to the panel edge when wide; grey scroll bars show; the + / fit control can overlap the last box on a phone; data file is synced by running a script, not live yet; a hand-added box is not written back to the record yet.

## Token research (read from the repos and Anthropic's docs, 2026-12-05)
What burns tokens (Anthropic docs): the model remembers nothing, so every message re-sends everything loaded: the agent's own instructions, tool list, CLAUDE.md, the list of skill descriptions, and the whole conversation so far. Repeated text is cached and re-read at a tenth of the price; the cache lasts about an hour on a subscription, five minutes on an API key.
Skills: only the descriptions load at start (and ride along on every message); the full skill loads when used. CLAUDE.md loads in full every session.
Switches that exist (seen in Plannotator's code that drives Claude Code, and in the Agent SDK docs): model; which settings folders load (user / project / none) which controls CLAUDE.md and skills; a named list of skills; tools on/off; resume or fork a session; do not save the session.
Chisle's own measurements: 39-49% fewer output tokens on Sonnet/Opus, 9% on Haiku (one competing ruleset made Haiku worse, 115%); command output cut to 28%; whole real tasks 61-88% of normal cost.
Noodle: the recap ("brief") is built by plain code from the log: backlog, what is active, recent history, recent events by sequence number. Its docs do not state token numbers (Grok's claim about that was not confirmed).

Design rule that follows:
- While you keep working (cache warm, session small): keep the same session. Cheapest.
- When you come back after an hour or more, or the session has grown large: start fresh with the packet. Resuming a big old session re-reads all of it at full price.
- Per project setting: which model; CLAUDE.md on/off; skills = none / only the ones ticked or pinned to a box / all.
- The switch between "carry on" and "start fresh" is made by code counting tokens, never by the AI.
Not yet checked: the same switches for Codex, Grok and other agents; real numbers on this app (needs the test run).
- Dark and light versions DONE: one small sun/moon switch in the bar. First open follows the device setting; after that the person's choice sticks on that device. Colours are Archify's own dark and light sets. 16/16 checks (all 66 checks across frame, chart, theme pass).

## Exit (decided 2026-12-05)
- Plan file format: Markdown (what Claude Code and Codex read natively). Written by a script from the record, no AI.
- Final read-through before handing off: the whole plan opens as one readable document, Plannotator-style (this is Plannotator's own job: read a plan, highlight any word / sentence / step, tag it with a question, send it back to the AI). It walks through each step in order. A switch lets the reader have it re-worded simpler, in plain English.
- Two outputs from the same record: (1) the plan the agent runs, (2) the read-through for the human. A change made in the read-through goes back into the record, so the chart, the plan and the read-through never disagree.

## Other decisions from the voice talk
- Each box and each line has its own stored chat; clicking brings it back up. One running session while working; fresh start with the packet after an hour away or when large; code decides.
- Filing: every message logged and tagged by code; the AI flags decisions in the reply it is already writing; a script files them on the card and updates the chart.
- Existing projects come in through Archify itself (it reads a repo or a plan). Plain-English layer (How) goes over its output; a no-AI mapper can do the first pass on big repos.
- Archify size rule: max 6 columns per diagram, no crowding. Big plans = overview + child diagrams. Hand-drawn boxes must be fitted to that before saving (not built).
- Two devices change the same thing: last change wins and is pushed to the other; the overwritten one stays in the log and can be brought back.
- "pstack": not in the account's plugin list or the directory under that name (nearest: vstack, superstack, Stackpilot). May be installed locally in Claude Code on the Mac. Whatever it is, any skill or plugin the agent has can be pinned to a box.
- Plan panel DONE (first of the blank panels is now "Plan"): the chart written out step by step, rewriting itself as the chart changes; a script writes the same thing as the Markdown plan file (app/data/plan.md). 13/13 checks; 79 checks pass in total. Not yet in it: highlight-to-ask (comes with the Plannotator piece), the simpler-wording switch, passing grades (shown as "not set yet").
- pstack = a plugin in Claude Code on the user's Mac (user confirmed). It becomes available when the app wraps Claude Code there.
- Plan panel REDONE after feedback: the first version was label-and-value rows per box, which is not how a plan reads. Looked at Plannotator's own demo plan (title, Context, Overview, a section per phase with written paragraphs and lists, a checklist). The plan is now one written document in that layout, the same text as the agent's plan file. 18/18 checks; 84 in total pass. Reader is a small Markdown renderer for now; Plannotator's reader replaces it when highlight-to-ask goes in.
- Batch DONE (33/33 checks; 117 in total pass):
  - Drop-down in every box: plain-English explanation, ONE small speaker button, pin skills/tools to the step.
  - Step into a line: handoff card with what is handed over, goal, passing grade, if-it-fails; its own speaker.
  - Pointing: click a box or a line and the chat panel shows what you are talking about; stays after reopening.
  - Scratch pad: hold, edit, remove ideas; each remembers what you were pointing at.
  - The secretary's log (Noodle pattern): one append-only log, one line per action; everything rebuilt by replay. Kept in the browser for now; moves to a file on disk with the Mac helper.
  - Plan picks up passing grades, goals and pinned skills; checklist counts graded handoffs.
  - Speaker uses the device's built-in voice as the stand-in for the Telecorvus slot.
  - MANUAL.md lists every control and whether it is tested.
  Known flaws: an open card near the bottom edge can run off the panel; "remove pinned item" and "if it fails in the plan" have no separate check; drop-downs are not yet A2UI cards.
- STILL TO DO: chat wired to the user's own agent on the Mac (T3/Orca way) with Archify skill writing the data file live; drill into a box (child diagram + trail back); highlight-to-ask (Plannotator reader); lane bands, map key, status colours research, error badges; hand-added boxes written back into the Archify file within its size rules; token test run; Mac app packaging; phone/tablet sync over Tailscale; Telecorvus voice; Facebook design repo; Codex/Grok switches.
- Chat piece, first version DONE (20/20 checks against a stand-in; 137 checks pass in total) and proven once for real on the Mac:
  - app/helper/server.mjs: a small helper with no packages that serves the app on the Mac and passes chat to the person's own Claude Code (the T3 / Orca way).
  - Chat panel: each box and line has its own chat; the AI is handed a packet built by code (full record of what is pointed at, short cards for the rest); same session while warm, fresh after an hour; model choice and "load my skills and notes file" switch behind one small button; token use shown under every answer.
  - Real run on the Mac (2026-12-06): answer came back correctly through the helper. MEASURED COST: about 209,000 tokens written to cache on the first message, with skills/settings off and tools off. Far too high. Cause not pinned yet; most likely the Mac's many connected tool servers and plugins still load. One attempt at a leaner start (adding the "only listed tool servers" switch) returned an error not yet read.
  - Mac setup: project lives at <the project folder on an external drive>. The app is built in the cloud workspace and only the built files go to the Mac, because installing build packages on external drive was extremely slow (that drive answers very slowly; the Mac is also set to skip build packages). Helper needs no packages. Archify is downloaded at refs/archify.
  - Not in yet: tools are off in chat, so the AI cannot yet write boxes onto the chart (Archify skill); answers arrive whole, not word by word.
- App named "Hold My Hand" (title, bar, files). The external drive folder is still called flowchart-app (renaming is a move; not done without a yes).
- TOKEN FIX (measured for real on the Mac, 2026-12-06): the 209,000-token startup was the Mac's connected tool servers loading on every start. Leaving them out by default brings a first message to about 3,650 tokens (about 98% less; about 0.06 cents instead of 21 cents at list price). A switch "Use my connected tools" turns them on when wanted.
- AI DRAWS ON THE CHART: done. The AI ends its reply with a hidden line listing the boxes and lines to add; code applies them, so nothing is written twice and the explanation is captured in the same reply. Proven with real Claude Code on the Mac (it added a "Put it online" step in plain English and asked one question). Boxes added by the AI or by hand are now saved and come back after reopening. 14/14 checks; 153 checks pass in total.
  Not done here: these additions live in our record and on the drawing surface; they are not yet written back into the Archify data file or laid out by Archify's own rules.
- STILL TO DO: drill into a box (child diagram + trail back); highlight-to-ask in the plan (Plannotator reader); bands, map key, status colour research, failure badges; Archify write-back; answers word by word; packaging as a Mac app (one icon to open, starts by itself); phone/tablet over Tailscale and sync; Telecorvus voice; A2UI cards in drop-downs; Codex/Grok switches; Facebook design repo.
- SYNC + TAILSCALE: done. The record is now one file on the Mac (app/data/record.ndjson), one line per action. Every device that opens the app reads the same file and picks up changes within about 3 seconds; last change wins; overwritten versions stay in the file. Tested with three devices at once (desk, tablet, phone sizes): 11/11 checks. 164 checks pass in total.
  The helper listens on the Mac itself and on the Mac's Tailscale address, so a phone or tablet on the same Tailscale network opens it at http://<your Tailscale address>:4317 (confirmed answering on that address from the Mac; not yet opened from an actual phone).
  No lock on that address yet: anyone on the user's Tailscale network could open it and send chat through the user's Claude Code. Safety measures were deferred until after a working model.
- ONE-CLICK ICON: "Hold My Hand.app" is in the external drive folder. Running its launcher directly works (starts the helper, opens the browser). Opening the icon itself did nothing in two tries; cause not found yet (likely macOS refusing an unsigned app on an external drive). Not auto-starting after a restart either.
- A small temporary file was written to the Mac's /tmp (hmh-launch.txt) while testing the launcher.
- App renamed to Tyroflow (2026-12-05): "Hold My Hand" was read as romantic. Title, bar, helper and files changed. The external drive folder (flowchart-app) and the icon file (Hold My Hand.app) keep their old names until a rename is approved.
- Renamed on external drive (approved): folder is now <the project folder on an external drive>, icon is Tyroflow.app. Old build packages and install logs deleted (approved).
- ICON CAUSE FOUND: macOS lets Tyroflow.app read the external drive drive but refuses to let it write there ("operation not permitted" on the first file it writes). The app must write its record to that drive, so the icon cannot start it until macOS is told to allow Tyroflow to use removable drives. Until then the helper is started by hand and stops when the Mac restarts.
- LIVE VERSION INSIDE CLAUDE (2026-12-06): Tyroflow is published as a Claude artifact, private to the owner: https://claude.ai/artifact/4r2bSHQqfLVJ9cEMHmvmhD
  In that version: Claude itself answers the chat (the person's own plan, no Claude Code, no helper); the record is kept in Claude's store, private per person and the same on every device signed in to Claude; the speaker uses Claude's voice; a mic button dictates where offered; answers appear as they are written; an "Install as app" button shows in the Claude desktop app (Mac / Windows).
  Tested against a stand-in for Claude's page extras (20/20 checks; 184 checks pass in total). NOT yet opened inside real Claude by me.
  Differences from the Mac-helper version: uses Claude only (not Codex, Grok or Claude Code skills such as Grill Me or pstack); no token counts shown; the two records (external drive file vs Claude's store) are separate.
- The same build still runs from the Mac helper on external drive (Claude Code, skills, token counts, Tailscale).
- BUTTON PASS after first real use on a phone (2026-12-06), 22 new checks, 206 in total pass:
  added: X to close a drop-down; only one drop-down open at a time; Remove this step; Remove this line; Undo (corner); on a phone, tapping a box opens its details as a bottom sheet and the chart fills the width and scrolls instead of shrinking; true-black dark theme with dimmed whites (Apple system colours); model list now names the linked Claude models (Fable 5.2, Opus 5.5, Sonnet 5.5, Haiku 5.5) and shows which one answered.
  Still missing buttons: rename / edit a box's text; redo; start a new chart or clear everything; save the plan as a file from inside the app; a way to connect two boxes by tapping (dragging between dots is hard on a phone); switch between several projects.

- 2026-12-06: DONE AND TESTED (27 new checks, 233 in all): change a box's name and words; redo; plans (new blank plan = start over, open, rename, remove - removed plans stay in the record); copy the plan / save it as a file; join two boxes by choosing from a list; any model that speaks the common chat format (local such as Ollama or LM Studio, or online) can answer instead of Claude Code - set its address, model name and key in the chat settings (helper version only; the version inside Claude cannot reach a local model); passcode lock: the helper makes its own passcode on first run, this computer never needs it, every other device must enter it once.
- Nothing personal is in the code: the Tailscale address is looked up when the app starts, the passcode and record are made on each person's own machine, and .gitignore keeps the record, passcode and private notes out of any repo.
- 2026-12-06 (later): DONE AND TESTED (25 more checks, 258 in all): drilling into a box (a chart inside a box, trail back out, mark on the box); highlight-to-ask in the plan; every chart change written back to an Archify file per plan (data/plans/<plan>.workflow.json) and checked by Archify's own validator; map key; bands; plain-English failure badge and "no passing grade" mark. Published to the Claude artifact and deployed to the Mac helper.
- Not done: start a plan from an existing folder/repo or from pasted writing; duplicate / restore a removed plan; the plan's simplify switch; Plannotator's own highlighter library (highlight-to-ask uses the browser's built-in text selection); handoff goals and grades are kept in the record, not in the Archify file (its format allows no extra fields); Mac icon still blocked by macOS from writing to the external drive.
- 2026-12-05/06: FOUND AND FIXED a bug present since the first build: the chart re-fitted itself after every pan or zoom, so pinch, trackpad slide and zoom never stayed. Added and tested (37 new checks, 295 in all): finger/pen drag of boxes, hold-then-drag pick box (touch) and drag pick box (mouse) with group move, remembered positions (kept apart for wide chart and single column), hand-drawn lines remembered, line words editable, handoff card rewritten in beginner words with choices, "Ask the AI to fill these in" (new set_handoff instruction), 100% button.
- Touch was tested with simulated fingers in a test browser, not on a real iPad or with a real Apple Pencil.

- 2026-12-05 (night): direction switch (auto / top to bottom / left to right) with automatic re-arranging; friendly redesign (see DESIGN.md rules 17-25); audit of every control (AUDIT.md, 75/75) with a photo of each. Bugs the audit found and fixed: a crash when a line was removed while its card code ran (hook order), lines blocking clicks on the words of lines under them, backward lines cutting through boxes, drop-downs running off the screen, the first fit leaving the chart off-centre. A claim made earlier was wrong and is corrected: dragging the arrow end of a line does NOT move it; lines are moved with "Goes from / Goes to" in the handoff card. 312 checks pass.
- 2026-12-06: panel names editable (synced), sliding highlight on the panel in use, pencil on every box, spare panel is a writable page, empty charts explain themselves, corner controls wrap inside narrow panels, narrow windows show icons for panels not in use. Home-screen app files added (manifest, icons, full-screen tags). 333 checks pass. "Flowchart disappears with three panels": in the owner's screenshot the chart was the empty chart inside "Build a step"; it now says so. In a window too narrow for three panels the frame still closes one panel (by design: minimum width, then closes).
- 2026-12-06: the AI can write on, add to and rename the spare page (write_page instruction); it is told what the page says. 341 checks pass.
- 2026-12-06 (later): reading cards split from edit cards for steps and handoffs; "how" skill (poteto/how, MIT) bundled whole in src/how.js and sent with every "explain this step" request, with a note that adapts it to plans and beginners; explain instruction writes about / how / watch / short onto the step. Cards close on outside tap, Escape, or a zoom change over 20%. Two-finger slide added (the library only pinched). Trackpad pinch that arrives as a Safari "gesture" now zooms the chart and the page is stopped from zooming (cannot be confirmed without a real iPad). Finger dragging of boxes rewritten on pointer events, moves a picked group together. 365 checks, audit 82/82.
- 2026-12-06 (tablet round): owner tested on a real iPad. Fixed or changed: browser's own drag switched off for finger and pen (likely why boxes would not move on the iPad; cannot be reproduced in the test browser); tap on empty chart lets go of pointer, picked boxes and cards; cards no longer close when the chart is slid, only on a tap outside; edit cards never close on zoom and keep typed text; chart does not re-fit while a card is open; pick box can pick one box; lines can no longer be pulled off boxes by a stray drag (canResetLine off); line colours with a picker (line_kind instruction, replayed); "Gets something" wording replaced; panels re-ordered by dragging names (move-chat button removed); opening a panel applies sizes before paint; Ask button sits under the highlighted words. 384 checks, audit 82/82.
- 2026-12-06 (evening): spare panel is now the Details panel for the tapped step, with a long 'detail' field the AI (how skill) or the person fills in; speaker reads long text in pieces; zoom control is minus / % / plus; box button is a question mark; Escape closes a card even while typing. 403 checks, audit 91/91.
- 2026-12-06: slide-out step list (ordered by the lines, tap = point + centre + same explanation as the box, Open its details, Edit, speaker). 419 checks.
- 2026-12-06 (night): decision box (diamond; AI can add with shape decision), step status with tick/ring, checklist per step (AI op checklist), history list with go-back for chart changes, save chart as PNG (html-to-image), step list shows branches (3a/3b), unconnected boxes last, re-centres the chart on close. Checklists and status are not yet in the written plan. 439 checks, audit 106/106.


## Status after the finishing round (2026-12-06)

DONE and tested (test_finish.py 44 checks, audit 132 controls):
- One-step start files for Mac, Windows and Linux (app/helper/start.mjs): first-run build, Tailscale private address through the person's own Tailscale, prints address and passcode, opens the app. Nothing personal in the code.
- Passcode: 12 characters in three groups for new installs, resettable from the computer only, guess limit (8 wrong, five-minute wait).
- Update notice: app/version.json holds the version and the repo ("owner/name"). Until "repo" is filled in, no check is made.
- Plans: copy (with inner charts), bring back removed plans, start from writing, start from a folder.
- History: go back covers everything except the chat; can be undone.
- Written plan: statuses and checklists; short version switch.
- Saved picture trimmed to the chart. Scratch pad pictures and links. Removed handoff questions can be brought back.
- Pictures in the chat; handoff questions can be changed; saving files inside Claude.

STILL OPEN:
- Set "repo" in app/version.json once the GitHub repo exists (turns the update check on).
- Telecorvus voice: the slot is app/src/speak.tsx (one function reads text aloud). It uses the device's or Claude's voice until Telecorvus is pushed.
- Real-device confirmation on iPad and iPhone (touch drag, trackpad pinch, home-screen install).
- Android and Windows start files are written but only the Linux/Mac path was run in tests.
