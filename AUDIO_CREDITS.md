# Luminara audio credits and licences

Licences verified one by one on each asset's own page on 2026-12-14. Nothing is assumed from the platform an asset is hosted on.

## What ships today

Everything you hear in the current build is **original and generated in code** (`src/audio/`): the region music is composed live by `composer.js` from hand-written musical identities, and every ambience bed, creature call, footstep and magic sound is synthesised with the Web Audio API. It belongs to the project and needs no attribution.

No third-party recording is committed yet. The assets below are the researched, licence-checked recordings that can replace any procedural sound. Download them, run `node tools/audio-import.mjs <folder>`, and they take over their slot automatically through `public/audio/manifest.json`. The machine-readable version of this table is `tools/audio-catalog.json`.

## Sources reviewed

| Platform | Licence found | Decision |
|---|---|---|
| OpenGameArt | Per asset (CC0, CC-BY, CC-BY-SA, GPL, OGA-BY). Searched with the CC0 filter, then re-read each page. | Main source. Only CC0 assets are catalogued, so no attribution or share-alike duties apply. |
| Kenney Audio | CC0 on each pack page (RPG Audio, Impact Sounds, Interface Sounds, UI Audio checked). | Footsteps and foley. |
| Freesound | Per sound: CC0, CC-BY or CC-BY-NC; downloading needs an account. | Used indirectly: Fantozzi's CC0 footsteps are mirrored on OpenGameArt. Avoid CC-BY-NC sounds (no commercial use). |
| Pixabay Music and Sound Effects | Pixabay Content License: free, commercial use allowed, no attribution, but no redistribution "on a standalone basis". | Fine to use inside the game. Raw files should not sit in a public repository, so none are catalogued for committing. |
| Sonniss GDC Game Audio Bundles | Royalty free, commercial use, no attribution; licensed for media production only, no AI/ML training. Bundles are tens of GB. | Good for later sound design. Raw files must not be redistributed, so keep them out of the public repo. |

## Asset catalogue

"Starter" marks the set `audio-import.mjs` imports by default. Slot is where the file plays in the game.

