/**
 * Renders catalogue covers for 18xx titles: a painting, print, map or engraving, from Wikimedia
 * Commons or a title's public rulebook, under new title lettering in SIL Open Font License fonts
 * from google/fonts. Each cover is written to games/<title>-ui/src/lib/images/cover.webp. See README.md beside this script for the
 * sources and licences.
 *
 * Prerequisites: network access, Playwright's Chromium, ImageMagick's `convert` and `identify`
 * with WebP, and poppler's `pdfimages`. Playwright is resolved from the working directory, so run it from a package that has
 * it:
 *
 *   cd apps/frontend && node ../../tools/cover-art/render-18xx-covers.mjs [title ...]
 *
 * With no titles it renders them all. Downloads are cached in the system temp directory.
 */
import { execFileSync } from 'node:child_process'
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

const { chromium } = createRequire(join(process.cwd(), 'package.json'))('@playwright/test')

const repo = fileURLToPath(new URL('../../', import.meta.url))
const cache = join(tmpdir(), 'tabletop-cover-art')
const userAgent = 'tabletop-cover-art/1.0'

/** The google/fonts commit the fonts are taken from. */
const fontsCommit = '83c62e30d87daa70216dab6b984d00d20d96d585'

/** CSS family name → path in google/fonts. */
const fonts = {
    Bodoni: 'ofl/bodonimoda/BodoniModa[opsz,wght].ttf',
    Cinzel: 'ofl/cinzel/Cinzel[wght].ttf',
    Playfair: 'ofl/playfairdisplay/PlayfairDisplay[wght].ttf',
    PlayfairItalic: 'ofl/playfairdisplay/PlayfairDisplay-Italic[wght].ttf',
    FellItalic: 'ofl/imfellenglish/IMFeENit28P.ttf',
    FellCanon: 'ofl/imfellfrenchcanon/IMFeFCrm28P.ttf',
    Caslon: 'ofl/librecaslontext/LibreCaslonText[wght].ttf',
    Oswald: 'ofl/oswald/Oswald[wght].ttf',
    Abril: 'ofl/abrilfatface/AbrilFatface-Regular.ttf',
    AlfaSlab: 'ofl/alfaslabone/AlfaSlabOne-Regular.ttf',
    Rye: 'ofl/rye/Rye-Regular.ttf',
    Cormorant: 'ofl/cormorantgaramond/CormorantGaramond[wght].ttf',
    CormorantItalic: 'ofl/cormorantgaramond/CormorantGaramond-Italic[wght].ttf',
    BigShoulders: 'ofl/bigshouldersdisplay/BigShouldersDisplay[wght].ttf',
    BigShouldersStencil: 'ofl/bigshouldersstencildisplay/BigShouldersStencilDisplay[wght].ttf',
    Gravitas: 'ofl/gravitasone/GravitasOne.ttf',
    Pinyon: 'ofl/pinyonscript/PinyonScript-Regular.ttf',
    OldStandard: 'ofl/oldstandardtt/OldStandard-Regular.ttf',
    OldStandardItalic: 'ofl/oldstandardtt/OldStandard-Italic.ttf',
    OldStandardBold: 'ofl/oldstandardtt/OldStandard-Bold.ttf',
    Diplomata: 'ofl/diplomatasc/DiplomataSC-Regular.ttf',
    Holtwood: 'ofl/holtwoodonesc/HoltwoodOneSC-Regular.ttf',
    Ultra: 'apache/ultra/Ultra-Regular.ttf',
    Marcellus: 'ofl/marcellussc/MarcellusSC-Regular.ttf',
    Cook: 'ofl/unifrakturcook/UnifrakturCook-Bold.ttf'
}

/** The cover's CSS size; it is drawn at twice this and saved at `outputWidth`. */
const width = 513
const height = 680
const outputWidth = 770

/**
 * Each cover names its art, a Commons `file` or the first image on a `pdf` page, and the window cut
 * from it, as fractions of the image: left
 * and right edges, the top edge, and the window's width/height (the cover's own by default). The
 * art is the cover's background, or wherever the cover's own CSS places `var(--art)`.
 */
