import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { createClient, type RedisClientType } from 'redis'
import { TimeDifferenceVersion } from './timeDifferenceVersion.js'

describe.skipIf(!process.env.CACHE_TEST_REDIS_HOST)('TimeDifferenceVersion', () => {
    let client: RedisClientType
    let versions: TimeDifferenceVersion

    beforeEach(async () => {
        client = createClient({
            socket: { host: process.env.CACHE_TEST_REDIS_HOST, reconnectStrategy: false }
        })
        await client.connect()
        versions = new TimeDifferenceVersion(client)
    })

    afterEach(async () => {
        await client.quit()
    })

    it('keeps a version until bumped, and never repeats one after losing it', async () => {
        const first = await versions.read()
        expect(await versions.read()).toBe(first)
        await versions.bump()
        const bumped = await versions.read()
        expect(bumped).not.toBe(first)
        await client.del('time-difference-version-v1')
        const recreated = await versions.read()
        expect([first, bumped]).not.toContain(recreated)
        expect(await versions.read()).toBe(recreated)
    })
})
