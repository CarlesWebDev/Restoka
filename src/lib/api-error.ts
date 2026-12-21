// An error the user may see. The message is Indonesian. handle() in api.ts turns
// it into the JSON error response.
export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
  ) {
    super(message);
  }
}
