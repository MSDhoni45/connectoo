# Setting up Connectoo

You do this once. Your users only ever press **Connect**.
Paste every ID and secret into your own **Owner setup** page. Never paste them into a chat.
Portals change often, so button names may differ slightly.

`YOUR-SITE` below means your public address, for example `https://connectoo.app`. While testing on your own computer it is `http://localhost:3000`.

## 1. Put it online

**Free: Render**
1. Put this folder in a GitHub repository.
2. At render.com sign in with GitHub, choose **New, Blueprint**, pick the repository and press **Apply**. It makes the website and a starter database.
3. **Within 30 days, move to a lasting database.** Render's free database stops working 30 days after it is made and is deleted 14 days later, with no backups. Copy the data to another Postgres (Neon has a free plan), then add its connection string in Render as `DATABASE_URL`. It takes over from the starter one, but it does not copy the data for you.
4. When it is live, open **Environment** in Render to see `SETUP_CODE`, and keep a private copy of `ENCRYPTION_KEY`.
5. Free servers sleep after 15 quiet minutes. Connectoo keeps itself awake while a post is due within two days, up to 300 hours in 30 days, because all your free Render sites share 750 hours a month. Change this on the owner page under **Keep the site awake**. A paid Render plan never sleeps.

Limits of the free setup: photos up to 8 MB, videos up to 25 MB, about 500 MB of waiting files in total. Render says free servers are not meant for serious production use, so move to a paid server when many people use it.

**Vercel (paid plan)**
1. Put this folder in a GitHub repository. In Vercel choose **Add New, Project** and pick it.
2. Under **Storage**, add a Postgres database (Neon has a free plan) and a **private** Blob store, both connected to the project.
3. Under **Settings, Environment Variables**, add `APP_URL` (your https address), `ENCRYPTION_KEY` and `CRON_SECRET` (each from `openssl rand -base64 32`), and `SETUP_CODE` (a long secret of your own). Keep a private copy of `ENCRYPTION_KEY`.
4. Redeploy. The schedule in `vercel.json` runs every minute, which needs a paid Vercel plan.

**Or your own server** with Docker, at least 2 GB of memory and a domain
1. Point the domain at the server, copy this folder there, and copy `.env.example` to `.env`.
2. Fill in `APP_URL`, `ENCRYPTION_KEY` and `SETUP_CODE`. Add `DOMAIN=yourdomain.com` and `DB_PASSWORD=` followed by a long password of letters and numbers only.
3. Run `docker compose up -d --build`.

**Then become the owner:** create an account on your site, open `YOUR-SITE/setup` and enter your setup code. It works once.
On that page you paste the keys from the steps below. Each platform turns on for everyone as soon as you save its keys. (You can still use `.env` instead.)

Back up the database regularly. Keep the backup and the encryption key in different places.

### Your own domain

1. Buy a domain, for example at Namecheap, Porkbun or Cloudflare.
2. In Render, open the site, then **Settings, Custom Domains**, and add it. Free sites can use one.
3. Where you bought it, add the records Render shows. For a main domain that is an ALIAS or ANAME record to your `.onrender.com` address, or an A record to the number Render gives. For `www` it is a CNAME. Remove any AAAA records.
4. When Render says it is verified, add `APP_URL` under **Environment** with the new address, for example `https://yourdomain.com`.
5. Add the new redirect address in every platform app you made. Old links lead to the new address by themselves, but people must sign in again and add the new link to their AI app. Mastodon needs nothing from you.

Do this before you ask Google and Meta for approval, because they check the address.

**Bluesky, Mastodon, Telegram and Discord need no keys.** They work as soon as the site is online. The steps below are only for the other platforms.

## The quickest start: one key for seven platforms

Upload-Post already has approved apps for Instagram, LinkedIn, Facebook, YouTube, Threads, X and Pinterest. With one key, their Connect buttons open the platform's real sign-in page and come back to Connectoo.

