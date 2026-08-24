import { Request, Response } from "express";
import * as ordersService from "./orders.service";
import * as rescheduleService from "../reschedule/reschedule.service";
import { z } from "zod";

export async function createOrderHandler(req: Request, res: Response) {
  const result = await ordersService.createOrder(req.body, req.user!);
  res.status(201).json(result);
}

export async function getOrderHandler(req: Request, res: Response) {
  const result = await ordersService.getOrderById(req.params.id, req.user!);
  res.status(200).json(result);
}

export async function listOrdersHandler(req: Request, res: Response) {
  const result = await ordersService.listOrders(req.query as any, req.user!);
  res.status(200).json(result);
}

export async function updateStatusHandler(req: Request, res: Response) {
  const result = await ordersService.updateOrderStatusByAgent(
    req.params.id,
    req.body,
    req.user!
  );
  res.status(200).json(result);
}

export async function overrideStatusHandler(req: Request, res: Response) {
  const result = await ordersService.overrideOrderStatus(
    req.params.id,
    req.body.status,
    req.body.reason,
    req.user!
  );
  res.status(200).json(result);
}

export async function cancelOrderHandler(req: Request, res: Response) {
  const result = await ordersService.cancelOrder(
    req.params.id,
    req.body.reason,
    req.user!
  );
  res.status(200).json(result);
}

const rescheduleBodySchema = z.object({
  requestedDate: z.coerce.date(),
  reason: z.string().max(500).optional(),
});

export async function requestRescheduleHandler(req: Request, res: Response) {
  const input = rescheduleBodySchema.parse(req.body);
  const result = await rescheduleService.requestReschedule(
    req.params.id,
    input.requestedDate,
    input.reason,
    req.user!
  );
  res.status(201).json(result);
}

export async function listReschedulesHandler(req: Request, res: Response) {
  const result = await rescheduleService.listReschedulesForOrder(req.params.id);
  res.status(200).json(result);
}
