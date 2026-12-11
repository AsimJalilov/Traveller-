import { describe, expect, it } from 'vitest';
import { parseRedisUrl } from './queues';

describe('parseRedisUrl', () => {
  it('defaults to localhost:6379', () => {
    expect(parseRedisUrl(undefined)).toEqual({ host: 'localhost', port: 6379 });
  });
  it('parses host, port and password', () => {
    expect(parseRedisUrl('redis://:s%40cret@cache:6380')).toEqual({
      host: 'cache',
      port: 6380,
      password: 's@cret',
    });
  });
  it('rejects non-redis URLs', () => {
    expect(() => parseRedisUrl('http://x')).toThrow();
  });
});
