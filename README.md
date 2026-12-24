# Friendship Awards

A small, persistent awards ceremony app built with React, TypeScript, Vinext, Cloudflare D1, and R2.

## Accounts and ceremonies

Any signed-in account can create or join ceremonies and switch between them. Creating a ceremony makes that account its organizer and grants access to its **Settings**, including invitations, voting controls, and results release. Logged-out visitors can open an invitation or sign in from the introduction.

The top-left title returns to the active stage of the current award. Each browser remembers the last selected award for each account in an HttpOnly cookie for one year. Award and invitation links take priority. Reopening the app restores the saved award only if the account still belongs to it.

An organizer can permanently remove their ceremony in **Settings → Delete award**. Confirming removes its categories, nominations, votes, memberships, and invitation links. Its attached files are queued for deletion from storage.

The optional six starter categories belong to the new ceremony. Categories, entries, ballots, statistics, memberships, and admin actions are scoped to each ceremony. Existing records from the original single ceremony remain associated with ceremony 1 through the legacy category fallback. After upgrading an existing single-ceremony database, run the separate data backfill in `scripts/backfill-legacy-members.sql` once to retain its existing members. Schema migrations preserve existing data.

The interface supports English and German. It uses the first supported browser language, defaults to English, and remembers an explicit choice from the header. The starter categories follow the interface language. User-entered names and nominations are displayed as written.

Participants see only the current menu step: **Nomination**, **Voting**, or **The Ceremony**. During nomination they also see **My submissions**. Their view advances automatically when the host starts voting or the deadline passes. Admins see the same active steps, with **Settings** as an additional menu option. Future and completed steps stay hidden for everyone.

In **Settings → Review nominations**, the organizer can view submissions grouped by category. Until voting starts, they can permanently delete a nomination and its attachment or mark it as a **Duplicate**. Duplicates remain labeled in **My submissions** and are excluded from ballots and results. Once voting starts, review is read-only.

The host chooses categories with eligible entries, sets **Votes per person** for each selected category, and starts voting with a deadline in local time. One vote is the default. Each vote goes to a different entry, and members can change their picks until the deadline. Starting voting closes nominations and locks the limits. The voting overview defaults to **Votes left**, including partially completed categories. Choose **Completed** or **All categories** to revisit votes.

After voting ends, the host can present results privately and share them with everyone. The presentation reveals the available podium places from third to first. Entries tied on votes share a place and appear on successive screens. Long nominations use as many pages as the text needs. Videos start automatically on reveal and loop until you leave the result. If the browser blocks sound, playback starts muted and you can unmute the video using its controls. Confetti celebrates third and second place, and fireworks celebrate first. Press Space or Enter to advance through results. Use the arrow keys to navigate and Escape to leave. The top-right controls toggle fullscreen or exit the presentation.

All dialogs render validation and request errors inside the native modal, where they remain visible above its backdrop. Nomination drafts are preserved after errors.

## Invitations

Admins can use **Settings → Invite your friends → Create invitation link**. The resulting link can be copied or opened in an email draft using **Email invitation**; the user chooses recipients and sends it from their email app.

The link previews only the ceremony name while signed out, with **Create account & join ceremony** as the primary action. Existing account holders can sign in instead. Email registration and sign-in automatically accept the invitation, keep the destination ceremony, and then replace the invitation URL with the normal ceremony URL. The configured Google/Apple flows retain and accept invitations too.

Invitation tokens are random, stored as SHA-256 hashes, and can only be created by that ceremony's admin. A link is reusable so it can be shared with the group. The public preview never exposes nominations or ballots. Only Settings for the active ceremony can generate its links.

## Release and deploy a new version

