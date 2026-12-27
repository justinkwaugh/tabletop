<script lang="ts">
    import { BuildingType } from '@tabletop/antiquity'
    import { canExchange } from '$lib/model/payment.js'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import { counted } from '$lib/words/goodWords.js'
    import { doneWords, landPrompt, ventureProblem } from '$lib/words/prompts.js'
    import MainButton from '../MainButton.svelte'
    import PanelFrame from '../PanelFrame.svelte'
    import Payment from '../Payment.svelte'

    const session = getGameSession()
    const { land } = session

    const tool = $derived(session.tool)
    const stock = $derived(land.site?.stock.length)
    const forced = $derived(session.me?.estate.works(BuildingType.ForcedLabour) ?? false)
    const problem = $derived(land.venture && ventureProblem(session, land.venture))

    const explains = $derived(tool ? tool.kind === 'producer' && stock === undefined : !land.done)
    const words = $derived.by(() => {
        switch (tool?.kind) {
            case 'producer':
                if (stock === undefined) return 'The number is the goods it would give.'
                // The harvest of this round takes the first good, and the man is home the round
                // after the last.
                return forced
                    ? `${counted(stock, 'hex', 'hexes')}, three taken at every harvest.`
                    : `${counted(stock, 'round')}, home for round ${session.gameState.round() + stock}.`
            case 'inn':
                return 'Your zone grows by two hexes around it.'
            case 'city':
                return session.introductory
                    ? 'Room for 6 by 6 squares.'
                    : 'It pollutes 3 hexes a round.'
            case 'clean':
                return 'The hex and all those around it are cleaned.'
            default:
                return land.done
                    ? doneWords(session)
                    : 'The green number is the most goods each could give now.'
        }
    })
</script>

{#snippet brief()}
    <div class="row" class:tool>
        {#if tool && tool.kind !== 'clean' && !problem}
            <Payment
                small
                payment={land.payment}
                exchangeable={(index) =>
                    tool.kind !== 'producer' &&
                    session.me !== undefined &&
                    land.payment !== undefined &&
                    canExchange(land.cost, session.me.estate.goods, land.payment, index)}
                onexchange={(index) => land.exchange(index)}
            />
        {/if}
        {#if problem}<b class="problem">{problem}</b>{:else}<span class:hint={explains}
                >{words}</span
            >{/if}
    </div>
{/snippet}

{#snippet foot()}
    <MainButton
        label="End turn"
        note={`${counted(land.carts, 'cart')} left`}
        go={land.done}
        disabled={land.canCommit || session.busy}
        onclick={() => land.endTurn()}
    />
{/snippet}

<PanelFrame title={landPrompt(session)} {brief} foot={tool ? undefined : foot} least={76} />

<style>
    .tool {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        gap: 2px 14px;
        min-height: 25px;
    }

    @container dock (width < 300px) {
        .hint {
            display: none;
        }
    }

    .problem {
        color: var(--aq-rubric);
    }

    .problem::first-letter {
        text-transform: uppercase;
    }
</style>
