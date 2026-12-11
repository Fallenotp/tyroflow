# Tyroflow: every control, what it does, and whether it is tested

117 automatic checks pass (frame 27, chart 23, dark/light 16, plan 18, details 33). Each row below is covered by at least one check.

## Top bar (bottom bar on a phone)
| Control | What it does | Tested |
|---|---|---|
| Chat | Shows or hides the chat panel (phone: switches to it) | yes |
| Flowchart | Shows or hides the chart | yes |
| Scratch pad | Shows or hides the scratch pad | yes |
| Plan | Shows or hides the written plan | yes |
| Panel | Shows or hides the spare empty panel (reserved) | yes |
| Move chat to the right / left | Puts the chat on the other side (not on phone) | yes |
| Sun / moon | Switches dark and light; remembered on this device | yes |
| Bars between panels | Drag to resize; stops at a minimum; drag past it to close | yes |
The last open panel cannot be closed.

## Chart
| Control | What it does | Tested |
|---|---|---|
| Click a box | Points the chat at that step; outlines it | yes |
| Drag a box | Moves it; position kept when panels are resized | yes |
| Small arrow on a box | Opens / closes the box's drop-down | yes |
| Click the words on a line | Points the chat at that handoff and opens its card | yes |
| + (corner) | Adds your own box (dotted) | yes |
| Frame icon (corner) | Shows the whole chart | yes |
Squeezing the chart panel re-arranges the boxes into one column; widening puts them back.

## Box drop-down
| Control | What it does | Tested |
|---|---|---|
| Speaker | Reads the box's name and explanation aloud; press again to stop | yes |
| "Name a skill or tool" + Enter | Pins a skill or tool to the step; shows in the plan as "Uses" | yes |
| x on a pinned item | Removes it | built, not separately tested |

## Line (handoff) card
| Control | What it does | Tested |
|---|---|---|
| What gets handed over | Shown, not editable here (it is the words on the line) | yes |
| Goal of this handoff | Saved when you leave the field or press Enter; appears in the plan | yes |
| Passing grade | Saved the same way; appears in the plan and the checklist; the line is marked as graded | yes |
| If it fails | Saved the same way; appears in the plan | field tested, plan wording not separately |
| Speaker | Reads the handoff aloud, including the passing grade | yes |
| x | Closes the card | yes |

## Chat panel
| Control | What it does | Tested |
|---|---|---|
| "Talking about..." strip | Shows what you are pointing at | yes |
| x on the strip | Stops pointing (back to the whole plan) | yes |
| Message box | Disabled until the chat is connected on the Mac | n/a |

## Scratch pad
| Control | What it does | Tested |
|---|---|---|
| "Hold an idea" + Enter | Saves an idea, with what you were pointing at | yes |
| Idea text | Editable; saved when you click away | yes |
| x on an idea | Removes it | yes |

## Plan panel
Reads only. Rewrites itself when the chart, a handoff card or a pinned skill changes. Tested.

## Saving
Every action is one line in a single log. Closing and reopening rebuilds everything from it. Tested (held idea, pointer and passing grade all survive a reopen).


## Added 2026-12-06 (all tested)

