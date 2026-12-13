# SMART RGB LIGHT — sayt + server + ESP32

Ushbu loyiha ESP32-WROOM-32 orqali ikkita Common Cathode RGB LED'ni internetdan boshqarish uchun tayyorlangan boshlang'ich loyiha.

## Nimalar bor?

- Next.js 16.5.1 asosidagi responsive boshqaruv sayti.
- Ovoz orqali boshqarish: brauzer Web Speech API yordamida nutqni matnga aylantiradi (`uz-UZ`); server matnni buyruqqa aylantiradi.
- Tugma orqali boshqarish: rang, quvvat va yorqinlik.
- Vercel API: sayt buyruqlarini qabul qiladi.
- Supabase: buyruqlar navbatini saqlaydi.
- ESP32 Arduino firmware: Wi-Fi orqali serverdan buyruq oladi va har 10 soniyada heartbeat yuboradi.
- Saytda haqiqiy ESP32 ONLINE/OFFLINE holati, oxirgi heartbeat, Wi-Fi RSSI va qurilma IP ko‘rsatiladi.
- Boshqaruv paroli va alohida ESP32 tokeni.

> Birinchi versiyada ovozni Vercel serverining o'zi audio fayl sifatida tanimaydi. Brauzerning tayyor nutqni tanish funksiyasi ovozni matnga aylantiradi, so'ng matn Vercel API'ga yuboriladi. Bu AI modelini o'qitishni talab qilmaydi. Web Speech API barcha brauzer va tillarda bir xil ishlamaydi; Chrome/Edge'da HTTPS orqali tekshiring. Qo'lda matn kiritish zaxira usuli ham bor.

## Arxitektura

1. Foydalanuvchi Vercel'dagi saytni ochadi.
2. `Ovoz bilan` yoki `Tugma bilan` boshqaruvini tanlaydi.
3. Sayt `/api/command` ga buyruq yuboradi.
4. Next.js API boshqaruv parolini tekshiradi va buyruqni Supabase `commands` jadvaliga yozadi.
5. ESP32 har 1.5 soniyada `/api/device/next` endpoint'ini tekshiradi.
6. ESP32 yangi buyruqni bajarib, bajarilgan buyruq ID'sini o'z xotirasida saqlaydi.

## 1. Lokal kompyuterda ishga tushirish

Talablar:
- Node.js 20.9 yoki undan yangi (Node 24 ham mos).
- npm.
- Supabase akkaunti va loyihasi.

Terminalda:

```bash
cd smart-rgb-voice
cp .env.example .env.local
npm install
npm run dev
```

Sayt `http://localhost:3000` manzilida ochiladi. `.env.local` to'ldirilmaguncha server API buyruqlarni qabul qilmaydi.

## 2. Supabase bazasini sozlash

1. https://supabase.com saytida yangi project yarating.
2. Project ichida **SQL Editor → New query** ni oching.
3. `supabase/schema.sql` faylining ichidagi SQL'ni qo'ying va **Run** bosing. Bu fayl `commands` hamda `device_status` jadvallarini yaratadi. Agar avvalgi SQL faqat `commands` jadvalini yaratgan bo‘lsa, yangilangan `schema.sql` ni yana bir marta to‘liq Run qiling.
4. **Project Settings → API** bo'limidan Project URL va `service_role` secret key qiymatini oling.
5. `service_role` kalitini hech qachon `NEXT_PUBLIC_` bilan boshlanadigan o'zgaruvchiga yozmang va GitHub'ga yuklamang.

## 3. Secret qiymatlarni yaratish

Kali Linux terminalida ikkita alohida maxfiy qiymat yarating:

```bash
openssl rand -hex 32
openssl rand -hex 32
```

Birinchisini `CONTROL_PASSWORD`, ikkinchisini `DEVICE_TOKEN` sifatida ishlating. Ularni bir-biridan farqli saqlang.

`.env.local` namunasi:

```env
SUPABASE_URL=https://YOUR_PROJECT_ID.supabase.co
SUPABASE_SERVICE_ROLE_KEY=YOUR_SERVICE_ROLE_SECRET
CONTROL_PASSWORD=YOUR_LONG_CONTROL_PASSWORD
DEVICE_TOKEN=YOUR_LONG_DEVICE_TOKEN
```

