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
- Tyroflow checks a small public file for a newer version once a day. With the default empty receiver address, it sends no usage reports. The local backend log keeps operational counts and timings and omits raw provider errors.
- Keys you save for an AI or PDF service stay on the helper computer and are used for that service. The helper does not return a saved key to the page. Tyroflow uses your existing CLI sign-in without reading or displaying the sign-in credentials itself. Local files containing secrets use owner-only permissions on macOS and Linux.

A model or voice service that needs a key must use HTTPS or run on this computer. Keyless connections can still use HTTP. The helper removes the configured key from model replies and voice transcripts before returning the text to the page.

## Usage sharing

When a receiver is set up, the helper sends usage numbers to the person who maintains Tyroflow. Sharing starts off. Tyroflow says so in a notice the first time you open it in a browser. You can turn sharing on, and off again, in **Settings → Usage sharing** or in the tour. Your choice applies to every device that opens this Tyroflow and stays in effect after a restart.

The helper attempts one JSON report for each completed operation that it measures for its back-end notes. Each report contains six whole numbers.

| Field | What it measures |
| --- | --- |
| `ms` | How long the operation took, in milliseconds. |
| `errors` | 0 for success or 1 for failure. |
| `inputTokens` | New input tokens the AI counted. |
| `cacheWriteTokens` | Input tokens the AI wrote to its cache. |
| `cacheReadTokens` | Input tokens the AI read from its cache. |
| `outputTokens` | Output tokens the AI counted. |

A missing or invalid token count is sent as 0. The report contains no plans, chats, error messages, paths, names, account details, or device identifiers. The receiver stores the six numbers and the time it received them. The server hosting the receiver sees the source IP address as part of the connection. The Worker leaves it out of the usage database and uses one shared rate limit per Cloudflare location.

`USAGE_URL` starts empty. The helper sends no usage reports while it is empty. The helper uses HTTPS for remote receivers. Turning sharing off stops future reports and leaves local back-end notes and reports that already arrived in place. The helper sends new reports as work finishes. It does not retry failed deliveries or upload old notes.


## Reporting a problem

Open an issue on the [Tyroflow issue tracker](https://github.com/Fallenotp/tyroflow/issues). If the details are sensitive, ask for a private way to share them.
