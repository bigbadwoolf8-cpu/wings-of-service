# Nation livery and markings spec

Wings of Service · Dec 30, 2026 · @Salil

This spec turns the four nation sheets into liveries the game applies by itself when a player picks a nation. Every aircraft gets the same set of layers, a procedural camouflage and projected decals, so the scheme works on all 108 models without painting each one by hand.

## Before the art team starts

The sheets are the source of truth, but they need these fixes first.

- **The game uses different colours today.** `fiction.js` gives Tamaran a red third colour, Wessmark green, grey and red, and Drovenia slate and orange. Replace those with the sheet colours below.
- **Text on the sheets has errors.** Wessmark has “Scherni for Wessmark Agroe”, “Lowrvis” and “Dramattic/Slale Gray”. Tamaran has “Toope art / lovarding”. Aurelia’s navy motto reads “DEFENSUR”, which should be “DEFENSOR”. None of these words should go onto an aircraft.
- **Some swatch codes don’t match their swatches.** Drovenian `#32253E` is a dark purple and `#BF999E` a pinkish grey, while both swatches look neutral grey. Tamaran `#DIC7A3` is not valid hex; it is taken here as `#D1C7A3`. The values below use the sheet’s hex codes, so check them against a swatch on screen.
- **The Tamaran F-16 carries a second, US-style star-and-bar roundel aft.** Drop it. The roundel on the intake is the correct one.
- **Use redrawn art, not the sheet images.** The emblems were generated as images, so they are low resolution and some lettering is wrong. Every emblem needs a clean vector version at 1024 px before it goes into the decal atlas.
- **Wessmark has a real-world resemblance worth a decision.** A black cross edged in gold on red is very close to the 1944 Wirth flag, which some far-right groups in Germany use today. The arms’ black eagle is also close to Germany’s. One option is to change the cross’s black to a different colour, or move the cross off-centre, before release.

## Shared system for all four nations

All four nations use the same layer stack, decal zones and serial rules. Only the values change.

### Layer order

1. **Base camouflage**: a procedural pattern worked out from the aircraft’s own shape, with an underside colour where the surface faces down.
2. **Weathering and panel lines**: a tiling grime and exhaust-soot mask. Soot darkens the area aft of each nozzle.
3. **National markings**: roundels, tail flash, flag and crest, each a projected decal.
4. **Stencils and wear**: serials, walkway lines, warning triangles, plus chipping along leading edges.

Keep glass, gear, propellers, weapons and nozzles out of layers 1 to 3. The nozzles keep their bare metal.

### Why decals are projected, not UV-mapped

The 108 models come from many sources, each with its own UV layout. A single UV atlas can’t line up across all of them. Each marking is placed instead by an anchor in the aircraft’s own frame: a fraction of its length (0 at the nose, 1 at the tail), a fraction of its half-span, and the surface it lies on. The game projects the decal onto the mesh at that point. Textures for all decals live in one 4096 × 4096 atlas per nation.

| Zone | Anchor (length · span · surface) | Size | Carries |
| --- | --- | --- | --- |
| Upper wing, left | 0.55–0.65 · 0.6 · wing top | 0.45 × local chord | Roundel |
| Lower wing, right | 0.55–0.65 · 0.6 · wing bottom | 0.45 × local chord | Roundel |
| Fuselage sides | 0.30–0.40 · side · fuselage | 0.35 × fuselage height | Roundel (Wessmark, Tamaran, Aurelia) or star (Drovenia) |
| Fin, outer face | 0.85 · fin · upper third | 0.30 × fin chord | Tail flash or flag |
| Fin, lower | 0.88 · fin · lower third | text height 0.35 m | Serial |
| Nose, left side | 0.12 · side · forward fuselage | 0.6 m | Crest (commander and display aircraft only) |
| Nose, both sides | 0.15 · side · forward fuselage | 0.7 m | Navy crest (naval aircraft) |
| Spine | 0.45 · centreline · top | 0.5 m | Air Force wings badge (optional) |
| Intake or fuselage, aft of cockpit | 0.25 · side | 0.12 m | Warning triangles and rescue stencils |

On twin-fin aircraft, both fins carry the flash and serial on their outer faces. On a tailless aircraft (B-2, F-117), the flash goes on the upper wing at 0.8 of span and the serial on the nose gear door.

### Serial numbers

Format: `<prefix>-<3 digits>`. Air forces use a two-letter prefix and navies add N: `AR-204`, `ARN-311`. The first digit is the role.

