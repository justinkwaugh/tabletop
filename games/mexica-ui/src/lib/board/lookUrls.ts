// Written by scripts/render-looks.mjs: the file of every look, by name.
import bridgeEwBack from '../images/looks/bridge-ew-back.webp'
import bridgeEwBackFlat from '../images/looks/bridge-ew-back-flat.webp'
import bridgeEwFront from '../images/looks/bridge-ew-front.webp'
import bridgeEwFrontFlat from '../images/looks/bridge-ew-front-flat.webp'
import bridgeNs from '../images/looks/bridge-ns.webp'
import bridgeNsFlat from '../images/looks/bridge-ns-flat.webp'
import canal from '../images/looks/canal.webp'
import canalOverBank from '../images/looks/canal-over-bank.webp'
import lake from '../images/looks/lake.webp'
import lakeBeyond from '../images/looks/lake-beyond.webp'
import lakeOverBank from '../images/looks/lake-over-bank.webp'
import mask from '../images/looks/mask.webp'
import palace from '../images/looks/palace.webp'
import palaceFlat from '../images/looks/palace-flat.webp'
import paving from '../images/looks/paving.webp'
import pilli from '../images/looks/pilli.webp'
import pilliFlat from '../images/looks/pilli-flat.webp'
import pilliShine from '../images/looks/pilli-shine.webp'
import pilliShineFlat from '../images/looks/pilli-shine-flat.webp'
import pinches from '../images/looks/pinches.webp'
import plaster from '../images/looks/plaster.webp'
import shore from '../images/looks/shore.webp'
import slopeCornerNe from '../images/looks/slope-corner-ne.webp'
import slopeCornerNw from '../images/looks/slope-corner-nw.webp'
import slopeCornerSe from '../images/looks/slope-corner-se.webp'
import slopeCornerSw from '../images/looks/slope-corner-sw.webp'
import slopeCoveNe from '../images/looks/slope-cove-ne.webp'
import slopeCoveNw from '../images/looks/slope-cove-nw.webp'
import slopeCoveSe from '../images/looks/slope-cove-se.webp'
import slopeCoveSw from '../images/looks/slope-cove-sw.webp'
import slopeE from '../images/looks/slope-e.webp'
import slopeN from '../images/looks/slope-n.webp'
import slopeS from '../images/looks/slope-s.webp'
import slopeW from '../images/looks/slope-w.webp'
import soil from '../images/looks/soil.webp'
import spillENAcross16 from '../images/looks/spill-e-n-across-16.webp'
import spillENAcross8 from '../images/looks/spill-e-n-across-8.webp'
import spillESAcross16 from '../images/looks/spill-e-s-across-16.webp'
import spillESAcross8 from '../images/looks/spill-e-s-across-8.webp'
import spillESAlong16 from '../images/looks/spill-e-s-along-16.webp'
import spillNEAcross12 from '../images/looks/spill-n-e-across-12.webp'
import spillNEAcross16 from '../images/looks/spill-n-e-across-16.webp'
import spillNEAcross8 from '../images/looks/spill-n-e-across-8.webp'
import spillNEAlong12 from '../images/looks/spill-n-e-along-12.webp'
import spillNWAcross12 from '../images/looks/spill-n-w-across-12.webp'
import spillNWAcross16 from '../images/looks/spill-n-w-across-16.webp'
import spillNWAcross8 from '../images/looks/spill-n-w-across-8.webp'
import spillNWAlong12 from '../images/looks/spill-n-w-along-12.webp'
import spillSEAcross12 from '../images/looks/spill-s-e-across-12.webp'
import spillSEAcross16 from '../images/looks/spill-s-e-across-16.webp'
import spillSEAcross8 from '../images/looks/spill-s-e-across-8.webp'
import spillSEAlong12 from '../images/looks/spill-s-e-along-12.webp'
import spillSEAlong16 from '../images/looks/spill-s-e-along-16.webp'
import spillSWAcross12 from '../images/looks/spill-s-w-across-12.webp'
import spillSWAcross16 from '../images/looks/spill-s-w-across-16.webp'
import spillSWAcross8 from '../images/looks/spill-s-w-across-8.webp'
import spillSWAlong12 from '../images/looks/spill-s-w-along-12.webp'
import spillSWAlong16 from '../images/looks/spill-s-w-along-16.webp'
import spillWNAcross12 from '../images/looks/spill-w-n-across-12.webp'
import spillWNAcross16 from '../images/looks/spill-w-n-across-16.webp'
import spillWNAcross8 from '../images/looks/spill-w-n-across-8.webp'
import spillWNAlong12 from '../images/looks/spill-w-n-along-12.webp'
import spillWSAcross12 from '../images/looks/spill-w-s-across-12.webp'
import spillWSAcross16 from '../images/looks/spill-w-s-across-16.webp'
import spillWSAcross8 from '../images/looks/spill-w-s-across-8.webp'
import spillWSAlong16 from '../images/looks/spill-w-s-along-16.webp'
import temple1 from '../images/looks/temple-1.webp'
import temple1Flat from '../images/looks/temple-1-flat.webp'
import temple2 from '../images/looks/temple-2.webp'
import temple2Flat from '../images/looks/temple-2-flat.webp'
import temple3 from '../images/looks/temple-3.webp'
import temple3Flat from '../images/looks/temple-3-flat.webp'
import temple4 from '../images/looks/temple-4.webp'
import temple4Flat from '../images/looks/temple-4-flat.webp'
import token from '../images/looks/token.webp'
import tokenFlat from '../images/looks/token-flat.webp'

