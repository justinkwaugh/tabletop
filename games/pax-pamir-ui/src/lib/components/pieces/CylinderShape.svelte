<script lang="ts">
    import type { PieceTones } from '$lib/utils/palette.js'

    // An empire's cylinder: upright it is an army, lying along a connection it is a road.
    let { tones, lying = false }: { tones: PieceTones; lying?: boolean } = $props()
</script>

<g stroke="#120c0e" stroke-width="0.9" stroke-linejoin="round">
    {#if lying}
        <path d="M-9-5.5H8.5C11-5.5 11 5.5 8.5 5.5H-9Z" fill={tones.face}></path>
        <path d="M-9 1.6H10.2C9.9 3.9 9.4 5.5 8.5 5.5H-9Z" fill={tones.side} stroke="none"></path>
        <ellipse cx="-9" cy="0" rx="2.6" ry="5.5" fill={tones.top}></ellipse>
    {:else}
        <path d="M-8-5.4V6.6C-8 10.4 8 10.4 8 6.6V-5.4Z" fill={tones.face}></path>
        <path d="M2.6 9.3C6 8.9 8 7.9 8 6.6V-5.4L2.6-2.6Z" fill={tones.side} stroke="none"></path>
        <ellipse cx="0" cy="-5.6" rx="8" ry="3.7" fill={tones.top}></ellipse>
    {/if}
</g>
