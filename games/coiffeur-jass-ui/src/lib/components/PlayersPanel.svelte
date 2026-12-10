<script lang="ts">
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import PlayerPanel from './PlayerPanel.svelte'
    import ScoreSheetTable from './ScoreSheetTable.svelte'

    const gameSession = getGameSession()
</script>

<div class="space-y-2">
    {#each gameSession.seatsFromMe as playerId (playerId)}
        <PlayerPanel {playerId} />
    {/each}
    <section class="sheet" aria-label="Score sheet">
        <ScoreSheetTable />
    </section>
</div>

<style>
    .sheet {
        --sheet-bg: #fbf8ef;
        --gain: #2c6e49;
        --loss: #9b2c2c;
        padding: 6px 4px;
        border-radius: 10px;
        border: 1px solid #b9ae95;
        background: var(--sheet-bg);
        color: #2a2116;
        font-size: 0.9rem;
    }
</style>