const covers = {
    1817: {
        file: 'File:Joseph Pennell, The Stock Exchange, 1904, NGA 32874.jpg',
        crop: { left: 0.05, right: 0.95, top: 0.04 },
        css: `
.cover{background-color:#efe9dc}
.scrim{background:linear-gradient(#efe9dcd0 0,#efe9dc70 20%,#efe9dc00 32%,#0000 84%,#efe9dccc 100%)}
.num{top:28px;font:900 146px/1 Playfair;font-variant-numeric:lining-nums;color:#1d1a17;letter-spacing:.01em}
.credit{color:#1d1a17}.artist{color:#1d1a17cc}`,
        html: `<div class="scrim"></div><div class="abs num">1817</div>
<div class="credit">Craig Bartell<br>Tim Flowers</div><div class="artist">after Joseph Pennell<br>The Stock Exchange, 1904</div>`
    },
    1822: {
        file: 'File:Turner - Rain, Steam and Speed - National Gallery file.jpg',
        crop: { left: 0.42, right: 0.9, top: 0.148 },
        css: `
.scrim{background:linear-gradient(#f1e6c8d0 0,#f1e6c860 30%,#f1e6c800 44%,#0000 72%,#1a120a99 100%)}
.of{top:46px;font:600 15px Cinzel;letter-spacing:.42em;color:#3a2614;padding-left:.42em}
.num{top:60px;font:900 150px/1 Bodoni;color:#5b1a12;letter-spacing:-.02em;text-shadow:0 1px 0 #f6edd4,0 2px 10px #f6edd460}
.rule{top:213px;margin:auto;width:230px;border-top:1px solid #5b1a12aa}
.gb{top:222px;font:600 25px Cinzel;letter-spacing:.24em;color:#3a2614;padding-left:.24em}
.credit{color:#f3e7cc;text-shadow:0 1px 3px #000c}.artist{color:#f3e7cccc;text-shadow:0 1px 2px #000c}`,
        html: `<div class="scrim"></div><div class="abs of">The Railways of</div><div class="abs num">1822</div>
<div class="abs rule"></div><div class="abs gb">Great Britain</div>
<div class="credit">Simon Cutforth</div><div class="artist">after J. M. W. Turner<br>Rain, Steam and Speed, 1844</div>`
    },
    1830: {
        file: 'File:The modern colossus of (rail) roads - J. Keppler. LCCN2014645351.tif',
        crop: { left: 0.0586, right: 0.9516, top: 0.1393 },
        // patches the paper chips along the bound volume's fold, then the fold: a gap between the
        // pages on the left, filled from above and below, and a crease on the right
        retouch: [
            {
                from: { left: 0.42057, top: 0.49078, width: 0.05208, height: 0.00872 },
                to: { left: 0.42057, top: 0.49983 }
            },
            {
                from: { left: 0.6901, top: 0.49279, width: 0.01563, height: 0.01006 },
                to: { left: 0.6901, top: 0.50285 }
            },
            {
                from: { left: 0.59115, top: 0.50218, width: 0.11979, height: 0.00503 },
                to: { left: 0.59115, top: 0.50754 }
            },
            {
                from: { left: 0.0586, top: 0.50419, width: 0.35807, height: 0.00318 },
                to: { left: 0.0586, top: 0.50754 }
            },
            {
                from: { left: 0.0586, top: 0.51391, width: 0.35807, height: 0.00318 },
                to: { left: 0.0586, top: 0.51073 }
            },
            {
                from: { left: 0.41667, top: 0.5052, width: 0.5349, height: 0.00268 },
                to: { left: 0.41667, top: 0.50788 }
            }
        ],
        css: `
.frame{position:absolute;inset:0;border:13px solid #1b1714}
.frame2{position:absolute;inset:13px;border:1px solid #efe5cb}
.num{left:40px;top:188px;font:400 92px/1 Ultra;color:#efe5cb;letter-spacing:.01em}
.sub{left:40px;top:292px;font:400 12px/1.5 Ultra;color:#efe5cb;letter-spacing:.16em;padding-left:.16em}
.credit{left:26px;top:24px;bottom:auto;color:#1b1714}
.artist{right:24px;top:24px;bottom:auto;color:#1b1714}`,
        html: `<div class="abs num">1830</div><div class="abs sub">RAILWAYS &amp;<br>ROBBER BARONS</div>
<div class="credit">Francis<br>Tresham</div><div class="artist">after Joseph Keppler, Puck, 1879<br>The Modern Colossus of (Rail) Roads</div>
<div class="frame"></div><div class="frame2"></div>`
    },
    1832: {
        file: 'File:The "best friend," the first locomotive built in the United States for actual service on a railroad LCCN96514138.tif',
        crop: { left: 0.02, right: 0.975, top: 0.2, aspect: 3.85 },
        tone: { dark: '#d4b062', light: '#1c2922', level: '8%,78%' },
        css: `
.cover{background:#1c2922}
.cloth{position:absolute;inset:0;background:repeating-linear-gradient(0deg,#ffffff07 0 1px,#0000 1px 3px),repeating-linear-gradient(90deg,#0000000f 0 1px,#0000 1px 3px)}
.f1{position:absolute;inset:16px;border:2px solid #c8a457}
.f2{position:absolute;inset:22px;border:1px solid #c8a45799}
.by{top:58px;font:400 17px OldStandardItalic;color:#c8a457;letter-spacing:.03em}
.num{top:86px;font:400 148px/1 Gravitas;color:#d4b062;letter-spacing:.01em}
.south{top:246px;font:400 66px/1 Pinyon;color:#d4b062}
.orn{top:342px;margin:auto;width:120px;border-top:1px solid #c8a457}
.dot{top:337px;margin:auto;width:9px;height:9px;background:#c8a457;transform:rotate(45deg)}
.train{position:absolute;left:34px;right:34px;top:404px;height:116px;background:var(--art) center/contain no-repeat}
.cap{top:540px;font:400 14px OldStandardItalic;color:#c8a457cc;letter-spacing:.02em}
.credit{left:0;right:0;bottom:40px;text-align:center;color:#c8a457;font-family:OldStandard;letter-spacing:.3em}
.artist{display:none}`,
        html: `<div class="f1"></div><div class="f2"></div>
<div class="abs by">Railways of the American</div><div class="abs num">1832</div><div class="abs south">The South</div>
<div class="abs orn"></div><div class="abs dot"></div>
<div class="train"></div><div class="cloth"></div><div class="abs cap">The Best Friend of Charleston, 1830</div>
<div class="credit">Bill Dixon</div>`
    },
    '1833ne': {
        file: 'File:City of Fall River, Mass. 1877. LOC 75694571.jpg',
        full: true,
        crop: { left: 0.50245, right: 0.68627, top: 0.62025, aspect: 1.166 },
        // paints out the "MOUNT HOPE BAY" label with the water below it
        retouch: [
            {
                from: { left: 0.50245, top: 0.84506, width: 0.18382, height: 0.01664 },
                to: { left: 0.50245, top: 0.82676 }
            }
        ],
        css: `
.cover{background:#eee6d0}
.art{position:absolute;left:0;right:0;top:0;height:440px;background:var(--art) center/cover;border-bottom:1px solid #23364a}
.num{top:462px;font:900 112px/1 Playfair;font-variant-numeric:lining-nums;color:#23364a}
.ne{font-size:.62em;letter-spacing:.04em;margin-left:.04em}
.r1{margin:auto;width:300px;border-top:1px solid #23364a;top:590px}
.sub{top:602px;font:600 15px Cinzel;letter-spacing:.34em;color:#2a2219;padding-left:.34em}
.credit{color:#2a2219;bottom:14px}.artist{color:#2a2219;bottom:12px}`,
        html: `<div class="art"></div><div class="abs num">1833<span class="ne">NE</span></div><div class="abs r1"></div>
<div class="abs sub">Railroading in New England</div>
<div class="credit">Tom Lehmann</div><div class="artist">after O. H. Bailey &amp; J. C. Hazen<br>City of Fall River, Mass., 1877</div>`
    },
    1846: {
        file: 'File:American railroad scene- lightning express trains leaving the junction LCCN90708612.jpg',
        crop: { left: 0.07, right: 0.55, top: 0.36, aspect: 1.5 },
        css: `
.cover{background:#f0e8d2}
.edge{position:absolute;inset:12px;border:2px solid #1d1a17}
.l1{top:26px;font:400 22px Rye;color:#1d1a17;letter-spacing:.08em}
.num{top:68px;font:400 150px/1 AlfaSlab;color:#a3231a;letter-spacing:.01em}
.l2{top:222px;font:700 30px/1 Oswald;letter-spacing:.12em;color:#1d1a17;padding-left:.12em}
.bar{margin:auto;width:420px;border-top:3px solid #1d1a17}.b1{top:214px}.b2{top:262px}
.vig{position:absolute;left:70px;right:70px;top:278px;height:244px;background:var(--art) center/cover;filter:grayscale(1) contrast(1.35);mix-blend-mode:multiply;-webkit-mask-image:radial-gradient(ellipse 50% 50% at 50% 50%,#000 62%,#0000 100%)}
.cities{top:546px;font:600 13px/1.7 Oswald;letter-spacing:.2em;color:#1d1a17;padding-left:.2em}
.by{top:562px;font:400 20px Rye;color:#a3231a;letter-spacing:.06em}
.artist{bottom:24px;right:0;left:0;text-align:center;color:#1d1a17aa}`,
        html: `<div class="edge"></div><div class="abs l1">— Tom Lehmann’s —</div>
<div class="abs num">1846</div><div class="abs bar b1"></div><div class="abs l2">THE RACE FOR THE MIDWEST</div><div class="abs bar b2"></div>
<div class="vig"></div>
<div class="abs cities">CHICAGO · DETROIT · CLEVELAND · TOLEDO<br>CINCINNATI · ST. LOUIS · PITTSBURGH</div>
<div class="artist">vignette after Currier &amp; Ives, Lightning Express Trains, 1874</div>`
    },
    1848: {
        file: 'File:Arthur Streeton - The railway station, Redfern - Google Art Project.jpg',
        crop: { left: 0.355, right: 0.845, top: 0 },
        css: `
.scrim{background:linear-gradient(#0000 55%,#1f1b1855 100%)}
.board{position:absolute;left:44px;right:44px;top:498px;height:140px;background:#6e2a1f;border-radius:30px;box-shadow:0 4px 14px #0007;outline:2px solid #efe6d2;outline-offset:-10px}
.num{top:508px;font:700 90px/1 Oswald;color:#efe6d2;letter-spacing:.14em;padding-left:.14em}
.sub{top:602px;font:600 16px/1 Oswald;color:#efe6d2;letter-spacing:.62em;padding-left:.62em}
.credit{left:0;right:0;top:20px;bottom:auto;text-align:center;color:#2a2622}.artist{left:0;right:0;top:36px;bottom:auto;text-align:center;color:#2a2622cc}`,
        html: `<div class="scrim"></div><div class="board"></div>
<div class="abs num">1848</div><div class="abs sub">AUSTRALIA</div>
<div class="credit">Leonhard Orgler · Helmut Ohley</div><div class="artist">after Arthur Streeton, The Railway Station, Redfern, 1893</div>`
    },
    1849: {
        file: 'File:Mount Etna From Taormina, Sicily, Explore Thomas Cole.png',
        crop: { left: 0.47, right: 0.959, top: 0 },
        css: `
.scrim{background:linear-gradient(#0000 58%,#1b0d08b0 100%)}
.num{top:4px;font:italic 900 136px/1 PlayfairItalic;color:#8e2414;text-shadow:0 1px 0 #f7dcc1,0 3px 14px #f7dcc180}
.sub{bottom:74px;font:600 13px Cinzel;letter-spacing:.34em;color:#f6e3c8;padding-left:.34em;text-shadow:0 1px 4px #000d}
.sub2{bottom:40px;font:italic 600 27px CormorantItalic;color:#f6e3c8;letter-spacing:.03em;text-shadow:0 1px 5px #000d}
.credit{color:#f6e3c8;text-shadow:0 1px 3px #000c}.artist{color:#f6e3c8cc;text-shadow:0 1px 2px #000c}`,
        html: `<div class="scrim"></div><div class="abs num">1849</div>
<div class="abs sub">The Game of</div><div class="abs sub2">Sicilian Railways</div>
<div class="credit">Federico Vellani</div><div class="artist">after Thomas Cole<br>Mount Etna from Taormina</div>`
    },
    1850: {
        file: 'File:Stone bridge over the Mississippi, Minneapolis, Minn. c1905.jpg',
        sourceWidth: 12000,
        crop: { left: 0.495, right: 0.71, top: 0 },
        tone: { dark: '#17202c', light: '#e8d9b0', level: '4%,88%' },
        css: `
.scrim{background:linear-gradient(#0000 80%,#17202c99 100%)}
.num{top:14px;font:900 214px/.86 BigShoulders;color:#17202c;letter-spacing:-.005em}
.mw{top:212px;font:800 27px BigShoulders;letter-spacing:.62em;padding-left:.62em;color:#a8321f}
.credit{font:700 13px/1.3 BigShoulders;letter-spacing:.24em;color:#e8d9b0}
.artist{font:500 11px/1.3 BigShoulders;letter-spacing:.06em;font-style:normal;color:#e8d9b0bb}`,
        html: `<div class="scrim"></div><div class="abs num">1850</div><div class="abs mw">THE MIDWEST</div>
<div class="credit">Bill Dixon</div><div class="artist">Detroit Publishing Co.<br>Stone Arch Bridge, Minneapolis, c. 1905</div>`
    },
    1856: {
        file: 'File:The Rail road suspension bridge near Niagara Falls - John A. Roebling, Esq. engineer ; C. Parsons del. LCCN2001703754.jpg',
        crop: { left: 0.08, right: 0.93, top: 0.21, aspect: 1.75 },
        css: `
.cover{--paper:#1d2b3d;--ink:#eadcbd;--text:#d6c8a6;background:var(--paper)}
.b1{position:absolute;inset:12px;border:3px solid var(--ink)}
.b2{position:absolute;inset:19px;border:1px solid var(--ink)}
.c{position:absolute;width:10px;height:10px;background:var(--ink);transform:rotate(45deg)}
.c1{left:14px;top:14px}.c2{right:14px;top:14px}.c3{left:14px;bottom:14px}.c4{right:14px;bottom:14px}
.l1{top:40px;font:400 13px Diplomata;letter-spacing:.3em;padding-left:.3em;color:var(--text)}
.l2{top:62px;font:400 26px Diplomata;color:var(--ink);letter-spacing:0}
.oval{position:absolute;left:30px;right:30px;top:118px;height:300px;border-radius:50%;background:var(--art) center/cover;box-shadow:0 0 0 2px var(--paper),0 0 0 4px var(--ink)}
.num{top:432px;font:400 118px/1 Holtwood;color:var(--ink)}
.sub{top:574px;font:italic 500 17px/1.25 CormorantItalic;color:var(--text);letter-spacing:.01em}
.credit{left:0;right:0;bottom:34px;text-align:center;color:var(--text);font:400 11px Diplomata;letter-spacing:.2em}
.artist{left:0;right:0;bottom:24px;text-align:center;color:var(--text);display:none}`,
        html: `<div class="b1"></div><div class="b2"></div><div class="c c1"></div><div class="c c2"></div><div class="c c3"></div><div class="c c4"></div>
<div class="abs l1">RAILROADING IN</div><div class="abs l2">UPPER CANADA</div>
<div class="oval"></div><div class="abs num">1856</div>
<div class="abs sub">The Rail Road Suspension Bridge near Niagara Falls<br>after Charles Parsons, Currier &amp; Ives, 1856</div>
<div class="credit">Bill Dixon</div>`
    },
    1862: {
        pdf: {
            url: 'https://gmtwebsiteassets.s3.us-west-2.amazonaws.com/1862/1862_TRAIN_RULES-Final.pdf',
            page: 1
        },
        crop: { left: 0.05, right: 0.94, top: 0.02, aspect: 1.2 },
        css: `
.cover{background:#efe5cc}
.art{position:absolute;left:20px;right:20px;top:262px;bottom:50px;background:var(--art) center/cover;border:1px solid #1f3b2b}
.frame{position:absolute;left:14px;right:14px;top:256px;bottom:44px;border:1px solid #1f3b2b}
.rule{margin:auto;width:300px;border-top:1px solid #1f3b2b}
.r1{top:24px}.r2{top:28px}
.num{top:36px;font:400 124px/1 AlfaSlab;color:#1f4a33;letter-spacing:.02em}
.mania{top:170px;font:700 23px Cinzel;letter-spacing:.3em;color:#2a2219;padding-left:.3em}
.counties{top:202px;font:400 26px/1 FellItalic;color:#7a2a1c}
.credit{color:#2a2219;bottom:16px}.artist{color:#2a2219;bottom:14px}`,
        html: `<div class="abs rule r1"></div><div class="abs rule r2"></div>
<div class="abs num">1862</div><div class="abs mania">Railway Mania</div>
<div class="abs counties">in the Eastern Counties</div>
<div class="art"></div><div class="frame"></div>
<div class="credit">Mike Hutton</div><div class="artist">after the Illustrated London News, 1845,<br>coloured for the rulebook</div>`
    },
    1860: {
        file: 'File:Ventnor, Isle of Wight, England, ca. 1899.jpg',
        crop: { left: 0.04, right: 0.595, top: 0 },
        css: `
.scrim{background:linear-gradient(#f4f1e6e0 0,#f4f1e680 24%,#f4f1e600 38%,#0000 76%,#0c1a2288 100%)}
.num{top:30px;font:italic 900 128px/1 PlayfairItalic;color:#17405e;text-shadow:0 1px 0 #fffbf0}
.sub{top:168px;font:italic 400 25px PlayfairItalic;color:#17405e;letter-spacing:.01em}
.credit{color:#f6f1e3;text-shadow:0 1px 3px #000c}.artist{color:#f6f1e3cc;text-shadow:0 1px 2px #000c}`,
        html: `<div class="scrim"></div><div class="abs num">1860</div>
<div class="abs sub">Railways on the Isle of Wight</div>
<div class="credit">Mike Hutton</div><div class="artist">Photochrom, Detroit Publishing Co.<br>Ventnor from the East Cliff, 1890s</div>`
    },
    1870: {
        file: 'File:Eads Bridge construction. Erection of west and center arches, view looking northeast, September 1873.jpg',
        crop: { left: 0.02, right: 0.67, top: 0 },
        tone: { dark: '#0c2546', light: '#dbe5ec', level: '6%,94%' },
        css: `
.frame{position:absolute;inset:12px;border:1px solid #e9f0f4}
.num{left:auto;right:30px;top:24px;font:800 132px/1 BigShouldersStencil;color:#0c2546;text-align:right;letter-spacing:.02em}
.sub{left:auto;right:32px;top:160px;font:600 12px/1.6 BigShoulders;letter-spacing:.3em;color:#0c2546;text-align:right}
.block{position:absolute;right:24px;bottom:24px;width:236px;background:#0c2546;border:1px solid #e9f0f4;outline:1px solid #0c2546;color:#e9f0f4;font:600 11px/1.1 BigShoulders;letter-spacing:.16em}
.block div{padding:7px 10px;border-top:1px solid #e9f0f499}.block div:first-child{border-top:0}
.block .t{font:800 17px BigShoulders;letter-spacing:.24em}
.credit,.artist{display:none}`,
        html: `<div class="frame"></div><div class="abs num">1870</div>
<div class="abs sub">RAILROADING ACROSS THE<br>TRANS-MISSISSIPPI</div>
<div class="block"><div class="t">BILL DIXON</div><div>THE ST. LOUIS BRIDGE · SEPT. 1873</div><div>PHOTOGRAPH · MISSOURI HISTORY MUSEUM</div></div>`
    },
    1882: {
        file: 'File:The Prairie section of the Canadian Pacific railway, showing the land Grant along the prairie line in Manitoba and the northwest territories - btv1b530229663 (1 of 2).jpg',
        crop: { left: 0.2667, right: 0.625, top: 0.2179, aspect: 1.0886 },
        css: `
.cover{background:#efe3c4}
.art{position:absolute;left:18px;right:18px;top:196px;bottom:46px;background:var(--art) center/cover;border:1px solid #6b2b1c;outline:1px solid #6b2b1c;outline-offset:4px}
.num{top:22px;font:400 112px/1 AlfaSlab;color:#7c2618;letter-spacing:.02em}
.name{top:140px;font:500 30px Oswald;letter-spacing:.5em;color:#2d241a;padding-left:.5em}
.credit{color:#4a3a28;left:20px;bottom:16px}.artist{color:#4a3a28;right:18px;bottom:14px}`,
        html: `<div class="art"></div><div class="abs num">1882</div><div class="abs name">ASSINIBOIA</div>
<div class="credit">Marc Voyer</div><div class="artist">American Bank Note Co. map, 1880s<br>The Prairie Section of the Canadian Pacific</div>`
    },
    1894: {
        pdf: {
            url: 'https://raw.githubusercontent.com/Galatolol/1894/999516ef097f13dbbe862a4fe0f24a1dab9db6b9/1894_rules.pdf',
            page: 1
        },
        crop: { left: 0, right: 1, top: 0.15, aspect: 0.99 },
        css: `
.cover{background:#eee6d3}
.rule{left:18px;right:18px;border-top:1px solid #1b1714}
.r1{top:16px}.r2{top:20px;border-top-width:3px}.r3{top:160px;border-top-width:3px}.r4{top:166px}
.num{top:22px;font:900 132px/1 Playfair;font-variant-numeric:lining-nums;color:#a12318;letter-spacing:.01em}
.byline{top:172px;font:600 11px Cinzel;letter-spacing:.42em;color:#1b1714;padding-left:.42em}
.art{position:absolute;left:18px;right:18px;top:194px;bottom:44px;background:var(--art) center/cover;border:1px solid #1b1714;filter:sepia(.35) contrast(1.05)}
.caption{bottom:20px;font:italic 500 13px CormorantItalic;color:#1b1714;letter-spacing:.02em}`,
        html: `<div class="abs rule r1"></div><div class="abs rule r2"></div><div class="abs num">1894</div>
<div class="abs rule r3"></div><div class="abs rule r4"></div><div class="abs byline">Jan Kłos</div>
<div class="art"></div>
<div class="abs caption">The derailment at the gare Montparnasse, 22 October 1895</div>`
    },
    '1880-romania': {
        file: 'File:Törcsvár.jpg',
        full: true,
        crop: { left: 0.24, right: 0.79, top: 0.05, aspect: 513 / 520 },
        tone: { dark: '#05060a', light: '#929c9f', level: '22%,96%' },
        css: `
.cover{background:#07080c;--bone:#e6dcc3;--blood:#b01f1f}
.art{position:absolute;left:0;right:0;bottom:0;height:520px;background:var(--art) center/cover;
  -webkit-mask-image:linear-gradient(#0000 0,#000c 20%,#000 36%,#000 74%,#0000 97%);mask-image:linear-gradient(#0000 0,#000c 20%,#000 36%,#000 74%,#0000 97%)}
.halo{position:absolute;left:12px;top:156px;width:196px;height:196px;border-radius:50%;
  background:radial-gradient(circle,#e6dcc338 0,#e6dcc314 38%,#0000 70%);mix-blend-mode:screen}
.moon{position:absolute;left:66px;top:210px;width:88px;height:88px;border-radius:50%;
  background:radial-gradient(circle at 34% 36%,#bdb49a55 0 9%,#0000 15%),radial-gradient(circle at 62% 58%,#b3aa9055 0 13%,#0000 20%),
  radial-gradient(circle at 48% 72%,#bdb49a40 0 7%,#0000 12%),radial-gradient(circle at 70% 30%,#c6bda340 0 6%,#0000 10%),
  radial-gradient(circle at 44% 42%,#f3ecd6 0,#e2d9bf 62%,#cbc1a3 100%);
  box-shadow:0 0 14px 2px #e6dcc366;mix-blend-mode:screen;opacity:.94}
.train{position:absolute;left:44px;top:427px;width:76px;height:34.2px;overflow:visible}
.bats{position:absolute;left:40px;top:190px;width:200px;height:140px}
.grain{position:absolute;inset:0;opacity:.16;mix-blend-mode:overlay;background:url("data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' width='240' height='240'><filter id='n'><feTurbulence type='fractalNoise' baseFrequency='.9' numOctaves='2' stitchTiles='stitch'/><feColorMatrix values='0 0 0 0 .5 0 0 0 0 .5 0 0 0 0 .5 0 0 0 1.4 -.2'/></filter><rect width='240' height='240' filter='url(%23n)'/></svg>")}
.shade{position:absolute;inset:0;background:radial-gradient(ellipse at 50% 55%,#0000 40%,#05060acc 100%)}
.num{top:30px;font:700 124px/1 Cook;color:var(--bone);letter-spacing:.02em;text-shadow:0 0 18px #000}
.ro{top:160px;font:400 20px Marcellus;letter-spacing:.62em;padding-left:.62em;color:var(--blood);text-shadow:0 0 10px #000}
.rule{position:absolute;left:200px;right:200px;height:1px;background:var(--blood)}
.r1{top:192px}
.frame{position:absolute;inset:10px;border:1px solid #e6dcc355}
.credit{left:0;right:0;bottom:24px;text-align:center;font:400 10px Marcellus;letter-spacing:.32em;padding-left:.32em;color:var(--bone);text-shadow:0 0 6px #000}
.artist{display:none}
.caption{bottom:40px;font:italic 400 9.5px/1.3 CormorantItalic;letter-spacing:.04em;color:#e6dcc3a0}`,
        html: `<div class="art"></div><div class="halo"></div><div class="moon"></div>
<svg class="bats" viewBox="0 0 200 140"><g fill="#05060a">
<path transform="translate(66 40) scale(1.7)" d="M0 4C2 2 4 1.6 5.4 3.2 6 1.6 7 .6 8 2.4c1-1.8 2-.8 2.6.8C12 1.6 14 2 16 4c-2.4-.6-3.6.8-4.4 2.4-.8-.8-1.8-.6-2.4.4-.4-.6-.8-1-1.2-1-.4 0-.8.4-1.2 1-.6-1-1.6-1.2-2.4-.4C3.6 4.8 2.4 3.4 0 4Z"/>
<path transform="translate(112 70) scale(.8) rotate(-12)" d="M0 4C2 2 4 1.6 5.4 3.2 6 1.6 7 .6 8 2.4c1-1.8 2-.8 2.6.8C12 1.6 14 2 16 4c-2.4-.6-3.6.8-4.4 2.4-.8-.8-1.8-.6-2.4.4-.4-.6-.8-1-1.2-1-.4 0-.8.4-1.2 1-.6-1-1.6-1.2-2.4-.4C3.6 4.8 2.4 3.4 0 4Z"/>
<path transform="translate(140 40) scale(.6) rotate(10)" d="M0 4C2 2 4 1.6 5.4 3.2 6 1.6 7 .6 8 2.4c1-1.8 2-.8 2.6.8C12 1.6 14 2 16 4c-2.4-.6-3.6.8-4.4 2.4-.8-.8-1.8-.6-2.4.4-.4-.6-.8-1-1.2-1-.4 0-.8.4-1.2 1-.6-1-1.6-1.2-2.4-.4C3.6 4.8 2.4 3.4 0 4Z"/>
<path transform="translate(30 96) scale(.55) rotate(-6)" d="M0 4C2 2 4 1.6 5.4 3.2 6 1.6 7 .6 8 2.4c1-1.8 2-.8 2.6.8C12 1.6 14 2 16 4c-2.4-.6-3.6.8-4.4 2.4-.8-.8-1.8-.6-2.4.4-.4-.6-.8-1-1.2-1-.4 0-.8.4-1.2 1-.6-1-1.6-1.2-2.4-.4C3.6 4.8 2.4 3.4 0 4Z"/>
</g></svg><svg class="train" viewBox="-6 -60 200 90" overflow="visible">
<defs>
<filter id="puff" x="-50%" y="-50%" width="200%" height="200%"><feTurbulence type="fractalNoise" baseFrequency=".07" numOctaves="4" seed="11"/><feDisplacementMap in="SourceGraphic" scale="9"/><feGaussianBlur stdDeviation="2.2"/></filter>
<linearGradient id="fade" gradientUnits="userSpaceOnUse" x1="6" y1="0" x2="190" y2="0"><stop offset="0" stop-color="#e4dfcf" stop-opacity=".8"/><stop offset=".35" stop-color="#cfd0c6" stop-opacity=".5"/><stop offset=".75" stop-color="#aeb3b0" stop-opacity=".2"/><stop offset="1" stop-color="#9aa0a0" stop-opacity="0"/></linearGradient>
<filter id="ink" x="-10%" y="-10%" width="120%" height="120%"><feGaussianBlur stdDeviation=".35"/></filter>
<pattern id="hatch" width="3.6" height="3.6" patternUnits="userSpaceOnUse"><rect width="3.6" height="1.1" fill="#59605f"/></pattern>
<clipPath id="body"><rect x="2" y="8.5" width="38" height="10"/><rect x="27" y="3" width="13" height="14"/><rect x="41" y="8" width="15" height="10"/><rect x="59" y="5" width="20" height="12.5"/><rect x="81" y="5" width="20" height="12.5"/><rect x="103" y="5" width="20" height="12.5"/></clipPath>
<mask id="smokemask" maskUnits="userSpaceOnUse" x="-20" y="-80" width="240" height="110"><g filter="url(#puff)" fill="#fff"><ellipse cx="9.2" cy="-2.6" rx="3.3" ry="2.8"/><ellipse cx="9.0" cy="-7.5" rx="4.6" ry="3.8"/><ellipse cx="11.3" cy="-9.3" rx="6.6" ry="5.5"/><ellipse cx="10.2" cy="-15.1" rx="6.1" ry="5.1"/><ellipse cx="14.8" cy="-21.6" rx="6.7" ry="5.6"/><ellipse cx="22.5" cy="-20.8" rx="9.2" ry="7.6"/><ellipse cx="27.8" cy="-24.1" rx="8.5" ry="7.0"/><ellipse cx="33.4" cy="-22.8" rx="10.7" ry="8.9"/><ellipse cx="40.4" cy="-26.2" rx="10.7" ry="8.9"/><ellipse cx="46.2" cy="-25.3" rx="10.1" ry="8.5"/><ellipse cx="52.1" cy="-27.8" rx="13.0" ry="10.8"/><ellipse cx="60.0" cy="-26.8" rx="11.8" ry="9.8"/><ellipse cx="67.0" cy="-27.5" rx="14.1" ry="11.8"/><ellipse cx="73.8" cy="-28.6" rx="13.4" ry="11.2"/><ellipse cx="80.1" cy="-29.7" rx="13.3" ry="11.1"/><ellipse cx="86.3" cy="-29.0" rx="13.5" ry="11.3"/><ellipse cx="92.8" cy="-30.5" rx="14.8" ry="12.3"/><ellipse cx="101.6" cy="-32.0" rx="15.6" ry="13.0"/><ellipse cx="110.4" cy="-33.9" rx="16.4" ry="13.6"/><ellipse cx="115.4" cy="-33.0" rx="16.5" ry="13.8"/><ellipse cx="123.4" cy="-33.3" rx="17.2" ry="14.4"/><ellipse cx="131.7" cy="-33.5" rx="17.2" ry="14.3"/><ellipse cx="137.8" cy="-37.0" rx="19.6" ry="16.4"/><ellipse cx="147.2" cy="-37.8" rx="18.9" ry="15.8"/><ellipse cx="153.7" cy="-37.7" rx="18.7" ry="15.6"/><ellipse cx="163.1" cy="-36.8" rx="21.8" ry="18.2"/><ellipse cx="171.1" cy="-37.3" rx="19.7" ry="16.4"/><ellipse cx="177.7" cy="-38.1" rx="22.4" ry="18.7"/></g></mask>
<pattern id="smokehatch" width="4" height="4" patternUnits="userSpaceOnUse" patternTransform="rotate(-6)"><rect width="4" height="1.3" fill="#2d3236"/></pattern>
<radialGradient id="lamp"><stop offset="0" stop-color="#ffe2a0" stop-opacity=".9"/><stop offset="1" stop-color="#ffd27a" stop-opacity="0"/></radialGradient>
</defs>
<g filter="url(#puff)" fill="url(#fade)"><ellipse cx="9.2" cy="-2.6" rx="3.3" ry="2.8"/><ellipse cx="9.0" cy="-7.5" rx="4.6" ry="3.8"/><ellipse cx="11.3" cy="-9.3" rx="6.6" ry="5.5"/><ellipse cx="10.2" cy="-15.1" rx="6.1" ry="5.1"/><ellipse cx="14.8" cy="-21.6" rx="6.7" ry="5.6"/><ellipse cx="22.5" cy="-20.8" rx="9.2" ry="7.6"/><ellipse cx="27.8" cy="-24.1" rx="8.5" ry="7.0"/><ellipse cx="33.4" cy="-22.8" rx="10.7" ry="8.9"/><ellipse cx="40.4" cy="-26.2" rx="10.7" ry="8.9"/><ellipse cx="46.2" cy="-25.3" rx="10.1" ry="8.5"/><ellipse cx="52.1" cy="-27.8" rx="13.0" ry="10.8"/><ellipse cx="60.0" cy="-26.8" rx="11.8" ry="9.8"/><ellipse cx="67.0" cy="-27.5" rx="14.1" ry="11.8"/><ellipse cx="73.8" cy="-28.6" rx="13.4" ry="11.2"/><ellipse cx="80.1" cy="-29.7" rx="13.3" ry="11.1"/><ellipse cx="86.3" cy="-29.0" rx="13.5" ry="11.3"/><ellipse cx="92.8" cy="-30.5" rx="14.8" ry="12.3"/><ellipse cx="101.6" cy="-32.0" rx="15.6" ry="13.0"/><ellipse cx="110.4" cy="-33.9" rx="16.4" ry="13.6"/><ellipse cx="115.4" cy="-33.0" rx="16.5" ry="13.8"/><ellipse cx="123.4" cy="-33.3" rx="17.2" ry="14.4"/><ellipse cx="131.7" cy="-33.5" rx="17.2" ry="14.3"/><ellipse cx="137.8" cy="-37.0" rx="19.6" ry="16.4"/><ellipse cx="147.2" cy="-37.8" rx="18.9" ry="15.8"/><ellipse cx="153.7" cy="-37.7" rx="18.7" ry="15.6"/><ellipse cx="163.1" cy="-36.8" rx="21.8" ry="18.2"/><ellipse cx="171.1" cy="-37.3" rx="19.7" ry="16.4"/><ellipse cx="177.7" cy="-38.1" rx="22.4" ry="18.7"/></g>
<rect x="-20" y="-80" width="240" height="110" fill="url(#smokehatch)" opacity=".42" mask="url(#smokemask)"/>
<circle cx="2" cy="14" r="5" fill="url(#lamp)" opacity=".45"/>
<g filter="url(#ink)"><g fill="#16191d">
<path d="M7.5 10 8 5.5 5.6 1.5h7.6L10.8 5.5 11.2 10Z"/>
<rect x="4" y="8.5" width="26" height="8" rx="3.5"/><rect x="17.5" y="5.8" width="4" height="4" rx="2"/>
<path d="M27 3h13v1.6h-1.2V16H28.2V4.6H27Z"/>
<rect x="2" y="16" width="38" height="2.4"/><rect x=".5" y="14.5" width="2" height="2.6"/>
<circle cx="9" cy="20" r="2.2"/><circle cx="14.5" cy="20" r="2.2"/><circle cx="23" cy="19.2" r="3.3"/><circle cx="31.5" cy="19.2" r="3.3"/>
<rect x="41" y="8" width="15" height="10" rx=".8"/><circle cx="45" cy="20" r="2.1"/><circle cx="52" cy="20" r="2.1"/>
<g id="car"><path d="M59 6.5Q69 3.4 79 6.5V17.5H59Z"/><circle cx="62.5" cy="20" r="2"/><circle cx="75.5" cy="20" r="2"/></g>
<use href="#car" x="22"/><use href="#car" x="44"/>
<rect x="56" y="13" width="3" height="1.2"/><rect x="78" y="13" width="3" height="1.2"/><rect x="100" y="13" width="3" height="1.2"/>
</g>
<g fill="#c99a55"><rect x="31.4" y="7" width="2.4" height="2.2" opacity="0.53"/>
<rect x="61.6" y="9.6" width="1.8" height="2.4" opacity="0.60"/><rect x="66.2" y="9.6" width="1.8" height="2.4" opacity="0.48"/><rect x="70.8" y="9.6" width="1.8" height="2.4" opacity="0.63"/><rect x="75.4" y="9.6" width="1.8" height="2.4" opacity="0.43"/>
<rect x="83.6" y="9.6" width="1.8" height="2.4" opacity="0.56"/><rect x="88.2" y="9.6" width="1.8" height="2.4" opacity="0.40"/><rect x="92.8" y="9.6" width="1.8" height="2.4" opacity="0.58"/><rect x="97.4" y="9.6" width="1.8" height="2.4" opacity="0.48"/>
<rect x="105.6" y="9.6" width="1.8" height="2.4" opacity="0.46"/><rect x="110.2" y="9.6" width="1.8" height="2.4" opacity="0.58"/><rect x="114.8" y="9.6" width="1.8" height="2.4" opacity="0.38"/><rect x="119.4" y="9.6" width="1.8" height="2.4" opacity="0.52"/></g>
<rect x="0" y="0" width="124" height="24" fill="url(#hatch)" opacity=".45" clip-path="url(#body)"/>
</g>

</svg><div class="shade"></div><div class="grain"></div>
<div class="abs num">1880</div><div class="abs ro">ROMANIA</div><div class="rule r1"></div>
<div class="abs caption">after Ludwig Rohbock, Törzburg in the Törzburger Pass, 1864</div>
<div class="credit">Leonhard Orgler</div><div class="frame"></div>`
    },
    '18chesapeake': {
        file: 'File:George Inness - The Lackawanna Valley - Google Art Project.jpg',
        crop: { left: 0.12, right: 0.626, top: 0 },
        css: `
.scrim{background:linear-gradient(#0000 60%,#16120a88 100%)}
.eighteen,.name,.orn,.sub{left:150px;right:14px}
.eighteen{top:30px;font:400 46px/1 FellCanon;color:#3c3a1c;letter-spacing:.06em}
.name{top:72px;font:400 76px/1 FellItalic;color:#2d2f16;letter-spacing:-.005em;text-shadow:0 1px 0 #fbf1d2}
.orn{top:164px;margin:auto;width:150px;border-top:1px solid #4b442388}
.sub{top:176px;font:400 11px/1.7 Caslon;letter-spacing:.3em;color:#4b4423;padding-left:.3em}
.credit{color:#f6eed6;text-shadow:0 1px 3px #000c}.artist{color:#f6eed6cc;text-shadow:0 1px 2px #000c}`,
        html: `<div class="scrim"></div><div class="abs eighteen">18</div><div class="abs name">Chesapeake</div>
<div class="abs orn"></div><div class="abs sub">THE BIRTH OF<br>AMERICAN RAILROADS</div>
<div class="credit">Scott Petersen</div><div class="artist">after George Inness<br>The Lackawanna Valley, c. 1856</div>`
    },
    '18mex': {
        file: 'File:José María Velasco - The Metlac Ravine - Google Art Project.jpg',
        crop: { left: 0.24, right: 0.729, top: 0 },
        css: `
.scrim{background:linear-gradient(#0000 70%,#0d140d99 100%)}
.name{top:250px;font:400 118px/1 Abril;color:#f4ead2;letter-spacing:.01em;text-shadow:0 2px 0 #7d1d12,0 4px 0 #5c140c,0 8px 20px #0008}
.sub{top:378px;font:600 14px Cinzel;letter-spacing:.36em;color:#f4ead2;padding-left:.36em;text-shadow:0 1px 4px #000c}
.credit{color:#f4ead2;text-shadow:0 1px 3px #000c}.artist{color:#f4ead2cc;text-shadow:0 1px 2px #000c}`,
        html: `<div class="scrim"></div><div class="abs name">18MEX</div>
<div class="abs sub">The Railroads Come to Mexico</div>
<div class="credit">Mark Derrick</div><div class="artist">after José María Velasco<br>Cañada de Metlac, 1893</div>`
    },
    '18usa': {
        file: 'File:After Frances Flora Bond Palmer, Across the Continent - "Westward the Course of Empire Takes its Way", 1868, NGA 66574.jpg',
        crop: { left: 0.33, right: 0.783, top: 0.04 },
        css: `
.scrim{background:linear-gradient(#1a243899 0,#1a243840 22%,#0000 34%,#0000 74%,#1a120a99 100%)}
.name{top:44px;font:400 116px/1 Rye;color:#f3e6c4;text-shadow:0 2px 0 #8a2a17,0 4px 0 #6b1e10,0 8px 18px #0009}
.credit{color:#f3e6c4;text-shadow:0 1px 3px #000c}.artist{color:#f3e6c4cc;text-shadow:0 1px 2px #000c}`,
        html: `<div class="scrim"></div><div class="abs name">18USA</div>
<div class="credit">Shawn Fox · Edward Reece<br>Mark Hendrickson</div><div class="artist">after Frances F. Palmer<br>Across the Continent, 1868</div>`
    }
}

