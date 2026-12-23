import { Logger } from '@nestjs/common'
import type { ThrottlerStorage } from '@nestjs/throttler'
import type { RedisService } from './redis.service.ts'

export class RedisThrottlerStorage implements ThrottlerStorage {
    private logger = new Logger(RedisThrottlerStorage.name)

    constructor(private readonly redis: RedisService) {}

    async increment(key: string, ttl: number, limit: number, _blockDuration: number, throttlerName: string) {
        const redisKey = `throttler:${throttlerName}:${key}`
        try {
            const results = await this.redis.multi()
                .incr(redisKey)
                .pexpire(redisKey, ttl, 'NX')
                .pttl(redisKey)
                .exec()
            const failed = results?.find(([error]) => error)
            if (!results || failed)
                throw failed?.[0] ?? new Error('Transaction aborted')

            const hits = results[0][1] as number
            const secondsLeft = Math.ceil((results[2][1] as number) / 1000)
            const isBlocked = hits > limit
            return {
                totalHits: hits,
                timeToExpire: secondsLeft,
                isBlocked,
                timeToBlockExpire: isBlocked ? secondsLeft : 0,
            }
        } catch (error) {
            this.logger.warn("Couldn't reach Redis, letting the request through unthrottled", error)
            return { totalHits: 0, timeToExpire: 0, isBlocked: false, timeToBlockExpire: 0 }
        }
    }
}
