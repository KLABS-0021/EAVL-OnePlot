# EAVL OnePlot — one venue plot for Lighting, Sound and LED

One venue plot for **lighting, sound and LED**. This is Step 1: the base the three
departments will be built on.

## What works in Step 1
- **Start page:** recent projects, search, delete, **+ New project** (event, venue, date, pax, designer, revision).
- **Venue panel (dropdowns):** room shape (rectangle or L-shape), room size, stage (none / 8×4 / 12×6 / 16×8 / custom), seating (banquet, theatre, classroom, cocktail, none), and **pax: any number you type**.
- **Auto seating:** fills the room in front of the stage and tells you if it fits (e.g. "Room fits about 660. 4340 pax short").
- **Building items:** pillar, door, 13A power, 3-phase power, smoke detector, console area, foyer, riser, text label. Choose one, tap the plan to place it, drag to move, rotate in 90° steps, resize, duplicate, delete.
- **Plot:** drag empty space to pan; mouse wheel, pinch or the +/− buttons to zoom; **Fit** to see the whole room; 1 m grid and a 5 m scale bar.
- **Department switch:** All · LX · Sound · LED / Video (their tools arrive in Steps 2, 3 and 4).
- **Autosave** after every change, plus **Undo / Redo** (buttons, or Ctrl+Z / Ctrl+Shift+Z). The Delete key removes the selected item, and Esc stops placing.
- **Works offline** and can be **installed** like an app (from Chrome/Edge/Safari) once hosted on a website.

## What works in Step 2 (LX)
Switch to **LX** at the top.
- **Fixture library** (saved for every show): brand, model, type, description, photo (big photos shrink automatically), weight, power, size, and as many **DMX modes** (name + channels) as you need. Search, ★ favourites, recently used.
- **Show groups** (LX tab): add a model, set mode, quantity, name prefix, FID start, universe and position. The same model can be added twice in different modes; names continue (MH BEAM 01–08, then 09–12). Totals: fixtures, channels, clashes.
- **DMX patch**: table + 512-box universe map. Addresses fill automatically from 001 in each universe (U1, U2…). Type any universe/start to change it: everything else stays put, overlaps show in red. **Auto address all** resets.
- **Trusses & booms** (+ Truss, + Boom): drag, rename, resize, rotate 90°. Select a truss, then **Place on …** spreads a group evenly along it.
- **Fixtures on the plot**: drag them; drop near a truss and they snap on and take its name ("Floor" otherwise). Moving a truss moves its fixtures. Rotate 90°, remove from plot.
- **Labels** "MH BEAM 01 / U1 / 001" under each fixture (show/hide), and **Symbol / Photo** view.
- Other departments are dimmed and locked while you work in LX. The venue is edited in the **All** view.

## What works in Step 3 (Sound)
Switch to **Sound** at the top.
- **Speaker library** (saved for every show): brand, model, type (line array, subwoofer, point source top, front fill, delay, wedge monitor, side fill, drum fill), photo, **coverage H × V**, **max SPL**, **throw**, weight, power.
- **Add speaker** → tap the plan to place (repeat for more; Esc to stop). Set **mounting** (flown / ground / stand), **height**, and **aim angle** (0° = towards the audience, ±15° buttons).
- **SHOW SOUND**: coverage cones with loudness colours (loud near the speaker → quieter far away, an estimate), clipped to the room.
- **Delay times**: every Delay speaker shows its delay automatically: distance to the nearest main PA ÷ 343 m/s (about 2.9 ms per metre).
- **Other gear**: mics (wired, handheld / headset / lapel wireless, IEM pack), console (your brand + model), stage box (channels), amp rack (power, weight).
- **Draw cable run**: click points, then Finish (or Enter). The length in metres is shown on the plan.
- Totals for speakers + amps (weight, power) in the Sound tab and the Project summary.

