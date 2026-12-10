/** Maps the API's `details: [{ field, message }]` to { field: message }. */
export const fieldErrors = (error) =>
  Object.fromEntries((error?.details ?? []).filter((d) => d.field).map((d) => [d.field, d.message]));

export function FieldError({ errors, field }) {
  return errors[field] ? <span className="field-error">{errors[field]}</span> : null;
}
