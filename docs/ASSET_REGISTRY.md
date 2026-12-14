# Asset Registry

## Policy

All geometry, materials and animation in Luminara are generated in code from the
project palette (#263B50 #668F91 #9B85BB #A7BD8A #E5C991 #D5B6C8 plus natural
materials). No third-party models, textures or sounds are bundled.

## External libraries checked

| Library | Licence | Reachable from the build sandbox | Used |
|---|---|---|---|
| Poly Haven (polyhaven.com, api.polyhaven.com, dl.polyhaven.org) | CC0 | No (network policy blocks the host) | No |
| ambientCG (ambientcg.com) | CC0 | No (blocked) | No |
| Kenney (kenney.nl) | CC0 | No (blocked) | No |

All three are CC0, so their textures could be added later by downloading them on a
developer machine into `public/textures/` and listing each file here (asset name,
source URL, licence, resolution, where used).

## Procedural assets (this PR)

| Asset | Code | Notes |
|---|---|---|
| Surface materials: wood grain + plank seams, rubble stone, coursed ashlar, plaster, roof shingles, thatch, metal, woven cloth, glass | `environment/materials.js` | Triplanar world-space patterns, roughness and bump per material |
| Furniture library (40 items): tables, chairs, stools, benches, armchairs, sofas, beds, wardrobes, chests, nightstands, candles, lanterns, rugs, fireplaces, stoves, kitchen counters, wall shelves, bookshelves, shop shelving, counters, bars, barrels, crates, sacks, paintings, potted plants, bathtubs, washstands, hanging pots, herb racks, cauldron, anvil, hay bales, stalls, workbenches, globe, ladder, weapon rack, trough | `world/Interiors/roomKit.js` | |
| Room shells: plank, tile and flagstone floors, beamed ceilings, walls with door and window openings, wainscot panelling | `world/Interiors/roomKit.js` | |
| Interior layouts for 15 buildings | `world/Interiors/layouts.js` | Cottages vary by seed and mirror their plan |
| Pickups: apple, mug, loaf, book, bottle, potion, pumpkin, crate, flower pot | `world/Interiors/Pickups.jsx` | |
| Books (11 original lore texts) | `world/Interiors/books.js` | |
