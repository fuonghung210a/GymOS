// Cầu nối giữa GymOS và nhà cung cấp AI, để API key không nằm trong web.
// Cần đặt trong Edge Functions → Secrets:
//   AI_API_KEY        key của Gemini hoặc Claude (tự nhận ra theo key)
//   AI_ALLOWED_EMAIL  email được phép dùng, cách nhau bằng dấu phẩy
// Không bắt buộc:
//   AI_MODEL          một hoặc nhiều model, cách nhau bằng dấu phẩy; model sau là dự phòng
//   AI_BASE_URL       dịch vụ khác tương thích OpenAI

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': '*, authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};
const MAX_REQUEST = 200_000;

/** Lỗi tạm thời: đáng thử lại hoặc chuyển model. */
const isTransient = (status: number) => status === 429 || status === 408 || status >= 500;

const reply = (status: number, body: unknown) => Response.json(body, { status, headers: CORS });
const fail = (status: number, code: string) => reply(status, { code });

/** Hỏi thẳng Supabase Auth xem ai đang gọi; trả về null nếu phiên không hợp lệ. */
async function callerEmail(req: Request): Promise<string | null> {
  const authorization = req.headers.get('authorization');
  const apikey = req.headers.get('apikey');
  if (!authorization || !apikey) return null;
  const res = await fetch(`${Deno.env.get('SUPABASE_URL')}/auth/v1/user`, {
    headers: { authorization, apikey },
  });
  if (!res.ok) return null;
  return (await res.json()).email?.toLowerCase() ?? null;
}

const splitList = (value: string) =>
  value
    .split(',')
    .map((x) => x.trim())
    .filter(Boolean);

function provider() {
  const key = Deno.env.get('AI_API_KEY')?.trim();
  if (!key) return null;
  const [baseUrl, models] = key.startsWith('sk-ant-')
    ? ['https://api.anthropic.com/v1', 'claude-haiku-5-5']
    : [
        'https://generativelanguage.googleapis.com/v1beta/openai',
        'gemini-3.8-flash,gemini-3.6-flash,gemini-3.5-flash-lite',
      ];
  return {
    key,
    baseUrl: (Deno.env.get('AI_BASE_URL')?.trim() || baseUrl).replace(/\/+$/, ''),
    models: splitList(Deno.env.get('AI_MODEL')?.trim() || models),
  };
}

type Provider = NonNullable<ReturnType<typeof provider>>;

/** Thử lần lượt từng model; tất cả đều bận thì chờ một chút rồi thử thêm một vòng. */
async function complete(ai: Provider, body: Record<string, unknown>) {
  const signal = AbortSignal.timeout(100_000);
  let status = 0;
  for (let round = 0; round < 2; round++) {
    if (round) await new Promise((r) => setTimeout(r, 1500 + Math.random() * 1000));
    for (const model of ai.models) {
      const res = await fetch(`${ai.baseUrl}/chat/completions`, {
        method: 'POST',
        headers: { authorization: `Bearer ${ai.key}`, 'content-type': 'application/json' },
        body: JSON.stringify({ model, ...body }),
        signal,
      });
      if (res.ok) return { model, choice: (await res.json()).choices?.[0] };
      status = res.status;
      const detail = (await res.text()).slice(0, 1000);
      // Xem trong Edge Functions → ai → Logs.
      console.error('AI provider', status, model, detail);
      if (isTransient(status)) continue;
      const badKey = [401, 403].includes(status) || /api.?key/i.test(detail);
      return { code: badKey ? 'bad_key' : 'provider' };
    }
  }
  return { code: status === 429 ? 'quota' : 'overloaded' };
}

async function handle(req: Request) {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  if (req.method !== 'POST') return fail(405, 'bad_request');

  const ai = provider();
  const allowed = splitList((Deno.env.get('AI_ALLOWED_EMAIL') ?? '').toLowerCase());
  if (!ai || !allowed.length) return fail(503, 'not_configured');

  const email = await callerEmail(req);
  if (!email) return fail(401, 'signed_out');
  if (!allowed.includes(email)) return fail(403, 'not_allowed');

  const text = await req.text();
  if (text.length > MAX_REQUEST) return fail(413, 'too_large');
  let input;
  try {
    input = JSON.parse(text);
  } catch {
    return fail(400, 'bad_request');
  }
  if (typeof input?.system !== 'string' || !Array.isArray(input.messages) || !input.schema)
    return fail(400, 'bad_request');

  const { model, choice, code } = await complete(ai, {
    max_tokens: 8192,
    messages: [{ role: 'system', content: input.system }, ...input.messages],
    response_format: {
      type: 'json_schema',
      json_schema: { name: 'result', strict: true, schema: input.schema },
    },
  });
  if (code) return fail(code === 'quota' ? 429 : 502, code);

  try {
    return reply(200, { result: JSON.parse(choice.message.content) });
  } catch {
    console.error('AI trả về nội dung không đọc được', model, choice?.finish_reason);
    return fail(502, 'provider');
  }
}

Deno.serve(async (req) => {
  try {
    return await handle(req);
  } catch (error) {
    console.error(error);
    return fail(502, 'provider');
  }
});
