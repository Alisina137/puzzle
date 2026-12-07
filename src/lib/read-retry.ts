const RETRYABLE_READ_CODES = new Set(["P1001", "P1002", "P1008", "P1017", "P2024", "ECONNRESET", "ETIMEDOUT", "EAI_AGAIN"]);

export function safeErrorCode(error: unknown): string {
  if (typeof error !== "object" || error === null) return "UNKNOWN";
  const value = (error as { code?: unknown; errorCode?: unknown }).code ?? (error as { errorCode?: unknown }).errorCode;
  if (typeof value === "string" && /^[A-Z0-9_]{1,32}$/.test(value)) return value;
  if (error instanceof Error && error.name === "PrismaClientInitializationError" && /can.t reach database server/i.test(error.message)) return "P1001";
  return "UNKNOWN";
}

export async function retryDatabaseRead<T>(read: () => Promise<T>, pause: () => Promise<void> = () => new Promise(resolve => setTimeout(resolve, 400))): Promise<T> {
  try { return await read(); }
  catch (error) {
    if (!RETRYABLE_READ_CODES.has(safeErrorCode(error))) throw error;
    await pause();
    return await read();
  }
}

export async function recoverLibraryRead<T>(read:()=>Promise<T>,pause:()=>Promise<void>=()=>new Promise(resolve=>setTimeout(resolve,1200))):Promise<T>{
  try{return await retryDatabaseRead(read);}catch(error){if(!RETRYABLE_READ_CODES.has(safeErrorCode(error)))throw error;await pause();return read();}
}
