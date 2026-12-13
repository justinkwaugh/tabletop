import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import type { GameAction } from '@tabletop/common'
import { actionStory, storyText } from './describe.js'
import { HistoryPhase, historyChapters } from './historyChapters.js'

const nameOf = (playerId: string | undefined) => playerId?.toUpperCase() ?? ''

const file = new URL('../../scenarios/game-end.json', import.meta.url)
const actions: GameAction[] = JSON.parse(readFileSync(file, 'utf8')).actions

const rounds = historyChapters(actions)
const blocks = rounds.flatMap((round) => round.chapters.flatMap((chapter) => chapter.blocks))

describe('the grouped history', () => {
    it('records every action that says something, once and in order', () => {
        const shown = blocks.flatMap((block) => block.lines.map((line) => line.action.id))
        const said = actions
            .toSorted((a, b) => (a.index ?? 0) - (b.index ?? 0))
            .filter((action) => actionStory(action) !== undefined)
            .map((action) => action.id)
        expect(shown).toEqual(said)
    })

    it('numbers the rounds in order, the first monuments before round 1', () => {
        expect(rounds.map((round) => round.round)).toEqual(rounds.map((_, index) => index))
        expect(rounds[0].chapters.map((chapter) => chapter.phase)).toEqual([HistoryPhase.Setup])
    })

    it('opens every later round with its gifts and closes it with the revenues', () => {
        for (const round of rounds.slice(1)) {
            expect(round.chapters[0].phase).toBe(HistoryPhase.Generosity)
            expect(round.chapters.at(-1)?.phase).toBe(HistoryPhase.Revenues)
        }
    })

    it('keeps one player to a block', () => {
        for (const block of blocks) {
            if (block.playerId === undefined) continue
            expect(block.lines.every((line) => line.action.playerId === block.playerId)).toBe(true)
        }
    })

    it('never names a square by its grid reference', () => {
        for (const block of blocks) {
            for (const line of block.lines) {
                expect(storyText(line.story, nameOf)).not.toMatch(/\d+,\d+/)
            }
        }
    })
})
