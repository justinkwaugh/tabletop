import { ActionSource, assertExists, type GameAction } from '@tabletop/common'
import {
    ActionType,
    HydratedFeudumGameState,
    type ActionCardKind,
    type FeudumGameState,
    type GuildFunctionName,
    type GuildId,
    type TileId
} from '@tabletop/feudum'
import { flushSync } from 'svelte'
import { guildTarget, spaceTarget, type BoardTarget } from '$lib/model/boardOffer.js'
import type { PanelChoice } from '$lib/model/cardFlows.js'
import type { DraftChoice } from '$lib/model/deciderDraft.svelte.js'
import type { GrownGuild, GrownPiece } from '$lib/model/guildDraft.svelte.js'
import type { FeudumGameSession } from '$lib/model/session.svelte.js'
import type { TilePays } from '$lib/model/tileCover.js'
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

export async function stepTo(
    session: FeudumGameSession,
    { jumpIndex }: { readonly jumpIndex: number }
): Promise<void> {
    await session.history.goToActionIndex(jumpIndex, { exact: true })
}

export function pickCard(session: FeudumGameSession, kind: ActionCardKind): void {
    session.pressTurnCard(kind)
    flushSync()
}

/** R-3.3 The second is held for the seat once the first has played. */
export async function playTwoCards(
    session: FeudumGameSession,
    first: ActionCardKind,
    second: ActionCardKind
): Promise<void> {
    session.pressTwoCards()
    await session.playFromHand(first)
    await session.playFromHand(second)
    flushSync()
    await settled(session)
}

/** R-3.7.5, R-3.15.1 Its one step sends. */
export async function repeatTheMove(session: FeudumGameSession): Promise<void> {
    pickCard(session, 'repeat')
    await session.replayFromHand('move')
    await pressTarget(session, spaceTarget('space.forest.2'))
    await settled(session)
    flushSync()
}

export async function pressTarget(session: FeudumGameSession, target: BoardTarget): Promise<void> {
    await session.pressTurnTarget(target)
    flushSync()
}

export async function declineTarget(
    session: FeudumGameSession,
    target: BoardTarget
): Promise<void> {
    await session.declineBoardTarget(target)
    flushSync()
}

export async function pressChoice(session: FeudumGameSession, choice: PanelChoice): Promise<void> {
    await session.pressTurnChoice(choice)
    flushSync()
    await settled(session)
}

export async function pressDraft(
    session: FeudumGameSession,
    choice: Pick<DraftChoice, 'press'> | undefined
): Promise<void> {
    assertExists(choice, 'The panel has this row')
    await session.pressDraftChoice(choice)
    flushSync()
}

export function grownOf(session: FeudumGameSession): GrownGuild {
    const grown = session.guild.grown
    assertExists(grown, 'A guild is grown')
    return grown
}

export async function pressGrown(session: FeudumGameSession, press: () => void): Promise<void> {
    await session.pressGrown(press)
    flushSync()
    await settled(session)
}

export function litPiece(
    session: FeudumGameSession,
    id: string
): GrownPiece & { press: () => void } {
    const pieces = grownOf(session).trade?.pieces ?? []
    const piece = pieces.find((one) => one.id === id && one.role === 'lit')
    assertExists(piece?.press, `No lit ${id} in ${pieces.map((one) => one.id).join()}`)
    return { ...piece, press: piece.press }
}

/** R-3.16, R-3.16.1 Pressed on its strip or medallion, unless it opened alone. */
export async function openGuildFunction(
    session: FeudumGameSession,
    guildId: GuildId,
    fn: GuildFunctionName
): Promise<void> {
    pickCard(session, 'guild')
    if (session.guild.value('guild') !== guildId) {
        await pressTarget(session, guildTarget(guildId))
        await settled(session)
    }
    // R-4.6.3 A trade bought on the board is lit as it grows, and a function opened alone is open.
    if (session.guild.value('fn') === fn || (fn === 'trade' && grownOf(session).trade)) {
        return
    }
    const open = grownOf(session).opens.find((one) => one.fn === fn)
    assertExists(open, `${guildId} opens no ${fn}`)
    await pressGrown(session, open.press)
}

/** R-4.4-H1 */
export function tilePays(session: FeudumGameSession, tileId: TileId): TilePays | undefined {
    return session.ownPlate?.cells.find(({ key }) => key === `tile:${tileId}`)?.pays
}

export function tilesOf(session: FeudumGameSession): readonly TileId[] {
    return plateCells(session, 'tile').flatMap((cell) =>
        cell.kind === 'tile' ? [cell.tileId] : []
    )
}

export function tilesGlowing(session: FeudumGameSession): readonly TileId[] {
    return (session.ownPlate?.cells ?? []).flatMap((cell) =>
        cell.kind === 'tile' && cell.pays?.press && !cell.pays.brings ? [cell.tileId] : []
    )
}

export async function pressTile(session: FeudumGameSession, tileId: TileId): Promise<void> {
    const pays = tilePays(session, tileId)
    assertExists(pays, `${tileId} can pay`)
    await session.pressTilePays(pays)
    await settled(session)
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

export function plateCells(session: FeudumGameSession, kind: 'tile' | 'vessel') {
    return (session.ownPlate?.cells ?? []).filter((cell) => cell.kind === kind)
}

export async function pressPlate(
    session: FeudumGameSession,
    kind: 'tile' | 'vessel',
    index = 0
): Promise<void> {
    const choice = plateCells(session, kind)[index]?.choice
    assertExists(choice, `Contract, The own plate: ${kind} ${index} takes a press`)
    await pressDraft(session, choice)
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

/** R-3.14.1, R-3.14.2 */
export async function answerOnBoard(
    session: FeudumGameSession,
    by: 'chip' | 'cross'
): Promise<void> {
    const answer = session.boardAnswer
    assertExists(answer, 'The seat is asked on the board')
    const press = by === 'chip' ? answer.press : answer.cross.press
    assertExists(press, 'The chip answers')
    press()
    await settled(session)
    flushSync()
}
