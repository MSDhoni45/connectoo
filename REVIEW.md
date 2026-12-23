# Open Connectoo to everyone, for free

Copy and paste from this page. `YOUR-SITE` is your web address, for example `https://yourdomain.com`.

| Platform | Who must approve it | What they check |
|---|---|---|
| LinkedIn, Calendly | Nobody extra | Works for everyone once the keys are saved |
| Instagram, Facebook, Threads | Meta | Your business, that your app serves other people, and each permission |
| YouTube | Google | Your domain, a video, and a reason for the permission |

## Before you apply

1. **Use your own domain.** Google asks you to prove you own the domain your pages are on.
2. On the owner page, open **Your name on the legal pages** and fill in your name and contact email. An empty name can get you refused.
3. Have the privacy policy and terms checked, then ask Claude to remove the word "Draft" from both pages.
4. Save the platform's keys and leave **Who can connect?** on **Only me and test accounts**.
5. Connect your own account and use every feature once. Meta wants at least one successful use of each permission.
6. Open **Test account for Meta and Google** and make one. Put its name and password only in the application form.

## Meta: Instagram, Facebook and Threads

Do these in your app at https://developers.facebook.com/apps:

1. **Business verification.** If Meta cannot find your business, it may ask for official papers such as a business licence. Meta says a decision can take up to 14 business days.
2. **Access verification (Tech Provider).** Say that your app is used by other businesses and people. Use the text below.
3. **App Review.** Ask for **Advanced Access** to each permission, with its text and its video.

| Field | What to enter |
|---|---|
| App name | Connectoo |
| App icon | `YOUR-SITE/icon-512.png` (check the size Meta asks for) |
| Privacy policy | `YOUR-SITE/privacy` |
| Terms | `YOUR-SITE/terms` |
| Data deletion | `YOUR-SITE/data-deletion` |
| Website | `YOUR-SITE` |

**What the app does**

> Connectoo is a free tool that lets people and small businesses write, plan and publish posts to their own social media accounts, and answer comments on them, from one place. People sign in, connect their own account through Meta's sign-in page, and approve every post before it goes out. They can also let an AI assistant prepare drafts. A draft is never published until the person approves it on our website. Connectoo does not sell data, show ads, or use platform data for anything else.

**Why it is a Tech Provider**

> Other businesses and creators sign in to Connectoo and connect accounts that they own. Connectoo acts only on their instructions: it publishes posts they approve, shows comments on their own posts and sends replies they write or approve. They can disconnect or delete everything at any time.

**How to test it**

> 1. Open YOUR-SITE. Type the test account name in the email box, press "Continue with email" and enter the password.
> 2. Open Accounts and press Connect on the platform. Sign in with your own test account and allow access.
> 3. Open Create, choose the account, add a photo, write a caption and press Post now.
> 4. Open Inbox to see comments on that account's posts. Reply to one, then press Hide on another.
> 5. Open Insights to see the numbers.
> 6. Open Accounts and press Disconnect.

### Reasons for each permission

**Instagram**

- `instagram_business_basic`: Shows the person which Instagram account is connected, with its name and follower count, and lists their own posts so they can see comments and results.
- `instagram_business_content_publish`: Publishes a photo, several photos, a Reel or a Story that the person wrote or checked, only after they press Post now or Approve and post, or at the time they chose.
- `instagram_business_manage_comments`: Shows comments on the person's own posts, sends replies they wrote or approved, adds a first comment if they typed one, and hides a comment when they press Hide.

**Facebook Pages**

- `pages_show_list`: Shows the Pages the person manages, so they can choose where to post.
- `pages_read_engagement`: Reads the Page's own posts with their likes, comments and shares, to show the person how each post did.
- `pages_read_user_content`: Shows comments that visitors leave on the Page's posts, so the person can answer them.
- `pages_manage_posts`: Publishes text, photos or a video to the Page after the person approves it.
- `pages_manage_engagement`: Sends replies the person wrote or approved, and hides a comment when they press Hide.

**Threads**

- `threads_basic`: Shows which Threads account is connected and reads the person's own posts.
- `threads_content_publish`: Publishes a post the person approved.
- `threads_read_replies`: Shows replies to the person's own posts.
- `threads_manage_replies`: Sends replies the person approved, and hides a reply when they press Hide.
- `threads_manage_insights`: Shows views, likes, replies and reposts of the person's own posts.

### One video for each permission

Use English on the site, show the address bar, and record the whole path without cuts. Always start signed out: sign in, press **Connect**, show the full permission page and press **Allow**. Then:

| Permission | Show this |
|---|---|
| Basic, show list | The connected account's name, then Insights |
| Publish | Add a photo, write a caption with hashtags, press Post now, then open the live post on the platform |
| Comments and replies | A comment written from another account, your reply in Connectoo, the reply on the platform, then Hide |
| Insights and engagement | The numbers in Connectoo, then the same post on the platform |

## Google: YouTube

Do these at https://console.cloud.google.com:

1. Prove that you own your domain in Google Search Console, with the same Google account.
2. On the consent screen, enter `YOUR-SITE`, `YOUR-SITE/privacy` and `YOUR-SITE/terms`, and add your domain as an authorised domain.
3. Add only this YouTube permission: `https://www.googleapis.com/auth/youtube.force-ssl`.
4. Press **Publish app**, then send it for verification. Google expects about 10 days for this kind of permission. Until then at most 100 people can connect.

**Why the app needs the permission**

> Connectoo uploads videos that the person chose and approved, with their title, description and visibility. It shows comments on the person's own channel, sends replies they wrote or approved, removes a comment from public view when they press Hide, and likes or comments on a video when they approve it. It shows the views, likes and comments of their own videos. youtube.upload only allows uploads, and youtube.readonly cannot reply to or hide comments, so neither covers these features.

**Video (upload it to YouTube as unlisted)**

Show the site and its address, the full Google consent page in English with the app name, then an upload, a reply to a comment, a hidden comment, a like, the numbers, and Disconnect.

YouTube also shares one daily allowance between everyone on the site. When you need more, fill in the YouTube API Services audit form.

## When you are approved

On the owner page, open the platform, set **Who can connect?** to **Everyone. It is approved** and press **Save**. The Connect button appears for everyone straight away.

If you are refused, the answer names the permission and the reason. Fix that one part and send it again.
