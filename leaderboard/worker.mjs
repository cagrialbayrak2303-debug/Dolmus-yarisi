const ROUTE_LIMITS = {full: 15000, east: 5500, coast: 4500, evening: 4500};

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const origin = request.headers.get('Origin');
    const headers = {'Content-Type': 'application/json', 'Cache-Control': 'no-store', 'Vary': 'Origin'};
    if (origin && origin === env.GAME_ORIGIN) {
      headers['Access-Control-Allow-Origin'] = origin;
    }
    const reply = (value, status = 200) => Response.json(value, {status, headers});
    if (!env.GAME_ORIGIN || !env.SCORES) return reply({error: 'unconfigured'}, 503);
    if (origin && origin !== env.GAME_ORIGIN) return reply({error: 'origin'}, 403);
    if (url.pathname !== '/scores') return reply({error: 'path'}, 404);

    if (request.method === 'OPTIONS') {
      headers['Access-Control-Allow-Methods'] = 'GET, POST, OPTIONS';
      headers['Access-Control-Allow-Headers'] = 'Content-Type';
      return new Response(null, {status: 204, headers});
    }
    const route = url.searchParams.get('route');
    if (!Object.hasOwn(ROUTE_LIMITS, route)) return reply({error: 'route'}, 400);
    try {
      if (request.method === 'GET') {
        const {results} = await env.SCORES.prepare(
          'SELECT name, score FROM scores WHERE route = ? ORDER BY score DESC, created ASC LIMIT 20'
        ).bind(route).all();
        return reply({scores: results});
      }
      if (request.method !== 'POST') return reply({error: 'method'}, 405);
      if (origin !== env.GAME_ORIGIN) return reply({error: 'origin'}, 403);
      if (request.headers.get('Content-Type')?.split(';')[0] !== 'application/json') {
        return reply({error: 'content-type'}, 415);
      }

      const data = await parseSmallJSON(request);
      const id = data?.id;
      const name = typeof data?.name === 'string' ? data.name.normalize('NFC').trim() : '';
      const score = data?.score;
      if (typeof id !== 'string' || !/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(id) ||
          name.length < 2 || name.length > 24 || !/^[\p{L}\p{N} ._-]+$/u.test(name) ||
          !Number.isSafeInteger(score) || score < 1 || score > ROUTE_LIMITS[route]) {
        return reply({error: 'score'}, 400);
      }

      await env.SCORES.prepare(
        `INSERT INTO scores (route, player_id, name, score, created) VALUES (?, ?, ?, ?, ?)
         ON CONFLICT(route, player_id) DO UPDATE SET name=excluded.name,
         score=excluded.score, created=excluded.created WHERE excluded.score > scores.score`
      ).bind(route, id, name, score, Date.now()).run();
      return reply({saved: true});
    } catch (error) {
      return reply({error: 'unavailable'}, 503);
    }
  }
};

async function parseSmallJSON(request) {
  if (!request.body) return null;
  const reader = request.body.getReader();
  const bytes = new Uint8Array(512);
  let length = 0;
  try {
    while (true) {
      const {done, value} = await reader.read();
      if (done) break;
      if (length + value.length > bytes.length) {
        await reader.cancel();
        return null;
      }
      bytes.set(value, length);
      length += value.length;
    }
    return JSON.parse(new TextDecoder().decode(bytes.subarray(0, length)));
  } catch (error) {
    return null;
  } finally {
    reader.releaseLock();
  }
}
