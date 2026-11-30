import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { apiError, jsonResponse, stubFetch } from "@/lib/account/test-fetch";

import { renderWithQuery } from "../../../../test/utils";

import { RegisterForm } from "./register-form";
import { ResetPasswordForm } from "./reset-password-form";

const router = { replace: vi.fn(), refresh: vi.fn(), push: vi.fn() };
let search = new URLSearchParams();
vi.mock("next/navigation", () => ({ useRouter: () => router, useSearchParams: () => search }));
vi.mock("@/lib/analytics", () => ({ track: vi.fn() }));

const config = jsonResponse({ payment_provider: "fake", stripe_publishable_key: null, app_name: "Tillset", github_oauth_enabled: false });
const user = { id: 2, email: "new@example.com", name: "", role: "customer", email_verified: false, has_password: true, created_at: "2026-01-01T00:00:00Z" };

describe("RegisterForm", () => {
  beforeEach(() => {
    search = new URLSearchParams();
    router.replace.mockClear();
  });
  afterEach(() => vi.unstubAllGlobals());

  it("enforces the API's password length before submitting", async () => {
    stubFetch({ "GET /api/v1/config/public": config });
    renderWithQuery(<RegisterForm />);
    const u = userEvent.setup();
    await u.type(screen.getByLabelText("Email"), "new@example.com");
    await u.type(screen.getByLabelText("Password"), "short");
    await u.click(screen.getByRole("button", { name: "Create account" }));
    expect(await screen.findByText("Use at least 10 characters")).toBeInTheDocument();
  });

  it("shows email_taken under the email field with a way to log in", async () => {
    search = new URLSearchParams({ next: "/cart" });
    stubFetch({
      "GET /api/v1/config/public": config,
      "POST /api/v1/auth/register": apiError(409, "email_taken", "An account with this email already exists", "email"),
    });
    renderWithQuery(<RegisterForm />);
    const u = userEvent.setup();
    await u.type(screen.getByLabelText("Email"), "taken@example.com");
    await u.type(screen.getByLabelText("Password"), "long-enough-password");
    await u.click(screen.getByRole("button", { name: "Create account" }));
    const message = await screen.findByText("An account with this email already exists");
    const email = screen.getByLabelText("Email");
    expect(email).toHaveAttribute("aria-invalid", "true");
    expect(email.getAttribute("aria-describedby")).toContain(message.id);
    expect(email).toHaveFocus();
    const loginLinks = screen.getAllByRole("link", { name: "Log in" });
    expect(loginLinks[0]).toHaveAttribute("href", "/login?next=%2Fcart");
  });

  it("asks to wait on rate_limited and stays on the form", async () => {
    stubFetch({
      "GET /api/v1/config/public": config,
      "POST /api/v1/auth/register": apiError(429, "rate_limited", "Too many requests. Try again in a minute"),
    });
    renderWithQuery(<RegisterForm />);
    const u = userEvent.setup();
    await u.type(screen.getByLabelText("Email"), "new@example.com");
    await u.type(screen.getByLabelText("Password"), "long-enough-password");
    await u.click(screen.getByRole("button", { name: "Create account" }));
    expect(await screen.findByText("Too many requests. Try again in a minute")).toBeInTheDocument();
    expect(screen.getByText("Wait a minute before trying again.")).toBeInTheDocument();
    expect(screen.getByLabelText("Email")).not.toHaveAttribute("aria-invalid", "true");
    expect(router.replace).not.toHaveBeenCalled();
  });

  it("registers and continues to the account", async () => {
    stubFetch({ "GET /api/v1/config/public": config, "POST /api/v1/auth/register": jsonResponse(user, 201) });
    renderWithQuery(<RegisterForm />);
    const u = userEvent.setup();
    await u.type(screen.getByLabelText("Email"), "new@example.com");
    await u.type(screen.getByLabelText("Password"), "long-enough-password");
    await u.click(screen.getByRole("button", { name: "Create account" }));
    await waitFor(() => expect(router.replace).toHaveBeenCalledWith("/account"));
  });
});

describe("ResetPasswordForm", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("checks the two passwords match", async () => {
    stubFetch({});
    renderWithQuery(<ResetPasswordForm token="t" />);
    const u = userEvent.setup();
    await u.type(screen.getByLabelText("New password"), "long-enough-password");
    await u.type(screen.getByLabelText("Repeat new password"), "long-enough-passwordX");
    await u.click(screen.getByRole("button", { name: "Set new password" }));
    expect(await screen.findByText("The passwords don't match")).toBeInTheDocument();
  });

  it("explains an expired link and links to a new one", async () => {
    const fetch = stubFetch({
      "POST /api/v1/auth/reset-password": apiError(400, "token_invalid", "This link is invalid or has expired", "token"),
    });
    renderWithQuery(<ResetPasswordForm token="abc" />);
    const u = userEvent.setup();
    await u.type(screen.getByLabelText("New password"), "long-enough-password");
    await u.type(screen.getByLabelText("Repeat new password"), "long-enough-password");
    await u.click(screen.getByRole("button", { name: "Set new password" }));
    // field "token" is not an input, so it lands in the form's root error.
    expect(await screen.findByText("This link is invalid or has expired")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Request a new reset link" })).toHaveAttribute("href", "/forgot-password");
    const body = await (fetch.mock.calls[0]![0] as Request).json();
    expect(body).toEqual({ token: "abc", password: "long-enough-password" });
  });
});