## What works in Step 4 (LED / Video)
Switch to **LED / Video** at the top.
- **LED panel library** (saved for every show; starts with the company P2.9 1000 × 500 and 500 × 500 panels, weight and power still to fill in): brand, model, panel size in mm (e.g. 1000 × 500, 500 × 500), pixel pitch, photo, weight, power. The pixels per panel are worked out for you.
- **+ LED wall**: pick the main panel and set **columns × rows**. Add **strips** of another panel on the left / right / top / bottom (e.g. 500 × 500 columns at the sides). Optional **curve** (degrees) and mounting (ground stack / flown).
- Each wall shows its size in metres, resolution in pixels, panel count, weight and power. Warnings show when a strip doesn't line up exactly or the pitches differ.
- Make as many walls as you want; duplicate, rotate and drag them on the plan.
- **+ TV / monitor**: tap the plan to place. Set the size in inches, the use (DSM, confidence, prompter…) and the mounting (stand, wall, truss, **prompter stand**).
- **SHOW LED**: upload a content image (or use the test pattern) to preview it on the walls; **Front view** shows every wall and screen from the front.

## Working on the plot
- **Select many:** drag a box on empty space; drag any selected item to move them all. Ctrl+A = all in this department, Delete = remove, Esc = clear.
- **Scroll:** scroll = up/down, Shift+scroll = left/right, Ctrl+scroll = up/down, Shift+Ctrl+scroll (or pinch) = zoom. Touch: one finger draws the box, two fingers move/zoom.
- **Arrange lights:** select 2 or more lights → Selection panel → Row or Column, exact gap in metres, and order (keep, alternate types like Beam-Wash-Beam-Wash, or group by type).
- **Group lights (like Canva):** select lights → Ctrl+G (or right-click → Group). A group always moves as one; a click on any light picks the whole group, Alt+click picks one light. Ctrl+Shift+G (or right-click → Ungroup) unlocks them. Right-click (long-press on phone/iPad) a light for: Group / Ungroup, Rename group, Arrange in row / column, Select only this light, Set DMX address, Delete.
- **Nudge:** arrow keys move what's selected 0.1 m (Shift+arrow = 1 m).
- **Number boxes:** type any value; it applies when you press Enter / Tab or tap away (one undo step). ▾ shows common values.
- **Shift+click** adds a light (or its group) to the selection, or takes it out.
- Parked lights (still above the room) are left out of the PDF, plots and lists until you rig them.
- **DMX on the plot:** double-click / double-tap a light to set its universe and address.
- **New lights** park in rows above the room (one row per type, never overlapping); drag them into place or use "Place on plot".

## 3D view
Tap **3D** at the top (next to the departments). The whole venue is built from your 2D layout: walls, ceiling, stage with steps and drape, tables, chairs and people, trusses and lights, speakers, mics, console, LED walls (with your content) and TVs.
- **Move around (like SketchUp):** drag = orbit, right-drag / two fingers = pan, scroll / pinch = zoom. Double-click anything to fly to it.
- **Cameras:** FOH, Stage, Guest, Top, Corner. **Walk:** eye height 1.6 m, W A S D / arrows (Shift = faster), drag to look; on-screen arrows on phone / iPad.
- **Edit in 3D:** click to select (same selection as 2D). Tools at the top left:
  - **Move (M):** drag the item. Arrow keys nudge 0.1 m (Shift = 1 m). Grouped lights and multi-selections move together; lights on a truss ride with it.
  - **Rotate (R):** drag the ring. Building items and trusses turn in 90° steps, LED walls / screens / tables 15°, speakers 5°.
  - **Height (H):** drag the green arrow: stage, risers, truss trim, flown speakers, LED wall bottom edge. Lights hang under their truss.
  - **Scale (S):** drag a handle: stage, risers, pillars, console / foyer areas, truss length (0.5 m steps), LED walls (whole panels), screens, tables.
  - **Right-click / long-press** an item: the tools, Rotate 90°, Duplicate (Ctrl+D), Delete, plus Group / Arrange / DMX for lights. The same menu works in 2D.
  - **Right panel → Position & size:** type exact X / Y, height, rotation and size for anything selected.