Keyin dev serverni qayta ishga tushiring. Saytdagi **Boshqaruv paroli** maydoniga `CONTROL_PASSWORD` qiymatini kiriting.

## 4. GitHub va Vercel'ga deploy qilish

Loyiha papkasida:

```bash
git init
git add .
git commit -m "Initial SMART RGB LIGHT app"
```

GitHub'da bo'sh repository yarating, keyin GitHub ko'rsatgan remote manzil bilan:

```bash
git branch -M main
git remote add origin https://github.com/YOUR_USERNAME/YOUR_REPOSITORY.git
git push -u origin main
```

Vercel'da:
1. https://vercel.com ga kiring.
2. **Add New → Project** ni bosing.
3. GitHub repository'ni import qiling.
4. Framework Preset `Next.js` bo'lib qoladi.
5. **Environment Variables** bo'limiga quyidagi to'rtta qiymatni kiriting:
   - `SUPABASE_URL`
   - `SUPABASE_SERVICE_ROLE_KEY`
   - `CONTROL_PASSWORD`
   - `DEVICE_TOKEN`
6. **Deploy** ni bosing.

Vercel Environment Variables o'zgarganda yangi deployment qilish kerak. Deploy tugagach, Vercel bergan `https://...vercel.app` domenini yozib oling.

Qurilma holati uchun endpoint: `/api/device/status`. ESP32 heartbeat yubormaguncha sayt `ESP32 OFFLINE` ko‘rsatishi normal.

Health tekshiruvi:

```text
https://YOUR-PROJECT.vercel.app/api/health
```

`{"status":"ready", ...}` qaytsa, kerakli environment qiymatlar topilgan. Bu faqat sozlamalar borligini tekshiradi; Supabase SQL va ulanishni birinchi buyruq yuborilganda tekshirasiz.

## 5. ESP32'ni sozlash

Arduino IDE'da:

1. Board: **ESP32 Dev Module**.
2. Port: sizda ko'ringan port, masalan `/dev/ttyUSB0`.
3. Library Manager'dan **ArduinoJson** (Benoit Blanchon, 7.x) kutubxonasini o'rnating.
4. `firmware/esp32_smart_rgb/esp32_smart_rgb.ino` faylini oching.
5. Kod boshidagi quyidagi qiymatlarni o'zgartiring:

```cpp
const char* WIFI_SSID = "YOUR_WIFI_NAME";
const char* WIFI_PASSWORD = "YOUR_WIFI_PASSWORD";
const char* SERVER_URL = "https://YOUR-PROJECT.vercel.app";
const char* DEVICE_TOKEN = "PASTE_THE_SAME_DEVICE_TOKEN_HERE";
```

`SERVER_URL` oxirida `/` bo'lmasin. `DEVICE_TOKEN` Vercel'dagi `DEVICE_TOKEN` bilan aynan bir xil bo'lishi kerak.

6. Kodni ESP32'ga yuklang.
7. Serial Monitor'ni 115200 baud'da oching. Wi-Fi IP manzili, `Heartbeat yuborildi. ESP32 online.` va server javoblarini kuzating.
8. Vercel saytidagi Qurilma holati kartasida `ESP32 ONLINE`, IP, Wi-Fi RSSI va oxirgi signal vaqti ko‘rinishi kerak. Odatda birinchi heartbeatdan keyin 5 soniya ichida yangilanadi.

### ESP32 LED ulanishi

Faqat Common Cathode RGB LED uchun:

| Signal | ESP32 | Har bir LED uchun |
|---|---|---|
| R | GPIO25 | R oyoq bilan GPIO orasida alohida 330Ω rezistor |
| G | GPIO26 | G oyoq bilan GPIO orasida alohida 330Ω rezistor |
| B | GPIO27 | B oyoq bilan GPIO orasida alohida 330Ω rezistor |
| Common | GND | Umumiy oyoq GND ga |

