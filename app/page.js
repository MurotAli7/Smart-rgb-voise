"use client";

import { useEffect, useRef, useState } from "react";

const COLORS = [
  { id: "red", label: "Qizil", hex: "#ef4444" },
  { id: "green", label: "Yashil", hex: "#22c55e" },
  { id: "blue", label: "Ko‘k", hex: "#3b82f6" },
  { id: "white", label: "Oq", hex: "#f8fafc" },
  { id: "yellow", label: "Sariq", hex: "#facc15" },
  { id: "purple", label: "Binafsha", hex: "#a78bfa" },
  { id: "cyan", label: "Havorang", hex: "#22d3ee" },
];

export default function Home() {
  const [mode, setMode] = useState("buttons");
  const [password, setPassword] = useState("");
  const [passwordVisible, setPasswordVisible] = useState(false);
  const [brightness, setBrightness] = useState(75);
  const [selectedColor, setSelectedColor] = useState("white");
  const [isOn, setIsOn] = useState(true);
  const [isListening, setIsListening] = useState(false);
  const [voiceText, setVoiceText] = useState("");
  const [manualText, setManualText] = useState("");
  const [status, setStatus] = useState("Server holati tekshirilmoqda...");
  const [serverReady, setServerReady] = useState(false);
  const [deviceOnline, setDeviceOnline] = useState(false);
  const [deviceDetails, setDeviceDetails] = useState(null);
  const [busy, setBusy] = useState(false);
  const [toast, setToast] = useState(null);
  const recognitionRef = useRef(null);

  useEffect(() => {
    let active = true;
    fetch("/api/health", { cache: "no-store" })
      .then((response) => response.json())
      .then((data) => {
        if (!active) return;
        setServerReady(data.status === "ready");
        setStatus(data.status === "ready" ? "Server tayyor" : "Server sozlamalari kutilmoqda");
      })
      .catch(() => {
        if (!active) return;
        setServerReady(false);
        setStatus("Server bilan aloqa yo‘q");
      });
    return () => {
      active = false;
      recognitionRef.current?.stop?.();
    };
  }, []);

  useEffect(() => {
    let active = true;
    async function refreshDeviceStatus() {
      try {
        const response = await fetch("/api/device/status", { cache: "no-store" });
        const data = await response.json();
        if (!active) return;
        setDeviceOnline(Boolean(response.ok && data.online));
        setDeviceDetails(data);
      } catch {
        if (!active) return;
        setDeviceOnline(false);
        setDeviceDetails(null);
      }
    }

    void refreshDeviceStatus();
    const interval = setInterval(refreshDeviceStatus, 5000);
    return () => {
      active = false;
      clearInterval(interval);
    };
  }, []);

  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(null), 3800);
    return () => clearTimeout(timer);
  }, [toast]);

  async function sendPayload(payload, successMessage = "Buyruq serverga yuborildi.") {
    if (!password.trim()) {
      setToast({ type: "error", text: "Avval boshqaruv parolini kiriting." });
      return;
    }
    setBusy(true);
    try {
      const response = await fetch("/api/command", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-control-password": password,
        },
        body: JSON.stringify({ payload }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Buyruq yuborilmadi.");
      setToast({ type: "success", text: successMessage });
    } catch (error) {
      setToast({ type: "error", text: error.message || "Xatolik yuz berdi." });
    } finally {
      setBusy(false);
    }
  }

  async function sendVoiceText(text) {
    const cleanText = String(text || "").trim();
    if (!cleanText) return;
    if (!password.trim()) {
      setToast({ type: "error", text: "Avval boshqaruv parolini kiriting." });
      return;
    }
    setBusy(true);
    setVoiceText(cleanText);
    try {
      const response = await fetch("/api/command", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-control-password": password,
        },
        body: JSON.stringify({ text: cleanText }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Ovozli buyruq bajarilmadi.");
      setToast({ type: "success", text: `${data.message}. ESP32 buyruqni navbatdagi tekshiruvda oladi.` });
      setManualText("");
    } catch (error) {
      setToast({ type: "error", text: error.message || "Ovozli buyruqda xatolik." });
    } finally {
      setBusy(false);
    }
  }

  function startVoiceRecognition() {
    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRecognition) {
      setToast({ type: "error", text: "Bu brauzer ovoz tanishni qo‘llamaydi. Chrome yoki Edge orqali oching, yoki matn maydonidan foydalaning." });
      return;
    }

    if (!password.trim()) {
      setToast({ type: "error", text: "Avval boshqaruv parolini kiriting." });
      return;
    }

    const recognition = new SpeechRecognition();
    recognition.lang = "uz-UZ";
    recognition.interimResults = false;
    recognition.maxAlternatives = 1;
    recognition.continuous = false;
    recognitionRef.current = recognition;

    recognition.onstart = () => {
      setIsListening(true);
      setToast({ type: "info", text: "Tinglayapman. Buyruqni ayting..." });
    };
    recognition.onresult = (event) => {
      const transcript = event.results?.[0]?.[0]?.transcript || "";
      setVoiceText(transcript);
      void sendVoiceText(transcript);
    };
    recognition.onerror = (event) => {
      const details = event.error === "not-allowed"
        ? "Mikrofonga ruxsat berilmadi. Brauzer sozlamalaridan mikrofonni yoqing."
        : `Ovoz tanish xatosi: ${event.error}`;
      setToast({ type: "error", text: details });
    };
    recognition.onend = () => setIsListening(false);

    try {
      recognition.start();
    } catch {
      setIsListening(false);
      setToast({ type: "error", text: "Mikrofonni ishga tushirib bo‘lmadi. Qayta urinib ko‘ring." });
    }
  }

  function stopVoiceRecognition() {
    recognitionRef.current?.stop?.();
    setIsListening(false);
  }

  const selected = COLORS.find((item) => item.id === selectedColor) || COLORS[3];

  return (
    <main className="page-shell">
      <div className="ambient ambient-one" />
      <div className="ambient ambient-two" />
      <header className="topbar">
        <a className="brand" href="#top" aria-label="Smart RGB Light bosh sahifa">
          <span className="brand-mark"><span /><span /><span /></span>
          <span>SMART<span className="brand-light">RGB</span></span>
        </a>
        <div className={`connection ${serverReady ? "is-online" : "is-pending"}`}>
          <span className="connection-dot" />
          <span>{status}</span>
        </div>
      </header>

      <section className="hero" id="top">
        <div className="hero-copy">
          <div className="eyebrow"><span className="eyebrow-line" /> IOT LIGHTING CONTROL</div>
          <h1>Yorug‘likni<br /><span>o‘zingiz boshqaring.</span></h1>
          <p className="hero-description">Ovoz yoki birgina tugma orqali RGB chiroqlaringiz rangini va yorqinligini boshqaring.</p>
          <div className="hero-chips">
            <span><i className="chip-dot cyan-dot" /> ESP32</span>
            <span><i className="chip-dot purple-dot" /> Wi-Fi</span>
            <span><i className="chip-dot green-dot" /> Smart control</span>
          </div>
        </div>
        <div className="light-visual" aria-label="RGB chiroq dekorativ ko‘rinishi">
          <div className="light-orbit orbit-one" />
          <div className="light-orbit orbit-two" />
          <div className="light-glow" style={{ background: selected.hex, opacity: isOn ? 0.48 : 0.08 }} />
          <div className="light-core" style={{ background: `radial-gradient(circle at 34% 30%, #ffffff 0%, ${selected.hex} 34%, #111827 78%)`, opacity: isOn ? 1 : 0.22 }}>
            <span className="core-sheen" />
          </div>
          <div className="visual-label"><span className="visual-label-dot" style={{ background: isOn ? selected.hex : "#64748b" }} /> {isOn ? selected.label : "O‘chiq"}</div>
        </div>
      </section>

      <section className="workspace">
        <div className="section-heading">
          <div><div className="eyebrow">CONTROL CENTER</div><h2>Boshqaruv paneli</h2></div>
          <div className="device-tag"><span className="device-icon">⌁</span> ESP32 qurilma</div>
        </div>

        <div className="control-layout">
          <div className="main-card glass-card">
            <div className="mode-header">
              <div><span className="card-kicker">BOSHQARUV USULI</span><h3>Qanday boshqaramiz?</h3></div>
              <span className="step-number">01 <span>/ 02</span></span>
            </div>
            <div className="mode-switch" role="tablist" aria-label="Boshqaruv usuli">
              <button className={`mode-option ${mode === "voice" ? "active" : ""}`} onClick={() => setMode("voice")} role="tab" aria-selected={mode === "voice"}>
                <span className="mode-icon">◉</span><span><strong>Ovoz bilan</strong><small>Buyruqni ayting</small></span>
              </button>
              <button className={`mode-option ${mode === "buttons" ? "active" : ""}`} onClick={() => setMode("buttons")} role="tab" aria-selected={mode === "buttons"}>
                <span className="mode-icon">⌘</span><span><strong>Tugma bilan</strong><small>Rangni tanlang</small></span>
              </button>
            </div>

            {mode === "voice" ? (
              <div className="voice-panel">
                <div className={`mic-halo ${isListening ? "listening" : ""}`}><div className="mic-inner"><span>♩</span></div></div>
                <h3>{isListening ? "Sizni tinglayapman..." : "Buyruqni ayting"}</h3>
                <p className="muted centered">Mikrofon tugmasini bosing va chiroqqa nima qilish kerakligini ayting.</p>
                <button className={`speak-button ${isListening ? "recording" : ""}`} onClick={isListening ? stopVoiceRecognition : startVoiceRecognition} disabled={busy}>
                  <span>{isListening ? "■" : "🎙"}</span>{isListening ? "To‘xtatish" : "Gapirishni boshlash"}
                </button>
                <div className="voice-examples"><span>Masalan:</span><b>“Qizil rang”</b><b>“Chiroqni o‘chir”</b><b>“Yorqinroq”</b></div>
                {voiceText && <div className="recognized"><span className="recognized-label">TANILGAN MATN</span><strong>{voiceText}</strong></div>}
                <div className="manual-command">
                  <label htmlFor="manual-command">Ovoz tanimasa, buyruqni matn bilan yozing</label>
                  <div className="manual-row"><input id="manual-command" value={manualText} onChange={(event) => setManualText(event.target.value)} placeholder="Masalan: ko‘k rang" onKeyDown={(event) => { if (event.key === "Enter") void sendVoiceText(manualText); }} /><button onClick={() => void sendVoiceText(manualText)} disabled={busy || !manualText.trim()}>Yuborish</button></div>
                </div>
              </div>
            ) : (
              <div className="button-panel">
                <div className="panel-subheading"><div><h3>Rangni tanlang</h3><p className="muted">Yoqmoqchi bo‘lgan rangingizni belgilang.</p></div><span className="color-count">07 RANG</span></div>
                <div className="color-grid">
                  {COLORS.map((color) => <button key={color.id} className={`color-choice ${selectedColor === color.id ? "selected" : ""}`} onClick={() => { setSelectedColor(color.id); void sendPayload({ action: "set_color", color: color.id, brightness }, `${color.label} rang buyrug‘i yuborildi.`); }} aria-label={`${color.label} rang`}><span className="color-swatch" style={{ background: color.hex }} /><span>{color.label}</span>{selectedColor === color.id && <i>✓</i>}</button>)}
                </div>
                <div className="brightness-block">
                  <div className="brightness-heading"><div><h3>Yorqinlik</h3><p className="muted">Chiroq kuchini sozlang</p></div><strong>{brightness}<small>%</small></strong></div>
                  <input className="brightness-range" type="range" min="0" max="100" value={brightness} onChange={(event) => setBrightness(Number(event.target.value))} onMouseUp={() => void sendPayload({ action: "set_brightness", brightness }, `Yorqinlik ${brightness}% ga o‘rnatildi.`)} onTouchEnd={() => void sendPayload({ action: "set_brightness", brightness }, `Yorqinlik ${brightness}% ga o‘rnatildi.`)} style={{ "--range-progress": `${brightness}%` }} />
                  <div className="range-labels"><span>0% · Xira</span><span>100% · Yorqin</span></div>
                </div>
                <div className="power-row"><div><h3>Chiroq holati</h3><p className="muted">Chiroqni yoqing yoki o‘chiring</p></div><button className={`power-toggle ${isOn ? "on" : ""}`} onClick={() => { const next = !isOn; setIsOn(next); void sendPayload({ action: "power", state: next }, next ? "Chiroqni yoqish buyrug‘i yuborildi." : "Chiroqni o‘chirish buyrug‘i yuborildi."); }} aria-label={isOn ? "Chiroqni o‘chirish" : "Chiroqni yoqish"}><span /></button></div>
              </div>
            )}
          </div>

          <aside className="side-column">
            <div className="security-card glass-card">
              <div className="side-card-icon">⌑</div>
              <div className="card-kicker">XAVFSIZ ULANISH</div>
              <h3>Boshqaruv paroli</h3>
              <p className="muted">Buyruqlarni yuborish uchun Vercel serverida belgilangan parolni kiriting.</p>
              <div className="password-field"><input type={passwordVisible ? "text" : "password"} value={password} onChange={(event) => setPassword(event.target.value)} placeholder="Boshqaruv paroli" autoComplete="current-password" /><button onClick={() => setPasswordVisible((value) => !value)} aria-label="Parolni ko‘rsatish">{passwordVisible ? "◉" : "◎"}</button></div>
              <div className="secure-note"><span>●</span> Parol serverda tekshiriladi</div>
            </div>
            <div className="status-card glass-card">
              <div className="status-top"><div><div className="card-kicker">QURILMA HOLATI</div><h3>Smart RGB Light</h3></div><span className={`status-badge ${deviceOnline ? "online" : "offline"}`}>{deviceOnline ? "ESP32 ONLINE" : "ESP32 OFFLINE"}</span></div>
              <div className="status-line"><span>Server</span><strong><i className={serverReady ? "status-green" : "status-yellow"} />{serverReady ? "Tayyor" : "Sozlash kerak"}</strong></div>
              <div className="status-line"><span>ESP32</span><strong><i className={deviceOnline ? "status-green" : "status-yellow"} />{deviceOnline ? "Ulangan" : "Ulanmagan"}</strong></div>
              <div className="status-line"><span>Wi-Fi signal</span><strong>{deviceDetails?.wifi_rssi != null ? `${deviceDetails.wifi_rssi} dBm` : "—"}</strong></div>
              <div className="status-line"><span>Qurilma IP</span><strong>{deviceDetails?.ip_address || "—"}</strong></div>
              <div className="status-line"><span>Oxirgi signal</span><strong>{deviceDetails?.last_seen ? new Date(deviceDetails.last_seen).toLocaleTimeString() : "Hali signal yo‘q"}</strong></div>
              <div className="status-foot">ESP32 har 10 soniyada signal yuboradi. Sayt holatni har 5 soniyada yangilaydi.</div>
            </div>
          </aside>
        </div>
      </section>

      <footer className="footer"><a className="brand footer-brand" href="#top"><span className="brand-mark"><span /><span /><span /></span><span>SMART<span className="brand-light">RGB</span></span></a><span>Smart lighting, made simple.</span><span>© 2026 SMART RGB LIGHT</span></footer>
      {toast && <div className={`toast toast-${toast.type}`} role="status"><span>{toast.type === "success" ? "✓" : toast.type === "error" ? "!" : "…"}</span>{toast.text}<button onClick={() => setToast(null)} aria-label="Xabarni yopish">×</button></div>}
      {busy && <div className="busy-indicator"><span /> Buyruq yuborilmoqda...</div>}
    </main>
  );
}
