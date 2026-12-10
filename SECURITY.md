# Safety

## Opening Tyroflow

- The helper listens on `127.0.0.1` by default. Only the computer running Tyroflow can reach it directly. A custom `HOST` can bind it to other interfaces.
- The launcher can share Tyroflow over your private Tailscale network. Use **Chat settings → Other devices** on the computer running Tyroflow to see or replace the passcode. The launcher shows where to find it.
- The helper checks the request's host and browser origin. A device that connects through Tailscale or a separate network interface needs the passcode. Eight wrong attempts from one address cause a five-minute wait. A replacement passcode ends existing paired browser sessions.
- The paired browser keeps a sign-in cookie that page scripts cannot read. A paired device can read and edit the shared plan. Picking a folder on the computer and changing the chosen notebook require the browser on that computer.

## What the AI can do

- The planner gets chat text, recent conversation, the relevant plan context, and material you attach or choose to import. The helper starts Claude Code with its command, file, and connected tools disabled. Pictures go to the model as image data.
- Attached material, pasted writing, project folder contents, and notebook excerpts are source material. They cannot grant permissions. They can still affect the AI's suggestions and the chart changes it proposes.
- The separate research agent can search and open web pages. Tyroflow's own source checker checks public addresses at each redirect. The optional Codex checker starts in an empty folder with its shell, hooks, and connectors disabled and uses the Codex read-only sandbox.
- **Start from a folder** reads the names and the top-level README from the folder you choose. It skips README links. Tyroflow keeps its record, chart exports, settings, and memory in its data folders.

## What leaves your computer

- Tyroflow sends the prompt and relevant context to the AI you chose. Your AI provider has its own data and retention terms.
- If you choose a notebook, Tyroflow sends questions through the NotebookLM tool that you signed in to. If you set up speech or PDF conversion, Tyroflow sends the corresponding audio, text, or PDF to that service.
- Tyroflow checks a small public file for a newer version once a day. It sends no usage reports. The local backend log keeps operational counts and timings and omits raw provider errors.
- Keys you save for an AI or PDF service stay on the helper computer and are used for that service. The helper does not return a saved key to the page. Tyroflow uses your existing CLI sign-in without reading or displaying the sign-in credentials itself. Local files containing secrets use owner-only permissions on macOS and Linux.

## Reporting a problem

Open an issue on the [Tyroflow issue tracker](https://github.com/Fallenotp/tyroflow/issues). If the details are sensitive, ask for a private way to share them.
