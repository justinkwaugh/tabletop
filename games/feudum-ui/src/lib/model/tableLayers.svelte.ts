import type {
    ActionCardKind,
    BeadValue,
    GuildId,
    LandscapeKind,
    RegionId,
    SpaceId,
    TileEpoch,
    WritId
} from '@tabletop/feudum'
import { SvelteMap } from 'svelte/reactivity'
import { isChord } from '$lib/utils/chord.js'
import type { PickFrame } from './pickFrame.js'
import type { EpochTiles } from './boardView.js'
import type { SeatPaint } from './seatPaint.js'
import type { SpaceGlass } from './spaceGlass.js'

/** R-4.4.4 Its owner's props, so a back stays a back. */
export type PieceFace =
    | {
          readonly kind: 'card'
          readonly faceShown: boolean
          /** docs/hidden-information.md: a back of a seat's hand has no kind. */
          readonly card?: ActionCardKind
          readonly paint: SeatPaint
          readonly number?: number
      }
    | {
          readonly kind: 'writ'
          readonly faceShown: boolean
          readonly writId?: WritId
          readonly sealed?: boolean
          /** R-6.2 Whose rule a charter counts, where it isn't the viewer's own. */
          readonly holder?: string
      }
    | {
          readonly kind: 'tile'
          readonly faceShown: boolean
          readonly epoch: TileEpoch
          readonly landscape?: LandscapeKind
          readonly region?: RegionId
      }
    | { readonly kind: 'bead'; readonly faceShown: boolean; readonly beadValue?: BeadValue }

export interface SpaceFace {
    readonly kind: 'space'
    readonly spaceId: SpaceId
    readonly glass: SpaceGlass
    readonly place: string
    readonly words: string
}

/** docs/hidden-information.md: its tiles' epochs, and no tile. */
export interface StackFace {
    readonly kind: 'stack'
    readonly region: RegionId
    readonly epochs: readonly EpochTiles[]
}

export type EnlargedFace = PieceFace | SpaceFace | StackFace

export interface ReadPiece {
    readonly key: string
    /** From its owner's present props, so a back stays a back. */
    readonly face: () => EnlargedFace
    readonly place?: () => Element | undefined
}

export type Pressed = HTMLElement | SVGElement
export type FocusTaker = () => Pressed | undefined

export interface ReadPart {
    readonly set: object | undefined
    readonly pieces: () => readonly ReadPiece[]
    readonly stands: () => Element | undefined
    readonly putBack?: (key: string) => FocusTaker | undefined
}

export const OwnHandSet = {}
export const OfferedWritsSet = {}
export const TheirWritsSet = {}

interface Reading extends ReadPiece {
    readonly owner: object
    readonly opening: Opening
    readonly viewer: string | undefined
    readonly taken: EnlargedFace
}

export interface Opening extends Pick<ReadPiece, 'place'> {
    readonly pressed?: Pressed
}

interface GoingHome extends Pick<ReadPiece, 'place'> {
    readonly viewer: string | undefined
    readonly focus: FocusTaker
}

export interface ReadNow {
    readonly opening: Opening
    readonly face: EnlargedFace
    readonly at: number
    readonly of: number
}

/** No draft, so it works in History View. */
export class TableLayers {
    private reading: Reading | undefined = $state.raw(undefined)
    private readonly parts = new SvelteMap<object, ReadPart>()
    private home: GoingHome | undefined

    openSeatId: string | undefined = $state(undefined)
    private readonly pickKey = $derived.by(() => this.pickFrame()?.key)
    guildRead: GuildId | undefined = $state(undefined)

    heldOpenOf: string | undefined = $derived.by(() => {
        void this.pickKey
        return undefined
    })

    constructor(
        private readonly pickFrame: () => PickFrame | undefined = () => undefined,
        /** docs/hidden-information.md: whose eyes the table is drawn for. */
        private readonly viewer: () => string | undefined = () => undefined
    ) {}

    private readonly readSet: readonly (ReadPiece & { readonly owner: object })[] = $derived.by(
        () => {
            const reading = this.reading
            const set = reading && this.parts.get(reading.owner)?.set
            if (!set) {
                return reading ? [reading] : []
            }
            return [...this.parts]
                .filter(([, part]) => part.set === set)
                .toSorted(([, one], [, other]) => TableLayers.byPlace(one, other))
                .flatMap(([owner, { pieces }]) => pieces().map((piece) => ({ ...piece, owner })))
        }
    )

    readonly read: ReadNow | undefined = $derived.by(() => {
        const reading = this.reading
        if (!reading || reading.viewer !== this.viewer()) {
            return undefined
        }
        const at = this.placeInSet(reading)
        if (at < 0) {
            return undefined
        }
        const face = this.readSet[at].face()
        const emptied = face.kind === 'stack' && face.epochs.length === 0
        return emptied ? undefined : { opening: reading.opening, face, at, of: this.readSet.length }
    })

    readonly enlarged: EnlargedFace | undefined = $derived(this.read?.face)

