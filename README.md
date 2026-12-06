# Tyroflow

Talk an idea through with your own AI and watch it become a flowchart you can click into. Every step and every handoff is explained in plain English, and the whole thing writes itself out as a plan an agent can run.

## Start it

You need Node (free, from https://nodejs.org). Nothing else.

- **Mac:** double-click `Start Tyroflow.command`
- **Windows:** double-click `Start Tyroflow.bat`
- **Linux:** run `./start-tyroflow.sh`

The first start takes a few minutes while it gets ready. After that it opens in your browser at `http://127.0.0.1:4317`. Leave the window open while you use it.

## Use it on your phone and tablet

1. Install Tailscale (free) on the computer, the phone and the tablet, and sign in to the same account on each.
2. Start Tyroflow again. It prints an address and a passcode. Both are also in the chat settings.
3. On the phone or tablet, open that address in the browser and type the passcode.
4. Add it to the home screen: in Safari tap Share, then "Add to Home Screen"; in Chrome open the menu and tap "Add to Home screen" or "Install app".

Only devices signed in to your Tailscale can reach the address, and they still need the passcode. After 8 wrong passcodes a device has to wait five minutes. You can make a new passcode in the chat settings on the computer.

## Which AI answers

By default it uses Claude Code if it is installed and signed in on the computer (your own subscription). In the chat settings you can switch to any other model that speaks the common chat format, including one running on your own computer.

## Where your work is kept

Everything is in `app/data` on your computer: your plans, the passcode, and the chart files. Nothing is sent anywhere except the messages you send to the AI you chose.

## Updates

When a newer version is out, Tyroflow shows a notice. Download the new version and copy your `app/data` folder into it. The check reads one small public file and sends nothing about you.

## Built from

Archify (look and chart file), FlowGram (drawing and dragging), Plannotator (plan layout), and poteto/how (plain-English explanations).
