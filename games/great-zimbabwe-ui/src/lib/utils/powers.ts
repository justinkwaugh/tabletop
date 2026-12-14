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
    Done = 'done',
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

function holderCard(power: PowerAtWork, viewer: Viewer): string {
    return power.playerId === viewer.playerId
        ? 'your card'
        : `${viewer.nameOf(power.playerId)}’s card`
}

function godDone(godId: GodId, power: PowerAtWork, viewer: Viewer): string {
    const cattle = power.cattle ?? 0
    switch (godId) {
        case GodId.Anansi:
            return `each good for 1 cattle, saving ${cattle}`
        case GodId.AjeShaluga:
            return `a primary good at no price, saving ${cattle}`
        case GodId.Atete:
            return 'a resource used a second time'
        case GodId.TsuiGoab:
            return 'goods of the same kind'
        case GodId.AgwuNsi:
            return 'a craftsman working another kind of resource'
        case GodId.Tiurakh:
            return 'one good fewer'
        case GodId.Eshu:
            return `a reach of ${ESHU_RANGE} steps`
        case GodId.Simbi:
            return 'touching tiles crossed as one step'
        case GodId.Yemoja:
            return power.playerId === viewer.playerId
                ? 'the level scores for you'
                : `the level scores for ${viewer.nameOf(power.playerId)}`
        case GodId.Ovia:
            return `${cattle} cattle of the payments to ${holderCard(power, viewer)}`
        case GodId.Qamata:
            return `${cattle} in hub fees to ${holderCard(power, viewer)}`
        case GodId.Ekwensu:
            return `${cattle} cattle from ${viewer.nameOf(power.playerId)}’s plaque`
        case GodId.Obatala:
            return 'a second monument'
        case GodId.Oya:
            return 'a monument after raising'
        case GodId.Gu:
            return 'only 1 added to the VR'
        case GodId.Dziva:
            return 'prices changed at the start of the turn'
        case GodId.Elegua:
            return `${cattle} of the gift from the common stock`
        case GodId.Aja:
            return 'the gift laid on her card, to come back'
        case GodId.Engai:
            return `${cattle} more cattle of income`
        default:
            return ''
    }
}

function godOffered(godId: GodId, power: PowerAtWork, viewer: Viewer): string {
    switch (godId) {
        case GodId.Obatala:
            return 'a second monument this turn'
        case GodId.Oya:
            return 'a new monument after raising'
        case GodId.Yemoja:
            return 'other players’ monuments are yours to raise'
        case GodId.Gu:
            return 'each technology adds only 1 to your VR'
        case GodId.Eshu:
            return `sites up to ${ESHU_RANGE} steps from their resources`
        case GodId.Simbi:
            return 'sites reaching across touching tiles'
        case GodId.AgwuNsi:
            return 'in your rituals it may also work the resources marked with dashes'
        case GodId.Dziva:
            return 'raise or lower your prices before anything else this turn'
        case GodId.Elegua:
            return `${power.cattle ?? 0} of this gift from the common stock`
        case GodId.Aja:
            return 'once a round a gift may lie on her card and come back with your revenues'
        default:
            return godDone(godId, power, viewer)
    }
}

function specialistText(id: SpecialistId, power: PowerAtWork, sense: PowerSense, viewer: Viewer) {
    const offered = sense === PowerSense.Offered
    switch (id) {
        case SpecialistId.Builder:
            return offered
                ? `${power.cattle ?? 0} cattle of each craftsman’s cost to your card this turn`
                : `${power.cattle ?? 0} cattle of the cost to ${holderCard(power, viewer)}`
        case SpecialistId.Herd: {
            const cattle = power.cattle ?? 0
            const paid = cattle - (cattle / (SPECIALISTS[id].cost + HERD_GAIN)) * HERD_GAIN
            return offered ? `${paid} cattle paid, ${cattle} to come back with your revenues` : ''
        }
        case SpecialistId.Nomads:
            return offered
                ? 'monuments may stand beside others this turn'
                : 'beside another monument'
        default:
            return ''
    }
}

export function powerNote(
    power: PowerAtWork,
    viewer: Viewer,
    sense: PowerSense = PowerSense.Done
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
                    : godDone(card.godId, power, viewer)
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
    sense: PowerSense = PowerSense.Done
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
