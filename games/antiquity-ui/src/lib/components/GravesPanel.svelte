<script lang="ts">
    import { MachineState, famineToll } from '@tabletop/antiquity'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import { counted } from '$lib/words/goodWords.js'
    import PanelFrame from './PanelFrame.svelte'

    const session = getGameSession()
    const { burden } = session

    const left = $derived(burden.toChoose - burden.chosen.length)
    const toll = $derived(
        session.me && session.machineState === MachineState.BuryingFamine
            ? famineToll(session.gameState.famine, session.me)
            : undefined
    )
    const onBuildings = $derived(burden.forced.length > 0)
</script>

{#snippet foot()}
    <button
        type="button"
        class="aq-button go wide"
        disabled={left !== 0 || session.busy}
        onclick={() => burden.bury()}>Dig {counted(burden.due, 'grave')}</button
    >
{/snippet}

{#snippet cause()}
    {#if toll}
        <b
            >Famine {session.gameState.famine}, less {toll.food} food{toll.granary
                ? ' and your granary'
                : ''}: {counted(toll.graves, 'grave')}.</b
        >
    {:else}
        <b>Your land has no empty hex left:</b> each hex you cannot pollute is a grave.
    {/if}
{/snippet}

{#snippet brief()}
    {@render cause()}
    {#if onBuildings}No empty square is left, and a building with a grave stops working.{/if}
{/snippet}

<PanelFrame
    title={left > 0
        ? `Choose ${counted(left, 'square')} to dig`
        : `Dig ${counted(burden.due, 'grave')} here?`}
    {brief}
    {foot}
>
    <div class="aq-prose">
        <p>
            {@render cause()}
        </p>
        {#if onBuildings}
            <p>
                <b>Your empty squares are all taken,</b> so {counted(burden.toChoose, 'grave')} must lie
                on buildings other than houses.
            </p>
            <p>A building with a grave on it no longer works, until a Hospital clears it.</p>
        {:else}
            <p>Graves fill empty squares first. A Hospital with a man in it can clear them.</p>
        {/if}
    </div>
</PanelFrame>
