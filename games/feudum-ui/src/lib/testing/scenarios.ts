import { scenarioJson } from '@tabletop/common'
import { startingPosition, type ScenarioFile } from '@tabletop/common/testing'
import { vi } from 'vitest'
import { fixtureNamed, forfeitRound, type FixtureName } from './fixtures.js'
import { FeudumHost } from './sessionHarness.js'

export const Scenarios = {
    'setup-goods': 'setup-goods',
    'setup-pawn': 'setup-pawn',
    'hand-and-pouch': 'hands-both',
    'hand-two-cards-in-one-turn': 'undo-two-cards',

    'card-migrate': 'cards-migrate',
    'card-move-and-pilfer': 'move-godspeed',
    'card-move-by-vessel': 'move-board-or-place',
    'card-move-by-ferry': 'move-ferry',
    'card-move-a-monster': 'move-monster-route',
    'card-move-when-pinned': 'move-pinned',
    'card-influence': 'cards-influence-money-two',
    'card-improve': 'cards-improve-town',
    'card-improve-tile-too-new': 'cards-tile-gone-epoch-3',
    'card-improve-tend-landscape': 'cards-tend-landscape',
    'card-explore': 'cards-explore',
    'card-harvest': 'cards-harvest-bead',
    'card-harvest-sulfur': 'cards-harvest-sulfur',
    'card-tax': 'cards-tax-knight',
    'card-conquer-add-to-the-attack': 'conquer-commit-writs',
    'card-conquer-a-feudum': 'conquer-feudum',
    'card-conquer-a-monster': 'conquer-monster-charge',
    'card-conquer-answered': 'conquer-asked-defend',
    'card-conquer-starve': 'starve-asks',
    'card-conquer-starve-answered': 'starve-asked-defend',
    'card-conquer-starve-past-a-seal': 'starve-sealed',
    'card-conquer-last-card': 'cards-last-conquer',
    'card-defend': 'cards-defend',
    'card-repeat': 'cards-repeat',
    'card-repeat-voyage': 'voyage-advance',
    'card-guild-feast': 'guild-feast',

    'guild-farmer-trade': 'guild-farmer-trade',
    'guild-farmer-push': 'guild-farmer-push',
    'guild-farmer-pull': 'guild-farmer-pull',
    'guild-merchant-trade': 'guild-merchant-trade-members',
    'guild-merchant-push': 'reeve-offer',
    'guild-merchant-pull': 'guild-merchant-pull',
    'guild-alchemist-trade': 'guild-alchemist-trade',
    'guild-alchemist-push': 'guild-alchemist-push',
    'guild-alchemist-pull': 'guild-alchemist-pull',
    'guild-knight-trade': 'guild-knight-trade',
    'guild-knight-push': 'guild-knight-push',
    'guild-knight-pull': 'guild-knight-pull',
    'guild-noble-trade': 'guild-noble-trade',
    'guild-noble-push': 'seals-noble-push',
    'guild-noble-pull': 'guild-noble-pull',
    'guild-monk-trade': 'guild-monk-trade',
    'guild-monk-push': 'guild-monk-push',
    'guild-monk-pull': 'guild-monk-pull',

    'writ-food-for-shillings': 'writs-mat',
    'writs-goods-for-vessels-and-shillings': 'writs-for-goods',
    'writ-three-stars-west': 'writs-many-ways',
    'writ-three-stars-east': 'writs-many-ways-east',
    'writs-over-the-limit': 'writs-limit-drawn',

    'tile-pays-a-shortage': 'short-two-tiles',

    'round-end-feeding': 'nourish-tile',
    'dawn-landscapes': 'dawn-collect-mine',
    'dawn-scores': 'dawn-scores',
    'end-in-stages-with-a-tie': 'end-stages-three',
    'end-finished': 'end-stages-five',

    'seats-two': 'seats-two',
    'seats-five-long-names': 'seats-long-names'
} as const satisfies Record<string, FixtureName>

type ScenarioSlug = keyof typeof Scenarios

/** R-6.2 The final scores are read off the scoring Action, so this one keeps its last Actions. */
export const FinishedScenario = 'end-finished' satisfies ScenarioSlug

/** The files hold the time their games began: a fixed one, so each run makes the same bytes. */
export async function scenarioFiles(): Promise<ScenarioFile[]> {
    vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-01-01T12:00:00Z') })
    try {
        return await builtFiles()
    } finally {
        vi.useRealTimers()
    }
}

async function builtFiles(): Promise<ScenarioFile[]> {
    const files: ScenarioFile[] = []
    for (const [slug, fixture] of Object.entries(Scenarios)) {
        const { host: built } = await fixtureNamed(fixture).build()
        const host = FeudumHost.at(
            startingPosition({
                slug,
                name: `Feudum: ${slug.replaceAll('-', ' ')}`,
                game: built.game,
                // The engine names a state at random: a name of its own, so each run writes the
                // same bytes.
                state: { ...built.state, id: `state-${slug}` }
            })
        )
        if (slug === FinishedScenario) {
            await forfeitRound(host)
        }
        const { game, state, actions } = host
        files.push({ fileName: `${slug}.json`, contents: scenarioJson({ game, state, actions }) })
    }
    return files
}
