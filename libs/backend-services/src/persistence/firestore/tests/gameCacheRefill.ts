import { expect, vi } from 'vitest'
import type { RedisCacheService } from '../../../cache/cacheService.js'
import { GameCacheKeys } from '../gameCacheKeys.js'

// A Game write refills the cache in the background, so a spec waits for the refill before it
// counts reads or closes the clients the refill is still using.
export async function gameCacheRefilled(cache: RedisCacheService, gameId: string): Promise<void> {
    await vi.waitFor(
        async () => {
            for (const key of [
                GameCacheKeys.game(gameId),
                GameCacheKeys.state(gameId),
                GameCacheKeys.revision(gameId)
            ])
                expect((await cache.cacheGet(key)).cached, key).toBe(true)
        },
        { timeout: 5000 }
    )
}
