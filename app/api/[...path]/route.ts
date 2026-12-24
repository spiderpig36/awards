import { env, waitUntil } from "cloudflare:workers";
import {
  AppError,
  awardCookieName,
  checkOrigin,
  cookie,
  createSession,
  currentUser,
  db,
  equal,
  field,
  getCeremony,
  getInvitation,
  hash,
  json,
  passwordHash,
  rateLimit,
  requirePhase,
  requireUser,
  setCookie,
  token,
} from "@/lib/server";
import {
  MAX_FILE_BYTES,
  MAX_MULTIPART_BYTES,
  NOMINATION_KINDS,
  nominationError,
  nominationKind,
} from "@/lib/nomination";
import { STARTERS, type Asset, type Category, type Entry } from "@/lib/types";

export const dynamic = "force-dynamic";

/** Returns the app state with entry and ballot visibility enforced on the server.
 * @param request Incoming request.
 * @returns Ceremony data appropriate for the current account.
 */
async function state(request: Request): Promise<Response> {
  const user = await currentUser(request);
  if (user) waitUntil(purgeAwardMedia());
  const invitation = await getInvitation(request);
  const ceremony = user ? await getCeremony(request) : null;
  const providers = {
    google: Boolean(env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET),
    apple: Boolean(
      env.APPLE_CLIENT_ID &&
        env.APPLE_TEAM_ID &&
        env.APPLE_KEY_ID &&
        env.APPLE_PRIVATE_KEY,
    ),
  };
  const ceremonies = user
    ? (
        await db()
          .prepare(
            "SELECT c.id,c.name,CASE WHEN c.phase='voting' AND c.endsAt<=? THEN 'closed' ELSE c.phase END AS phase,c.ownerId=? AS canManage FROM ceremony c WHERE c.ownerId=? OR EXISTS(SELECT 1 FROM ceremony_members m WHERE m.ceremonyId=c.id AND m.userId=?) ORDER BY c.id DESC",
          )
          .bind(Date.now(), user.id, user.id, user.id)
          .all<{ id: number; name: string; phase: string; canManage: number }>()
      ).results.map((item) => ({ ...item, canManage: Boolean(item.canManage) }))
    : [];
  const linked = user
    ? (
        await db()
          .prepare("SELECT provider FROM identities WHERE userId=?")
          .bind(user.id)
          .all<{ provider: string }>()
      ).results.map((x) => x.provider)
    : [];
  const admin = Boolean(user && ceremony?.ownerId === user.id);
  const joined = Boolean(
    ceremony &&
      user &&
      (admin ||
        (await db()
          .prepare(
            "SELECT 1 FROM ceremony_members WHERE ceremonyId=? AND userId=?",
          )
          .bind(ceremony.id, user.id)
          .first())),
  );
  const base = {
    user,
    ceremony: ceremony ? { ...ceremony, canManage: admin } : null,
    ceremonies,
    joined,
    providers,
    linked,
    invitation,
  };
  if (!user || !ceremony || !joined)
    return json({
      ...base,
      categories: [],
      entries: [],
      votes: {},
      stats: { members: 0, entries: 0, votes: 0 },
    });
  const categories = (
    await db()
      .prepare(
        `SELECT c.*,u.name AS creator,
    (SELECT COUNT(*) FROM upvotes p WHERE p.categoryId=c.id) AS upvotes,
    EXISTS(SELECT 1 FROM upvotes p WHERE p.categoryId=c.id AND p.userId=?) AS upvoted,
    (SELECT COUNT(*) FROM entries e WHERE e.categoryId=c.id) AS entryCount,
    (SELECT COUNT(*) FROM entries e WHERE e.categoryId=c.id AND e.duplicate=0) AS eligibleCount
    FROM categories c JOIN users u ON u.id=c.creatorId WHERE COALESCE(c.ceremonyId,1)=? ORDER BY c.createdAt,c.id`,
      )
      .bind(user.id, ceremony.id)
      .all<
        Omit<Category, "types" | "upvoted"> & { types: string; upvoted: number }
      >()
  ).results;
  const visibility = admin
    ? "1=1"
    : ceremony.phase === "nominations"
      ? "e.userId=?"
      : "e.duplicate=0 AND (e.userId=? OR c.included=1)";
  const parameters = admin ? [ceremony.id] : [ceremony.id, user.id];
  const entries = (
    await db()
      .prepare(
        `SELECT e.*,u.name AS author FROM entries e JOIN users u ON u.id=e.userId JOIN categories c ON c.id=e.categoryId WHERE COALESCE(c.ceremonyId,1)=? AND (${visibility}) ORDER BY e.createdAt DESC`,
      )
      .bind(...parameters)
      .all<Entry>()
  ).results;
  const assets = (
    await db()
      .prepare(
        `SELECT a.id,a.entryId,a.name,a.type,a.size FROM assets a JOIN entries e ON e.id=a.entryId JOIN categories c ON c.id=e.categoryId WHERE COALESCE(c.ceremonyId,1)=? AND (${visibility})`,
      )
      .bind(...parameters)
      .all<Asset & { entryId: string }>()
  ).results;
  const showResults =
    ceremony.phase === "closed" && (ceremony.revealed === 1 || admin);
  const tallies = showResults
    ? (
        await db()
          .prepare(
            "SELECT v.entryId,COUNT(*) AS count FROM votes v JOIN categories c ON c.id=v.categoryId WHERE COALESCE(c.ceremonyId,1)=? GROUP BY v.entryId",
          )
          .bind(ceremony.id)
          .all<{ entryId: string; count: number }>()
      ).results
    : [];
  const ballots = (
    await db()
      .prepare(
        "SELECT v.categoryId,v.entryId FROM votes v JOIN categories c ON c.id=v.categoryId WHERE v.userId=? AND COALESCE(c.ceremonyId,1)=?",
      )
      .bind(user.id, ceremony.id)
      .all<{ categoryId: string; entryId: string }>()
  ).results;
  const votesByCategory: Record<string, string[]> = Object.create(null);
  for (const ballot of ballots) {
    (votesByCategory[ballot.categoryId] ??= []).push(ballot.entryId);
  }
  const memberIds =
    "SELECT userId FROM ceremony_members WHERE ceremonyId=? UNION SELECT ?";
  const members = admin
    ? (
        await db()
          .prepare(
            `SELECT id, name FROM users WHERE id IN (${memberIds})
             ORDER BY id=? DESC, name COLLATE NOCASE, id`,
          )
          .bind(ceremony.id, ceremony.ownerId, ceremony.ownerId)
          .all<{ id: string; name: string }>()
      ).results
    : undefined;
  const stats = await db()
    .prepare(
      `SELECT
    COALESCE(?, (SELECT COUNT(*) FROM (${memberIds}))) AS members,
    (SELECT COUNT(*) FROM entries e JOIN categories c ON c.id=e.categoryId WHERE COALESCE(c.ceremonyId,1)=?) AS entries,
    (SELECT COUNT(*) FROM votes v JOIN categories c ON c.id=v.categoryId WHERE COALESCE(c.ceremonyId,1)=?) AS votes`,
    )
    .bind(
      members?.length ?? null,
      ceremony.id,
      ceremony.ownerId,
      ceremony.id,
      ceremony.id,
    )
    .first();
  const categoryList: Category[] = categories.map((category) => ({
    ...category,
    entryCount:
      ceremony.phase === "nominations"
        ? category.entryCount
        : category.eligibleCount,
    types: JSON.parse(category.types),
    upvoted: Boolean(category.upvoted),
  }));
  const mixedCategories = new Set(
    categoryList
      .filter(({ types }) => types.length > 1 && types.includes("text"))
      .map(({ id }) => id),
  );
  const nominations = entries.map((entry) => {
    const attachments = assets.filter((asset) => asset.entryId === entry.id);
    const hasMediaTitle = attachments.length > 0 && !!entry.title;
    const separateTitle =
      hasMediaTitle && !mixedCategories.has(entry.categoryId);
    return {
      ...entry,
      duplicate: Boolean(entry.duplicate),
      title: separateTitle ? entry.title : "",
      text: hasMediaTitle ? (separateTitle ? "" : entry.title) : entry.text,
      description: entry.description || (hasMediaTitle ? entry.text : ""),
      assets: attachments,
      ...(showResults
        ? { votes: tallies.find((t) => t.entryId === entry.id)?.count ?? 0 }
        : {}),
    };
  });
  const reviewing = admin && ceremony.phase !== "nominations";
  const response = json({
    ...base,
    categories: categoryList,
    entries: reviewing
      ? nominations.filter((entry) => !entry.duplicate)
      : nominations,
    duplicateEntries: reviewing
      ? nominations.filter((entry) => entry.duplicate)
      : undefined,
    votes: votesByCategory,
    members,
    stats,
  });
  const preference = awardCookieName(user.id);
  if (
    !request.headers.has("X-Award-Poll") &&
    cookie(request, preference) !== String(ceremony.id)
  ) {
    response.headers.set(
      "Set-Cookie",
      setCookie(request, preference, String(ceremony.id), 365 * 86400),
    );
  }
  return response;
}

