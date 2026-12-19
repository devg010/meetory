import "@fontsource-variable/manrope";
import "@fontsource-variable/unbounded";
import "./globals.css";
import type { ReactNode } from "react";

export const metadata = {
  title: "Meetory — Резюме встречи",
  icons: { icon: "/meetory.svg" },
};

const restoreTheme = `try {
  const theme = localStorage.getItem("theme");
  document.documentElement.dataset.theme = theme === "light" || theme === "dark" ? theme : matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
} catch {}`;

export default function Layout({ children }: { children: ReactNode }) {
  return (
    <html lang="ru" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: restoreTheme }} />
      </head>
      <body>{children}</body>
    </html>
  );
}
