<script lang="ts">
    import {
        Bonus,
        BonusOrder,
        Bonuses,
        Contract,
        Contracts,
        isPlayedAtTable
    } from '@tabletop/koenigrufen'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import { bonusGoal } from '$lib/utils/announcementText.js'
    import { referenceRows } from '$lib/utils/bidRows.js'

    // The (?) in the header: every contract and every bonus in one dialog, at any time (playtest).
    const gameSession = getGameSession()
    const contracts = $derived(referenceRows(gameSession.tableRules))
    const bonuses = $derived(
        BonusOrder.filter((bonus) => isPlayedAtTable(bonus, gameSession.tableRules))
    )
    const rufer = Contracts[Contract.Rufer]
    let dialog: HTMLDialogElement | undefined = $state()

    function value(bonus: Bonus, announced: boolean): string {
        const worth = announced ? Bonuses[bonus].announced : Bonuses[bonus].silent
        if (worth === undefined) {
            return '–'
        }
        return bonus === Bonus.Valat ? `game ×${worth}` : String(worth * rufer.win)
    }

    // A click on the backdrop, outside the panel, closes it.
    function onDialogClick(event: MouseEvent) {
        if (event.target === dialog) {
            dialog?.close()
        }
    }
</script>

<button
    type="button"
    class="help"
    aria-label="Contracts and bonuses"
    title="Contracts and bonuses"
    aria-haspopup="dialog"
    onclick={() => dialog?.showModal()}>?</button
>

<dialog
    bind:this={dialog}
    class="reference"
    aria-label="Contracts and bonuses"
    onclick={onDialogClick}
>
    <div class="panel">
        <header>
            <h2>Contracts and bonuses</h2>
            <button
                type="button"
                class="close"
                aria-label="Close"
                onclick={() => dialog?.close()}>×</button
            >
        </header>

        <h3>Contracts</h3>
        <table class="contracts">
            <thead>
                <tr>
                    <th class="num">Value</th>
                    <th>Contract</th>
                    <th>Teams</th>
                    <th>Goal</th>
                    <th>Talon</th>
                </tr>
            </thead>
            <tbody>
                {#each contracts as row (row.key)}
                    <tr>
                        <td class="num">{row.value}</td>
                        <td class="name">
                            {row.name}
                            <span class="meta">{row.teams} · {row.goal} · {row.talon}</span>
                        </td>
                        <td class="wide">{row.teams}</td>
                        <td class="wide">{row.goal}</td>
                        <td class="wide">{row.talon}</td>
                    </tr>
                    <tr class="details">
                        <td></td>
                        <td colspan="4">{row.details}</td>
                    </tr>
                {/each}
            </tbody>
        </table>

        <h3>Bonuses</h3>
        <table class="bonuses">
            <thead>
                <tr>
                    <th>Bonus</th>
                    <th class="num">Silent</th>
                    <th class="num">Announced</th>
                    <th>Goal</th>
                </tr>
            </thead>
            <tbody>
                {#each bonuses as bonus (bonus)}
                    <tr>
                        <td class="name">{Bonuses[bonus].name}</td>
                        <td class="num">{value(bonus, false)}</td>
                        <td class="num">{value(bonus, true)}</td>
                        <td>{bonusGoal(bonus)}</td>
                    </tr>
                {/each}
            </tbody>
        </table>
        <p class="note">
            Silent bonuses score without being announced. Solorufer and Solodreier double every
            bonus but Valat; negative games and Trischaken score none; Farbendreier and Farbensolo
            only Valat and Four Kings. A Valat replaces the game; beside it only announced bonuses
            count, and a failed Valat does not lose them. Kontra, Re and Sub each double what they
            are said on.
        </p>
        {#if gameSession.tableRules.emperorTrick}
            <p class="note">
                Emperor Trick: if Sküs, Mond and Pagat fall in one trick, the Pagat wins it.
            </p>
        {/if}
    </div>
</dialog>

<style>
    .help {
        width: 1.7em;
        height: 1.7em;
        border: 1px solid rgb(242 201 76 / 0.7);
        border-radius: 50%;
        background: none;
        color: #f2c94c;
        font-weight: 700;
        line-height: 1;
        cursor: pointer;
    }

    .help:hover,
    .help:focus-visible {
        background: rgb(242 201 76 / 0.15);
    }

    .reference {
        width: min(900px, calc(100vw - 16px));
        max-width: none;
        max-height: calc(100dvh - 32px);
        margin: auto;
        padding: 0;
        border: 1px solid rgb(242 201 76 / 0.35);
        border-radius: 14px;
        background: rgb(16 28 20);
        color: #f1e7cf;
    }

    .reference::backdrop {
        background: rgb(0 0 0 / 0.55);
    }

    .panel {
        padding: 14px 18px 18px;
        font-size: 0.85rem;
        font-weight: 400;
    }

    header {
        display: flex;
        align-items: center;
        justify-content: space-between;
    }

    h2 {
        font-size: 1.2rem;
        font-weight: 700;
    }

    h3 {
        margin: 14px 0 4px;
        color: #f2c94c;
        font-size: 0.75rem;
        font-weight: 600;
        letter-spacing: 0.08em;
        text-transform: uppercase;
    }

    .close {
        width: 1.6em;
        height: 1.6em;
        border-radius: 50%;
        font-size: 1.2rem;
        line-height: 1;
        opacity: 0.75;
    }

    .close:hover {
        opacity: 1;
        background: rgb(241 231 207 / 0.15);
    }

    table {
        width: 100%;
        border-collapse: collapse;
    }

    th {
        padding: 2px 6px 4px;
        border-bottom: 1px solid rgb(242 201 76 / 0.45);
        color: #f2c94c;
        font-size: 0.7rem;
        font-weight: 600;
        letter-spacing: 0.05em;
        text-align: left;
        text-transform: uppercase;
    }

    td {
        padding: 4px 6px 0;
        vertical-align: baseline;
    }

    .num {
        text-align: right;
        white-space: nowrap;
        font-variant-numeric: tabular-nums;
    }

    .name {
        font-weight: 600;
        white-space: nowrap;
    }

    .contracts tbody tr:not(.details) td {
        border-top: 1px solid rgb(241 231 207 / 0.08);
    }

    .details td {
        padding: 0 6px 5px;
        font-size: 0.78rem;
        opacity: 0.75;
    }

    .bonuses tbody td {
        padding-bottom: 3px;
        border-top: 1px solid rgb(241 231 207 / 0.08);
    }

    .note {
        margin-top: 8px;
        font-size: 0.78rem;
        opacity: 0.75;
    }

    .meta {
        display: none;
    }

    /* On a phone a contract's teams, goal and talon share a line under its name. */
    @media (max-width: 640px) {
        .panel {
            padding: 10px 10px 14px;
            font-size: 0.78rem;
        }

        .contracts thead,
        .contracts .wide {
            display: none;
        }

        .meta {
            display: block;
            font-weight: 400;
            white-space: normal;
        }
    }
</style>
