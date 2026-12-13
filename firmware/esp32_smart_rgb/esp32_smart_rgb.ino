/*
  SMART RGB LIGHT - ESP32-WROOM-32
  RGB LEDs: Common Cathode
  Red   -> GPIO25 through its own 330R resistor to EACH LED
  Green -> GPIO26 through its own 330R resistor to EACH LED
  Blue  -> GPIO27 through its own 330R resistor to EACH LED
  Both LED common pins -> GND

  Install Arduino library: ArduinoJson (Benoit Blanchon), version 7.x
  Tested API style: Arduino-ESP32 core 3.x / 4.x (ledcAttach + ledcWrite by pin).
*/

#include <WiFi.h>
#include <WiFiClientSecure.h>
#include <HTTPClient.h>
#include <ArduinoJson.h>
#include <Preferences.h>

// 1) Wi-Fi ma'lumotlarini kiriting.
const char* WIFI_SSID = "YOUR_WIFI_NAME";
const char* WIFI_PASSWORD = "YOUR_WIFI_PASSWORD";

// 2) Vercel domeningizni kiriting (https:// bilan, oxirida / belgisiz).
const char* SERVER_URL = "https://YOUR-PROJECT.vercel.app";

// 3) Vercel Environment Variables dagi DEVICE_TOKEN bilan bir xil bo'lishi kerak.
const char* DEVICE_TOKEN = "PASTE_THE_SAME_DEVICE_TOKEN_HERE";

const int RED_PIN = 25;
const int GREEN_PIN = 26;
const int BLUE_PIN = 27;
const uint32_t PWM_FREQUENCY = 5000;
const uint8_t PWM_RESOLUTION = 8;
const unsigned long POLL_INTERVAL_MS = 1500;
const unsigned long HEARTBEAT_INTERVAL_MS = 10000;
const char* FIRMWARE_VERSION = "1.1.0";

Preferences preferences;
uint64_t lastCommandId = 0;
unsigned long lastPollAt = 0;
unsigned long lastHeartbeatAt = 0;
int brightnessPercent = 75;
bool lightOn = true;
String currentColor = "white";

struct RGB { uint8_t r; uint8_t g; uint8_t b; };

RGB colorValues(const String& color) {
  if (color == "red") return {255, 0, 0};
  if (color == "green") return {0, 255, 0};
  if (color == "blue") return {0, 0, 255};
  if (color == "yellow") return {255, 255, 0};
  if (color == "purple") return {180, 0, 255};
  if (color == "cyan") return {0, 220, 255};
  return {255, 255, 255};
}

void applyColor() {
  RGB rgb = colorValues(currentColor);
  int scale = lightOn ? brightnessPercent : 0;
  uint8_t r = (uint8_t)((rgb.r * scale) / 100);
  uint8_t g = (uint8_t)((rgb.g * scale) / 100);
  uint8_t b = (uint8_t)((rgb.b * scale) / 100);
  ledcWrite(RED_PIN, r);
  ledcWrite(GREEN_PIN, g);
  ledcWrite(BLUE_PIN, b);
}

void connectWiFi() {
  if (WiFi.status() == WL_CONNECTED) return;
  Serial.print("Wi-Fi ga ulanmoqda");
  WiFi.mode(WIFI_STA);
  WiFi.begin(WIFI_SSID, WIFI_PASSWORD);
  unsigned long startedAt = millis();
  while (WiFi.status() != WL_CONNECTED && millis() - startedAt < 20000) {
    delay(400);
    Serial.print(".");
  }
  if (WiFi.status() == WL_CONNECTED) {
    Serial.println("\nWi-Fi ulandi: " + WiFi.localIP().toString());
  } else {
    Serial.println("\nWi-Fi ulanmagan. Keyin qayta uriniladi.");
  }
}

void handlePayload(JsonObject payload) {
  const char* actionValue = payload["action"] | "";
  String action = String(actionValue);

  if (action == "set_color") {
    const char* colorValue = payload["color"] | "white";
    currentColor = String(colorValue);
    brightnessPercent = constrain((int)(payload["brightness"] | 100), 0, 100);
    lightOn = true;
    Serial.println("Rang: " + currentColor);
  } else if (action == "power") {
    lightOn = payload["state"] | false;
    Serial.println(lightOn ? "Chiroq yoqildi" : "Chiroq o'chirildi");
  } else if (action == "set_brightness") {
    brightnessPercent = constrain((int)(payload["brightness"] | 75), 0, 100);
    lightOn = brightnessPercent > 0;
    Serial.printf("Yorqinlik: %d%%\n", brightnessPercent);
  } else if (action == "brightness_step") {
    int direction = payload["direction"] | 0;
    brightnessPercent = constrain(brightnessPercent + (direction * 10), 0, 100);
    lightOn = brightnessPercent > 0;
    Serial.printf("Yorqinlik: %d%%\n", brightnessPercent);
  } else {
    Serial.println("Noma'lum action: " + action);
  }

  applyColor();
}

