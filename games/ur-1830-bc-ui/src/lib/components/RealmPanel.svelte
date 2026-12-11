<script lang="ts">
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import NationCards from './board/NationCards.svelte'
    import StateTablets from './board/StateTablets.svelte'
    import TechnologyRow from './board/TechnologyRow.svelte'
    import TreasuryCharts from './printed/TreasuryCharts.svelte'
    import { isPrintedLook, tableVariant } from '$lib/utils/variant.svelte.js'

    const session = getGameSession()
    const colorOf = (playerId: string) => session.colors.getPlayerColor(playerId)
    const nameOf = (playerId: string) => session.nameOf(playerId)
</script>

<!-- The rest of the printed board, at a size to read: the states' treasury charts, the
     independent nations and the technology stacks. -->
<div class="realm">
    <section>
        <h2>States</h2>
        {#if isPrintedLook(tableVariant.current)}
            <TreasuryCharts gameState={session.gameState} {colorOf} {nameOf} />
        {:else}
            <StateTablets gameState={session.gameState} {colorOf} {nameOf} />
        {/if}
    </section>
    <section>
        <h2>Nations</h2>
        <NationCards gameState={session.gameState} {colorOf} {nameOf} />
    </section>
    {#if !isPrintedLook(tableVariant.current)}
        <section>
            <h2>Technology</h2>
            <TechnologyRow gameState={session.gameState} />
        </section>
    {/if}
</div>

<style>
    .realm {
        display: flex;
        flex-direction: column;
        gap: 14px;
        padding: 4px 4px 12px;
    }
    h2 {
        margin: 0 0 6px;
        color: var(--ur-text);
        font-family: 'Ur Cinzel', serif;
        font-size: 15px;
        font-weight: 800;
        letter-spacing: 0.04em;
    }
</style>
