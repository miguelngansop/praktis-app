import { log, setErrorReporter } from './log';

describe('log', () => {
  it('relaie vers le rapporteur quand il est branché', () => {
    const spy = jest.spyOn(console, 'error').mockImplementation(() => {});
    const reporter = { captureException: jest.fn(), captureMessage: jest.fn() };
    setErrorReporter(reporter);
    const err = new Error('x');
    log.error(err, { where: 'test' });
    expect(reporter.captureException).toHaveBeenCalledWith(err, { where: 'test' });
    setErrorReporter(null);
    log.error(err);
    expect(reporter.captureException).toHaveBeenCalledTimes(1);
    spy.mockRestore();
  });
});
