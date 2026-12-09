import { afterEach, describe, expect, it } from 'vitest'
import { flushSync } from 'svelte'
import {
    ActionSource,
    assert,
    GameStorage,
    type Game,
    type GameAction,
    type GameState,
    type HydratedGameState
} from '@tabletop/common'
import { evaluateSharePurchase } from '@tabletop/18xx'
import { playExample } from '@tabletop/18xx/scenarios'
import {
    Definition,
    EighteenThirtyStockRules,
    EighteenThirtyTitleRules,
    type EighteenThirtyState,
    type HydratedEighteenThirtyState
} from '@tabletop/1830'
import { EighteenThirtyScenarios } from '@tabletop/1830/scenarios'
import { createEighteenXXSessionClass } from '@tabletop/18xx-ui'
import {
    BridgedContext,
    DefaultColorizer,
    GameSession,
    createHarnessAppContext,
    type GameUiDefinition
} from '@tabletop/frontend-components'
import type { GameUIRuntime } from '@tabletop/frontend-components/definition/gameUiDefinition'
import { EighteenThirtyMapView } from './mapView.js'
import { EighteenThirtyPresentation } from './presentation.js'

const HarnessUser = 'harness-user'

const gameUI = {
    load: async () => {
        throw Error('The history spec does not render a table')
    },
    mount: () => {
        throw Error('The history spec does not render a table')
    }
}
const colorizer = new DefaultColorizer()
const Session1830 = createEighteenXXSessionClass(
    EighteenThirtyTitleRules,
    EighteenThirtyMapView,
    EighteenThirtyPresentation,
    () => {
        throw Error('The history spec solves no routes')
    }
)
const runtime: GameUIRuntime<EighteenThirtyState, HydratedEighteenThirtyState> = {
    ...Definition.runtime,
    sessionClass: Session1830,
    colorizer,
    gameUI
}
const definition: GameUiDefinition<GameState, HydratedGameState> = {
    info: { ...Definition.info, thumbnailUrl: '' },
    async runtime() {
        return { ...Definition.runtime, sessionClass: GameSession, colorizer, gameUI }
    }
}

const disposals: (() => void)[] = []
afterEach(() => {
    for (const dispose of disposals.splice(0)) dispose()
})

type Played = { game: Game; state: EighteenThirtyState; actions: GameAction[] }

function trading() {
    const play = playExample(EighteenThirtyScenarios, 'trading', 3)
    const buy = () => {
        const playerId = play.state.activePlayerIds[0]
        const buyer = { kind: 'player', playerId } as const
        for (const { id } of play.state.certificates) {
            const { details } = evaluateSharePurchase(
                play.state,
                { playerId, buyer, certificateId: id },
                EighteenThirtyStockRules
            )
            if (!details) continue
            play.act('BuyShares', { buyer, certificateId: id, expectedPrice: details.price })
            return
        }
        assert(false, `${playerId} can buy a share`)
    }
    const endTurn = () => play.act('FinishStockTurn')
    const ended = (): Played => ({
        game: play.game,
        state: play.state,
        actions: [...play.processed]
    })
    return { play, buy, endTurn, ended }
}

async function seated({ game, state, actions }: Played, playerId: string) {
    const seatedGame: Game = {
        ...game,
        hotseat: false,
        storage: GameStorage.Local,
        players: game.players.map((player) => ({
            ...player,
            userId: player.id === playerId ? HarnessUser : `user-${player.id}`
        }))
    }
    const app = createHarnessAppContext(definition)
    const bridgedContext = new BridgedContext({
        authorizationService: app.authorizationService,
        gameService: app.gameService,
        chatService: app.chatService,
        gameId: seatedGame.id
    })
    const session = new Session1830({
        gameService: app.gameService,
        bridgedContext,
        notificationService: app.notificationService,
        chatService: app.chatService,
        api: app.api,
        runtime,
        game: seatedGame,
        state,
        actions
    })
    disposals.push(() => {
        session.dispose()
        bridgedContext.dispose()
    })
    flushSync()
    await session.waitForVisibleTransitionSettled()
    return session
}

async function stopsOf(
    session: Awaited<ReturnType<typeof seated>>,
    actions: readonly GameAction[]
) {
    const stops: GameAction[] = []
    while (session.history.hasPreviousAction) {
        await session.history.goToPreviousAction()
        await session.waitForVisibleTransitionSettled()
        await new Promise((resolve) => setTimeout(resolve))
        stops.push(actions[session.gameState.actionCount])
    }
    return stops
}

/** Steps back from the live game to its beginning, returning the Actions shown last and next at each stop. */
async function stopsSteppingBack(played: Played, viewerId: string) {
    const session = await seated(played, viewerId)
    const stops: {
        shown: GameAction | undefined
        next: GameAction
        shownMoveIsOver: boolean
        asksForVote: boolean
    }[] = []
    while (session.history.hasPreviousAction) {
        await session.history.goToPreviousAction()
        await session.waitForVisibleTransitionSettled()
        await new Promise((resolve) => setTimeout(resolve))
        const position = session.viewedHistoryPosition
        assert(position, 'Stepping back shows History View')
        stops.push({
            shown: played.actions[position.actionIndex - 1],
            next: played.actions[position.actionIndex],
            shownMoveIsOver: session.shownMoveIsOver,
            asksForVote: position.beyondUndoReach && position.startsWithUserAction
        })
    }
    return stops
}

