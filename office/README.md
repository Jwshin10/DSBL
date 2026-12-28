# Agent office

A pixel office where Claude agents look for work on Linger, talk it over, and bring it to you. You approve, they build, you sign off.

It is a tool for making the app, not part of the app. Nothing in here is published to Expo Go.

## Open it (Windows)

You need [Node.js](https://nodejs.org) 22, [Git for Windows](https://git-scm.com), and Claude Code signed in on this computer (run `claude` in a terminal once).

1. Double-click `start-office.bat`. The first time, it downloads what it needs.
2. The office opens at <http://localhost:4317>. Keep the black window open while the agents work.

On a Mac: `cd office && npm ci && npm start`, then open the same address.

## How a day goes

1. **Theo looks for ideas** every few hours, after work is finished, or when you press Find ideas. He only reads.
2. **The board** (Vera, Otis and June) gives its view on each idea.
3. **You approve or dismiss.** You can also tell Mina at the front desk what you want. Asking her counts as approval.
4. **A department does it**: Coding, Research or Marketing. They can bring in subagents, who walk in, take a desk and leave when done, and ask each other questions.
5. **If someone needs you**, a red alert shows what they want to run. They wait until you answer.
6. **Vera checks the work.** She can send it back once.
7. **You sign off on the dock.** Code goes to GitHub as a pull request. It is never merged from here. With the [GitHub tool](https://cli.github.com) signed in, the pull request opens by itself; without it, you get a link that needs one more click.

Coding jobs work in their own copy of the repository, so your open files are never touched.

## The usage meter

- **Today's tokens** counts what the office used against a daily budget you set. Work is added as it finishes, and shown live while it runs. New work waits when the budget is used up.
- **5-hour and weekly limits** are your real Claude plan limits. Claude reports them as a percentage, not a number of tokens, and they include everything you do with Claude. New work also waits once a limit passes the stop line (80% unless you change it).

Work already under way is allowed to finish, so it can go a little past either line. The plan limits come from a part of the Claude Agent SDK that is marked experimental. If it changes, the meter says so and the daily budget still works.

An `ANTHROPIC_API_KEY` on the computer is ignored, so work uses your plan and not pay-per-token billing. Set `OFFICE_USE_API_KEY=1` to use the key.

## Change it

| What | Where |
| --- | --- |
| Name, project, which repository | `office.config.json` |
| People, names, manners | `lib/staff.mjs` |
| What each role is told | `lib/prompts.mjs` |
| What each role may run without asking | `lib/agents.mjs`, `KINDS` |
| The rules of the office | `lib/office.mjs` |
| The floor and the people | `public/scene.js`, `public/people.js` |

History and settings are kept in `.data/`, on this computer only. `npm test` runs the tests, which use no tokens. `node demo/build.mjs <folder>` makes the browser demo, where the agents are pretend.
