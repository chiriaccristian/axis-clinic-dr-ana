import { createCabinetApp, describeError } from '@org/cabinet-api-core';
import { connectDb, readDbConfig } from '@org/cabinet-api-data';
import { join } from 'node:path';

const host = process.env.HOST ?? 'localhost';
const port = process.env.PORT ? Number(process.env.PORT) : 3334;

async function start() {
  // Without database settings the API starts with the health check only.
  const dbConfig = readDbConfig(process.env);
  if (dbConfig) {
    const connection = await connectDb(dbConfig);
    await connection.migrate(join(__dirname, 'migrations'));
  }
  const app = createCabinetApp();
  app.listen(port, host, () => {
    console.log(`[ ready ] http://${host}:${port}`);
  });
}

start().catch((err: unknown) => {
  console.error('[ error ] API failed to start:', describeError(err));
  process.exit(1);
});
