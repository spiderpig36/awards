import assert from "node:assert/strict";
import test from "node:test";

const origin = process.env.TEST_ORIGIN || "http://127.0.0.1:8788";

/** Creates an isolated HTTP client with its own account and selected ceremony.
 * @returns Client with ceremony selection, API requests, and protected media access.
 */
function client() {
  const cookies = new Map();
  let selection = "";
  /** Builds the request cookie header from the session and award preferences.
   * @returns Cookie pairs retained by this browser.
   */
  function cookieHeader() {
    return [...cookies.values()].join("; ");
  }
  return {
    /** Selects a ceremony for subsequent requests.
     * @param id Ceremony identifier.
     */
    select(id) {
      selection = id ? `?award=${id}` : "";
    },
    /** Selects an invitation for registration or sign-in.
     * @param link Generated invitation URL.
     */
    invite(link) {
      selection = new URL(link).search;
    },
    /** Sends a request and retains any returned app session.
     * @param path API action.
     * @param values Optional JSON or multipart payload.
     * @param expected Expected HTTP status or allowed statuses for concurrent requests.
     * @param customOrigin Optional Origin override for CSRF checks.
     * @returns Parsed response payload.
     */
    async request(path, values, expected = 200, customOrigin = origin) {
      const response = await fetch(`${origin}/api/${path}${selection}`, {
        method: values === undefined ? "GET" : "POST",
        headers: {
          Cookie: cookieHeader(),
          Origin: customOrigin,
          ...(values instanceof FormData
            ? {}
            : { "Content-Type": "application/json" }),
        },
        body:
          values === undefined
            ? undefined
            : values instanceof FormData
              ? values
              : JSON.stringify(values),
      });
      assert.match(
        response.headers.get("content-type") ?? "",
        /application\/json/,
        `${path} returned HTTP ${response.status} instead of a JSON response`,
      );
      const result = await response.json();
      assert.ok(
        [expected].flat().includes(response.status),
        `${path}: ${JSON.stringify(result)}`,
      );
      for (const header of response.headers.getSetCookie()) {
        const pair = header.split(";")[0];
        const name = pair.split("=")[0];
        if (header.includes("Max-Age=0")) cookies.delete(name);
        else cookies.set(name, pair);
      }
      return result;
    },
    /** Reads an asset using this client's session.
     * @param id Asset identifier.
     * @param headers Additional media headers.
     * @returns Raw response for access and range assertions.
     */
    async media(id, headers = {}) {
      return fetch(`${origin}/api/media/${id}`, {
        headers: { Cookie: cookieHeader(), ...headers },
      });
    },
  };
}

/** Creates a multipart image or video fixture with the corresponding byte signature.
 * @param kind Fixture format.
 * @param size Optional file size in bytes, including the signature.
 * @returns Multipart file upload.
 */
function fileForm(kind = "image", size) {
  const form = new FormData();
  const image = Buffer.from(
    "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aWQAAAABJRU5ErkJggg==",
    "base64",
  );
  const video = Buffer.from(
    "000000186674797069736f6d0000020069736f6d69736f32",
    "hex",
  );
  const content = kind === "image" ? image : video;
  const padding = Buffer.alloc((size ?? content.length) - content.length);
  form.set(
    "file",
    new Blob([content, padding], {
      type: kind === "image" ? "image/png" : "video/mp4",
    }),
    kind === "image" ? "memory.png" : "clip.mp4",
  );
  return form;
}

/** Exercises optional uploads, shared titles, descriptions and voting in mixed categories.
 * @param host Client signed into a separate, empty award.
 * @returns Resolves after checking saved entries and their ballot.
 */
