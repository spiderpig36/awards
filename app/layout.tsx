import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Friendship Awards",
  description:
    "Good friends. Great lore. An awards ceremony for the moments that deserve it.",
  icons: {
    icon: "/favicon.svg",
    shortcut: "/favicon.svg",
  },
};

/** Provides the document shell and global styles.
 * @param children Rendered application content.
 * @returns Root HTML document.
 */
export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body className="antialiased">{children}</body>
    </html>
  );
}
