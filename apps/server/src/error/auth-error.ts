export class AuthError extends Error {
  constructor(
    message: string,
    readonly status: 401 | 429,
    readonly code = "AUTH_ERROR",
  ) {
    super(message);
    this.name = new.target.name;
  }
}
