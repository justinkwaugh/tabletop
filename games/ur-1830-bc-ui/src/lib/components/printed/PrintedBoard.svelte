<script lang="ts" module>
    import { BOARD_HEIGHT, BOARD_WIDTH } from '$lib/utils/hexGeometry.js'
    import type { Art } from '$lib/utils/boardArt.js'
    import { PRICE_WIDTH } from './PriceColumn.svelte'
    import { TECHNOLOGY_WIDTH } from './TechnologyColumn.svelte'
    import { MAP_FRAME } from '$lib/utils/hexGeometry.js'

    // The technology band's height in the pencil look, and how far the map's empty top margin
    // tucks under it.
    const BAND_HEIGHT = 292
    const MAP_TUCK = 64

    // The whole board's size in each look, for the frame that scales it.
    export function printedBoardSize(art: Art) {
        return art === 'board'
            ? {
                  width: TECHNOLOGY_WIDTH + MAP_FRAME.right - MAP_FRAME.left + PRICE_WIDTH,
                  height: MAP_FRAME.bottom - MAP_FRAME.top
              }
            : { width: BOARD_WIDTH + PRICE_WIDTH, height: BAND_HEIGHT + BOARD_HEIGHT - MAP_TUCK }
    }
</script>

<script lang="ts">
    import type { HexId } from '@tabletop/ur-1830-bc'
    import { MachineState } from '@tabletop/ur-1830-bc'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import { Tool } from '$lib/model/selection.js'
    import EditionMap from '../board/EditionMap.svelte'
    import PrintedMap from '../board/PrintedMap.svelte'
    import PriceColumn from './PriceColumn.svelte'
    import TechnologyBand from './TechnologyBand.svelte'
    import TechnologyColumn from './TechnologyColumn.svelte'

    // The whole printed board. The second edition's: technology down the left, the map, the price
    // bar down the right edge. The pencil one: technology across the top instead.
    let { art = 'board' }: { art?: Art } = $props()

    const session = getGameSession()
    const gameState = $derived(session.gameState)
    const size = $derived(printedBoardSize(art))

    const colorOf = (playerId: string) => session.colors.getPlayerColor(playerId)

    const path: HexId[] = $derived(
        session.tool === Tool.Dig || gameState.machineState === MachineState.EriduDigging
            ? session.picks
            : []
    )
    const pumpWater = $derived(
        new Map((session.waterPlan?.forward ?? []).map((entry) => [entry.hexId, entry.amount]))
    )
</script>

{#snippet map()}
    <PrintedMap
        art="pencil"
        {gameState}
        {colorOf}
        marks={session.marks}
        {path}
        {pumpWater}
        onHex={(hexId) => session.chooseHex(hexId)}
    />
{/snippet}

<div class="printed-board {art}" style:width="{size.width}px" style:height="{size.height}px">
    {#if art === 'board'}
        <TechnologyColumn {gameState} height={size.height} />
        <EditionMap
            {gameState}
            {colorOf}
            marks={session.marks}
            {path}
            {pumpWater}
            onHex={(hexId) => session.chooseHex(hexId)}
        />
    {:else}
        <div class="left">
            <TechnologyBand {gameState} width={BOARD_WIDTH} />
            <div class="tucked">{@render map()}</div>
        </div>
    {/if}
    <PriceColumn prices={gameState.prices} height={size.height} {art} />
</div>

<style>
    .printed-board {
        display: flex;
        overflow: hidden;
        border-radius: 6px;
        background: #3e2419;
    }
    .tucked {
        margin-top: -64px;
    }
</style>