const base = `
*{box-sizing:border-box}
body{margin:0}
.cover{position:relative;width:${width}px;height:${height}px;overflow:hidden;background:var(--art) center/cover}
.scrim{position:absolute;inset:0}
.abs{position:absolute;left:0;right:0;text-align:center}
.credit{position:absolute;left:22px;bottom:18px;font:600 10.5px/1.35 Cinzel;letter-spacing:.14em;text-transform:uppercase}
.artist{position:absolute;right:20px;bottom:18px;font:italic 400 9.5px/1.3 CormorantItalic;letter-spacing:.04em;text-align:right}
`

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))

/** Fetches a URL, retrying with backoff when Commons rate-limits. */
async function fetchOk(url) {
    for (let attempt = 0; ; attempt++) {
        const response = await fetch(url, { headers: { 'User-Agent': userAgent } })
        if (response.ok) return response
        if (attempt === 4) throw new Error(`${response.status} for ${url}`)
        await sleep(5000 * (attempt + 1))
    }
}

/** Downloads `url` to the cache once and returns the cached path. */
async function cached(name, url) {
    const path = join(cache, name)
    if (!existsSync(path))
        writeFileSync(path, Buffer.from(await (await fetchOk(await url())).arrayBuffer()))
    return path
}

/** A Commons file scaled to at most `sourceWidth` (3840) pixels wide, or at its original size when `full`. */
function commonsImage(title, full, sourceWidth = 3840) {
    return async () => {
        const query = new URLSearchParams({
            action: 'query',
            format: 'json',
            titles: title,
            prop: 'imageinfo',
            iiprop: 'url',
            ...(full ? {} : { iiurlwidth: `${sourceWidth}` })
        })
        const json = await (
            await fetchOk(`https://commons.wikimedia.org/w/api.php?${query}`)
        ).json()
        const info = Object.values(json.query.pages)[0].imageinfo[0]
        return full ? info.url : (info.thumburl ?? info.url)
    }
}

