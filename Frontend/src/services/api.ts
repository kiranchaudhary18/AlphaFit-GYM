import axios, { type AxiosError } from "axios";
import { env } from "@/config/env";

type ApiErrorResponse = {
  message?: unknown;
  errors?: unknown;
};

export class ApiError extends Error {
  readonly statusCode: number | undefined;
  readonly details: unknown;

  constructor(message: string, statusCode?: number, details?: unknown) {
    super(message);
    this.name = "ApiError";
    this.statusCode = statusCode;
    this.details = details;
  }
}

export const api = axios.create({
  baseURL: env.apiUrl,
  withCredentials: true,
  headers: {
    Accept: "application/json",
  },
});

api.interceptors.response.use(
  (response) => response,
  (error: unknown) => {
    if (!axios.isAxiosError<ApiErrorResponse>(error)) {
      return Promise.reject(error);
    }

    const axiosError: AxiosError<ApiErrorResponse> = error;
    const responseMessage = axiosError.response?.data?.message;
    const message =
      typeof responseMessage === "string"
        ? responseMessage
        : axiosError.message || "The API request failed.";

    return Promise.reject(
      new ApiError(message, axiosError.response?.status, axiosError.response?.data?.errors),
    );
  },
);
