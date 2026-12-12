/** Central list of queue names. Jobs are added in later phases (price checks, reminders). */
export const QUEUES = {
  system: 'system',
  alerts: 'price-alerts',
  visa: 'visa-helper',
} as const;

export type QueueName = (typeof QUEUES)[keyof typeof QUEUES];

export function parseRedisUrl(url: string | undefined): {
  host: string;
  port: number;
  password?: string;
} {
  const u = new URL(url ?? 'redis://localhost:6379');
  if (u.protocol !== 'redis:' && u.protocol !== 'rediss:') {
    throw new Error(`Unsupported Redis protocol: ${u.protocol}`);
  }
  return {
    host: u.hostname,
    port: u.port ? Number(u.port) : 6379,
    ...(u.password ? { password: decodeURIComponent(u.password) } : {}),
  };
}
