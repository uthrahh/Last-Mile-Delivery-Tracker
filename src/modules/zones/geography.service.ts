import { eq } from "drizzle-orm";
import { db } from "../../db/client";
import { areas } from "../../db/schema";
import { AppError } from "../../common/errors/AppError";

/**
 * Resolves a pincode to its Area (and, via relation, its Zone). Orders and
 * price quotes both go through this so zone detection is never duplicated
 * or guessed on the frontend.
 */
export async function resolveAreaByPincode(pincode: string) {
  const area = await db.query.areas.findFirst({
    where: eq(areas.pincode, pincode),
    with: { zone: true },
  });

  if (!area) {
    throw new AppError(
      `No serviceable area found for pincode "${pincode}". This pincode has not been mapped to a zone yet.`,
      404,
      "NOT_FOUND"
    );
  }

  return area;
}
