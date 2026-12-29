import { jwt } from "@elysia/jwt";

export function jwtPlugin() {
  const secret = process.env.JWT_SECRET;
  if (!secret) {
    throw new Error("JWT_SECRET must be configured");
  }

  return jwt({
    name: "jwt",
    secret,
    exp: "7d",
  });
}
