import { NextFunction, Request, Response } from "express";
import { AnyZodObject, ZodEffects } from "zod";

type Schema = AnyZodObject | ZodEffects<any>;

/**
 * Validates and replaces req.body/query/params with the parsed (and
 * type-coerced) result of the given zod schema. Throws ZodError on failure,
 * which the global error handler turns into a 422 response.
 */
export function validateBody(schema: Schema) {
  return (req: Request, _res: Response, next: NextFunction) => {
    req.body = schema.parse(req.body);
    next();
  };
}

export function validateQuery(schema: Schema) {
  return (req: Request, _res: Response, next: NextFunction) => {
    req.query = schema.parse(req.query) as any;
    next();
  };
}

export function validateParams(schema: Schema) {
  return (req: Request, _res: Response, next: NextFunction) => {
    req.params = schema.parse(req.params) as any;
    next();
  };
}
