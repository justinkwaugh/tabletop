<script lang="ts">
    import type { HexId } from '@tabletop/ur-1830-bc'
    import { MachineState } from '@tabletop/ur-1830-bc'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import { Tool } from '$lib/model/selection.js'
    import { BOARD_HEIGHT } from '$lib/utils/hexGeometry.js'
    import { isPrintedLook, tableVariant } from '$lib/utils/variant.svelte.js'
    import Board from './board/Board.svelte'
    import PriceZiggurat from './board/PriceZiggurat.svelte'
    import PrintedBoard from './printed/PrintedBoard.svelte'

    const session = getGameSession()
    const gameState = $derived(session.gameState)

    const colorOf = (playerId: string) => session.colors.getPlayerColor(playerId)
    const initialOf = (playerId: string) => session.nameOf(playerId).slice(0, 1)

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

<!-- The land between the rivers with its price ziggurat, on the board's own ground. -->
{#if isPrintedLook(tableVariant.current)}
    <PrintedBoard art={tableVariant.current === 'board' ? 'board' : 'pencil'} />
{:else}
    <div class="board {tableVariant.current}">
        <div class="middle">
            <Board
                {gameState}
                {colorOf}
                {initialOf}
                marks={session.marks}
                {path}
                {pumpWater}
                onHex={(hexId) => session.chooseHex(hexId)}
            />
            <PriceZiggurat prices={gameState.prices} height={BOARD_HEIGHT} />
        </div>
    </div>
{/if}

<style>
    .board {
        display: flex;
        flex-direction: column;
        width: calc(1271px + 230px + 50px);
        padding: 20px;
        border-radius: 8px;
        background: var(--ur-ground);
    }
    .middle {
        display: flex;
        gap: 10px;
    }
</style>
