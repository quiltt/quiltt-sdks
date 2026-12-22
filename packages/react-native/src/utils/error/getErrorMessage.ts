/**
 * Formats a Connector URL or load error for display.
 *
 * @param responseStatus - Optional HTTP response status.
 * @param error - Optional error that occurred while checking the URL.
 * @returns A human-readable error message.
 * @internal
 */
export const getErrorMessage = (responseStatus?: number, error?: Error): string => {
  if (error)
    return `An error occurred while checking the Connector URL: ${error?.name} \n${error?.message}`
  return responseStatus
    ? `An error occurred loading the Connector. Response status: ${responseStatus}`
    : 'An error occurred while checking the Connector URL'
}
