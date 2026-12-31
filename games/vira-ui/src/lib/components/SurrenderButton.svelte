<script lang="ts">
    import type { Settlement } from '@tabletop/vira'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import { settlementText } from '$lib/utils/contractText.js'

    // Surrender, which asks first: it ends the hand, and the next deal is past undoing.
    let { contract, cost }: { contract: string; cost?: Settlement } = $props()

    const gameSession = getGameSession()
    const id = $props.id()
    const Gap = 6
    const Gutter = 8
    const Width = 300

    let trigger: HTMLButtonElement | undefined = $state()
    let question: HTMLElement | undefined = $state()

    function place(event: ToggleEvent) {
        if (event.newState !== 'open' || !trigger || !question) {
            return
        }
        const button = trigger.getBoundingClientRect()
        const width = Math.min(Width, innerWidth - 2 * Gutter)
        Object.assign(question.style, {
            top: `${button.bottom + Gap}px`,
            left: `${Math.max(Math.min(button.left, innerWidth - Gutter - width), Gutter)}px`,
            width: `${width}px`
        })
    }

    async function surrender() {
        question?.hidePopover()
        await gameSession.surrender()
    }
</script>

<button bind:this={trigger} type="button" class="choice danger" popovertarget={id}>Surrender</button
>
<div
    bind:this={question}
    {id}
    class="question"
    popover="auto"
    role="dialog"
    aria-label="Surrender"
    onbeforetoggle={place}
>
    <p>
        <strong>Surrender {contract}?</strong>
        {#if cost}It {settlementText(cost)}.{/if} The hand ends at once, and you can’t undo it.
    </p>
    <div class="answers">
        <button type="button" class="choice" popovertarget={id} popovertargetaction="hide"
            >Cancel</button
        >
        <button
            type="button"
            class="choice danger strong"
            disabled={gameSession.busy}
            onclick={surrender}>Surrender</button
        >
    </div>
</div>

<style>
    /* As Restart turn's question and the bid menu look. */
    .question {
        position: fixed;
        inset: auto;
        margin: 0;
        padding: 10px 12px;
        border: 1px solid rgb(232 195 90 / 0.45);
        border-radius: 10px;
        background: rgb(13 30 45);
        color: #f1e7cf;
        box-shadow: 0 6px 0 rgb(0 0 0 / 0.35);
        font-size: 0.85rem;
        line-height: 1.4;
    }

    strong {
        display: block;
        color: #e8c35a;
    }

    .answers {
        display: flex;
        justify-content: flex-end;
        gap: 8px;
        margin-top: 10px;
    }
</style>
