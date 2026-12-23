import { env } from "cloudflare:workers";
import type { User } from "./types";

/** Describes an expected request failure with a safe message and HTTP status. */
export class AppError extends Error {
  /** Creates a request error.
   * @param message Safe explanation for the visitor.
   * @param status HTTP response status.
   */
  constructor(
    message: string,
    public status = 400,
  ) {
    super(message);
  }
}

/** Returns the persistent database.
 * @returns Configured D1 database.
 * @throws AppError When storage has not been provisioned.
 */
export function db(): D1Database {
  if (!env.DB)
    throw new AppError(
      "The database is not connected yet. Please try again shortly.",
      503,
    );
  return env.DB;
}

/** Hashes a value for storage without retaining its plaintext.
 * @param value Raw secret.
 * @returns SHA-256 hexadecimal digest.
 */
export async function hash(value: string): Promise<string> {
  const bytes = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(value),
  );
  return Array.from(new Uint8Array(bytes), (x) =>
    x.toString(16).padStart(2, "0"),
  ).join("");
}

/** Generates an unpredictable URL-safe token.
 * @returns Random token with 256 bits of entropy.
 */
export function token(): string {
  return Array.from(crypto.getRandomValues(new Uint8Array(32)), (x) =>
    x.toString(16).padStart(2, "0"),
  ).join("");
}

/** Reads one cookie from an incoming request.
 * @param request Incoming HTTP request.
 * @param name Cookie name.
 * @returns Cookie value, or an empty string.
 */
export function cookie(request: Request, name: string): string {
  return (
    request.headers
      .get("cookie")
      ?.split(";")
      .map((x) => x.trim())
      .find((x) => x.startsWith(`${name}=`))
      ?.slice(name.length + 1) ?? ""
  );
}

/** Formats a browser cookie with transport and CSRF protections.
 * @param request Incoming request for HTTPS detection.
 * @param name Cookie name.
 * @param value Cookie value.
 * @param seconds Lifetime in seconds.
 * @param oauth Whether a cross-site OAuth form callback needs this cookie.
 * @returns Set-Cookie header value.
 */
export function setCookie(
  request: Request,
  name: string,
  value: string,
  seconds: number,
  oauth = false,
): string {
  const secure = new URL(request.url).protocol === "https:";
  return `${name}=${value}; Path=/; HttpOnly; SameSite=${oauth && secure ? "None" : "Lax"}; Max-Age=${seconds}${secure ? "; Secure" : ""}`;
}

/** Resolves a signed-in app account from an opaque session cookie.
 * @param request Incoming request.
 * @returns Account or null when the session is absent or expired.
 */
export async function currentUser(request: Request): Promise<User | null> {
  const raw = cookie(request, "afterparty_session");
  if (!raw) return null;
  return db()
    .prepare(
      "SELECT u.id,u.name,u.email FROM users u JOIN sessions s ON s.userId=u.id WHERE s.token=? AND s.expiresAt>?",
    )
    .bind(await hash(raw), Date.now())
    .first<User>();
}

/** Requires a signed-in account.
 * @param request Incoming request.
 * @returns Signed-in account.
 * @throws AppError When unauthenticated.
 */
export async function requireUser(request: Request): Promise<User> {
  const user = await currentUser(request);
  if (!user) throw new AppError("Sign in to join the awards.", 401);
  return user;
}

/** Creates a revocable thirty-day session.
 * @param request Incoming request.
 * @param userId Account identifier.
 * @returns Set-Cookie header for the new session.
 */
export async function createSession(
  request: Request,
  userId: string,
): Promise<string> {
  const raw = token();
  await db()
    .prepare("INSERT INTO sessions(token,userId,expiresAt) VALUES(?,?,?)")
    .bind(await hash(raw), userId, Date.now() + 30 * 86400000)
    .run();
  return setCookie(request, "afterparty_session", raw, 30 * 86400);
}

/** Derives a salted password verifier using the Workers-supported PBKDF2 limit.
 * @param password Account password.
 * @param salt Optional existing salt for verification.
 * @returns Salted password verifier.
 */
export async function passwordHash(
  password: string,
  salt = token(),
): Promise<string> {
  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(password),
    "PBKDF2",
    false,
    ["deriveBits"],
  );
  const bits = await crypto.subtle.deriveBits(
    {
      name: "PBKDF2",
      hash: "SHA-256",
      iterations: 100000,
      salt: new TextEncoder().encode(salt),
    },
    key,
    256,
  );
  return `${salt}:${Array.from(new Uint8Array(bits), (x) => x.toString(16).padStart(2, "0")).join("")}`;
}

/** Compares secrets without content-dependent early exits.
 * @param a First value.
 * @param b Second value.
 * @returns Whether both values match.
 */
export function equal(a: string, b: string): boolean {
  let difference = a.length ^ b.length;
  for (let i = 0; i < Math.max(a.length, b.length); i++)
    difference |= (a.charCodeAt(i) || 0) ^ (b.charCodeAt(i) || 0);
  return difference === 0;
}

/** Rejects cross-origin writes.
 * @param request Incoming request.
 * @throws AppError When the Origin does not match the app.
 */
export function checkOrigin(request: Request): void {
  if (request.headers.get("origin") !== new URL(request.url).origin)
    throw new AppError("Please reload the page and try again.", 403);
}

/** Applies a persistent fixed-window rate limit.
 * @param key Scope identifier.
 * @param limit Allowed requests per ten-minute window.
 * @throws AppError When the rate limit is reached.
 */
