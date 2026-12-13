const COLORS = {
  qizil: "red",
  yashil: "green",
  "ko'k": "blue",
  kok: "blue",
  moviy: "blue",
  oq: "white",
  sariq: "yellow",
  binafsha: "purple",
  havorang: "cyan",
};

function normalizeUzbekText(value) {
  return String(value || "")
    .toLocaleLowerCase("uz-UZ")
    .replace(/[’‘`´ʻʼ]/g, "'")
    .replace(/[.,!?;:]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function parseVoiceCommand(rawText) {
  const text = normalizeUzbekText(rawText);

  if (!text) return { error: "Ovozdan matn olinmadi." };

  if (/\b(o'chir|ochir|o'chirib qo'y|ochirib qoy|o'chirgin|off)\b/.test(text)) {
    return { payload: { action: "power", state: false }, message: "Chiroq o‘chirish buyrug‘i" };
  }

  if (/\b(yorqinroq|yorqin qil|yorug'roq|yorugroq|bright(er)?)\b/.test(text)) {
    return { payload: { action: "brightness_step", direction: 1 }, message: "Yorqinlikni oshirish buyrug‘i" };
  }

  if (/\b(xiraroq|xira qil|pasaytir|dim)\b/.test(text)) {
    return { payload: { action: "brightness_step", direction: -1 }, message: "Yorqinlikni kamaytirish buyrug‘i" };
  }

  for (const [uzbek, color] of Object.entries(COLORS)) {
    if (text.includes(uzbek)) {
      return {
        payload: { action: "set_color", color, brightness: 100 },
        message: `${uzbek} rang buyrug‘i`,
      };
    }
  }

  if (/\b(yoq|yoqib qo'y|yoqgin|ishga tushir|on)\b/.test(text)) {
    return { payload: { action: "power", state: true }, message: "Chiroqni yoqish buyrug‘i" };
  }

  return {
    error: `“${rawText}” buyrug‘i tanilmadi. “Qizil”, “ko‘k”, “chiroqni yoq”, “o‘chir”, “yorqinroq” kabi buyruq ayting.`,
  };
}

export function validatePayload(input) {
  if (!input || typeof input !== "object" || Array.isArray(input)) {
    return { error: "Buyruq formati noto‘g‘ri." };
  }

  const action = input.action;

  if (action === "set_color") {
    const allowed = ["red", "green", "blue", "white", "yellow", "purple", "cyan"];
    if (!allowed.includes(input.color)) return { error: "Rang noto‘g‘ri." };
    const brightness = Number.isFinite(Number(input.brightness))
      ? Math.max(0, Math.min(100, Math.round(Number(input.brightness))))
      : 100;
    return { payload: { action, color: input.color, brightness } };
  }

  if (action === "power" && typeof input.state === "boolean") {
    return { payload: { action, state: input.state } };
  }

  if (action === "set_brightness") {
    const brightness = Number(input.brightness);
    if (!Number.isFinite(brightness)) return { error: "Yorqinlik qiymati noto‘g‘ri." };
    return { payload: { action, brightness: Math.max(0, Math.min(100, Math.round(brightness))) } };
  }

  if (action === "brightness_step" && [-1, 1].includes(Number(input.direction))) {
    return { payload: { action, direction: Number(input.direction) } };
  }

  return { error: "Bunday buyruq qo‘llab-quvvatlanmaydi." };
}
