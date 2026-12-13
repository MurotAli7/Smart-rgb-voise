import { getSupabaseAdmin } from "@/lib/supabaseAdmin";
import { parseVoiceCommand, validatePayload } from "@/lib/commandParser";

export const runtime = "nodejs";

function jsonError(message, status = 400) {
  return Response.json({ ok: false, error: message }, { status });
}

export async function POST(request) {
  const expectedPassword = process.env.CONTROL_PASSWORD;
  if (!expectedPassword) return jsonError("Serverda CONTROL_PASSWORD sozlanmagan.", 503);

  const suppliedPassword = request.headers.get("x-control-password") || "";
  if (suppliedPassword.length !== expectedPassword.length || suppliedPassword !== expectedPassword) {
    return jsonError("Boshqaruv paroli noto‘g‘ri.", 401);
  }

  let body;
  try {
    body = await request.json();
  } catch {
    return jsonError("So‘rov JSON formatida bo‘lishi kerak.");
  }

  let payload;
  let sourceMessage = "Buyruq qabul qilindi.";

  if (typeof body.text === "string") {
    const parsed = parseVoiceCommand(body.text);
    if (parsed.error) return jsonError(parsed.error, 422);
    payload = parsed.payload;
    sourceMessage = parsed.message;
  } else {
    const validated = validatePayload(body.payload);
    if (validated.error) return jsonError(validated.error, 422);
    payload = validated.payload;
  }

  try {
    const supabase = getSupabaseAdmin();
    const { data, error } = await supabase
      .from("commands")
      .insert({ payload })
      .select("id, created_at")
      .single();

    if (error) {
      console.error("Supabase insert error:", error.message);
      return jsonError("Buyruq bazaga yozilmadi. SQL jadval va Supabase kalitlarini tekshiring.", 500);
    }

    return Response.json({
      ok: true,
      message: sourceMessage,
      command: { id: data.id, payload, created_at: data.created_at },
    });
  } catch (error) {
    console.error("Command API error:", error.message);
    return jsonError("Server sozlamalarini tekshiring.", 500);
  }
}
