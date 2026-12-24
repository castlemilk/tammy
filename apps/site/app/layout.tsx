import type { Metadata } from "next";
import { publicContent } from "../content/public-content.generated";
import "./globals.css";
import { SITE_ORIGIN } from "../lib/site-config";

const { identity } = publicContent;

export const metadata: Metadata = {
  title: identity.appStoreName,
  metadataBase: new URL(SITE_ORIGIN),
  icons: {
    icon: [
      { url: "/favicon.ico", type: "image/x-icon", sizes: "16x16 32x32 48x48" },
      { url: "/favicon-96.png", type: "image/png", sizes: "96x96" },
      { url: "/favicon.svg", type: "image/svg+xml", sizes: "any" },
    ],
    apple: { url: "/apple-touch-icon.png", sizes: "180x180" },
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang={identity.locale}>
      <body>{children}</body>
    </html>
  );
}
