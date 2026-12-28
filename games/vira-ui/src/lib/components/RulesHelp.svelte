<script lang="ts">
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import { signed } from '$lib/utils/contractText.js'
    import { poolRows, rulesSections } from '$lib/utils/rulesText.js'
    import TermLines from './TermLines.svelte'

    // The rules reminder under the header's "?" (after Coiffeur Jass's), in the labelled lines the
    // contracts and the hand summary use. Escape or a click elsewhere closes it.
    const gameSession = getGameSession()
    const game = $derived(gameSession.gameState)
    const sections = $derived(rulesSections({ tringel: game.tringel, totalDeals: game.totalDeals }))
    const pool = $derived(poolRows({ tringel: game.tringel }))

    const id = $props.id()
    const Gap = 6
    const Width = 480
    const MaxHeight = 640
    const MinHeight = 160

    let trigger: HTMLButtonElement | undefined = $state()
    let panel: HTMLElement | undefined = $state()
    let open = $state(false)

    // Hangs the pane under its button, its right edge on the button's where there is room.
    function place() {
        if (!trigger || !panel) {
            return
        }
        const button = trigger.getBoundingClientRect()
        const top = button.bottom + Gap
        const width = Math.min(Width, innerWidth - 2 * Gap)
        const room = Math.max(innerHeight - top - Gap, MinHeight)
        Object.assign(panel.style, {
            top: `${top}px`,
            left: `${Math.max(button.right - width, Gap)}px`,
            width: `${width}px`,
            maxHeight: `${Math.min(room, MaxHeight)}px`
        })
    }

    function onBeforeToggle(event: ToggleEvent) {
        open = event.newState === 'open'
        if (open) {
            place()
        }
    }

    // Keeps the pane under its button when the page or a panel around the game scrolls.
    function followScrolling() {
        const follow = () => open && place()
        addEventListener('scroll', follow, { capture: true, passive: true })
        return () => removeEventListener('scroll', follow, { capture: true })
    }
</script>

<svelte:window onresize={() => open && place()} />

<button
    bind:this={trigger}
    type="button"
    class="header-button"
    popovertarget={id}
    aria-label="Rules reminder"
    title="Rules reminder"
    aria-haspopup="dialog"
    aria-expanded={open}>?</button
>

<div
    bind:this={panel}
    {id}
    class="rules"
    popover="auto"
    role="dialog"
    aria-label="Rules reminder"
    onbeforetoggle={onBeforeToggle}
    {@attach followScrolling}
>
    {#if open}
        {#each sections as { title, lines, poolTable } (title)}
            <section>
                <h2>{title}</h2>
                <TermLines {lines} />
                {#if poolTable}
                    <table>
                        <thead>
                            <tr>
                                <th rowspan="2" class="what">Pool, in betar</th>
                                <th colspan="3" scope="colgroup">Without omköp</th>
                                <th colspan="3" scope="colgroup" class="second">After omköp</th>
                            </tr>
                            <tr>
                                {#each ['first', 'second'] as exchange (exchange)}
                                    <th scope="col" class={exchange}>Won</th>
                                    <th scope="col">Lost</th>
                                    <th scope="col">Cod.</th>
                                {/each}
                            </tr>
                        </thead>
                        <tbody>
                            {#each pool as { label, first, second } (label)}
                                <tr>
                                    <th scope="row">{label}</th>
                                    <td>{signed(first.won)}</td>
                                    <td>{signed(-first.lost)}</td>
                                    <td>{signed(-first.codille)}</td>
                                    <td class="second">{second ? signed(second.won) : '•'}</td>
                                    <td>{second ? signed(-second.lost) : '•'}</td>
                                    <td>{second ? signed(-second.codille) : '•'}</td>
                                </tr>
                            {/each}
                        </tbody>
                    </table>
                {/if}
            </section>
        {/each}
    {/if}
</div>

<style>
    .rules {
        --label-width: 5.6em;
        --line-gap: 0.3em;
        position: fixed;
        inset: auto;
        box-sizing: border-box;
        margin: 0;
        padding: 10px 16px 14px;
        overflow-y: auto;
        overscroll-behavior: contain;
        border: 1px solid rgb(232 195 90 / 0.45);
        border-radius: 10px;
        background: rgb(13 30 45);
        color: #f1e7cf;
        box-shadow: 0 6px 0 rgb(0 0 0 / 0.35);
        font-size: 0.9rem;
        font-weight: 400;
        line-height: 1.35;
        text-align: left;
    }

    section + section {
        margin-top: 14px;
    }

    h2 {
        margin: 0 0 6px;
        padding-bottom: 3px;
        border-bottom: 1px solid rgb(232 195 90 / 0.45);
        color: #e8c35a;
        font-size: 1.1em;
        font-weight: 600;
    }

    table {
        width: 100%;
        margin-top: 8px;
        border-collapse: collapse;
        font-variant-numeric: tabular-nums;
    }

    th,
    td {
        padding: 2px 4px;
        font-weight: 400;
        text-align: center;
    }

    th {
        color: #e8c35a;
    }

    .what,
    tbody th {
        padding-left: 0;
        text-align: left;
    }

    .what {
        vertical-align: bottom;
    }

    tbody tr {
        border-top: 1px solid rgb(241 231 207 / 0.12);
    }

    /* A line parts the first exchange from omköp. */
    .second {
        border-left: 1px solid rgb(232 195 90 / 0.45);
    }
</style>
