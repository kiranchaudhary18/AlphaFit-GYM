import { z } from "zod";

const nameSchema = z
  .string()
  .trim()
  .min(2, "Name must be at least 2 characters.")
  .max(100, "Name must be 100 characters or fewer.");

const phoneSchema = z
  .string()
  .trim()
  .regex(
    /^\+?[0-9\s()-]{7,20}$/,
    "Enter a valid phone number (7–20 digits, spaces, or + ( ) - characters).",
  );

const passwordSchema = z
  .string()
  .min(8, "Password must be at least 8 characters.")
  .refine(
    (password) => new TextEncoder().encode(password).length <= 72,
    "Password must be no more than 72 bytes.",
  );

export const profileUpdateSchema = z.object({
  fullName: nameSchema,
  phone: phoneSchema,
});

export const changePasswordSchema = z
  .object({
    currentPassword: z.string().min(1, "Enter your current password."),
    newPassword: passwordSchema,
    confirmPassword: z.string().min(1, "Confirm your new password."),
  })
  .refine((values) => values.currentPassword !== values.newPassword, {
    message: "Your new password must be different from your current password.",
    path: ["newPassword"],
  })
  .refine((values) => values.newPassword === values.confirmPassword, {
    message: "Passwords do not match.",
    path: ["confirmPassword"],
  });

export type ProfileUpdateValues = z.infer<typeof profileUpdateSchema>;
export type ChangePasswordValues = z.infer<typeof changePasswordSchema>;
