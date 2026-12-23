# Connectoo

Connect your accounts once, then write posts from Claude, ChatGPT, Grok or any MCP app.
Nothing is published until you approve it on the website.

In English, Hindi, Spanish, Portuguese, French, Arabic and Indonesian. Installs on phones and computers.
The translations and legal pages still need a check by a native speaker and a lawyer. The legal pages are in English only.

| | Post | Comments | Other |
|---|---|---|---|
| LinkedIn (personal profile) | Text, one photo | Not offered: LinkedIn restricts this | |
| Instagram (Business or Creator) | One photo or a Reel | Read and reply | |
| X | Short text, one photo, no links | Not offered | The site owner pays X, with a monthly cap |
| YouTube | Videos and Shorts, up to 200 MB (100 MB on Vercel, 25 MB on the free Render setup) | Read and reply | Private unless you choose otherwise |
| Calendly | | | Meetings and one-time booking links |

**Tested with pretend platforms that follow the official documentation. Not yet tested with real accounts.**
Not included: carousels, Stories and analytics.

### Likes, comments and shares on other people's posts
| | Like | Comment | Share | Hide comments on your own posts |
|---|---|---|---|---|
| LinkedIn | Yes* | Yes* | Any link, as a new post | |
| YouTube | Yes | Yes | | Yes |
| Instagram | | | | Yes |
| X | | | Repost | |

Empty boxes are things the platform's official API does not offer to an app like this one. The app gives the person a link to do it there instead.

\* LinkedIn's own pages disagree on whether the free "Share on LinkedIn" product covers likes and comments. Test both with a real account. If LinkedIn refuses, remove `like` and `comment` from `lib/adapters/linkedin.ts`.

An AI app can only suggest these. Each one waits for a yes on the website. An X repost counts towards the monthly spending cap.

## Try it on your computer

You need [Node.js](https://nodejs.org) 22 or newer.

1. Run `npm install`, then `npm run build`.
2. Run `npm start`, open http://localhost:3000 and create an account.

To add it to Claude Code: `claude mcp add --transport http connectoo http://localhost:3000/mcp`, then type `/mcp` to sign in.

To connect real accounts and put it online, follow [SETUP.md](SETUP.md).

## Good to know

- Each person can publish 20 posts a day.
- Account keys are encrypted (AES-256-GCM). Losing `ENCRYPTION_KEY` means everyone must reconnect.
- If contact is lost while posting, the post is marked "Please check" and is never sent twice.
- To add a language, copy a file in `lib/locales`, then list it in `lib/languages.ts` and `lib/i18n.ts`.
- To add a platform, copy a file in `lib/adapters` and list it in `lib/platforms.ts`.
- Run it behind a proxy that sets `X-Forwarded-For` itself, as the included Caddy setup does.
- Tests: `npm run build && npm test` (needs Playwright with Chromium).

Licence: Apache-2.0. Not affiliated with LinkedIn, Instagram, Meta, X, YouTube, Google, Calendly or any AI company.
