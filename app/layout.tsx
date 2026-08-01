import type { Metadata } from "next";
import type { ReactNode } from "react";
import "./globals.css";

const [githubOwner = "", githubRepository = ""] =
  process.env.GITHUB_REPOSITORY?.split("/") ?? [];
const isUserOrOrganizationPage =
  githubRepository.toLowerCase() ===
  (githubOwner + ".github.io").toLowerCase();
const githubPagesUrl =
  githubOwner && githubRepository
    ? "https://" +
      githubOwner +
      ".github.io" +
      (isUserOrOrganizationPage ? "" : "/" + githubRepository)
    : "http://localhost:3000";
const siteUrl = (
  process.env.NEXT_PUBLIC_SITE_URL || githubPagesUrl
).replace(/\/$/, "");
const socialImageUrl = new URL(siteUrl + "/og.png");

export const metadata: Metadata = {
  title: "LocalOTP — private 2FA codes",
  description:
    "Generate TOTP verification codes locally from one secret or a CSV file.",
  openGraph: {
    title: "LocalOTP — private 2FA codes",
    description:
      "Your 2FA codes, without a middleman. Private by design and offline after load.",
    type: "website",
    url: siteUrl,
    images: [
      {
        url: socialImageUrl,
        width: 1728,
        height: 907,
        alt: "LocalOTP private 2FA code generator"
      }
    ]
  },
  twitter: {
    card: "summary_large_image",
    title: "LocalOTP — private 2FA codes",
    description:
      "Your 2FA codes, without a middleman. Private by design and offline after load.",
    images: [socialImageUrl]
  }
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <head>
        {process.env.NODE_ENV === "production" ? (
          <meta
            httpEquiv="Content-Security-Policy"
            content="default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; font-src 'self'; connect-src 'none'; object-src 'none'; base-uri 'self'; form-action 'self'"
          />
        ) : null}
      </head>
      <body>{children}</body>
    </html>
  );
}
