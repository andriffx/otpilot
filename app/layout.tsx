import type { Metadata } from "next";
import { themeBootstrap } from "../lib/theme";
import { StartupSplash } from "./_components/startup-splash";
import "@fontsource-variable/geist";
import "@fontsource-variable/geist-mono";
import "./globals.css";

export const metadata: Metadata = {
  title: "OTPilot | Verification workspace",
  description: "Manage inbox connections and find your latest verification codes.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return <html lang="en" suppressHydrationWarning>
    <head>
      <script dangerouslySetInnerHTML={{ __html: themeBootstrap }} />
      <noscript><style>{".startup-splash { display: none; } .startup-splash + .startup-content { visibility: visible; }"}</style></noscript>
    </head>
    <body><StartupSplash>{children}</StartupSplash></body>
  </html>;
}