/** Streams an authorized upload, including byte-range playback for videos.
 * @param request Incoming media request.
 * @param id Asset identifier.
 * @returns Media response.
 * @throws AppError When the upload is missing or not visible to the account.
 */
async function media(request: Request, id: string): Promise<Response> {
  const user = await requireUser(request);
  const asset = await db()
    .prepare(
      "SELECT a.*,e.duplicate,c.included,COALESCE(c.ceremonyId,1) AS ceremonyId,aw.ownerId,aw.phase FROM assets a LEFT JOIN entries e ON e.id=a.entryId LEFT JOIN categories c ON c.id=e.categoryId LEFT JOIN ceremony aw ON c.id IS NOT NULL AND aw.id=COALESCE(c.ceremonyId,1) WHERE a.id=?",
    )
    .bind(id)
    .first<
      Asset & {
        userId: string;
        duplicate: number;
        included: number;
        ceremonyId: number;
        ownerId: string;
        phase: string;
      }
    >();
  const participant =
    asset &&
    (await db()
      .prepare("SELECT 1 FROM ceremony_members WHERE ceremonyId=? AND userId=?")
      .bind(asset.ceremonyId, user.id)
      .first());
  if (
    !asset ||
    (asset.ownerId !== user.id &&
      asset.userId !== user.id &&
      !(
        participant &&
        !asset.duplicate &&
        asset.included &&
        asset.phase !== "nominations"
      ))
  )
    throw new AppError("This upload is not available.", 404);
  if (!env.BUCKET) throw new AppError("File storage is unavailable.", 503);
  const range = request.headers.get("range");
  let offset = 0;
  let length = asset.size;
  if (range) {
    const match = /^bytes=(\d+)-(\d*)$/.exec(range);
    if (!match)
      return new Response(null, {
        status: 416,
        headers: { "Content-Range": `bytes */${asset.size}` },
      });
    offset = Number(match[1]);
    const end = match[2]
      ? Math.min(Number(match[2]), asset.size - 1)
      : asset.size - 1;
    if (offset > end || offset >= asset.size)
      return new Response(null, {
        status: 416,
        headers: { "Content-Range": `bytes */${asset.size}` },
      });
    length = end - offset + 1;
  }
  const object = await env.BUCKET.get(
    id,
    range ? { range: { offset, length } } : undefined,
  );
  if (!object) throw new AppError("This upload could not be found.", 404);
  return new Response(object.body, {
    status: range ? 206 : 200,
    headers: {
      "Content-Type": asset.type,
      "Content-Length": String(length),
      "Accept-Ranges": "bytes",
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
      ...(range
        ? {
            "Content-Range": `bytes ${offset}-${offset + length - 1}/${asset.size}`,
          }
        : {}),
    },
  });
}

