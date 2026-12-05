import { z } from "zod";

export const upiPaymentSchema = z.object({
  upiApp: z.enum(["google_pay", "phonepe", "paytm", "bhim", "other"], {
    error: "Select the UPI app you used.",
  }),
  transactionId: z
    .string()
    .trim()
    .min(8, "UTR / transaction ID must contain at least 8 letters or digits.")
    .max(32, "UTR / transaction ID must contain no more than 32 letters or digits.")
    .regex(
      /^[a-z\d]{8,32}$/i,
      "Use only letters and numbers in the UTR / transaction ID.",
    ),
  paymentDate: z
    .string()
    .min(1, "Enter the date and time of your payment.")
    .refine((value) => Number.isFinite(new Date(value).getTime()), {
      message: "Enter a valid payment date and time.",
    })
    .refine(
      (value) => new Date(value).getTime() <= Date.now() + 5 * 60 * 1000,
      { message: "Payment date cannot be in the future." },
    ),
  confirmDetails: z.boolean().refine((confirmed) => confirmed, {
    message: "Confirm that your payment details are correct.",
  }),
});

export type UpiPaymentValues = z.infer<typeof upiPaymentSchema>;
