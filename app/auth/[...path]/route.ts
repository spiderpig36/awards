import { beginOAuth, finishOAuth } from "@/lib/oauth";
import { AppError } from "@/lib/server";

export const dynamic = "force-dynamic";

/** Routes provider authorization and callback requests.
 * @param request Incoming navigation or provider callback.
 * @returns Authorization redirect or safe error redirect.
 */
async function handle(request: Request): Promise<Response> {
  try {
    const [, source, action] = new URL(request.url).pathname
      .slice(1)
      .split("/");
    if (action === "callback") return await finishOAuth(request, source);
    if (request.method !== "GET")
      throw new AppError("Invalid sign-in request.");
    return await beginOAuth(request, source);
  } catch (error) {
    const message =
      error instanceof AppError
        ? error.message
        : "Sign-in could not be completed. Please try again.";
    return Response.redirect(
      new URL(`/?auth_error=${encodeURIComponent(message)}`, request.url),
      303,
    );
  }
}

export const GET = handle;
export const POST = handle;
