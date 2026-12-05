"use client";

import { CheckCircle2, Send } from "lucide-react";
import { zodResolver } from "@hookform/resolvers/zod";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { ApiError, api } from "@/services/api";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { ErrorMessage } from "@/components/ui/error-message";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";

const enquirySchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, "Enter your name using at least 2 characters.")
    .max(120, "Name must be 120 characters or fewer."),
  email: z
    .string()
    .trim()
    .email("Enter a valid email address.")
    .max(254, "Email must be 254 characters or fewer."),
  phone: z
    .string()
    .trim()
    .regex(
      /^\+?[0-9\s()-]{7,20}$/,
      "Enter a phone number using 7–20 digits, spaces, or + ( ) - characters.",
    ),
  subject: z
    .string()
    .trim()
    .min(1, "Enter a subject.")
    .max(200, "Subject must be 200 characters or fewer."),
  message: z
    .string()
    .trim()
    .min(10, "Message must be at least 10 characters.")
    .max(5000, "Message must be 5,000 characters or fewer."),
});

type EnquiryFormValues = z.infer<typeof enquirySchema>;

export function ContactForm() {
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submitSuccess, setSubmitSuccess] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const {
    formState: { errors },
    register,
    handleSubmit,
    reset,
  } = useForm<EnquiryFormValues>({
    resolver: zodResolver(enquirySchema),
    mode: "onBlur",
  });

  const submitEnquiry = handleSubmit(async (values) => {
    setSubmitting(true);
    setSubmitError(null);
    setSubmitSuccess(null);
    try {
      const { data } = await api.post<{ message: string }>(
        "/contact/enquiries",
        values,
      );
      reset();
      setSubmitSuccess(data.message);
    } catch (error) {
      setSubmitError(
        error instanceof ApiError
          ? error.message
          : "Your enquiry could not be sent. Please try again later.",
      );
    } finally {
      setSubmitting(false);
    }
  });

  return (
    <Card className="p-5 sm:p-8">
      <div className="mb-6 grid gap-2">
        <p className="text-sm font-bold uppercase tracking-[0.14em] text-slate-blue">
          Send an enquiry
        </p>
        <h2 className="text-heading-lg text-charcoal">How can we help?</h2>
        <p className="text-sm leading-6 text-text-secondary">
          Complete the fields below and your enquiry will be sent to the AlphaFit
          team.
        </p>
      </div>

      {submitError ? (
        <div className="mb-5">
          <ErrorMessage message={submitError} />
        </div>
      ) : null}
      {submitSuccess ? (
        <p
          className="mb-5 rounded-control border border-border-strong bg-surface-raised p-4 text-sm font-semibold text-charcoal"
          role="status"
        >
          <CheckCircle2 aria-hidden="true" className="mr-2 inline size-5 text-aloe" />
          {submitSuccess}
        </p>
      ) : null}

      <form
        className="grid gap-5"
        noValidate
        onSubmit={(event) => void submitEnquiry(event)}
      >
        <Input
          autoComplete="name"
          error={errors.name?.message}
          id="contact-name"
          label="Full name"
          maxLength={120}
          placeholder="Your name"
          required
          {...register("name")}
        />
        <div className="grid gap-5 tablet:grid-cols-2">
          <Input
            autoComplete="email"
            error={errors.email?.message}
            id="contact-email"
            label="Email"
            maxLength={254}
            placeholder="you@example.com"
            required
            type="email"
            {...register("email")}
          />
          <Input
            autoComplete="tel"
            error={errors.phone?.message}
            id="contact-phone"
            label="Phone number"
            maxLength={20}
            placeholder="Your phone number"
            required
            type="phone"
            {...register("phone")}
          />
        </div>
        <Input
          error={errors.subject?.message}
          id="contact-subject"
          label="Subject"
          maxLength={200}
          placeholder="What would you like to ask?"
          required
          {...register("subject")}
        />
        <Textarea
          error={errors.message?.message}
          id="contact-message"
          label="Message"
          maxLength={5000}
          placeholder="Tell us how we can help (10–5,000 characters)"
          required
          rows={6}
          {...register("message")}
        />
        <Button className="min-h-12 w-full sm:w-fit" loading={submitting} size="lg" type="submit">
          <Send aria-hidden="true" className="size-4" />
          Send enquiry
        </Button>
      </form>
    </Card>
  );
}
