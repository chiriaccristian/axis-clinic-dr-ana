import { createCabinetApp, describeError } from '@org/cabinet-api-core';

const host = process.env.HOST ?? 'localhost';
const port = process.env.PORT ? Number(process.env.PORT) : 3334;

function start() {
  const app = createCabinetApp();
  app.listen(port, host, () => {
    console.log(`[ ready ] http://${host}:${port}`);
  });
}

try {
  start();
} catch (err: unknown) {
  console.error('[ error ] API failed to start:', describeError(err));
  process.exit(1);
}
