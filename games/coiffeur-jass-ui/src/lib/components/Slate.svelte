<script lang="ts">
    import { Contract, contractSuit, isJoker } from '@tabletop/coiffeur-jass'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import { contractName, declarationText } from '$lib/utils/contractText.js'
    import { rowAward, rowTallyOf } from '$lib/utils/scoreSheet.js'
    import { initials, netTally, tallyText } from '$lib/utils/tally.js'
    import Board from '$lib/images/slate/board.webp'
    import Grain from '$lib/images/slate/grain.webp'
    import WoodAcross from '$lib/images/slate/wood-across.webp'
    import WoodAlong from '$lib/images/slate/wood-along.webp'
    import ChalkMarks from './ChalkMarks.svelte'
    import ChalkSign from './ChalkSign.svelte'

    // The Coiffeur slate: the points written on the left half, the sticks and potatoes they earned
    // on the right. Its foot holds each player's matches, and the sticks or potatoes they have left.
    const gameSession = getGameSession()
    const sheet = $derived(gameSession.scoreSheet)
    const names = $derived(gameSession.cardNames)
    const columns = $derived.by(() => {
        const players = gameSession.seatsFromMe.map((playerId) => ({
            playerId,
            name: gameSession.getPlayerName(playerId),
            chalk: gameSession.colors.getPlayerBgColorValue(playerId)
        }))
        const letters = initials(players.map((player) => player.name))
        return players.map((player, at) => ({ ...player, initial: letters[at] ?? player.name }))
    })
    const None = { sticks: 0, potatoes: 0 }

    // A Joker's cell names how it was played, once that hand's history is loaded.
    function jokerTitle(written: boolean, playerId: string, contract: Contract) {
        const play = written && isJoker(contract) ? gameSession.jokerPlay(playerId, contract) : undefined
        return play ? declarationText(play, names) : undefined
    }
</script>

<div
    class="frame"
    style:--board="url({Board})"
    style:--grain="url({Grain})"
    style:--across="url({WoodAcross})"
    style:--along="url({WoodAlong})"
