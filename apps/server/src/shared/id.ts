import { Snowflake } from "@timondev/snowflakes";

export function nextId(): string {
  return Snowflake.generate().toString();
}
