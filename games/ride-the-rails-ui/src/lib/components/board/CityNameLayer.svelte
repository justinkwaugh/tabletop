<script lang="ts">
    import type { Attachment } from 'svelte/attachments'
    import { SerifFontFamily } from '$lib/definitions/fonts.js'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import { CITY_NAME, namedCities, type CityNameSpot } from '$lib/utils/cityNames.js'

    const gameSession = getGameSession()

    // Displayed Game State: every city of the shown state's map that holds no locomotive. Each
    // city's name keeps its spot from state to state, so a name stays put, measured once.
    const names = $derived(namedCities(gameSession.gameState))

    // The face the names are set in, as the browser asks for it.
    const NAME_FONT = `700 ${CITY_NAME.fontSize}px "${SerifFontFamily}"`

    // A name that reaches past its room is squeezed into it, letters and spaces alike. It is
    // measured as the browser sets it in the serif, once the serif has loaded (the fallback's
    // letters are another width), by the box it draws either side of its middle: a box can stand
    // a little off the middle and reach a little past the length it is squeezed to, so that length
    // is shortened by what still reaches past.
    function squeezeInto({ x, room }: CityNameSpot): Attachment<SVGTextElement> {
        return (text) => {
            let attached = true
            const reach = () => {
                const box = text.getBBox()
                return 2 * Math.max(x - box.x, box.x + box.width - x)
            }
            const squeeze = (length: number) => {
                text.setAttribute('textLength', String(length))
                text.setAttribute('lengthAdjust', 'spacingAndGlyphs')
            }
            const fit = () => {
                if (!attached) return
                text.removeAttribute('textLength')
                text.removeAttribute('lengthAdjust')
                if (reach() <= room) return
                squeeze(room)
                const past = reach() - room
                if (past > 0) squeeze(room - past)
            }
            // Should the serif fail to load, the name is fitted in the face the browser falls back to.
            void text.ownerDocument.fonts.load(NAME_FONT, text.textContent ?? '').then(fit, fit)
            return () => {
                attached = false
            }
        }
    }
</script>

<!-- Contract, Map: a city's name in its cream centre, on its cube slots, until its first cube
     arrives. The serif in ink over a halo of the plains' cream, the halo drawn under the letters.
     The names are seen, never read out: every city is named in text elsewhere. -->
<g class="city-names" aria-hidden="true" pointer-events="none">
    {#each names as name (name.cityId)}
        <text
            class="rtr-serif"
            x={name.x}
            y={name.y + CITY_NAME.baselineShift}
            font-size={CITY_NAME.fontSize}
            text-anchor="middle"
            fill="var(--rtr-ink)"
            stroke="var(--rtr-plain)"
            stroke-width={CITY_NAME.haloWidth}
            stroke-linejoin="round"
            paint-order="stroke"
            data-city-name={name.cityId}
            data-city-hex={name.hexId}
            {@attach squeezeInto(name)}>{name.text}</text
        >
    {/each}
</g>
