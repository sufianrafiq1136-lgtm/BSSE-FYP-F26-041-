import { z } from "zod";
import { api, ApiError } from "@/lib/api";

const healthy = z.object({
  status: z.literal("ok"),
  database: z.literal("up"),
});
const unavailable = z.object({
  status: z.literal("error"),
  database: z.literal("down"),
});

export async function fetchHealth(signal: AbortSignal) {
  const response = await api.get<unknown>("/health", { signal });
  const result = healthy.safeParse(response.data);
  if (!result.success)
    throw new ApiError("Unexpected health response.", response.status);
  return result.data;
}

export function isDatabaseDown(error: ApiError) {
  return error.status === 503 && unavailable.safeParse(error.body).success;
}
