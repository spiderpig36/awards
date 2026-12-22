import { DatabaseSync } from "node:sqlite";
import { createReadStream, createWriteStream, mkdirSync, readFileSync, readdirSync } from "node:fs";
import { unlink, stat } from "node:fs/promises";
import { join } from "node:path";
import { Readable } from "node:stream";
import { pipeline } from "node:stream/promises";

const root = process.env.DATA_DIR || "/data";
const uploads = join(root, "uploads");
mkdirSync(uploads, { recursive: true, mode: 0o700 });
const database = new DatabaseSync(join(root, "awards.sqlite"));
database.exec("PRAGMA foreign_keys=ON; PRAGMA journal_mode=WAL; PRAGMA busy_timeout=5000");

/** Execute a synchronous database operation atomically.
 * @param operation Work to commit together.
 * @returns Result of the operation.
 * @throws The original database error after rollback.
 */
function transaction(operation) {
  database.exec("BEGIN IMMEDIATE");
  try {
    const result = operation();
    database.exec("COMMIT");
    return result;
  } catch (error) {
    database.exec("ROLLBACK");
    throw error;
  }
}

database.exec("CREATE TABLE IF NOT EXISTS migrations(name TEXT PRIMARY KEY)");
for (const name of readdirSync("drizzle").filter((file) => file.endsWith(".sql")).sort()) {
  if (database.prepare("SELECT 1 FROM migrations WHERE name=?").get(name)) continue;
  transaction(() => {
    database.exec(readFileSync(join("drizzle", name), "utf8"));
    database.prepare("INSERT INTO migrations(name) VALUES (?)").run(name);
  });
}

/** Adapt the application's prepared queries to synchronous SQLite statements.
 * @param sql SQL with positional or numbered placeholders.
 * @returns A query with the D1 methods used by the application.
 * @throws Error if SQLite rejects the statement.
 */
function prepare(sql) {
  const indexes = [];
  const statement = database.prepare(sql.replace(/\?(\d+)/g, (_, number) => {
    indexes.push(Number(number) - 1);
    return "?";
  }));
  let parameters = [];
  return {
    /** Bind query parameters in SQLite placeholder order.
     * @param values Values passed by the route.
     * @returns Bound query.
     */
    bind(...values) {
      parameters = indexes.length ? indexes.map((index) => values[index]) : values;
      return this;
    },
    /** Fetch one matching row.
     * @returns First row or null.
     * @throws Error if the query fails.
     */
    first() {
      return statement.get(...parameters) ?? null;
    },
    /** Fetch all matching rows.
     * @returns Result rows in D1 format.
     * @throws Error if the query fails.
     */
    all() {
      return { results: statement.all(...parameters) };
    },
    /** Execute a mutation.
     * @returns SQLite change counts in D1 format.
     * @throws Error if the mutation fails.
     */
    run() {
      return { meta: statement.run(...parameters) };
    },
  };
}

/** Resolve an application-generated upload ID within private storage.
 * @param id Asset UUID.
 * @returns Absolute asset path.
 * @throws Error if the ID is invalid.
 */
function assetPath(id) {
  if (!/^[a-f0-9-]{36}$/.test(id)) throw new Error("Invalid asset ID");
  return join(uploads, id);
}

export const env = {
  GOOGLE_CLIENT_ID: process.env.GOOGLE_CLIENT_ID,
  GOOGLE_CLIENT_SECRET: process.env.GOOGLE_CLIENT_SECRET,
  DB: {
    prepare,
    /** Apply a group of writes in one transaction.
     * @param queries Bound statements.
     * @returns Ordered mutation results.
     * @throws Error if any write fails.
     */
    batch(queries) {
      return transaction(() => queries.map((query) => query.run()));
    },
  },
  BUCKET: {
    /** Stream a new upload to private storage.
     * @param id Asset UUID.
     * @param body File stream.
     * @throws Error if the file cannot be written.
     */
    async put(id, body) {
      await pipeline(body, createWriteStream(assetPath(id), { flags: "wx", mode: 0o600 }));
    },
    /** Open an authorized file or byte range.
     * @param id Asset UUID.
     * @param options Optional validated byte range.
     * @returns Stream or null for a missing file.
     * @throws Error on storage failures.
     */
    async get(id, { range } = {}) {
      const path = assetPath(id);
      try {
        await stat(path);
      } catch (error) {
        if (error.code === "ENOENT") return null;
        throw error;
      }
      const limits = range ? { start: range.offset, end: range.offset + range.length - 1 } : {};
      return { body: Readable.toWeb(createReadStream(path, limits)) };
    },
    /** Remove one or more assets, including retries of previous deletions.
     * @param ids Asset UUID or array of UUIDs.
     * @throws Error on storage failures other than missing files.
     */
    async delete(ids) {
      for (const id of [ids].flat()) {
        try {
          await unlink(assetPath(id));
        } catch (error) {
          if (error.code !== "ENOENT") throw error;
        }
      }
    },
  },
};

/** Keep background cleanup independent of the HTTP response.
 * @param task Scheduled asynchronous work.
 */
export function waitUntil(task) {
  task.catch(() => console.error("Background cleanup failed"));
}
