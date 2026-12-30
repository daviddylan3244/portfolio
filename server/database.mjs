// The small database behind the dashboard (Upstash Redis): visits, codes, downloads.
//
// Two settings of the project at Vercel, never in these files:
//   KV_REST_API_URL, KV_REST_API_TOKEN
const PATIENCE_MS = 4000;

export const hasDatabase = () => Boolean(process.env.KV_REST_API_URL && process.env.KV_REST_API_TOKEN);

// Sends the commands together and gives back their results in the same order.
export const run = async (...commands) => {
  const answer = await fetch(`${process.env.KV_REST_API_URL}/pipeline`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${process.env.KV_REST_API_TOKEN}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(commands),
    signal: AbortSignal.timeout(PATIENCE_MS),
  });
  if (!answer.ok) throw new Error(`The database answered ${answer.status}`);
  const results = await answer.json();
  const failed = results.find((one) => one.error);
  if (failed) throw new Error(failed.error);
  return results.map((one) => one.result);
};
