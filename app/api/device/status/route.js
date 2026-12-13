import { getSupabaseAdmin } from "@/lib/supabaseAdmin";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const DEVICE_ID = "esp32-main";
const ONLINE_WINDOW_MS = 30_000;

function isAuthorized(request) {
  const token = process.env.DEVICE_TOKEN || "";
  const authorization = request.headers.get("authorization") || "";
  const expected = `Bearer ${token}`;
  return Boolean(token) && authorization.length === expected.length && authorization === expected;
}

// ESP32 yuboradigan heartbeat. Faqat DEVICE_TOKEN bilan tasdiqlangan qurilma yozishi mumkin.
export async function POST(request) {
  if (!isAuthorized(request)) {
    return Response.json({ ok: false, error: "Qurilma tokeni noto‘g‘ri." }, { status: 401 });
  }

  let body = {};
  try {
    body = await request.json();
  } catch {
    return Response.json({ ok: false, error: "So‘rov JSON formatida bo‘lishi kerak." }, { status: 400 });
  }

  const wifiRssi = Number.isInteger(body.wifi_rssi) ? body.wifi_rssi : null;
  const ipAddress = typeof body.ip_address === "string" ? body.ip_address.slice(0, 45) : null;
  const firmwareVersion = typeof body.firmware_version === "string" ? body.firmware_version.slice(0, 32) : null;

  try {
    const supabase = getSupabaseAdmin();
    const { error } = await supabase.from("device_status").upsert({
      device_id: DEVICE_ID,
      last_seen: new Date().toISOString(),
      wifi_rssi: wifiRssi,
      ip_address: ipAddress,
      firmware_version: firmwareVersion,
    }, { onConflict: "device_id" });

    if (error) {
      console.error("Heartbeat upsert error:", error.message);
      return Response.json({ ok: false, error: "Qurilma holatini bazaga yozib bo‘lmadi." }, { status: 500 });
    }

    return Response.json({ ok: true, received: true });
  } catch (error) {
    console.error("Heartbeat API error:", error.message);
    return Response.json({ ok: false, error: "Server sozlamalarini tekshiring." }, { status: 500 });
  }
}

// Sayt ushbu endpoint orqali qurilmaning oxirgi signali va online holatini ko‘radi.
export async function GET() {
  try {
    const supabase = getSupabaseAdmin();
    const { data, error } = await supabase
      .from("device_status")
      .select("last_seen, wifi_rssi, ip_address, firmware_version")
      .eq("device_id", DEVICE_ID)
      .maybeSingle();

    if (error) {
      console.error("Device status read error:", error.message);
      return Response.json({ ok: false, error: "Qurilma holatini o‘qib bo‘lmadi." }, { status: 500 });
    }

    const lastSeenMs = data?.last_seen ? Date.parse(data.last_seen) : 0;
    const ageMs = lastSeenMs ? Math.max(0, Date.now() - lastSeenMs) : null;
    const online = ageMs !== null && ageMs <= ONLINE_WINDOW_MS;

    return Response.json({
      ok: true,
      online,
      last_seen: data?.last_seen ?? null,
      seconds_since_seen: ageMs === null ? null : Math.floor(ageMs / 1000),
      wifi_rssi: data?.wifi_rssi ?? null,
      ip_address: data?.ip_address ?? null,
      firmware_version: data?.firmware_version ?? null,
    }, { headers: { "Cache-Control": "no-store, max-age=0" } });
  } catch (error) {
    console.error("Device status API error:", error.message);
    return Response.json({ ok: false, error: "Server sozlamalarini tekshiring." }, { status: 500 });
  }
}
