<script lang="ts">
    import { DIMENSION_NAMES, LAST_YEAR } from '@tabletop/horseless-carriage'
    import BeltGroup from '$lib/components/BeltGroup.svelte'
    import Step from '$lib/components/Step.svelte'
    import type { Interlude, InterludeKind } from '$lib/model/interludes.svelte.js'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import DealerPlate from '$lib/pieces/DealerPlate.svelte'
    import TimeCard from '$lib/race/TimeCard.svelte'
    import { counted } from '$lib/words/counted.js'
    import { entryWords } from '$lib/words/marketWords.js'

    // A step that follows by itself, on view for as long as the player likes to read it.
    let { interlude }: { interlude: Interlude } = $props()
    const session = getGameSession()
    const { interludes } = session

    const HEADLINES: Record<InterludeKind, { lines: string[]; short: string }> = {
        offices: { lines: ['Hot', 'off the', 'press'], short: 'Hot off the press' },
        race: { lines: ['The', 'race', 'goes on'], short: 'The race goes on' },
        expectations: { lines: ['Buyers', 'want', 'more'], short: 'Buyers want more' }
    }
    const { lines, short } = $derived(HEADLINES[interlude.kind])
    const { clocks, flipped } = $derived(session.gameState.timecard)
    const prompt = $derived.by(() => {
        switch (interlude.kind) {
            case 'offices':
                return 'This is what each dealership can sell this year.'
            case 'race':
                return flipped || session.year + 1 >= LAST_YEAR
                    ? 'Next year is the last year. After its sales, the richest company wins.'
                    : `The time card has ${counted(clocks, 'hour')} left. When it runs out, the richest company wins.`
            case 'expectations':
                return entryWords(interlude.report)
        }
    })
    const ownId = $derived((session.me ?? session.host).playerId)
</script>

<Step headline={lines} {short} {prompt}>
    {#snippet buttons()}
        <button type="button" class="hc-button go" onclick={() => interludes.goOn()}
            >Continue</button
        >
    {/snippet}
    {#snippet belt()}
        {#if interlude.kind === 'offices'}
            <BeltGroup title="What other players can sell">
                {#each interlude.report.players.filter(({ playerId }) => playerId !== ownId) as { playerId, brochures } (playerId)}
                    {#each brochures as brochure (brochure.dealerId)}
                        <span class:short={!brochure.meetsMinimums}
                            ><DealerPlate {brochure} {playerId} /></span
                        >
                    {/each}
                {/each}
            </BeltGroup>
        {:else if interlude.kind === 'race'}
            <BeltGroup title="The time card"><TimeCard /></BeltGroup>
        {:else}
            <BeltGroup title="Research above the minimum, all players combined">
                <ol>
                    {#each interlude.report.innovations as { dimension, points } (dimension)}
                        <li class:first={dimension === interlude.report.introduced}>
                            <b style:background="var(--hc-{dimension})"
                                >{DIMENSION_NAMES[dimension]}</b
                            >
                            <span>{points}</span>
                        </li>
                    {/each}
                </ol>
            </BeltGroup>
        {/if}
    {/snippet}
</Step>

<style>
    .short {
        opacity: 0.5;
    }

    ol {
        display: flex;
        gap: 34px;
        align-self: center;
        margin: 0;
        padding: 0;
        list-style: none;
    }

    li {
        display: flex;
        gap: 10px;
        align-items: center;
        font-family: var(--hc-display);
        font-size: 24px;
        color: var(--hc-on-belt-quiet);
    }

    .first {
        color: var(--hc-gold);
    }

    b {
        padding: 5px 12px 7px;
        border-radius: 3px;
        font-size: 17px;
        font-weight: 400;
        line-height: 1.2;
        color: #fff;
    }

    @container game (width < 780px) {
        ol {
            gap: 14px;
        }

        li {
            gap: 6px;
            font-size: 18px;
        }

        b {
            padding-inline: 8px;
            font-size: 14px;
        }
    }
</style>
