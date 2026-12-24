<script lang="ts">
    import { EMPIRE_NAMES, Empire } from '@tabletop/pax-pamir'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import { EMPIRE_COLORS } from '$lib/utils/palette.js'
    import Pictogram from '../pieces/Pictogram.svelte'
    import Panel from './Panel.svelte'

    const session = getGameSession()

    // The question each empire put to an Afghan leader of 1823.
    const PITCH: Record<Empire, string> = {
        [Empire.British]: 'The Company pays well, and its army is a season’s march away.',
        [Empire.Russian]: 'The Tsar looks south, and remembers who opened the road.',
        [Empire.Afghan]: 'The Durrani throne stands empty. Let no foreigner fill it.'
    }
</script>

<Panel>
    {#snippet prompt()}Choose the empire your faction is loyal to.{/snippet}
    {#snippet detail()}
        Everyone chooses in secret. The number beside the empire you choose sets the turn order,
        lowest first.
    {/snippet}
    <div class="sides">
        {#each session.loyaltyChoices as { seat, empire } (empire)}
            <button
                type="button"
                class="side"
                style:background={EMPIRE_COLORS[empire]}
                disabled={!session.canAct}
                onclick={() => session.chooseLoyalty(empire)}
            >
                <span class="device"><Pictogram name={empire} size={76} /></span>
                <span class="empire">{EMPIRE_NAMES[empire]}</span>
                <span class="pitch">{PITCH[empire]}</span>
                <span class="seat">Turn order {seat}</span>
            </button>
        {/each}
    </div>
</Panel>

<style>
    .sides {
        display: grid;
        grid-template-columns: repeat(2, minmax(0, 230px));
        gap: 12px;
        margin-top: 4px;
    }
    .side {
        display: flex;
        flex-direction: column;
        align-items: center;
        gap: 6px;
        padding: 16px 12px 12px;
        border: 2px solid transparent;
        border-radius: 4px;
        color: #fff;
        cursor: pointer;
    }
    .side:not(:disabled):hover {
        border-color: #fff;
    }
    .side:disabled {
        cursor: not-allowed;
    }
    .device {
        display: flex;
        align-items: center;
        height: 78px;
    }
    .empire {
        font-family: var(--pp-display);
        font-size: 22px;
        line-height: 1.1;
    }
    .pitch {
        flex: 1;
        font-size: 14px;
        font-style: italic;
        line-height: 1.35;
    }
    .seat {
        font-size: 16px;
        font-weight: 700;
        font-variant-numeric: lining-nums;
    }
</style>
