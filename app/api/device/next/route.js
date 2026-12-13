import { getSupabaseAdmin } from "@/lib/supabaseAdmin";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request) {
  const deviceToken = process.env.DEVICE_TOKEN;
  if (!deviceToken) {
    return Response.json({ ok: false, error: "DEVICE_TOKEN sozlanmagan." }, { status: 503 });
  }

  const authorization = request.headers.get("authorization") || "";
  const expected = `Bearer ${deviceToken}`;
  if (authorization.length !== expected.length || authorization !== expected) {
    return Response.json({ ok: false, error: "Qurilma tokeni noto‘g‘ri." }, { status: 401 });
  }

  const url = new URL(request.url);
  const afterIdRaw = url.searchParams.get("after_id") || "0";
  const afterId = Number(afterIdRaw);
  if (!Number.isSafeInteger(afterId) || afterId < 0) {
    return Response.json({ ok: false, error: "after_id noto‘g‘ri." }, { status: 400 });
  }

  try {
    const supabase = getSupabaseAdmin();
    const { data, error } = await supabase
      .from("commands")
      .select("id, payload, created_at")
      .gt("id", afterId)
      .order("id", { ascending: false })
      .limit(1)
      .maybeSingle();

    if (error) {
      console.error("Device poll error:", error.message);
      return Response.json({ ok: false, error: "Bazadan buyruq olishda xatolik." }, { status: 500 });
    }

    return Response.json({ ok: true, command: data || null });
  } catch (error) {
    console.error("Device API error:", error.message);
    return Response.json({ ok: false, error: "Server sozlamalarini tekshiring." }, { status: 500 });
  }
}