| First digit | Role |
| --- | --- |
| 1 | Trainer |
| 2 | Fighter |
| 3 | Strike and attack |
| 4 | Bomber |
| 5 | Transport and tanker |
| 6 | Patrol, AEW and reconnaissance |
| 7 | Remotely piloted |
| 8 | Interceptor and air superiority |

The last two digits are the player’s squadron slot, so a pilot’s own aircraft keeps its number through a career.

### Low-visibility and night

Each nation has a low-vis set: the same shapes in two greys taken from its own camouflage, with no white or gold. The game picks it automatically for night and EW missions, and players can force it in the hangar. Serials and stencils turn dark grey on light camouflage and light grey on dark.

## Aurelian Republic

A soft-edged three-tone sea camouflage in blue and sand, with navy-and-gold markings. Serials run `AR-###` (Air Corps) and `ARN-###` (Naval Force).

### Livery and camouflage

| Role | Hex | Finish | Roughness | Metallic |
| --- | --- | --- | --- | --- |
| Primary (largest area) | `#A8D0E6` sky blue | Matte | 0.78 | 0 |
| Secondary | `#3A506B` deep sea blue | Matte | 0.80 | 0 |
| Tertiary | `#C8B273` sun sand | Matte | 0.76 | 0 |
| Underside (proposed, not on the sheet) | `#C9DDE9` pale blue | Matte | 0.75 | 0 |
| Radome and fin cap | `#C8B273` | Semi-gloss | 0.45 | 0 |
| Gold trim | `#D4AF37` | Metallic | 0.35 | 0.85 |

**Pattern: maritime wave.** It is made of rounded patches with soft edges about 2% of the aircraft’s length wide, like light on water. Proportions are 50% primary, 32% secondary, 18% tertiary. Patches are 8–14% of the aircraft’s length and stretch 1.6 times along it, so they read as swells running fore and aft. Sand patches stay on the upper surfaces and mostly on the forward half. The underside colour takes over where the surface faces more than 30° downward, with a 10° blend.

**Low-vis and night.** The scheme turns to `#3A506B` and `#5C708A` only, with no sand. The roundel and flash become `#7E90A6` outlines on the camouflage, with no white or gold.

### Markings

| Marking | Where | Size | Notes |
| --- | --- | --- | --- |
| Roundel: navy disc, gold ring, white and gold eight-point star inside a laurel | Upper left wing, lower right wing, fuselage sides | Wing 0.45 × chord, fuselage 0.35 × height | On fuselages, the forward half of the intake or just aft of the cockpit |
| Tail flash: navy, gold and white bands, top to bottom | Outer fin, rear upper third, following the trailing edge | 0.30 × fin chord | Bands equal height |
| Gold star | Fin, ahead of the flash | 0.12 × fin chord | Gold `#D4AF37`, metallic |
| National flag | Cockpit rail, left side | 0.25 × 0.17 m | 2:3, with the sun and laurel |
| Coat of arms | Nose, left side | 0.6 m | Commander and display aircraft only |
| Air Corps wings | Spine, behind the canopy | 0.5 m | Optional |
| Serial `AR-###` | Lower fin, both faces | 0.35 m text | Navy `#1B2A4A` on light paint, white on dark |

**Naval Force aircraft** (carrier jets, E-2D, C-2A, P-8): the naval crest (anchor and tridents in a rope ring) goes on both sides of the nose at 0.7 m. The serial becomes `ARN-###`, repeated 0.25 m high on the tailhook fairing. Patrol aircraft also carry `NAVY` in 0.4 m navy capitals along the rear fuselage.

### National accents

Aurelian aircraft have gold trim: a 4 cm metallic gold pinstripe edges the fin cap and runs in a ring around the radome base. Display aircraft add a gold sunburst behind the nose crest.

### Selection screen and HUD

> *“The Aurelian Republic guards a coast of a thousand harbours. Its Air Corps flies by one creed, Virtus · Libertas · Unitas: valour, freedom, unity.”*

| Use | Colour |
| --- | --- |
| Background | `#1B2A4A` navy |
| Panels | `#24365C` |
| Text | `#F5F1E6` parchment |
| Accent (buttons, selection frame) | `#D4AF37` gold |
| HUD accent (titles, objectives) | `#E9C46A` light gold, readable against sky |

## Tamaran Federation