void pollServer() {
  if (WiFi.status() != WL_CONNECTED) {
    connectWiFi();
    return;
  }

  WiFiClientSecure secureClient;
  // Prototip uchun soddalashtirilgan TLS. Ishlab chiqarish versiyasida server CA sertifikatini tekshirishni yoqing.
  secureClient.setInsecure();

  String url = String(SERVER_URL) + "/api/device/next?after_id=" + String((unsigned long long)lastCommandId);
  HTTPClient http;
  http.setTimeout(8000);
  if (!http.begin(secureClient, url)) {
    Serial.println("Server ulanishini boshlab bo'lmadi.");
    return;
  }

  http.addHeader("Authorization", String("Bearer ") + DEVICE_TOKEN);
  int statusCode = http.GET();

  if (statusCode == 200) {
    String response = http.getString();
    JsonDocument doc;
    DeserializationError error = deserializeJson(doc, response);
    if (!error) {
      JsonObject command = doc["command"].as<JsonObject>();
      if (!command.isNull()) {
        uint64_t commandId = command["id"] | (uint64_t)0;
        if (commandId > lastCommandId) {
          JsonObject payload = command["payload"].as<JsonObject>();
          handlePayload(payload);
          lastCommandId = commandId;
          preferences.putULong64("last_id", lastCommandId);
          Serial.printf("Buyruq bajarildi. ID: %llu\n", (unsigned long long)lastCommandId);
        }
      }
    } else {
      Serial.println("JSON javobini o'qishda xato: " + String(error.c_str()));
    }
  } else if (statusCode > 0) {
    Serial.printf("Server HTTP status: %d\n", statusCode);
    if (statusCode == 401) Serial.println("DEVICE_TOKEN mos emas.");
  } else {
    Serial.printf("HTTP xato: %s\n", http.errorToString(statusCode).c_str());
  }

  http.end();
}

void sendHeartbeat() {
  if (WiFi.status() != WL_CONNECTED) return;

  WiFiClientSecure secureClient;
  // Prototip uchun soddalashtirilgan TLS. Ishlab chiqarishda CA sertifikatini tekshiring.
  secureClient.setInsecure();

  HTTPClient http;
 String url = String(SERVER_URL) + "/api/device/status";
  http.setTimeout(8000);
  if (!http.begin(secureClient, url)) {
    Serial.println("Heartbeat ulanishini boshlab bo'lmadi.");
    return;
  }

  JsonDocument doc;
  doc["wifi_rssi"] = WiFi.RSSI();
  doc["ip_address"] = WiFi.localIP().toString();
  doc["firmware_version"] = FIRMWARE_VERSION;
  String body;
  serializeJson(doc, body);

  http.addHeader("Authorization", String("Bearer ") + DEVICE_TOKEN);
  http.addHeader("Content-Type", "application/json");
  int statusCode = http.POST(body);
  if (statusCode >= 200 && statusCode < 300) {
    Serial.println("Heartbeat yuborildi. ESP32 online.");
  } else if (statusCode > 0) {
    Serial.printf("Heartbeat HTTP status: %d\n", statusCode);
    if (statusCode == 401) Serial.println("DEVICE_TOKEN mos emas.");
  } else {
    Serial.printf("Heartbeat xato: %s\n", http.errorToString(statusCode).c_str());
  }
  http.end();
}

void setup() {
  Serial.begin(115200);
  delay(500);

  bool redReady = ledcAttach(RED_PIN, PWM_FREQUENCY, PWM_RESOLUTION);
  bool greenReady = ledcAttach(GREEN_PIN, PWM_FREQUENCY, PWM_RESOLUTION);
  bool blueReady = ledcAttach(BLUE_PIN, PWM_FREQUENCY, PWM_RESOLUTION);
  if (!redReady || !greenReady || !blueReady) {
    Serial.println("PWM pinlarini sozlashda xato. GPIO raqamlarini tekshiring.");
  }

  preferences.begin("smart-rgb", false);
  lastCommandId = preferences.getULong64("last_id", 0);
  applyColor();

  connectWiFi();
  Serial.println("SMART RGB LIGHT: ESP32 tayyor.");
}

void loop() {
  if (millis() - lastPollAt >= POLL_INTERVAL_MS) {
    lastPollAt = millis();
    pollServer();
  }
  if (millis() - lastHeartbeatAt >= HEARTBEAT_INTERVAL_MS) {
    lastHeartbeatAt = millis();
    sendHeartbeat();
  }
  delay(10);
}
