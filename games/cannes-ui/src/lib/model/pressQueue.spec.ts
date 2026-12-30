// @vitest-environment node
import { describe, expect, it } from 'vitest'
import { PressQueue } from './pressQueue.js'

describe('presses that follow each other quickly', () => {
    it('are played one after another, each once the last has been shown', async () => {
        const told: string[] = []
        const queue = new PressQueue<string>(async () => {
            told.push('shown')
        })
        const running = queue.run('first', async (press) => {
            told.push(press)
            return true
        })
        expect(queue.current).toBe('first')
        queue.push('second')
        await running
        expect(told).toEqual(['first', 'shown', 'second', 'shown'])
        expect(queue.current).toBeUndefined()
    })

    it('are forgotten once one of them cannot be played', async () => {
        const told: string[] = []
        const queue = new PressQueue<string>(async () => undefined)
        const running = queue.run('first', async (press) => {
            told.push(press)
            return false
        })
        queue.push('second')
        await running
        expect(told).toEqual(['first'])
        expect(queue.current).toBeUndefined()
    })

    it('are over after one that failed', async () => {
        const queue = new PressQueue<string>(async () => undefined)
        const failing = queue.run('first', async () => {
            throw new Error('refused')
        })
        await expect(failing).rejects.toThrow('refused')
        expect(queue.current).toBeUndefined()
    })
})
