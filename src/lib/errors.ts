export type ErrorCode =
  | 'VALIDATION_ERROR'
  | 'UNAUTHENTICATED'
  | 'FORBIDDEN'
  | 'ACCOUNT_BLOCKED'
  | 'NOT_FOUND'
  | 'CONFLICT'
  | 'BUSINESS_RULE'
  | 'RATE_LIMITED'
  | 'INTERNAL';

export class AppError extends Error {
  constructor(
    public readonly status: number,
    public readonly code: ErrorCode | (string & {}),
    message: string,
    public readonly details?: unknown,
  ) {
    super(message);
    this.name = 'AppError';
  }

  static validation(details: unknown, message = 'ইনপুট সঠিক নয়') {
    return new AppError(400, 'VALIDATION_ERROR', message, details);
  }
  static unauthenticated(message = 'লগইন করা প্রয়োজন') {
    return new AppError(401, 'UNAUTHENTICATED', message);
  }
  static forbidden(message = 'আপনার এই কাজের অনুমতি নেই') {
    return new AppError(403, 'FORBIDDEN', message);
  }
  static notFound(message = 'পাওয়া যায়নি') {
    return new AppError(404, 'NOT_FOUND', message);
  }
  static conflict(message: string) {
    return new AppError(409, 'CONFLICT', message);
  }
  /** ব্যবসায়িক নিয়ম ভঙ্গ (HTTP 422) — নির্দিষ্ট কোডসহ */
  static rule(code: string, message: string, details?: unknown) {
    return new AppError(422, code, message, details);
  }
}