/** Dispatches read requests and translates expected errors into safe responses.
 * @param request Incoming request.
 * @returns State, media, or an error response.
 */
export async function GET(request: Request): Promise<Response> {
  try {
    const path = new URL(request.url).pathname.slice(5);
    if (path === "state") return await state(request);
    if (path.startsWith("media/")) return await media(request, path.slice(6));
    throw new AppError("Not found.", 404);
  } catch (error) {
    return failure(error);
  }
}

/** Parses a bounded JSON request body.
 * @param request Incoming request.
 * @returns Validated object payload.
 * @throws AppError For oversized or malformed payloads.
 */
async function body(request: Request): Promise<Record<string, unknown>> {
  const reader = request.body?.getReader();
  if (!reader) throw new AppError("A request body is required.");
  const chunks: Uint8Array[] = [];
  let size = 0;
  while (true) {
    const { value, done } = await reader.read();
    if (done) break;
    size += value.length;
    if (size > 32768) {
      await reader.cancel();
      throw new AppError("This form is too large.", 413);
    }
    chunks.push(value);
  }
  const buffer = new Uint8Array(size);
  let offset = 0;
  for (const chunk of chunks) {
    buffer.set(chunk, offset);
    offset += chunk.length;
  }
  try {
    const result = JSON.parse(new TextDecoder().decode(buffer));
    if (!result || Array.isArray(result) || typeof result !== "object")
      throw new Error();
    return result;
  } catch {
    throw new AppError("Please submit a valid form.");
  }
}

/** Creates an independent ceremony, its membership, and optional starter categories atomically.
 * @param ownerId Creator account, which becomes the ceremony administrator.
 * @param name Ceremony name.
 * @param starters Whether to include suggested categories.
 * @returns New ceremony identifier.
 */
async function createAward(
  ownerId: string,
  name: string,
  starters: boolean,
): Promise<number> {
  const id = Number.parseInt(token().slice(0, 12), 16) || 1;
  const statements = [
    db()
      .prepare("INSERT INTO ceremony(id,name,ownerId) VALUES(?,?,?)")
      .bind(id, name, ownerId),
    db()
      .prepare("INSERT INTO ceremony_members(ceremonyId,userId) VALUES(?,?)")
      .bind(id, ownerId),
  ];
  if (starters)
    for (const category of STARTERS)
      statements.push(
        db()
          .prepare(
            "INSERT INTO categories(id,ceremonyId,title,description,types,theme,creatorId,createdAt) VALUES(?,?,?,?,?,?,?,?)",
          )
          .bind(
            crypto.randomUUID(),
            id,
            category.title,
            category.description,
            JSON.stringify(category.types),
            category.theme,
            ownerId,
            Date.now() + category.theme,
          ),
      );
  await db().batch(statements);
  return id;
}

/** Deletes objects queued by an award deletion, leaving failed work queued for a later request.
 * @returns Resolves after at most one batch of media has been processed.
 */
async function purgeAwardMedia(): Promise<void> {
  const bucket = env.BUCKET;
  if (!bucket) return;
  try {
    const { results } = await db()
      .prepare("SELECT id FROM award_media_deletions LIMIT 1000")
      .all<{ id: string }>();
    if (!results.length) return;
    const ids = results.map(({ id }) => id);
    await bucket.delete(ids);
    await db()
      .prepare(
        "DELETE FROM award_media_deletions WHERE id IN (SELECT value FROM json_each(?))",
      )
      .bind(JSON.stringify(ids))
      .run();
  } catch (error) {
    console.error(
      "Award media deletion will retry",
      error instanceof Error ? error.message : "Unknown failure",
    );
  }
}

