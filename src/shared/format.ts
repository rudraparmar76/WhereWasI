export const date = (n: number) =>
  new Date(n).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' })
export const errorText = (error: unknown) =>
  error instanceof Error ? error.message : String(error)