1. Open https://app.upload-post.com/api-keys, sign in and press **Generate New API Key**. Leave the allowed IP list empty, because a free Render site has no fixed address.
2. On the owner page, open **One key for seven platforms**, paste the key and press **Save**. Accounts already connected at Upload-Post appear by themselves.

What to know:

- By default only the owner can use the key. **Everyone who signs up** needs an Upload-Post plan that allows your own customers to connect. Each person uses one of its profiles, and all posts count towards its monthly number. Check their terms first.
- Connectoo never goes past the plan's profiles or posts, and it never asks other people for an Upload-Post key.
- Upload-Post receives the posts and holds the permissions for these accounts. The privacy page says so once the key is saved.
- X posts cannot contain links this way. TikTok is not included, because their free plan does not allow it.
- When you save a platform's own keys below, new accounts use those instead. Accounts already connected keep working.

The steps below are for a site that is free for everyone, using your own apps.

## 2. Google: sign-in and YouTube

1. Open https://console.cloud.google.com and create a project.
2. Under APIs & Services, enable **YouTube Data API v3**.
3. Fill in the consent screen: External, app name, your email, and the links `YOUR-SITE/privacy` and `YOUR-SITE/terms`.
4. Add the scopes `openid`, `email` and `https://www.googleapis.com/auth/youtube.force-ssl`.
5. Create an OAuth client of type **Web application** with these two redirect addresses:
   - `YOUR-SITE/connect/google-login/callback`
   - `YOUR-SITE/connect/youtube/callback`
6. Put the ID and secret in `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET`. Set `YOUTUBE_ENABLED=true` when you want to test YouTube.
7. Add yourself as a test user. While the app is in Testing, YouTube connections stop after 7 days.
8. To open YouTube to everyone, publish the app and submit it for verification.

Why we need `youtube.force-ssl` (for the form): *Users upload their own videos, read, answer and hide comments on their own channel, and like or comment on a video whose link they paste. Every one is shown to the user and sent only after they approve it. No narrower single permission covers comment replies.*

All users share 100 uploads a day until Google approves a higher quota.

## 3. LinkedIn

1. Create a LinkedIn company page if you do not have one.
2. Open https://www.linkedin.com/developers/apps and create an app linked to that page.
3. Under Products, add **Share on LinkedIn** and **Sign In with LinkedIn using OpenID Connect**.
4. Under Auth, add the redirect address `YOUR-SITE/connect/linkedin/callback`.
5. Fill in `LINKEDIN_CLIENT_ID` and `LINKEDIN_CLIENT_SECRET`.

LinkedIn connections last about 60 days. The site asks people to reconnect a week before.

## 4. Calendly

1. Open https://developer.calendly.com and create an OAuth app. Use **Sandbox** for localhost and **Production** for your real site.
2. Set the redirect address to `YOUR-SITE/connect/calendly/callback`.
3. Choose the scopes `users:read`, `event_types:read`, `scheduled_events:read` and `scheduling_links:write`.
4. Copy the ID and secret straight away, because Calendly shows them once. Fill in `CALENDLY_CLIENT_ID` and `CALENDLY_CLIENT_SECRET`.

## 5. Instagram

Instagram must be able to reach your site to collect photos, so posting works only from a public https address, not from localhost.

1. Switch your own Instagram to a Business or Creator account.
2. Open https://developers.facebook.com, create an app, and add Instagram with **API setup with Instagram login**.
3. Under business login settings, add the redirect address `YOUR-SITE/connect/instagram/callback`.
4. Put the **Instagram** app ID and secret (not the Meta app ID) in `INSTAGRAM_CLIENT_ID` and `INSTAGRAM_CLIENT_SECRET`.
5. Add your own Instagram account to the app and test.
6. To open it to everyone, complete Business Verification, then request Advanced Access in App Review. Meta may also ask for Tech Provider verification. Use `YOUR-SITE/data-deletion` as the data deletion address.

Reasons for the form:
- `instagram_business_basic`: *Shows which account is connected and lists the user's own posts so they can see comments.*
- `instagram_business_content_publish`: *Publishes a photo or video that the user wrote or reviewed and approved.*
- `instagram_business_manage_comments`: *Shows comments on the user's own posts, sends replies the user approved, and hides a comment when the user presses Hide.*

