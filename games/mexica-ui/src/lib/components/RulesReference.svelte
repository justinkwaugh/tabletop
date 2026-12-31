<script lang="ts">
    import {
        BASE_AP,
        BRIDGE_COUNT,
        FIRST_PERIOD_DISTRICTS,
        neutralTemplesFromConfig,
        PALACE_BONUS,
        TELEPORT_COST,
        TOKENS_TAKEN_PER_TURN,
        DISTRICT_SIZES
    } from '@tabletop/mexica'
    import type { Attachment } from 'svelte/attachments'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import Fret from './Fret.svelte'
    import PieceIcon, { type TurnPiece } from './PieceIcon.svelte'
    import { popoverNearAnchor, type PopoverPlace } from './popoverNearAnchor.js'

    // A (?) beside the View options that opens a short rules reference.
    const session = getGameSession()
    const uid = $props.id()
    const id = `mx-rules-${uid}`
    const WIDTH = 440

    const neutral = $derived(
        session.gameState.players.length === 2 && neutralTemplesFromConfig(session.game.config)
    )

    let chip: HTMLButtonElement | undefined = $state()
    let text: HTMLDivElement | undefined = $state()
    let place: PopoverPlace = $state({ left: 0, top: 0, maxHeight: 0 })

    function prepare(event: ToggleEvent) {
        if (event.newState === 'open' && chip) place = popoverNearAnchor(chip, WIDTH)
    }

    // Safari focuses no scroller by itself, so the keys would not scroll the text.
    function focusText(event: ToggleEvent) {
        if (event.newState === 'open') text?.focus({ preventScroll: true })
    }

    // Placed again as the screen changes size or turns, so the end of the text stays on it.
    const keepOnScreen: Attachment<HTMLElement> = (panel) => {
        const replace = () => {
            if (chip && panel.matches(':popover-open')) place = popoverNearAnchor(chip, WIDTH)
        }
        const view = window.visualViewport ?? window
        view.addEventListener('resize', replace)
        return () => view.removeEventListener('resize', replace)
    }

    // Full screen's dialog takes Escape to leave full screen before the popover can close on it.
    const closeOnEscapeFirst: Attachment<HTMLElement> = (panel) => {
        const escape = (event: KeyboardEvent) => {
            if (event.key !== 'Escape' || !panel.matches(':popover-open')) return
            event.preventDefault()
            event.stopPropagation()
            panel.hidePopover()
        }
        window.addEventListener('keydown', escape, true)
        return () => window.removeEventListener('keydown', escape, true)
    }

    type Cost = { piece?: TurnPiece; deed: string; cost: string; note?: string }
    const costs: Cost[] = [
        { deed: 'Move 1 space', cost: '1 AP', note: 'Bridges are entered only from their ends.' },
        {
            deed: 'Travel by canoe',
            cost: '1 AP per bridge',
            note: 'Along canals and the lake, for each bridge you reach or pass under.'
        },
        { deed: 'Teleport', cost: `${TELEPORT_COST} AP`, note: 'To any empty space or bridge.' },
        {
            piece: 'canal',
            deed: 'Place a canal',
            cost: '1 AP',
            note: 'Single or double. Not on the palace or in a founded district.'
        },
        { piece: 'bridge', deed: 'Place a bridge', cost: '1 AP', note: 'Across a canal.' },
        {
            piece: 'bridge',
            deed: 'Move a bridge',
            cost: '1 AP',
            note: `Only once all ${BRIDGE_COUNT} are placed, and not one a Pilli Mexica stands on.`
        },
        {
            piece: 3,
            deed: 'Build a temple',
            cost: '1 AP per level',
            note: 'In the district your Pilli Mexica is in.'
        },
        {
            piece: 'token',
            deed: 'Save an action token',
            cost: '1 AP',
            note: `Up to ${TOKENS_TAKEN_PER_TURN} a turn.`
        },
        { deed: 'Found a district', cost: 'Free', note: 'See below.' }
    ]
</script>

<button
    bind:this={chip}
    type="button"
    class="chip"
    popovertarget={id}
    aria-label="Rules reference"
    title="Rules reference">?</button
>
<div
    {id}
    class="rules"
    role="dialog"
    aria-label="Rules reference"
    popover="auto"
    onbeforetoggle={prepare}
    ontoggle={focusText}
    {@attach closeOnEscapeFirst}
    {@attach keepOnScreen}
    style:left="{place.left}px"
    style:top={place.top === undefined ? undefined : `${place.top}px`}
    style:bottom={place.bottom === undefined ? undefined : `${place.bottom}px`}
    style:max-height="{place.maxHeight}px"
    style:width="min({WIDTH}px, 100vw - 16px)"
