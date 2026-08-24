import { eq } from "drizzle-orm";
import { db } from "../../db/client";
import { users, customerProfiles, agentProfiles } from "../../db/schema";
import { hashPassword, verifyPassword } from "./password";
import { signAccessToken, signRefreshToken, verifyRefreshToken } from "./jwt";
import { ConflictError, UnauthorizedError } from "../../common/errors/AppError";
import { RegisterCustomerInput, LoginInput } from "./auth.schemas";

export async function registerCustomer(input: RegisterCustomerInput) {
  const existing = await db.query.users.findFirst({
    where: eq(users.email, input.email.toLowerCase()),
  });
  if (existing) {
    throw new ConflictError("An account with this email already exists");
  }

  const passwordHash = await hashPassword(input.password);

  const result = await db.transaction(async (tx) => {
    const [user] = await tx
      .insert(users)
      .values({
        email: input.email.toLowerCase(),
        passwordHash,
        role: "CUSTOMER",
        name: input.name,
        phone: input.phone,
      })
      .returning();

    const [profile] = await tx
      .insert(customerProfiles)
      .values({
        userId: user.id,
        defaultAddress: input.defaultAddress,
      })
      .returning();

    return { user, profile };
  });

  return buildAuthResponse(result.user.id, result.user.role, result.user.email, result.user.name);
}

export async function login(input: LoginInput) {
  const user = await db.query.users.findFirst({
    where: eq(users.email, input.email.toLowerCase()),
  });

  if (!user || !user.isActive) {
    throw new UnauthorizedError("Invalid email or password");
  }

  const validPassword = await verifyPassword(input.password, user.passwordHash);
  if (!validPassword) {
    throw new UnauthorizedError("Invalid email or password");
  }

  return buildAuthResponse(user.id, user.role, user.email, user.name);
}

export async function getUserById(id: string) {
  return db.query.users.findFirst({ where: eq(users.id, id) });
}

export async function refresh(refreshToken: string) {
  let decoded: { sub: string };
  try {
    decoded = verifyRefreshToken(refreshToken);
  } catch {
    throw new UnauthorizedError("Invalid or expired refresh token");
  }

  const user = await db.query.users.findFirst({
    where: eq(users.id, decoded.sub),
  });
  if (!user || !user.isActive) {
    throw new UnauthorizedError("Account no longer active");
  }

  return buildAuthResponse(user.id, user.role, user.email, user.name);
}

function buildAuthResponse(
  id: string,
  role: "CUSTOMER" | "AGENT" | "ADMIN",
  email: string,
  name: string
) {
  const accessToken = signAccessToken({ sub: id, role, email });
  const refreshToken = signRefreshToken({ sub: id });
  return {
    accessToken,
    refreshToken,
    user: { id, role, email, name },
  };
}

/**
 * Used by seed/admin flows to create AGENT and ADMIN users, who do not
 * self-register through the public API.
 */
export async function createStaffUser(input: {
  name: string;
  email: string;
  password: string;
  role: "AGENT" | "ADMIN";
  phone?: string;
  homeZoneId?: string;
}) {
  const existing = await db.query.users.findFirst({
    where: eq(users.email, input.email.toLowerCase()),
  });
  if (existing) {
    throw new ConflictError("An account with this email already exists");
  }

  const passwordHash = await hashPassword(input.password);

  return db.transaction(async (tx) => {
    const [user] = await tx
      .insert(users)
      .values({
        email: input.email.toLowerCase(),
        passwordHash,
        role: input.role,
        name: input.name,
        phone: input.phone,
      })
      .returning();

    if (input.role === "AGENT") {
      await tx.insert(agentProfiles).values({
        userId: user.id,
        homeZoneId: input.homeZoneId,
      });
    }

    return user;
  });
}
