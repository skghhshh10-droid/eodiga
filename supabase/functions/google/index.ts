// 어디가 'google' 함수: Google API 키를 서버에만 두고, 로그인한 사용자 요청만 대신 전달
//  POST /google/gemini?model=...      → Gemini streamGenerateContent (SSE 그대로 전달)
//  POST /google/places-search         → Places API (New) searchText / searchNearby
//  GET  /google/places-detail?id=...  → Places API (New) 장소 상세
// 키: 대시보드 Edge Function Secrets의 GEMINI_API_KEY, GOOGLE_PLACES_KEY
// 사용량: 사람마다 하루 한도(public.bump_api_usage), 초과하면 429
import "jsr:@supabase/functions-js/edge-runtime.d.ts";

const ORIGINS = ["https://skghhshh10-droid.github.io", "http://localhost:8765"];
const MODELS = ["gemini-3.8-flash", "gemini-3.5-flash-lite"]; // 설정에서 고를 수 있는 모델만
const PLACE_FIELDS = ["id", "displayName", "location", "rating", "userRatingCount", "primaryTypeDisplayName",
  "googleMapsUri", "businessStatus", "priceLevel", "shortFormattedAddress", "editorialSummary", "regularOpeningHours"];
const MAX_BODY = 200_000; // 요청 크기 제한(글자 수)

function cors(req: Request) {
  const origin = req.headers.get("origin") || "";
  return {
    "Access-Control-Allow-Origin": ORIGINS.includes(origin) ? origin : ORIGINS[0],
    "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info",
    "Access-Control-Allow-Methods": "POST, GET, OPTIONS",
    "Vary": "Origin",
  };
}
function json(req: Request, status: number, body: unknown) {
  return new Response(JSON.stringify(body), { status, headers: { ...cors(req), "Content-Type": "application/json" } });
}
const err = (req: Request, status: number, code: string, message: string, extra: Record<string, unknown> = {}) =>
  json(req, status, { error: { code, message, ...extra } });

// 사용량 올리기(사용자 본인 토큰으로 호출 → 본인 것만)
async function bump(auth: string, kind: "gemini" | "places") {
  const res = await fetch(`${Deno.env.get("SUPABASE_URL")}/rest/v1/rpc/bump_api_usage`, {
    method: "POST",
    headers: { apikey: Deno.env.get("SUPABASE_ANON_KEY") ?? "", Authorization: auth, "Content-Type": "application/json" },
    body: JSON.stringify({ p_kind: kind }),
  });
  if (!res.ok) return { ok: false, reason: "auth" };
  return await res.json();
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors(req) });
  const url = new URL(req.url);
  const route = url.pathname.split("/").filter(Boolean).pop() || "";
  const auth = req.headers.get("authorization") || "";
  if (!/^Bearer\s+\S+/.test(auth)) return err(req, 401, "auth", "로그인이 필요해요.");

  try {
    if (route === "gemini") {
      if (req.method !== "POST") return err(req, 405, "method", "POST만 돼요.");
      const model = url.searchParams.get("model") || "gemini-3.8-flash";
      if (!MODELS.includes(model)) return err(req, 400, "model", "지원하지 않는 모델이에요.");
      const key = Deno.env.get("GEMINI_API_KEY");
      if (!key) return err(req, 503, "server_key_missing", "서버에 AI 키가 아직 없어요.");
      const body = await req.text();
      if (body.length > MAX_BODY) return err(req, 413, "too_large", "요청이 너무 커요.");
      const q = await bump(auth, "gemini");
      if (!q.ok) return q.reason === "limit"
        ? err(req, 429, "daily_limit", "오늘 AI 사용량을 다 썼어요. 내일 다시 쓸 수 있어요.", { used: q.used, limit: q.limit })
        : err(req, 401, "auth", "로그인이 필요해요.");
      const up = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:streamGenerateContent?alt=sse`, {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-goog-api-key": key },
        body,
        signal: req.signal,
      });
      return new Response(up.body, {
        status: up.status,
        headers: { ...cors(req), "Content-Type": up.headers.get("content-type") || "text/event-stream", "Cache-Control": "no-store" },
      });
    }

    if (route === "places-search" || route === "places-detail") {
      const key = Deno.env.get("GOOGLE_PLACES_KEY");
      if (!key) return err(req, 503, "server_key_missing", "서버에 장소 검색 키가 아직 없어요.");
      let target: string, init: RequestInit;
      if (route === "places-search") {
        if (req.method !== "POST") return err(req, 405, "method", "POST만 돼요.");
        const text = await req.text();
        if (text.length > 20_000) return err(req, 413, "too_large", "요청이 너무 커요.");
        const { endpoint, request } = JSON.parse(text || "{}");
        if (endpoint !== "searchText" && endpoint !== "searchNearby") return err(req, 400, "endpoint", "지원하지 않는 검색이에요.");
        target = `https://places.googleapis.com/v1/places:${endpoint}`;
        init = { method: "POST", body: JSON.stringify(request || {}), headers: {
          "Content-Type": "application/json", "X-Goog-Api-Key": key,
          "X-Goog-FieldMask": PLACE_FIELDS.map((f) => "places." + f).join(","),
        } };
      } else {
        const id = url.searchParams.get("id") || "";
        if (!/^[A-Za-z0-9_\-]{10,300}$/.test(id)) return err(req, 400, "id", "장소 id가 이상해요.");
        target = `https://places.googleapis.com/v1/places/${encodeURIComponent(id)}?languageCode=ko`;
        init = { method: "GET", headers: { "X-Goog-Api-Key": key, "X-Goog-FieldMask": PLACE_FIELDS.join(",") } };
      }
      const q = await bump(auth, "places");
      if (!q.ok) return q.reason === "limit"
        ? err(req, 429, "daily_limit", "오늘 장소 검색 사용량을 다 썼어요. 내일 다시 쓸 수 있어요.", { used: q.used, limit: q.limit })
        : err(req, 401, "auth", "로그인이 필요해요.");
      const up = await fetch(target, init);
      return new Response(await up.text(), { status: up.status, headers: { ...cors(req), "Content-Type": "application/json" } });
    }

    return err(req, 404, "route", "없는 기능이에요.");
  } catch (e) {
    return err(req, 500, "server", "서버에서 문제가 생겼어요.");
  }
});
