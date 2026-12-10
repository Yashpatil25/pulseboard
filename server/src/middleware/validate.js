import { HttpError } from '../utils/httpError.js';

/** Validates req.body against a zod schema and replaces it with the parsed (trimmed, defaulted) value. */
export const validate = (schema) => (req, _res, next) => {
  const parsed = schema.safeParse(req.body ?? {});
  if (!parsed.success) {
    const details = parsed.error.issues.map((i) => ({ field: i.path.join('.') || undefined, message: i.message }));
    throw new HttpError(400, details[0].message, details);
  }
  req.body = parsed.data;
  next();
};
