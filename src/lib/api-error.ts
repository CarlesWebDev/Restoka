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

// Every unique constraint on cafe data is a name per cafe, so a unique violation
// (Postgres code 23505) there means the name is already used.
export async function checkName<T>(run: () => Promise<T>): Promise<T> {
  try {
    return await run();
  } catch (error) {
    if ((error as { code?: string }).code === "23505") {
      throw new ApiError(409, "NAME_TAKEN", "Nama ini sudah dipakai.");
    }
    throw error;
  }
}
