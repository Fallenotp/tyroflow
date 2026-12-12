export const REVIEW_SOUL: string;
export const REVIEWS: Record<string, { at: number; name: string; standard: string }>;
export function reviewKindsAt(n: number, on?: Record<string, boolean>): string[];
export function reviewTask(cards: string, kind: string): string;
export function readReview(raw: string): { ok: boolean; issues: { n: number; bad: string; what: string; options: string }[]; verdict: string; why: string };
export type ReviewFinding = { kind: 'flag' | 'add'; step: string; text: string };
export type ReviewReply = { ok: boolean; findings: ReviewFinding[]; missed: number };
export type ReviewAnswer = { ok: boolean; text?: string; error?: string; by?: string; tokens?: unknown };
export function readFindings(raw: string): ReviewReply | null;
export function findingKey(finding: ReviewFinding): string;
export function runReviewLenses(cards: string, ask: (task: string, soul: string) => Promise<ReviewAnswer>): Promise<{
  ok: boolean; error?: string; fresh?: boolean; same?: boolean; by?: string; findings?: ReviewFinding[];
  verdict?: string; why?: string; issues?: ReturnType<typeof readReview>['issues'];
}>;
export type ReviewWriter = { kind: 'claude' | 'openai'; model?: string };
export type PlanFinding = ReviewFinding & { choice?: 'accept' | 'ignore' };
export const FREE_REVIEW_SIZE: number;
export function makeReviewFile(plan: string): string;
