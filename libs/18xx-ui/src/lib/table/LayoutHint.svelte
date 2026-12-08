<script lang="ts">
    let { onShow, onDismiss }: { onShow: () => void; onDismiss: () => void } = $props()
    const id = $props.id()
</script>

<div class="layout-hint" role="region" aria-labelledby="{id}-title" aria-describedby="{id}-text">
    <strong id="{id}-title">Arrange the table your way</strong>
    <p id="{id}-text">Pick one of the layouts here, or drag tabs and dividers to make your own.</p>
    <div class="buttons">
        <button class="primary" onclick={onShow}>See the layouts</button>
        <button onclick={onDismiss}>Got it</button>
    </div>
</div>

<style>
    .layout-hint {
        --pointer-size: 12px;
        position: absolute;
        z-index: 20;
        top: calc(100% + 9px);
        right: 4px;
        box-sizing: border-box;
        width: 290px;
        padding: 12px 14px;
        border: 1px solid var(--rail-focus, #9e7752);
        border-radius: 8px;
        background: var(--rail-surface-raised, #fffaf3);
        color: var(--rail-text, #5e4937);
        box-shadow: 0 6px 18px var(--rail-shadow, #00000033);
        font-size: 13px;
        line-height: 19px;
        white-space: normal;
    }
    .layout-hint::before {
        content: '';
        position: absolute;
        top: calc(var(--pointer-size) / -2 - 1px);
        right: 5px;
        box-sizing: border-box;
        width: var(--pointer-size);
        height: var(--pointer-size);
        border: 1px solid var(--rail-focus, #9e7752);
        border-right: 0;
        border-bottom: 0;
        background: inherit;
        transform: rotate(45deg);
    }
    strong {
        font-size: 14px;
    }
    p {
        margin: 3px 0 10px;
    }
    .buttons {
        display: flex;
        gap: 8px;
    }
    button {
        padding: 4px 10px;
        border: 1px solid var(--rail-border, #b8a995);
        border-radius: 4px;
        background: transparent;
        color: inherit;
        font: inherit;
        cursor: pointer;
    }
    button:hover {
        background: var(--rail-hover, #ffffff66);
    }
    button:focus-visible {
        outline: 2px solid var(--rail-focus, #9e7752);
        outline-offset: 2px;
    }
    .primary,
    .primary:hover {
        border-color: var(--rail-focus, #9e7752);
        background: var(--rail-solid, #695540);
        color: var(--rail-solid-text, #fffaf4);
    }
</style>
