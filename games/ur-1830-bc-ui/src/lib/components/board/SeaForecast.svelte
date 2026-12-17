<script lang="ts">
    import { CentralShift, centredBaseline } from '$lib/utils/textBaseline.js'
    import { InvasionRisk } from '@tabletop/ur-1830-bc'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import { MOUTH } from '@tabletop/ur-1830-bc'
    import { MAP_FRAME, hexCentre } from '$lib/utils/hexGeometry.js'
    import { Ink } from '$lib/utils/palette.js'

    // The water the coming rainy season can send to the sea, as the board stands: one figure, or
    // the range the monarchs' choices of land allow. Red when it can come to nothing, when the
    // Southern Peoples invade.
    const session = getGameSession()
    const forecast = $derived(session.invasion)
    const risk = $derived(session.invasionRisk)

    const HEIGHT = 30
    // On the board's edge at the bottom centre of the mouth's area, where the water leaves the
    // board, half over the room around it and clear of the area's token.
    const place = { x: hexCentre(MOUTH).x, y: MAP_FRAME.bottom }
    // A downward arrow after the figure: water leaving the board.
    const ARROW = 12
    const GAP = 5
    const figure = $derived(
        forecast === undefined
            ? ''
            : forecast.rough
              ? `${forecast.least}+`
              : forecast.least === forecast.most
                ? `${forecast.least}`
                : `${forecast.least}–${forecast.most}`
    )
    const textWidth = $derived(figure.length * 11)
    const width = $derived(22 + textWidth + GAP + ARROW)
    // The figure and arrow centred together.
    const textX = $derived(-(textWidth + GAP + ARROW) / 2 + textWidth / 2)
    const arrowX = $derived((textWidth + GAP + ARROW) / 2 - ARROW / 2)
    const danger = $derived(risk !== InvasionRisk.None)
    const title = $derived.by(() => {
        if (!forecast) return ''
        const amount =
            forecast.least === forecast.most
                ? `${forecast.least} of the ${forecast.rain} water`
                : `${forecast.least} to ${forecast.most} of the ${forecast.rain} water, depending on the land the monarchs irrigate,`
        const ending =
            risk === InvasionRisk.Certain
                ? ' The Southern Peoples will invade, ending the game.'
                : risk === InvasionRisk.Possible
                  ? ' If none does, the Southern Peoples invade, ending the game.'
                  : ''
        return `In the coming rainy season ${amount} will reach the sea.${ending}`
    })
</script>

{#if forecast}
    <g transform="translate({place.x} {place.y})" data-sea>
        <title>{title}</title>
        <rect
            x={-width / 2}
            y={-HEIGHT / 2}
            {width}
            height={HEIGHT}
            rx={HEIGHT / 2}
            fill={danger ? Ink.carnelian : '#fffaf0'}
            stroke={danger ? Ink.bitumen : Ink.river}
            stroke-width="2"
        ></rect>
        <text
            text-anchor="middle"
            x={textX}
            y={centredBaseline(1, 18, CentralShift.inter)}
            class="sea"
            fill={danger ? '#fffaf0' : Ink.river}>{figure}</text
        >
        <path
            d="M{arrowX},-7 V6 M{arrowX - 5},1 L{arrowX},7 L{arrowX + 5},1"
            fill="none"
            stroke={danger ? '#fffaf0' : Ink.river}
            stroke-width="2.6"
            stroke-linecap="round"
            stroke-linejoin="round"
        ></path>
    </g>
{/if}

<style>
    .sea {
        font-family: 'Ur Inter', sans-serif;
        font-size: 18px;
        font-weight: 800;
        font-variant-numeric: tabular-nums;
    }
</style>
