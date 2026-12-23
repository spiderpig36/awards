/** Reads an app response without exposing parser errors or server error pages.
 * @param response HTTP response from an app endpoint.
 * @param fallback Message to display when the response has no usable error.
 * @returns The parsed response object.
 * @throws Error With a user-facing message if the request failed or the response was invalid.
 */
export async function readApiResponse<T>(
  response: Response,
  fallback = "Please try again.",
): Promise<T> {
  const payload: unknown = await response.json().catch(() => null);
  if (response.ok && payload && typeof payload === "object") return payload as T;
  if (
    payload &&
    typeof payload === "object" &&
    "error" in payload &&
    typeof payload.error === "string" &&
    payload.error.trim()
  ) {
    throw new Error(payload.error);
  }
  throw new Error(
    response.status === 413
      ? "The server rejected this request because it was too large."
      : fallback,
  );
}
