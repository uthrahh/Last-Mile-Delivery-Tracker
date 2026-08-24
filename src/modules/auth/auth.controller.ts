import { Request, Response } from "express";
import * as authService from "./auth.service";
import { NotFoundError } from "../../common/errors/AppError";

export async function registerCustomerHandler(req: Request, res: Response) {
  const result = await authService.registerCustomer(req.body);
  res.status(201).json(result);
}

export async function loginHandler(req: Request, res: Response) {
  const result = await authService.login(req.body);
  res.status(200).json(result);
}

export async function refreshHandler(req: Request, res: Response) {
  const result = await authService.refresh(req.body.refreshToken);
  res.status(200).json(result);
}

export async function meHandler(req: Request, res: Response) {
  // req.user (from the JWT payload) only carries id/role/email — the
  // frontend's AuthUser also needs `name`, which isn't in the token, so
  // this looks the full user record up rather than echoing the payload.
  const user = await authService.getUserById(req.user!.id);
  if (!user) throw new NotFoundError("User");
  res.status(200).json({
    user: { id: user.id, role: user.role, email: user.email, name: user.name },
  });
}
