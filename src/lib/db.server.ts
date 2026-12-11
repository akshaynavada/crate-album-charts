import postgres from "postgres";

let client: postgres.Sql | undefined;

export function getDb(): postgres.Sql {
  if (client) return client;

  const url = process.env["DATABASE_URL"] || process.env["POSTGRES_URL"];
  if (!url) {
    throw new Error(
      "Missing database connection string: set DATABASE_URL (or POSTGRES_URL) in your environment.",
    );
  }

  client = postgres(url, {
    max: 5,
    idle_timeout: 20,
    connect_timeout: 10,
    // Required for PgBouncer / Neon transaction-mode connection poolers.
    prepare: false,
  });

  return client;
}
