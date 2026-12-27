import { mount, tick } from 'svelte'
import { Table } from '@tabletop/roads-and-boats/testing'
import MapPicture from './MapPicture.svelte'

const SEED = 11

export async function showMap(map: string, playerCount: number, longest: number) {
    const { hydrated: gameState } = new Table(playerCount, SEED, { map })
    document.body.replaceChildren()
    document.body.style.cssText = 'margin: 0; background: transparent'
    document.documentElement.style.background = 'transparent'
    mount(MapPicture, { target: document.body, props: { gameState, longest } })
    await tick()
    await Promise.all(
        [...document.querySelectorAll('image')].map((image) => {
            const file = new Image()
            file.src = image.href.baseVal
            return file.decode()
        })
    )
}
