import { PrismaClientKnownRequestError } from "@prisma/client/runtime/library";

const RETRIABLE_CODES = new Set(["P2024", "P1001"]);
const MAX_RETRIES = 3;
const BASE_DELAY_MS = 300;

function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export async function withDbRetry<T>(fn: () => Promise<T>): Promise<T> {
  let lastError: unknown;
  for (let attempt = 0; attempt < MAX_RETRIES; attempt++) {
    try {
      return await fn();
    } catch (error) {
      lastError = error;
      if (
        error instanceof PrismaClientKnownRequestError &&
        RETRIABLE_CODES.has(error.code)
      ) {
        if (attempt < MAX_RETRIES - 1) {
          await sleep(BASE_DELAY_MS * (attempt + 1));
          continue;
        }
      }
      throw error;
    }
  }
  throw lastError;
}