A hard-edged four-tone forest and coast camouflage, with teal-ringed star roundels and the phoenix flag on the fin. Serials run `TF-###` (Federal Air Force) and `TFN-###` (Federal Navy).

### Livery and camouflage

| Role | Hex | Finish | Roughness | Metallic |
| --- | --- | --- | --- | --- |
| Primary | `#335932` forest green | Matte | 0.84 | 0 |
| Secondary | `#4A6B6C` coastal grey-teal | Matte | 0.82 | 0 |
| Tertiary | `#1A3A3A` deep shadow | Matte | 0.86 | 0 |
| Highlight | `#D1C7A3` dune sand | Matte | 0.80 | 0 |
| Underside (proposed) | `#AEB8B0` light grey-green | Matte | 0.78 | 0 |
| Radome | `#4A4F4F` dark grey | Semi-gloss | 0.50 | 0 |
| Bronze trim | `#E5A93C` | Metallic | 0.40 | 0.80 |

**Pattern: forest and littoral disruptive.** It is made of irregular organic patches with crisp edges and no blending, like woodland camouflage. Proportions are 38% primary, 30% secondary, 20% tertiary, 12% sand. Patches are 6–12% of the aircraft’s length. Each sand patch sits along the edge of a dark patch, never alone. The pattern wraps continuously over the fuselage spine, and the underside starts where the surface faces more than 35° down, with a hard edge and a 2 cm blend.

**Low-vis and night.** The scheme turns to `#1A3A3A` and `#4A6B6C`. The roundel keeps its shape in `#6F8A8A`, and the star is just an outline.

### Markings

| Marking | Where | Size | Notes |
| --- | --- | --- | --- |
| Roundel: teal ring, white disc, bronze-gold eight-point star | Upper left wing, lower right wing | 0.45 × chord | Wings carry the disc only, without bars |
| Roundel with emerald and teal wing bars | Fuselage sides or intake | Disc 0.35 × height, bars 1.6 × disc either side | The only fuselage roundel |
| National flag, the diagonal white band with phoenix and stars | Outer fin, upper third | 0.32 × fin chord | Also the tail flash |
| Coat of arms (griffin and stag) | Nose, left side | 0.6 m | Commander and display aircraft only |
| Air Force wings (eagle and compass star) | Spine | 0.5 m | Optional |
| Serial `TF-###` | Lower fin, both faces | 0.35 m text | Sand `#D1C7A3` text, low contrast as the sheet’s note asks |

**Federal Navy aircraft:** the naval crest (ship’s wheel and anchor between sea serpents) goes on both sides of the nose at 0.7 m. The serial becomes `TFN-###`. Maritime patrol types add a 0.3 m teal band around the rear fuselage.

### National accents

Tamaran aircraft have teal sensor pods: targeting pods, IRST housings and the fin-top ECM fairing are painted `#008080` semi-gloss (roughness 0.45). The fin cap and the pitot boom carry bronze-gold trim.

### Selection screen and HUD

> *“Many provinces, one sky. The Tamaran Federation rose from the ashes of its old wars under the phoenix: E Pluribus Concordia, out of many, harmony.”*

| Use | Colour |
| --- | --- |
| Background | `#0F4C3A` emerald |
| Panels | `#14594A` |
| Text | `#F1F5F2` |
| Accent (buttons, selection frame) | `#E5A93C` bronze gold |
| HUD accent (titles, objectives) | `#3FC9B8` light teal |

## Kingdom of Wessmark

A large angular winter splinter in slate, pine and snow grey, with crowned cross roundels and a gold-leaf crown on the fin. Serials run `WM-###` (Royal Air Force) and `WMN-###` (Royal Navy).

### Livery and camouflage

| Role | Hex | Finish | Roughness | Metallic |
| --- | --- | --- | --- | --- |
| Primary | `#A3B1B8` snow grey | Matte | 0.80 | 0 |
| Secondary | `#2F3538` slate | Matte | 0.82 | 0 |
| Tertiary | `#253328` deep pine | Matte | 0.84 | 0 |
| Splinter accent | `#111111` iron black | Matte | 0.86 | 0 |
| Underside (proposed) | `#C3CCD1` pale snow grey | Matte | 0.76 | 0 |
| Radome | `#2F3538` | Semi-gloss | 0.48 | 0 |
| Gold leaf | `#D4AF37` | Metallic | 0.30 | 0.90 |

