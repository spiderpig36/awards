import assert from "node:assert/strict";
import test from "node:test";
import { readApiResponse } from "../lib/api-response.ts";
import {
  attachmentError,
  nominationError,
  uploadAccept,
} from "../lib/nomination.ts";
import { voteProgress } from "../lib/ballot.ts";
import { ceremonyViews } from "../lib/navigation.ts";
import { invitationQuery, selectionQuery } from "../lib/invitations.ts";
import { ceremonyPodium, quotePageCount } from "../lib/podium.ts";

/** Verifies required text, exact file counts, and matching media types. */
function nominationRules() {
  assert.match(nominationError(["text"], "text", "   ", []), /text field/);
  assert.equal(
    nominationError(["text"], "text", "A memorable quote", []),
    null,
  );
  assert.match(
    nominationError(["text"], "text", "A quote", ["image/png"]),
    /not allowed/,
  );
  for (const kind of ["image", "video"]) {
    const mime = kind === "image" ? "image/png" : "video/mp4";
    assert.equal(nominationError([kind], kind, "", [mime]), null);
    assert.equal(
      nominationError([kind], kind, "An optional caption", [mime]),
      null,
    );
    assert.match(nominationError([kind], kind, "", []), /exactly one/);
    assert.match(
      nominationError([kind], kind, "", [mime, mime]),
      /exactly one/,
    );
    assert.notEqual(
      nominationError([kind], kind, "", [
        kind === "image" ? "video/mp4" : "image/png",
      ]),
      null,
    );
  }
  assert.notEqual(nominationError(["image"], "text", "A quote", []), null);
  assert.notEqual(nominationError(["image", "text"], "", "", []), null);
}

/** Checks each nonempty combination of formats and the corresponding upload picker. */
function mixedFormats() {
  const formats = ["image", "video", "text"];
  for (let mask = 1; mask < 8; mask++) {
    const types = formats.filter((_, i) => mask & (1 << i));
    const accept = uploadAccept(types);
    const written = types.includes("text");
    assert.equal(accept.includes(".jpg"), types.includes("image"));
    assert.equal(accept.includes(".mov"), types.includes("video"));
    assert.equal(
      nominationError(types, undefined, "A quote", []) === null,
      written,
    );
    assert.ok(nominationError(types, undefined, "  ", []));
    const samples = ["image/jpeg", "video/mp4", "audio/mp3", "image/svg+xml"];
    for (const mime of samples) {
      const allowed =
        (mime === "image/jpeg" && types.includes("image")) ||
        (mime === "video/mp4" && types.includes("video"));
      assert.equal(attachmentError(types, [mime]) === null, allowed);
      assert.equal(
        nominationError(types, undefined, "A title", [mime]) === null,
        allowed,
      );
      assert.equal(
        nominationError(types, undefined, "  ", [mime]) === null,
        allowed && !written,
      );
      assert.ok(nominationError(types, undefined, "A title", [mime, mime]));
    }
  }
  assert.ok(nominationError(formats, "image", "A title", ["video/mp4"]));
}

/** Verifies admins have only the active participant steps plus settings. */
function phaseNavigation() {
  const stages = {
    nominations: ["categories", "entries"],
    voting: ["voting"],
    closed: ["ceremony"],
  };
  for (const [phase, views] of Object.entries(stages)) {
    assert.deepEqual(ceremonyViews(false, phase), views);
    assert.deepEqual(ceremonyViews(true, phase), [...views, "admin"]);
  }
}

/** Verifies invitation parsing preserves ceremony selection without accepting external navigation. */
function invitationLinks() {
  const raw = "a".repeat(64);
  assert.equal(
    invitationQuery(
      `https://awards.example/?invite=${raw}`,
      "https://awards.example",
    ),
    `?invite=${raw}`,
  );
  assert.equal(
    invitationQuery(raw, "https://awards.example"),
    `?invite=${raw}`,
  );
  assert.equal(
    invitationQuery(
      "https://awards.example/?award=123",
      "https://awards.example",
    ),
    "?award=123",
  );
  assert.equal(
    selectionQuery(`?invite=${raw}&award=123&welcome=1`),
    `?invite=${raw}`,
  );
  assert.equal(selectionQuery("?award=123&auth_error=example"), "?award=123");
  assert.throws(() =>
    invitationQuery(
      "https://outside.example/?award=123",
      "https://awards.example",
    ),
  );
  assert.throws(() =>
    invitationQuery("javascript:alert(1)", "https://awards.example"),
  );
  assert.throws(() =>
    invitationQuery(
      "https://awards.example/?invite=invalid",
      "https://awards.example",
    ),
  );
}

