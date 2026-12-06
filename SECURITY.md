# Safety

## What Tyroflow can reach

- **This computer only, by default.** The helper listens on `127.0.0.1`. Nothing else on your network can open it.
- **Your other devices, if you turn it on.** The start file asks your own Tailscale to give the helper a private address. Only devices signed in to your Tailscale can reach it.
- **The passcode.** Every device other than the computer itself must send the passcode. It is made on first run and kept in `app/data/passcode.txt`. Eight wrong tries from one device and that device waits five minutes. You can make a new one in the chat settings, on the computer only.

## What leaves your computer

- The messages you send, to the AI you chose. Nothing else.
- Once a day, a request for one small public file to see whether a newer version is out. It carries no information about you.

## What the AI is allowed to do

In the chat, the AI can change the chart, the write-ups and the spare page. It cannot run commands or read your files. The one exception is a picture you attach: it is saved to a file for the AI to look at, then removed.

"Start from a folder" sends the names of the files in the folder you picked, and its read-me, to your AI. It does not send the files themselves.

## Reporting a problem

Please open an issue at https://github.com/Fallenotp/tyroflow/issues. If it is something that should not be public, say so in the issue without the details and we will arrange a private way to share them.
