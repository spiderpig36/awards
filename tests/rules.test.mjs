import assert from "node:assert/strict";
import test from "node:test";
import { nominationError } from "../lib/nomination.ts";
import { ceremonyViews } from "../lib/navigation.ts";
import { invitationQuery, selectionQuery } from "../lib/invitations.ts";
import { ceremonyPodium } from "../lib/podium.ts";

/** Verifies required text, exact file counts, and matching media types. */
function nominationRules() {
  assert.match(nominationError(["text"], "text", "   ", []), /text field/);
  assert.equal(
    nominationError(["text"], "text", "A memorable quote", []),
    null,
  );
  assert.match(
    nominationError(["text"], "text", "A quote", ["image/png"]),
    /without a file/,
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
  assert.notEqual(
    nominationError(["text", "image"], "text", "A quote", []),
    null,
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

test("nomination format requirements", nominationRules);
test("admins and participants see only active ceremony steps", phaseNavigation);
test("invitation links preserve the correct ceremony", invitationLinks);
test("ceremony podium reveals tied ranks from third to first", podiumRules);
