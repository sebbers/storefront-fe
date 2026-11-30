"use client";

import { useQueryClient } from "@tanstack/react-query";
import { LaptopIcon, Loader2Icon, MailIcon } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { toast } from "sonner";

import { Alert, AlertDescription } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { DateTime } from "@/components/ui/date-time";
import { ErrorState } from "@/components/ui/error-state";
import { Form, FormRootError, SubmitButton, TextField, useZodForm } from "@/components/ui/form";
import { PageHeader } from "@/components/ui/page-header";
import { Skeleton } from "@/components/ui/skeleton";
import { useInvalidateMe, useRevokeSession, useSessions, type Session } from "@/lib/account/hooks";
import { accountKeys } from "@/lib/account/keys";
import { changeEmailSchema, changePasswordSchema, PASSWORD_MIN, profileSchema } from "@/lib/account/schemas";
import { useLogout, useMe, type User } from "@/lib/auth";
import { api } from "@/lib/api";
import { errorMessage, unwrap } from "@/lib/errors";

import { ConfirmDialog } from "./confirm-dialog";

/** `initialUser` is the server's copy (see AccountPage); useMe() keeps it current after edits. */
export function SettingsPage({ initialUser }: { initialUser: User }) {
  const user = useMe().user ?? initialUser;
  return (
    <div className="flex flex-col gap-6">
      <PageHeader title="Settings" description="Your name, sign-in email, password and the devices you're signed in on." />
      <div className="grid gap-6 xl:grid-cols-2">
        <ProfileCard user={user} />
        <EmailCard user={user} />
        <PasswordCard user={user} />
        <SessionsCard />
      </div>
    </div>
  );
}

function SettingsCard({ title, description, children }: { title: string; description?: React.ReactNode; children: React.ReactNode }) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>
          <h2>{title}</h2>
        </CardTitle>
        {description ? <CardDescription>{description}</CardDescription> : null}
      </CardHeader>
      <CardContent>{children}</CardContent>
    </Card>
  );
}

export function ProfileCard({ user }: { user: User }) {
  const invalidateMe = useInvalidateMe();
  const form = useZodForm(profileSchema, { values: { name: user.name } });
  return (
    <SettingsCard title="Profile" description="Shown on receipts and invoices.">
      <Form
        form={form}
        aria-label="Profile"
        onSubmit={async (values) => {
          unwrap(await api.PATCH("/api/v1/account/profile", { body: values }));
          await invalidateMe();
          toast.success("Name saved.");
        }}
      >
        <FormRootError />
        <TextField name="name" label="Name" autoComplete="name" />
        <SubmitButton pendingLabel="Saving…" className="w-fit">
          Save name
        </SubmitButton>
      </Form>
    </SettingsCard>
  );
}

export function EmailCard({ user }: { user: User }) {
  const [sentTo, setSentTo] = useState<string | null>(null);
  const form = useZodForm(changeEmailSchema, { defaultValues: { new_email: "", password: "" } });
  return (
    <SettingsCard
      title="Email"
      description={
        <>
          You sign in with <strong className="text-foreground">{user.email}</strong>
          {user.email_verified ? null : " (not verified yet)"}.
        </>
      }
    >
      {sentTo ? (
        <Alert variant="info" role="status" className="mb-4">
          <MailIcon aria-hidden />
          <AlertDescription>
            We sent a confirmation link to <strong className="text-foreground">{sentTo}</strong>. Your email changes when you open it; until
            then keep using {user.email}.
          </AlertDescription>
        </Alert>
      ) : null}
      {user.has_password ? (
        <Form
          form={form}
          aria-label="Change email"
          onSubmit={async (values) => {
            const result = unwrap(await api.POST("/api/v1/account/email", { body: values }));
            setSentTo(result.new_email);
            form.reset({ new_email: "", password: "" });
          }}
        >
          <FormRootError />
          <TextField name="new_email" label="New email" type="email" autoComplete="email" inputMode="email" />
          <TextField name="password" label="Current password" type="password" autoComplete="current-password" />
          <SubmitButton pendingLabel="Sending…" className="w-fit">
            Change email
          </SubmitButton>
        </Form>
      ) : (
        <NoPasswordNote action="change your email" />
      )}
    </SettingsCard>
  );
}