[Production](https://awards.nic-dorner.ch) runs the standalone Node container with SQLite and private uploads on a persistent volume. Publishing an image and deploying it are separate steps. You can deploy a published version without pushing to the infrastructure repository.

### 1. Publish the image

Commit and push the changes you want to release to `main`. Pull requests and pushes to `main` build the Docker image and run the tests. Once the checks pass, choose an unused stable tag in the form `vMAJOR.MINOR.PATCH`. The following example uses `v0.1.1`.

```sh
git switch main
git pull --ff-only origin main
git log -1 --oneline
```

Check that the displayed commit is the one you want, then tag it and push the tag. Uncommitted edits are excluded. The tag supplies the image version, so you can leave `package.json` unchanged.

```sh
git tag -a v0.1.1 -m "Release Awards 0.1.1"
git push origin v0.1.1
```

Wait for [Test and release Awards](https://github.com/spiderpig36/awards/actions/workflows/release.yml) to finish. It tests the container, publishes `ghcr.io/spiderpig36/awards:0.1.1` and records its full image reference with a SHA-256 digest in [GitHub Releases](https://github.com/spiderpig36/awards/releases). Use a new tag for fixes to an already published version.

### 2. Deploy the release in Argo CD

1. From the infrastructure checkout, run `.venv/bin/python scripts/infra.py tunnel argocd` and keep the terminal open.
2. Open [Argo CD](https://localhost:8443), select **awards**, and open **Details → Parameters → Kustomize images**. Save a copy of the current image reference for rollback. Keep the Git target revision on `main`.
3. Set the image named `awards` to the full reference from the new GitHub Release, including its digest. Replace the entire old reference. For example, the tag-only override is `awards=ghcr.io/spiderpig36/awards:0.1.1`. If the override is missing, add it under `spec.source.kustomize.images` in the Application YAML.
4. Save the Application. Automatic sync starts the rollout. The single app pod briefly stops while the replacement opens the same volume and applies pending database migrations.
5. Wait for **Synced** and **Healthy**. Verify the running image, check that [the health endpoint](https://awards.nic-dorner.ch/api/health) returns `{"status":"ok"}`, and open the app. Close the tunnel with Ctrl+C.

To roll back, restore the previous full image reference in Argo CD and repeat the health checks. An image rollback leaves database migrations and uploads in place. Check schema compatibility before reverting.

## Local development

Requires Node 22.13 or newer.

```sh
npm ci
npm run build
node --import ./scripts/sites-env.mjs ./node_modules/wrangler/bin/wrangler.js d1 execute DB --local --config dist/server/wrangler.json --persist-to .wrangler/state --file drizzle/0000_clear_maverick.sql
node --import ./scripts/sites-env.mjs ./node_modules/wrangler/bin/wrangler.js d1 execute DB --local --config dist/server/wrangler.json --persist-to .wrangler/state --file drizzle/0001_cooing_shriek.sql
node --import ./scripts/sites-env.mjs ./node_modules/wrangler/bin/wrangler.js d1 execute DB --local --config dist/server/wrangler.json --persist-to .wrangler/state --file drizzle/0002_outgoing_solo.sql
node --import ./scripts/sites-env.mjs ./node_modules/wrangler/bin/wrangler.js d1 execute DB --local --config dist/server/wrangler.json --persist-to .wrangler/state --file drizzle/0003_stiff_shatterstar.sql
node --import ./scripts/sites-env.mjs ./node_modules/wrangler/bin/wrangler.js d1 execute DB --local --config dist/server/wrangler.json --persist-to .wrangler/state --file drizzle/0004_magenta_calypso.sql
node --import ./scripts/sites-env.mjs ./node_modules/wrangler/bin/wrangler.js d1 execute DB --local --config dist/server/wrangler.json --persist-to .wrangler/state --file drizzle/0005_entry_description.sql
node --import ./scripts/sites-env.mjs ./node_modules/wrangler/bin/wrangler.js d1 execute DB --local --config dist/server/wrangler.json --persist-to .wrangler/state --file drizzle/0006_duplicate_nominations.sql
npm run dev
```

The development server prints its loopback address, normally `http://localhost:5173`. For a new database, apply the migrations above in order. For an existing database, apply only unapplied migrations, then run the legacy membership backfill with the same D1 command and `--file scripts/backfill-legacy-members.sql`. Subsequent schema changes use `npm run db:generate` and new, unapplied migration files. Production data and local development data are separate.

The checked-in `.openai/hosting.json` identifies the private Sites deployment. Sites provisions D1 and R2 and applies the packaged schema migrations. The starter's Sites build integration and dispatch-owned authentication routes are preserved. The app's requested password and Google/Apple account system is an additional application identity layer; it does not change the hosting audience. Sharing the private Site with guests is a separate hosting access choice.

## Google and Apple sign-in

Email/password authentication is functional immediately. Provider buttons are explicitly unavailable until configured, rather than simulating successful sign-in.

Set the following runtime secrets with the Sites environment-variable tools for production, or in an ignored `.dev.vars` file for local development. Never commit keys.

| Provider | Runtime variables                                                       | Registered callback                      |
| -------- | ----------------------------------------------------------------------- | ---------------------------------------- |
| Google   | `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`                              | `https://YOUR-SITE/auth/google/callback` |
| Apple    | `APPLE_CLIENT_ID`, `APPLE_TEAM_ID`, `APPLE_KEY_ID`, `APPLE_PRIVATE_KEY` | `https://YOUR-SITE/auth/apple/callback`  |

For Google, create an OAuth web client and register the callback exactly.

For Apple, use **Certificates, Identifiers & Profiles** with a paid Apple Developer Program membership. Enable Sign in with Apple on the primary App ID, create a Services ID associated with it, and register the app's domain and exact HTTPS return URL shown above. Apple requires a domain name for the return URL. Use the deployed HTTPS site or an HTTPS development hostname for the flow. [Developer Program membership](https://developer.apple.com/programs/whats-included/) · [Apple web setup](https://developer.apple.com/help/account/capabilities/configure-sign-in-with-apple-for-the-web) · [Return URL requirements](https://developer.apple.com/documentation/SigninwithAppleRESTAPI/Generate-and-validate-tokens)

Create a Sign in with Apple key for the same primary App ID. Set `APPLE_CLIENT_ID` to the Services ID, `APPLE_TEAM_ID` to the Team ID from Membership details, `APPLE_KEY_ID` to the new key ID, and `APPLE_PRIVATE_KEY` to the contents of the downloaded `.p8` file, including its header and footer. The private key accepts actual newlines or escaped `\n` sequences. Apple returns via `form_post`, and the app generates the client secret from the private key at runtime. [Apple private key setup](https://developer.apple.com/help/account/capabilities/create-a-sign-in-with-apple-private-key)

The server exchanges authorization codes, verifies RS256 signatures against official JWKS endpoints, and checks issuer, audience, expiry, issued-at time, and single-use nonce. Google also uses PKCE. State is single-use, expires after ten minutes, and is bound to an HttpOnly browser cookie.

A unique `(provider, subject)` maps an external identity to a local account. Existing email accounts are never silently merged. Sign in using the existing method, then choose **Account → Linked accounts** to attach the provider while preserving nominations and votes. Linking requires the initiating app session to remain valid.

Provider sign-in requires credentials from your Google Cloud and Apple Developer accounts. It cannot be verified end to end until those credentials and authorized callback URLs exist.

References: [Google OpenID Connect](https://developers.google.com/identity/openid-connect/openid-connect), [Apple environment configuration](https://developer.apple.com/documentation/signinwithapple/configuring-your-environment-for-sign-in-with-apple), [Apple user verification](https://developer.apple.com/documentation/signinwithapple/verifying-a-user).

## Nomination formats and uploads

Select any combination of Text, Image and Video when proposing a category. Both category and nomination descriptions are optional. Each nomination requires a nominee.

- **Text only** requires nomination text and has no upload or separate title.
- **Text with Image or Video, or both** uses one required **Title/Nomination Text** field. A single file of an enabled type is optional. The ceremony displays the shared field in large gold type, with the description in smaller type below, whether or not a file was attached.
- **Image or Video without Text** requires a title and exactly one file of an enabled type.

The form and API enforce the same format rules. Uploads are limited to one file per nomination, up to 25 MB. Supported formats are JPEG, PNG, GIF, WebP, MP4, and MOV. Byte signatures and ownership are validated on the server. Files are stored in R2 and served through authenticated routes with byte-range support. Browser playback depends on the codec inside a video; there is no transcoding service.

During nomination, only the submitter and the ceremony admin can read an entry or its media. During voting, joined participants can read selected categories' entries. An admin in another ceremony does not gain access. Unselected entries remain private. Unsubmitted files stay staged; automatic orphan cleanup is not included.

## Verification

```sh
npx tsc --noEmit
npm run build
```

The integration test runs against the compiled Worker and a separate, initially empty local database. It creates disposable accounts and files, leaves the ordinary preview and production ceremony untouched, and waits about one minute to exercise the actual voting deadline.

```sh
node --import ./scripts/sites-env.mjs ./node_modules/wrangler/bin/wrangler.js d1 execute DB --local --config dist/server/wrangler.json --persist-to .wrangler/friendship-tests --file drizzle/0000_clear_maverick.sql
node --import ./scripts/sites-env.mjs ./node_modules/wrangler/bin/wrangler.js d1 execute DB --local --config dist/server/wrangler.json --persist-to .wrangler/friendship-tests --file drizzle/0001_cooing_shriek.sql
node --import ./scripts/sites-env.mjs ./node_modules/wrangler/bin/wrangler.js d1 execute DB --local --config dist/server/wrangler.json --persist-to .wrangler/friendship-tests --file drizzle/0002_outgoing_solo.sql
node --import ./scripts/sites-env.mjs ./node_modules/wrangler/bin/wrangler.js d1 execute DB --local --config dist/server/wrangler.json --persist-to .wrangler/friendship-tests --file drizzle/0003_stiff_shatterstar.sql
node --import ./scripts/sites-env.mjs ./node_modules/wrangler/bin/wrangler.js d1 execute DB --local --config dist/server/wrangler.json --persist-to .wrangler/friendship-tests --file drizzle/0004_magenta_calypso.sql
node --import ./scripts/sites-env.mjs ./node_modules/wrangler/bin/wrangler.js d1 execute DB --local --config dist/server/wrangler.json --persist-to .wrangler/friendship-tests --file drizzle/0005_entry_description.sql
node --import ./scripts/sites-env.mjs ./node_modules/wrangler/bin/wrangler.js d1 execute DB --local --config dist/server/wrangler.json --persist-to .wrangler/friendship-tests --file drizzle/0006_duplicate_nominations.sql
node --import ./scripts/sites-env.mjs ./node_modules/wrangler/bin/wrangler.js dev --config dist/server/wrangler.json --local --persist-to .wrangler/friendship-tests --ip 127.0.0.1 --inspector-port 0 --port 8788
```

In another terminal:

```sh
node --test tests/rules.test.mjs tests/ceremony.test.mjs
```

Use a fresh test state directory for a second run. Tests cover account-first invitation acceptance, signed-in creation, admin-only invitation generation, reusable links, private invitation previews, invalid links, multi-select category validation, public account creation, independent ceremonies, ceremony-specific admin roles, membership, CSRF, proposals, unique upvotes, combined titles and nomination text, optional descriptions, required and optional uploads, asset ownership, range requests, entry visibility, ceremony isolation, selected ballots, changeable votes, private tallies, deadlines, shared ties, logout, password login, and phase-specific participant menus.

Sessions use opaque tokens stored as SHA-256 digests, HttpOnly cookies, and a thirty-day expiry. Passwords use salted PBKDF2-SHA256 with 100,000 iterations, the Workers Web Crypto limit. Authentication, proposals, entries, and uploads have database-backed rate limits. No password recovery or email-delivery service is configured.
