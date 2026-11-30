import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { apiError, jsonResponse, stubFetch } from "@/lib/account/test-fetch";

import { renderWithQuery } from "../../../../test/utils";

import { LoginForm } from "./login-form";

const router = { replace: vi.fn(), refresh: vi.fn(), push: vi.fn() };
let search = new URLSearchParams();
vi.mock("next/navigation", () => ({
  useRouter: () => router,
  useSearchParams: () => search,
}));

const config = (github: boolean) =>
  jsonResponse({ payment_provider: "fake", stripe_publishable_key: null, app_name: "Tillset", github_oauth_enabled: github });
const user = { id: 1, email: "ada@example.com", name: "Ada", role: "customer", email_verified: true, has_password: true, created_at: "2026-01-01T00:00:00Z" };

async function fillAndSubmit(email = "ada@example.com", password = "secret-password") {
  const u = userEvent.setup();
  await u.type(screen.getByLabelText("Email"), email);
  await u.type(screen.getByLabelText("Password"), password);
  await u.click(screen.getByRole("button", { name: "Log in" }));
  return u;
}

describe("LoginForm", () => {
  beforeEach(() => {
    search = new URLSearchParams();
    router.replace.mockClear();
    router.refresh.mockClear();
  });
  afterEach(() => vi.unstubAllGlobals());

  it("validates before calling the API", async () => {
    const fetch = stubFetch({ "GET /api/v1/config/public": config(false) });
    renderWithQuery(<LoginForm />);
    await userEvent.click(screen.getByRole("button", { name: "Log in" }));
    expect(await screen.findByText("Enter your email")).toBeInTheDocument();
    expect(screen.getByText("Enter your password")).toBeInTheDocument();
    expect(screen.getByLabelText("Email")).toHaveAttribute("aria-invalid", "true");
    expect(fetch.mock.calls.some(([r]) => (r as Request).url.includes("/auth/login"))).toBe(false);
  });

  it("shows invalid_credentials as a form error", async () => {
    stubFetch({
      "GET /api/v1/config/public": config(false),
      "POST /api/v1/auth/login": apiError(401, "invalid_credentials", "Email or password is incorrect"),
    });
    renderWithQuery(<LoginForm />);
    await fillAndSubmit();
    expect(await screen.findByText("Email or password is incorrect")).toBeInTheDocument();
    expect(router.replace).not.toHaveBeenCalled();
  });

  it("offers a password reset when the account is locked", async () => {
    stubFetch({
      "GET /api/v1/config/public": config(false),
      "POST /api/v1/auth/login": apiError(429, "account_locked", "Too many failed attempts. Try again in 15 minutes or reset your password."),
    });
    renderWithQuery(<LoginForm />);
    await fillAndSubmit();
    expect(await screen.findByText(/Too many failed attempts/)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Reset it" })).toHaveAttribute("href", "/forgot-password");
  });

  it("asks to wait on rate_limited", async () => {
    stubFetch({
      "GET /api/v1/config/public": config(false),
      "POST /api/v1/auth/login": apiError(429, "rate_limited", "Too many requests. Try again in a minute"),
    });
    renderWithQuery(<LoginForm />);
    await fillAndSubmit();
    expect(await screen.findByText("Too many requests. Try again in a minute")).toBeInTheDocument();
    expect(screen.getByText("Wait a minute before trying again.")).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "Reset it" })).not.toBeInTheDocument();
    expect(router.replace).not.toHaveBeenCalled();
  });

  it("puts a field error from the API under that field", async () => {
    stubFetch({
      "GET /api/v1/config/public": config(false),
      "POST /api/v1/auth/login": apiError(422, "invalid_request", "Enter a valid email address", "email"),
    });
    renderWithQuery(<LoginForm />);
    await fillAndSubmit("ada@example.co");
    const message = await screen.findByText("Enter a valid email address");
    expect(screen.getByLabelText("Email").getAttribute("aria-describedby")).toContain(message.id);
  });

  it("signs in and goes to a safe ?next=", async () => {
    search = new URLSearchParams({ next: "/account/orders" });
    const fetch = stubFetch({
      "GET /api/v1/config/public": config(false),
      "POST /api/v1/auth/login": jsonResponse(user),
    });
    renderWithQuery(<LoginForm />);
    await fillAndSubmit();
    await waitFor(() => expect(router.replace).toHaveBeenCalledWith("/account/orders"));
    expect(router.refresh).toHaveBeenCalled();
    const login = fetch.mock.calls.map(([r]) => r as Request).find((r) => r.url.endsWith("/auth/login"))!;
    expect(login.headers.get("X-Requested-With")).toBe("storefront");
    expect(await login.json()).toEqual({ email: "ada@example.com", password: "secret-password" });
  });

  it("ignores an absolute ?next=", async () => {
    search = new URLSearchParams({ next: "https://evil.example/steal" });
    stubFetch({ "GET /api/v1/config/public": config(false), "POST /api/v1/auth/login": jsonResponse(user) });
    renderWithQuery(<LoginForm />);
    await fillAndSubmit();
    await waitFor(() => expect(router.replace).toHaveBeenCalledWith("/"));
  });

  it("shows the GitHub button only when enabled, carrying next", async () => {
    search = new URLSearchParams({ next: "/account/usage" });
    stubFetch({ "GET /api/v1/config/public": config(true) });
    renderWithQuery(<LoginForm />);
    const link = await screen.findByRole("link", { name: "Sign in with GitHub" });
    expect(link).toHaveAttribute("href", "/api/v1/auth/oauth/github/start?redirect_to=%2Faccount%2Fusage");
  });

  it("hides the GitHub button when disabled or the config can't load", async () => {
    stubFetch({ "GET /api/v1/config/public": apiError(404, "not_found", "Not found") });
    renderWithQuery(<LoginForm />);
    await screen.findByRole("button", { name: "Log in" });
    expect(screen.queryByRole("link", { name: /GitHub/ })).not.toBeInTheDocument();
  });

  it("explains an OAuth ?error=", () => {
    search = new URLSearchParams({ error: "oauth_account_conflict" });
    stubFetch({ "GET /api/v1/config/public": config(true) });
    renderWithQuery(<LoginForm />);
    expect(screen.getByText(/An account with your GitHub email already exists/)).toBeInTheDocument();
  });
});