describe('stepping back through a stock round', () => {
    it('stops before the viewer’s purchase that followed another player’s End turn', async () => {
        const { play, buy, endTurn, ended } = trading()
        buy()
        endTurn()
        const purchase = play.processed.length
        const viewerId = play.state.activePlayerIds[0]
        buy()
        endTurn()
        buy()
        const stops = await stopsSteppingBack(ended(), viewerId)
        const stop = stops.find(({ next }) => next === play.processed[purchase])
        expect(stop?.asksForVote).toBe(true)
    })

    it('stops before the viewer’s pass that followed another player’s End turn', async () => {
        const { play, buy, endTurn, ended } = trading()
        buy()
        endTurn()
        const pass = play.processed.length
        const viewerId = play.state.activePlayerIds[0]
        endTurn()
        buy()
        const stops = await stopsSteppingBack(ended(), viewerId)
        const stop = stops.find(({ next }) => next === play.processed[pass])
        expect(stop?.asksForVote).toBe(true)
    })

    it('runs past End turn where another player’s move follows', async () => {
        const { play, buy, endTurn, ended } = trading()
        const viewerId = play.state.activePlayerIds[0]
        buy()
        endTurn()
        const othersPurchase = play.processed.length
        buy()
        const stops = await stopsSteppingBack(ended(), viewerId)
        expect(stops.map(({ next }) => next)).not.toContain(play.processed[othersPurchase])
    })

    it('stops alike whether another player took a turn by hand or an instruction did', async () => {
        const viewerId = 'alex'
        const byHand = trading()
        byHand.endTurn()
        byHand.endTurn()
        const byInstruction = trading()
        byInstruction.play.act(
            'SetStockInstruction',
            { instruction: { kind: 'pass' }, outOfTurn: true, supersedable: true },
            'blair'
        )
        byInstruction.endTurn()
        expect(byInstruction.play.processed.at(-1)).toMatchObject({
            type: 'FinishStockTurn',
            playerId: 'blair',
            source: ActionSource.System
        })
        const shown = async (played: Played) =>
            (await stopsSteppingBack(played, viewerId)).map(({ shown }) => [
                shown?.type,
                shown?.playerId
            ])
        expect(await shown(byInstruction.ended())).toEqual(await shown(byHand.ended()))
    })
})

describe('a move that follows the viewer’s own stopped instruction', () => {
    it('can be asked back to', async () => {
        const { play, buy, endTurn, ended } = trading()
        const [, , viewerId] = play.state.turnManager.turnOrder
        const owned = play.state.certificates.find(
            (certificate) =>
                certificate.kind === 'share' &&
                certificate.owner.kind === 'player' &&
                certificate.owner.playerId === viewerId
        )
        assert(owned?.kind === 'share', 'The viewer holds a share')
        play.act(
            'SetStockInstruction',
            {
                instruction: {
                    kind: 'buy',
                    companyId: owned.companyId,
                    preferredPoolId: 'initial-offering',
                    until: { kind: 'shares', count: 1 },
                    thenPass: false
                },
                outOfTurn: true,
                supersedable: true
            },
            viewerId
        )
        endTurn()
        endTurn()
        expect(play.processed.at(-1)).toMatchObject({
            type: 'StopStockInstruction',
            playerId: viewerId
        })
        const purchase = play.processed.length
        buy()
        endTurn()
        endTurn()
        const stops = await stopsSteppingBack(ended(), viewerId)
        const stop = stops.find(({ next }) => next === play.processed[purchase])
        expect(stop?.asksForVote).toBe(true)
        expect(stop?.shownMoveIsOver).toBe(false)
    })
})

describe('an Exploration', () => {
    it('stops nowhere for the player whose turn it plays', async () => {
        const { play, buy, endTurn, ended } = trading()
        const viewerId = play.state.activePlayerIds[0]
        buy()
        endTurn()
        const othersPurchase = play.processed.length
        buy()
        endTurn()
        const session = await seated(ended(), viewerId)
        await session.startExploring()
        await session.waitForVisibleTransitionSettled()
        await new Promise((resolve) => setTimeout(resolve))
        expect(session.isExploring).toBe(true)
        const stops = await stopsOf(session, play.processed)
        expect(stops).toContain(play.processed[othersPurchase + 1])
        expect(stops).not.toContain(play.processed[othersPurchase])
    })
})

describe('a stop before the viewer’s own move', () => {
    it('is told apart from a stop on the move before it', async () => {
        const { play, buy, endTurn, ended } = trading()
        buy()
        endTurn()
        const purchase = play.processed.length
        const viewerId = play.state.activePlayerIds[0]
        buy()
        const stops = await stopsSteppingBack(ended(), viewerId)
        const shownMoveIsOver = stops.filter(({ shownMoveIsOver }) => shownMoveIsOver)
        expect(shownMoveIsOver.map(({ next }) => next)).toEqual([play.processed[purchase]])
        expect(stops.length).toBeGreaterThan(shownMoveIsOver.length)
    })
})

describe('stepping back over a round’s start', () => {
    it('stops before the viewer’s first move, after the automatic steps that brought it', async () => {
        const { play, endTurn, ended } = trading()
        while (play.state.machineState === 'StockRound') endTurn()
        const opening = play.processed.length
        const viewerId = play.state.activePlayerIds[0]
        expect(play.processed[opening - 1].source).toBe(ActionSource.System)
        play.act('FinishTrack', { companyId: play.state.operatingSet?.companyOrder[0] })
        const stops = await stopsSteppingBack(ended(), viewerId)
        expect(stops.map(({ next }) => next)).toContain(play.processed[opening])
    })
})
