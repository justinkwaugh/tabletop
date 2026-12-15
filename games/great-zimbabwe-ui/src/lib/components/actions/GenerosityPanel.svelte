<script lang="ts">
    import { GodId, isBid, isPassBid } from '@tabletop/great-zimbabwe'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import { godArt, plaqueArt, shadipinyiPlaqueArt } from '$lib/utils/art.js'
    import { ordinal } from '$lib/utils/describe.js'
    import Cattle from '../Cattle.svelte'
    import ActionLine from '../cards/ActionLine.svelte'
    import PowerNote from '../cards/PowerNote.svelte'

    const session = getGameSession()
    const gameState = $derived(session.gameState)
    const generosity = $derived(gameState.generosity)

    const plaques = $derived(
        (generosity?.plaques ?? []).map((plaque) => {
            const passedAt =
                plaque.playerId !== undefined
                    ? (generosity?.passed.indexOf(plaque.playerId) ?? -1)
                    : -1
            const ownerId = plaque.playerId ?? gameState.adoredGod(GodId.Shadipinyi)?.playerId
            return {
                id: plaque.id,
                name: plaque.playerId ? session.nameOf(plaque.playerId) : 'Shadipinyi',
                art: plaque.playerId
                    ? plaqueArt(session.colors.getPlayerColor(plaque.playerId))
                    : shadipinyiPlaqueArt(),
                owner: plaque.playerId ? undefined : session.nameOf(ownerId),
                cattle: plaque.cattle,
                next: plaque.id === generosity?.nextPlaqueId,
                giving: plaque.playerId !== undefined && plaque.playerId === session.giverId,
                place: passedAt >= 0 ? gameState.players.length - passedAt : undefined,
                highBid:
                    plaque.playerId !== undefined && plaque.playerId === session.highBid?.playerId
                        ? session.highBid.amount
                        : undefined
            }
        })
    )

    // On your own turn only a bid or pass of these gifts is news; an older deed is not.
    const lastBid = $derived.by(() => {
        const action = session.latestStoriedAction
        return isBid(action) || isPassBid(action) ? action : undefined
    })

    const minimum = $derived(session.minimumGift ?? 1)
    const largest = $derived(session.largestGift)
    const amount = $derived(session.giftAmount)
    const myCattle = $derived(session.myPlayerId ? gameState.cattle(session.myPlayerId) : undefined)
    const notes = $derived(session.giftNotes(amount))
    const afterGift = $derived(session.cattleAfterGift(amount))
    const afterAja = $derived(session.cattleAfterGift(amount, true))
    const afterPass = $derived(session.cattleAfterGift(0))
</script>

