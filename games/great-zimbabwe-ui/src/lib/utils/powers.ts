import type { GameAction } from '@tabletop/common'
import {
    ESHU_RANGE,
    GODS,
    HERD_GAIN,
    GodId,
    SPECIALISTS,
    SpecialistId,
    isBid,
    isBuildMonument,
    isCollectRevenues,
    isPlaceCraftsman,
    isRaiseMonument,
    isSetPrices,
    type PowerAtWork
} from '@tabletop/great-zimbabwe'
import { godArt, specialistArt } from './art.js'
import type { NameOf } from './describe.js'

export type PowerCard = { kind: 'god'; godId: GodId } | { kind: 'specialist'; id: SpecialistId }

export type PowerNote = {
    key: string
    card: PowerCard
    name: string
    art: string
    text: string
}

export type Viewer = { playerId?: string; nameOf: NameOf }

export enum PowerSense {
    AtWork = 'atWork',
    Offered = 'offered'
}

export function cardKey(card: PowerCard): string {
    return card.kind === 'god' ? `god-${card.godId}` : `specialist-${card.id}`
}

function cardOf(power: PowerAtWork): PowerCard | undefined {
    if (power.godId !== undefined) return { kind: 'god', godId: power.godId }
    if (power.specialistId !== undefined) return { kind: 'specialist', id: power.specialistId }
    return undefined
}

function holder(power: PowerAtWork, viewer: Viewer, noun?: string): string {
    const mine = power.playerId === viewer.playerId
    if (noun === undefined) return mine ? 'you' : viewer.nameOf(power.playerId)
    return mine ? `your ${noun}` : `${viewer.nameOf(power.playerId)}’s ${noun}`
}

function godAtWork(godId: GodId, power: PowerAtWork, viewer: Viewer): string {
    const cattle = power.cattle ?? 0
    switch (godId) {
        case GodId.Anansi:
            return `prices each good at 1 cattle, saving ${cattle}`
        case GodId.AjeShaluga:
            return `makes a primary good free, saving ${cattle}`
        case GodId.Atete:
            return 'lets a resource be used twice'
        case GodId.TsuiGoab:
            return 'allows goods of the same kind'
        case GodId.AgwuNsi:
            return 'lets a craftsman work another kind of resource'
        case GodId.Tiurakh:
            return 'cuts the ritual by one good'
        case GodId.Eshu:
            return `extends the reach to ${ESHU_RANGE} steps`
        case GodId.Simbi:
            return 'counts touching tiles as one step'
        case GodId.Yemoja:
            return `lets ${holder(power, viewer)} raise another player’s monument and score the level`
        case GodId.Ovia:
            return `sends ${cattle} cattle of the payments to ${holder(power, viewer, 'card')}`
        case GodId.Qamata:
            return `collects ${cattle} cattle in hub fees on ${holder(power, viewer, 'card')}`
        case GodId.Ekwensu:
            return `covers ${cattle} cattle owed to ${holder(power, viewer, 'craftsmen')}`
        case GodId.Obatala:
            return 'allows a second monument'
        case GodId.Oya:
            return 'allows a new monument after raising'
        case GodId.Gu:
            return 'makes the technology add only 1 to the VR'
        case GodId.Dziva:
            return 'changes prices at the start of the turn'
        case GodId.Elegua:
            return `pays ${cattle} cattle of the bid from the common stock`
        case GodId.Aja:
            return 'holds the bid and returns it with revenues'
        case GodId.Engai:
            return `adds ${cattle} cattle of income`
        default:
            return ''
    }
}

function godOffered(godId: GodId, power: PowerAtWork, viewer: Viewer): string {
    switch (godId) {
        case GodId.Obatala:
            return 'allows a second monument this turn'
        case GodId.Yemoja:
            return 'lets you raise other players’ monuments'
        case GodId.Gu:
            return 'makes each technology add only 1 to your VR'
        case GodId.Eshu:
            return `opens sites up to ${ESHU_RANGE} steps from a craftsman’s resources`
        case GodId.Simbi:
            return 'opens sites across touching tiles'
        case GodId.AgwuNsi:
            return 'lets this craftsman work the dashed resources in your rituals'
        case GodId.Dziva:
            return 'lets you raise or lower your prices first this turn'
        case GodId.Elegua:
            return `pays ${power.cattle ?? 0} cattle of this bid from the common stock`
        case GodId.Aja:
            return 'once a round, holds your bid and returns it with your revenues'
        default:
            return godAtWork(godId, power, viewer)
    }
}

function specialistText(id: SpecialistId, power: PowerAtWork, sense: PowerSense, viewer: Viewer) {
    const offered = sense === PowerSense.Offered
    switch (id) {
        case SpecialistId.Builder:
            return offered
                ? `sends ${power.cattle ?? 0} cattle of each craftsman’s cost to your card this turn`
                : `sends ${power.cattle ?? 0} cattle of the cost to ${holder(power, viewer, 'card')}`
        case SpecialistId.Herd: {
            const cattle = power.cattle ?? 0
            const paid = cattle - (cattle / (SPECIALISTS[id].cost + HERD_GAIN)) * HERD_GAIN
            return offered ? `pays ${paid} cattle to get ${cattle} back with your revenues` : ''
        }
        case SpecialistId.Nomads:
            return offered
                ? 'lets monuments stand beside others this turn'
                : 'lets a monument stand beside another'
        default:
            return ''
    }
}

export function powerNote(
    power: PowerAtWork,
    viewer: Viewer,
    sense: PowerSense = PowerSense.AtWork
): PowerNote | undefined {
    const card = cardOf(power)
    if (!card) return undefined
    if (card.kind === 'god') {
        return {
            key: cardKey(card),
            card,
            name: GODS[card.godId].name,
            art: godArt(card.godId),
            text:
                sense === PowerSense.Offered
                    ? godOffered(card.godId, power, viewer)
                    : godAtWork(card.godId, power, viewer)
        }
    }
    return {
        key: cardKey(card),
        card,
        name: SPECIALISTS[card.id].name,
        art: specialistArt(card.id),
        text: specialistText(card.id, power, sense, viewer)
    }
}

export function powerNotes(
    powers: readonly PowerAtWork[],
    viewer: Viewer,
    sense: PowerSense = PowerSense.AtWork
): PowerNote[] {
    return powers.flatMap((power) => powerNote(power, viewer, sense) ?? [])
}

export function actionNotes(action: GameAction, viewer: Viewer): PowerNote[] {
    if (isBid(action)) {
        const playerId = action.playerId
        const fromStock = action.metadata?.fromStock ?? 0
        return powerNotes(
            [
                ...(fromStock > 0 ? [{ godId: GodId.Elegua, playerId, cattle: fromStock }] : []),
                ...(action.toAja ? [{ godId: GodId.Aja, playerId }] : [])
            ],
            viewer
        )
    }
    if (isSetPrices(action)) {
        return action.metadata?.dziva
            ? powerNotes([{ godId: GodId.Dziva, playerId: action.playerId }], viewer)
            : []
    }
    if (isBuildMonument(action) || isPlaceCraftsman(action) || isRaiseMonument(action)) {
        return powerNotes(action.metadata?.powers ?? [], viewer)
    }
    if (isCollectRevenues(action)) {
        return powerNotes(
            (action.metadata?.revenues ?? []).flatMap((revenue) =>
                revenue.fromEngai
                    ? [
                          {
                              godId: GodId.Engai,
                              playerId: revenue.playerId,
                              cattle: revenue.fromEngai
                          }
                      ]
                    : []
            ),
            viewer
        )
    }
    return []
}
