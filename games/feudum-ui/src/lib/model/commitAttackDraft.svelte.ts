import {
    canCoverWithWildTiles,
    CommitAttack,
    commitAttackOffer,
    commitAttackPreview,
    Goods,
    priceOfGoods,
    type CombatStrength,
    type CommitAttackOffer,
    type Good,
    type TileId,
    type MandateAlternativeId,
    type WritId
} from '@tabletop/feudum'
import type { ChipArt } from './boardOffer.js'
import type { FlowPlay } from './cardFlows.js'
import type { TurnContext } from './cardModes.js'
import { DeciderDraft, playUnless } from './deciderDraft.svelte.js'
import { weaponOf, type FightExtras } from './fightTally.js'
import type { TilePayment } from './tileCover.js'
import { weaponLabel, writName } from './writLabels.js'

export type CommitAdd =
    | { readonly kind: 'saltpeter' }
    | {
          readonly kind: 'weapon'
          readonly writId: WritId
          readonly alternative: MandateAlternativeId
      }
    /** R-4.4-H1 */
    | { readonly kind: 'tile'; readonly tileId: TileId; readonly good: Good }
    /** R-4.8.2 */
    | { readonly kind: 'closed'; readonly row: 'saltpeter' | WritId }

export type CommitAttackValues = {
    /** R-4.8.2 */
    adds: readonly CommitAdd[]
}

/** R-4.4-H1 */
interface ShortGood {
    readonly good: Good
    readonly by: CommitAdd
}

export const CommitAttackStageOrder: readonly (keyof CommitAttackValues)[] = ['adds']

/** R-4.8.2 */
export interface CommitChoice {
    readonly label: string
    readonly art: readonly ChipArt[]
    readonly spent: boolean
    /** R-4.4-H1 */
    readonly taken?: boolean
    readonly press?: () => void
}

/** R-4.8.2 */
export interface CommitChoiceRow {
    readonly key: 'saltpeter' | WritId
    readonly choices: readonly CommitChoice[]
    readonly cross: { readonly label: string; readonly press: () => void }
}

export interface CommitPanel {
    /** R-4.8.2 */
    readonly extras: FightExtras
    /** R-4.8.2 */
    readonly strength: CombatStrength
    readonly vp: number
    readonly offered: readonly CommitChoiceRow[]
    readonly rows: readonly CommitChoiceRow[]
    /** R-4.8.2 */
    readonly goodsLeft: ReadonlyMap<Good, number>
    readonly enabled: boolean
}

/** R-4.8.2 */
export class CommitAttackDraft extends DeciderDraft<CommitAttackValues> {
    constructor(contextOf: () => TurnContext | undefined, decisionOf?: () => string | undefined) {
        super(CommitAttackStageOrder, contextOf, decisionOf)
    }

    /** R-4.4-H1 */
    private static shortOf(
        adds: readonly CommitAdd[],
        offer: CommitAttackOffer,
        { state, playerId }: TurnContext
    ): readonly ShortGood[] {
        const { goods } = state.getPlayerState(playerId)
        const turned = adds.flatMap((by) =>
            CommitAttackDraft.turnedIn([by], offer).map((good) => ({ good, by }))
        )
        return turned.filter(
            ({ good }, at) =>
                turned.slice(0, at).filter((other) => other.good === good).length >= goods[good]
        )
    }

    /** R-4.4-H1 */
    private static owedOf(
        adds: readonly CommitAdd[],
        offer: CommitAttackOffer,
        context: TurnContext
    ): readonly ShortGood[] {
        const owed = [...CommitAttackDraft.shortOf(adds, offer, context)]
        for (const add of adds) {
            if (add.kind === 'tile') {
                const at = owed.findIndex(({ good }) => good === add.good)
                owed.splice(at, at < 0 ? 0 : 1)
            }
        }
        return owed
    }

    /** R-4.4-H1 An add taken back gives back the tile that paid for it. */
    private static withoutSpareTiles(
        adds: readonly CommitAdd[],
        offer: CommitAttackOffer,
        context: TurnContext
    ): readonly CommitAdd[] {
        const short = CommitAttackDraft.shortOf(adds, offer, context)
        return adds.filter((add, at) => {
            if (add.kind !== 'tile') {
                return true
            }
            const before = adds
                .slice(0, at)
                .filter((other) => other.kind === 'tile' && other.good === add.good)
            return before.length < short.filter(({ good }) => good === add.good).length
        })
    }

