import { app } from "./app";
import { logger } from "./middleware/logger";

export { app } from "./app";

if (import.meta.main) {
  const port = Number(Bun.env.SERVER_PORT ?? 3000);
  app.listen(port);
  logger.info(`Offer Lens server listening on http://localhost:${port}`);
}
