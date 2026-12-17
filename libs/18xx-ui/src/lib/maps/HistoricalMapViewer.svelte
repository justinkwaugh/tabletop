<script lang="ts">
    import type { RevenueStageColors } from '../colors/revenueStageColors.js'
    import type { MoneyFormat } from '../presentation/money.js'
    import { onMount } from 'svelte'
    import { ScalingWrapper } from '@tabletop/frontend-components'
    import MapScene from './MapScene.svelte'
    import { mapSelectionRect, type BoardArtwork } from './mapDrawing.js'
    import type { HistoricalMap } from './historicalMap.js'
    import type { TileAppearance } from '../tiles/tileAppearance.js'
    import RunTrainBadge from '../trains/RunTrainBadge.svelte'
    import RouteColorMark from '../routes/RouteColorMark.svelte'
    import { EarningsMarkWords } from '../earnings/earningsMark.js'

    let {
        money,
        preview,
        appearance,
        revenueStageColors,
        artwork,
        tileGroups,
        reservationInitials,
        trainName,
        trainColors,
        onclose
    }: {
        money: MoneyFormat
        artwork?: BoardArtwork
        preview: HistoricalMap
        appearance: TileAppearance
        revenueStageColors?: RevenueStageColors
        /** Hexes one tile covers together, outlined as one where a lay covered them. */
        tileGroups?: readonly (readonly string[])[]
        reservationInitials: boolean
        trainName: (definitionId: string) => string
        trainColors: Readonly<Record<string, string>>
        onclose: () => void
    } = $props()
    let dialog: HTMLDialogElement
    let wrapper: ScalingWrapper

    onMount(() => {
        dialog.showModal()
        if (preview.locations.length) {
            const rectangles = preview.locations.map((locationId) =>
                mapSelectionRect(preview.scene, { kind: 'hex', locationId }, 140, 220, artwork)
            )
            const x = Math.min(...rectangles.map((rect) => rect.x))
            const y = Math.min(...rectangles.map((rect) => rect.y))
            const right = Math.max(...rectangles.map((rect) => rect.x + rect.width))
            const bottom = Math.max(...rectangles.map((rect) => rect.y + rect.height))
            wrapper.focusRect({ x, y, width: right - x, height: bottom - y })
        }
        function closeKey(event: KeyboardEvent) {
            if (event.repeat || event.ctrlKey || event.metaKey || event.altKey) return
            if (event.key !== 'Escape' && event.key.toLowerCase() !== 'f') return
            event.preventDefault()
            event.stopImmediatePropagation()
            onclose()
        }
        window.addEventListener('keydown', closeKey, true)
        return () => window.removeEventListener('keydown', closeKey, true)
    })
</script>

<dialog bind:this={dialog} aria-label="Historical map" oncancel={onclose}>
    <header>
        <span
            ><strong>Historical {preview.kind}</strong> · {preview.label}{#if preview.run}{' '}·
                <strong>{money(preview.run.revenue)}</strong
                >{#if preview.run.earningsMark}{' '}{EarningsMarkWords[
                        preview.run.earningsMark
                    ]}{/if}{/if}</span
        >
        {#if preview.run?.trains.length}<ul class="trains" aria-label="Trains run">
                {#each preview.run.trains as train, index (index)}<li>
                        <RouteColorMark color={train.color} /><RunTrainBadge
                            definitionId={train.definitionId}
                            attachedDefinitionIds={train.attachedDefinitionIds}
                            leased={train.leased}
                            name={trainName}
                            colors={trainColors}
                        /><span class="train-revenue">{money(train.revenue)}</span>
                    </li>{/each}
            </ul>{/if}
        <button onclick={onclose}>Close</button>
    </header>
    <div class="map" style:background={artwork?.backgroundColor}>
        <ScalingWrapper
            maxScale={2}
            bind:this={wrapper}
            renderAtViewScale
            justify="center"
            controls="bottom-left"
            overpan="both"
        >
            <MapScene
                {artwork}
                scene={preview.scene}
                tokens={preview.tokens}
                reservations={preview.reservations}
                {reservationInitials}
                stationAppearances={preview.stationAppearances}
                routes={preview.routes}
                outlinedLocationIds={preview.outlinedLocationIds}
                maskUnavailableLocations={preview.kind === 'run'}
                highlightedLocationIds={preview.locations}
                tileGroups={preview.kind === 'track lay' ? tileGroups : undefined}
                {appearance}
                {revenueStageColors}
                hexDiameter={140}
            />
        </ScalingWrapper>
    </div>
</dialog>

<style>
    dialog {
        position: fixed;
        inset: 0;
        width: 90vw;
        height: 90dvh;
        max-width: none;
        max-height: none;
        margin: auto;
        padding: 0;
        border: 0;
        border-radius: 8px;
        overflow: hidden;
        box-shadow: 0 16px 64px var(--rail-shadow, #20180f66);
        background: var(--rail-surface-raised, #eee8dc);
        color: var(--rail-text, #493b2b);
    }
    dialog[open] {
        display: flex;
        flex-direction: column;
    }
    dialog::backdrop {
        background: var(--rail-backdrop, #00000099);
    }
    header {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        gap: 6px 12px;
        padding: 10px 16px;
        background: var(--rail-solid, #493b2b);
        color: #fff8e9;
        font-size: 14px;
    }
    .trains {
        display: flex;
        flex-wrap: wrap;
        gap: 4px 12px;
        margin: 0;
        padding: 0;
        list-style: none;
    }
    .trains li {
        display: inline-flex;
        align-items: center;
        gap: 4px;
        white-space: nowrap;
    }
    .train-revenue {
        font-variant-numeric: tabular-nums;
    }
    button {
        flex-shrink: 0;
        margin-left: auto;
        padding: 5px 12px;
        border: 0;
        border-radius: 4px;
        background: var(--rail-hover, #fff8e91f);
        color: inherit;
        font: inherit;
        cursor: pointer;
    }
    button:hover {
        background: var(--rail-hover, #fff8e933);
    }
    .map {
        flex: 1;
        min-height: 0;
    }
    @media (max-width: 760px), (max-height: 560px) {
        dialog {
            width: 100vw;
            height: 100dvh;
            border-radius: 0;
        }
    }
</style>
