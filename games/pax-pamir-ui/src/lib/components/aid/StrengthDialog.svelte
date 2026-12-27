<script lang="ts">
    import {
        Capability,
        EMPIRES,
        EMPIRE_NAMES,
        MODES,
        Mode,
        REGIME_NAMES,
        UNIT_OF_MODE,
        cardName,
        influence,
        leaders,
        ratings
    } from '@tabletop/pax-pamir'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import { UNIT_NAMES } from '$lib/utils/cardText.js'
    import { modeArt, regimeArt, starArt } from '$lib/utils/art.js'
    import { EMPIRE_COLORS } from '$lib/utils/palette.js'
    import { ToppleEnd } from '$lib/utils/topples.js'
    import Pictogram from '../pieces/Pictogram.svelte'
    import Cube from '../pieces/Cube.svelte'
    import Rupees from '../pieces/Rupees.svelte'
    import Sheet from '../Sheet.svelte'

    const session = getGameSession()
    const state = $derived(session.gameState)

    const supreme = $derived(session.supremeEmpire)
    const counted = $derived(UNIT_NAMES[UNIT_OF_MODE[state.regime]])
    const reason = $derived.by(() => {
        const most = session.strengths.find(({ units, rivals }) => units > rivals)
        if (!most) return `None has more ${counted.many} than the other two together.`
        const against = `${most.units} ${most.units === 1 ? counted.one : counted.many} against ${most.rivals} for the other two`
        if (most.supreme) return `${against}.`
        const lacks = most.missing.map((mode) => UNIT_NAMES[UNIT_OF_MODE[mode]].many).join(' or ')
        return `${EMPIRE_NAMES[most.empire]} has ${against}, but no ${lacks}.`
    })
    const ranked = $derived(
        supreme ? ratings(state.players, (player) => influence(state, player, supreme)) : []
    )
    const first = $derived(new Set(leaders(ranked).map((player) => player.playerId)))
    // Nation Building scores the influence itself, so nothing has to part those level on it.
    const tied = $derived(
        !session.rules.nationBuilding &&
            ranked.filter(({ score }) => score === ranked[0]?.score).length > 1
    )

    // The capabilities that count units twice, each with whose it is.
    const DOUBLING = [
        Capability.LegendaryVictory,
        Capability.DynastyBuilding,
        Capability.CriticalIntelligence
    ]
    const doubled = $derived(
        state.players.flatMap((player) =>
            DOUBLING.filter((capability) => player.commands(capability)).map(
                (capability) => `${cardName(capability)} (${session.nameOf(player.playerId)})`
            )
        )
    )

    // How the Topples before this one ended, each way once.
    const past = $derived.by(() => {
        const ends = session.toppleEnds.map(({ end, empire }) =>
            end === ToppleEnd.Lapsed
                ? 'slipped off the market'
                : empire
                  ? `found ${EMPIRE_NAMES[empire]} supreme`
                  : 'failed'
        )
        return [...new Set(ends)]
            .map((end) => {
                const count = ends.filter((each) => each === end).length
                return `${count} ${count === 1 ? 'Topple' : 'Topples'} ${end}.`
            })
            .join(' ')
    })
</script>