async function mixedNominations(host) {
  const types = ["video", "text", "image"];
  await host.request("categories", { title: "Any format", types });
  await host.request("categories", {
    title: "Media",
    types: ["image", "video"],
  });
  const { categories } = await host.request("state");
  const mixed = categories.find((category) => category.title === "Any format");
  const media = categories.find((category) => category.title === "Media");
  assert.deepEqual(mixed.types, types);
  assert.equal(mixed.description, "");
  const base = { categoryId: mixed.id, nominee: "Pat" };
  const image = await host.request("upload", fileForm(), 201);
  const video = await host.request("upload", fileForm("video"), 201);
  await host.request("entries", { ...base, description: "Only context" }, 400);
  await host.request(
    "entries",
    { ...base, text: " ", assetIds: [image.id] },
    400,
  );
  await host.request(
    "entries",
    {
      ...base,
      text: "A little bit of everything",
      assetIds: [image.id, video.id],
    },
    400,
  );
  await host.request("entries", {
    ...base,
    text: "Just words",
    description: "A quiet day",
  });
  await host.request("entries", {
    ...base,
    text: "A photo finish",
    assetIds: [image.id],
    description: "At the park",
  });
  await host.request("entries", {
    ...base,
    title: "On film",
    assetIds: [video.id],
  });
  const mediaEntry = { ...base, categoryId: media.id, title: "Media only" };
  await host.request("entries", { ...mediaEntry, text: "No file" }, 400);
  const otherVideo = await host.request("upload", fileForm("video"), 201);
  await host.request("entries", { ...mediaEntry, assetIds: [otherVideo.id] });
  await host.request("admin/start", {
    categoryIds: [mixed.id, media.id],
    endsAt: Date.now() + 90000,
  });
  const { entries } = await host.request("state");
  const photo = entries.find((entry) => entry.kind === "image");
  assert.equal(photo.text, "A photo finish");
  assert.equal(photo.title, "");
  assert.equal(photo.description, "At the park");
  assert.equal(photo.assets[0].id, image.id);
  const words = entries.find((entry) => entry.kind === "text");
  assert.equal(words.text, "Just words");
  assert.equal(words.description, "A quiet day");
  assert.equal(words.assets.length, 0);
  const film = entries.find((entry) => entry.text === "On film");
  assert.equal(film.kind, "video");
  assert.equal(film.description, "");
  assert.equal(
    entries.find((entry) => entry.categoryId === media.id).title,
    "Media only",
  );
  await host.request("vote", { entryId: photo.id });
  await host.request("admin/close", {});
  const results = await host.request("state");
  assert.equal(results.entries.find((entry) => entry.id === photo.id).votes, 1);
}

/** Checks duplicate flags, private media, deletion and award-specific permissions.
 * @param host Organizer of the test award.
 * @param member Participant submitting the test entries.
 * @param categoryId Image category containing one eligible entry.
 * @param imageId Staged attachment for the duplicate.
 * @param foreignId Nomination owned by another award.
 * @returns Identifier of the duplicate retained for read-only review.
 * @throws AssertionError If a moderation or visibility rule fails.
 */
async function moderateNominations(
  host,
  member,
  categoryId,
  imageId,
  foreignId,
) {
  const base = { categoryId, nominee: "Riley", title: "Another photograph" };
  await member.request("entries", { ...base, assetIds: [imageId] });
  const saved = await host.request("state");
  const entryId = saved.entries.find((e) => e.assets[0]?.id === imageId).id;
  const flag = { entryId, duplicate: true };
  await member.request("admin/duplicate", flag, 403);
  await member.request("admin/delete-entry", { entryId }, 403);
  await host.request("admin/duplicate", { ...flag, entryId: foreignId }, 404);
  await host.request("admin/delete-entry", { entryId: foreignId }, 404);
  await host.request("admin/duplicate", { entryId, duplicate: "false" }, 400);
  for (const duplicate of [true, false, true]) {
    await host.request("admin/duplicate", { entryId, duplicate });
    const state = await member.request("state");
    assert.equal(
      state.entries.find((e) => e.id === entryId).duplicate,
      duplicate,
    );
    const category = state.categories.find((c) => c.id === categoryId);
    assert.equal(category.entryCount, 2);
    assert.equal(category.eligibleCount, duplicate ? 1 : 2);
  }
  const original = saved.entries.find(
    (e) => e.categoryId === categoryId && e.id !== entryId,
  );
  await host.request("admin/duplicate", { ...flag, entryId: original.id });
  await host.request(
    "admin/start",
    {
      categoryIds: [categoryId],
      endsAt: Date.now() + 90000,
    },
    400,
  );
  await host.request("admin/duplicate", {
    entryId: original.id,
    duplicate: false,
  });
  const removed = await member.request("upload", fileForm(), 201);
  await member.request("entries", { ...base, assetIds: [removed.id] });
  const before = await host.request("state");
  const target = before.entries.find((e) => e.assets[0]?.id === removed.id);
  await host.request("admin/delete-entry", { entryId: target.id });
  assert.equal((await member.media(removed.id)).status, 404);
  assert.equal(
    (await host.request("state")).entries.length,
    saved.entries.length,
  );
  return entryId;
}

