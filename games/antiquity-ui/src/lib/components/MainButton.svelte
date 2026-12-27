<script lang="ts">
    let {
        label,
        note,
        go = true,
        disabled = false,
        onclick
    }: {
        label: string
        note?: string
        go?: boolean
        disabled?: boolean
        onclick: () => void
    } = $props()
</script>

<button type="button" class="aq-button main" class:go {disabled} {onclick}
    >{label}{#if note}<small>{note}</small>{/if}</button
>

<style>
    .main {
        display: flex;
        flex-direction: column;
        align-items: center;
        justify-content: center;
        min-width: 88px;
        min-height: 44px;
        padding-block: 3px 4px;
        line-height: 1.1;
    }

    small {
        font-size: 13px;
        font-weight: 500;
    }
</style>
