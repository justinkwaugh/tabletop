<script lang="ts">
    import type { Discipline } from '@tabletop/bridges-of-shangri-la'
    import {
        STUDENT_RISE,
        TOKEN_HEIGHT,
        TOKEN_RADIUS,
        type TokenShape
    } from '$lib/board/geometry.js'
    import type { TokenTone } from '$lib/board/tokenTone.js'
    import { DisciplineNames } from '$lib/utils/names.js'
    import Scholars from './board/Scholars.svelte'
    import Token from './board/Token.svelte'

    let {
        discipline,
        tone,
        shows = 'master',
        size
    }: {
        discipline: Discipline
        tone: TokenTone
        shows?: TokenShape
        size: number
    } = $props()

    const PAD = 1.5
    const width = TOKEN_RADIUS * 2 + PAD * 2
    const rise = $derived(shows === 'stack' ? STUDENT_RISE : 0)
    const top = $derived(TOKEN_RADIUS + TOKEN_HEIGHT + rise + PAD)
    const height = $derived(top + TOKEN_RADIUS + PAD)
</script>

<svg
    width={size}
    height={(size * height) / width}
    viewBox="{-width / 2} {-top} {width} {height}"
    role="img"
    aria-label={DisciplineNames[discipline]}
>
    {#if shows === 'stack'}
        <Scholars {discipline} {tone} student={true} shadow={false} />
    {:else}
        <Token {discipline} {tone} rank={shows} />
    {/if}
</svg>

<style>
    svg {
        display: block;
        flex: none;
    }
</style>
