# Linger

A private iPhone app that ties your memories to the places they happened. [`SPEC.md`](SPEC.md) describes it.

- **The app** is in [`mobile/`](mobile/README.md), built with Expo.
- **The website** is everything else, built with Next.js, TypeScript and Tailwind CSS. The rest of this page is about the website.

## Getting started

You need Node 22.

```bash
npm install
npm run dev
```

Open http://localhost:3000. The home page is `src/app/page.tsx`.

## Commands

| Command | What it does |
| --- | --- |
| `npm run dev` | Start the dev server |
| `npm run lint` | Check code style |
| `npm run build` | Typecheck and build for production |
| `npm start` | Run the production build |

## Working together

1. Pull the latest `main`.
2. Make a branch: `git checkout -b my-change`.
3. Push it and open a pull request. CI runs lint and the build.
4. Merge once it passes.

Put secrets in `.env.local`, which git ignores.
