export const refreshSeconds = 6;

export async function pollLookup<T>(
  check: () => Promise<T | null>,
  deadline: number,
  signal: AbortSignal,
): Promise<T | null> {
  while (!signal.aborted) {
    const finalCheck = Date.now() >= deadline;
    const result = await check();
    if (signal.aborted) return null;
    if (result || finalCheck) return result;
    await new Promise<void>((resolve) => setTimeout(resolve, Math.max(0, Math.min(2500, deadline - Date.now()))));
  }
  return null;
}