/** Queues stored files for removal and revokes access in the same transaction.
 * @param entries Parameterized query selecting the entries being deleted.
 * @returns Ordered SQL statements for the deletion batch.
 */
function removeEntryMedia(entries: string): string[] {
  return [
    `INSERT OR IGNORE INTO award_media_deletions(id) SELECT id FROM assets WHERE entryId IN (${entries})`,
    `DELETE FROM assets WHERE entryId IN (${entries})`,
  ];
}

/** Builds the ordered cleanup shared by category and whole-award deletion.
 * @param categories Parameterized query selecting the authorized categories.
 * @returns SQL statements to execute together in one database transaction.
 */
function removeCategories(categories: string): string[] {
  const entries = `SELECT id FROM entries WHERE categoryId IN (${categories})`;
  return [
    ...removeEntryMedia(entries),
    `DELETE FROM votes WHERE categoryId IN (${categories}) OR entryId IN (${entries})`,
    `DELETE FROM upvotes WHERE categoryId IN (${categories})`,
    `DELETE FROM entries WHERE categoryId IN (${categories})`,
    `DELETE FROM categories WHERE id IN (${categories})`,
  ];
}

/** Deletes a category and its submissions while the ceremony accepts nominations.
 * @param awardId Selected ceremony identifier.
 * @param categoryId Category to remove from the ceremony.
 * @param userId Signed-in category creator or ceremony organizer.
 * @returns Resolves once the category is gone and media cleanup is scheduled.
 * @throws AppError If the category is missing, unauthorized or locked.
 */
async function deleteCategory(
  awardId: number,
  categoryId: string,
  userId: string,
): Promise<void> {
  const database = db();
  const target = `SELECT c.id FROM categories c JOIN ceremony a ON a.id=COALESCE(c.ceremonyId,1)
    WHERE c.id=?1 AND a.id=?2 AND a.phase='nominations' AND (c.creatorId=?3 OR a.ownerId=?3)`;
  const results = await database.batch(
    removeCategories(target).map((query) =>
      database.prepare(query).bind(categoryId, awardId, userId),
    ),
  );
  if (!results.at(-1)?.meta.changes) {
    const category = await database
      .prepare(
        "SELECT id FROM categories WHERE id=? AND COALESCE(ceremonyId,1)=?",
      )
      .bind(categoryId, awardId)
      .first();
    if (!category)
      throw new AppError("Category not found in this ceremony.", 404);
    throw new AppError(
      "Only the category creator or award admin can delete this category before voting starts.",
      403,
    );
  }
  waitUntil(purgeAwardMedia());
}

/** Removes an owned award and its dependent records in a single database transaction.
 * @param awardId The explicitly selected ceremony identifier.
 * @param ownerId The signed-in creator's account identifier.
 * @returns Resolves once the award is inaccessible and media cleanup has been scheduled.
 * @throws AppError If the award does not exist or the creator no longer owns it.
 */
async function deleteAward(awardId: number, ownerId: string): Promise<void> {
  const award = "SELECT id FROM ceremony WHERE id=?1 AND ownerId=?2";
  const categories = `SELECT id FROM categories WHERE COALESCE(ceremonyId,1) IN (${award})`;
  const queries = [
    ...removeCategories(categories),
    `DELETE FROM invitations WHERE ceremonyId IN (${award})`,
    `DELETE FROM ceremony_members WHERE ceremonyId IN (${award})`,
    "DELETE FROM ceremony WHERE id=?1 AND ownerId=?2",
  ];
  const database = db();
  const result = await database.batch(
    queries.map((query) => database.prepare(query).bind(awardId, ownerId)),
  );
  if (!result.at(-1)?.meta.changes)
    throw new AppError("This ceremony could not be found.", 404);
  waitUntil(purgeAwardMedia());
}

/** Registers or authenticates an account and accepts its invitation when present.
 * @param request Incoming request.
 * @param action Requested authentication action.
 * @param input Untrusted form values.
 * @returns Session response and the invited ceremony identifier when applicable.
 * @throws AppError For invalid credentials or duplicate accounts.
 */
