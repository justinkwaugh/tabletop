<script lang="ts">
    import type { Color } from '@tabletop/common'
    import { GuildById, type GuildId, type HydratedFeudumGameState } from '@tabletop/feudum'
    import DimVeil from '$lib/components/map/DimVeil.svelte'
    import PickChrome from '$lib/components/map/PickChrome.svelte'
    import { getTableLayers, setTableLayers } from '$lib/components/table/tableLayersContext.js'
    import { PlainChrome, dimmed, isPickable, type BoardChrome } from '$lib/model/boardChrome.js'
    import { guildTarget, reeveTarget, roleOf } from '$lib/model/boardOffer.js'
    import { PlainSizes } from '$lib/model/chipSize.js'
    import { ReeveRing, reeveSpotAt, reeveSpotsOf } from '$lib/model/reeveChip.js'
    import type { SeatPaint } from '$lib/model/seatPaint.js'
    import {
        GuildAreaHeight,
        GuildAreaWidth,
        GuildAreas,
        GuildLens,
        guildLensAt,
        guildPressAt
    } from '$lib/utils/boardGeometry.js'
    import { rectD } from '$lib/utils/veilShapes.js'
    import GuildArea from './GuildArea.svelte'
    import WaitingMarkers from './WaitingMarkers.svelte'

    /** R-1.2.3 */
    let {
        guild,
        state,
        paintOf,
        colourPaintOf,
        nameOf,
        waiting,
        chrome = PlainChrome
    }: {
        guild: GuildId
        state: HydratedFeudumGameState
        paintOf: (playerId: string) => SeatPaint
        colourPaintOf: (colour: Color) => SeatPaint
        nameOf: (playerId: string) => string
        waiting: boolean
        chrome?: BoardChrome
    } = $props()

    const layers = getTableLayers()
    setTableLayers(undefined)

    let target = $derived(guildTarget(guild))
    let at = $derived(GuildAreas[guild])
    let name = $derived(GuildById[guild].name)
    let role = $derived(roleOf(chrome.offer, target))
    let pickable = $derived(isPickable(role))
    /** R-4.7 */
    let spots = $derived(reeveSpotsOf(chrome.offer, guild))
    /** R-4.7 */
    let bright = $derived(spots.some((space) => !dimmed(roleOf(chrome.offer, reeveTarget(space)))))
    /** R-4.7 Nothing pressable sits under the spot, its chip or its cross. */
    let asking = $derived(
        spots.some((space) => isPickable(roleOf(chrome.offer, reeveTarget(space))))
    )
    let drawn = $derived(
        spots.filter((space) => !chrome.offer.targets.get(reeveTarget(space))?.grown)
    )
    let lensed = $derived(pickable && !asking)
    let reach = $derived(guildPressAt(guild, chrome.guildFinger))
    let read = $derived(layers?.guildRead === guild)
    let reads = $derived(layers !== undefined && !pickable && !asking)
    let lens = $derived(
        guildLensAt(
            guild,
            2 * (chrome.guildCrossSize ?? PlainSizes.pressed).press,
            chrome.lensOfFinger
        )
    )

    function readIt(event: Event) {
        event.stopPropagation()
        layers?.readGuild(guild)
    }

    function onKey(event: KeyboardEvent) {
        if (event.key === 'Enter' || event.key === ' ') {
            event.preventDefault()
            readIt(event)
        }
    }
</script>

{#snippet veil()}
    <DimVeil shape={rectD({ ...at, width: GuildAreaWidth, height: GuildAreaHeight })} />
{/snippet}

<GuildArea {guild} {state} {paintOf} {colourPaintOf} x={at.x} y={at.y} />
{#if reads}
    {#if reach.height > GuildAreaHeight}
        <rect
            {...reach}
            fill="transparent"
            pointer-events="all"
            cursor="zoom-in"
            aria-hidden="true"
            data-guild-reach={guild}
            onclick={readIt}
        ></rect>
    {/if}
    <rect
        x={at.x}
        y={at.y}
        width={GuildAreaWidth}
        height={GuildAreaHeight}
        fill="transparent"
        role="button"
        tabindex="0"
        aria-label="Read the {name} guild"
        pointer-events="all"
        cursor="zoom-in"
        data-guild-board={guild}
        onclick={readIt}
        onkeydown={onKey}
    ></rect>
{:else}
    <rect
        x={at.x}
        y={at.y}
        width={GuildAreaWidth}
        height={GuildAreaHeight}
        fill="none"
        data-guild-board={guild}
    ></rect>
{/if}
{#if waiting && !pickable}
    <WaitingMarkers {guild} {state} {paintOf} {nameOf} onpress={reads ? readIt : undefined} />
{/if}
{#if read}
    <g data-guild-slot={guild}>
        {@render veil()}
        {#if !pickable}
            <rect
                x={at.x + 4}
                y={at.y + 4}
                width={GuildAreaWidth - 8}
                height={GuildAreaHeight - 8}
                rx="10"
                fill="none"
                stroke="var(--feudum-parchment)"
                stroke-opacity="0.85"
                stroke-width="5"
                pointer-events="none"
            ></rect>
        {/if}
    </g>
{:else if dimmed(role) && !bright}
    {@render veil()}
{/if}
<PickChrome
    {target}
    {chrome}
    at={{ x: at.x + GuildAreaWidth / 2, y: at.y + GuildAreaHeight / 2 }}
    width={GuildAreaWidth}
    height={GuildAreaHeight}
    round={false}
    label={guild}
    refuses={false}
/>
{#each drawn as space (space)}
    <PickChrome
        target={reeveTarget(space)}
        {chrome}
        at={reeveSpotAt(space)}
        width={ReeveRing}
        label="Reeve in {name}"
    />
{/each}
{#if layers && lensed}
    <g
        role="button"
        tabindex="0"
        aria-label="Read the {name} guild"
        pointer-events="all"
        cursor="zoom-in"
        data-guild-lens={guild}
        onclick={readIt}
        onkeydown={onKey}
    >
        <rect {...lens.press} fill="transparent"></rect>
        <g
            transform="translate({lens.centre.x} {lens.centre.y}) scale({lens.radius /
                GuildLens.radius})"
        >
            <circle
                r={GuildLens.radius}
                fill="var(--feudum-surface-raised)"
                stroke="var(--feudum-accent)"
                stroke-width="4"
            ></circle>
            <circle cx="-4" cy="-4" r="11" fill="none" stroke="var(--feudum-text)" stroke-width="5"
            ></circle>
            <line
                x1="4"
                y1="4"
                x2="15"
                y2="15"
                stroke="var(--feudum-text)"
                stroke-width="6"
                stroke-linecap="round"
            ></line>
        </g>
    </g>
{/if}
