<script lang="ts" module>
    import { MAP_FRAME } from '$lib/utils/hexGeometry.js'
    import { PRICE_WIDTH } from './PriceColumn.svelte'
    import { TECHNOLOGY_WIDTH } from './TechnologyColumn.svelte'

    // Room above and below the board for what hangs off its edge: river 2's drop at its source
    // and the sea's figure at the mouth. The side drops hang over the board's own columns.
    const BOARD_PAD = 24

    // The board's own size.
    function boardSize() {
        return {
            width: TECHNOLOGY_WIDTH + MAP_FRAME.right - MAP_FRAME.left + PRICE_WIDTH,
            height: MAP_FRAME.bottom - MAP_FRAME.top
        }
    }

    // The whole board's size with the room above and below it, for the frame that scales it.
    export function printedBoardSize() {
        const { width, height } = boardSize()
        return { width, height: height + 2 * BOARD_PAD }
    }
</script>

<script lang="ts">
    import type { HexId } from '@tabletop/ur-1830-bc'
    import { MachineState } from '@tabletop/ur-1830-bc'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import { Tool } from '$lib/model/selection.js'
    import EditionMap from '../board/EditionMap.svelte'
    import PriceColumn from './PriceColumn.svelte'
    import TechnologyColumn from './TechnologyColumn.svelte'

    // The second edition (2025) board: technology down the left, the map, the price bar down the
    // right edge.
    const session = getGameSession()
    const gameState = $derived(session.gameState)
    const size = boardSize()

    const colorOf = (playerId: string) => session.colors.getPlayerColor(playerId)

    // A canal being laid out: the picks while digging, or Eridu's.
    const path: HexId[] = $derived(
        session.tool === Tool.Dig || gameState.machineState === MachineState.EriduDigging
            ? session.picks
            : []
    )
    const pumpWater = $derived(
        new Map((session.waterPlan?.forward ?? []).map((entry) => [entry.hexId, entry.amount]))
    )
</script>

<div
    class="printed-board"
    style:width="{size.width}px"
    style:height="{size.height}px"
    style:margin="{BOARD_PAD}px 0"
>
    <TechnologyColumn {gameState} height={size.height} />
    <EditionMap
        {gameState}
        {colorOf}
        nameOf={(playerId) => session.nameOf(playerId)}
        spotlight={session.spotlight}
        marks={session.marks}
        trace={session.historyTrace}
        traceCanals={session.historyCanals}
        {path}
        {pumpWater}
        onHex={(hexId) => session.chooseHex(hexId)}
    />
    <PriceColumn prices={gameState.prices} height={size.height} />
</div>

<style>
    /* The map's water may hang over the board's edge, so only the columns are clipped to its
       rounded corners. */
    .printed-board {
        display: flex;
        border-radius: 6px;
        background: #3e2419;
    }
    .printed-board > :global(:first-child) {
        clip-path: inset(0 round 6px 0 0 6px);
    }
    .printed-board > :global(:last-child) {
        clip-path: inset(0 round 0 6px 6px 0);
    }
</style>
