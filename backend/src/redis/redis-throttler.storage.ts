import { Logger } from '@nestjs/common'
import type { ThrottlerStorage } from '@nestjs/throttler'
import type { RedisService } from './redis.service.ts'

const INCREMENT_SCRIPT = `
local blockTtl = redis.call('PTTL', KEYS[2])
if blockTtl > 0 then
    return { tonumber(ARGV[2]) + 1, blockTtl, 1, blockTtl }
end

local hits = redis.call('INCR', KEYS[1])
if hits == 1 then
    redis.call('PEXPIRE', KEYS[1], ARGV[1])
end
local hitsTtl = redis.call('PTTL', KEYS[1])

if hits > tonumber(ARGV[2]) and tonumber(ARGV[3]) > 0 then
    redis.call('SET', KEYS[2], 1, 'PX', ARGV[3])
    redis.call('DEL', KEYS[1])
    return { hits, hitsTtl, 1, tonumber(ARGV[3]) }
end

return { hits, hitsTtl, 0, 0 }
`

export class RedisThrottlerStorage implements ThrottlerStorage {
    private logger = new Logger(RedisThrottlerStorage.name)

    constructor(private readonly redis: RedisService) {}

    async increment(key: string, ttl: number, limit: number, blockDuration: number, throttlerName: string) {
        try {
            const [totalHits, hitsTtl, blocked, blockTtl] = await this.redis.eval(
                INCREMENT_SCRIPT,
                2,
                `throttler:${throttlerName}:${key}:hits`,
                `throttler:${throttlerName}:${key}:blocked`,
                ttl,
                limit,
                blockDuration,
            ) as [number, number, number, number]

            return {
                totalHits,
                timeToExpire: Math.ceil(hitsTtl / 1000),
                isBlocked: blocked === 1,
                timeToBlockExpire: Math.ceil(blockTtl / 1000),
            }
        } catch (error) {
            this.logger.warn("Couldn't reach Redis, letting the request through unthrottled", error)
            return { totalHits: 0, timeToExpire: 0, isBlocked: false, timeToBlockExpire: 0 }
        }
    }
}
