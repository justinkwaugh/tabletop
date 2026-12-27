<script lang="ts">
    import type { Forecast } from '$lib/model/forecast.js'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import { counted } from '$lib/words/goodWords.js'

    let { forecast }: { forecast: Forecast } = $props()

    const session = getGameSession()

    const lost = $derived(forecast.held - forecast.kept)
    const relief = $derived(
        [`${forecast.food} food`, ...(forecast.granary > 0 ? ['granary'] : [])].join(' and ')
    )
</script>

<h3>If the round ended now</h3>
<dl>
    <div>
        <dt>Goods</dt>
        <dd>
            {#if forecast.held === 0}none to store
            {:else if lost === 0}all {forecast.held} kept
            {:else}<b class="hurt">{lost} lost</b>, {forecast.kept} kept{/if}
        </dd>
    </div>
    {#if !session.introductory}
        <div>
            <dt>Famine</dt>
            <dd>
                {#if forecast.graves > 0}<b class="hurt">{counted(forecast.graves, 'grave')}</b
                    >{:else}no graves{/if}{#if forecast.famine > 0}<span class="quiet">
                        famine {forecast.famine}, less {relief}</span
                    >{/if}
            </dd>
        </div>
        <div>
            <dt>Pollution</dt>
            <dd>{forecast.pollution > 0 ? counted(forecast.pollution, 'hex', 'hexes') : 'none'}</dd>
        </div>
    {/if}
</dl>

<style>
    h3 {
        margin: 5px 0 1px;
        font-family: var(--aq-display);
        font-size: 15.5px;
        font-weight: 600;
        line-height: 1.25;
    }

    dl {
        display: grid;
        grid-template-columns: auto 1fr;
        gap: 0 12px;
        margin: 0;
        font-size: 15px;
        line-height: 1.27;
    }

    div {
        display: contents;
    }

    dd {
        margin: 0;
    }

    .hurt {
        color: var(--aq-rubric);
    }

    .quiet {
        margin-left: 6px;
        color: var(--aq-ink-quiet);
    }

    @container game (width < 780px) {
        h3 {
            display: none;
        }

        dl {
            display: block;
            font-size: 14px;
        }

        /* A line before it has the place beside the way on. */
        :global(p) ~ dl {
            clear: right;
        }

        div {
            display: inline-block;
            margin-right: 13px;
            white-space: nowrap;
        }

        div:last-child {
            margin-right: 0;
        }

        dt,
        dd {
            display: inline;
        }

        dt {
            font-weight: 700;
        }

        .quiet {
            display: none;
        }
    }

    @container dock (width < 300px) {
        div {
            display: inline;
            margin-right: 8px;
            white-space: normal;
        }
    }
</style>