async function authenticate(
  request: Request,
  action: string,
  input: Record<string, unknown>,
): Promise<Response> {
  await rateLimit(`auth:${request.headers.get("cf-connecting-ip") ?? "local"}`);
  const email = field(input.email, "Email", 254).toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))
    throw new AppError("Enter a valid email address.");
  await rateLimit(`auth-email:${email}`, 15);
  const password = field(
    input.password,
    "Password",
    128,
    action === "login" ? 1 : 10,
  );
  const invitation = await getInvitation(request);
  const existing = await db()
    .prepare("SELECT id,password FROM users WHERE email=?")
    .bind(email)
    .first<{ id: string; password: string | null }>();
  if (action === "login") {
    const candidate = await passwordHash(
      password,
      existing?.password?.split(":")[0] ?? "missing-account-verifier",
    );
    if (!existing?.password || !equal(candidate, existing.password))
      throw new AppError("The email or password is incorrect.", 401);
    if (invitation)
      await db()
        .prepare(
          "INSERT OR IGNORE INTO ceremony_members(ceremonyId,userId) VALUES(?,?)",
        )
        .bind(invitation.ceremonyId, existing.id)
        .run();
    return json({ ok: true, ceremonyId: invitation?.ceremonyId }, 200, {
      "Set-Cookie": await createSession(request, existing.id),
    });
  }
  if (existing)
    throw new AppError(
      "An account already uses this email. Sign in to create an award or link your accounts.",
      409,
    );
  const id = crypto.randomUUID();
  const insert = db()
    .prepare(
      "INSERT INTO users(id,name,email,password,createdAt) VALUES(?,?,?,?,?)",
    )
    .bind(
      id,
      field(input.name, "Your name", 80),
      email,
      await passwordHash(password),
      Date.now(),
    );
  const statements = [insert];
  if (invitation)
    statements.push(
      db()
        .prepare("INSERT INTO ceremony_members(ceremonyId,userId) VALUES(?,?)")
        .bind(invitation.ceremonyId, id),
    );
  await db().batch(statements);
  const ceremonyId = invitation?.ceremonyId;
  return json({ ok: true, ceremonyId }, 201, {
    "Set-Cookie": await createSession(request, id),
  });
}

/** Determines an upload's allowed media type from its byte signature.
 * @param bytes First bytes of a file.
 * @param declared Browser-supplied MIME type.
 * @returns Verified MIME type, or null for unsupported content.
 */
function mediaType(bytes: Uint8Array, declared: string): string | null {
  const ascii = new TextDecoder().decode(bytes);
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff)
    return "image/jpeg";
  if (bytes[0] === 0x89 && ascii.slice(1, 4) === "PNG") return "image/png";
  if (ascii.startsWith("GIF87a") || ascii.startsWith("GIF89a"))
    return "image/gif";
  if (ascii.startsWith("RIFF") && ascii.slice(8, 12) === "WEBP")
    return "image/webp";
  if (
    ["ftyp", "moov", "mdat", "wide"].includes(ascii.slice(4, 8)) &&
    ["video/mp4", "video/quicktime"].includes(declared)
  )
    return declared;
  return null;
}

/** Validates and stores a staged image or video upload.
 * @param request Multipart media request.
 * @returns Staged asset metadata.
 * @throws AppError When unauthorized, closed, oversized, or unsupported.
 */
async function upload(request: Request): Promise<Response> {
  const user = await requireUser(request);
  await requirePhase(request, "nominations");
  await rateLimit(`upload:${user.id}`, 20);
  if (Number(request.headers.get("content-length")) > MAX_MULTIPART_BYTES)
    throw new AppError("Each file must be 25 MB or smaller.", 413);
  const form = await request.formData();
  const file = form.get("file");
  if (!(file instanceof File) || file.size === 0)
    throw new AppError("Choose an image or video.");
  if (file.size > MAX_FILE_BYTES)
    throw new AppError("Each file must be 25 MB or smaller.", 413);
  const type = mediaType(
    new Uint8Array(await file.slice(0, 32).arrayBuffer()),
    file.type,
  );
  if (!type)
    throw new AppError("Supported formats: JPG, PNG, GIF, WebP, MP4, and MOV.");
  if (!env.BUCKET) throw new AppError("File storage is unavailable.", 503);
  const id = crypto.randomUUID();
  const name = file.name.slice(0, 200);
  await env.BUCKET.put(id, file.stream(), {
    httpMetadata: { contentType: type },
  });
  try {
    await db()
      .prepare("INSERT INTO assets(id,userId,name,type,size) VALUES(?,?,?,?,?)")
      .bind(id, user.id, name, type, file.size)
      .run();
  } catch (error) {
    await env.BUCKET.delete(id);
    throw error;
  }
  return json({ id, name, type, size: file.size }, 201);
}

/** Executes a ceremony-scoped mutation with ownership and membership authorization.
 * @param request Incoming request.
 * @param path Mutation name.
 * @param input Untrusted values.
 * @returns Mutation result.
 * @throws AppError For forbidden actions, invalid nominations, or closed phases.
 */
