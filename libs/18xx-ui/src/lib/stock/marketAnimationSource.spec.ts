import { expect, it, vi } from 'vitest'
import { ActionSource, assertExists } from '@tabletop/common'
import { createNoteGame, HydratedNoteGameState } from '@tabletop/common/test-fixtures/note-game'
import { AnimationContext, type GameStateChangeListener } from '@tabletop/frontend-components'
import { createMarketAnimationSource, type DisplayedMarket } from './marketAnimationSource.js'

it('passes on each shown change as the market drawn before and after it, until unsubscribed', async () => {
    const { state } = createNoteGame()
    const from = new HydratedNoteGameState(state)
    const to = new HydratedNoteGameState({ ...state, id: 'later' })
    const markets = new Map<HydratedNoteGameState, DisplayedMarket>([
        [from, { stockMarket: { stacks: [{ spaceId: '0:0', companyIds: ['A'] }] }, waiting: [] }],
        [to, { stockMarket: { stacks: [{ spaceId: '0:1', companyIds: ['A'] }] }, waiting: ['B'] }]
    ])
    const listeners = new Set<GameStateChangeListener<HydratedNoteGameState>>()
    const session = {
        updatingVisibleState: false,
        addGameStateChangeListener(listener: GameStateChangeListener<HydratedNoteGameState>) {
            listeners.add(listener)
        },
        removeGameStateChangeListener(listener: GameStateChangeListener<HydratedNoteGameState>) {
            listeners.delete(listener)
        }
    }
    const source = createMarketAnimationSource(session, (shown) => {
        const market = markets.get(shown)
        assertExists(market, 'Each shown state has its market')
        return market
    })
    const receive = vi.fn(async () => {})
    const unsubscribe = source.subscribe(receive)
    const animationContext = new AnimationContext()
    const action = { id: 'trade', gameId: 'game', type: 'Trade', source: ActionSource.User }
    session.updatingVisibleState = true
    expect(source.updatingVisibleState).toBe(true)
    for (const listener of listeners)
        await listener({ kind: 'own-action', from, to, action, animationContext })
    expect(receive).toHaveBeenLastCalledWith({
        kind: 'own-action',
        from: markets.get(from),
        to: markets.get(to),
        action,
        animationContext
    })
    for (const listener of listeners)
        await listener({ kind: 'undo', from: to, to: from, animationContext })
    expect(receive).toHaveBeenLastCalledWith({
        kind: 'undo',
        from: markets.get(to),
        to: markets.get(from),
        animationContext
    })
    unsubscribe()
    expect(listeners.size).toBe(0)
    session.updatingVisibleState = false
    expect(source.updatingVisibleState).toBe(false)
})