- **Fit to screen:** opening a project, switching department, and switching 2D ↔ 3D always shows the whole room.
- **Edit tables by hand** (Venue → Seating, or the 3D panel): copies the automatic tables so you can move, turn, resize, add, duplicate or delete each one and set its seats. Pax no longer rearranges them. "Back to automatic" puts the automatic layout back.
- **Building settings (left panel):** wall and stage height, ceiling on/off, people on/off, carpet / wall / drape colours, SketchUp-style edges, haze amount for SHOW LIGHT.
- **SHOW LIGHT in 3D:** haze beams and coloured spots on the floor and stage, with prisms, gobos and movement.
- 3D stays loaded after the first time, so switching 2D ↔ 3D is instant. It only redraws when something changes.
- **Quality** (top right in 3D): Smooth (phones / older iPads) or Best (sharpest). Tick **FPS** to see frames per second.
- Names over lights, speakers, trusses and LED walls (turn off in the 3D panel). Walk mode stays inside the room. Shift+click adds to the selection.

## SHOW LIGHT (lighting demo)
LX → **SHOW LIGHT**: the room goes dark and every light throws a beam to an aim point on the floor.
- Colour (swatches or any colour), intensity, beam width and gobo (open, dots, breakup, stripes), for the selected lights or all lights.
- Drag the ✚ aim points (a selection of lights aims together), or use Aim at centre stage / audience / Reset.
- Movement: sweep, circle, fan in/out, ballyhoo, with speed and size. Play / pause.
- Real optics per light (library → SHOW LIGHT optics): zoom range, prism (3 / 8-facet), hybrid Beam / Spot / Wash modes, bars with tilt-only cells (Dotline: 12 beams), frosted batten strip (Pixel Line IP: 120°), bee eye (K10: 19 beams + rotating lens). Spin for gobo / prism / lens.
- Spot size uses each light's real height: truss trim height (set on the truss), 0.4 m for floor lights. Parked lights stay dark; beams stop at the walls.
- Looks: save, recall, update, delete; download a look as PNG or all looks as a PDF (one page each).

## Company lights (pre-filled)
The fixture library starts with Echelon AVL's lights, each with a clean traced drawing of the real unit
(used in the library, on the plot in **Photo** view, and in the PDF legend):
- ALS Beam 350 (Moving Head Hybrid, 16CH / 24CH)
- Jun Pro Beam 230 7R (Moving Head Beam, 16CH generic)
- ALS K10 Bee Eye (Moving Head Wash, 21CH)
- ALS Dotline (LED Bar, pixel mode: type the channel count in the library)
- ALS Pixel Line IP (LED Bar: type the mode channel count in the library)

Weight and power are blank until filled in. Drawings live in `src/assets/fixtures/`, the list in
`src/store/companyFixtures.js`. Lights added there later are added to everyone's library once.

## What works in Step 5 (Exports)
Press **Export** (top right).
- **Company logo**: upload the Echelon AVL logo once; it goes on every plot and list in every project.
- **Notes on the plot**: printed in the title block.
- **Preview PDF** shows every page before you save: a page list to jump to (a dropdown on phones), zoom, then **Save PDF** or **Back** to fix something and preview again. **Download without preview** saves straight away.
- The PDF (A4 landscape, all pages in one file): combined plot, Lighting / Sound / LED plots (each with title block, logo, legend, notes and scale bar), DMX patch list (clashes in red), lighting and sound equipment lists with totals, cable runs, wireless list (blank frequency / battery columns to fill on site), LED wall spec sheet with panel totals and screens, and a weight & power summary. Departments with nothing in them are left out.
- **LED pixel maps**: a PNG at the wall's real pixel size (e.g. 3024 × 1176) with every panel numbered (column / row and pixel position), a centre cross and circle.
- **Quick picture**: the current department's plot as a PNG.