    /** It asks nothing of an owner that is about to leave the table. */
    readonly takenUp: EnlargedFace | undefined = $derived.by(() =>
        this.reading?.viewer === this.viewer() ? this.reading?.taken : undefined
    )

    /** The parts of a set come and go apart from each other, so their order is the page's. */
    private static byPlace(this: void, a: ReadPart, b: ReadPart): number {
        const [first, second] = [a.stands(), b.stands()]
        return first && second && first !== second
            ? first.compareDocumentPosition(second) & Node.DOCUMENT_POSITION_FOLLOWING
                ? -1
                : 1
            : 0
    }

    private placeInSet({ owner, key }: Reading): number {
        return this.readSet.findIndex((piece) => piece.owner === owner && piece.key === key)
    }

    lay(owner: object, part: ReadPart): () => void {
        this.parts.set(owner, part)
        return () => {
            this.parts.delete(owner)
            this.ownerGone(owner)
        }
    }

    enlarge(
        owner: object,
        face: () => EnlargedFace,
        {
            key = '',
            place,
            among,
            pressed
        }: Pick<Partial<ReadPiece>, 'key'> & Opening & { readonly among?: object } = {}
    ): void {
        this.putGuildBack()
        const layer = [...this.parts].find(
            ([, { set, pieces }]) =>
                among !== undefined &&
                set === among &&
                key !== '' &&
                pieces().some((piece) => piece.key === key)
        )
        this.take({
            owner: layer?.[0] ?? owner,
            key,
            face,
            ...(place ? { place } : {}),
            opening: { ...(place ? { place } : {}), ...(pressed ? { pressed } : {}) },
            viewer: this.viewer()
        })
    }

    readPlace(face: () => EnlargedFace, pressed?: Pressed): void {
        this.enlarge({}, face, pressed && { pressed, place: () => pressed })
    }

    private take(reading: Omit<Reading, 'taken'>): void {
        this.home = undefined
        this.reading = { ...reading, taken: reading.face() }
    }

    step(by: 1 | -1): void {
        const reading = this.reading
        if (!reading || !this.read) {
            return
        }
        const { at, of } = this.read
        const { opening, viewer } = reading
        this.take({ ...this.readSet[(at + by + of) % of], opening, viewer })
    }

    closeEnlarged(): void {
        const reading = this.reading
        if (reading && this.read) {
            const { key, owner, opening, place, viewer } = reading
            const lens = this.parts.get(owner)?.putBack?.(key)
            this.home = {
                ...(place ? { place } : {}),
                viewer,
                focus: lens ?? (() => opening.pressed)
            }
        }
        this.reading = undefined
    }

    /** A piece that left its set is not read again as it comes back. */
    forget(opening: object): void {
        if (this.reading?.opening === opening) {
            this.reading = undefined
        }
    }

    ownerGone(owner: object): void {
        if (this.reading?.owner === owner) {
            this.reading = undefined
        }
    }

    get goesHome(): Pick<GoingHome, 'place' | 'focus'> | undefined {
        return this.home?.viewer === this.viewer() ? this.home : undefined
    }

    toggleHeld(playerId: string): void {
        this.heldOpenOf = this.heldOpenOf === playerId ? undefined : playerId
    }

    closeHeld(): void {
        this.heldOpenOf = undefined
    }

    openSeat(playerId: string): void {
        this.openSeatId = playerId
    }

    readGuild(guild: GuildId): void {
        this.closeEnlarged()
        this.guildRead = guild
    }

    putGuildBack(): void {
        this.guildRead = undefined
    }

    closeSeat(): void {
        this.openSeatId = undefined
    }

    get covering(): boolean {
        return this.read !== undefined || this.openSeatId !== undefined
    }

    /**
     * The app hears the arrows whatever is held with them, so held they are taken too, and do
     * nothing.
     */
    key(event: KeyboardEvent): boolean {
        const { key, target } = event
        if (key === 'Escape') {
            return this.escape()
        }
        if (!this.read) {
            return false
        }
        if (isChord(event)) {
            return key.startsWith('Arrow')
        }
        const onLayer =
            target instanceof Element && target.closest('[data-table-layer="enlarged"]') !== null
        if (key === 'Enter' || key === ' ') {
            if (!onLayer) {
                this.closeEnlarged()
            }
            return !onLayer
        }
        if (key === 'ArrowUp' || key === 'ArrowDown') {
            // The layer scrolls its piece's rules by them.
            return !onLayer
        }
        if (key === 'ArrowLeft') {
            this.step(-1)
        } else if (key === 'ArrowRight') {
            this.step(1)
        } else {
            return false
        }
        return true
    }

    escape(): boolean {
        if (this.read) {
            this.closeEnlarged()
            return true
        }
        if (this.covering) {
            this.closeSeat()
            return true
        }
        if (this.guildRead) {
            this.putGuildBack()
            return true
        }
        if (this.heldOpenOf !== undefined) {
            this.closeHeld()
            return true
        }
        return false
    }
}
