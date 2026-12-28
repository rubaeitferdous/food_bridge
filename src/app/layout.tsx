import type { Metadata } from "next";
import { Inter } from "next/font/google";
import { Navbar, SiteFooter } from "@/components/ui/navbar";
import "./globals.css";

const inter = Inter({
  variable: "--font-inter",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "FoodBridge — good food, shared well",
  description:
    "FoodBridge connects food donors, verified charities, and volunteers so surplus food can reach the people who need it.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${inter.variable} h-full antialiased`}>
      <body className="min-h-full flex flex-col">
        <Navbar />
        {children}
        <SiteFooter />
      </body>
    </html>
  );
}
