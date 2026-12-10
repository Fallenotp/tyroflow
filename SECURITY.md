# Safety

## What Tyroflow can reach

- **This computer only, by default.** The helper listens on `127.0.0.1`. Nothing else on your network can open it.
- **Your other devices, if you turn it on.** The start file asks your own Tailscale to give the helper a private address. Only devices signed in to your Tailscale can reach it.
- **The passcode.** Every device other than the computer itself must send the passcode. It is made on first run and kept in `app/data/passcode.txt`. Eight wrong tries from one device and that device waits five minutes. You can make a new one in the chat settings, on the computer only.

## What leaves your computer

- Your messages and the plan context needed to answer them go to the AI you choose. That AI also gets any pictures you attach. If you set up an outside AI to check plans, it receives the material needed for that check.
- If you set up a service for voice or PDF conversion, that service receives the audio, text, or PDF it needs for the job.
- Tyroflow checks a small public file once a day to see whether a newer version is available.

## Usage sharing

When a receiver is set up, the helper sends usage numbers to the person who maintains Tyroflow. Sharing starts on. Tyroflow shows a notice the first time you open it in a browser. You can turn sharing off in **Settings → Usage sharing** or in the tour. Your choice applies to every device that opens this Tyroflow and stays in effect after a restart.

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

## What the AI is allowed to do

In the chat, the AI can change the chart, the write-ups and the spare page. It cannot run commands or read your files. The one exception is a picture you attach: it is saved to a file for the AI to look at, then removed.

"Start from a folder" sends the names of the files in the folder you picked, and its read-me, to your AI. It does not send the files themselves.

## Reporting a problem

Please open an issue at https://github.com/Fallenotp/tyroflow/issues. If it is something that should not be public, say so in the issue without the details and we will arrange a private way to share them.
