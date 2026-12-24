<script lang="ts">
    import { GameResult } from '@tabletop/common'
    import { CalledGameEnding } from '@tabletop/frontend-components'
    import {
        EMPIRE_ADJECTIVES,
        EMPIRE_NAMES,
        FinaleReason,
        isResolveTopple,
        type ResolveToppleMetadata
    } from '@tabletop/pax-pamir'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import { ToppleEnd } from '$lib/utils/topples.js'
    import Rupees from '../pieces/Rupees.svelte'
    import Cube from '../pieces/Cube.svelte'
    import Clipping from './Clipping.svelte'

    const session = getGameSession()
    const state = $derived(session.gameState)
    const finale = $derived(state.finale)

    const lapsed = $derived(session.toppleEnds.at(-1)?.end === ToppleEnd.Lapsed)
    const news: ResolveToppleMetadata | undefined = $derived(
        lapsed ? undefined : session.actions.findLast(isResolveTopple)?.metadata
    )
    const names = $derived(state.winningPlayerIds.map((playerId) => session.nameOf(playerId)))
    const who = $derived(new Intl.ListFormat('en', { type: 'conjunction' }).format(names))
    const draw = $derived(state.result === GameResult.Draw)

    const scoring = $derived.by(() => {
        if (!finale) return undefined
        if (finale.reason === FinaleReason.Points) return 'Victory points'
        return finale.reason === FinaleReason.Supremacy && finale.empire
            ? `${EMPIRE_ADJECTIVES[finale.empire]} influence`
            : undefined
    })
</script>

<section class="end" data-testid="pp-end">
    {#if session.gameCall}
        <CalledGameEnding />
    {:else if finale}
        <h2>
            {#if draw}{who} draw{:else}{who} wins{/if}
        </h2>
        <p class="why">
            {#if lapsed}The last Topple slipped off the market with nobody buying it.{/if}
            {#if finale.reason === FinaleReason.LastToppleFailed}
                {#if !lapsed}The last Topple found no empire supreme.{/if}
                The most military stars win, then the most rupees.
            {:else if finale.reason === FinaleReason.Points}
                The most victory points win.
            {:else if finale.empire}
                {EMPIRE_NAMES[finale.empire]} is supreme. The most influence there wins.
            {/if}
        </p>
        <div class="page">
            {#if news}<div class="news"><Clipping {news} /></div>{/if}
            <table>
                <thead>
                    <tr>
                        <th></th>
                        {#if scoring}<th>{scoring}</th>{/if}
                        <th>Military stars</th>
                        <th>Rupees</th>
                    </tr>
                </thead>
                <tbody>
                    {#each finale.standings as standing (standing.playerId)}
                        <tr class:won={state.winningPlayerIds.includes(standing.playerId)}>
                            <td class="name">
                                <span
                                    ><Cube playerId={standing.playerId} size={18} />
                                    {session.nameOf(standing.playerId)}</span
                                >
                            </td>
                            {#if scoring}<td>{standing.score}</td>{/if}
                            <td>{standing.stars}</td>
                            <td><Rupees count={standing.rupees} size={16} /></td>
                        </tr>
                    {/each}
                </tbody>
            </table>
        </div>
    {/if}
</section>

<style>
    .end {
        display: flex;
        flex-direction: column;
        align-items: center;
        gap: 6px;
        padding: 12px 14px 16px;
    }
    h2 {
        margin: 0;
        font-family: var(--pp-display);
        font-size: 24px;
        font-weight: 400;
        line-height: 1.15;
        text-align: center;
    }
    .why {
        margin: 0;
        font-size: 15px;
        text-align: center;
        color: var(--pp-dim);
    }
    .page {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        justify-content: center;
        gap: 14px 26px;
        width: 100%;
        margin-top: 4px;
    }
    .news {
        flex: 0 1 400px;
    }
    table {
        border-collapse: collapse;
        font-size: 15.5px;
        font-variant-numeric: lining-nums tabular-nums;
    }
    th {
        max-width: 90px;
        padding: 0 9px 4px;
        font-size: 13px;
        font-weight: 400;
        line-height: 1.15;
        color: var(--pp-dim);
        text-align: right;
        vertical-align: bottom;
    }
    td {
        padding: 4px 9px;
        text-align: right;
    }
    .name {
        overflow-wrap: break-word;
        text-align: left;
    }
    .name span {
        display: flex;
        align-items: center;
        gap: 5px;
    }
    @media (max-width: 639px) {
        table {
            font-size: 14.5px;
        }
        th {
            max-width: 64px;
            padding-inline: 5px;
        }
        td {
            padding-inline: 5px;
        }
    }
    tr.won {
        font-weight: 700;
    }
    tr.won td {
        border-top: 1px solid var(--pp-camel);
        border-bottom: 1px solid var(--pp-camel);
    }
</style>
