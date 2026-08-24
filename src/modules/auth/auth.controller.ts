import { Request, Response } from "express";
import * as authService from "./auth.service";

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
  res.status(200).json({ user: req.user });
}
