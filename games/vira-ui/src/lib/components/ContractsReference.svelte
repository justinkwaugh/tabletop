<script lang="ts">
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import { bidTable } from '$lib/utils/bidTable.js'
    import { contractTerms } from '$lib/utils/contractSummary.js'
    import TermLines from './TermLines.svelte'

    // The (?) in the header: every contract the game offers, in the order of the bid table's ranks,
    // with its group and its terms, at any time (after Königrufen's).
    const gameSession = getGameSession()
    const rows = $derived(
        bidTable({ tringel: gameSession.gameState.tringel })
            .flatMap((group) => group.rows.map((row) => ({ ...row, group: group.title })))
            .sort((a, b) => a.rank - b.rank)
    )
    let dialog: HTMLDialogElement | undefined = $state()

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
    aria-label="Contracts"
    title="Contracts"
    aria-haspopup="dialog"
    onclick={() => dialog?.showModal()}>?</button
>

<dialog bind:this={dialog} class="reference" aria-label="Contracts" onclick={onDialogClick}>
    <div class="panel">
        <div class="top">
            <span class="title">Contracts, lowest first</span>
            <button type="button" class="close" aria-label="Close" onclick={() => dialog?.close()}
                >✕</button
            >
        </div>
        <ol>
            {#each rows as row (row.contract)}
                {@const terms = contractTerms(row.contract)}
                <li>
                    <div class="heading">
                        <span class="rank">{row.rank}</span>
                        <span class="name">{terms.title}</span>
                        <span class="group">{row.group}</span>
                    </div>
                    <div class="terms"><TermLines lines={terms.lines} /></div>
                </li>
            {/each}
        </ol>
    </div>
</dialog>

<style>
    .help {
        display: grid;
        place-items: center;
        width: 30px;
        height: 30px;
        border: 1.5px solid #e8c35a;
        border-radius: 999px;
        color: #e8c35a;
        font-size: 1rem;
        font-weight: 700;
    }

    .reference {
        width: min(720px, calc(100vw - 16px));
        max-height: calc(100dvh - 32px);
        margin: auto;
        padding: 0;
        border: 1px solid rgb(232 195 90 / 0.45);
        border-radius: 10px;
        background: rgb(13 30 45);
        color: #f1e7cf;
        box-shadow: 0 6px 0 rgb(0 0 0 / 0.35);
    }

    .reference::backdrop {
        background: rgb(0 0 0 / 0.45);
    }

    .panel {
        padding: 10px 14px 6px;
        font-weight: 400;
        font-size: 0.85rem;
        line-height: 1.35;
    }

    .top {
        position: sticky;
        top: -10px;
        display: flex;
        align-items: center;
        justify-content: space-between;
        margin: -10px -14px 6px;
        padding: 10px 14px 6px;
        background: rgb(13 30 45);
        border-bottom: 1px solid rgb(232 195 90 / 0.45);
    }

    .title {
        color: #e8c35a;
        font-size: 0.95rem;
        font-weight: 600;
    }

    .close {
        padding: 0 6px;
        font-size: 1rem;
        opacity: 0.8;
    }

    ol {
        margin: 0;
        padding: 0;
        list-style: none;
    }

    li {
        padding: 6px 0;
        border-bottom: 1px solid rgb(241 231 207 / 0.08);
    }

    .heading {
        display: flex;
        align-items: baseline;
        gap: 8px;
        margin-bottom: 2px;
    }

    .rank {
        min-width: 1.6rem;
        color: rgb(241 231 207 / 0.6);
        font-variant-numeric: tabular-nums;
        text-align: right;
    }

    .name {
        color: #e8c35a;
        font-weight: 600;
    }

    .group {
        color: rgb(241 231 207 / 0.6);
        font-size: 0.75rem;
        letter-spacing: 0.06em;
        text-transform: uppercase;
    }

    .terms {
        margin-left: 2.1rem;
    }

    .help:hover {
        background: rgb(232 195 90 / 0.15);
    }

    @media (max-width: 640px) {
        .help {
            width: 24px;
            height: 24px;
            font-size: 0.85rem;
        }

        .panel {
            font-size: 0.8rem;
        }
    }
</style>
