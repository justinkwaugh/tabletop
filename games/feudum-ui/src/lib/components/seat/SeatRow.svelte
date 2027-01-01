<script lang="ts">
    import type { MouseEventHandler } from 'svelte/elements'
    import { spaced } from '@tabletop/feudum'
    import type { Attachment } from 'svelte/attachments'
    import GoodToken from '$lib/components/pieces/GoodToken.svelte'
    import LockMark from '$lib/components/pieces/LockMark.svelte'
    import SealFace from '$lib/components/pieces/SealFace.svelte'
    import SeatToken from '$lib/components/pieces/SeatToken.svelte'
    import ShillingToken from '$lib/components/pieces/ShillingToken.svelte'
    import TileFace from '$lib/components/pieces/TileFace.svelte'
    import VesselToken from '$lib/components/pieces/VesselToken.svelte'
    import WritFace from '$lib/components/pieces/WritFace.svelte'
    import { sealFaceShown } from '$lib/model/perspective.js'
    import type { SeatPaint } from '$lib/model/seatPaint.js'
    import type { SeatRowItem } from '$lib/model/seatLines.js'
    import type { WritsPress } from '$lib/model/offTurnDiscardDraft.svelte.js'
    import { writName } from '$lib/model/writLabels.js'

    /**
     * R-4.4-H5 On a shared screen its writs are a press. R-4.4.4 They are a back and a count;
     * R-3.1-H1 its pouch stays sealed.
     */
    let {
        items,
        paint,
        phone,
        scale = 1,
        pouchMotion,
        writsPress,
        onWrits
    }: {
        items: readonly SeatRowItem[]
        paint: SeatPaint
        phone: boolean
        scale?: number
        /** R-3.1-H1 */
        pouchMotion?: Attachment<HTMLElement>
        writsPress?: WritsPress
        onWrits?: MouseEventHandler<HTMLButtonElement>
    } = $props()

    const Piece = { desk: 20, phone: 16 }
    const NumberSize = { desk: 15, phone: 13 }
    let piece = $derived((phone ? Piece.phone : Piece.desk) * scale)
    let number = $derived((phone ? NumberSize.phone : NumberSize.desk) * scale)
</script>

<div
    class="row"
    class:phone
    style:font-size="{number}px"
    data-seat-line="row"
    data-seat-section="supply"