export async function rateLimit(key: string, limit = 25): Promise<void> {
  const now = Date.now();
  const row = await db()
    .prepare(
      "INSERT INTO rate_limits(key,count,expiresAt) VALUES(?,1,?) ON CONFLICT(key) DO UPDATE SET count=CASE WHEN expiresAt<? THEN 1 ELSE count+1 END, expiresAt=CASE WHEN expiresAt<? THEN excluded.expiresAt ELSE expiresAt END RETURNING count",
    )
    .bind(await hash(key), now + 600000, now, now)
    .first<{ count: number }>();
  if ((row?.count ?? 0) > limit)
    throw new AppError(
      "Too many attempts. Please wait ten minutes and try again.",
      429,
    );
}

/** Reads a bounded text field.
 * @param value Untrusted input.
 * @param label Field label used in errors.
 * @param max Maximum length.
 * @param min Minimum length.
 * @returns Trimmed, validated string.
 * @throws AppError When the value is missing or outside bounds.
 */
export function field(
  value: unknown,
  label: string,
  max = 200,
  min = 1,
): string {
  if (
    typeof value !== "string" ||
    value.trim().length < min ||
    value.trim().length > max
  )
    throw new AppError(
      `${label} must be between ${min} and ${max} characters.`,
    );
  return value.trim();
}

/** Names the award preference separately for each account on a shared browser.
 * @param userId Signed-in account identifier.
 * @returns Cookie name for the account's most recent award.
 */
export function awardCookieName(userId: string): string {
  return `afterparty_award_${userId}`;
}

/** Resolves explicit links first, then prefers the saved award among joined ceremonies.
 * @param request Incoming request with an optional award query parameter.
 * @returns Selected ceremony, or null when the account has no ceremony.
 * @throws AppError When the ceremony identifier is invalid or missing.
 */
export async function getCeremony(request: Request) {
  const invite = await getInvitation(request);
  const selected = invite
    ? String(invite.ceremonyId)
    : new URL(request.url).searchParams.get("award");
  const user = await currentUser(request);
  if (!user) return null;
  if (
    selected !== null &&
    (!/^[1-9]\d*$/.test(selected) || !Number.isSafeInteger(Number(selected)))
  )
    throw new AppError("This ceremony link is invalid.");
  const query = selected
    ? db().prepare("SELECT * FROM ceremony WHERE id=?").bind(Number(selected))
    : db()
        .prepare(
          "SELECT c.* FROM ceremony c WHERE c.ownerId=? OR EXISTS(SELECT 1 FROM ceremony_members m WHERE m.ceremonyId=c.id AND m.userId=?) ORDER BY (c.id=?) DESC, c.id DESC LIMIT 1",
        )
        .bind(user.id, user.id, cookie(request, awardCookieName(user.id)));
  const row = await query.first<{
    id: number;
    name: string;
    phase: string;
    endsAt: number | null;
    revealed: number;
    ownerId: string;
  }>();
  if (selected && !row)
    throw new AppError("This ceremony could not be found.", 404);
  if (row?.phase === "voting" && row.endsAt && Date.now() >= row.endsAt)
    row.phase = "closed";
  return row;
}

/** Resolves a shareable invitation without exposing ceremony entries.
 * @param request Request containing an optional invitation token.
 * @returns Invited ceremony preview, or null without an invitation.
 * @throws AppError When the invitation is invalid or no longer available.
 */
export async function getInvitation(
  request: Request,
): Promise<{ ceremonyId: number; name: string } | null> {
  const raw = new URL(request.url).searchParams.get("invite");
  if (raw === null) return null;
  if (!/^[a-f0-9]{64}$/.test(raw))
    throw new AppError(
      "This invitation link is invalid. Ask your friend for a new link.",
      404,
    );
  const invitation = await db()
    .prepare(
      "SELECT i.ceremonyId,c.name FROM invitations i JOIN ceremony c ON c.id=i.ceremonyId WHERE i.tokenHash=?",
    )
    .bind(await hash(raw))
    .first<{ ceremonyId: number; name: string }>();
  if (!invitation)
    throw new AppError(
      "This invitation is no longer available. Ask your friend for a new link.",
      404,
    );
  return invitation;
}

/** Requires the ceremony to be in a particular phase.
 * @param request Incoming participant request.
 * @param phase Required phase.
 * @returns Current ceremony.
 * @throws AppError When setup or the requested phase is unavailable.
 */
export async function requirePhase(request: Request, phase: string) {
  const ceremony = await getCeremony(request);
  const user = await currentUser(request);
  if (
    ceremony &&
    user &&
    ceremony.ownerId !== user.id &&
    !(await db()
      .prepare("SELECT 1 FROM ceremony_members WHERE ceremonyId=? AND userId=?")
      .bind(ceremony.id, user.id)
      .first())
  )
    throw new AppError("Join this ceremony before taking part.", 403);
  if (!ceremony || ceremony.phase !== phase)
    throw new AppError(
      phase === "voting"
        ? "Voting is not open. The deadline may have passed."
        : "Nominations are closed for this ceremony.",
      409,
    );
  return ceremony;
}

/** Serializes an API response and prevents caching of private data.
 * @param data JSON-compatible response payload.
 * @param status HTTP status.
 * @param headers Additional response headers.
 * @returns JSON response.
 */
export function json(
  data: unknown,
  status = 200,
  headers: Record<string, string> = {},
): Response {
  return Response.json(data, {
    status,
    headers: { "Cache-Control": "no-store", ...headers },
  });
}
