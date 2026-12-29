<script lang="ts">
    import BoardStage from '$lib/components/BoardStage.svelte'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import MarketBoard from './MarketBoard.svelte'

    const session = getGameSession()
</script>

<!-- A phone has room for the controls beside the board, not under it: the board keeps clear of them. -->
<div class="market" class:upright={session.compact}>
    <BoardStage controls="bottom-left" justify={session.compact ? 'right' : 'center'}
        ><div class="board"><MarketBoard /></div></BoardStage
    >
</div>

<style>
    .market {
        display: flex;
        flex: 1;
        flex-direction: column;
        min-height: 0;
    }

    .upright .board {
        padding-left: 66px;
    }

    /* Lying down they would cover the corner of the board. */
    @container game (width < 860px) {
        .market {
            --zoom-controls-direction: column;
            --zoom-controls-padding: 6px 4px;
        }
    }
</style>
