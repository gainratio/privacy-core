/**
 * Starts a clock that gives the processor milliseconds used since. Waiting while other
 * programs run does not count, so a busy machine can't fail a timing test.
 */
export function processorClock(): () => number {
  const start = process.cpuUsage();
  return () => {
    const { user, system } = process.cpuUsage(start);
    return (user + system) / 1000;
  };
}