## Run it on your computer (step by step)
1. Install **Node.js LTS** from https://nodejs.org (one time only).
2. Unzip this folder, then open a terminal inside it:
   - Windows: open the folder, click the address bar, type `cmd`, press Enter.
   - Mac: open Terminal, type `cd `, drag the folder in, press Enter.
3. Type `npm install` and press Enter (one time only; takes a minute).
4. Type `npm run dev` and press Enter, then open the `http://localhost:5173` link it shows.
5. To stop it, press **Ctrl + C** in the terminal.

## Put it online for free (later)
`npm run build` makes a `dist` folder. Upload that folder to a free host such as
Netlify (drag-and-drop at app.netlify.com/drop). Open the link once, then use your
browser's **Install** button. After that it works offline. Claude can guide you through this.

## Tests
`npm test` checks the auto seating, DMX patch and sound (delay, cable, level) and LED wall (size, pixels, strips, TV size) logic, plus the export lists (27 tests).

## Where things are
```
src/
  App.jsx                  Start page or Editor
  components/
    StartPage.jsx          Projects list + New project form
    Editor.jsx             Header, department switch, panels, status bar, shortcuts
    PlotCanvas.jsx         The zoomable plot (pan, zoom, place, drag)
    VenuePanel.jsx         Venue dropdowns, pax, Add building item
    PropsPanel.jsx         Selected item / truss / fixture settings, project info
    LxPanel.jsx            LX tab: show groups, place on plot
    LibraryDialog.jsx      Fixture library and speaker library
    PatchDialog.jsx        DMX patch table + universe map
    FixtureIcon.jsx        Fixture symbols
    SoundPanel.jsx         Sound tab: add speakers and gear, delays, mics, cables
    SoundIcon.jsx          Speaker and sound gear symbols
    Dialog.jsx, Logo.jsx   Small helpers
  model/
    project.js             Project data, room shape, stage
    items.js               Building item types and sizes
    seating.js             Auto seating (+ seating.test.js)
    lx.js                  Fixtures, naming, DMX patch (+ lx.test.js)
    sound.js               Speakers, delay times, coverage, cables (+ sound.test.js)
  store/
    storage.js             Saving in the browser (IndexedDB)
    useHistory.js          Undo / Redo
    library.js             Fixture library + photo shrinking
```

Data is saved in the browser on this device only. Clearing browser data deletes it.

## December update: batches 1–3

- **OnePlot menu** (click the logo): Settings (dark mode, stage units m / ft, grid size and snap, size lines, 3D quality), Keyboard shortcuts (or press ?), About.
- **Tabs:** Venue · Overview · LX · SX · LED/Vid · Utilities (keys V, 1–5; T switches 2D / 3D).
- **Trace from plan** (Venue): load a PDF or photo of the venue plan, click both ends of a known length and type the real metres, then click the room corners.
- **Room shapes:** rectangle, L, T, U, round, custom (traced). Ceiling height and lowest point (trusses above it get a warning).
- **Stage:** rectangle, T with runway, or round; W × D × H in m or ft; size lines on the plot show both. Steps are movable items.
- **Items:** six groups (building, stage area, front of house, food & drinks, tables, backstage), each with W × D × H.
- **Seating:** spacing controls; cabaret, long banquet, herringbone, U-shape and boardroom layouts.
- **Trusses:** straight at any angle, goalpost, tower, circle.
- **Rig presets** (LX): 15 rigs with styles (Even, Grouped, V-shape, Staggered) and Shuffle; shows lights, trusses, DMX universes, weight and power before Apply.
- **SHOW LIGHT:** 12 gobos, a separate movement per selected group, and Play looks (steps through saved looks).
- **Utilities:** power DBs, generators, power drops, cable ramps and trays, hang points and motors, intercom, network, Wi-Fi, fire exits and extinguishers; cable runs typed Power / DMX / Audio / Video / Network. Hidden in LX / SX / LED/Vid.
- **3D:** View and ⚙ menus, hover tags with name and size, F = Focus on the selected item, floor grid.