### Facebook Pages

Facebook lets apps post to Pages, not to personal profiles.
1. At https://developers.facebook.com, create an app that can manage Pages and add **Facebook Login**.
2. Add the redirect address `YOUR-SITE/connect/facebook/callback`.
3. Ask for `pages_show_list`, `pages_read_engagement`, `pages_read_user_content`, `pages_manage_posts` and `pages_manage_engagement`.
4. Paste the app ID and app secret on the owner page. It works for people you add to the app until Meta approves it.

### Threads

1. At https://developers.facebook.com, create an app with the use case **Access the Threads API**.
2. Add the redirect address `YOUR-SITE/connect/threads/callback`.
3. Turn on `threads_basic`, `threads_content_publish`, `threads_read_replies`, `threads_manage_replies` and `threads_manage_insights`.
4. Put the **Threads** app ID and secret in `THREADS_CLIENT_ID` and `THREADS_CLIENT_SECRET`, or paste them on the owner page.
5. Add your own Threads account as a tester. Everyone else must wait for Meta's review.

## TikTok and Pinterest

- **TikTok:** at https://developers.tiktok.com create an app with **Login Kit** and the **Content Posting API**, the redirect address `YOUR-SITE/connect/tiktok/callback` and the permissions `user.info.basic` and `video.upload`. Videos arrive in the person's TikTok inbox. They add the words and post there.
- **Pinterest:** at https://developers.pinterest.com create an app with the redirect address `YOUR-SITE/connect/pinterest/callback`. With trial access only you can see the Pins, so ask for standard access. People reconnect every 30 days.

## 6. X (optional, costs money)

X charges **you**, not your users: about $0.015 per post when this was written, plus about $0.01 when someone connects. Check https://docs.x.com/x-api/getting-started/pricing first.

1. Open https://console.x.com, create an app and set up user authentication as a **Web App**, with read and write access.
2. Add the redirect address `YOUR-SITE/connect/x/callback`.
3. Add a small amount of credit, **turn auto-recharge off and set a spending limit**. This is your real safety net.
4. Fill in `X_CLIENT_ID` and `X_CLIENT_SECRET`. Connectoo stops after `X_MONTHLY_POSTS` posts in 30 days (200, about $3, unless you change it) and 3 per person a day.

Posts with links are blocked because X charges about $0.20 for each one.

## 7. Sign-in codes by email (do this first)

With this on, people type their email, enter a 6-digit code and are in. Without it, they choose a password after typing their email, and nobody can reset a forgotten password.

1. Make a free account at brevo.com, add your own email address under Senders and confirm it.
2. Create an API key there. Do not block unknown IP addresses for API keys, because free servers change theirs.
3. Open `YOUR-SITE/setup`, then **Sign-in codes by email**. Paste the address and the key, save, and send yourself a test.

If you have your own domain, `RESEND_API_KEY` from resend.com works too.

## Getting approved for everyone

[REVIEW.md](REVIEW.md) has every text, reason and video script to copy.

## Short video script

Record your screen, with the address bar visible:
1. Open the site and sign in. Show the privacy policy link.
2. Press Connect and show the full permission page, then press Allow.
3. Write a post, add a photo or video, and press Post now. Open the result on the platform.
4. Open Inbox, answer one, and show the reply on the platform.
5. Connect an AI app, let it write a draft, and show that it waits for approval.
6. Press Disconnect, then show Delete my account.

## Share it

Send people to `YOUR-SITE/install`. It explains how to put the app on a phone or computer and how to add it to their AI app.

## Before you tell the world

- [ ] A legal professional has checked the privacy policy and terms
- [ ] A security professional has reviewed the site
- [ ] You have made one real post on each platform you switched on
- [ ] You have tried one real like, comment and share on LinkedIn and YouTube
- [ ] Backups work, and you have practised restoring one
- [ ] You know the emergency stop: **Owner setup**, then Emergency stop
