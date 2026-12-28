const orderService = require('../services/orderService');

const INTERVAL_MS = 5 * 60 * 1000;

const run = async () => {
  try {
    const cancelled = await orderService.cancelUnpaidOrders();
    if (cancelled) console.log(`Cancelled ${cancelled} unpaid order(s)`);
  } catch (error) {
    console.error('Unpaid order job failed:', error);
  }
};

const startUnpaidOrderJob = () => {
  run();
  return setInterval(run, INTERVAL_MS).unref();
};

module.exports = { startUnpaidOrderJob };