/** Exercises category deletion with starter categories and another member's media.
 * @param host Organizer of the selected ceremony.
 * @param creator Participant proposing categories.
 * @param other Different participant submitting an entry.
 * @returns Resolves once permissions, cleanup and isolation have been checked.
 * @throws AssertionError If a category or its contents have unexpected visibility.
 */
async function categoryDeletion(host, creator, other) {
  const before = await host.request("state");
  const starter = before.categories.find((c) => c.title === "Best Plot Twist");
  await creator.request("delete-category", { categoryId: starter.id }, 403);
  await host.request("delete-category", { categoryId: starter.id });
  await creator.request("categories", { title: "Outtakes", types: ["image"] });
  await creator.request("categories", { title: "Bloopers", types: ["text"] });
  const { categories } = await host.request("state");
  const categoryId = categories.find((c) => c.title === "Outtakes").id;
  const second = categories.find((c) => c.title === "Bloopers");
  const photo = await other.request("upload", fileForm(), 201);
  await other.request("upvote", { categoryId, active: true });
  await other.request("entries", {
    categoryId,
    title: "A candid photo",
    nominee: "Kim",
    assetIds: [photo.id],
  });
  await other.request("delete-category", { categoryId }, 403);
  const unchanged = await host.request("state");
  assert.equal(
    unchanged.categories.find((c) => c.id === categoryId).upvotes,
    1,
  );
  const nomination = unchanged.entries.find((e) => e.categoryId === categoryId);
  await host.request("admin/duplicate", {
    entryId: nomination.id,
    duplicate: true,
  });
  assert.equal((await creator.request("state")).entries.length, 0);
  assert.equal((await host.media(photo.id)).status, 200);
  await creator.request("delete-category", { categoryId });
  await creator.request("delete-category", { categoryId }, 404);
  assert.equal((await other.media(photo.id)).status, 404);
  assert.equal((await host.media(photo.id)).status, 404);
  const remaining = await host.request("state");
  assert.equal(remaining.stats.entries, before.stats.entries);
  assert.ok(remaining.categories.some((c) => c.id === second.id));
  await host.request("delete-category", { categoryId: second.id });
  const after = await host.request("state");
  assert.deepEqual(
    after.categories,
    before.categories.filter((c) => c.id !== starter.id),
  );
}

/** Verifies ceremony isolation, creator roles, exact nomination formats, and deadline behavior.
 * @returns Resolves after the complete ceremony lifecycle succeeds.
 */