| Asset | Author | Source | Licence | Intended use | Format | Starter | Slot |
|---|---|---|---|---|---|---|---|
| Town Theme RPG | cynicmusic (The Cynic Project) | [link](https://opengameart.org/content/town-theme-rpg) | CC0 | Mossmere Village by day: warm, gentle, cheerful | mp3 | yes | music.village.day |
| Medieval: Market Day | RandomMind | [link](https://opengameart.org/content/medieval-market-day) | CC0 | Mossmere Village by day: lute and flute market tune | mp3, wav (looped version included) | yes | music.village.day |
| Peaceful Town | ARoachIFoundOnMyPillow | [link](https://opengameart.org/content/peaceful-town) | CC0 | Mossmere Village alternate | mp3, ogg |  | music.village.day |
| First Light Particles (atmospheric piano/ambient) | Yoiyami | [link](https://opengameart.org/content/first-light-particles-%E2%80%93-cc0-atmospheric-pianoambient-track) | CC0 | Mossmere Village at night: soft piano | wav | yes | music.village.night |
| Forest Whisper Theme | Cleyton Kauffman | [link](https://opengameart.org/content/forest-whisper-theme) | CC0 | Whispering Woods: enchanted forest, flute and strings | zip (audio inside) | yes | music.woods.day |
| Beautiful Forest [Orchestra] | nene | [link](https://opengameart.org/content/beautiful-forest-orchestra) | CC0 | Whispering Woods: orchestral forest theme | ogg, wav | yes | music.woods.day |
| Yellow Flowers and Tall Mossy Trees | Écrivain | [link](https://opengameart.org/content/yellow-flowers-and-tall-mossy-trees) | CC0 | Whispering Woods alternate (harp) | ogg |  | music.woods.day |
| Mystical Enigmatic Background Music | Cleyton Kauffman | [link](https://opengameart.org/content/mystical-enigmatic-background-music) | CC0 | Whispering Woods at night: mysterious, ethereal | mp3 | yes | music.woods.night |
| Another August | cynicmusic (The Cynic Project) | [link](https://opengameart.org/content/another-august) | CC0 | Silverstream: relaxing piano | mp3 | yes | music.river.day |
| Meadow Thoughts | Écrivain | [link](https://opengameart.org/content/meadow-thoughts) | CC0 | Silverstream: gentle harp and strings | ogg |  | music.river.day |
| Yoiyami Core Theme – Deep Blue Ambient Piano | Yoiyami | [link](https://opengameart.org/content/yoiyami-core-theme-%E2%80%93-deep-blue-ambient-piano) | CC0 | Silverstream at night: flowing ambient piano | wav | yes | music.river.night |
| Lost in the meadows | HaelDB | [link](https://opengameart.org/content/lost-in-the-meadows) | CC0 (dual-licensed OGA-BY 3.0 / CC0; we use CC0) | Fernwood Hills: open, peaceful | flac | yes | music.hills.day |
| Medieval: Exploration | RandomMind | [link](https://opengameart.org/content/medieval-exploration) | CC0 | Fernwood Hills: gentle adventure | mp3, wav | yes | music.hills.day |
| Sunset Plains | Yoiyami | [link](https://opengameart.org/content/sunset-plains) | CC0 | Fernwood Hills at dusk and night | wav |  | music.hills.night |
| Blue Meadow In Green Sky | yd | [link](https://opengameart.org/content/blue-meadow-in-green-sky) | CC0 | Fernwood Hills alternate (flute) | ogg |  | music.hills.day |
| Village Ruins | isaiah658 | [link](https://opengameart.org/content/village-ruins) | CC0 | The Old Ruins: ancient, melancholy | mp3, ogg | yes | music.ruins.day |
| Isle of Avalon | The Oracle | [link](https://opengameart.org/content/isle-of-avalon) | CC0 | The Old Ruins: mystical | ogg |  | music.ruins.night |
| Mirror Lake | Joth | [link](https://opengameart.org/content/mirror-lake) | CC0 | Starfall Lake: serene and reflective | mp3 | yes | music.lake.day |
| Mysterious Sparrow Lake | Tozan | [link](https://opengameart.org/content/mysterious-sparrow-lake) | CC0 | Starfall Lake alternate | ogg, mid |  | music.lake.day |
| Pondering the Cosmos | Ruskerdax | [link](https://opengameart.org/content/pondering-the-cosmos) | CC0 | Starfall Lake under the celestial sky | mp3 | yes | music.lake.night |
| Fantasy: Rising Moon | RandomMind | [link](https://opengameart.org/content/fantasy-rising-moon) | CC0 | Night anywhere in the open: magical, calm | mp3 | yes | music.wilds.night |
| The Field Of Dreams | pauliuw | [link](https://opengameart.org/content/the-field-of-dreams) | CC0 | Open country between regions | mp3 |  | music.wilds.day |
| The Budding of Consciousness (Yoiyami Blue Series No.4) | Yoiyami | [link](https://opengameart.org/content/the-budding-of-consciousness-%E2%80%93-cc0-ambient-minimalist-theme-yoiyami-blue-series-%E2%80%93-no4) | CC0 | Title screen | wav | yes | music.menu.day |
| Ambient Bird Sounds | isaiah658 | [link](https://opengameart.org/content/ambient-bird-sounds) | CC0 | Daytime birdsong bed (village, woods, hills) | ogg | yes | ambience.birds |
| Forest Ambience (seamless loop) | TinyWorlds | [link](https://opengameart.org/content/forest-ambience) | CC0 | Whispering Woods bed | mp3 | yes | ambience.forest |
| Sea and river wave sounds (Vistula, short) | RandomMind | [link](https://opengameart.org/content/sea-and-river-wave-sounds) | CC0 | Silverstream water; trimmed to a 60 s loop | mp3 (5 min) | yes | ambience.river |
| wind1-5 (synthesised wind) | Luke.RUSTLTD | [link](https://opengameart.org/content/wind1) | CC0 | Wind bed (hills, high ground, ruins) | wav | yes | ambience.wind |
| Crickets Ambient Noise (loopable) | Wolfgang_ (Ted Kerr) | [link](https://opengameart.org/content/crickets-ambient-noise-loopable) | CC0 | Night insects | mp3 | yes | ambience.crickets |
| Fireplace Sound loop | PagDev | [link](https://opengameart.org/content/fireplace-sound-loop) | CC0 | Campfires and the forge | wav | yes | ambience.fire |
| Loopable Dungeon Ambience | JaggedStone | [link](https://opengameart.org/content/loopable-dungeon-ambience) | CC0 | The Old Ruins: low wind and drips | ogg | yes | ambience.ruins |
| Mild Wind Background Noise | Bashar3A | [link](https://opengameart.org/content/mild-wind-background-noise) | CC0 | Alternative wind bed (not mapped) | wav |  | not mapped |
| Park ambiences (birds, river, wind) | Thimras | [link](https://opengameart.org/content/park-ambiences) | CC0 | High-quality alternatives; large files, not mapped by default | wav (75-100 MB each) |  | not mapped |
| Impact Sounds (footsteps on grass, wood, concrete, carpet, snow) | Kenney | [link](https://kenney.nl/assets/impact-sounds) | CC0 | Footsteps per surface | ogg (zip) | yes | oneshots.footstep.grass, oneshots.footstep.wood, oneshots.footstep.stone |
| RPG Audio (footsteps, cloth, foley) | Kenney | [link](https://kenney.nl/assets/rpg-audio) | CC0 | Dirt footsteps, jump cloth rustle | ogg (zip) | yes | oneshots.footstep.dirt, oneshots.jump |
| Interface Sounds | Kenney | [link](https://kenney.nl/assets/interface-sounds) | CC0 | Optional menu sounds (procedural harp plucks are used by default) | ogg (zip) |  | not mapped |
| Fantozzi's Footsteps (Grass/Sand & Stone) | Fantozzi (Freesound), packaged by qubodup | [link](https://opengameart.org/content/fantozzis-footsteps-grasssand-stone) | CC0 | Alternative grass/stone footsteps | 7z |  | not mapped |
| Water Splash and sand footsteps | Peludo | [link](https://opengameart.org/content/water-splash-and-sand-footsteps) | CC0 | Alternative water steps | wav, mp3 |  | not mapped |
| Magic Spell SFX | JaggedStone | [link](https://opengameart.org/content/magic-spell-sfx) | CC0 | Optional magic accents (procedural, key-matched chimes are used by default) | ogg |  | not mapped |
| 80 CC0 RPG SFX | rubberduck | [link](https://opengameart.org/content/80-cc0-rpg-sfx) | CC0 | Future interactions (books, doors, items) | zip |  | not mapped |
| Bell dings/chimes | PWL | [link](https://opengameart.org/content/bell-dingschimes) | CC0 | Optional discovery chime | wav |  | not mapped |
| Teleport Spell | Ogrebane | [link](https://opengameart.org/content/teleport-spell) | CC0 | Future fast travel | wav |  | not mapped |

## Credit the authors asked for

CC0 needs no credit, but these authors asked for one politely, and the in-game About screen should list them once their tracks ship:

- **Town Theme RPG**: Author asks for credit: The Cynic Project / cynicmusic.com / pixelsphere.org
- **Forest Whisper Theme**: Author asks for credit: Music by Cleyton Kauffman, soundcloud.com/cleytonkauffman
- **Mystical Enigmatic Background Music**: Author asks for credit: Music by Cleyton Kauffman
- **Another August**: Author asks for credit: The Cynic Project / cynicmusic.com / pixelsphere.org
- **Village Ruins**: Credit not required but appreciated
- **Mirror Lake**: Author asks for credit: Joth, opengameart.org/users/joth
- **Water Splash and sand footsteps**: Author asks to reference their itch.io page
