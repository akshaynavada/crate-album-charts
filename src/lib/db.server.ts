import postgres from "postgres";

let client: postgres.Sql | undefined;

function shouldDefaultSsl(url: string): boolean {
  if (/[?&]sslmode=/i.test(url)) return false;
  try {
    const host = new URL(url).hostname;
    return host !== "localhost" && host !== "127.0.0.1" && host !== "::1";
  } catch {
    return false;
  }
}

export function getDb(): postgres.Sql {
  if (client) return client;

  const url = process.env["DATABASE_URL"] || process.env["POSTGRES_URL"];
  if (!url) {
    throw new Error(
      "Missing database connection string: set DATABASE_URL (or POSTGRES_URL) in your environment.",
    );
  }

  client = postgres(url, {
    max: 3,
    idle_timeout: 20,
    connect_timeout: 10,
    // Required for PgBouncer / Neon transaction-mode connection poolers.
    prepare: false,
    // Skip extra pg_type catalog query on cold serverless connections.
    fetch_types: false,
    ...(shouldDefaultSsl(url) ? { ssl: "require" as const } : {}),
  });

  return client;
}
