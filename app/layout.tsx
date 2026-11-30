import { ClerkProvider } from "@clerk/nextjs";
import type { Metadata, Viewport } from "next";
import { Bricolage_Grotesque, Geist, IBM_Plex_Mono } from "next/font/google";
import { Providers } from "@/components/providers";
import "./globals.css";

const display = Bricolage_Grotesque({ subsets: ["latin"], variable: "--font-bricolage" });
const sans = Geist({ subsets: ["latin"], variable: "--font-geist" });
const mono = IBM_Plex_Mono({
  subsets: ["latin"],
  weight: ["400", "500"],
  variable: "--font-plex-mono",
});

export const metadata: Metadata = {
  title: {
    default: "LendLoop · Borrow what you need. Lend what you don't.",
    template: "%s · LendLoop",
  },
  description:
    "A neighborhood tool library. List what's sitting in your shed, borrow what you need for the weekend.",
};

export const viewport: Viewport = { themeColor: "#f5f0e7" };

const clerkAppearance = {
  // Hides the dev-instance badge; the live demo runs on a Clerk development instance.
  options: { unsafe_disableDevelopmentModeWarnings: true },
  variables: {
    colorPrimary: "#2a45c2",
    colorText: "#1d1b17",
    colorTextSecondary: "#5a5448",
    colorBackground: "#fffdf8",
    colorInputBackground: "#ffffff",
    colorInputText: "#1d1b17",
    colorNeutral: "#1d1b17",
    colorDanger: "#b03c1d",
    fontFamily: "var(--font-geist)",
    borderRadius: "0.75rem",
  },
  elements: {
    card: "shadow-none",
    cardBox: "shadow-[0_18px_48px_-18px_rgb(29_27_23/0.35)] border border-[#e4dac8] rounded-2xl",
    headerTitle: "font-[family-name:var(--font-bricolage)] tracking-tight",
    formButtonPrimary: "rounded-full",
    socialButtonsBlockButton: "rounded-xl",
  },
};

const clerkCopy = {
  signIn: {
    start: { title: "Welcome back to LendLoop", subtitle: "Sign in to lend or borrow" },
  },
  signUp: {
    start: { title: "Join LendLoop", subtitle: "Borrow what you need. Lend what you don't." },
  },
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <ClerkProvider appearance={clerkAppearance} localization={clerkCopy}>
      <html lang="en" className={`${display.variable} ${sans.variable} ${mono.variable}`}>
        <body className="min-h-dvh">
          <Providers>{children}</Providers>
        </body>
      </html>
    </ClerkProvider>
  );
}
