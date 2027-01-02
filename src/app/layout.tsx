import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import NotificationBadgeSync from "@/components/NotificationBadgeSync";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  metadataBase: new URL("https://www.thebharatgram.com"),

  title: "BharatGram | Create • Share • Connect • Earn",

  description:
    "BharatGram — India's social platform to create, share, connect and earn.",

  manifest: "/manifest.json",

  icons: {
    icon: [
      { url: "/brand/favicon.ico" },
      { url: "/brand/icon%20logo.png.png", type: "image/png" },
    ],
    apple: [
      { url: "/brand/apple-icon.png.png", type: "image/png" },
    ],
  },

  openGraph: {
    title: "BharatGram | Create • Share • Connect • Earn",
    description:
      "BharatGram — India's social platform to create, share, connect and earn.",
    url: "https://www.thebharatgram.com",
    siteName: "BharatGram",
    images: [
      {
        url: "/brand/Open%20Graph%20sharing%20image.png",
        width: 1200,
        height: 630,
        alt: "BharatGram — Create, Share, Connect and Earn",
      },
    ],
    type: "website",
  },

  twitter: {
    card: "summary_large_image",
    title: "BharatGram | Create • Share • Connect • Earn",
    description:
      "BharatGram — India's social platform to create, share, connect and earn.",
    images: ["/brand/Open%20Graph%20sharing%20image.png"],
  },
};

export default function RootLayout({
  children,
}: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      <body className="min-h-screen flex flex-col">
        <NotificationBadgeSync />
        {children}
      </body>
    </html>
  );
}
