<script lang="ts">
    import {
        EXPLORATION_GOODS,
        goodKind,
        GoodKind,
        type Good,
        type HydratedAntiquityGameState
    } from '@tabletop/antiquity'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import GoodToken from './GoodToken.svelte'
    import PanelFrame from './PanelFrame.svelte'

    const session = getGameSession()
    const { land } = session

    // Some may have been covered unseen since.
    function hidden(state: HydratedAntiquityGameState, good: Good): number {
        const seen = state.discovered.filter((other) => other === good).length
        return state.players.length - seen
    }
</script>

{#snippet foot()}
    <button
        type="button"
        class="aq-button wide"
        disabled={session.busy}
        onclick={() => land.skipExploring()}>Don’t explore</button
    >
{/snippet}

{#snippet brief()}
    You keep the good it shows. Food raises the famine by 1 for everyone.
    <div class="unfound">
        <span>Not found yet</span>
        {#each EXPLORATION_GOODS as good (good)}
            {@const left = hidden(session.gameState, good)}
            <span class="kind"><GoodToken {good} size={20} faint={left === 0} /><b>{left}</b></span>
        {/each}
    </div>
{/snippet}

<PanelFrame
    title={land.spot ? 'Look under this counter?' : 'Choose where to explore'}
    {brief}
    {foot}
>
    <div class="aq-prose">
        <p>You keep the good it shows. Food raises the famine by 1 for everyone.</p>
        <p>Not found so far, though some may have been built over:</p>
    </div>
    <div class="goods">
        {#each EXPLORATION_GOODS as good (good)}
            {@const left = hidden(session.gameState, good)}
            <span
                ><GoodToken {good} size={30} faint={left === 0} /><b>{left}</b
                >{#if goodKind(good) === GoodKind.Food}<small>famine +1</small>{/if}</span
            >
        {/each}
    </div>
</PanelFrame>

<style>
    .goods {
        display: grid;
        grid-template-columns: 1fr 1fr;
        gap: 8px;
        padding: 4px;
        font-size: 18px;
    }

    .goods span {
        display: flex;
        align-items: center;
        gap: 6px;
    }

    small {
        font-size: 13.5px;
        color: var(--aq-rubric);
    }

    .unfound {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 4px;
        margin-top: 5px;
    }

    .kind {
        display: flex;
        align-items: center;
        gap: 3px;
    }
</style>