**Pattern: Nordic geometric splinter.** It is made of straight-edged polygons with three to five sides and sharp edges. Each polygon is 10–20% of the aircraft’s length, with edges set at 25–65° to the fuselage axis so none run parallel to panel lines. Proportions are 42% snow grey, 28% slate, 22% pine, 8% black. Black appears only as thin slivers, 0.3–0.6 m wide, along slate edges. The underside starts at 30° down, with a straight, hard demarcation line along the fuselage.

**Low-vis and night.** Snow grey becomes `#6E7A80` and slate stays, with no pine or black. The roundel becomes a `#4A5357` outline with no crimson or gold. The fin crown is left off.

### Markings

| Marking | Where | Size | Notes |
| --- | --- | --- | --- |
| Roundel: crimson outer ring, gold ring, white disc, black cross with a gold crown at its centre | Upper left wing, lower right wing, fuselage sides | Wing 0.45 × chord, fuselage 0.35 × height | Fuselage roundel under the canopy rail, ahead of the wing root |
| Tail flash: the national cross flag | Outer fin, mid-height, near the trailing edge | 0.25 × fin chord | Flag ratio 2:3 |
| Gold crown | Fin, above the flash, near the tip | 0.12 × fin chord | Gold leaf, metallic |
| Coat of arms (lions and mantle) | Nose, left side | 0.6 m | Commander, royal flight and display aircraft only |
| Air Force eagle with crown and sword | Spine | 0.5 m | Optional |
| Serial `WM-###` | Lower fin, both faces | 0.35 m text | Black `#111111` on snow grey |
| Warning triangles | Intake and canopy frame | 0.12 m | Red outline, as on the sheet |

**Royal Navy aircraft:** the naval crest (crowned blue disc, anchor and crossed swords in laurel) goes on both sides of the nose at 0.7 m. The serial becomes `WMN-###`. Carrier aircraft carry `ROYAL NAVY` in 0.3 m black capitals on the rear fuselage.

### National accents

Wessmark aircraft have a gold-leaf royal tail. Every fin carries the crown, and aircraft of the Royal Flight and squadron commanders also get a 10 cm gold-leaf band along the fin’s leading edge and tip. The gold-leaf shader uses a slightly brushed normal map so it catches light differently from paint.

### Selection screen and HUD

> *“The oldest crown of the north still flies its banners. Wessmark’s pilots swear one oath, Pro Rege et Patria: for king and country.”*

| Use | Colour |
| --- | --- |
| Background | `#141414` iron black |
| Panels | `#1F1D1B` |
| Text | `#F3EEE2` parchment |
| Accent (buttons, selection frame) | `#8B0000` crimson with a `#D4AF37` gold edge |
| HUD accent (titles, objectives) | `#E8C35A` gold, since crimson is too dark against sky |

## Drovenian Union

A wedge-shaped four-tone industrial splinter, with red-and-gold stars, red fin flashes and red wingtips. Serials run `DU-###` (Air Force) and `DUN-###` (Navy).

### Livery and camouflage