/** Verifies reveal order, ties, the podium cutoff, and categories with fewer ranks. */
function podiumRules() {
  const gold = { id: "gold", votes: 8 };
  const silver = { id: "silver", votes: 5 };
  const bronze = { id: "bronze", votes: 2 };
  const fourth = { id: "fourth", votes: 1 };
  assert.deepEqual(ceremonyPodium([silver, fourth, gold, bronze]), [
    { place: 3, entries: [bronze] },
    { place: 2, entries: [silver] },
    { place: 1, entries: [gold] },
  ]);
  const jointGold = { id: "joint-gold", votes: 8 };
  const jointSilver = { id: "joint-silver", votes: 5 };
  assert.deepEqual(
    ceremonyPodium([silver, jointSilver, jointGold, gold, bronze]),
    [
      { place: 3, entries: [silver, jointSilver] },
      { place: 1, entries: [jointGold, gold] },
    ],
  );
  assert.deepEqual(ceremonyPodium([gold, silver, { votes: 0 }]), [
    { place: 2, entries: [silver] },
    { place: 1, entries: [gold] },
  ]);
  assert.deepEqual(ceremonyPodium([{ votes: 0 }, {}]), []);
}

/** Checks line overhang, fractional column widths, and measurements after paging. */
function quotePagination() {
  const column = { left: 230, width: 820.75 };
  assert.equal(quotePageCount(column, { left: 234, width: 821 }), 1);
  assert.equal(quotePageCount(column, { left: 1051, width: 8 }), 2);
  assert.equal(
    quotePageCount({ left: -590.75, width: column.width }, { left: 230, width: 8 }),
    2,
  );
  assert.equal(quotePageCount(column, { left: 2200, width: 160 }), 3);
}

/** Verifies that upstream failures and API errors produce readable dialog messages.
 * @returns Resolves when response parsing and error handling are verified.
 */
async function apiResponses() {
  await assert.rejects(
    readApiResponse(new Response("Payload Too Large", { status: 413 })),
    /too large/,
  );
  await assert.rejects(
    readApiResponse(
      new Response("<html>Gateway failure</html>", { status: 502 }),
    ),
    /Please try again/,
  );
  await assert.rejects(
    readApiResponse(
      Response.json(
        { error: "Each file must be 25 MB or smaller." },
        { status: 413 },
      ),
    ),
    /25 MB/,
  );
  assert.deepEqual(await readApiResponse(Response.json({ ok: true })), {
    ok: true,
  });
}

test("API errors stay readable for JSON and non-JSON responses", apiResponses);
test("nomination format requirements", nominationRules);
test("all seven combinations of nomination formats", mixedFormats);
test("admins and participants see only active ceremony steps", phaseNavigation);
test("invitation links preserve the correct ceremony", invitationLinks);
test("ceremony podium reveals tied ranks from third to first", podiumRules);
test("ceremony quotes advance without a blank final page", quotePagination);

/** Checks completion and remaining votes after selecting and removing entries.
 * @throws AssertionError If another category affects the count or completion is stale.
 */
function ballotProgress() {
  const category = { id: "quotes", voteLimit: 2 };
  const votes = { photos: ["one"], quotes: [] };
  assert.deepEqual(voteProgress(category, {}), {
    used: 0,
    remaining: 2,
    complete: false,
  });
  votes.quotes.push("first");
  assert.deepEqual(voteProgress(category, votes), {
    used: 1,
    remaining: 1,
    complete: false,
  });
  votes.quotes.push("second");
  assert.deepEqual(voteProgress(category, votes), {
    used: 2,
    remaining: 0,
    complete: true,
  });
  votes.quotes.pop();
  assert.equal(voteProgress(category, votes).complete, false);
}

test("category vote progress follows current selections", ballotProgress);
