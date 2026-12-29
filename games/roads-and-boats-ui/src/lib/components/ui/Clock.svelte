<script lang="ts">
    import ClockFace from './ClockFace.svelte'

    let { size = 19, label }: { size?: number; label?: string } = $props()
</script>

<svg
    width={size}
    height={size}
    viewBox="-12 -12 24 24"
    role={label ? 'img' : undefined}
    aria-label={label}
    aria-hidden={label ? undefined : 'true'}><ClockFace /></svg
>

<style>
    svg {
        display: inline-block;
        flex: none;
        vertical-align: middle;
    }
</style>