export function PasswordCard({ user }: { user: User }) {
  const queryClient = useQueryClient();
  const form = useZodForm(changePasswordSchema, { defaultValues: { current_password: "", new_password: "", confirm: "" } });
  return (
    <SettingsCard title="Password" description="Changing it signs you out on every other device.">
      {user.has_password ? (
        <Form
          form={form}
          aria-label="Change password"
          onSubmit={async ({ current_password, new_password }) => {
            unwrap(await api.PATCH("/api/v1/account/password", { body: { current_password, new_password } }));
            form.reset({ current_password: "", new_password: "", confirm: "" });
            // The API revoked every other session; the devices list must not offer them anymore.
            await queryClient.invalidateQueries({ queryKey: accountKeys.sessions });
            toast.success("Password changed. Other devices were signed out.");
          }}
        >
          <FormRootError />
          <TextField name="current_password" label="Current password" type="password" autoComplete="current-password" />
          <TextField
            name="new_password"
            label="New password"
            type="password"
            autoComplete="new-password"
            description={`At least ${PASSWORD_MIN} characters.`}
          />
          <TextField name="confirm" label="Repeat new password" type="password" autoComplete="new-password" />
          <SubmitButton pendingLabel="Saving…" className="w-fit">
            Change password
          </SubmitButton>
        </Form>
      ) : (
        <NoPasswordNote action="set a password" />
      )}
    </SettingsCard>
  );
}

function NoPasswordNote({ action }: { action: string }) {
  return (
    <p className="text-sm text-muted-foreground">
      You sign in with GitHub, so your account has no password. To {action},{" "}
      <Link href="/forgot-password" className="font-medium text-foreground underline underline-offset-4">
        set a password by email
      </Link>{" "}
      first.
    </p>
  );
}

/** "Chrome on macOS" from a user agent, roughly; falls back to the raw string. */
export function describeUserAgent(ua: string | null): string {
  if (!ua) return "Unknown device";
  const browser = /Edg\//.test(ua)
    ? "Edge"
    : /Firefox\//.test(ua)
      ? "Firefox"
      : /Chrome\//.test(ua)
        ? "Chrome"
        : /Safari\//.test(ua)
          ? "Safari"
          : null;
  const os = /iPhone|iPad/.test(ua)
    ? "iOS"
    : /Android/.test(ua)
      ? "Android"
      : /Mac OS X|Macintosh/.test(ua)
        ? "macOS"
        : /Windows/.test(ua)
          ? "Windows"
          : /Linux/.test(ua)
            ? "Linux"
            : null;
  if (browser && os) return `${browser} on ${os}`;
  return browser ?? os ?? ua.slice(0, 60);
}

function SessionsCard() {
  const sessions = useSessions();
  return (
    <SettingsCard title="Signed-in devices" description="Sign out of anywhere you don't recognize.">
      {sessions.isPending ? (
        <div className="flex flex-col gap-3" aria-busy="true" aria-label="Loading sessions">
          <Skeleton className="h-12" />
          <Skeleton className="h-12" />
        </div>
      ) : sessions.isError ? (
        <ErrorState error={sessions.error} onRetry={() => sessions.refetch()} isRetrying={sessions.isFetching} />
      ) : sessions.data.length === 0 ? (
        <p className="text-sm text-muted-foreground">No active sessions.</p>
      ) : (
        <ul className="flex flex-col divide-y" aria-label="Sessions">
          {sessions.data.map((s) => (
            <SessionRow key={s.id} session={s} />
          ))}
        </ul>
      )}
    </SettingsCard>
  );
}

function SessionRow({ session }: { session: Session }) {
  const revoke = useRevokeSession();
  const logout = useLogout();
  const device = describeUserAgent(session.user_agent);
  return (
    <li className="flex items-center gap-3 py-3 first:pt-0 last:pb-0">
      <LaptopIcon className="size-5 shrink-0 text-muted-foreground" aria-hidden />
      <div className="flex min-w-0 flex-1 flex-col">
        <span className="flex items-center gap-2 truncate text-sm font-medium">
          {device}
          {session.current ? <Badge variant="success">This device</Badge> : null}
        </span>
        <span className="text-xs text-muted-foreground">
          {session.ip ? `${session.ip} · ` : null}
          Last active <DateTime value={session.last_seen_at} format="relative" />
        </span>
      </div>
      {session.current ? (
        <ConfirmDialog
          trigger={<Button variant="ghost" size="sm" />}
          triggerLabel="Sign out"
          title="Sign out of this device?"
          description="You'll need to log in again here."
          confirmLabel="Sign out"
          cancelLabel="Stay signed in"
          // Logging out revokes this session, clears the cached account data and goes home.
          onConfirm={() => logout.mutateAsync()}
        />
      ) : (
        <Button
          variant="ghost"
          size="sm"
          disabled={revoke.isPending}
          aria-label={`Sign out ${device}`}
          onClick={() =>
            revoke.mutate(session.id, {
              onSuccess: () => toast.success(`Signed out ${device}.`),
              onError: (e) => toast.error(errorMessage(e)),
            })
          }
        >
          {revoke.isPending ? <Loader2Icon className="animate-spin" aria-hidden /> : null}
          Sign out
        </Button>
      )}
    </li>
  );
}
