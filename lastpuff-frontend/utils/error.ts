/**
 * Safely extracts a user-readable error message string from an API error or exception.
 * Handles canonical backend envelopes ({ success: false, error: { code, message } }),
 * legacy envelopes ({ message: "..." }), AxiosError strings, and standard Error objects.
 * Prevents React child rendering errors when an error object is passed to JSX <Text>.
 */
export function getErrorMessage(err: any, fallback: string = 'An unexpected error occurred'): string {
  if (!err) return fallback;

  // 1. Canonical backend envelope: { success: false, error: { code, message } }
  if (typeof err?.response?.data?.error?.message === 'string' && err.response.data.error.message.trim()) {
    return err.response.data.error.message;
  }

  // 2. Top-level message in response data: { message: "..." }
  if (typeof err?.response?.data?.message === 'string' && err.response.data.message.trim()) {
    return err.response.data.message;
  }

  // 3. String-based error in response: { error: "..." }
  if (typeof err?.response?.data?.error === 'string' && err.response.data.error.trim()) {
    return err.response.data.error;
  }

  // 4. Standard Error object message
  if (typeof err?.message === 'string' && err.message.trim()) {
    return err.message;
  }

  // 5. String error value
  if (typeof err === 'string' && err.trim()) {
    return err;
  }

  return fallback;
}
