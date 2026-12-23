# FlashThemes
FlashThemes is a clone of GoAnimate except it works on windows. THis is also requested by MKAnimates.

## Getting started

Requirements: Node.js 22 with npm (startup checked with Node.js 22.23.5 and npm 11.21.2), Git, and network access to the dependencies on GitHub. The GitHub dependencies may be fetched over SSH; if installation reports `Permission denied (publickey)`, configure your GitHub SSH access before retrying.

From the downloaded or cloned repository folder, install dependencies:

```sh
npm ci
```

Start the server with `npm start` (or `run.bat` on Windows). By default, `env.json` sets `SERVER_PORT` to **80**, which requires administrator/root privileges on many systems. Prefer an unprivileged port instead:

Linux/macOS:

```sh
PORT=8080 npm start
```

Windows Command Prompt (cmd.exe):

```bat
set PORT=8080 && npm start
```

`PORT` takes precedence over `SERVER_PORT`; no configuration-file edit is needed. Leave the terminal open, then visit:

- Videos: http://localhost:8080/html/list/movies.html
- Characters: http://localhost:8080/html/list/characters.html
- Starters: http://localhost:8080/html/list/starters.html
- Video editor: http://localhost:8080/go_full

If using the default port 80, omit `:8080` from these URLs. Stop the server with Ctrl+C.

The editor uses legacy Flash content and external assets; serving its page successfully does not mean it will work in a modern browser without Flash support.

## Limitations in the stable release.
You cannot create your own characters besides uploading and deleting them. i know that this may sound curel to some. but if you want the ability to create characters, you must get FlashThemes either from the goproduction channel or dev channel (dev channel is not recomended as it may be unstable) However, when you first get FlashThemes from this channel, there will be some characters featured in the custom characters slot to start you off with making videos in windows. if you don't like some of those characters, then please click on the delete icon on the characters list and it will then be gone from the list in one click. if you like some of these characters, then please feel free to download them to use in goanimate online. If you are a goanimators, then it is recommended that you get FlashThemes from the goproduction channel as it is alot more usable there.
You also cannot save starters in FlashThemes using this channel. i would say that there is no way to use the starters in the studio at all besides uploading them here for safekeeping.

## Limitations in other releases.
N/A