>
    {#each items as entry, index (index)}
        {#if entry.item === 'good'}
            <span
                class="cell"
                class:dim={entry.count === 0}
                title="{entry.count} {entry.good}"
                data-supply-good={entry.good}
            >
                <GoodToken good={entry.good} size={piece} />
                <b>{entry.count}</b>
            </span>
        {:else if entry.item === 'shillings'}
            <span
                class="cell"
                class:dim={entry.count === 0}
                title="{entry.count} shillings"
                data-supply-shillings={entry.count}
            >
                <ShillingToken value={1} size={piece} />
                <b>{entry.count}</b>
            </span>
        {:else if entry.item === 'markers'}
            <span
                class="cell"
                class:dim={entry.count === 0}
                title="{entry.count} influence markers in supply"
                data-supply-markers={entry.count}
            >
                <SeatToken kind="marker" {paint} size={piece} />
                <b>{entry.count}</b>
            </span>
        {:else if entry.item === 'discs'}
            <span
                class="cell"
                class:dim={entry.free === 0}
                title="{entry.free} free discs"
                data-supply-discs={entry.free}
            >
                <SeatToken kind="disc" {paint} size={piece} />
                <b>{entry.free}</b>
            </span>
        {:else if entry.item === 'tile'}
            {@const tile = entry.tile}
            <span class="cell" title="{spaced(tile.landscape)} tile" data-supply-tile={tile.tileId}>
                <TileFace
                    faceShown={true}
                    epoch={tile.epoch}
                    landscape={tile.landscape}
                    region={tile.region}
                    size={piece * 1.15}
                />
            </span>
        {:else if entry.item === 'vessel'}
            <span
                class="cell"
                title="{entry.count} {spaced(entry.vessel)}"
                data-supply-vessel={entry.vessel}
            >
                <VesselToken vessel={entry.vessel} size={piece * 1.3} />
                <b>{entry.count}</b>
            </span>
        {:else if entry.item === 'writs'}
            {@const { writs, count } = entry}
            <!-- R-5.1 In Host View the writs have faces, each drawn in place of the back. -->
            {#each writs.faces as writId (writId)}
                <span
                    class="cell"
                    title={writName(writId)}
                    data-seat-section="writs"
                    data-writ-face={writId}
                >
                    <WritFace faceShown={true} {writId} width={piece * 0.8} />
                </span>
            {/each}
            {#if writs.faces.length === 0 && writsPress}
                <button
                    type="button"
                    class="cell writs-press"
                    class:open={writsPress.open}
                    aria-label="{writsPress.label}: {count}"
                    aria-pressed={writsPress.open}
                    data-seat-section="writs"
                    data-writ-count={count}
                    data-writs-press
                    onclick={onWrits}
                >
                    <span class="flex" data-writ-back="open">
                        <WritFace faceShown={false} width={piece * 0.8} />
                    </span>
                    <b>{count}</b>
                </button>
            {:else if writs.faces.length === 0}
                <span
                    class="cell"
                    class:dim={count === 0}
                    title={writs.deckNote ?? `${count} ${count === 1 ? 'writ' : 'writs'}`}
                    data-seat-section="writs"
                    data-writ-count={count}
                    data-deck-note={writs.deckNote}
                >
                    {#if writs.sealedBacks > 0 && writs.backs === 0}
                        <span class="flex" data-writ-back="sealed">
                            <WritFace faceShown={false} sealed={true} width={piece * 0.8} />
                        </span>
                    {:else}
                        <span class="flex" data-writ-back={count > 0 ? 'open' : undefined}>
                            <WritFace faceShown={false} width={piece * 0.8} />
                        </span>
                    {/if}
                    <b>{count}</b>
                </span>
            {/if}
            {#if writs.sealedBacks > 0 && writs.backs > 0}
                <span
                    class="cell"
                    title="{writs.sealedBacks} sealed"
                    data-writ-back="sealed"
                    data-writ-sealed-count={writs.sealedBacks}
                >
                    <WritFace faceShown={false} sealed={true} width={piece * 0.8} />
                    <b>{writs.sealedBacks}</b>
                </span>
            {/if}
            {#each writs.sealedFaces as writId (writId)}
                <span class="cell" title="{writName(writId)}, sealed" data-writ-face={writId}>
                    <WritFace faceShown={true} {writId} sealed={true} width={piece * 0.8} />
                </span>
            {/each}
        {:else if entry.item === 'seals'}
            <span class="cell" title="{entry.count} king's seals" data-seals={entry.count}>
                <SealFace faceShown={sealFaceShown(false)} size={piece} />
                <b>{entry.count}</b>
            </span>
        {:else if entry.item === 'bead'}
            <span class="cell" title="bead +{entry.value}" data-supply-bead={entry.value}>
                <SealFace faceShown={sealFaceShown(true)} beadValue={entry.value} size={piece} />
            </span>
        {:else}
            {@const pouch = entry.pouch}
            <!-- R-3.1-H1 At the reveal the state-change animator turns this over. -->
            <span class="cell" {@attach pouchMotion}>
                {#if pouch.status === 'sealed'}
                    <span
                        class="sealed flex"
                        title="pouch: sealed"
                        data-seat-section="pouch"
                        data-pouch="sealed"
                    >
                        <LockMark size={piece * 0.8} label="sealed" />
                    </span>
                {:else}
                    <span
                        class="flex"
                        class:dim={pouch.status === 'finalised' && pouch.spent}
                        title="pouch: {pouch.good}"
                        data-seat-section="pouch"
                        data-pouch={pouch.status}
                        data-pouch-good={pouch.good}
                    >
                        <GoodToken good={pouch.good} size={piece} />
                    </span>
                {/if}
            </span>
        {/if}
    {/each}
</div>

<style>
    .row {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        gap: 4px 10px;
        padding: 2px 0;
    }

    .row.phone {
        gap: 3px 7px;
    }

    .cell {
        display: flex;
        align-items: center;
        gap: 2px;
        line-height: 0;
    }

    b {
        color: var(--feudum-primary);
        font-family: Georgia, serif;
        font-weight: 700;
        line-height: 1;
    }

    .dim {
        opacity: 0.4;
    }

    .writs-press {
        position: relative;
        padding: 0;
        border: 0;
        border-radius: 3px;
        background: none;
        font: inherit;
        pointer-events: auto;
    }

    .writs-press::after {
        content: '';
        position: absolute;
        inset: 50% auto auto 50%;
        width: max(100%, 28px);
        height: 28px;
        translate: -50% -50%;
    }

    .phone .writs-press::after {
        width: 44px;
        height: 44px;
    }

    .writs-press.open {
        outline: 2px solid var(--feudum-accent);
        outline-offset: 2px;
    }

    .sealed {
        color: var(--feudum-text-muted);
    }
</style>