Ikki RGB LED ishlatilsa, jami 6 ta 330Ω rezistor kerak: har bir LEDning R, G, B oyoqlariga bittadan. Ikki LEDning bir xil rang kanallari mos GPIO piniga rezistorlardan keyin birlashtiriladi. 100Ω rezistorlardan foydalanmang. LEDlarni ESP32 USB quvvatidan tashqari boshqa quvvat manbaiga hozircha ulamang.

Sizning oldingi sinovingizda umumiy oyoq GND'ga ulanganda va rang oyoqchasi rezistor orqali 3.3V'ga ulanganda LED yongan, shuning uchun firmware Common Cathode uchun yozilgan.

## 6. Sinov

1. ESP32 yoqilgan va Wi-Fi'ga ulangan bo'lsin.
2. Vercel saytini oching.
3. Boshqaruv parolini kiriting.
4. `Tugma bilan` rejimida rang tanlang. ESP32 1.5 soniya ichida buyruqni olishi kerak.
5. `Ovoz bilan` rejimida `Gapirishni boshlash` tugmasini bosing va `qizil`, `yashil`, `ko'k`, `oq`, `chiroqni o'chir` yoki `yorqinroq` deb ayting.
6. Ovoz tanish ishlamasa, matn maydoniga xuddi shu buyruqni yozib `Yuborish` tugmasini bosing.

## Ovozli buyruqlar

- `qizil`, `yashil`, `ko'k`, `oq`, `sariq`, `binafsha`, `havorang`
- `chiroqni yoq`
- `chiroqni o'chir`
- `yorqinroq`
- `xiraroq`

Nutq tanish brauzer va uning speech service til qo'llab-quvvatlashiga bog'liq. Sayt `uz-UZ` tilini so'raydi, ammo o'zbekcha tanish sifati qurilma/brauzerga qarab farq qilishi mumkin.

## Muhim xavfsizlik va cheklovlar

- `SUPABASE_SERVICE_ROLE_KEY`, `CONTROL_PASSWORD` va `DEVICE_TOKEN` faqat server/ESP32 sozlamalarida saqlansin. Ularni GitHub'ga commit qilmang.
- Saytga kirgan foydalanuvchi boshqaruv parolini bilsa, chiroqni boshqara oladi. Keyinchalik login/foydalanuvchi rollari qo'shish mumkin.
- Dastlabki firmware prototipi HTTPS sertifikatini tekshirishni o'chiradi (`setInsecure()`). Bu TLS sertifikat tekshiruvini chetlab o'tadi; ommaviy/ishlab chiqarish qurilmasi uchun CA sertifikatini tekshirishni yoqish kerak.
- ESP32 internetga chiqishi kerak. Lokal Wi-Fi internetga chiqmasa, Vercel serveriga ulana olmaydi.
- Bu loyiha demo/prototip uchun. Ommaviy foydalanishdan oldin API rate limiting, foydalanuvchi autentifikatsiyasi, qurilma tokenini almashtirish va sertifikat tekshiruvini qo'shing.

## Muammolarni bartaraf etish

**Saytda “Server sozlamalari kutilmoqda” chiqsa:** Vercel Environment Variables ichidagi 4 ta qiymatni tekshiring va redeploy qiling.

**Buyruq yuborilganda Supabase xatosi chiqsa:** `supabase/schema.sql` bajarilganini, `SUPABASE_URL` va `SUPABASE_SERVICE_ROLE_KEY` to'g'riligini tekshiring.

**ESP32 HTTP 401 qaytarsa:** firmware ichidagi `DEVICE_TOKEN` Vercel qiymati bilan bir xil emas.

**ESP32 Wi-Fi'ga ulanmasa:** SSID/parolni tekshiring. ESP32 faqat 2.4 GHz Wi-Fi tarmog'idan foydalanadi.

**Ovoz tugmasi ishlamasa:** Chrome yoki Edge'ning HTTPS sahifasida oching va mikrofon ruxsatini bering. Muqobil ravishda matn kiritish maydonidan foydalaning.

**ESP32 LED ranglari teskari yoki yonmasa:** LED turi Common Cathode ekanini va rezistorlar to'g'ri ulanganini qayta tekshiring. Common Anode LED uchun kodni inversiya qilish kerak.
