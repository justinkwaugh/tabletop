<script lang="ts">
    import type { Attachment } from 'svelte/attachments'
    import type { MouseEventHandler } from 'svelte/elements'
    import ScrollPoint from '$lib/components/table/ScrollPoint.svelte'
    import type { SeatPaint } from '$lib/model/seatPaint.js'
    import type { WritsPress } from '$lib/model/offTurnDiscardDraft.svelte.js'
    import type { SeatPanelView } from '$lib/model/seatPanel.js'
    import { pawnsNoteOf, seatLinesOf } from '$lib/model/seatLines.js'
    import SeatBand from './SeatBand.svelte'
    import SeatCards from './SeatCards.svelte'
    import SeatHoldings from './SeatHoldings.svelte'
    import SeatName from './SeatName.svelte'
    import SeatRow from './SeatRow.svelte'
    import { PhoneLayout } from '$lib/model/phoneLayout.svelte.js'
    import SeatSupply from './SeatSupply.svelte'

    let {
        view,
        paint,
        reading = false,
        ribbonLabel,
        onRibbon,
        pouchMotion,
        writsPress,
        onWrits
    }: {
        view: SeatPanelView
        paint: SeatPaint
        reading?: boolean
        ribbonLabel?: string
        onRibbon?: MouseEventHandler<HTMLButtonElement>
        /** R-3.1-H1 */
        pouchMotion?: Attachment<HTMLElement>
        writsPress?: WritsPress
        onWrits?: MouseEventHandler<HTMLButtonElement>
    } = $props()

    const ReadingScale = 1.75
    const BaseFont = 13
    const BandWidth = { wide: 40, slim: 32 }

    let scale = $derived(reading ? ReadingScale : 1)
    const layout = new PhoneLayout()
    let lines = $derived(seatLinesOf(view))
    let slim = $derived(layout.upright && !reading)
    const uid = $props.id()
    const handId = `${uid}-hand`
</script>

<article
    class="roll relative text-left"
    class:reading
    class:slim
    style:font-size="{BaseFont * scale}px"
    style:--seat={paint.fill}
    style:--on-seat={paint.ink}
    style:--band="{(slim ? BandWidth.slim : BandWidth.wide) * scale}px"
    data-seat-panel={view.playerId}
>
    <div class="roller" aria-hidden="true"></div>
    <button
        type="button"
        class="ribbon flex w-full items-center gap-[0.45em]"
        class:deciding={view.ribbon.deciding}
        aria-label={ribbonLabel}
        aria-describedby={view.cards.handCount === undefined ? undefined : handId}
        data-open-seat-of={view.playerId}
        data-deciding={view.ribbon.deciding ? '' : undefined}
        onclick={onRibbon}
    >
        <SeatName ribbon={view.ribbon} {scale} />
        <SeatBand
            id={handId}
            ribbon={view.ribbon}
            handCount={view.cards.handCount}
            {paint}
            {slim}
            {scale}
        />
    </button>
    <div class="sheet bg-feudum-parchment text-feudum-ink">
        <div class="body flex flex-col gap-[0.25em]" title={pawnsNoteOf(view)}>
            <SeatCards items={lines.cards} {paint} {scale} still={slim} />
            {#if view.other}
                <SeatRow
                    items={lines.row}
                    {paint}
                    phone={layout.phone}
                    {scale}
                    {pouchMotion}
                    {writsPress}
                    {onWrits}
                />
            {:else}
                <SeatSupply items={lines.supply} {scale} still={slim} />
                <SeatHoldings
                    items={lines.holdings}
                    holder={view.playerId}
                    {paint}
                    {scale}
                    still={slim}
                    {pouchMotion}
                />
            {/if}
        </div>
        {#if reading}
            <ScrollPoint atEnd />
        {/if}
    </div>
</article>

<style>
    .roll {
        --roller: 0.7em;
        --ribbon-pad: 0.6em;
        padding-left: 0.5em;
        font-family: var(--feudum-font-text);
        line-height: 1.2;
    }

    .roller {
        height: var(--roller);
        margin-left: -0.5em;
        border-radius: 0.45em;
        background: linear-gradient(var(--feudum-wood-piece), var(--feudum-wood-dark));
    }

    .sheet {
        margin-right: var(--band);
        clip-path: polygon(
            0 0,
            100% 0,
            100% calc(100% - 0.5em),
            85% 100%,
            70% calc(100% - 0.5em),
            55% 100%,
            40% calc(100% - 0.5em),
            25% 100%,
            10% calc(100% - 0.5em),
            0 100%
        );
    }

    .ribbon {
        height: 2em;
        padding: 0 calc(var(--band) + var(--ribbon-pad)) 0 var(--ribbon-pad);
        background-color: var(--seat);
        color: var(--on-seat);
        cursor: pointer;
    }

    .ribbon.deciding {
        box-shadow:
            inset 0 0.16em var(--feudum-accent),
            inset 0.16em 0 var(--feudum-accent),
            inset 0 -0.16em var(--feudum-accent);
    }

    .ribbon.deciding :global([data-seat-band]) {
        box-shadow:
            inset 0 0.16em var(--feudum-accent),
            inset -0.16em 0 var(--feudum-accent),
            inset 0.16em 0 var(--feudum-accent);
    }

    .slim .ribbon::before {
        content: '';
        position: absolute;
        z-index: 1;
        inset: 0;
    }

    .slim .sheet {
        position: relative;
        z-index: 2;
        pointer-events: none;
    }

    .reading {
        display: flex;
        max-height: var(--seat-room, none);
        flex-direction: column;
    }

    .reading .roller,
    .reading .ribbon {
        flex-shrink: 0;
    }

    .reading .sheet {
        overflow-y: auto;
        overscroll-behavior: contain;
    }

    .body {
        min-height: 5.8em;
        padding: 0.4em 0.4em 0.7em 0.5em;
    }
</style>
