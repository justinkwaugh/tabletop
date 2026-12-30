import type { BoundingBox } from '@tabletop/common'
import type { RegionId, SpaceId } from '@tabletop/feudum'
import {
    NoBoardOffer,
    roleOf,
    type BoardChip,
    type BoardOffer,
    type BoardRole,
    type BoardTarget,
    type BoardTargetOffer
} from './boardOffer.js'
import { sized, tabSizeOf, WayPictureSizes, type ChipSize, type ChipSizes } from './chipSize.js'
import { previewMarks } from './ownChips.js'
import { StackPitch } from '$lib/utils/boardGeometry.js'
import { dashedLook, farLook, pickLook, smallLook, wayLook, type PickLook } from './pickLook.js'
import type { HaulPlacer } from '$lib/animators/haulPlacer.svelte.js'
import { LitRouteLooks } from './routeLooks.js'
import type { SeatPaint } from './seatPaint.js'
import type { Pressed } from './tableLayers.svelte.js'
import type { UndoPreview } from './undoPreview.js'

export interface BoardChrome {
    readonly offer: BoardOffer
    readonly bright: ReadonlySet<BoardTarget>
    readonly press?: (target: BoardTarget) => void
    readonly ink?: string
    readonly refuse?: (target: BoardTarget) => void
    readonly refused?: BoardTarget
    readonly decline?: (target: BoardTarget) => void
    readonly openStack?: (region: RegionId, pressed?: Pressed) => void
    readonly openSite?: (spaceId: SpaceId, pressed?: Pressed) => void
    readonly markerPaint?: SeatPaint
    /** R-4.8.2 */
    readonly paintOf?: (playerId: string) => SeatPaint
    readonly undoes?: UndoPreview
    readonly runs?: BoardTarget
    readonly crossSize?: ChipSize
    readonly guildCrossSize?: ChipSize
    readonly lensOfFinger?: number
    readonly guildFinger?: number
    readonly pressBoxes?: readonly BoundingBox[]
    readonly popupOver?: BoardTarget
    readonly haulTabs?: HaulPlacer
}

export const PlainChrome: BoardChrome = { offer: NoBoardOffer, bright: new Set() }

export const VeilFill = 'var(--feudum-veil)'

export function dimmed(role: BoardRole): boolean {
    return role === 'dimmed'
}

function leftDark(role: BoardRole): boolean {
    return dimmed(role) || role === 'leaving'
}

export function dimmedWithRest({ offer }: BoardChrome): boolean {
    return offer.dimsRest
}

/** R-4.3.4 */
export function dimmedUnlessAny({ offer }: BoardChrome, targets: readonly BoardTarget[]): boolean {
    return targets.every((target) => leftDark(roleOf(offer, target)))
}

export function isPickable(role: BoardRole): boolean {
    return role === 'lit' || role === 'picked' || role === 'leaving' || role === 'open'
}

export function sizedOffer(
    offer: BoardOffer,
    sizes: ChipSizes,
    onGuilds: ChipSizes = sizes
): BoardOffer {
    const { pressed } = sizes
    const onPhone = pressed.across !== undefined
    const wordless = onPhone && wordsCrowd(offer)
    const previews = offer.previews?.map((preview) => ({ ...preview, size: pressed }))
    return {
        ...offer,
        targets: new Map(
            [...offer.targets].map(([target, named]): [BoardTarget, BoardTargetOffer] => {
                if (!named.chip) {
                    return [target, named]
                }
                const chip = wordless ? pictured(named.chip) : named.chip
                const onGuild = target.startsWith('guild:') || target.startsWith('reeve:')
                const size = sizeFor(chip, named.role, onGuild ? onGuilds : sizes)
                const { owed } = named
                return [
                    target,
                    {
                        ...named,
                        ...(owed ? { owed: sized(owed, sizes.costTab) } : {}),
                        chip: sized(chip, target.startsWith('stack:') ? besideStacks(size) : size)
                    }
                ]
            })
        ),
        ...(offer.reachRoutes
            ? { wayPictureSize: WayPictureSizes[onPhone ? 'phone' : 'desk'] }
            : {}),
        ...(previews ? { previews, marks: previewMarks(previews) } : {})
    }
}

const StackChipGap = 3

function besideStacks(size: ChipSize): ChipSize {
    return { ...size, widest: StackPitch - StackChipGap * size.unit }
}

export function isFightTab({ kind, tone }: Pick<BoardChip, 'kind' | 'tone'>): boolean {
    return kind === 'threat' && tone === 'tab'
}

function sizeFor(chip: BoardChip, role: BoardRole, sizes: ChipSizes): ChipSize {
    if (chip.tone === 'cost-tab') {
        return sizes.costTab
    }
    if (chip.haul) {
        return sizes.haul[chip.haul]
    }
    if (isFightTab(chip)) {
        return tabSizeOf(sizes.pressed)
    }
    return isPickable(role) ? sizes.pressed : sizes.told
}

const MostWorded = 3

function wordsCrowd({ targets }: BoardOffer): boolean {
    const worded = [...targets].filter(
        ([target, { chip }]) =>
            !target.startsWith('pilfer:') && chip?.art?.some(({ kind }) => kind === 'word')
    )
    return worded.length > MostWorded
}

function pictured(chip: BoardChip): BoardChip {
    const art = chip.art?.filter(({ kind }) => kind !== 'word')
    return art && art.length > 0 ? { ...chip, art } : chip
}

/** R-4.2.4 */
export function isRefusable({ offer, refuse }: BoardChrome, target: BoardTarget): boolean {
    return refuse !== undefined && offer.targets.get(target)?.role === 'dimmed'
}

export function pickLookOf(chrome: BoardChrome, target: BoardTarget): PickLook | undefined {
    const role = roleOf(chrome.offer, target)
    const [way] = chrome.offer.targets.get(target)?.ways ?? []
    const ink = watchedInk(chrome, target) ?? chrome.ink
    const own = pickLook(role, {
        ...(ink ? { ink } : {}),
        refused: chrome.refused === target && isRefusable(chrome, target)
    })
    const look = own && way && role === 'lit' ? wayLook(own, LitRouteLooks[way].ink) : own
    if (look && role === 'lit' && farOf(chrome.offer, target)) {
        return farLook(look)
    }
    if (look && target.startsWith('pilfer:')) {
        return smallLook(look)
    }
    return look && chrome.offer.targets.get(target)?.dashed ? dashedLook(look) : look
}

function watchedInk({ offer, paintOf }: BoardChrome, target: BoardTarget): string | undefined {
    if (roleOf(offer, target) !== 'being-decided') {
        return undefined
    }
    const seatId = offer.targets.get(target)?.seatId ?? offer.deciderId
    return seatId === undefined ? undefined : paintOf?.(seatId).fill
}

/** R-3.7.1 */
export function farOf(offer: BoardOffer, target: BoardTarget): number | undefined {
    const reach = offer.targets.get(target)?.reach
    return reach !== undefined && reach > 1 ? reach : undefined
}

/** R-4.10-H3 A pawn sent home dims in its ring. */
export function pieceDimmed(look: PickLook | undefined, role: BoardRole): boolean {
    return leftDark(role) && !look?.refused
}

export function isBright(chrome: BoardChrome, target: BoardTarget): boolean {
    return chrome.bright.has(target) && roleOf(chrome.offer, target) !== 'dimmed'
}
