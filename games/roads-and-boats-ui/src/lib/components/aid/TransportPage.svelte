<script lang="ts">
    import {
        MEDIUM_LIMITS,
        Medium,
        Module,
        TRANSPORTERS,
        TRANSPORTER_LIMIT,
        TRANSPORTER_NAMES,
        TransporterKind
    } from '@tabletop/roads-and-boats'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import { joined } from '$lib/words/goodWords.js'
    import Fleet from '../ui/Fleet.svelte'

    const session = getGameSession()
    const { gameState } = $derived(session)
    const fill = $derived(session.colorOf(session.me?.playerId))

    const NEEDS: Partial<Record<TransporterKind, Module>> = {
        [TransporterKind.Plane]: Module.Planes,
        [TransporterKind.Caravan]: Module.Art
    }
    const MOVES: Record<Medium, string> = {
        [Medium.Land]: 'by road',
        [Medium.Water]: 'on water',
        [Medium.Air]: 'flight to any tile',
        [Medium.Show]: 'on or off road'
    }
    const kinds = $derived(
        Object.values(TransporterKind).filter((kind) => {
            const module = NEEDS[kind]
            return module === undefined || gameState.plays(module)
        })
    )
    const limits = $derived(
        joined([
            `${MEDIUM_LIMITS[Medium.Land]} on land`,
            `${MEDIUM_LIMITS[Medium.Water]} boats`,
            ...(gameState.plays(Module.Planes) ? [`${MEDIUM_LIMITS[Medium.Air]} planes`] : []),
            ...(gameState.plays(Module.Art) ? [`${MEDIUM_LIMITS[Medium.Show]} caravans`] : [])
        ])
    )
</script>

<div class="page">
    <table>
        <thead>
            <tr><th></th><th></th><th class="number">Carries</th><th>Tiles a turn</th></tr>
        </thead>
        <tbody>
            {#each kinds as kind (kind)}
                {@const { capacity, steps, medium, offRoadSteps } = TRANSPORTERS[kind]}
                <tr>
                    <td class="shape"><Fleet {kind} {fill} width={46} /></td>
                    <th scope="row">{TRANSPORTER_NAMES[kind]}</th>
                    <td class="number"><b>{capacity}</b></td>
                    <td>
                        <b>{steps}</b>
                        {MOVES[medium]}{#if kind === TransporterKind.Donkey},<br />or
                            <b>{offRoadSteps}</b> off road{/if}
                    </td>
                </tr>
            {/each}
        </tbody>
    </table>
    <ul>
        <li>You can have {TRANSPORTER_LIMIT} transporters, with at most {limits}.</li>
        <li>
            You can load and unload on every tile along the way. Hold a good down to move all of its
            kind.
        </li>
        <li>In one movement phase, only one of your transporters can move the same good.</li>
        <li>A boat that docks at a sea coast stops there. On a river it can go on.</li>
        <li>
            Goods cannot be left at sea, except on an oil rig. Geese can swim there, as long as a
            transporter is with them.
        </li>
        <li>Geese can walk along with a transporter, and then take up no room on it.</li>
        <li>
            A transporter can carry another one of yours and nothing else. It can be unloaded at the
            start of a later movement phase, a boat only where there is water.
        </li>
        <li>You cannot pass the walls of the other players.</li>
    </ul>
</div>

<style>
    .page {
        display: flex;
        flex-wrap: wrap;
        gap: 18px 34px;
    }

    table {
        flex: 1 1 340px;
        align-self: flex-start;
        border-collapse: collapse;
        font-size: 16px;
        line-height: 1.15;
    }

    thead th {
        padding: 0 8px 5px 0;
        font-size: 14.5px;
        font-weight: 700;
        text-align: left;
        color: var(--rb-quiet);
    }

    tbody tr {
        border-top: 1.5px solid var(--rb-board-low);
    }

    tbody :is(td, th) {
        height: 48px;
        padding: 5px 8px 5px 0;
    }

    tbody th {
        font-weight: 800;
        text-align: left;
    }

    tbody th::first-letter {
        text-transform: uppercase;
    }

    .shape {
        width: 58px;
    }

    .number.number {
        padding-right: 20px;
        text-align: center;
    }

    b {
        font: 900 21px/1 var(--rb-cut);
    }

    ul {
        display: grid;
        flex: 1 1 300px;
        gap: 8px;
        align-content: start;
        margin: 0;
        padding: 0 0 0 18px;
        font-size: 16px;
        line-height: 1.2;
        list-style: square;
    }

    li::marker {
        color: var(--rb-off);
    }
</style>
