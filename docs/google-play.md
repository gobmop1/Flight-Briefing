# Publishing Clearway on Google Play

Clearway goes on Google Play as a **Trusted Web Activity (TWA)**: a small Android app that opens your live Clearway server full screen, with no browser bar. Updates to the server reach Android users immediately. You only upload a new Android build to change the app's name, icon or package.

Plan on: 1 to 2 hours of setup, plus 14 days of closed testing if you use a new personal developer account, plus Google's review (usually a few days).

## 1. Put the server online

The Android app opens your server, so it must be live on HTTPS first.

1. Deploy the repository to a Node host (Node 22.13 or later) with a persistent disk for `data/`. Use your own domain if you have one: the Android app is tied to it.
2. Set these environment variables (see `.env.example`):
   - `PUBLIC_URL=https://your-domain`, `COOKIE_SECURE=1`
   - `OPERATOR_NAME`, `CONTACT_EMAIL`, `PRIVACY_UPDATED`: shown on the privacy and account-deletion pages
   - `SMTP_URL`, `MAIL_FROM`: password-reset email
   - `VAPID_SUBJECT`: push notifications
   - `ANTHROPIC_API_KEY`: AI assistant (optional)
   - `FAA_NOTAM_CLIENT_ID`, `FAA_NOTAM_CLIENT_SECRET`, `OPENAIP_API_KEY`: NOTAMs and airspace (optional)
3. Run `npm run airports` on the server once.
4. Check in a browser:
   - `https://your-domain/`: sign up, create a briefing
   - `https://your-domain/privacy` and `https://your-domain/delete-account`: no "Server setup incomplete" box
   - `https://your-domain/manifest.webmanifest`: loads

## 2. Build the Android app with PWABuilder

1. Go to https://www.pwabuilder.com, enter `https://your-domain` and start.
2. Choose **Package for stores**, then **Android**, then **Google Play**. Open **Options**:
   - **Package ID**: for example `com.yourname.clearway`. It is permanent once published.
   - **App name** `Clearway Flight Briefing`, **launcher name** `Clearway`.
   - **Version code** `1`, version name `1.0.0`.
   - **Notification delegation**: on (push notifications work through it).
   - **Signing key**: **Create new**. Fill in your name and organization.
3. Download the zip. It contains:
   - `*.aab`: the file you upload to Google Play
   - `*.apk`: for installing on your own phone to test
   - `signing.keystore` and `signing-key-info.txt`: your **upload key** and its passwords. Back them up somewhere safe. You need them for every future update.
   - `assetlinks.json`: holds the key fingerprint for the next step

## 3. Link the app to your website

This removes the browser bar and proves the app and site belong together.

1. Set `ANDROID_PACKAGE_NAME` to your package ID.
2. Set `ANDROID_SHA256_FINGERPRINTS` to the `sha256_cert_fingerprints` value from the downloaded `assetlinks.json`.
3. Redeploy and open `https://your-domain/.well-known/assetlinks.json` to check it shows your package and fingerprint.

You will add a second fingerprint after the first upload (step 6).

## 4. Create the Google Play developer account

1. Sign up at https://play.google.com/console ($25 one-time fee, identity verification).
2. **Personal** accounts created after 13 November 2023 must run a closed test with at least 12 testers for 14 days before going to production. **Organization** accounts (need a D-U-N-S number) skip that.

## 5. Create the app and fill in the listing

In Play Console choose **Create app**: name `Clearway Flight Briefing`, default language, **App**, **Free**.

**Store listing** (Grow, Store presence, Main store listing). Texts are in `store/listing.md`, graphics in `store/`:
- App icon: `store/play-icon-512.png`
- Feature graphic: `store/feature-graphic.png`
- Phone screenshots: `store/phone-*.png` (they use the preview's illustrative sample data. Retake them from your live server if you prefer, with `node scripts/store-assets.cjs`.)
- Category: **Weather**. Contact email and privacy policy URL `https://your-domain/privacy`.

**App content** (Policy, App content):
- **Privacy policy**: `https://your-domain/privacy`
- **App access**: all functionality needs an account, so give reviewers a working test account (email and password) on your server.
- **Ads**: no ads.
- **Content rating**: complete the questionnaire. Choose "All other app types". Clearway has no violence, sexual content, gambling or user-to-user communication, so the rating should come out at the lowest level.
- **Target audience**: 18 and over. This keeps it out of the Families programme. It's a tool for pilots.
- **News app**: no. **Government app**: no. **Financial features**: none. **Health**: none.
- **Data safety**: see below.
- **Account deletion**: in-app (Profile, Delete account) plus the web link `https://your-domain/delete-account`.
- **AI-generated content**: the assistant generates answers, and each answer has **Report this answer**, which Google's AI content policy requires. Reports are stored on the server and emailed to `CONTACT_EMAIL`.

### Data safety answers

You are responsible for these answers. This is what the code does as shipped:

| Data type | Collected | Shared | Purpose | Optional |
|---|---|---|---|---|
| Personal info: Email address | Yes | No | Account management, App functionality | Required |
| Personal info: Name | Yes | No | App functionality | Optional |
| Photos: profile picture | Yes | No | App functionality | Optional |
| App activity: Other user-generated content (saved briefings, favourite airports, reported AI answers) | Yes | No | App functionality | Required for saving |
| Device or other IDs: push notification address | Yes | No | App functionality (notifications) | Optional |
| Messages: questions to the AI assistant | Yes, sent to Anthropic to generate the answer | No (Anthropic processes it for you as a service provider) | App functionality | Optional |

- Location, contacts, financial, health, files, calendar, audio, web history: **not collected**. Airports are what the pilot types, not device location.
- Data is **encrypted in transit**: yes (HTTPS).
- Users **can request deletion**: yes.
- No data is used for advertising or analytics.

## 6. Upload and test

1. **Testing, Closed testing**: create a track, add testers (an email list or Google Group, at least 12 for a new personal account), upload the `.aab` and roll out.
2. After the first upload, open **Test and release, Setup, App signing**. Copy the **SHA-256 of the App signing key certificate**. Add it to `ANDROID_SHA256_FINGERPRINTS`, comma-separated after the upload key's fingerprint, and redeploy. Without it, the app installed from Play shows a browser bar.
3. Install from the Play test link on a phone. Check:
   - no browser bar
   - sign-in
   - creating a briefing
   - notifications (Profile, Push notifications on this device, Test)
   - account deletion
4. Keep at least 12 testers opted in for 14 days, then use **Apply for production** in the dashboard and answer the questions about your test.

## 7. Release

**Production, Create new release**, add the same `.aab`, write release notes, send for review. When approved, it goes live.

## Updating later

- **App behaviour and content**: deploy the server. No Play update is needed.
- **Name, icon, package settings**: rebuild in PWABuilder with **Use mine** for the signing key (your `signing.keystore`) and a higher version code, then upload a new release.