    /** R-4.4-H1 */
    tilePayment: TilePayment | undefined = $derived.by(() => {
        const context = this.contextOf()
        const offer = context && commitAttackOffer(context.state, context.playerId)
        if (!context || !offer) {
            return undefined
        }
        const adds = this.value('adds') ?? []
        const paid = adds.flatMap((add) => (add.kind === 'tile' ? [add] : []))
        const owed = CommitAttackDraft.owedOf(adds, offer, context).map(({ good }) => good)
        const needs = [...paid.map(({ good }) => good), ...owed]
        if (needs.length === 0) {
            return undefined
        }
        const [next] = owed
        return {
            needs,
            cover: paid.map(({ tileId }) => tileId),
            stage: (cover) => {
                const added = cover.find((id) => !paid.some(({ tileId }) => tileId === id))
                this.push(
                    'adds',
                    added && next
                        ? [...adds, { kind: 'tile', tileId: added, good: next }]
                        : adds.filter((add) => add.kind !== 'tile' || cover.includes(add.tileId))
                )
            }
        }
    })

    private input() {
        const adds = this.value('adds') ?? []
        const wildTiles = adds.flatMap((add) =>
            add.kind === 'tile' ? [{ tileId: add.tileId, good: add.good }] : []
        )
        return {
            saltpeter: adds.filter(({ kind }) => kind === 'saltpeter').length,
            weapons: adds.flatMap((add) =>
                add.kind === 'weapon' ? [{ writId: add.writId, alternative: add.alternative }] : []
            ),
            ...(wildTiles.length > 0 ? { wildTiles } : {})
        }
    }

    private preview = $derived.by(() => {
        const context = this.contextOf()
        return context && commitAttackPreview(context.state, context.playerId, this.input())
    })

    play: FlowPlay | undefined = $derived.by(() => {
        const { preview } = this
        if (!preview) {
            return undefined
        }
        const data = this.input()
        return playUnless(preview.refused, (maker) => maker.createPlayerAction(CommitAttack, data))
    })

    private canAdd(
        adds: readonly CommitAdd[],
        offer: CommitAttackOffer,
        { state, playerId }: TurnContext
    ): boolean {
        return canCoverWithWildTiles(
            state,
            playerId,
            priceOfGoods(CommitAttackDraft.turnedIn(adds, offer))
        )
    }

    /** R-4.4.2, R-4.4-H1 */
    private static closed(
        adds: readonly CommitAdd[],
        owed: readonly ShortGood[],
        row: 'saltpeter' | WritId
    ): boolean {
        return adds.some(
            (add) =>
                (add.kind === 'closed' && add.row === row) ||
                (add.kind === 'weapon' && add.writId === row && !owed.some(({ by }) => by === add))
        )
    }

    /** R-4.4-H1 */
    private static goodsArt(
        goods: readonly Good[],
        short: readonly ShortGood[],
        by: CommitAdd | undefined
    ): readonly ChipArt[] {
        const owing = short.filter((one) => one.by === by).map(({ good }) => good)
        return goods.map((good): ChipArt => ({
            kind: 'good',
            good,
            ...(owing.includes(good) ? { short: true } : {})
        }))
    }

    /** R-4.8.2 */
    private saltpeterRow(
        adds: readonly CommitAdd[],
        offer: CommitAttackOffer,
        c: TurnContext
    ): CommitChoiceRow | undefined {
        const count = adds.filter(({ kind }) => kind === 'saltpeter').length
        const payable = count > 0 || this.canAdd([{ kind: 'saltpeter' }], offer, c)
        if (offer.saltpeterMost === 0 || !payable) {
            return undefined
        }
        const another: CommitAdd = { kind: 'saltpeter' }
        const more = [...adds, another]
        const spent = count >= offer.saltpeterMost || !this.canAdd(more, offer, c)
        // R-4.4-H1 One pressed and not paid for, or the next, which no saltpeter is left for.
        const short =
            CommitAttackDraft.owedOf(adds, offer, c).some(({ by }) => by.kind === 'saltpeter') ||
            (!spent && CommitAttackDraft.shortOf(more, offer, c).some(({ by }) => by === another))
        return {
            key: 'saltpeter',
            choices: [
                {
                    label: short ? 'Add saltpeter, short' : 'Add saltpeter',
                    art: [
                        { kind: 'good', good: 'saltpeter', ...(short ? { short } : {}) },
                        { kind: 'bonus', count: 1 }
                    ],
                    spent,
                    ...(spent
                        ? {}
                        : {
                              press: () => {
                                  this.push('adds', more)
                              }
                          })
                }
            ],
            cross: {
                label: 'saltpeter',
                press: () => {
                    const rest = adds.filter(({ kind }) => kind !== 'saltpeter')
                    this.push('adds', [
                        ...CommitAttackDraft.withoutSpareTiles(rest, offer, c),
                        { kind: 'closed', row: 'saltpeter' }
                    ])
                }
            }
        }
    }

