import { QueueSync } from "@/features/production/queue-sync";
import type { Metadata } from "next";
import { AuthProvider } from "@/providers/auth-provider";
import { QueryProvider } from "@/providers/query-provider";
import { ScopeProvider } from "@/providers/scope-provider";
import "./globals.css";

export const metadata: Metadata = {
  title: "SmartFarms | Smart Poultry Operations",
  description:
    "Role-based poultry farm monitoring, controller access, and platform administration.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en">
      <body className="antialiased">
        <QueryProvider>
          <AuthProvider>
            <ScopeProvider>
              <QueueSync />
              {children}
            </ScopeProvider>
          </AuthProvider>
        </QueryProvider>
      </body>
    </html>
  );
}