<div class="generosity">
    <ol class="queue" aria-label="The queue of plaques">
        {#each plaques as plaque (plaque.id)}
            <li class:passed={plaque.place !== undefined} class:giving={plaque.giving}>
                <div class="plaque">
                    {#if plaque.art}<img src={plaque.art} alt="" />{/if}
                    <span class="name">{plaque.name}</span>
                    <span class="held"><Cattle count={plaque.cattle} /></span>
                    <span class="note">
                        {#if plaque.place !== undefined}
                            plays {ordinal(plaque.place)}
                        {:else if plaque.owner}
                            for {plaque.owner}
                        {:else if plaque.giving}
                            to bid
                        {:else if plaque.highBid !== undefined}
                            <span class="high" data-testid="gz-high-bid"
                                ><span class="word">high&nbsp;</span>bid <Cattle
                                    count={plaque.highBid}
                                /></span
                            >
                        {/if}
                    </span>
                </div>
                {#if plaque.next}<span class="next" title="Receives the next head of cattle"
                    ></span>{/if}
            </li>
        {/each}
    </ol>

    {#if session.giving}
        {#if lastBid}
            <p class="last leads"><ActionLine action={lastBid} /></p>
        {/if}
        <div class="controls">
            <span class="stepper" role="group" aria-label="How much to bid">
                <button
                    type="button"
                    class="step"
                    aria-label="Bid less"
                    disabled={amount <= minimum}
                    onclick={() => session.chooseGift(amount - 1)}>−</button
                >
                <span class="amount gz-display">{amount}</span>
                <button
                    type="button"
                    class="step"
                    aria-label="Bid more"
                    disabled={amount >= largest}
                    onclick={() => session.chooseGift(amount + 1)}>+</button
                >
            </span>
            <button
                type="button"
                class="gz-button give"
                data-testid="gz-give"
                aria-label={afterGift === undefined
                    ? `Bid ${amount} cattle`
                    : `Bid ${amount} cattle, to end with ${afterGift}`}
                disabled={!session.canAct || amount > largest}
                onclick={() => session.give(amount)}
            >
                <span>Bid {amount}</span>
                {#if afterGift !== undefined}
                    <span class="after">end with <Cattle count={afterGift} /></span>
                {/if}
            </button>
            {#if session.ajaOpen}
                <button
                    type="button"
                    class="gz-button quiet give carded"
                    aria-label={afterAja === undefined
                        ? `Bid ${amount} on Aja`
                        : `Bid ${amount} on Aja, to end with ${afterAja}`}
                    disabled={!session.canAct || amount > largest}
                    onclick={() => session.give(amount, true)}
                >
                    <img src={godArt(GodId.Aja)} alt="" />
                    <span>Bid {amount} on Aja</span>
                    {#if afterAja !== undefined}
                        <span class="after">end with <Cattle count={afterAja} /></span>
                    {/if}
                </button>
            {/if}
            <button
                type="button"
                class="gz-button quiet"
                disabled={!session.canAct}
                onclick={() => session.passGift()}>Pass</button
            >
        </div>
        {#if notes.length > 0}
            <div class="powers">
                {#each notes as note (note.key)}
                    <PowerNote {note} />
                {/each}
            </div>
        {/if}
        <p class="hint">
            Bid at least {minimum}. You hold {myCattle ?? 0} cattle{afterPass !== undefined &&
            afterPass !== myCattle
                ? `, ${afterPass} with your plaque`
                : ''}{session.ajaOpen
                ? '. A bid on Aja lies on her card, not the plaques, and comes back with your revenues'
                : ''}. The last to pass plays first.
        </p>
    {:else if session.giverId}
        {#if session.latestStoriedAction}
            <p class="last"><ActionLine action={session.latestStoriedAction} /></p>
        {/if}
        <p class="hint">
            {session.nameOf(session.giverId)} must bid at least {minimum} cattle or pass.
        </p>
    {/if}
</div>

<style>
    .generosity {
        display: flex;
        flex-direction: column;
        gap: 6px;
        padding: 8px 12px 9px;
    }
    .queue {
        display: flex;
        justify-content: safe center;
        gap: 6px;
        margin: 0;
        padding: 0;
        list-style: none;
        overflow-x: auto;
    }
    li {
        position: relative;
        display: flex;
        flex: 1 1 0;
        min-width: 118px;
        max-width: 210px;
        padding: 4px 8px 4px 4px;
        border: 2px solid var(--gz-edge);
        border-radius: 6px;
        background: var(--gz-earth-high);
        line-height: 1.15;
        container-type: inline-size;
    }
    /* The note keeps its line when it is empty, so the cattle never shift as notes come and go. */
    .plaque {
        display: grid;
        flex: 1;
        grid-template-columns: auto minmax(0, 1fr) auto;
        grid-template-areas:
            'art name held'
            'art note held';
        align-items: center;
        column-gap: 7px;
        min-width: 0;
    }
    /* A plaque too narrow to hold a name beside its art stands its parts one over another. */
    @container (max-width: 172px) {
        .plaque {
            grid-template-columns: minmax(0, 1fr);
            grid-template-areas:
                'art'
                'name'
                'held'
                'note';
            justify-items: center;
            row-gap: 1px;
        }
        .name,
        .note {
            box-sizing: border-box;
            max-width: 100%;
        }
    }
    li.giving {
        border-color: var(--gz-ochre);
    }
    li.passed {
        opacity: 0.6;
    }
    img {
        grid-area: art;
        width: 38px;
        height: 38px;
        border-radius: 3px;
        object-fit: cover;
    }
    .name {
        grid-area: name;
        align-self: end;
        font-size: 13.5px;
        font-weight: 700;
        white-space: nowrap;
        overflow: hidden;
        text-overflow: ellipsis;
    }
    .note {
        grid-area: note;
        align-self: start;
        min-height: 13px;
        font-size: 11.5px;
        color: var(--gz-bone-dim);
        white-space: nowrap;
        overflow: hidden;
        text-overflow: ellipsis;
    }
    .held {
        grid-area: held;
        display: flex;
        align-items: center;
        gap: 3px;
        font-family: var(--gz-display);
        font-size: 19px;
        font-weight: 700;
    }
    .next {
        position: absolute;
        top: -2px;
        left: 50%;
        width: 0;
        height: 0;
        margin-left: -7px;
        border: 7px solid transparent;
        border-top-color: var(--gz-ochre);
    }
    .controls {
        display: flex;
        flex-wrap: wrap;
        gap: 8px;
        align-items: stretch;
        justify-content: center;
        margin-top: 6px;
    }
    /* The stepper and the buttons stand at one height on every row. */
    .controls > :global(*) {
        min-height: 40px;
    }
    /* One control: less, the amount, more. */
    .stepper {
        display: inline-flex;
        align-items: stretch;
        border: 2px solid var(--gz-edge);
        border-radius: 6px;
        background: var(--gz-earth-high);
        overflow: hidden;
    }
    .step {
        width: 36px;
        color: var(--gz-bone);
        font-size: 20px;
        font-weight: 700;
        line-height: 1;
        cursor: pointer;
    }
    .step:hover:not(:disabled) {
        background: var(--gz-edge);
    }
    .step:disabled {
        opacity: 0.35;
        cursor: not-allowed;
    }
    .amount {
        display: flex;
        align-items: center;
        justify-content: center;
        min-width: 42px;
        border-inline: 2px solid var(--gz-edge);
        background: var(--gz-char);
        font-size: 22px;
    }
    /* The rule stands midway between the gift and what it leaves, whatever the engine makes of
       a gap inside a button. */
    .give {
        gap: 0;
        padding-inline: 12px;
    }
    .after {
        display: inline-flex;
        align-items: center;
        gap: 0.3em;
        align-self: stretch;
        margin-left: 9px;
        padding-left: 9px;
        border-left: 2px solid rgb(36 22 8 / 0.35);
        font-weight: 500;
        white-space: nowrap;
    }
    .quiet .after {
        border-left-color: var(--gz-edge);
    }
    /* The bid to beat is a badge in its bidder's note, which is otherwise empty: a high bidder is
       neither to bid nor out. Bone, as red is for VR. */
    .high {
        display: inline-block;
        vertical-align: top;
        padding: 0 5px;
        border-radius: 4px;
        background: var(--gz-bone);
        color: #17110e;
        font-size: 11px;
        font-weight: 700;
        line-height: 13px;
        white-space: nowrap;
    }
    /* A plaque as narrow as a phone's says only "bid", so the amount is never cut off. */
    @container (max-width: 100px) {
        .high .word {
            display: none;
        }
    }
    .powers {
        display: flex;
        flex-wrap: wrap;
        gap: 4px 16px;
        justify-content: center;
    }
    .carded {
        padding-left: 4px;
    }
    .carded img {
        margin-right: 6px;
        width: 26px;
        height: 26px;
        border-radius: 3px;
        object-fit: cover;
        object-position: 50% 40%;
    }
    /* The latest bid or pass is the news, so it leads: above the controls on your turn, above the
       hint while waiting. */
    .last {
        margin: 0;
        font-size: 16px;
        font-weight: 600;
        line-height: 1.3;
        color: var(--gz-bone);
        text-align: center;
    }
    /* Over the controls the line takes their margin, half above and half below, to sit midway
       between the plaques and the controls. */
    .last.leads {
        margin-block: 3px;
    }
    .last.leads + .controls {
        margin-top: 0;
    }
    .hint {
        margin: 0;
        font-size: 12.5px;
        color: var(--gz-bone-dim);
        text-align: center;
    }
    @media (max-width: 639px) {
        .generosity {
            padding: 6px 6px 7px;
        }
        .queue {
            gap: 4px;
            overflow-x: visible;
        }
        li {
            min-width: 0;
            padding: 4px 2px 3px;
            border-width: 1.5px;
        }
        img {
            width: 30px;
            height: 30px;
        }
        .name {
            font-size: 11.5px;
        }
        .note {
            min-height: 12px;
            padding-inline: 2px;
            font-size: 10.5px;
        }
        .high {
            padding: 0 4px;
            font-size: 10px;
            line-height: 12px;
        }
        .held {
            font-size: 16px;
        }
        .controls {
            gap: 6px;
            margin-top: 3px;
        }
        .last.leads {
            margin-block: 1.5px;
        }
        .controls .gz-button {
            padding-inline: 10px;
        }
        .controls .give {
            padding-inline: 9px;
        }
        .step {
            width: 30px;
        }
        .amount {
            min-width: 32px;
        }
        .after {
            margin-left: 7px;
            padding-left: 7px;
        }
    }
</style>