/** The first image on a page of a PDF, as a PNG. */
async function pdfImage(id, { url, page }) {
    const pdf = await cached(`${id}-source.pdf`, async () => url)
    const prefix = join(cache, `${id}-pdf`)
    execFileSync('pdfimages', ['-png', '-f', `${page}`, '-l', `${page}`, pdf, prefix])
    return `${prefix}-000.png`
}

/**
 * Cuts the cover's window out of its source and returns it as a JPEG data URL. A `retouch` copies
 * a strip of the source (`from`, fractions of the image) over another place (`to`), to paint out a
 * printed label with the texture beside it. A `tone` prints the window in two inks, its blacks in
 * `dark` and its whites in `light`, after an optional ImageMagick `level` stretch.
 */
async function art(id, { file, full, sourceWidth, pdf, crop, retouch, tone }) {
    const source = pdf
        ? await pdfImage(id, pdf)
        : await cached(`${id}-source`, commonsImage(file, full, sourceWidth))
    const [w, h] = execFileSync('identify', ['-format', '%w %h', `${source}[0]`], {
        encoding: 'utf8'
    })
        .split(' ')
        .map(Number)
    const left = Math.round(crop.left * w)
    const top = Math.round(crop.top * h)
    const cropWidth = Math.round((crop.right - crop.left) * w)
    const cropHeight = Math.round(cropWidth / (crop.aspect ?? width / height))
    const patches = (retouch ?? []).flatMap(({ from, to }) => [
        '(',
        '+clone',
        '-crop',
        `${Math.round(from.width * w)}x${Math.round(from.height * h)}+${Math.round(from.left * w) - left}+${Math.round(from.top * h) - top}`,
        '+repage',
        ')',
        '-geometry',
        `+${Math.round(to.left * w) - left}+${Math.round(to.top * h) - top}`,
        '-composite'
    ])
    const jpeg = join(cache, `${id}-crop.jpg`)
    execFileSync('convert', [
        `${source}[0]`,
        '-crop',
        `${cropWidth}x${cropHeight}+${left}+${top}`,
        '+repage',
        ...patches,
        ...(tone
            ? [
                  '-colorspace',
                  'Gray',
                  ...(tone.level ? ['-level', tone.level] : []),
                  '-colorspace',
                  'sRGB',
                  '+level-colors',
                  `${tone.dark},${tone.light}`
              ]
            : []),
        '-resize',
        `${width * 2}x`,
        '-quality',
        '92',
        jpeg
    ])
    return `data:image/jpeg;base64,${readFileSync(jpeg).toString('base64')}`
}

