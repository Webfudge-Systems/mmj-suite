"use client";

import type { ReactNode } from "react";
import { AuthProvider } from "@webfudge/auth/components";
import { Gate } from "@/components/gate";
import { Header } from "@/components/header";
import { API_URL } from "@/lib/device";

export function Providers({ children }: { children: ReactNode }) {
  return (
    <AuthProvider apiUrl={API_URL}>
      <Gate>
        <Header />
        <main className="pb-24">{children}</main>
      </Gate>
    </AuthProvider>
  );
}
