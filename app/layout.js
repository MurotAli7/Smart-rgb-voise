import "./globals.css";

export const metadata = {
  title: "SMART RGB LIGHT | Smart lighting control",
  description: "RGB LED chiroqni ovoz va tugmalar orqali boshqarish paneli.",
};

export default function RootLayout({ children }) {
  return (
    <html lang="uz">
      <body>{children}</body>
    </html>
  );
}
