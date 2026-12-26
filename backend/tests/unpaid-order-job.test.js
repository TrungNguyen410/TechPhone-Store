const orderService = require('../src/services/orderService');

describe('Unpaid order job', () => {
  afterEach(() => {
    jest.useRealTimers();
    jest.restoreAllMocks();
  });

  it('runs at startup, repeats every five minutes and survives a failed run', async () => {
    const { startUnpaidOrderJob } = require('../src/jobs/cancelUnpaidOrders');
    jest.useFakeTimers();
    jest.spyOn(console, 'error').mockImplementation(() => {});
    const run = jest.spyOn(orderService, 'cancelUnpaidOrders').mockRejectedValueOnce(new Error('db down')).mockResolvedValue(0);

    const timer = startUnpaidOrderJob();
    expect(run).toHaveBeenCalledTimes(1);
    await jest.advanceTimersByTimeAsync(5 * 60 * 1000);
    expect(run).toHaveBeenCalledTimes(2);

    clearInterval(timer);
  });
});
