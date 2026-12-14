import axios from "axios";

export class ApiError extends Error {
  constructor(
    message: string,
    readonly status?: number,
    readonly body?: unknown,
  ) {
    super(message);
  }
}

export const api = axios.create({
  baseURL: process.env.NEXT_PUBLIC_API_URL,
  timeout: 5000,
});

api.interceptors.request.use((config) => {
  if (!config.baseURL)
    throw new ApiError("Set NEXT_PUBLIC_API_URL to the backend address.");
  return config;
});

api.interceptors.response.use(
  (response) => response,
  (error: unknown) => {
    if (!axios.isAxiosError(error)) return Promise.reject(error);
    const message = error.response
      ? `Backend returned HTTP ${error.response.status}.`
      : error.code === "ECONNABORTED"
        ? "Backend request timed out."
        : "Could not reach the backend.";
    return Promise.reject(
      new ApiError(message, error.response?.status, error.response?.data),
    );
  },
);
