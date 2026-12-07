/** Typed failures surfaced to the page, the agent tool, and the Host log. */

export class VideoError extends Error {
  /**
   * @param {string} code stable machine code
   * @param {string} message user-facing message
   * @param {number} [status] HTTP status for route failures
   * @param {unknown} [cause]
   */
  constructor(code, message, status = 400, cause) {
    super(message, cause === undefined ? undefined : { cause })
    this.name = 'VideoError'
    this.code = code
    this.status = status
  }
}

export function errorInfo(error) {
  if (error instanceof VideoError) return { code: error.code, message: error.message }
  return {
    code: 'internal-error',
    message: error instanceof Error ? error.message : String(error),
  }
}

export function statusForError(error) {
  if (error instanceof VideoError) return error.status
  return 500
}

export function shortError(error) {
  if (error instanceof Error) return error.message
  return String(error)
}
