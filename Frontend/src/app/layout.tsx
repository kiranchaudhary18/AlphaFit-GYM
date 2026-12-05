import type { Metadata } from "next";
import { Manrope } from "next/font/google";
import { AuthProvider } from "@/contexts/auth-context";
import { ScrollToTop } from "@/components/layout/scroll-to-top";
import "./globals.css";

const manrope = Manrope({
  variable: "--font-manrope",
  subsets: ["latin"],
  display: "swap",
});

export const metadata: Metadata = {
  title: "AlphaFit Gym",
  description: "AlphaFit Gym management platform.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${manrope.variable} h-full antialiased`}>
      <body className="min-h-full">
        <AuthProvider>
          <ScrollToTop />
          {children}
        </AuthProvider>
      </body>
    </html>
  );
}