{#if session.strengthOpen}
    <Sheet
        title="If a Topple came now"
        width={520}
        testid="pp-strength"
        onclose={() => (session.strengthOpen = false)}
    >
        <div class="forecast">
            <div class="verdict" style:--empire={supreme && EMPIRE_COLORS[supreme]}>
                <img src={regimeArt(state.regime)} alt={REGIME_NAMES[state.regime]} />
                <div class="finding">
                    {#if supreme}<Pictogram name={supreme} size={38} />{/if}
                    <div>
                        <p class="answer">
                            {supreme ? EMPIRE_NAMES[supreme] : 'No empire'} would be supreme
                        </p>
                        <p>{reason}</p>
                    </div>
                </div>
            </div>
            <table class="units">
                <thead>
                    <tr>
                        <td></td>
                        {#each EMPIRES as empire (empire)}
                            <th scope="col" style:background={EMPIRE_COLORS[empire]}>
                                <span class="emblem"><Pictogram name={empire} size={26} /></span>
                                {EMPIRE_NAMES[empire]}
                            </th>
                        {/each}
                    </tr>
                </thead>
                <tbody>
                    {#each MODES as mode (mode)}
                        <tr class:counted={mode === state.regime}>
                            <th scope="row">
                                <span class="unit"
                                    ><img src={modeArt(mode)} alt="" />{UNIT_NAMES[
                                        UNIT_OF_MODE[mode]
                                    ].many}</span
                                >
                            </th>
                            {#each EMPIRES as empire (empire)}
                                {@const count = state.unitTotal(empire, UNIT_OF_MODE[mode])}
                                <td class:none={count === 0}>{count}</td>
                            {/each}
                        </tr>
                    {/each}
                </tbody>
                {#if state.pools}
                    <tfoot>
                        <tr>
                            <th scope="row">Reserve</th>
                            {#each EMPIRES as empire (empire)}
                                <td>{Math.max(0, state.cylindersLeft(empire))}</td>
                            {/each}
                        </tr>
                    </tfoot>
                {/if}
            </table>
            {#if supreme}
                <table class="standing">
                    <thead>
                        <tr>
                            <th scope="col">Influence in {EMPIRE_NAMES[supreme]}</th>
                            <td></td>
                            {#if tied}
                                <th scope="col" colspan="2">Breaks ties</th>
                            {/if}
                        </tr>
                    </thead>
                    <tbody>
                        {#each ranked as { player, score, stars, rupees } (player.playerId)}
                            <tr class:first={first.has(player.playerId)}>
                                <th scope="row">
                                    <span class="player">
                                        <Cube playerId={player.playerId} size={19} />
                                        <span class="name">{session.nameOf(player.playerId)}</span>
                                    </span>
                                </th>
                                <td class="score">{score}</td>
                                {#if tied}
                                    <td>
                                        {#if score === ranked[0].score}
                                            <span class="stars"
                                                ><img
                                                    src={starArt(Mode.Military)}
                                                    alt="Military stars"
                                                />{stars}</span
                                            >
                                        {/if}
                                    </td>
                                    <td>
                                        {#if score === ranked[0].score}
                                            <Rupees count={rupees} size={17} />
                                        {/if}
                                    </td>
                                {/if}
                            </tr>
                        {/each}
                    </tbody>
                </table>
            {/if}
            <div class="rules">
                {#if tied}
                    <p>
                        Of those level on influence, the most military stars win, then the most
                        rupees.
                    </p>
                {/if}
                <p>
                    An empire is supreme with more units of the regime’s kind than the other two
                    together, and at least one of every kind. Tribes and spies count for the empire
                    their owner is loyal to.
                </p>
                {#if doubled.length > 0}
                    <p>Units counted twice by {doubled.join(' and ')} are included.</p>
                {/if}
                {#if state.pools}
                    <p>
                        A reserve holds the cylinders an empire still has for armies and roads.
                        Headlines add to it and take from it.
                    </p>
                {/if}
                {#if past}<p>{past}</p>{/if}
            </div>
        </div>
    </Sheet>
{/if}

<style>
    .forecast {
        display: flex;
        flex-direction: column;
        gap: 16px;
    }
    p {
        margin: 0;
    }
    .verdict {
        overflow: hidden;
        border-radius: 5px;
        background: var(--empire, var(--pp-wool-high));
        color: #fff;
    }
    .verdict > img {
        display: block;
        width: 100%;
        height: 128px;
        object-fit: cover;
    }
    .finding {
        display: flex;
        align-items: center;
        gap: 12px;
        padding: 9px 14px 11px;
        font-size: 15px;
        line-height: 1.3;
    }
    .answer {
        font-size: 19px;
        font-weight: 700;
    }
    table {
        width: 100%;
        border-collapse: separate;
        font-size: 17px;
        font-variant-numeric: lining-nums tabular-nums;
    }
    .units {
        table-layout: fixed;
        border-spacing: 3px 0;
        /* The outer gaps of the spacing, so that the table stands flush with the rest. */
        width: calc(100% + 6px);
        margin: 0 -3px;
    }
    .units thead td {
        width: 31%;
    }
    .units thead th {
        padding: 7px 2px 6px;
        border-radius: 4px 4px 0 0;
        color: #fff;
        font-size: 14px;
        font-weight: 400;
    }
    .emblem {
        display: grid;
        place-items: center;
        height: 26px;
        margin-bottom: 3px;
    }
    .units tbody th {
        padding: 5px 6px;
        border-radius: 4px 0 0 4px;
        font-weight: 400;
        text-align: left;
    }
    .unit {
        display: flex;
        align-items: center;
        gap: 7px;
        text-transform: capitalize;
    }
    .unit img {
        width: 24px;
        height: 24px;
    }
    .units tbody td {
        background: var(--pp-wool-high);
        text-align: center;
    }
    .units tbody tr:last-child td {
        border-radius: 0 0 4px 4px;
    }
    .units tfoot :is(th, td) {
        padding: 7px 6px 3px;
        color: var(--pp-dim);
        font-size: 15px;
        font-weight: 400;
        text-align: center;
    }
    .units tfoot th {
        text-align: left;
    }
    .units td.none {
        color: #f0a08c;
        font-weight: 700;
    }
    .units .counted :is(th, td) {
        background: var(--pp-paper);
        color: var(--pp-ink);
        font-weight: 700;
    }
    .units .counted td.none {
        color: var(--pp-madder);
    }
    .standing {
        border-spacing: 0;
    }
    .standing :is(th, td) {
        padding: 5px 8px;
        vertical-align: middle;
        text-align: right;
        white-space: nowrap;
    }
    .standing th:first-child {
        width: 100%;
        max-width: 0;
        text-align: left;
    }
    .standing thead th {
        padding-top: 0;
        color: var(--pp-dim);
        font-size: 14px;
        font-weight: 400;
    }
    .standing tbody :is(th, td) {
        border-top: 1px solid var(--pp-edge);
        font-weight: 400;
    }
    .standing .first :is(th, td) {
        background: var(--pp-wool-high);
    }
    .standing .first th,
    .standing tbody .score {
        font-weight: 700;
    }
    .player {
        display: flex;
        align-items: center;
        gap: 8px;
    }
    .name {
        overflow: hidden;
        text-overflow: ellipsis;
    }
    .stars {
        display: inline-flex;
        align-items: center;
        gap: 3px;
        vertical-align: middle;
        font-size: 15.6px;
        font-weight: 700;
    }
    .stars img {
        max-width: none;
        width: 18px;
        height: 18px;
    }
    .rules {
        display: flex;
        flex-direction: column;
        gap: 8px;
        color: var(--pp-dim);
        font-size: 14px;
        line-height: 1.4;
    }
    @media (max-width: 639px) {
        .verdict > img {
            height: 92px;
        }
        .finding {
            padding: 8px 12px 10px;
        }
    }
</style>