async function ceremonyLifecycle() {
  const guest = client(),
    host = client(),
    member = client(),
    other = client(),
    secondHost = client(),
    early = client();
  const credentials = { password: "A local test password 123!" };
  const publicState = await guest.request("state");
  assert.equal(publicState.ceremony, null);
  assert.deepEqual(publicState.categories, []);
  assert.deepEqual(publicState.ceremonies, []);
  await early.request(
    "signup",
    {
      ...credentials,
      name: "Independent account",
      email: "early@example.test",
    },
    201,
  );
  assert.equal((await early.request("state")).ceremony, null);
  await guest.request(
    "ceremonies",
    { ceremonyName: "Anonymous creation" },
    401,
  );
  await guest.request(
    "setup",
    {
      ...credentials,
      name: "No bootstrap",
      email: "bootstrap@example.test",
      ceremonyName: "Not allowed",
    },
    401,
  );
  await host.request(
    "signup",
    { ...credentials, name: "Test Host", email: "host@example.test" },
    201,
  );
  const created = await host.request(
    "ceremonies",
    { ceremonyName: "Friendship Integration Awards", starters: true },
    201,
  );
  const awardId = created.ceremonyId;
  host.select(awardId);
  let state = await host.request("state");
  assert.equal(state.ceremony.canManage, true);
  assert.equal("role" in state.user, false);
  assert.equal(state.joined, true);
  assert.equal(state.categories.length, 6);
  assert.ok(state.categories.every((category) => category.types.length === 1));
  await secondHost.request(
    "signup",
    { ...credentials, name: "Second Host", email: "second@example.test" },
    201,
  );
  const second = await secondHost.request(
    "ceremonies",
    { ceremonyName: "Independent Awards", starters: false },
    201,
  );
  secondHost.select(second.ceremonyId);
  assert.equal((await secondHost.request("state")).ceremony.canManage, true);
  assert.equal((await secondHost.request("state")).categories.length, 0);
  await mixedNominations(secondHost);
  const invitation = await host.request("admin/invites", {}, 201);
  guest.invite(invitation.url);
  const invitationState = await guest.request("state");
  assert.equal(invitationState.invitation.ceremonyId, awardId);
  assert.equal(
    invitationState.invitation.name,
    "Friendship Integration Awards",
  );
  assert.equal(invitationState.user, null);
  assert.deepEqual(invitationState.entries, []);
  assert.deepEqual(invitationState.categories, []);
  await guest.request("join", {}, 401);
  guest.select(null);
  member.invite(invitation.url);
  const registration = await member.request(
    "signup",
    { ...credentials, name: "Member One", email: "member@example.test" },
    201,
  );
  assert.equal(registration.ceremonyId, awardId);
  member.select(awardId);
  assert.equal((await member.request("state")).joined, true);
  await other.request(
    "signup",
    { ...credentials, name: "Member Two", email: "other@example.test" },
    201,
  );
  other.invite(invitation.url);
  const invitedLogin = await other.request("login", {
    ...credentials,
    email: "other@example.test",
  });
  assert.equal(invitedLogin.ceremonyId, awardId);
  other.select(awardId);
  assert.equal((await other.request("state")).joined, true);
  await member.request("admin/invites", {}, 403);
  early.select(awardId);
  assert.equal((await early.request("state")).joined, false);
  await early.request("categories", { title: "Not joined" }, 403);
  await early.request(
    "delete-category",
    { categoryId: state.categories[0].id },
    403,
  );
  await early.request("join", {});
  const party = await host.request("state");
  assert.equal(party.stats.members, 4);
  assert.deepEqual(
    party.members.map(({ name }) => name),
    ["Test Host", "Independent account", "Member One", "Member Two"],
  );
  assert.ok(party.members.every((person) => !("email" in person)));
  assert.equal((await member.request("state")).members, undefined);
  assert.equal((await guest.request("state")).members, undefined);
  assert.deepEqual(
    (await secondHost.request("state")).members.map(({ name }) => name),
    ["Second Host"],
  );
  const invalidInvite = `${origin}/?invite=${"f".repeat(64)}`;
  guest.invite(invalidInvite);
  await guest.request("state", undefined, 404);
  await guest.request(
    "signup",
    {
      ...credentials,
      name: "Bad invitation",
      email: "bad-invite@example.test",
    },
    404,
  );
  guest.select(null);
  await member.request("admin/start", { categoryIds: [], endsAt: 0 }, 403);
  await guest.request("categories", { title: "Anonymous" }, 401);
  await guest.request(
    "delete-category",
    { categoryId: state.categories[0].id },
    401,
  );
  await categoryDeletion(host, member, other);
  const otherOrigin = new URL(origin);
  otherOrigin.port = otherOrigin.port === "65535" ? "65534" : "65535";
  await member.request(
    "categories",
    { title: "Cross-site" },
    403,
    otherOrigin.origin,
  );
  for (const types of [[], ["text", "invalid"], ["text", "text"], [["text"]]])
    await member.request(
      "categories",
      { title: "Invalid category", types },
      400,
    );
  await member.request("categories", {
    title: "Text only",
    description: "A written nomination.",
    types: ["text"],
    theme: 3,
  });
  await host.request("categories", {
    title: "Video only",
    description: "A filmed nomination.",
    types: ["video"],
    theme: 4,
  });
  state = await host.request("state");
  const textCategory = state.categories.find((c) => c.title === "Text only");
  const quote = state.categories.find((c) => c.title === "Quote of the Year");
  const imageCategory = state.categories.find(
    (c) => c.title === "Camera Roll Hall of Fame",
  );
  const videoCategory = state.categories.find((c) => c.title === "Video only");
  const emptyCategory = state.categories.find(
    (c) => c.title === "Certified Chaos",
  );
  await member.request("upvote", { categoryId: quote.id, active: true });
  await member.request("upvote", { categoryId: quote.id, active: true });
  assert.equal(
    (await member.request("state")).categories.find((c) => c.id === quote.id)
      .upvotes,
    1,
  );
  await member.request("upvote", { categoryId: quote.id, active: false });
  assert.equal(
    (await member.request("state")).categories.find((c) => c.id === quote.id)
      .upvotes,
    0,
  );
  const nomination = { title: "A memorable moment", nominee: "Sam", text: "" };
  await member.request(
    "entries",
    { ...nomination, categoryId: textCategory.id, kind: "text" },
    400,
  );
  const blankText = await member.request(
    "entries",
    { categoryId: quote.id, kind: "text", nominee: "Sam", text: "   " },
    400,
  );
  assert.match(blankText.error, /text field/);
  await member.request(
    "entries",
    { ...nomination, categoryId: imageCategory.id, kind: "image" },
    400,
  );
  await member.request(
    "entries",
    { ...nomination, categoryId: videoCategory.id, kind: "video" },
    400,
  );
  const image = await member.request("upload", fileForm(), 201);
  const secondImage = await member.request("upload", fileForm(), 201);
  const videoSize = 2_434_277;
  const video = await member.request(
    "upload",
    fileForm("video", videoSize),
    201,
  );
  assert.equal(video.size, videoSize);
  const tooLarge = await member.request(
    "upload",
    fileForm("video", 25 * 1024 * 1024 + 1),
    413,
  );
  assert.match(tooLarge.error, /25 MB/);
  await member.request(
    "entries",
    {
      ...nomination,
      categoryId: textCategory.id,
      kind: "text",
      text: "Text",
      assetIds: [image.id],
    },
    400,
  );
  await member.request(
    "entries",
    {
      ...nomination,
      categoryId: imageCategory.id,
      kind: "image",
      assetIds: [image.id, secondImage.id],
    },
    400,
  );
  await member.request(
    "entries",
    {
      ...nomination,
      categoryId: videoCategory.id,
      kind: "video",
      assetIds: [video.id, image.id],
    },
    400,
  );
  await member.request(
    "entries",
    {
      ...nomination,
      categoryId: imageCategory.id,
      kind: "image",
      assetIds: [video.id],
    },
    400,
  );
  await member.request(
    "entries",
    {
      ...nomination,
      categoryId: videoCategory.id,
      kind: "video",
      assetIds: [image.id],
    },
    400,
  );
  await other.request(
    "entries",
    {
      ...nomination,
      categoryId: imageCategory.id,
      kind: "image",
      assetIds: [image.id],
    },
    400,
  );
  const spoof = new FormData();
  spoof.set("file", new Blob(["<svg>"], { type: "image/png" }), "fake.png");
  await member.request("upload", spoof, 400);
  const untitledImage = await member.request(
    "entries",
    {
      categoryId: imageCategory.id,
      kind: "image",
      nominee: "Sam",
      assetIds: [image.id],
    },
    400,
  );
  assert.match(untitledImage.error, /Entry title/);
  await member.request("entries", {
    ...nomination,
    categoryId: imageCategory.id,
    kind: "image",
    title: "The photograph",
    assetIds: [image.id],
  });
  await member.request("entries", {
    ...nomination,
    categoryId: videoCategory.id,
    kind: "video",
    title: "The video",
    assetIds: [video.id],
  });
  await host.request("entries", {
    categoryId: quote.id,
    title: "A speech to remember",
    nominee: "Alex",
    text: "I came prepared to be unprepared.",
  });
  await member.request("entries", {
    categoryId: quote.id,
    kind: "text",
    nominee: "Sam",
    text: "The train was early. I was on time.",
  });
  await host.request("entries", {
    categoryId: quote.id,
    nominee: "Taylor",
    text: "It was sunny until it started raining.",
  });
  await member.request(
    "entries",
    {
      ...nomination,
      categoryId: imageCategory.id,
      kind: "image",
      assetIds: [image.id],
    },
    400,
  );
  assert.equal((await member.media(image.id)).status, 200);
  assert.equal((await host.media(image.id)).status, 200);
  assert.equal((await other.media(image.id)).status, 404);
  assert.equal((await guest.media(image.id)).status, 401);
  assert.equal((await secondHost.media(image.id)).status, 404);
  const ranged = await member.media(image.id, { Range: "bytes=0-7" });
  assert.equal(ranged.status, 206);
  assert.equal((await ranged.arrayBuffer()).byteLength, 8);
  assert.equal((await other.request("state")).entries.length, 0);
  const participantState = await member.request("state");
  assert.equal(participantState.entries.length, 3);
  assert.equal(participantState.ceremony.canManage, false);
  const memberAward = await member.request(
    "ceremonies",
    { ceremonyName: "Member's Own Awards", starters: false },
    201,
  );
  member.select(memberAward.ceremonyId);
  const organizerState = await member.request("state");
  assert.deepEqual(organizerState.user, participantState.user);
  assert.equal(organizerState.ceremony.canManage, true);
  member.select(null);
  assert.equal(
    (await member.request("state")).ceremony.id,
    memberAward.ceremonyId,
  );
  member.invite(invitation.url);
  assert.equal((await member.request("state")).ceremony.id, awardId);
  member.select(null);
  assert.equal((await member.request("state")).ceremony.id, awardId);
  member.select(memberAward.ceremonyId);
  assert.equal(
    (await member.request("state")).ceremony.id,
    memberAward.ceremonyId,
  );
  assert.equal(
    organizerState.ceremonies.find((ceremony) => ceremony.id === awardId)
      .canManage,
    false,
  );
  await member.request("upvote", { categoryId: quote.id, active: true }, 404);
  await member.request("delete-category", { categoryId: textCategory.id }, 404);
  await member.request(
    "entries",
    {
      ...nomination,
      categoryId: quote.id,
      kind: "text",
      text: "No cross-ceremony entries",
    },
    404,
  );
  await member.request("categories", {
    title: "Own category",
    description: "For this ceremony only.",
    types: ["text"],
    theme: 1,
  });
  let ownState = await member.request("state");
  const ownCategory = ownState.categories[0];
  await member.request("entries", {
    ...nomination,
    categoryId: ownCategory.id,
    kind: "text",
    text: "Own ceremony entry",
  });
  await member.request("entries", {
    ...nomination,
    categoryId: ownCategory.id,
    kind: "text",
    title: "Another own ceremony entry",
    text: "Another entry for the one-vote ballot.",
  });
  ownState = await member.request("state");
  const [ownFirst, ownSecond] = ownState.entries;
  await member.request("admin/start", {
    categoryIds: [ownCategory.id],
    endsAt: Date.now() + 90000,
  });
  await member.request("vote", { entryId: ownFirst.id });
  await member.request("vote", { entryId: ownSecond.id });
  assert.deepEqual((await member.request("state")).votes[ownCategory.id], [
    ownSecond.id,
  ]);
  await member.request("admin/close", {});
  assert.equal((await member.request("state")).ceremony.phase, "closed");
  member.select(awardId);
  assert.equal((await member.request("state")).ceremony.canManage, false);
  assert.equal((await member.request("state")).ceremony.phase, "nominations");
  await member.request(
    "admin/start",
    { categoryIds: [quote.id], endsAt: Date.now() + 90000 },
    403,
  );
  host.select(memberAward.ceremonyId);
  await host.request("admin/reveal", {}, 403);
  host.select(awardId);
  state = await host.request("state");
  assert.equal(state.entries.length, 5);
  assert.ok(state.entries.every((e) => e.votes === undefined));
  assert.ok(
    state.entries.filter((e) => e.kind === "text").every((e) => e.title === ""),
  );
  assert.equal(
    state.entries.find((e) => e.kind === "image").title,
    "The photograph",
  );
  assert.equal(
    state.entries.find((e) => e.kind === "video").title,
    "The video",
  );
  const first = state.entries.find((e) => e.nominee === "Alex");
  const secondEntry = state.entries.find(
    (e) => e.text === "The train was early. I was on time.",
  );
  const thirdEntry = state.entries.find((e) => e.nominee === "Taylor");
  const excluded = state.entries.find((e) => e.categoryId === videoCategory.id);
  await member.request("vote", { entryId: first.id }, 409);
  await host.request(
    "admin/start",
    { categoryIds: [emptyCategory.id], endsAt: Date.now() + 90000 },
    400,
  );
  await host.request(
    "admin/start",
    { categoryIds: [quote.id], endsAt: Date.now() - 1000 },
    400,
  );
  await host.request(
    "admin/start",
    { categoryIds: [ownCategory.id], endsAt: Date.now() + 90000 },
    400,
  );
  const duplicateId = await moderateNominations(
    host,
    member,
    imageCategory.id,
    secondImage.id,
    ownFirst.id,
  );
  const endsAt = Date.now() + 61000;
  for (const voteLimits of [
    { [imageCategory.id]: 2 },
    { [quote.id]: 0 },
    { [quote.id]: 1.5 },
    { [quote.id]: 4 },
    { [ownCategory.id]: 1 },
  ])
    await host.request(
      "admin/start",
      { categoryIds: [quote.id, imageCategory.id], voteLimits, endsAt },
      400,
    );
  await host.request("admin/start", {
    categoryIds: [quote.id, imageCategory.id],
    voteLimits: { [quote.id]: 2 },
    endsAt,
  });
  state = await other.request("state");
  assert.equal(state.ceremony.phase, "voting");
  assert.equal(state.entries.length, 4);
  assert.equal(state.duplicateEntries, undefined);
  assert.equal(
    state.categories.find((c) => c.id === imageCategory.id).entryCount,
    1,
  );
  assert.equal((await other.media(secondImage.id)).status, 404);
  assert.equal((await host.media(secondImage.id)).status, 200);
  for (const account of [host, member, other]) {
    const ballot = await account.request("state");
    assert.ok(!ballot.entries.some((e) => e.id === duplicateId));
    await account.request("vote", { entryId: duplicateId }, 404);
  }
  const locked = { entryId: duplicateId, duplicate: false };
  await host.request("admin/duplicate", locked, 409);
  await host.request("admin/delete-entry", { entryId: first.id }, 409);
  await host.request("delete-category", { categoryId: quote.id }, 409);
  await member.request("delete-category", { categoryId: textCategory.id }, 409);
  assert.equal(
    (await host.request("state")).duplicateEntries[0].id,
    duplicateId,
  );
  assert.equal(state.categories.find((c) => c.id === quote.id).voteLimit, 2);
  assert.equal(
    state.categories.find((c) => c.id === imageCategory.id).voteLimit,
    1,
  );
  assert.equal((await other.media(image.id)).status, 200);
  assert.equal((await other.media(video.id)).status, 404);
  assert.deepEqual((await guest.request("state")).categories, []);
  await member.request("categories", { title: "Too late" }, 409);
  await member.request(
    "entries",
    { ...nomination, categoryId: quote.id, kind: "text", text: "Late" },
    409,
  );
  await member.request("upvote", { categoryId: quote.id, active: true }, 409);
  await member.request("upload", fileForm(), 409);
  await member.request("vote", { entryId: excluded.id }, 404);
  await host.request("admin/reveal", {}, 409);
  await member.request("vote", { entryId: first.id });
  const competingReplies = await Promise.all([
    member.request("vote", { entryId: secondEntry.id }, [200, 409]),
    member.request("vote", { entryId: thirdEntry.id }, [200, 409]),
  ]);
  assert.equal(competingReplies.filter((reply) => reply.ok).length, 1);
  await member.request("vote", { entryId: first.id });
  state = await member.request("state");
  assert.equal(state.votes[quote.id].length, 2);
  assert.ok(state.votes[quote.id].includes(first.id));
  await member.request("vote", { entryId: first.id, remove: true });
  await member.request("vote", { entryId: thirdEntry.id, remove: true });
  await member.request("vote", { entryId: secondEntry.id });
  await other.request("vote", { entryId: first.id });
  state = await member.request("state");
  assert.equal(state.stats.votes, 2);
  assert.deepEqual(state.votes[quote.id], [secondEntry.id]);
  assert.ok(state.entries.every((e) => e.votes === undefined));
  console.log(
    `Ceremony ${awardId} is voting. Creator roles, isolated ceremonies, nomination validation, media privacy, and ballot checks passed. Waiting for the real deadline.`,
  );
  await new Promise((resolve) =>
    setTimeout(resolve, Math.max(0, endsAt - Date.now() + 250)),
  );
  await member.request("vote", { entryId: first.id }, 409);
  await member.request("vote", { entryId: secondEntry.id, remove: true }, 409);
  state = await member.request("state");
  assert.equal(state.ceremony.phase, "closed");
  assert.equal(
    state.ceremonies.find((ceremony) => ceremony.id === awardId).phase,
    "closed",
  );
  assert.ok(state.entries.every((e) => e.votes === undefined));
  const results = await host.request("state");
  assert.equal(results.duplicateEntries[0].id, duplicateId);
  await host.request("admin/duplicate", locked, 409);
  await host.request("admin/delete-entry", { entryId: first.id }, 409);
  await host.request("delete-category", { categoryId: quote.id }, 409);
  await member.request("delete-category", { categoryId: textCategory.id }, 409);
  assert.equal(results.entries.find((e) => e.id === first.id).votes, 1);
  assert.equal(results.entries.find((e) => e.id === secondEntry.id).votes, 1);
  await member.request("admin/reveal", {}, 403);
  await host.request("admin/reveal", {});
  state = await member.request("state");
  assert.equal(state.ceremony.revealed, 1);
  assert.equal(state.entries.find((e) => e.id === first.id).votes, 1);
  await member.request("logout", {});
  member.select(null);
  assert.equal((await member.request("state")).user, null);
  await member.request(
    "login",
    { email: "member@example.test", password: "Wrong password" },
    401,
  );
  await member.request("login", {
    email: "member@example.test",
    ...credentials,
  });
  assert.equal((await member.request("state")).ceremony.canManage, false);
  member.select(memberAward.ceremonyId);
  assert.equal((await member.request("state")).ceremony.canManage, true);
  member.select(awardId);
  assert.equal((await member.request("state")).ceremony.id, awardId);
  await member.request("admin/delete", { awardId }, 403);
  await host.request("admin/delete", { awardId: memberAward.ceremonyId }, 400);
  const deleteReplies = await Promise.all([
    host.request("admin/delete", { awardId }, [200, 404]),
    host.request("admin/delete", { awardId }, [200, 404]),
  ]);
  assert.equal(deleteReplies.filter((reply) => reply.ok).length, 1);
  assert.equal(
    (await host.request("state", undefined, 404)).error,
    "This ceremony could not be found.",
  );
  await member.request("state", undefined, 404);
  assert.equal((await member.media(image.id)).status, 404);
  assert.equal((await host.media(video.id)).status, 404);
  guest.invite(invitation.url);
  await guest.request("state", undefined, 404);
  member.select(null);
  const restored = await member.request("state");
  assert.equal(restored.ceremony.id, memberAward.ceremonyId);
  assert.equal(restored.entries.length, 2);
  host.select(null);
  assert.equal((await host.request("state")).ceremonies.length, 0);
  assert.equal(
    (await secondHost.request("state")).ceremony.id,
    second.ceremonyId,
  );
  console.log(
    "Automatic closure, private results, shared ties, password login, and award deletion checks passed.",
  );
}

test(
  "Friendship Awards ceremony lifecycle and isolation",
  { timeout: 120000 },
  ceremonyLifecycle,
);
