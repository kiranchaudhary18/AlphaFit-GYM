import { z } from "zod";

const emailSchema = z
  .string()
  .trim()
  .email("Enter a valid email address.")
  .max(254, "Email must be 254 characters or fewer.");

const passwordSchema = z
  .string()
  .min(8, "Password must be at least 8 characters.")
  .refine(
    (password) => new TextEncoder().encode(password).length <= 72,
    "Password must be no more than 72 bytes.",
  );

const loginIdentifierSchema = z
  .string()
  .trim()
  .min(1, "Enter your email address or mobile number.")
  .max(254, "Email or mobile number is too long.")
  .refine(
    (value) =>
      /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value) ||
      /^\+?[0-9\s()-]{7,20}$/.test(value),
    "Enter a valid email address or mobile number.",
  );

export const loginSchema = z.object({
  identifier: loginIdentifierSchema,
  password: z
    .string()
    .min(1, "Enter your password.")
    .refine(
      (password) => new TextEncoder().encode(password).length <= 72,
      "Password must be no more than 72 bytes.",
    ),
  rememberMe: z.boolean(),
});

export const registerSchema = z
  .object({
    fullName: z
      .string()
      .trim()
      .min(2, "Name must be at least 2 characters.")
      .max(100, "Name must be 100 characters or fewer."),
    email: emailSchema,
    phone: z
      .string()
      .trim()
      .regex(
        /^\+?[0-9\s()-]{7,20}$/,
        "Enter a valid phone number (7–20 digits, spaces, or + ( ) - characters).",
      ),
    password: passwordSchema,
    confirmPassword: z.string().min(1, "Confirm your password."),
    acceptTerms: z.boolean().refine((accepted) => accepted, {
      message: "You must accept the terms and conditions.",
    }),
  })
  .refine((values) => values.password === values.confirmPassword, {
    message: "Passwords do not match.",
    path: ["confirmPassword"],
  });

export type LoginFormValues = z.infer<typeof loginSchema>;
export type RegisterFormValues = z.infer<typeof registerSchema>;
