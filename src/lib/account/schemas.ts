import * as z from "zod";

/** Mirrors the API (app/schemas/auth.py): new passwords are 10 to 256 characters. */
export const PASSWORD_MIN = 10;
export const PASSWORD_MAX = 256;

const email = z.string().trim().min(1, "Enter your email").pipe(z.email("Enter a valid email address"));

const newPassword = z
  .string()
  .min(PASSWORD_MIN, `Use at least ${PASSWORD_MIN} characters`)
  .max(PASSWORD_MAX, `Use at most ${PASSWORD_MAX} characters`);

/** An existing password: never enforce the length policy (it may predate it). */
const existingPassword = z.string().min(1, "Enter your password").max(PASSWORD_MAX);

export const loginSchema = z.object({ email, password: existingPassword });

export const registerSchema = z.object({
  name: z.string().trim().max(100, "Use at most 100 characters"),
  email,
  password: newPassword,
});

export const forgotPasswordSchema = z.object({ email });

export const resetPasswordSchema = z
  .object({ password: newPassword, confirm: z.string().min(1, "Repeat the new password") })
  .refine((v) => v.password === v.confirm, { path: ["confirm"], message: "The passwords don't match" });

export const profileSchema = z.object({
  name: z.string().trim().min(1, "Enter your name").max(100, "Use at most 100 characters"),
});

export const changeEmailSchema = z.object({
  new_email: email,
  password: existingPassword,
});

export const changePasswordSchema = z
  .object({ current_password: existingPassword, new_password: newPassword, confirm: z.string().min(1, "Repeat the new password") })
  .refine((v) => v.new_password === v.confirm, { path: ["confirm"], message: "The passwords don't match" });

export const redeemSchema = z.object({
  code: z
    .string()
    .trim()
    .min(1, "Enter a code")
    .max(64, "That code is too long"),
});
