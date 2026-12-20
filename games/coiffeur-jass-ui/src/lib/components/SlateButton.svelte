<script lang="ts">
    import { CustomFont } from '@tabletop/frontend-components'
    import PatrickHand from '$lib/fonts/PatrickHand.woff2'
    import Slate from './Slate.svelte'

    // The slate in the header opens the Coiffeur slate over the table. A click elsewhere or Escape
    // closes it.
    const id = $props.id()
    let open = $state(false)
</script>

<CustomFont fontFamily="Coiffeur Jass Chalk" url={PatrickHand} format="woff2" />

<button
    type="button"
    class="header-button"
    popovertarget={id}
    aria-label="Slate"
    title="Slate: the score in sticks and potatoes"
    aria-haspopup="dialog"
    aria-expanded={open}
>
    <svg viewBox="0 0 24 24" aria-hidden="true">
        <!-- A slate with a five-bar tally. -->
        <rect x="3" y="4" width="18" height="16" rx="2"></rect>
        <path d="M7.5 8.5V15.5M10.5 8.5V15.5M13.5 8.5V15.5M16.5 8.5V15.5M6 14L18 10"></path>
    </svg>
</button>

<div
    {id}
    class="slate-popover"
    popover="auto"
    role="dialog"
    aria-label="Slate"
    onbeforetoggle={(event) => (open = event.newState === 'open')}
>
    {#if open}<Slate />{/if}
    <button
        type="button"
        class="close"
        aria-label="Close the slate"
        popovertarget={id}
        popovertargetaction="hide">×</button
    >
</div>

<style>
    .slate-popover {
        width: min(720px, calc(100vw - 12px));
        max-height: calc(100dvh - 16px);
        margin: auto;
        padding: 0;
        overflow: auto;
        border: none;
        background: none;
        font-weight: 400;
    }

    .slate-popover::backdrop {
        background: rgb(0 0 0 / 0.5);
    }

    .close {
        position: absolute;
        top: 0;
        right: 2px;
        width: clamp(24px, 3.4vw, 30px);
        height: clamp(24px, 3.4vw, 30px);
        color: #4a2f12;
        font-size: 1.3rem;
        font-weight: 700;
        line-height: 1;
        cursor: pointer;
    }
</style>
