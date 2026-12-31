<div align="center">

<img src="mobile/assets/images/icon.png" width="96" alt="Linger's app icon">

# Linger

**Your memories, kept where they happened.**

An iPhone app that ties photos, videos and notes to the places they were made.<br>They stay locked until you are standing there again.

[![CI](https://github.com/Jwshin10/DSBL/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/Jwshin10/DSBL/actions/workflows/ci.yml)

<img src="docs/images/app.webp" alt="Three screens of Linger. A map with locked memories around you. The camera view, with a glowing orb where each memory is. The same view after opening them: a printed sunset, a note, and a photo from a friend, whose pixel character waves beside it.">

</div>

## How it works

1. **Save a memory.** Linger finds moments in your photo library and asks which ones to keep. You can also take a photo or video, or write a note, right where you are.
2. **Leave.** The map shows that something is there, but not what it is. There is no preview, no search and no way to scroll through locked memories.
3. **Come back.** Within 100 metres, a faint orb shows you the way. Within 10 metres the place opens, and you hold up your camera to see your memories around you.

<table>
<tr>
<td width="25%"><img src="docs/images/app-suggestions.webp" alt="Suggestions: a moment from the photo library with three photos picked to save"></td>
<td width="25%"><img src="docs/images/app-editor.webp" alt="The editor: a sunset photo with pixel stickers and a line of text"></td>
<td width="25%"><img src="docs/images/app-friends.webp" alt="Friends: pixel avatars, a friend request and the list of friends"></td>
<td width="25%"><img src="docs/images/app-map-dark.webp" alt="The map in dark mode, saying how far the nearest place is"></td>
</tr>
<tr>
<td valign="top"><b>Suggestions</b><br>Nothing is saved until you choose it.</td>
<td valign="top"><b>Doodles</b><br>Draw, write and put pixel stickers on a memory.</td>
<td valign="top"><b>Friends</b><br>Leave a memory for a friend, who opens it at the same place.</td>
<td valign="top"><b>Light and dark</b><br>The map tells you how far there is to go.</td>
</tr>
</table>

<sub>These are the app's real screens, drawn in a browser with a made-up town, people and photos.</sub>

### Private by design

- Memories stay on your phone unless you share them with friends or turn on backup. Everything else works without an account.
- What you share or back up goes to Linger's own server. Only the friends you choose can open it in the app, though whoever runs the server could see it.
- There are no feeds, no followers and no analytics.
- The app never edits or deletes anything in your photo library.

The details are in the [privacy policy](docs/privacy.md) and the [terms of use](docs/terms.md).

## Where it stands

Linger is in development and not on the App Store yet. It runs today through [Expo Go](https://expo.dev/go). Alerts when you come back to a place need a full build of the app.

## The agent office

Linger is built with help from a small pixel office of Claude agents. It is a desktop app for making Linger, and not part of the app itself.

<img src="docs/images/office.webp" alt="The agent office: a pixel building with a conference room, a coding department, a lobby, marketing and research, and a break room. Beside it, ideas wait for a yes or no.">

Theo looks for ideas, and a board of three says what it thinks of them. Once an idea is approved, a builder makes it, others check and review it, and it comes back as a pull request. A person decides on every idea and every merge.

<table>
<tr>
<td width="50%"><img src="docs/images/office-meeting.webp" alt="A meeting in the Conference Room at sunset, with the conversation beside it"></td>
<td width="50%"><img src="docs/images/office-night.webp" alt="The office at night, with the city lights on"></td>
</tr>
<tr>
<td valign="top"><b>Meetings</b><br>Call people into the Conference Room to work out one idea. They write it up as a proposal.</td>
<td valign="top"><b>Day and night</b><br>A day outside passes in 24 minutes. Whoever is free wanders about, and you can pet the cat.</td>
</tr>
</table>

<sub>The ideas and conversations in these pictures are examples.</sub>

[Set up the office and see how it works](office/README.md)

## What's in this repository

| Folder | What it is | Built with |
| --- | --- | --- |
| [`mobile/`](mobile/README.md) | The iPhone app | Expo, React Native, TypeScript, SQLite |
| [`supabase/`](supabase) | The server's database and rules, for friends, sharing and backup | Supabase, SQL |
| [`office/`](office/README.md) | The agent office | Node.js, Claude Agent SDK |
| [`src/`](src/app) | The website, only a placeholder page so far | Next.js, Tailwind CSS |
| [`design/`](design/icon) | The app icon | SVG |

[`SPEC.md`](SPEC.md) describes how the app should work, and why.

## Run it

You need [Node.js](https://nodejs.org) 22.

**The app** also needs an iPhone with Expo Go and a free Expo account:

```bash
cd mobile
npm install
npx expo login
npx expo start
```

Sign in to Expo Go with the same account and open the project there. [`mobile/README.md`](mobile/README.md) covers the rest: running it without a computer, setting up the server, and full builds.

**The website** runs from the main folder, at http://localhost:3000:

```bash
npm install
npm run dev
```

## Working together

1. Pull the latest `main`.
2. Make a branch: `git checkout -b my-change`.
3. Run the checks for what you changed.
4. Push it and open a pull request. CI runs all of the checks below.
5. Merge once it passes. Changes to `mobile/` or `supabase/` on `main` are also published to Expo Go.

| Folder | Checks |
| --- | --- |
| `mobile/` | `npm run check` for types, lint and tests |
| `office/` | `npm test` |
| Main folder (website) | `npm run lint` and `npm run build` |

Put secrets in `.env.local`, which git ignores.
