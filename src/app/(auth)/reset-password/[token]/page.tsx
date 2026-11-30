import type { Metadata } from "next";
import { Suspense } from "react";

import { AuthFormSkeleton } from "@/components/account/auth/auth-heading";
import { ResetPasswordForm } from "@/components/account/auth/reset-password-form";

export const metadata: Metadata = { title: "Choose a new password", robots: { index: false } };

export default function ResetPasswordPage({ params }: PageProps<"/reset-password/[token]">) {
  return (
    <Suspense fallback={<AuthFormSkeleton />}>
      <ResetPassword params={params} />
    </Suspense>
  );
}

async function ResetPassword({ params }: { params: PageProps<"/reset-password/[token]">["params"] }) {
  const { token } = await params;
  return <ResetPasswordForm token={token} />;
}
