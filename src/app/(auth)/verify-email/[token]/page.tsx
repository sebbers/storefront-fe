import type { Metadata } from "next";
import { Suspense } from "react";

import { AuthFormSkeleton } from "@/components/account/auth/auth-heading";
import { VerifyEmail } from "@/components/account/auth/verify-email";

export const metadata: Metadata = { title: "Verify your email", robots: { index: false } };

export default function VerifyEmailPage({ params }: PageProps<"/verify-email/[token]">) {
  return (
    <Suspense fallback={<AuthFormSkeleton fields={0} />}>
      <Verify params={params} />
    </Suspense>
  );
}

async function Verify({ params }: { params: PageProps<"/verify-email/[token]">["params"] }) {
  const { token } = await params;
  return <VerifyEmail token={token} />;
}