export const LOOK_URLS: Record<string, string> = {
    'bridge-ew-back': bridgeEwBack,
    'bridge-ew-back-flat': bridgeEwBackFlat,
    'bridge-ew-front': bridgeEwFront,
    'bridge-ew-front-flat': bridgeEwFrontFlat,
    'bridge-ns': bridgeNs,
    'bridge-ns-flat': bridgeNsFlat,
    canal: canal,
    'canal-over-bank': canalOverBank,
    lake: lake,
    'lake-beyond': lakeBeyond,
    'lake-over-bank': lakeOverBank,
    mask: mask,
    palace: palace,
    'palace-flat': palaceFlat,
    paving: paving,
    pilli: pilli,
    'pilli-flat': pilliFlat,
    'pilli-shine': pilliShine,
    'pilli-shine-flat': pilliShineFlat,
    pinches: pinches,
    plaster: plaster,
    shore: shore,
    'slope-corner-ne': slopeCornerNe,
    'slope-corner-nw': slopeCornerNw,
    'slope-corner-se': slopeCornerSe,
    'slope-corner-sw': slopeCornerSw,
    'slope-cove-ne': slopeCoveNe,
    'slope-cove-nw': slopeCoveNw,
    'slope-cove-se': slopeCoveSe,
    'slope-cove-sw': slopeCoveSw,
    'slope-e': slopeE,
    'slope-n': slopeN,
    'slope-s': slopeS,
    'slope-w': slopeW,
    soil: soil,
    'spill-e-n-across-16': spillENAcross16,
    'spill-e-n-across-8': spillENAcross8,
    'spill-e-s-across-16': spillESAcross16,
    'spill-e-s-across-8': spillESAcross8,
    'spill-e-s-along-16': spillESAlong16,
    'spill-n-e-across-12': spillNEAcross12,
    'spill-n-e-across-16': spillNEAcross16,
    'spill-n-e-across-8': spillNEAcross8,
    'spill-n-e-along-12': spillNEAlong12,
    'spill-n-w-across-12': spillNWAcross12,
    'spill-n-w-across-16': spillNWAcross16,
    'spill-n-w-across-8': spillNWAcross8,
    'spill-n-w-along-12': spillNWAlong12,
    'spill-s-e-across-12': spillSEAcross12,
    'spill-s-e-across-16': spillSEAcross16,
    'spill-s-e-across-8': spillSEAcross8,
    'spill-s-e-along-12': spillSEAlong12,
    'spill-s-e-along-16': spillSEAlong16,
    'spill-s-w-across-12': spillSWAcross12,
    'spill-s-w-across-16': spillSWAcross16,
    'spill-s-w-across-8': spillSWAcross8,
    'spill-s-w-along-12': spillSWAlong12,
    'spill-s-w-along-16': spillSWAlong16,
    'spill-w-n-across-12': spillWNAcross12,
    'spill-w-n-across-16': spillWNAcross16,
    'spill-w-n-across-8': spillWNAcross8,
    'spill-w-n-along-12': spillWNAlong12,
    'spill-w-s-across-12': spillWSAcross12,
    'spill-w-s-across-16': spillWSAcross16,
    'spill-w-s-across-8': spillWSAcross8,
    'spill-w-s-along-16': spillWSAlong16,
    'temple-1': temple1,
    'temple-1-flat': temple1Flat,
    'temple-2': temple2,
    'temple-2-flat': temple2Flat,
    'temple-3': temple3,
    'temple-3-flat': temple3Flat,
    'temple-4': temple4,
    'temple-4-flat': temple4Flat,
    token: token,
    'token-flat': tokenFlat
}