async function mutate(
  request: Request,
  path: string,
  input: Record<string, unknown>,
): Promise<Response> {
  if (["signup", "login"].includes(path))
    return authenticate(request, path, input);
  if (path === "setup")
    throw new AppError("Sign in before creating an award.", 401);
  const user = await requireUser(request);
  if (path === "logout") {
    await db()
      .prepare("DELETE FROM sessions WHERE token=?")
      .bind(await hash(cookie(request, "afterparty_session")))
      .run();
    return json({ ok: true }, 200, {
      "Set-Cookie": setCookie(request, "afterparty_session", "", 0),
    });
  }
  if (path === "ceremonies") {
    await rateLimit(`ceremony:${user.id}`, 10);
    const ceremonyId = await createAward(
      user.id,
      field(input.ceremonyName, "Ceremony name", 80),
      input.starters === true,
    );
    return json({ ok: true, ceremonyId }, 201);
  }
  const award = await getCeremony(request);
  if (path.startsWith("admin/") && award?.ownerId !== user.id)
    throw new AppError("Only the creator of this ceremony can manage it.", 403);
  if (!award) throw new AppError("Choose or create a ceremony first.", 409);
  if (path === "admin/delete") {
    if (input.awardId !== award.id)
      throw new AppError("Select the award you want to delete and try again.");
    await deleteAward(award.id, user.id);
    return json({ ok: true });
  }
  if (path === "admin/duplicate" || path === "admin/delete-entry") {
    await requirePhase(request, "nominations");
    const entryId = field(input.entryId, "Entry");
    const target = `SELECT e.id FROM entries e JOIN categories c ON c.id=e.categoryId
      JOIN ceremony a ON a.id=COALESCE(c.ceremonyId,1)
      WHERE e.id=?1 AND a.id=?2 AND a.ownerId=?3 AND a.phase='nominations'`;
    const parameters = [entryId, award.id, user.id];
    const database = db();
    if (path === "admin/duplicate") {
      if (typeof input.duplicate !== "boolean")
        throw new AppError("Choose whether this nomination is a duplicate.");
      const result = await database
        .prepare(`UPDATE entries SET duplicate=?4 WHERE id IN (${target})`)
        .bind(...parameters, Number(input.duplicate))
        .run();
      if (!result.meta.changes)
        throw new AppError("This nomination is unavailable.", 404);
    } else {
      const queries = [
        ...removeEntryMedia(target),
        `DELETE FROM entries WHERE id IN (${target})`,
      ];
      const results = await database.batch(
        queries.map((query) => database.prepare(query).bind(...parameters)),
      );
      if (!results.at(-1)?.meta.changes)
        throw new AppError("This nomination is unavailable.", 404);
      waitUntil(purgeAwardMedia());
    }
    return json({ ok: true });
  }
  if (path === "join") {
    await db()
      .prepare(
        "INSERT OR IGNORE INTO ceremony_members(ceremonyId,userId) VALUES(?,?)",
      )
      .bind(award.id, user.id)
      .run();
    return json({ ok: true, ceremonyId: award.id });
  }
  if (path === "admin/invites") {
    await rateLimit(`invite:${user.id}`, 20);
    const raw = token();
    await db()
      .prepare(
        "INSERT INTO invitations(tokenHash,ceremonyId,createdBy,createdAt) VALUES(?,?,?,?)",
      )
      .bind(await hash(raw), award.id, user.id, Date.now())
      .run();
    return json({ url: `${new URL(request.url).origin}/?invite=${raw}` }, 201);
  }
  if (path === "categories") {
    await requirePhase(request, "nominations");
    await rateLimit(`category:${user.id}`, 15);
    const types = input.types !== undefined ? input.types : [input.type];
    if (
      !Array.isArray(types) ||
      !types.length ||
      new Set(types).size !== types.length ||
      !types.every((type) => NOMINATION_KINDS.includes(type))
    )
      throw new AppError("Choose at least one format.");
    const theme = Number(input.theme);
    const result = await db()
      .prepare(
        "INSERT INTO categories(id,ceremonyId,title,description,types,theme,creatorId,createdAt) SELECT ?,?,?,?,?,?,?,? WHERE EXISTS(SELECT 1 FROM ceremony WHERE id=? AND phase='nominations')",
      )
      .bind(
        crypto.randomUUID(),
        award.id,
        field(input.title, "Category name", 70),
        field(input.description ?? "", "Description", 250, 0),
        JSON.stringify(types),
        Number.isInteger(theme) && theme >= 0 && theme < 6 ? theme : 0,
        user.id,
        Date.now(),
        award.id,
      )
      .run();
    if (!result.meta.changes)
      throw new AppError("Nominations have just closed.", 409);
  } else if (path === "delete-category") {
    await requirePhase(request, "nominations");
    await deleteCategory(
      award.id,
      field(input.categoryId, "Category"),
      user.id,
    );
  } else if (path === "upvote") {
    await requirePhase(request, "nominations");
    const categoryId = field(input.categoryId, "Category");
    if (
      !(await db()
        .prepare(
          "SELECT id FROM categories WHERE id=? AND COALESCE(ceremonyId,1)=?",
        )
        .bind(categoryId, award.id)
        .first())
    )
      throw new AppError("Category not found in this ceremony.", 404);
    if (input.active === true)
      await db()
        .prepare(
          "INSERT OR IGNORE INTO upvotes(categoryId,userId) SELECT c.id,? FROM categories c JOIN ceremony a ON a.id=COALESCE(c.ceremonyId,1) WHERE c.id=? AND a.id=? AND a.phase='nominations'",
        )
        .bind(user.id, categoryId, award.id)
        .run();
    else
      await db()
        .prepare(
          "DELETE FROM upvotes WHERE categoryId=? AND userId=? AND EXISTS(SELECT 1 FROM ceremony WHERE id=? AND phase='nominations')",
        )
        .bind(categoryId, user.id, award.id)
        .run();
  } else if (path === "entries") {
    await requirePhase(request, "nominations");
    await rateLimit(`entry:${user.id}`, 40);
    const categoryId = field(input.categoryId, "Category");
    const category = await db()
      .prepare(
        "SELECT types FROM categories WHERE id=? AND COALESCE(ceremonyId,1)=?",
      )
      .bind(categoryId, award.id)
      .first<{ types: string }>();
    if (!category)
      throw new AppError("Category not found in this ceremony.", 404);
    const types: string[] = JSON.parse(category.types);
    const acceptsText = types.includes("text");
    const mixed = acceptsText && types.length > 1;
    const text = field(
      input.text ?? (mixed ? input.title : undefined) ?? "",
      "Nomination text",
      5000,
      0,
    );
    const ids = input.assetIds === undefined ? [] : input.assetIds;
    if (
      !Array.isArray(ids) ||
      ids.length > 1 ||
      ids.some((id) => typeof id !== "string")
    )
      throw new AppError(
        "A nomination can include exactly one image or video file.",
      );
    const files = ids.length
      ? (
          await db()
            .prepare(
              "SELECT id,type,size FROM assets WHERE id=? AND userId=? AND entryId IS NULL",
            )
            .bind(ids[0], user.id)
            .all<Asset>()
        ).results
      : [];
    if (files.length !== ids.length)
      throw new AppError("The file is unavailable. Please upload it again.");
    const validation = nominationError(
      types,
      input.kind,
      text,
      files.map((f) => f.type),
    );
    if (validation) throw new AppError(validation);
    const kind = nominationKind(files[0]?.type);
    const description = field(
      input.description ?? (acceptsText ? "" : text),
      "Description",
      5000,
      0,
    );
    const id = crypto.randomUUID();
    const assetCondition = files.length
      ? " AND EXISTS(SELECT 1 FROM assets WHERE id=? AND userId=? AND entryId IS NULL)"
      : "";
    const statements = [
      db()
        .prepare(
          `INSERT INTO entries(id,kind,categoryId,title,nominee,text,description,userId,createdAt) SELECT ?,?,c.id,?,?,?,?,?,? FROM categories c JOIN ceremony a ON a.id=COALESCE(c.ceremonyId,1)
           WHERE c.id=? AND a.id=? AND a.phase='nominations'${assetCondition}`,
        )
        .bind(
          id,
          kind,
          acceptsText ? "" : field(input.title, "Entry title", 120),
          field(input.nominee, "Nominee", 100),
          acceptsText ? text : "",
          description,
          user.id,
          Date.now(),
          categoryId,
          award.id,
          ...(files.length ? [files[0].id, user.id] : []),
        ),
    ];
    if (files.length)
      statements.push(
        db()
          .prepare(
            "UPDATE assets SET entryId=? WHERE id=? AND userId=? AND entryId IS NULL AND EXISTS(SELECT 1 FROM entries WHERE id=?)",
          )
          .bind(id, files[0].id, user.id, id),
      );
    const result = await db().batch(statements);
    if (!result[0].meta.changes)
      throw new AppError(
        "Nominations closed or this file was already submitted. Please refresh and try again.",
        409,
      );
  } else if (path === "vote") {
    await requirePhase(request, "voting");
    const entryId = field(input.entryId, "Entry");
    const entry = await db()
      .prepare(
        "SELECT e.categoryId,c.voteLimit FROM entries e JOIN categories c ON c.id=e.categoryId WHERE e.id=? AND e.duplicate=0 AND c.included=1 AND COALESCE(c.ceremonyId,1)=?",
      )
      .bind(entryId, award.id)
      .first<{ categoryId: string; voteLimit: number }>();
    if (!entry)
      throw new AppError("This entry is not on this ceremony's ballot.", 404);
    const ballot = [entry.categoryId, user.id] as const;
    const now = Date.now();
    const votingOpen =
      "EXISTS(SELECT 1 FROM ceremony WHERE id=? AND phase='voting' AND endsAt>?)";
    if (input.remove === true) {
      const result = await db()
        .prepare(
          `DELETE FROM votes WHERE categoryId=? AND userId=? AND entryId=? AND ${votingOpen}`,
        )
        .bind(...ballot, entryId, award.id, now)
        .run();
      if (!result.meta.changes) await requirePhase(request, "voting");
    } else {
      const add = db()
        .prepare(
          `INSERT INTO votes(categoryId,userId,entryId,createdAt)
           SELECT ?,?,?,? WHERE ${votingOpen}
             AND (SELECT COUNT(*) FROM votes WHERE categoryId=? AND userId=?) < ?
           ON CONFLICT(categoryId,userId,entryId) DO NOTHING`,
        )
        .bind(
          ...ballot,
          entryId,
          now,
          award.id,
          now,
          ...ballot,
          entry.voteLimit,
        );
      const statements = [add];
      if (entry.voteLimit === 1)
        statements.unshift(
          db()
            .prepare(
              `DELETE FROM votes WHERE categoryId=? AND userId=? AND entryId<>? AND ${votingOpen}`,
            )
            .bind(...ballot, entryId, award.id, now),
        );
      const results = await db().batch(statements);
      const result = results[results.length - 1];
      if (!result.meta.changes) {
        await requirePhase(request, "voting");
        const alreadyVoted = await db()
          .prepare(
            "SELECT 1 FROM votes WHERE categoryId=? AND userId=? AND entryId=?",
          )
          .bind(...ballot, entryId)
          .first();
        if (!alreadyVoted)
          throw new AppError(
            "You've used all your votes for this category. Remove a vote to choose another entry.",
            409,
          );
      }
    }
  } else if (path === "admin/start") {
    await requirePhase(request, "nominations");
    const ids = Array.isArray(input.categoryIds)
      ? [...new Set(input.categoryIds)]
      : [];
    if (
      !ids.length ||
      ids.length > 100 ||
      ids.some((id) => typeof id !== "string")
    )
      throw new AppError("Select at least one category.");
    const selectedIds = JSON.stringify(ids);
    const valid = await db()
      .prepare(
        `SELECT c.id,c.voteLimit,COUNT(e.id) AS entryCount
         FROM categories c JOIN entries e ON e.categoryId=c.id AND e.duplicate=0
         WHERE COALESCE(c.ceremonyId,1)=? AND c.id IN (SELECT value FROM json_each(?))
         GROUP BY c.id`,
      )
      .bind(award.id, selectedIds)
      .all<{ id: string; voteLimit: number; entryCount: number }>();
    if (valid.results.length !== ids.length)
      throw new AppError(
        "Every selected category must belong to this ceremony and have at least one entry.",
      );
    const suppliedLimits = input.voteLimits;
    if (
      suppliedLimits !== undefined &&
      (!suppliedLimits ||
        typeof suppliedLimits !== "object" ||
        Array.isArray(suppliedLimits) ||
        Object.keys(suppliedLimits).some((id) => !ids.includes(id)))
    )
      throw new AppError("Set vote limits for selected categories only.");
    const voteLimits: Record<string, number> = Object.create(null);
    for (const category of valid.results) {
      const override = (
        suppliedLimits as Record<string, unknown> | undefined
      )?.[category.id];
      const limit = override === undefined ? category.voteLimit : override;
      if (
        typeof limit !== "number" ||
        !Number.isSafeInteger(limit) ||
        limit < 1 ||
        limit > category.entryCount
      )
        throw new AppError(
          "Votes per person must be a whole number from 1 to the number of entries in that category.",
        );
      voteLimits[category.id] = limit;
    }
    const endsAt = Number(input.endsAt);
    if (
      !Number.isFinite(endsAt) ||
      endsAt < Date.now() + 60000 ||
      endsAt > Date.now() + 366 * 86400000
    )
      throw new AppError(
        "Choose a voting deadline between one minute and one year from now.",
      );
    const limits = JSON.stringify(voteLimits);
    const ready = `WITH ballot AS (SELECT key AS categoryId, value AS voteLimit FROM json_each(?1)),
      ready AS (SELECT id FROM ceremony WHERE id=?2 AND phase='nominations'
        AND NOT EXISTS(SELECT 1 FROM ballot b WHERE b.voteLimit > (
          SELECT COUNT(*) FROM entries e WHERE e.categoryId=b.categoryId AND e.duplicate=0
        )))`;
    const result = await db().batch([
      db()
        .prepare(
          `${ready} UPDATE categories
           SET included=EXISTS(SELECT 1 FROM ballot WHERE categoryId=categories.id),
               voteLimit=COALESCE((SELECT ballot.voteLimit FROM ballot WHERE categoryId=categories.id), categories.voteLimit)
           WHERE COALESCE(ceremonyId,1) IN (SELECT id FROM ready)`,
        )
        .bind(limits, award.id),
      db()
        .prepare(
          `${ready} UPDATE ceremony SET phase='voting',endsAt=?3 WHERE id IN (SELECT id FROM ready)`,
        )
        .bind(limits, award.id, endsAt),
    ]);
    if (!result[1].meta.changes)
      throw new AppError(
        "The ballot changed. Review the categories and try again.",
        409,
      );
  } else if (path === "admin/close") {
    await requirePhase(request, "voting");
    await db()
      .prepare(
        "UPDATE ceremony SET phase='closed',endsAt=? WHERE id=? AND phase='voting'",
      )
      .bind(Date.now(), award.id)
      .run();
  } else if (path === "admin/reveal") {
    await requirePhase(request, "closed");
    await db()
      .prepare(
        "UPDATE ceremony SET revealed=1 WHERE id=? AND (phase='closed' OR (phase='voting' AND endsAt<=?))",
      )
      .bind(award.id, Date.now())
      .run();
  } else throw new AppError("Not found.", 404);
  return json({ ok: true });
}

/** Handles same-origin mutations and upload requests.
 * @param request Incoming request.
 * @returns Mutation result or a safe error.
 */
export async function POST(request: Request): Promise<Response> {
  try {
    checkOrigin(request);
    const path = new URL(request.url).pathname.slice(5);
    if (path === "upload") return await upload(request);
    return await mutate(request, path, await body(request));
  } catch (error) {
    return failure(error);
  }
}

/** Converts exceptions into safe, consistently shaped responses.
 * @param error Thrown exception.
 * @returns JSON error response.
 */
function failure(error: unknown): Response {
  if (error instanceof AppError)
    return json({ error: error.message }, error.status);
  console.error(
    "Award request failed",
    error instanceof Error ? error.message : "Unknown failure",
  );
  return json({ error: "Something went wrong. Please try again." }, 500);
}
