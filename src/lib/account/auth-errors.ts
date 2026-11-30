/** User-facing text for auth failures. Branch on error codes, never on messages. */

/** ?error= codes the GitHub OAuth callback redirects to /login with (see the API's oauth.py). */
const OAUTH_ERRORS: Record<string, string> = {
  oauth_denied: "GitHub sign-in was canceled.",
  oauth_state_invalid: "That GitHub sign-in link expired. Try again.",
  oauth_failed: "GitHub sign-in didn't work. Try again, or use your email and password.",
  oauth_email_unverified: "Your GitHub account has no verified email address. Verify one on GitHub, or sign in with email.",
  oauth_account_conflict:
    "An account with your GitHub email already exists. Sign in with your password, then GitHub sign-in will work too.",
  oauth_not_configured: "GitHub sign-in isn't available right now.",
};

/** The message for an OAuth ?error= code, or null when there is none. Unknown codes get a generic line. */
export function oauthErrorMessage(code: string | null | undefined): string | null {
  if (!code) return null;
  return OAUTH_ERRORS[code] ?? "Sign-in didn't work. Try again.";
}

export type AuthHint = "reset_password" | "log_in" | "wait" | null;

/**
 * A follow-up action to show under the form for some error codes:
 * - account_locked: too many failures; resetting the password is the way out.
 * - email_taken: they already have an account.
 * - rate_limited: just wait.
 */
export function authErrorHint(code: string | null | undefined): AuthHint {
  switch (code) {
    case "account_locked":
      return "reset_password";
    case "email_taken":
      return "log_in";
    case "rate_limited":
      return "wait";
    default:
      return null;
  }
}

/** The /api/v1/auth/oauth/github/start URL for a (safe) post-login path. */
export function githubStartHref(next: string): string {
  return `/api/v1/auth/oauth/github/start?redirect_to=${encodeURIComponent(next)}`;
}