    /** R-4.4.2, R-4.4-H1 */
    private weaponRow(
        writId: WritId,
        adds: readonly CommitAdd[],
        offer: CommitAttackOffer,
        context: TurnContext
    ): CommitChoiceRow {
        const taken = adds.find((add) => add.kind === 'weapon' && add.writId === writId)
        const without = CommitAttackDraft.withoutSpareTiles(
            adds.filter((add) => add !== taken),
            offer,
            context
        )
        const choices = offer.weapons
            .filter((weapon) => weapon.writId === writId)
            .map((weapon): CommitChoice => {
                const { alternative, attack, turnedIn } = weapon
                const isTaken = taken?.kind === 'weapon' && taken.alternative === alternative
                const added: CommitAdd = { kind: 'weapon', writId, alternative }
                const after: readonly CommitAdd[] = isTaken ? without : [...adds, added]
                // R-4.8.2 Each weapon is affordable alone; one the other adds hold stands grey.
                const spent =
                    !isTaken && (taken !== undefined || !this.canAdd(after, offer, context))
                const goods = CommitAttackDraft.goodsArt(
                    turnedIn,
                    isTaken
                        ? CommitAttackDraft.owedOf(adds, offer, context)
                        : spent
                          ? []
                          : CommitAttackDraft.shortOf(after, offer, context),
                    isTaken ? taken : added
                )
                const isShort = goods.some((art) => art.kind === 'good' && art.short)
                const label = weaponLabel(writId, alternative)
                return {
                    label: isShort ? `${label}, short` : label,
                    art: [
                        { kind: 'weapon', weapon: weaponOf(writId, alternative) },
                        ...goods,
                        { kind: 'bonus', count: attack }
                    ],
                    spent,
                    ...(isShort ? { taken: isTaken } : {}),
                    ...(spent
                        ? {}
                        : {
                              press: () => {
                                  this.push('adds', after)
                              }
                          })
                }
            })
        return {
            key: writId,
            choices,
            cross: {
                label: writName(writId),
                press: () => {
                    this.push('adds', [...without, { kind: 'closed', row: writId }])
                }
            }
        }
    }

    panel: CommitPanel | undefined = $derived.by(() => {
        const context = this.contextOf()
        const offer = context && commitAttackOffer(context.state, context.playerId)
        const { preview } = this
        if (!context || !offer || !preview) {
            return undefined
        }
        const adds = this.value('adds') ?? []
        const owed = CommitAttackDraft.owedOf(adds, offer, context)
        const held = [...new Set(offer.weapons.map(({ writId }) => writId))]
        const { saltpeter, weapons } = this.input()
        const salt = this.saltpeterRow(adds, offer, context)
        const offered = [
            ...(salt ? [salt] : []),
            ...held.map((writId) => this.weaponRow(writId, adds, offer, context))
        ]
        return {
            extras: { saltpeter, weapons },
            strength: preview.strength,
            vp: preview.vp,
            offered,
            rows: offered.filter(({ key }) => !CommitAttackDraft.closed(adds, owed, key)),
            goodsLeft: CommitAttackDraft.goodsLeft(adds, offer, context),
            enabled: this.play !== undefined
        }
    })

    /** R-4.8.2, R-4.4-H1 A good a tile brings was never the seat's, so no count goes under 0. */
    private static goodsLeft(
        adds: readonly CommitAdd[],
        offer: CommitAttackOffer,
        { state, playerId }: TurnContext
    ): ReadonlyMap<Good, number> {
        const { goods } = state.getPlayerState(playerId)
        const price = priceOfGoods(CommitAttackDraft.turnedIn(adds, offer))
        return new Map(
            Goods.flatMap((good): [Good, number][] => {
                const taken = price[good] ?? 0
                return taken > 0 ? [[good, Math.max(0, goods[good] - taken)]] : []
            })
        )
    }

    /** R-4.8.2 */
    private static turnedIn(adds: readonly CommitAdd[], offer: CommitAttackOffer): Good[] {
        return adds.flatMap((add): readonly Good[] => {
            if (add.kind === 'saltpeter') {
                return ['saltpeter']
            }
            if (add.kind !== 'weapon') {
                return []
            }
            return (
                offer.weapons.find(
                    ({ writId, alternative }) =>
                        writId === add.writId && alternative === add.alternative
                )?.turnedIn ?? []
            )
        })
    }
}
