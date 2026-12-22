import { env } from "cloudflare:workers";
import {
  AppError,
  cookie,
  createSession,
  currentUser,
  getInvitation,
  db,
  equal,
  hash,
  rateLimit,
  setCookie,
  token,
} from "./server";
import { selectionQuery } from "./invitations";

type Provider = "google" | "apple";
type Claims = {
  sub: string;
  iss: string;
  aud: string | string[];
  exp: number;
  iat: number;
  nonce?: string;
  email?: string;
  email_verified?: boolean | string;
  name?: string;
};

/** Encodes bytes or JSON as unpadded base64url.
 * @param value Bytes or a JSON-compatible object.
 * @returns URL-safe encoded value.
 */
function encode(value: Uint8Array | object): string {
  const bytes =
    value instanceof Uint8Array
      ? value
      : new TextEncoder().encode(JSON.stringify(value));
  return btoa(String.fromCharCode(...bytes))
    .replace(/=/g, "")
    .replace(/\+/g, "-")
    .replace(/\//g, "_");
}

/** Decodes an unpadded base64url value.
 * @param value Encoded token segment.
 * @returns Decoded bytes.
 */
function decode(value: string): Uint8Array<ArrayBuffer> {
  return Uint8Array.from(
    atob(
      value
        .replace(/-/g, "+")
        .replace(/_/g, "/")
        .padEnd(Math.ceil(value.length / 4) * 4, "="),
    ),
    (c) => c.charCodeAt(0),
  );
}

/** Validates a provider name and its configuration.
 * @param value Requested provider.
 * @returns Supported configured provider.
 * @throws AppError When unavailable.
 */
function provider(value: string): Provider {
  if (value === "google" && env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET)
    return value;
  if (
    value === "apple" &&
    env.APPLE_CLIENT_ID &&
    env.APPLE_TEAM_ID &&
    env.APPLE_KEY_ID &&
    env.APPLE_PRIVATE_KEY
  )
    return value;
  throw new AppError(
    "This sign-in provider has not been connected by the host yet.",
  );
}

/** Signs the short-lived Apple OAuth client assertion.
 * @returns Apple client secret JWT.
 * @throws Error When the configured private key cannot be imported.
 */
async function appleSecret(): Promise<string> {
  const pem = env
    .APPLE_PRIVATE_KEY!.replace(/\\n/g, "\n")
    .replace(/-----[^-]+-----/g, "")
    .replace(/\s/g, "");
  const key = await crypto.subtle.importKey(
    "pkcs8",
    Uint8Array.from(atob(pem), (c) => c.charCodeAt(0)),
    { name: "ECDSA", namedCurve: "P-256" },
    false,
    ["sign"],
  );
  const now = Math.floor(Date.now() / 1000);
  const unsigned = `${encode({ alg: "ES256", kid: env.APPLE_KEY_ID })}.${encode({ iss: env.APPLE_TEAM_ID, iat: now, exp: now + 300, aud: "https://appleid.apple.com", sub: env.APPLE_CLIENT_ID })}`;
  const signature = await crypto.subtle.sign(
    { name: "ECDSA", hash: "SHA-256" },
    key,
    new TextEncoder().encode(unsigned),
  );
  return `${unsigned}.${encode(new Uint8Array(signature))}`;
}

/** Verifies provider-signed identity claims against its official public keys.
 * @param idToken Signed identity token from the token endpoint.
 * @param source Provider being authenticated.
 * @param nonce Single-use flow nonce.
 * @returns Verified account claims.
 * @throws AppError When any signature or identity assertion is invalid.
 */
async function verify(
  idToken: string,
  source: Provider,
  nonce: string,
): Promise<Claims> {
  const parts = idToken.split(".");
  if (parts.length !== 3)
    throw new AppError("The sign-in response was invalid.");
  const header = JSON.parse(new TextDecoder().decode(decode(parts[0])));
  const claims: Claims = JSON.parse(new TextDecoder().decode(decode(parts[1])));
  if (header.alg !== "RS256" || typeof header.kid !== "string")
    throw new AppError("The identity signature was invalid.");
  const response = await fetch(
    source === "google"
      ? "https://www.googleapis.com/oauth2/v3/certs"
      : "https://appleid.apple.com/auth/keys",
  );
  if (!response.ok)
    throw new AppError(
      "The identity provider is temporarily unavailable.",
      502,
    );
  const jwks = (await response.json()) as {
    keys: (JsonWebKey & { kid: string })[];
  };
  const jwk = jwks.keys.find(
    (key) => key.kid === header.kid && key.kty === "RSA",
  );
  if (!jwk) throw new AppError("The identity signing key was not recognized.");
  const key = await crypto.subtle.importKey(
    "jwk",
    jwk,
    { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" },
    false,
    ["verify"],
  );
  const valid = await crypto.subtle.verify(
    "RSASSA-PKCS1-v1_5",
    key,
    decode(parts[2]),
    new TextEncoder().encode(`${parts[0]}.${parts[1]}`),
  );
  const clientId =
    source === "google" ? env.GOOGLE_CLIENT_ID! : env.APPLE_CLIENT_ID!;
  const issuers =
    source === "google"
      ? ["https://accounts.google.com", "accounts.google.com"]
      : ["https://appleid.apple.com"];
  const now = Date.now() / 1000;
  if (
    !valid ||
    !issuers.includes(claims.iss) ||
    !(Array.isArray(claims.aud)
      ? claims.aud.includes(clientId)
      : claims.aud === clientId) ||
    !(claims.exp > now) ||
    !(claims.iat <= now + 60) ||
    !claims.sub ||
    !equal(claims.nonce ?? "", nonce)
  )
    throw new AppError("The sign-in identity could not be verified.");
  return claims;
}

/** Begins a state-, nonce-, and cookie-bound OAuth authorization flow.
 * @param request Incoming browser navigation.
 * @param value Requested provider.
 * @returns Redirect to the provider's authorization screen.
 * @throws AppError When the ceremony or provider is unavailable.
 */
export async function beginOAuth(
  request: Request,
  value: string,
): Promise<Response> {
  const source = provider(value);
  await rateLimit(
    `oauth:${request.headers.get("cf-connecting-ip") ?? "local"}`,
    30,
  );
  const url = new URL(request.url);
  const linking = url.searchParams.get("link") === "1";
  const user = await currentUser(request);
  if (linking && !user)
    throw new AppError("Sign in before linking an account.", 401);
  const state = token();
  const secret = token();
  const nonce = token();
  const verifier = token();
  const sessionToken = linking
    ? await hash(cookie(request, "afterparty_session"))
    : null;
  await db()
    .prepare(
      "INSERT INTO oauth_states(state,secret,provider,nonce,verifier,linkUserId,sessionToken,expiresAt,returnTo) VALUES(?,?,?,?,?,?,?,?,?)",
    )
    .bind(
      await hash(state),
      await hash(secret),
      source,
      nonce,
      verifier,
      linking ? user!.id : null,
      sessionToken,
      Date.now() + 600000,
      `/${selectionQuery(url.search)}`,
    )
    .run();
  const redirect = new URL(
    source === "google"
      ? "https://accounts.google.com/o/oauth2/v2/auth"
      : "https://appleid.apple.com/auth/authorize",
  );
  const values: Record<string, string> = {
    client_id:
      source === "google" ? env.GOOGLE_CLIENT_ID! : env.APPLE_CLIENT_ID!,
    redirect_uri: `${url.origin}/auth/${source}/callback`,
    response_type: "code",
    scope: source === "google" ? "openid email profile" : "name email",
    state,
    nonce,
  };
  if (source === "google") {
    values.code_challenge = encode(
      new Uint8Array(
        await crypto.subtle.digest(
          "SHA-256",
          new TextEncoder().encode(verifier),
        ),
      ),
    );
    values.code_challenge_method = "S256";
    values.prompt = "select_account";
  } else values.response_mode = "form_post";
  for (const [key, value] of Object.entries(values))
    redirect.searchParams.set(key, value);
  return new Response(null, {
    status: 302,
    headers: {
      Location: redirect.href,
      "Set-Cookie": setCookie(request, "afterparty_oauth", secret, 600, true),
      "Cache-Control": "no-store",
    },
  });
}

/** Completes a provider flow and maps its stable subject to a local account.
 * @param request OAuth callback request.
 * @param value Requested provider.
 * @returns Redirect with a new session or a linked-account confirmation.
 * @throws AppError For stale flows, identity conflicts, or failed verification.
 */
export async function finishOAuth(
  request: Request,
  value: string,
): Promise<Response> {
  const source = provider(value);
  const url = new URL(request.url);
  const values =
    request.method === "POST" ? await request.formData() : url.searchParams;
  const stateValue = String(values.get("state") ?? "");
  const stateHash = await hash(stateValue);
  const flow = await db()
    .prepare(
      "SELECT * FROM oauth_states WHERE state=? AND provider=? AND expiresAt>?",
    )
    .bind(stateHash, source, Date.now())
    .first<{
      secret: string;
      nonce: string;
      verifier: string;
      linkUserId: string | null;
      sessionToken: string | null;
      returnTo: string | null;
    }>();
  if (
    !flow ||
    !equal(flow.secret, await hash(cookie(request, "afterparty_oauth")))
  )
    throw new AppError("This sign-in link expired. Please start again.");
  const consumed = await db()
    .prepare("DELETE FROM oauth_states WHERE state=? RETURNING state")
    .bind(stateHash)
    .first();
  if (!consumed) throw new AppError("This sign-in link has already been used.");
  if (values.get("error"))
    throw new AppError("Sign-in was cancelled. You can try again anytime.");
  const code = String(values.get("code") ?? "");
  if (!code || code.length > 4096)
    throw new AppError("The sign-in response was incomplete.");
  const payload = new URLSearchParams({
    grant_type: "authorization_code",
    code,
    client_id:
      source === "google" ? env.GOOGLE_CLIENT_ID! : env.APPLE_CLIENT_ID!,
    client_secret:
      source === "google" ? env.GOOGLE_CLIENT_SECRET! : await appleSecret(),
    redirect_uri: `${url.origin}/auth/${source}/callback`,
  });
  if (source === "google") payload.set("code_verifier", flow.verifier);
  const response = await fetch(
    source === "google"
      ? "https://oauth2.googleapis.com/token"
      : "https://appleid.apple.com/auth/token",
    {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: payload,
    },
  );
  if (!response.ok)
    throw new AppError(
      "The identity provider could not complete sign-in. Please try again.",
    );
  const tokens = (await response.json()) as { id_token?: string };
  if (!tokens.id_token)
    throw new AppError("The provider did not return an identity.");
  const claims = await verify(tokens.id_token, source, flow.nonce);
  const mapping = await db()
    .prepare("SELECT userId FROM identities WHERE provider=? AND subject=?")
    .bind(source, claims.sub)
    .first<{ userId: string }>();
  let userId = mapping?.userId;
  if (flow.linkUserId) {
    const active = await db()
      .prepare(
        "SELECT userId FROM sessions WHERE token=? AND userId=? AND expiresAt>?",
      )
      .bind(flow.sessionToken, flow.linkUserId, Date.now())
      .first();
    if (!active)
      throw new AppError(
        "Your session expired. Sign in and link your account again.",
      );
    if (mapping && mapping.userId !== flow.linkUserId)
      throw new AppError("This provider account belongs to another member.");
    const linked = await db()
      .prepare("SELECT subject FROM identities WHERE provider=? AND userId=?")
      .bind(source, flow.linkUserId)
      .first();
    if (linked && !mapping)
      throw new AppError(
        "A different account from this provider is already linked.",
      );
    if (!mapping)
      await db()
        .prepare(
          "INSERT INTO identities(provider,subject,userId) VALUES(?,?,?)",
        )
        .bind(source, claims.sub, flow.linkUserId)
        .run();
    userId = flow.linkUserId;
  } else if (!userId) {
    if (
      !claims.email ||
      ![true, "true"].includes(claims.email_verified ?? false)
    )
      throw new AppError(
        "A verified email address is needed to create your account.",
      );
    const email = claims.email.toLowerCase();
    if (
      await db()
        .prepare("SELECT id FROM users WHERE email=?")
        .bind(email)
        .first()
    )
      throw new AppError(
        "An account already uses this email. Sign in with your existing method, then link this provider from Account.",
      );
    userId = crypto.randomUUID();
    let name = claims.name ?? email.split("@")[0];
    if (source === "apple" && values.get("user")) {
      try {
        const apple = JSON.parse(String(values.get("user")));
        name =
          [apple.name?.firstName, apple.name?.lastName]
            .filter(Boolean)
            .join(" ") || name;
      } catch {}
    }
    await db().batch([
      db()
        .prepare(
          "INSERT INTO users(id,name,email,createdAt) VALUES(?,?,?,?)",
        )
        .bind(userId, name.slice(0, 80), email, Date.now()),
      db()
        .prepare(
          "INSERT INTO identities(provider,subject,userId) VALUES(?,?,?)",
        )
        .bind(source, claims.sub, userId),
    ]);
  }
  const destination = new URL(
    flow.returnTo &&
    /^\/\?(?:award=[1-9]\d*|invite=[a-f0-9]{64})$/.test(flow.returnTo)
      ? flow.returnTo
      : "/",
    request.url,
  );
  const invitation = await getInvitation(new Request(destination));
  if (invitation) {
    await db()
      .prepare(
        "INSERT OR IGNORE INTO ceremony_members(ceremonyId,userId) VALUES(?,?)",
      )
      .bind(invitation.ceremonyId, userId)
      .run();
    destination.searchParams.delete("invite");
    destination.searchParams.set("award", String(invitation.ceremonyId));
  }
  destination.searchParams.set(flow.linkUserId ? "linked" : "welcome", "1");
  const headers = new Headers({
    Location: `${destination.pathname}${destination.search}`,
    "Cache-Control": "no-store",
  });
  headers.append("Set-Cookie", await createSession(request, userId));
  headers.append(
    "Set-Cookie",
    setCookie(request, "afterparty_oauth", "", 0, true),
  );
  return new Response(null, { status: 303, headers });
}
