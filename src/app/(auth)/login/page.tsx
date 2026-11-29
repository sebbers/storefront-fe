import type { Metadata } from "next";

export const metadata: Metadata = { title: "Log in" };

/** Placeholder so /login?next= redirects land somewhere: the account track builds the form. */
export default function LoginPage() {
  return (
    <div className="flex flex-col gap-2 text-center">
      <h1 className="text-2xl font-semibold">Log in to Tillset</h1>
      <p className="text-sm text-muted-foreground">The login form arrives with the account pages.</p>
    </div>
  );
}