| Control | Where | What it does |
|---|---|---|
| Plans button (shows the open plan's name) | left of the top bar | Opens the list of your plans |
| A plan's name in the list | Plans list | Opens that plan; its chart, chats and notes come back as you left them |
| Pencil | Plans list | Rename that plan |
| Bin | Plans list | Remove that plan (hidden, still in the record) |
| Name a new plan + New plan | Plans list | Starts a blank plan. This is also "start over" |
| Redo (arrow next to Undo) | chart corner | Puts back the last thing Undo took away |
| Name / One short line / What this is | a box's drop-down | Change the box's words |
| Connect this step to | a box's drop-down | Draws a line from this box to the one you pick, no dragging |
| Copy the plan | top of the Plan panel | Copies the whole written plan |
| Save as a file | top of the Plan panel (not inside Claude) | Saves the plan as plan.md |
| Who answers | chat settings (helper version) | Claude Code on this computer, or another model |
| Its address / Model name / Key | chat settings, when "Another model" is chosen | Point the chat at any model that speaks the common chat format, such as a local one |
| Passcode for your other devices | chat settings, on the computer running the helper | The code to type on a phone or tablet the first time |
| Passcode box + Unlock | chat panel on another device | Lets that device in |
| "i" button | chart corner | Opens the key: what every mark on the chart means, and whether the chart file was saved |
| Break this into its own steps / Open the steps inside | a box's drop-down | Opens a chart that lives inside that box |
| Trail (top left of the chart) | shown when you are inside a box | Click a name to go back out |
| Small stacked mark on a box | on the box | This box has steps inside |
| Amber dot on a line's words | on the line | That handoff has no passing grade yet |
| "goes back if it fails" | under a red line's words | Where the work returns to when a check fails |
| Dashed bands with a name | behind groups of boxes | Steps that belong to the same part of the plan |
| Ask about the highlighted words | bottom of the Plan panel, after you highlight text | Opens the chat pointed at those words, with their own stored chat |

## Moving around and arranging (added 2026-12-05, all tested on desktop, tablet and phone sizes)

| What you do | What happens |
|---|---|
| Slide two fingers on a trackpad | The chart moves that way (left, right, up, down) |
| Pinch on a trackpad, or pinch with two fingers on a tablet or phone | Zooms in or out, and stays there |
| One finger on empty space (tablet, phone) | Slides the chart |
| The "%" button in the corner | Back to regular size (100%) |
| The square-corners button | Shows the whole chart |
| Drag a box (mouse, finger or pen) | Moves the box. Where you put it is remembered |
| Flick outward from a box's border beside a connector dot | An arrow reaches the nearest visible step in that direction. If it misses, it falls away. Drag slowly to move the box instead |
| Flick the middle of a new step the first time you move it | The step lands a little past where you let go. It bounces into place, or glides if **Playful motion** is off |
| Flick a step off the chart with a long, fast swipe | The step and its lines disappear once the whole box leaves the chart. **Undo** brings them back |
| Mouse: drag on empty space. Finger or pen: hold still on empty space until a small ring shows, then drag | Draws a pick box. Every step inside is picked |
| Drag any picked box, or the frame around them | They all move together |
| "Let go" in the note at the top, or tap empty space | Drops the pick |
| Hover a box (or pick it) and drag from one of its dots to another box | Draws a line with an arrow. It is remembered |
| Drag the arrow end of a line to another box | Moves the line there |
| "add words" on a new line | Opens its handoff card so you can say what is passed along |
| Handoff card: What is passed along | The words on the line. You can change them |
| Handoff card: What it is for / How to tell it is good enough | Go into the written plan for whoever runs it |
| Handoff card: If it is not good enough | Pick one. "Go back and do it again" also draws the red line back on the chart |
| Handoff card: Ask the AI to fill these in | The chat opens on that handoff and the AI fills the card in |

| Direction button (arrow in the chart corner) | chart corner | Switches the chart: automatic, top to bottom, left to right. The chart re-arranges itself |
| Goes from / Goes to | handoff card | Moves the line to a different box. Its words and handoff are kept |
| Move chat (small panel icon, top right) | top bar | Puts the chat on the other side |

Every control was pressed once by the audit on 2026-12-05 (docs/audit/AUDIT.md); photos are in docs/audit/photos/.
| A panel's name in the top switch: double-click (mouse) or press and hold (touch) | top bar | Rename that panel. The name follows you to your other devices |
| The sliding highlight in the top switch | top bar | Shows which panel you are on (the last one you opened or touched) |
| Pencil on a box | top right of every box | Rename the box right there |
| The spare panel ("Panel", or whatever you rename it) | panel | A blank page to write on; kept with the plan |
| "Back to ..." button on an empty chart | chart | Leaves an empty chart inside a box and returns to the plan |

## Reading and editing are separate (2026-12-06, all tested)

| What you do | What happens |
|---|---|
| Arrow on a box | Opens the reading card: what the step does, how it works, what to watch for, what it gets and gives, what it uses. Nothing to type in |
| Speaker on the reading card | Reads that whole card out loud |
| Ask the AI to explain it | The AI writes the explanation onto the step, using the whole "how" skill, in plain English |
| Double-click a box (mouse), tap it twice or press and hold (finger, pen), the pencil, or Edit on the reading card | Opens the edit card: name, small line under the name, the explanation, skills and tools, connect, steps inside, remove |
| Click the words on a line | Opens the handoff to read |
| Double-click the words, press and hold them, or Edit | Opens the handoff edit card |
| Click or tap anywhere outside a card, press Escape, or zoom the chart a good way | Closes the card |
| Two fingers moving together (tablet, phone) | Slides the chart, also while pinching |
| Pinch on a trackpad (iPad, Safari) | Zooms the chart, not the page |
| Finger or pen on a box, then move | Drags the box; if it is one of a picked group, the whole group |
| Drag a panel's name in the top switch | top bar | Moves that panel left or right. The order is remembered on that device. (Replaces the old "move chat" button) |
| Kind of line (its colour) | handoff edit card | Normal grey, red "goes back if it fails", amber "only sometimes", blue "in the background", green "sends an answer back" |
| Tap or click empty chart | chart | Closes any card, lets go of picked boxes, and stops pointing the chat at a step |
| Tap between picked boxes (on their frame) or on one box | chart | Lets go of the picked group |
| Highlight words in the Plan | Plan panel | "Ask about the highlighted words" appears right under them |
| Details tab (the old spare panel) | top bar | Shows everything about the step you last tapped: what it does, how it works, what to watch for, the long write-up, what comes in and goes out, what it uses |
| In detail box | Details panel | The long write-up of the step. Type your own, or let the AI write it |
| Ask the AI to write it up in detail | Details panel | The AI writes the long version onto the step, using the whole how skill |
| Speaker | Details panel | Reads all of it out loud, in pieces so long write-ups are not cut off |
| Blank page / Back to the details | Details panel | Switches between the step and the free page |
| Minus, %, plus | chart corner | Zoom out, back to 100%, zoom in |
| Question mark on a box | bottom right of every box | Opens the short explanation card (it used to be a down arrow) |
| Square with a plus | chart corner | Adds your own box (it used to be a plain plus) |
| List button (bottom left of the chart) | chart | Slides out the list of steps, in order |
| A step in the list | step list | Points the chat at that step, slides the chart to it, and opens the same explanation its box gives |
| Speaker in an open step | step list | Reads that explanation out loud |
| Open its details | step list | Opens the Details panel for that step |
| Edit | step list | Opens that step's edit card and tucks the list away |
| X | step list | Tucks the list away |
| Shape (in the edit card) | edit card | "A step" or "A yes-or-no question". A question is drawn as a diamond |
| How far along (edit card) / Not started, In progress, Done (Details) | edit card, Details panel | Marks the step. In progress shows a ring on the box, Done shows a green tick |
| Checklist | Details panel | Things that have to be done in this step. Add, tick off, remove. The AI can write it too |
| "1 of 8 done" | top of the step list | How many steps are marked done |
| "The plan splits here" and 3a, 3b | step list | Steps on the same level are branches |
| "Not connected to anything yet" | bottom of the step list | Boxes with no lines |
| History | Plans list | Everything that has happened in this plan, newest first, in plain words |
| Go back to before this | History | Takes the chart back to just before that change. Redo brings it forward again |
| Save the chart as a picture | Plans list | Downloads a PNG of the chart |

## Pictures in the chat

- Tap the picture button left of the text box (or paste a picture). A small copy appears above the text box. Tap the x on it to take it off.
- Send with or without words. The AI looks at the picture and answers.
- Big pictures are shrunk before sending. Only a small copy is kept in your record; the full picture is not stored.
- With Claude Code on your computer, the picture is put in a file just long enough for the AI to read it, then removed.

## Files in the chat

- The same button takes a PDF or a text file (notes, an outline, a spreadsheet saved as CSV, code).
- The file's name appears above the text box with its size. Tap the x to take it off.
- Only the words are sent, and only the first 20,000 characters of a long file. The chip tells you when a file is cut.
- A scanned PDF has no words in it. Attach the page as a picture, or turn on the setting below.

**Turn PDFs into Markdown before the AI reads them** (chat settings, off to start with)

- Turned off, Tyroflow reads the words of a PDF itself, on your device. Nothing is sent out. Tables come through as loose words and scanned pages cannot be read.
- Turned on, each PDF you attach is sent to a conversion service, which sends back Markdown: headings and tables kept, scanned pages read. The chip says who converted it.
- Datalab is the most accurate one found: on olmOCR-Bench, an independent test, Datalab reports its model scores about 86 out of 100.
- Pick the service (Datalab or Mistral OCR) and paste your own key for it. You get the key from that service; both charge by the page past any free allowance they give.
- If the service refuses the key or does not answer, Tyroflow reads the words itself and tells you.
- The setting only appears when Tyroflow runs from your computer, not inside the Claude app.
- The file itself is not kept. Your record holds its name and size.
- Inside the Claude app the AI sees a file only in the message you send it with. Ask what you need in that message.

## The questions on a handoff

Every line has "What is passed along" plus a set of questions. Out of the box: what it is for, how to tell it is good enough, and what happens if it is not.

- Open a line's edit card (double tap or hold), then "Change the questions on every handoff".
- Reword any question, give it an example answer, hide a built-in one with the eye, remove one of your own with the x, or add your own.
- The questions are the same on every handoff in all your plans. Answers already written are kept if you hide or remove a question.
- "Ask the AI to fill it in" now also names what is passed along and answers your own questions.

## Saving inside the Claude app

"Save as a file" (the plan) and "Save the chart as a picture" now work inside Claude too: Claude shows its own save sheet.

## Starting Tyroflow (for anyone who downloads it)

Double-click "Start Tyroflow" for your computer (Mac: .command, Windows: .bat, Linux: start-tyroflow.sh). It gets itself ready the first time, turns on a private address for your phone and tablet if Tailscale is on the computer, prints the address, and opens the app. Find the passcode in Chat settings under Other devices on that computer.

## Passcode and address

- Chat settings (the sliders button) show the address for your phone or tablet, the passcode, and the version.
- "Make a new passcode" (tap twice) replaces it. Other devices must type the new one. Only the computer itself can do this.
- New passcodes are three groups of four. Dashes and capitals do not matter when typing.
- After 8 wrong passcodes a device waits five minutes.

## Update notice

When a newer version is out, a strip appears above the chat. Tap x to hide it for that version.

## Plans: copies, bringing back, starting points

In the Plans list:

- The copy button makes a copy of a plan with everything in it, including charts inside steps. The copy then goes its own way.
- A removed plan goes to "Removed plans". "Bring back" restores it.
- "Start from writing": paste notes or an outline; your AI draws the chart.
- "Start from a folder" (when opened from your computer): pick a folder; your AI charts what is in it from the file names and its read-me.

## History: going back

"Go back to before this" takes the whole plan back to that point: the chart, write-ups, handoffs, checklists and notes. The chat stays. "Bring it all back" undoes the going-back. Nothing is erased.

Each change to the chart has a small picture of the chart as it was just before. Press the picture to see then and now side by side, with a line saying which steps were added, removed, renamed or moved. **Go back to how it was then** does the same as the button in the list.

## The written plan

- Each step's status and checklist are now in the plan.
- "Full version / Short version" switches between everything and just the steps with what each one does.

## Saved picture

"Save the chart as a picture" now trims the empty space around the chart.

## Scratch pad

- The picture button keeps a picture (camera, photos or a file). You can also paste one.
- A web address typed on its own is kept as a link you can tap.

## Handoff questions

A question you removed is listed under "Removed" in the question list. Tap its name to bring it back with its answers.

## Going deeper

Any step can hold its own board of steps, and any step in there can hold another, as deep as you need.

- **Open a step's edit card** and choose **Break this into its own steps**. An empty board opens for that step.
- **The trail** at the top shows where you are (plan › step › step). Tap any name in it to jump back to that level.
- A step with a board inside shows a small mark. Its card then says **Open the steps inside**.

## Who and how important

In the Details panel, under the status buttons, each step can carry two optional facts:

- **Who is doing it**: a person, or an AI
- **How important** (low, normal, high)

Leave them empty and nothing changes. Fill either in and the written plan adds one line for that step. Your AI sees who owns a step. There are no dates: a plan cannot promise when an AI will finish.

## Talking with the chat closed

| Control | Where | What it does |
|---|---|---|
| Microphone in the chat | chat panel | Listens, and puts what you said in the message box so you can fix it before sending |
| Round voice button | bottom left of the page, whenever the chat panel is closed (on a phone, whenever you are on another page) | Slides out of the chat panel when it closes and back in when it opens. Press it and speak: what you say is sent to your AI straight away |
| Bubble beside the voice button | bottom left | Shows "Listening…", then "Thinking…", then the AI's reply for a few seconds. The reply is also read aloud. The whole exchange is kept in the chat |

The voice button needs a microphone the app can use. Inside the Claude app there is one. In a browser it uses the browser's own speech recognition, which Safari and Chrome have and Firefox does not; with none, the button is not shown. The chart's step-list button moves over to make room.

## Text boxes that open and close

The "In detail" box in the Details panel and the two long boxes in the step editor show four lines. While you type, the box grows so every line stays in view. When you leave it, it closes back to four lines, and text longer than that gets **Show more ▾**, which opens the whole thing; **Show less ▴** closes it.

## Voice

Tyroflow talks and listens through whichever of these it finds first:

1. Claude's own voice and dictation, when Tyroflow is opened inside Claude.
2. A voice server the helper knows about. No time limit on listening or on reading aloud.
3. The browser's own voice and speech recognition. Free and already there, but it stops listening when you pause.

**The voice server that comes with Tyroflow** runs on a Mac with an Apple chip. Run `voice/setup-voice.sh` once (it needs [uv](https://docs.astral.sh/uv/)); after that the voice starts whenever Tyroflow starts. Everything it downloads stays inside the `voice` folder, about 6 GB with both voices. The first start loads the models and can take several minutes; until it is ready the device's own voice is used.

| Part | What it uses | Measured on an M4 Mac with 32 GB |
|---|---|---|
| Listening | Parakeet TDT 0.6B v3 | 3 minutes of speech written down in under 3 seconds |
| Speaking, natural | Qwen3-TTS 1.7B (nine voices) | makes speech 1.7 times faster than it plays |
| Speaking, fast | Kokoro 82M (seven voices listed, more in the model) | makes speech about 6 times faster than it plays |

All three run through [mlx-audio](https://github.com/Blaizzy/mlx-audio). On any other computer, point Tyroflow at a speech server of your own: any server that answers `POST /v1/audio/speech` and `POST /v1/audio/transcriptions` works.

| Control | Where | What it does |
|---|---|---|
| Voice line | chat settings | Says whether a voice server is connected and what it speaks and listens with |
| Which kind of voice | chat settings | Natural or fast |
| Which voice | chat settings | The voices that kind offers |
| How fast it talks | chat settings | Slower, normal, faster, fastest |
| Hear it | chat settings | Reads a sentence in the chosen voice |
| Use a different voice server | chat settings | Its address, the model that speaks, the voice name, the model that listens, and a key if it needs one. Applies to every device that opens this Tyroflow |

Listening through the voice server: press the microphone, talk for as long as you like, press it again. Nothing is cut off at a pause. A long reply is read in pieces that follow one another without a gap; pressing the speaker again stops it.

Settings for whoever starts the helper: `VOICE_URL`, `VOICE_SAY_MODEL`, `VOICE_NAME`, `VOICE_NAMES`, `VOICE_HEAR_MODEL`, `VOICE_KEY`, `VOICE_SPEED`, `VOICE_HOME`, `VOICE_PORT`.

## Pressing steps and arrows

| Press | What happens |
|---|---|
| A step (computer or tablet) | The screen becomes the flowchart and that step's panel, side by side. The chart keeps its size and slides so the step is in view. The panels that were open are put aside |
| The X on the step panel, or "Details" in the bar | The panels that were open come back |
| A step (phone) | Its card slides up |
| The ? on a step | The quick drop-down card, as before |
| A step, twice (or the pencil) | Edit it |
| An arrow, or its words | The handoff card |
| The keyboard button beside the voice button | Opens the chat beside whatever is on screen |

## Tidy up

The broom button in the corner of the chart puts every step back at an even distance, in order, following the arrows. Left to right it makes one row, with branches side by side; top to bottom, and on a phone, one column. Arrows are re-attached to the sides that face each other. Undo puts everything back where it was.

## Planning progress

A thin rail down the far left of the screen has one marker for each planning step this plan goes through (nineteen on the full path, fewer on the short one). It fills with green from the bottom up as you go.

| Control | What it does |
|---|---|
| A marker (point at it, or tap it) | Shows that step's name for a moment. It does not jump there: the AI leads you through the steps in order |
| Suggested extra check card (top of the chart) | Yes switches the check on. Not now leaves it off |

Each message tells the AI only the step you are on, in a line or two, and how to mark it done. The AI moves the rail on when a step is finished. In the last two steps the AI itself checks that every step is connected, that no loose ideas are left on the scratch pad, and that every handoff has a passing grade, and fixes or asks about whatever fails.

## Settings

The sliders button in the chat opens Settings as its own page, with the sections listed down the side (across the top on a phone). Every group sits in its own box.

| Section | What is in it |
|---|---|
| Your AI | Who answers, the model (shown by name once it has answered), whether to load your skills and connected tools |
| Planning | Guide me through planning; Call an expert; Stricter checks on research; Short path for this plan; the six extra looks at the design; the four safety-net checks; a button to let the small AI suggest which this plan needs |
| Voice | See Voice |
| Look and text | Theme (device, light, dark); text size; font; line spacing; reset text settings |
| Files | Turning PDFs into Markdown |
| Other devices | The address and passcode for your phone or tablet, and the version |

**Call an expert** is off to start, and switching it on is your choice alone. When it is on, a separate AI agent is called in at the two steps where depth pays most: finding what already exists, and drawing the design. It is given the brief of a top professional in the project's field (the file `app/src/expert.js`), researches that field, and works in the background while you carry on. Only its findings come back: what a professional would do that the plan does not ask for, the rawest material they would start from, the methods and tools they would use, and what would show the result is right. Same goal and scope: deeper, not bigger. The four questions follow a prompt published by Felix Rieseberg.

The findings go on the scratch pad under "Expert findings", and the chat gets one line saying they are there. The planning AI is given them for the rest of the Find and Design steps. Each call costs about one long AI reply.

**Research proof.** Every statement the expert takes from an outside source carries a number, and each number is a source listed under the findings as a link you can open. With **Stricter checks on research** on (the default, and recommended), your computer opens every address the expert cited and looks for the words it quoted on that page:

| Mark | Meaning |
|---|---|
| Green tick: opens, and the quoted words are on the page | The source is real and says what was claimed |
| Amber: opens, but the quoted words were not found | The page is real; the quote may be reworded or invented |
| Red: did not open | The address is dead or made up. The planning AI is told not to rely on it |
| "points to source [n], which the expert never listed" | A statement with no source behind it. Treat it as unproven |

With the switch off, nothing is opened and you are relying on the AI being truthful about where its findings came from. The check never opens addresses on your own computer or home network. The expert can search the web when your AI is Claude Code; with another model, or inside the Claude app, it works from what it already knows and says so, and inside the Claude app the links are listed but not checked.

Text size, font and line spacing change the chat, the step panel, the written plan and the scratch pad. The chart keeps its own zoom. Theme and text settings are kept on the device they were set on.

## The message box

The box takes the full width it has and grows as you type, up to six lines. Enter sends; Shift and Enter starts a new line. The plus button adds a picture, a PDF or a text file. In a narrow panel the buttons slide to their own row under the box, and slide back beside it when the panel widens.

## Saying it instead of typing

| Control | Where | What it does |
|---|---|---|
| Small microphone beside "In detail" | step panel | Press, say it, press again. What you said is added to the step's details |
| Small microphone on the blank page | Details panel with no step chosen | The same, for the blank page |

There is one microphone for the whole app. Whichever box you pressed the microphone on gets the words; the chat does not.

A turn that was spoken gets a spoken answer. With the chat out of sight, "Ask the AI to write it up in detail", "Explain this step" and "Ask the AI to fill these in" send the request without opening the chat, and the answer is read aloud and shown beside the voice button. With the chat open, a message you dictated is answered aloud as well as in writing; a message you typed is answered in writing only.

## How many panels at once

Next to the panel buttons at the top is a small button with a number. It is the most panels the screen will show side by side, from 1 to 4. Press it to change the number.

When you open one more panel than the number allows, the panel you opened first is put away to make room. Nothing in it is lost. Press its button at the top to bring it back.

Each panel has a small X in its top corner that puts that panel away. The last panel left has no X, so the screen is never empty.

You can also ask the AI: "open the scratch pad", "close the chat", "drop the middle panel". It can see which panels are on screen and does it for you. Putting the chat away does not end the conversation. The talk button stays, and everything said so far is there when you open the chat again.

A phone shows one panel at a time, so it has none of this.

## Proof it works

Every step has a proof line: one plain sentence saying what you can see or try yourself that shows the step is really done. "The page opens on my phone" is a proof. "It works" is not.

- **Where you see it.** In the step's panel, in the quick read you get from the question mark on a box, in the step list, and under each step in the written plan. The speaker reads it out with the rest.
- **Who writes it.** The AI writes one for every step it adds. If a step has none, its panel says so and has a link, "Ask the AI to write it". The AI is also told which steps are still missing one and fills them in as you talk.
- **Writing your own.** Double press a step to edit it and fill in "Proof it works".
- **In the plan an agent runs.** Each step's proof is followed by an instruction not to call the step done until it has been checked for real. A step with no proof says "not written yet", so the gap is visible. Yes-or-no questions do not need one.

## Removing steps

Undo brings back the step and its lines after any of these actions.

- **Flick the step off the chart.** Start in the middle of the box. Swipe a long way toward the edge and let go while moving fast. Short flicks and slow drags keep the step.
- **The Delete or Backspace key.** Removes the steps you have picked, or the one step you are pointing at. It does nothing while you are typing in a box.
- **Remove, on the bar that appears when steps are picked.** Removes everything picked.
- **Remove this step, at the bottom of a step's panel.**
- **Remove this step, at the bottom of a step's edit card.**

## Cards on a tablet and on a phone

On a tablet, a step's card and a handoff's card scroll under your finger, and the chart behind them stays still. A card that would hang off the side of the chart is slid back in.

On a phone there are no small drop-down cards. Pressing a step, or its question mark, opens that step's panel with the same contents. Editing a step opens as a whole page.

## The plan written out as documents

Besides the chart and the written plan, Tyroflow writes the plan out as a set of documents at set points on the planning path. `docs/planning-path.md` lists every step and where each one sits. This part works like Spec Kit, GitHub's open method for planning software as written documents, and uses its text.

- **While planning.** Seven documents are written: Rules, What I want, Gaps closed, How to build it, Wording check, Jobs to do, and Cross-check.
- **The path waits.** A step that has a document does not let the path move on until that document exists. This is checked by code.
- **Reading them.** Once a document exists it appears as a button at the top of the Plan panel, under its plain name. Press it to read it. Copy and Save as a file then act on that document.
- **Show details.** A link at the end of that row. It shows the file each page is saved as (`constitution.md`, `spec.md`, `clarifications.md`, `plan.md`, `checklists/requirements.md`, `tasks.md`, `analysis.md`), which Spec Kit command it comes from, and a button, "Change this page", to edit the page by hand. "Keep my changes" saves the edit. "Leave it as it was" drops it.
- **Building.** The written plan ends with a section telling the building agent to carry out the jobs one at a time, then hold what was built against the documents and add anything missing, until nothing is missing.
- **Cost.** The instructions for a document are sent to your AI only on the turns where that document is due.
- **The switch.** Settings, The planning path, "Write the plan out as documents". On to start.

## Ready-made plans

If a file named `plans-extra.json` sits next to the app's page, the plans in it are added to your plans, once each. You stay on the plan you were on. Open the plan list to find them. Removing one of them later does not bring it back.

## Kind and area of a step

- Every step has a kind. The kind sets its colour: front end (what people see and press), back end (the work done behind the screen), data (where things are kept), online service, safety, and outside.
- Every step can sit in an area: a named part of the plan. Steps in the same area get one band drawn behind them, with the area's name on it.
- The AI gives each step it adds a kind and an area. It can change them later when you ask.
- To set them yourself: double-click the step, then use **Kind** and **Area** on the edit card. Areas already in the plan are offered as you type. Empty the Area box to take a step out of its area.
- A step you add yourself starts as Outside, with a dashed edge. It takes the colour of the kind you choose and keeps the dashed edge.
- A step's panel shows its kind and area under its name.
- The **i** button explains every colour.
- A ready-made plan can arrive already laid out, with each line leaving and arriving on the sides that face each other.

## Memory: what the AI remembers between plans

The AI keeps a few short notes so you do not have to repeat yourself.

- **About you.** Who you are and how you like to work.
- **Corrections you made.** So it does not make the same mistake twice.
- **What each plan settled.** What was decided and ruled out, with the reason.

Only things you typed yourself are kept. The AI can ask for a line to be kept, but code checks that the words really came from you and refuses anything else. A new line that corrects an old one replaces it. Each list has a size limit, so it stays short.

The notes about you and your corrections are read with every message. What a plan settled is read only when you come back to that plan, or at the step "What you already have" in a new one.

To see it: Settings, then Memory. Every line is listed in plain words. Press the x beside a line to remove it. Switch "Remember me between plans" off and nothing is read or kept.

The notes are plain files on your own computer, beside the app's saved plans. To check them by hand: `node app/helper/memory.mjs check <the memory folder>`. It changes nothing and lists anything that is wrong.

## Outside reviews

At two steps, "A second opinion" and "Independent check", a separate reviewer looks at your plan. It has not seen your conversation. It only reads what is written, changes nothing, and hands back a short list of issues and one verdict: accept, accept with notes, or revise.

- It starts by itself when you reach the step. The chat tells you when it is done.
- Its findings go on your scratch pad. Each one says how serious it is and what could be done.
- The AI you are talking to then goes through them with you. It does not review its own work.
- If the reviewer cannot be run, the chat says the check has not been done. Nothing is done in its place.

Two extra checks work the same way when you switch them on: "Specialist views" and "Try to break it".

## Back-end notes

The helper keeps one line for every call to an AI: when, how long it took, how many tokens, and the error if it failed. Memory saves are noted too, kept or refused. None of what was said is written there. The file is `backend.ndjson`, beside the saved plans.

## Field experts

A field expert is a separate agent that knows one trade or field, such as dog grooming or card payments. It looks at the small details of your plan that someone in that field would catch. It is never the AI you are talking to.

- The AI offers one when the design is on the chart, or you can ask: "bring in an expert on food safety".
- The first time a field is needed, an expert file is put together from research. This takes a few minutes. You can carry on meanwhile.
- Code opens every web address in that file and looks for every quoted sentence on the page. A rule whose quote is not there is thrown out.
- A rule found on two different sites is marked as backed by two sources. One site: backed by one. Where good sources disagree, it says so.
- Before an expert is used, it is asked three trap questions. If it confirms a made-up rule or answers something outside its field, it is not used, and the chat says so.
- Its findings go on your scratch pad. Each says whether it rests on the expert's sources or is the expert's own view.
- An expert file is kept and reused on your later plans.

### Outside checks, in Settings

- **Who checks the work.** Reviewers and field experts can run on a smaller, cheaper model than the AI you talk to.
- **Where a field expert gets its knowledge.** An expert file built from research is the usual way. If you keep your sources in a notebook and have a notebook tool installed and signed in on this computer, you can choose your notebook instead. This is not Google's own route, it can stop working without warning, and it is your account and your choice. Tyroflow never sees your sign-in. Choose the notebook for each plan by its id.
- **Experts already put together.** Each one with how many rules held up, how many were thrown out, and whether it passed its trap questions.

Expert files, your notebook choice and the memory notes are kept beside your saved plans on your own computer. They are never part of what is published.

## What the AI can change on the chart

Besides adding steps and lines, the AI can take a line or a step off, and can remove items from a checklist or replace the list. It is shown every line and every checklist as they stand, so when it says it tidied something, the chart shows it.

Each message you send starts the AI fresh, with the plan as it is at that moment and the last few things said. It no longer carries on from what the plan looked like when the conversation began.
