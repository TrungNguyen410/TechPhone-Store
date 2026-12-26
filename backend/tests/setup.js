const os = require('os');
const mongoose = require('mongoose');
const { MongoMemoryReplSet } = require('mongodb-memory-server');
const { assertTransactionTopology } = require('../src/config/database');

// Driver MongoDB nạp `os` bằng import() động, Jest không hỗ trợ nên phải truyền sẵn vào.
const connectOptions = { runtimeAdapters: { os } };

let mongoServer;

const clearDatabase = async () => {
  const collections = await mongoose.connection.db?.collections();
  if (!collections) return;
  await Promise.all(collections.map((collection) => collection.deleteMany({})));
};

beforeAll(async () => {
  process.env.NODE_ENV = 'test';
  process.env.JWT_ACCESS_SECRET = 'test-access-secret';
  process.env.JWT_REFRESH_SECRET = 'test-refresh-secret';
  if (process.env.MONGO_URI_TEST) {
    await mongoose.connect(process.env.MONGO_URI_TEST, { ...connectOptions, serverSelectionTimeoutMS: 3000 });
  } else {
    mongoServer = await MongoMemoryReplSet.create({ replSet: { count: 1 } });
    await mongoose.connect(mongoServer.getUri(), connectOptions);
  }
  const hello = await mongoose.connection.db.admin().command({ hello: 1 });
  assertTransactionTopology(hello);

  await clearDatabase();
});

afterEach(clearDatabase);

afterAll(async () => {
  await mongoose.disconnect();
  if (mongoServer) await mongoServer.stop();
});
