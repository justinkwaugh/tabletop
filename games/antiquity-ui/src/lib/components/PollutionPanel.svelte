<script lang="ts">
    import { pollutionBill } from '@tabletop/antiquity'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import { counted } from '$lib/words/goodWords.js'
    import PanelFrame from './PanelFrame.svelte'

    const session = getGameSession()
    const { land } = session

    const left = $derived(land.pollutionDue - land.pollutionChosen.length)
    const bill = $derived(session.me && pollutionBill(session.me))
    const emptyLeft = $derived(land.targets.size - land.pollutionDue)
</script>

{#snippet foot()}
    <button
        type="button"
        class="aq-button go wide"
        disabled={left !== 0 || session.busy}
        onclick={() => land.pollute()}
        >Pollute{session.compact ? '' : ` ${counted(land.pollutionDue, 'hex', 'hexes')}`}</button
    >
{/snippet}

{#snippet bills()}
    {#if bill}
        {counted(bill.cities, 'city', 'cities')} at 3 each{#if bill.fountains > 0}, less {counted(
                bill.fountains,
                'fountain'
            )}{/if}{#if bill.dump}, less 4 for your Dump{/if}.
    {/if}
{/snippet}

{#snippet brief()}
    {@render bills()}
    {counted(emptyLeft, 'empty hex', 'empty hexes')} left after this.
{/snippet}

<PanelFrame
    title={left > 0
        ? `Choose ${counted(left, 'hex', 'hexes')} to pollute`
        : `Pollute ${land.pollutionDue === 1 ? 'this hex' : 'these hexes'}?`}
    {brief}
    {foot}
>
    <div class="aq-prose">
        <p>{@render bills()}</p>
        <p>
            Nothing can be built or grown on a polluted hex. After this you have {counted(
                emptyLeft,
                'empty hex',
                'empty hexes'
            )} left to pollute. Once there are none, each one short is a grave.
        </p>
    </div>
</PanelFrame>