| Role | Hex | Finish | Roughness | Metallic |
| --- | --- | --- | --- | --- |
| Primary | `#A9AAA6` frontier grey (the sheet's #BF999E renders pink) | Matte | 0.80 | 0 |
| Secondary | `#3F4733` olive drab | Matte | 0.84 | 0 |
| Tertiary | `#6B5B49` earth brown | Matte | 0.84 | 0 |
| Dark | `#33353A` iron shadow (the sheet's #32253E renders purple) | Matte | 0.86 | 0 |
| Underside (proposed) | `#9EA7AE` blue-grey | Matte | 0.72 | 0 |
| Radome | `#9AA0A4` light grey | Semi-gloss | 0.50 | 0 |
| Red wingtips and flash | `#990000` | Semi-gloss | 0.45 | 0 |
| Gold outline | `#E5B22E` | Metallic | 0.40 | 0.75 |

**Pattern: angular industrial frontier.** It is made of long, narrow wedges and trapezoids with hard edges, like sheet steel laid at angles. Wedges are 12–25% of the aircraft’s length, angled 15–40° off the fuselage axis, mostly pointing aft. Proportions are 35% grey, 25% olive, 25% brown, 15% dark. Each dark wedge touches a brown one. The underside starts at 30° down, with a wavy line along the fuselage.

**Low-vis and night.** The scheme turns to `#3F4733` and `#33353A`. Stars become `#5A5F55` outlines, and the wingtips and flash turn dark grey.

### Markings

| Marking | Where | Size | Notes |
| --- | --- | --- | --- |
| Roundel: red star with gold edge and a grey gear holding a white star | Upper left wing, lower right wing | 0.5 × chord | Point of the star faces forward |
| Plain red star with gold edge and a small roundel in its centre | Fuselage sides, under the cockpit | 0.4 × height | As on the sheet’s side view |
| Fin star with roundel | Outer fin, upper half | 0.30 × fin chord | Both faces |
| Tail flash: a red band | Fin trailing edge, top 40% | 0.12 × fin chord | Red `#990000` |
| Red arrow stripes | Forward fuselage, from the intake lip back along the wing root | 0.15 m wide | Two parallel lines, as on the sheet |
| Coat of arms (gear, hammer and spanner in a wheat wreath) | Nose, left side | 0.6 m | Commander and display aircraft only |
| Air Force wings (star on gear with propeller) | Spine | 0.5 m | Optional |
| Serial `DU-###` | Fin, below the star | 0.4 m text | White `#FFFFFF`, stencil style |

**Navy aircraft:** the naval crest (anchor over a star in a gear and rope ring) goes on both sides of the nose at 0.7 m. The serial becomes `DUN-###`. Carrier aircraft repeat the red star on the tailhook fairing at 0.25 m.

### National accents

Drovenian aircraft have iron-red wingtips: the outer 6% of each wing and tailplane span is painted red, ending in a straight chordwise line. Intake lips get a 5 cm red ring.

### Selection screen and HUD

> *“Forged in the foundries of the frontier, the Drovenian Union builds its wings as it builds its cities: Labor · Unitas · Defensio, work, unity, defence.”*

| Use | Colour |
| --- | --- |
| Background | `#22252A` iron grey |
| Panels | `#2E323A` |
| Text | `#F2F2F2` |
| Accent (buttons, selection frame) | `#990000` red with a `#E5B22E` gold edge |
| HUD accent (titles, objectives) | `#FF6A55` light red, since `#990000` is too dark against sky |

## Implementation in Wings of Service

Today the game repaints every model neutral grey at import, then tints it per nation in `buildGltfAircraft` (`TINT` in `gltfmodels.js`) and puts one insignia square on each upper wing. Replacing that takes six steps.

1. **Nation data.** In `fiction.js`, replace each nation’s `flag` array with the sheet colours. Add a `livery` object per insignia key (`aur`, `tam`, `wes`, `dro`) holding the camouflage colours, underside, pattern type, scale, roughness, low-vis pair, accent rules, serial prefix and HUD accent from this doc.
2. **Camouflage shader.** Replace the `TINT` colour multiply with an `onBeforeCompile` hook on each airframe material. It works out the pattern in model space from the vertex position, scaled by the aircraft’s length, so no UVs are needed. It uses a Voronoi cell pattern for Wessmark’s and Drovenia’s splinters, stretched noise for Aurelia’s waves and noise with sharp thresholds for Tamaran blobs. The underside comes from the world-space normal’s y. Seed the pattern with the serial number so wingmen don’t look identical. Skip materials named glass, canopy, gear, tyre or nozzle, and the meshes `autoGear`, `splitPropsMulti` and the store builder already tag.
3. **Decal atlas.** One 4096 × 4096 texture per nation, plus a low-vis twin. Lay it out on a fixed grid: roundel, fuselage roundel, flash, flag, crest, navy crest, wings badge, accent stripe, stencils. Draw serials at runtime with a `CanvasTexture` in IBM Plex Mono, already bundled.
4. **Decal placement.** For each zone in the shared table, find the surface point with a raycast from outside the model at the anchor (`meta.decal` already gives the wing station, `meta.tips` the wingtips). Then build a `DecalGeometry` there. Wing decals on swing-wing jets go under the `wing_pivot` hubs so they sweep with the panel; the code that attaches today’s insignia already does this.
5. **Accents.** Wingtips (Drovenia) are a span mask in the same shader. Fin caps, radome rings and leading-edge bands are thin decals. Gold leaf uses its own material slot with a brushed normal map.
6. **Navy and low-vis switches.** Pick the navy crest and the N serial prefix when the branch is the navy or the aircraft has `carrier: true`. Pick the low-vis atlas and colours for night and EW missions, or when the player sets Markings to Low-vis in the hangar.

The selection screen reads the nation’s UI palette from the same `livery` object. The HUD keeps its pale `#f3f7f8` symbols and uses the nation’s HUD accent only for the mission title and objective ticks, so readability doesn’t change between nations.
