/** Small text helpers used by mock responders. */
export function sentences(text: string): string[] {
  return text
    .split(/(?<=[.!?])\s+/)
    .map((s) => s.trim())
    .filter(Boolean);
}

export function words(text: string): number {
  return text.trim() ? text.trim().split(/\s+/).length : 0;
}