>
    <div class="frieze"><Fret height={8} /></div>
    <div class="body" tabindex="-1" bind:this={text}>
        <section>
            <h3>Goal</h3>
            <p>
                Build temples in the island's districts to score points. Scoring happens at the end
                of each of the two phases. The most points wins. A tie goes to the player with more
                action tokens, and if still tied, the players share the win.
            </p>
        </section>
        <section>
            <h3>Your turn</h3>
            <p>
                You have {BASE_AP} action points (AP) to spend in any order. Unspent AP are lost, but
                you can save some as action tokens for a later turn.
            </p>
            <table>
                <tbody>
                    {#each costs as { piece, deed, cost, note } (deed)}
                        <tr>
                            <td class="piece"
                                >{#if piece !== undefined}<PieceIcon {piece} size={22} />{/if}</td
                            >
                            <td>
                                <span class="deed">{deed}</span>
                                {#if note}<span class="note">{note}</span>{/if}
                            </td>
                            <td class="cost">{cost}</td>
                        </tr>
                    {/each}
                </tbody>
            </table>
            <p class="aside">
                Choose a space and your Pilli Mexica takes the cheapest route there.
            </p>
        </section>
        <section>
            <h3>Founding a district</h3>
            <p>
                A district is an area of land enclosed by water. You can found one when your Pilli
                Mexica is inside it and a calpulli token of the same size is on display. Place the
                token on an empty space in the district. You score the token's middle number, and
                every other player with a Pilli Mexica in the district scores its small number.
            </p>
        </section>
        <section>
            <h3>Phases</h3>
            <p>
                Phase 1 uses {FIRST_PERIOD_DISTRICTS} calpulli tokens, and you may build 9 of your temples:
                three of level 1, three of level 2, two of level 3 and one of level 4. Phase 2 uses the
                other {DISTRICT_SIZES.length - FIRST_PERIOD_DISTRICTS} tokens and the rest of your temples.
            </p>
            <p>
                Tokens that no longer fit any district are removed from the display. A phase ends
                after the round in which the display empties and someone has built every temple
                allowed. It also ends if every player passes for a full round.
            </p>
        </section>
        <section>
            <h3>Scoring</h3>
            <p>At the end of each phase:</p>
            <ul>
                <li>
                    Each founded district awards the token's three numbers to the players with the
                    most, second most and third most temple levels in it. You need at least 1 level
                    to place.
                </li>
                <li>
                    Tied players each score the full points for their place, and the places below
                    are skipped.
                </li>
                <li>
                    A Pilli Mexica on one of the palace's 4 starting spaces scores {PALACE_BONUS}.
                </li>
            </ul>
            <p>
                At the end of the game, unfounded districts score too, as if they had a token of
                their size.
            </p>
        </section>
        <section>
            <h3>First round</h3>
            <p>
                Until everyone has had their first turn, you can't trap another player's Pilli
                Mexica. It must still be able to move 1 space and reach the largest district on foot
                or by canoe.
            </p>
        </section>
        {#if neutral}
            <section>
                <h3>Two players</h3>
                <p>
                    10 neutral temples start on the board. They compete for places but never score.
                </p>
            </section>
        {/if}
    </div>
</div>

<style>
    /* Half of the stone it shares with the View options button. */
    .chip {
        display: flex;
        align-items: center;
        justify-content: center;
        width: 32px;
        height: 32px;
        border-radius: 6px;
        color: inherit;
        font-family: var(--mx-display);
        font-size: 17px;
        line-height: 1;
    }

    .rules {
        position: fixed;
        inset: auto;
        margin: 0;
        padding: 0;
        overflow: hidden;
        border: 3px solid var(--mx-brick);
        border-radius: 7px;
        background: var(--mx-plaster) var(--mx-plaster-image) 0 0 / 320px;
        color: var(--mx-ink);
        font-family: var(--mx-body);
        font-size: 15px;
        font-weight: 500;
        line-height: 1.38;
        text-align: left;
        box-shadow: 0 6px 18px rgb(3 38 60 / 0.4);
    }

    /* Its own column, so the frieze stays clear of the text's scroll and its bounce. */
    .rules:popover-open {
        display: flex;
        flex-direction: column;
    }

    .frieze {
        flex-shrink: 0;
        padding: 3px 0;
        background: var(--mx-brick);
        color: rgb(255 240 225 / 0.6);
    }

    .body {
        min-height: 0;
        overflow-y: auto;
        overscroll-behavior: contain;
        padding: 8px 14px 12px;
    }

    .body:focus {
        outline: none;
    }

    .body:focus-visible {
        outline: 2px solid var(--mx-brick);
        outline-offset: -4px;
    }

    section + section {
        margin-top: 10px;
    }

    h3 {
        margin-bottom: 3px;
        padding-bottom: 1px;
        border-bottom: 1px solid var(--mx-panel-rule);
        font-family: var(--mx-display);
        font-size: 17px;
        font-weight: 400;
    }

    table {
        width: 100%;
        margin-top: 6px;
        border-collapse: collapse;
    }

    tr + tr td {
        border-top: 1px solid color-mix(in srgb, var(--mx-panel-rule), transparent 50%);
    }

    td {
        padding: 3px 0;
        vertical-align: top;
    }

    .piece {
        width: 30px;
    }

    .deed {
        font-weight: 700;
    }

    .note {
        display: block;
        color: var(--mx-ink-quiet);
        font-size: 0.93em;
        line-height: 1.3;
    }

    p + p {
        margin-top: 5px;
    }

    ul {
        margin: 4px 0 5px;
        padding-left: 18px;
        list-style: disc;
    }

    li + li {
        margin-top: 3px;
    }

    .cost {
        padding-left: 10px;
        font-weight: 700;
        text-align: right;
        white-space: nowrap;
    }

    .aside {
        margin-top: 4px;
        color: var(--mx-ink-quiet);
    }

    @media (max-width: 359px) {
        .rules {
            font-size: 14px;
        }

        .body {
            padding: 6px 10px 10px;
        }
    }
</style>
