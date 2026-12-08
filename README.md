# Tyroflow

Tyroflow turns a conversation about an idea into a flowchart and a written plan. It is for people who have something they want built and no background in building software.

You describe what you want. Your AI asks questions and draws the steps while you talk. You can open any step, or any line between two steps, and read what it means in plain English. When you are done you have a plan you can hand to an AI coding agent.

![The chat on the left and the flowchart on the right. A new step has appeared at the end of the chart after the person asked for it.](docs/images/01-talk-and-chart-light.png)

## Install

You need [Node.js](https://nodejs.org) on the computer. Tyroflow is tested on Node 22.

1. [Download Tyroflow](https://github.com/Fallenotp/tyroflow/archive/refs/heads/main.zip) and unzip it.
2. Double-click the start file for your computer:

| Your computer | Start file |
|---|---|
| Mac | `Start Tyroflow.command` |
| Windows | `Start Tyroflow.bat` |
| Linux | `start-tyroflow.sh` |

The first start takes a few minutes while it downloads what it needs. Then Tyroflow opens in your browser. Keep the start window open while you work.

On a Mac, the first time, right-click `Start Tyroflow.command`, choose Open, then Open again. macOS asks this once for files that came from the internet.

To start it from a terminal instead:

```bash
git clone https://github.com/Fallenotp/tyroflow.git
cd tyroflow/app
npm install
npm run build
node helper/start.mjs
```

Add `--no-open` to stop it opening the browser, or `--no-share` to skip the phone and tablet address.

## Use

1. Open the chat and say what you want to make. Type it, speak it, or attach a picture, a PDF or a text file.
2. Watch the chart fill in. Tap a step to open it beside the chart. Tap an arrow to read what gets passed along and how to tell it is good enough.
3. Follow the five words across the top of the chart (Understand, Find, Design, Plan, Check). They show where you are in planning, and the AI works on one step at a time.
4. Open the Plan panel to read the written plan. Copy it or save it as a file for your AI agent.

A step that needs more room can hold its own chart: open the step's edit card and choose "Break this into its own steps". A step in there can hold another, as deep as you need. The trail at the top takes you back.

To bring in a project you already have, open Plans and choose "Start from writing" to paste notes, or "Start from a folder" to point it at a folder on your computer.

The [walkthrough](docs/walkthrough.md) shows each of these with pictures. The [manual](docs/manual.md) lists every control.

## Which AI answers

Tyroflow has no AI of its own. It uses [Claude Code](https://claude.com/claude-code) if that is installed and signed in on your computer. In the chat settings you can point it at any other model that accepts the common chat format, including one running on your own computer through Ollama or LM Studio.

## Phone and tablet

The phone and tablet open the copy running on your computer, so the computer has to be on.

1. Install [Tailscale](https://tailscale.com) on the computer, the phone and the tablet, and sign in to the same account on each.
2. Start Tyroflow. It shows an address and a passcode. Both are also in the chat settings.
3. Open that address in the phone's or tablet's browser and type the passcode.
4. Add the page to your home screen so it opens like an app.

Only devices signed in to your Tailscale can reach the address, and they still need the passcode. After eight wrong tries a device waits five minutes.

## Voice

You can talk to Tyroflow and have replies read to you. Out of the box it uses your browser's own voice and microphone. For a natural voice with no time limit, a Mac with an Apple chip can run the voice server in the `voice` folder:

```sh
sh voice/setup-voice.sh
```

It needs [uv](https://docs.astral.sh/uv/) and about 6 GB of disk, all kept inside that folder. After that the voice starts with Tyroflow. On other computers, point Tyroflow at any speech server that speaks the common format. The manual's Voice section has the details.

## What it needs

| | Disk space | Memory while open |
|---|---|---|
| Computer | about 375 MB after the first start | about 70 MB, plus one browser tab |
| Phone or tablet | none; about 1.3 MB loads when you open it | one browser tab, about 75 MB more than an empty one |

These were measured on Linux with Chrome. Node.js and your AI use their own disk space and memory on top.

## Settings

Most people never change these. Each is an environment variable read when Tyroflow starts.

| Name | What it does | Default |
|---|---|---|
| `PORT` | The port Tyroflow listens on | `4317` |
| `LOG_FILE` | The file your plans are saved in; the passcode is kept beside it | `app/data/record.ndjson` |
| `CLAUDE_BIN` | Where to find Claude Code | found on your path |
| `TAILSCALE_OFF` | Set to `1` to never share to other devices | not set |
| `NO_OPEN` | Set to `1` to not open the browser on start | not set |

## Where your data goes

Plans are kept in one folder on your computer, `app/data`. Chat messages go to the AI you chose and nowhere else. If you turn on the setting that converts PDFs to Markdown, each PDF you attach is also sent to the conversion service you picked. Tyroflow checks one public file for a newer version and sends nothing about you. See [SECURITY.md](SECURITY.md) for how to report a problem privately.

## How the code is laid out

| Folder | What is in it |
|---|---|
| `app/src` | The app you see in the browser (React and TypeScript) |
| `app/helper` | The small local server and the start script (plain Node, no packages) |
| `tests` | Browser tests; run them with `python3 tests/run_all.py` |
| `docs` | The walkthrough, the manual and their pictures |

## Help

Report a bug or ask a question in [Issues](https://github.com/Fallenotp/tyroflow/issues).

## Licence

No licence has been chosen yet, so the code is not licensed for reuse. Notices for the open-source parts Tyroflow includes are in [NOTICE](NOTICE).
