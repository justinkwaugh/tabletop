import { ActionSource, assertExists, type GameAction } from '@tabletop/common'
import {
    ActionType,
    HydratedFeudumGameState,
    type ActionCardKind,
    type FeudumGameState
} from '@tabletop/feudum'
import { flushSync } from 'svelte'
import type { BoardTarget } from '$lib/model/boardOffer.js'
import type { PanelChoice } from '$lib/model/cardFlows.js'
import type { DraftChoice } from '$lib/model/deciderDraft.svelte.js'
import type { FeudumGameSession } from '$lib/model/session.svelte.js'
import { settled, type FeudumHost } from './sessionHarness.js'
import { atPlayingCards, type TurnTable } from './turnTable.js'

export function hydrated(state: FeudumGameState): HydratedFeudumGameState {
    return new HydratedFeudumGameState(structuredClone(state))
}

export async function stateAtCards(): Promise<HydratedFeudumGameState> {
    const { host } = await atPlayingCards(['explore'])
    return hydrated(host.state)
}

export function anAction(playerId: string): GameAction {
    return {
        id: 'action',
        gameId: 'game',
        playerId,
        type: ActionType.ForfeitCard,
        source: ActionSource.User
    }
}

export function pickCard(session: FeudumGameSession, kind: ActionCardKind): void {
    session.pressTurnCard(kind)
    flushSync()
}

export async function pressTarget(session: FeudumGameSession, target: BoardTarget): Promise<void> {
    await session.pressTurnTarget(target)
    flushSync()
}

export async function pressChoice(session: FeudumGameSession, choice: PanelChoice): Promise<void> {
    await session.pressTurnChoice(choice)
    flushSync()
    await settled(session)
}

export async function pressDraft(
    session: FeudumGameSession,
    choice: DraftChoice | undefined
): Promise<void> {
    assertExists(choice, 'The panel has this row')
    await session.pressDraftChoice(choice)
    flushSync()
}

export async function undo(session: FeudumGameSession): Promise<void> {
    await session.undo()
    await settled(session)
}

export function rowLabelled<T extends { readonly label: string }>(
    rows: readonly T[] | undefined,
    label: string | RegExp
): T {
    const found = rows?.find((choice) =>
        typeof label === 'string' ? choice.label === label : label.test(choice.label)
    )
    if (!found) {
        throw new Error(`No row ${label} in ${rows?.map((choice) => choice.label).join(' | ')}`)
    }
    return found
}

export function lastByUser(table: { readonly host: FeudumHost }): GameAction | undefined {
    return table.host.actions.findLast(({ source }) => source === ActionSource.User)
}

export function sentBy(turn: TurnTable, index = 0): GameAction | undefined {
    return turn.host.sent.get(turn.seat)?.[index]
}

export function allSentBy({ host, seat }: TurnTable): readonly GameAction[] {
    return host.sent.get(seat) ?? []
}
