import type { ErrorRequestHandler } from "express";
import { ZodError } from "zod";

type HttpError = Error & { statusCode?: number };

export const errorHandler: ErrorRequestHandler = (error: unknown, _request, response, _next) => {
  if (error instanceof ZodError) {
    response.status(400).json({ error: "Invalid request", details: error.flatten() });
    return;
  }
  if (error instanceof Error && "statusCode" in error) {
    const statusCode = (error as HttpError).statusCode;
    if (statusCode && statusCode >= 400 && statusCode < 600) {
      response.status(statusCode).json({ error: error.message });
      return;
    }
  }

  console.error("Unhandled request error", error);
  response.status(500).json({ error: "Internal server error" });
};
