# Connectoo

Connect your accounts once, then write posts from Claude, ChatGPT, Grok or any MCP app.
Nothing is published until you approve it on the website.

In English, Hindi, Spanish, Portuguese, French, Arabic and Indonesian. Installs on phones and computers.
The translations and legal pages still need a check by a native speaker and a lawyer. The legal pages are in English only.

| | Needs from the site owner | Post | Inbox: read, reply, hide | Like / comment / share others' posts | Insights |
|---|---|---|---|---|---|
| Bluesky | Nothing | Text, 4 photos | Read, reply | Yes / yes / yes | Yes |
| Mastodon (15 large servers) | Nothing | Text, 4 photos or a video | Read, reply | Yes / yes / yes | Yes |
| Telegram | Nothing | Text, 10 photos or a video | | | |
| Discord | Nothing | Text, 10 files | | | |
| LinkedIn (personal profile) | Free app keys | Text, photos | | Yes* / yes* / any link as a new post | |
| Instagram (Business or Creator) | App keys, then Meta's approval | Photos, carousel, Reel, Story | Read, reply, hide | | Yes |
| Facebook (Pages only) | App keys, then Meta's approval | Text, links, photos or a video | Read, reply, hide | | Yes |
| Threads | App keys, then Meta's approval | Text, photos, carousel, video | Read, reply, hide | | Yes |
| YouTube | App keys, then Google's approval | Videos and Shorts, up to 200 MB (100 MB on Vercel, 25 MB on the free Render setup) | Read, reply, hide | Yes / yes / no | Yes |
| TikTok | App keys, then TikTok's approval | Sends a video to the person's TikTok drafts, where they add words and post it | | | |
| Pinterest | App keys, then standard access | 1 to 5 photos on a board | | | |
| X | App keys and **paid credit** | Short text, photos, no links | | Repost only | |
| Calendly | Free app keys | Meetings and one-time booking links | | | |

Each person can connect **up to 10 accounts on each platform**, 40 in all. Facebook Pages and Pinterest boards each count as one account.

Also included: account groups, saved texts, many posts at once from a paste or CSV file, results as a table, a calendar, a queue with your own posting times, drafts, different text for each account, a first comment, a best time to post, and "use again".

**Tested with pretend platforms that follow the official documentation. Not yet tested with real accounts.**
Not included: LinkedIn company pages, Google Business, ads, competitor tracking, team approval and PDF reports.

X does not allow the same post from several accounts, so Connectoo asks for different text for each one.

Empty boxes are things the platform does not offer to an app like this one, or that are not built.

\* LinkedIn's own pages disagree on whether the free "Share on LinkedIn" product covers likes and comments. Test both with a real account. If LinkedIn refuses, remove `like` and `comment` from `lib/adapters/linkedin.ts`.

An AI app can only suggest posts, replies, likes, comments and shares. Each one waits for a yes on the website. An X repost counts towards the monthly spending cap.

## Try it on your computer

You need [Node.js](https://nodejs.org) 22 or newer.

1. Run `npm install`, then `npm run build`.
2. Run `npm start`, open http://localhost:3000 and create an account.

To add it to Claude Code: `claude mcp add --transport http connectoo http://localhost:3000/mcp`, then type `/mcp` to sign in.

To connect real accounts and put it online, follow [SETUP.md](SETUP.md).

## What your AI app can do

After you add the link and press Allow, your AI app can read your accounts, followers, reach, views, newest posts, results and comments. It can write posts with photos, a collage or a video from web links, schedule them, and prepare replies, likes, comments and shares where the platform allows it. **Nothing goes out until you approve it on the website.**

## Good to know

- Each person can publish 50 posts a day.
- Account keys are encrypted (AES-256-GCM). Losing `ENCRYPTION_KEY` means everyone must reconnect.
- If contact is lost while posting, the post is marked "Please check" and is never sent twice.
- To add a language, copy a file in `lib/locales`, then list it in `lib/languages.ts` and `lib/i18n.ts`.
- To add a platform, copy a file in `lib/adapters` and list it in `lib/platforms.ts`.
- Run it behind a proxy that sets `X-Forwarded-For` itself, as the included Caddy setup does.
- Tests: `npm run build && npm test` (needs Playwright with Chromium).

Licence: Apache-2.0. Not affiliated with Bluesky, Mastodon, Telegram, Discord, LinkedIn, Instagram, Threads, Meta, Facebook, TikTok, Pinterest, X, YouTube, Google, Calendly or any AI company.