async function fontFaces() {
    const faces = []
    for (const [family, path] of Object.entries(fonts)) {
        const file = await cached(
            path.replaceAll('/', '_'),
            async () =>
                `https://raw.githubusercontent.com/google/fonts/${fontsCommit}/${path.replaceAll('[', '%5B').replaceAll(']', '%5D')}`
        )
        const data = readFileSync(file).toString('base64')
        faces.push(
            `@font-face{font-family:${family};src:url(data:font/ttf;base64,${data});font-weight:100 900}`
        )
    }
    return faces.join('\n')
}

const ids = process.argv.slice(2).length ? process.argv.slice(2) : Object.keys(covers)
const unknown = ids.filter((id) => !covers[id])
if (unknown.length)
    throw new Error(`No cover for ${unknown.join(', ')}; known: ${Object.keys(covers).join(', ')}`)

mkdirSync(cache, { recursive: true })
const faces = await fontFaces()
const browser = await chromium.launch()
try {
    const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: 2 })
    for (const id of ids) {
        const cover = covers[id]
        const style = `--art:url(${await art(id, cover)})`
        await page.setContent(
            `<!doctype html><html><head><style>${faces}${base}${cover.css}</style></head>` +
                `<body><div class="cover" style="${style}">${cover.html}</div></body></html>`
        )
        await page.evaluate(() => document.fonts.ready)
        const png = join(cache, `${id}-cover.png`)
        await page.locator('.cover').screenshot({ path: png })
        const webp = join(repo, 'games', `${id}-ui`, 'src/lib/images/cover.webp')
        execFileSync('convert', [png, '-resize', `${outputWidth}x`, '-quality', '84', webp])
        console.log(`wrote ${webp}`)
    }
} finally {
    await browser.close()
}
