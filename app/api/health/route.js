export const runtime = "nodejs";

export async function GET() {
  const configured = Boolean(
    process.env.SUPABASE_URL &&
    process.env.SUPABASE_SERVICE_ROLE_KEY &&
    process.env.CONTROL_PASSWORD &&
    process.env.DEVICE_TOKEN
  );

  return Response.json({
    status: configured ? "ready" : "needs_setup",
    message: configured
      ? "Server sozlangan. Supabase bilan aloqa alohida buyruq yuborilganda tekshiriladi."
      : "Vercel Environment Variables to‘liq sozlanmagan.",
  });
}
