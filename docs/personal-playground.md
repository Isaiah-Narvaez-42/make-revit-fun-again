# Personal model playground

Use `npm ci` and `npm run dev`, then open the home page. For production use
`npm run build` followed by `npm start`. The npm scripts copy the local Three.js
Draco decoder into the public folder before Next.js starts or builds.

## Controls

- Drag on the scene to turn. Drag the left pad to walk. Use Jump, Break and
  Place on the right. In Laser Tag, Fire replaces the block controls.
- In Sketch to 3D, Crayon reserves the surface for drawing. Choose Mouse or
  Keys to return to touch navigation. The toolbar scrolls sideways.
- Use the four corners beside Reset to expand the stage. The same button
  restores the page. Browsers without native fullscreen keep their browser bars.
- Phones start in Fast mode. Use the lightning button to change it.

## Data

The web app uses bundled or imported buildings by default. Multiplayer,
shared creations and the live mesh viewer need your own InstantDB project
with the repository schema and permissions. Set NEXT_PUBLIC_INSTANT_APP_ID
in .env.local before starting or building to enable them. Local play does
not sync creations across devices. The optional generation and server API
credentials are separate. The desktop add-in and Python scripts retain
their original configuration and are outside this web change.

## Regression checks

1. On a narrow screen, open the building picker and map. Check the last
   activity is reachable and the toolbar never covers the walk pad.
2. Walk and turn simultaneously. Release both fingers, change modes, then
   return to Explore. Check that the player stops moving.
3. Expand, rotate and restore without resetting the view. Check Escape on
   desktop and the exit button with the Fullscreen API disabled.
4. Start a race and check there is a single water readout. Check Laser Tag
   setup and Sketch's Make action remain reachable.