>
    <div class="slate">
        <table>
            <thead>
                <tr>
                    <th class="printed" scope="col">Coiffeur-<br />Jass</th>
                    {#each columns as { playerId, name, chalk } (playerId)}
                        <th class="points" scope="col"
                            ><span class="player" style:--chalk={chalk} title={name}>{name}</span
                            ></th
                        >
                    {/each}
                    {#each columns as { playerId, name, initial, chalk } (playerId)}
                        <th class="marks" scope="col" aria-label="{name}: sticks and potatoes"
                            ><span class="player" style:--chalk={chalk} title={name}>{initial}</span
                            ></th
                        >
                    {/each}
                </tr>
            </thead>
            <tbody>
                {#each sheet.rows as row, at (row.contract)}
                    {@const suit = contractSuit(row.contract)}
                    {@const name = contractName(row.contract, names)}
                    {@const ordinal =
                        row.contract === Contract.SecondJoker
                            ? 'II'
                            : isJoker(row.contract)
                              ? 'I'
                              : undefined}
                    <tr class:section={at === 0 || sheet.rows[at - 1]?.value !== row.value}>
                        <th scope="row" title="{name}, worth {row.value}">
                            <span class="contract">
                                <span class="sign" aria-hidden="true">
                                    {#if suit}<ChalkSign
                                            {suit}
                                            style={gameSession.cardStyle}
                                        />{:else}<span class="letter"
                                            >{name.charAt(0)}{#if ordinal}<small class="ordinal"
                                                    >{ordinal}</small
                                                >{/if}</span
                                        >{/if}
                                </span>
                                <span class="name">{name}</span>
                                <span class="value">×{row.value}</span>
                            </span>
                        </th>
                        {#each columns as { playerId } (playerId)}
                            {@const cell = row.cells[playerId]}
                            <td
                                class="points"
                                title={jokerTitle(cell !== undefined, playerId, row.contract)}>{cell?.written ?? ''}</td
                            >
                        {/each}
                        {#if row.tied}
                            <td
                                class="marks tied"
                                colspan={columns.length}
                                title="Tied: this row pays after the last deal">tied</td
                            >
                        {:else}
                            {#each columns as { playerId } (playerId)}
                                <td class="marks">
                                    {#if row.settlement && rowAward(row.settlement, playerId) !== 0}
                                        <ChalkMarks tally={rowTallyOf(row.settlement, playerId)} />
                                    {/if}
                                </td>
                            {/each}
                        {/if}
                    </tr>
                {/each}
            </tbody>
            <tfoot>
                <tr class="section">
                    <th
                        scope="row"
                        title="Left: sticks and potatoes from every trick or no trick. Right: what each player has left once they cancel."
                        >Match</th
                    >
                    {#each columns as { playerId } (playerId)}
                        <td class="points"><ChalkMarks tally={sheet.match[playerId] ?? None} /></td>
                    {/each}
                    {#each columns as { playerId } (playerId)}
                        {@const total = sheet.totals[playerId] ?? None}
                        <td class="marks total">
                            <ChalkMarks tally={netTally(total)} title={tallyText(total)} />
                        </td>
                    {/each}
                </tr>
            </tfoot>
        </table>
    </div>
</div>

<style>
    /* Pine rails between two stiles, as on a Jass slate. The textures are images, and the chalk's
       grain is the board's own colour laid in specks over the writing, so nothing here is a filter
       or a mask (docs/phone-rendering.md). */
    .frame {
        --rail: clamp(14px, 3.4vw, 26px);
        position: relative;
        padding: var(--rail);
        overflow: hidden;
        border-radius: calc(var(--rail) * 0.9);
        background: var(--across) 0 0 / 400px 60px;
    }

    .frame::before,
    .frame::after {
        content: '';
        position: absolute;
        top: 0;
        bottom: 0;
        width: var(--rail);
        background: var(--along) 0 0 / 60px 400px;
    }

    .frame::before {
        left: 0;
        border-right: 1px solid rgb(90 58 24 / 0.45);
    }

    .frame::after {
        right: 0;
        border-left: 1px solid rgb(90 58 24 / 0.45);
    }

    .slate {
        position: relative;
        padding: 6px 10px 12px;
        background: var(--board) 0 0 / 400px 400px;
        border: 2px solid #15181b;
    }

    .slate::after {
        content: '';
        position: absolute;
        inset: 0;
        background: var(--grain) 0 0 / 160px 160px;
        pointer-events: none;
    }

    table {
        --line: 1.5px solid rgb(238 240 236 / 0.75);
        --heavy: 3px solid rgb(238 240 236 / 0.9);
        width: 100%;
        table-layout: fixed;
        border-collapse: collapse;
        font-family: 'Coiffeur Jass Chalk', 'Segoe Print', cursive;
        font-size: 1.6rem;
        line-height: 1;
        color: #f4f5f0;
        /* Thickens the pen's line to a stick of chalk's. */
        -webkit-text-stroke: 0.5px currentColor;
    }

    th,
    td {
        height: 2.05rem;
        padding: 2px 4px;
        text-align: center;
        font-weight: 400;
        border-top: var(--line);
        border-left: var(--line);
    }

    th:first-child {
        width: 9.2rem;
        border-left: none;
        text-align: left;
    }

    thead th {
        height: 2.6rem;
        border-top: none;
    }

    tr.section > * {
        border-top: var(--heavy);
    }

    th.points:nth-child(2),
    td.points:nth-child(2),
    .points + .marks {
        border-left: var(--heavy);
    }

    .printed {
        font-size: 1rem;
        letter-spacing: 0.06em;
        text-transform: uppercase;
        opacity: 0.85;
    }

    .player {
        display: block;
        overflow: hidden;
        padding-bottom: 2px;
        border-bottom: 3px solid var(--chalk);
        font-size: 1.35rem;
        text-overflow: ellipsis;
        white-space: nowrap;
        line-height: 1.15;
    }

    .contract {
        display: flex;
        align-items: center;
        gap: 6px;
    }

    .sign {
        display: grid;
        place-items: center;
        flex: none;
        min-width: 1.35em;
        font-size: 1.4rem;
    }

    .letter {
        white-space: nowrap;
    }

    /* Tells the Jokers apart where the names are hidden. */
    .ordinal {
        display: none;
        margin-left: 0.15em;
        font-size: 0.6em;
    }

    .name {
        flex: 1;
        overflow: hidden;
        font-size: 1.3rem;
        text-overflow: ellipsis;
        white-space: nowrap;
    }

    .value {
        font-size: 1.15rem;
        opacity: 0.85;
    }

    .tied {
        font-size: 1.25rem;
        letter-spacing: 0.1em;
        opacity: 0.75;
    }

    tfoot th,
    tfoot td {
        height: 4.4rem;
        vertical-align: top;
        padding-top: 8px;
    }

    @media (max-width: 640px) {
        .slate {
            padding: 4px 4px 8px;
        }

        table {
            font-size: 1.3rem;
            -webkit-text-stroke-width: 0.35px;
        }

        th,
        td {
            height: 1.9rem;
            padding: 2px;
        }

        th:first-child {
            width: 3.4rem;
        }

        .name {
            display: none;
        }

        .ordinal {
            display: inline;
        }

        .contract {
            gap: 2px;
        }

        .printed {
            font-size: 0.68rem;
            letter-spacing: 0;
        }

        .player {
            font-size: 1.05rem;
        }

        .value {
            font-size: 1rem;
        }

        tfoot th {
            font-size: 1.1rem;
        }

        .marks,
        tfoot td {
            font-size: 0.92rem;
        }
    }
</style>
