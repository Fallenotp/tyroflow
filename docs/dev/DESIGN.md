# Design rules for the flowchart app

Sources read (the repos themselves, not summaries):
- pbakaus/impeccable (~122k stars, Apache-2.0): SKILL.md, craft-floor.md, operate.md
- Leonxlnx/taste-skill (~126k stars, MIT): SKILL.md structure + never-list
- heydamir/unslop (~26k stars, CC-BY-4.0): spacing, colour, icons, do-not
- vercel-labs/web-interface-guidelines (~1.3k stars, MIT): interactions, forms, layout
- Downloaded, not yet read: nextlevelbuilder/ui-ux-pro-max-skill (~159k stars, MIT)
- Not found: the Facebook design repo (name needed)

What kind of screen this is: a tool people work inside ("Operate" in Impeccable's terms).
For that kind, the bar is: the tool disappears into the task. Restraint and precision, not decoration.

## The rules

1. One bright thing per screen: the flowchart. Everything around it is quiet. (unslop)
2. Chrome is neutral. Backgrounds, panels, borders, text come from one grey ramp. One accent colour, used only for the main action and the current selection. (unslop, impeccable)
3. Status colours only carry meaning (good / problem / waiting / in progress / draft), toned down, always with an icon. Never decoration. (unslop + the transcript)
4. Few controls. A control appears where it is used, small. Example: the listen button is one small speaker icon in the corner of a node or drop-down, not a toolbar. No rows of buttons.
5. One icon set, one size, one line weight. No emoji as icons. Icons take the colour of their text. (unslop, impeccable)
6. One font family for everything. Fixed sizes, small steps between them. (impeccable operate)
7. Spacing on a 4px grid. Same thing, same size. Space shows grouping. (unslop)
8. Borders are faint hairlines. Shadows soft and small. No gradients, glows, glass, or a coloured bar down one side of a box. (unslop, impeccable craft-floor)
9. No pop-up windows as a first thought. Open things in place or in a panel. (impeccable)
10. Motion only to show a change of state, 150-250 ms, and it can be interrupted. No entrance animations. (impeccable, vercel)
11. Every control has all its states: normal, hover, pressed, focused, disabled, loading, error. Empty screens teach what to do next. (impeccable)
12. Words are plain: a button says what it does; an error says what went wrong and how to recover. (impeccable, vercel + the transcript)
13. Touch: every tap target at least 44px on phone and tablet. Anything done by dragging or swiping also works by tapping. Text inputs 16px or larger on phone. (vercel)
14. Simple first, depth on demand: the first screen shows little; going deeper is always one tap into the thing itself (node, line, drop-down). Nothing deep is forced on a beginner.
15. Same look and same words on Mac, tablet and phone, so moving between them needs no re-learning.
16. Check by looking: every screen is screenshotted at desktop, tablet and phone size and checked against this list before it counts as done. (impeccable)

## What this replaces in the current build
The stock FlowGram look (blue title bars, the big node list down the side, the row of text buttons under the canvas) and the dark button bar I added. All of it goes.


## The friendly pass (2026-12-05)

The owner asked for it to stop looking like a terminal and to follow designers who teach how to get away from the "made by AI" look.
Two sources were read and applied:

- Kosta Canatselis, "Spot the Slop: A UI Designer's Guide to Fixing AI Defaults" (world.hey.com/kostac, 23 July 2026).
- Adam Wathan and Steve Schoger, Refactoring UI (refactoringui.com).

What was changed because of them:

17. A typeface with character. Nunito (rounded, open) is built into the page; no Inter, no system default. (Canatselis: change the font first.)
18. Colour only where it means something. One blue for "you can press this / this is selected", red only for failure, amber only for "not finished". No gradients, no glass.
19. The main thing leads. A box's name is the heaviest text on screen; the small line under it and the words on lines are lighter and greyer. Hierarchy by weight and colour, not only size. (Refactoring UI.)
20. Fewer borders. The top bar, panels, cards, inputs and floating controls have no outlines; they are told apart by tone and space. (Refactoring UI: use fewer borders.)
21. One switch for what is on screen. Chat, Flowchart, Scratch pad, Plan and Panel are one segmented control with an icon each; on a phone they are a tab bar with the icon above the word.
22. The empty state is designed. A new chat says "What do you want to make?" instead of a grey hint. (Canatselis: design the states.)
23. Small motion on the things you press (buttons, tabs, boxes), nothing decorative; switched off when the device asks for reduced motion.
24. Thicker, rounder lines; the words on a line sit on a pill.
25. A drop-down never runs off the screen: the chart slides up to make room.
