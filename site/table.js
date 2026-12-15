// Coordinates are in playfield units. X grows to the right and Y toward the drain.
export const table = {
  name: 'Balls of Confusion',
  layoutId: 'Orbit Club', // Keep visitors’ saved layouts when the display name changes.
  width: 120,
  // Set a slot after binding the Project image in Midom’s Project Media panel, for example '../assets/backglass.png'.
  artwork: {surface:'../assets/loki-playfield.png', bumperAtlas:'../assets/loki-bumpers.png', cabinetAtlas:'../assets/loki-cabinet.png', bumper1:'', bumper2:'', bumper3:'', bumper4:'', bumper5:'', marquee:'', apron:''},
  palette: { felt: '#220a43', ink: '#fff7cf', accent: '#ff38aa', gold: '#ffdc46', mint: '#83f6ff' },
  gravity: 46, balls: 3, softLaunchSpeed: 122, launchSpeed: 152, flipperKick: 99,
  bumpers: [
    { x: 35, y: 38, radius: 7, points: 100 },
    { x: 76, y: 40, radius: 7, points: 100 },
    { x: 57, y: 63, radius: 8, points: 200 }
  ],
  // Movable rebound bars. dx and dy are half the bar length in each direction.
  deflectors: [
    { x: 19, y: 77, dx: 4, dy: 5 },
    { x: 88, y: 77, dx: 4, dy: -5 }
  ],
  // A–C rollover lanes. The bank moves as one piece in Edit layout.
  laneBank: { x: 55, y: 20, spacing: 10, halfLength: 4.5, points: 75, bonus: 300 },
  // Each rail is [startX, startY, endX, endY]. Six short segments guide launches around the upper-right curve.
  rails: [[3,24,13,8],[13,8,25,4],[25,4,92,4],
          [92,4,98.5,5.2],[98.5,5.2,104.5,8.6],[104.5,8.6,109.7,14],
          [109.7,14,113.7,21],[113.7,21,116.1,29.2],[116.1,29.2,117,38],
          [3,24,3,113],[3,113,35,133],[117,38,117,146],[117,146,107,146],
          [107,146,107,35],[107,112,79,133]],
  flippers: [{x:35,y:134,side:1},{x:79,y:134,side:-1}],
  ballRadius: 2.25, flipperLength: 17, flipperRadius: 2.1
};