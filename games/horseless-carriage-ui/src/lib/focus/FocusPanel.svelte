<script lang="ts">
    import { StationType } from '@tabletop/horseless-carriage'
    import BeltGroup from '$lib/components/BeltGroup.svelte'
    import Step from '$lib/components/Step.svelte'
    import { stationArt } from '$lib/images/stationArt.js'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import { counted } from '$lib/words/counted.js'

    const session = getGameSession()
    const { focus } = session
    const { charts } = $derived(focus)
    const chart = $derived(stationArt(StationType.Planning, session.host.brand).href)

    const price = $derived(
        ['', 'your only chart', 'both of your charts'][charts] ?? `all ${charts} of your charts`
    )
    const prompt = $derived.by(() => {
        const [next] = focus.queue
        // On a small screen the signboard under the garages says it alone.
        const order = session.compact ? '' : ' Low numbers build first, high numbers sell first.'
        if (!focus.choosing) {
            return next
                ? `${session.getPlayerName(next)} is choosing a garage.${order}`
                : 'Everyone has a garage.'
        }
        return `Choose a garage.${order}${charts > 0 ? ` Taking one costs ${price}.` : ''}`
    })
</script>

<Step headline={['Build', 'or sell', 'first?']} short="Build or sell" {prompt}>
    {#snippet buttons()}
        {#if focus.choosing}
            <button
                type="button"
                class="hc-button"
                disabled={session.busy}
                onclick={() => focus.keep()}
                >{charts === 0 ? 'Pass' : `Keep my ${counted(charts, 'chart')}`}</button
            >
        {/if}
    {/snippet}
    {#snippet aside()}
        {#if focus.choosing}
            <span class="hc-print"
                >If you {charts === 0 ? 'pass' : 'keep your charts'}, you get a garage nobody chose.
                Right now that would be garage {focus.ownPlace}.</span
            >
        {/if}
    {/snippet}
    {#snippet belt()}
        {#if session.me}
            <BeltGroup
                title={charts === 0
                    ? 'You have no Gantt charts'
                    : `Your ${counted(charts, 'Gantt chart')}`}
            >
                {#each { length: charts } as _chart, index (index)}<img src={chart} alt="" />{/each}
            </BeltGroup>
        {/if}
    {/snippet}
</Step>

<style>
    img {
        width: 48px;
        height: 72px;
        border: 1.5px solid #0a0a0a;
        outline: 1.5px solid var(--hc-on-belt);
    }

    @container game (width < 780px) {
        img {
            width: 38px;
            height: 57px;
        }
    }
</style>
