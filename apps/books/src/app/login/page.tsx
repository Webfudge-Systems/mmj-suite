"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { LoginForm, useAuth } from "@webfudge/auth/components";
import { LoginLayout } from "@webfudge/ui";

export default function LoginPage() {
  const router = useRouter();
  const { status } = useAuth();

  useEffect(() => {
    if (status === "signed_in") router.replace("/");
  }, [status, router]);

  return (
    <LoginLayout
      appName="Daily Books"
      tagline="Every rupee in and out, in every account, every day."
      detail="Record the day's expenses, keep each bank and cash balance up to date, match them with the bank statement, and pay salaries with a proper pay slip. The POS counter's cash comes in on its own at day close."
      features={[
        { value: "Accounts", label: "bank and cash, live" },
        { value: "Day book", label: "opening to closing" },
        { value: "Salaries", label: "with pay slips" },
      ]}
      intro="Use the account the owner set up for you."
      footer="No account yet? Ask the owner to add you."
    >
      <LoginForm onSignedIn={() => router.replace("/")} />
    </LoginLayout>
  );
}
