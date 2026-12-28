export const REVIEW_SOUL: string;
export const REVIEWS: Record<string, { at: number; name: string; standard: string }>;
export function reviewKindsAt(n: number, on?: Record<string, boolean>): string[];
export function reviewTask(cards: string, kind: string): string;
export function vagueReviewCards(plan: string, request: string, paper?: string | null): string;
export function anchorIssues<T extends { issues: { n: number; bad: string; what: string; options: string }[]; verdict: string; why: string }>(got: T, plan: string, request: string): T & { dropped: number };
export function readReview(raw: string): { ok: boolean; issues: { n: number; bad: string; what: string; options: string }[]; verdict: string; why: string };
