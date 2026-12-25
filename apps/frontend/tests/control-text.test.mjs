import { after, before, test } from 'node:test'
import assert from 'node:assert/strict'
import { webkit } from '@playwright/test'
import { siteCss } from './fixtures/siteCss.mjs'

let browser
let page
before(async () => {
    browser = await webkit.launch()
    page = await browser.newPage()
    await page.setContent(`<style>${await siteCss()}</style>
        <button data-control>Undo</button>
        <label data-control>Name <input id="name"></label>
        <details><summary data-control>More</summary></details>
        <div data-control role="button">Card</div>
        <div data-control role="tab">History</div>
        <div data-control role="menuitemcheckbox">Costs</div>
        <p id="message">Good game</p>`)
})
after(async () => {
    await browser?.close()
})

test('the words on a control cannot be selected, by either name of the property', async () => {
    const selectable = await page.evaluate(() =>
        [...document.querySelectorAll('[data-control]')]
            .filter((control) => {
                const { webkitUserSelect, userSelect } = getComputedStyle(control)
                return webkitUserSelect !== 'none' || userSelect !== 'none'
            })
            .map((control) => control.textContent)
    )
    assert.deepEqual(selectable, [])
})

test('a message can still be selected, and a labelled field still takes typing', async () => {
    await page.dblclick('#message', { position: { x: 10, y: 8 } })
    assert.equal((await page.evaluate(() => getSelection().toString())).trim(), 'Good')
    await page.click('#name')
    await page.keyboard.type('hey')
    assert.equal(await page.inputValue('#name'), 'hey')
})
