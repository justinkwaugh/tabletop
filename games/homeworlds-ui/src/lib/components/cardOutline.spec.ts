import { describe, expect, it } from 'vitest'
import { cardOutline, socketCentre, socketEdgeAt } from './cardOutline.js'

const WIDTH = 310
const SOCKET = 43

describe('the player card outline', () => {
    it('sets the socket so its edge meets the card corner, leaving no sliver', () => {
        const centre = socketCentre(WIDTH, SOCKET)
        expect(Math.hypot(WIDTH - centre.x, centre.y)).toBeCloseTo(SOCKET)
    })

    it('runs from the top round the socket to the right side', () => {
        const path = cardOutline(WIDTH, 200, SOCKET)
        const corner = SOCKET * Math.SQRT1_2
        // Along the top to where the socket begins, then round it to the right side.
        const top = path.match(/L([\d.]+) 0 A/)
        const side = path.match(new RegExp(`A${SOCKET} ${SOCKET} 0 [01] 0 ([\\d.]+) ([\\d.]+)`))
        expect(Number(top?.[1])).toBeCloseTo(WIDTH - 2 * corner)
        expect(Number(side?.[1])).toBeCloseTo(WIDTH)
        expect(Number(side?.[2])).toBeCloseTo(2 * corner)
    })

    it('stops a rule across the card at the socket, and runs one below it to the side', () => {
        const centre = socketCentre(WIDTH, SOCKET)
        expect(socketEdgeAt(WIDTH, SOCKET, centre.y)).toBeCloseTo(centre.x - SOCKET)
        expect(socketEdgeAt(WIDTH, SOCKET, centre.y + SOCKET + 1)).toBe(WIDTH)
    })
})
