const app = require('./src/app');
const { connectDB } = require('./src/config/database');
const env = require('./src/config/env');
const { startUnpaidOrderJob } = require('./src/jobs/cancelUnpaidOrders');
const userRepository = require('./src/repositories/userRepository');

const startServer = async () => {
  await connectDB();
  const upgraded = await userRepository.upgradeLegacyIndexes();
  if (upgraded) console.log('Upgraded user phone index for Google/Facebook accounts');
  startUnpaidOrderJob();
  app.listen(env.port, () => {
    console.log(`TechPhone API running on port ${env.port}`);
  });
};

startServer().catch((error) => {
  console.error('Failed to start TechPhone API:', error);
  process.exit(1);
});
