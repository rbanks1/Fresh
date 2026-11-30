// FRESH. Copyright 2012. Richard Banks
// Good general P5JS 3D reference
// https://github.com/processing/p5.js/wiki/Getting-started-with-WebGL-in-p5
// Example from Creative Coding of noise+3D landscape
// https://editor.p5js.org/generative-design/sketches/M_1_4_01

var cam;

// ** SETTINGS (shown in the G panel) **
// p5.gui turns each of these into a control. Numbers become sliders using
// the matching Min/Max/Step values, arrays become drop-downs and
// "#rrggbb" strings become colour pickers.
//----------------------------

var numberOfTulipsOnEachSide = 5;
var numberOfTulipsOnEachSideMin = 1;
var numberOfTulipsOnEachSideMax = 8;
var numberOfTulipsOnEachSideStep = 1;

var tulipGap = 300;
var tulipGapMin = 200;
var tulipGapMax = 1000;
var tulipGapStep = 10;

// Wind: how far the tulips lean, how fast the gusts travel and how wide each gust is
var windStrength = 24;
var windStrengthMin = 0;
var windStrengthMax = 40;
var windStrengthStep = 1;

var windSpeed = 0.02;
var windSpeedMin = 0;
var windSpeedMax = 0.1;
var windSpeedStep = 0.005;

var gustSize = 0.7;
var gustSizeMin = 0.05;
var gustSizeMax = 1;
var gustSizeStep = 0.05;

// Variety: 0 = identical tulips, 1 = very different heights, turns and leans
var variety = 0.5;
var varietyMin = 0;
var varietyMax = 1;
var varietyStep = 0.05;

var tulipColours = ["Mixed", "Red", "Pastel", "Sunset"];

// Changing the seed reshuffles every tulip's colour, height and turn
var seed = 1;
var seedMin = 1;
var seedMax = 100;
var seedStep = 1;

// Ground: how high the hills are and how close together
var hilliness = 320;
var hillinessMin = 0;
var hillinessMax = 400;
var hillinessStep = 10;

var hillSize = 0.0045;
var hillSizeMin = 0.0005;
var hillSizeMax = 0.005;
var hillSizeStep = 0.0005;

var groundColour = "#8bc34a";

// Settings are saved in the browser under this name, so they survive a refresh
var settingsStorageName = "Fresh.settings";

//----------------------------

// Outer and inner petal colours for each palette
var palettes = {
  "Red":    [["red", "yellow"]],
  "Mixed":  [["red", "yellow"], ["#ff4f9a", "#ffd1e3"], ["#ff8c1a", "#ffd23f"],
             ["#7b3fa0", "#e3c6ff"], ["#ffd23f", "#ff8c1a"], ["#f4f1e8", "#ffd23f"]],
  "Pastel": [["#f7a8c4", "#fff0f5"], ["#c9a7eb", "#f3e8ff"], ["#ffc49b", "#fff1e0"],
             ["#fff3b0", "#ffd1a8"]],
  "Sunset": [["#d7263d", "#ffb703"], ["#f46036", "#ffd23f"], ["#ffb703", "#f46036"],
             ["#c2185b", "#ff9eb5"]]
};

var windTime = 0;
var planeSize;
var gui;
var guiVisible;

// The ground mesh is slow to build, so keep it until a setting it uses changes
var groundGeometry;
var groundKey = "";
var groundCells = 60;

// ** CAMERA **
// Up and down zooms (top is close, bottom is far); left and right spins the
// field round, a full turn across the window. With a mouse the camera follows
// the pointer; on a touch screen, dragging moves it.
// lookX/lookY start empty: p5 reports the mouse at the top-left until it
// moves, which would start the camera right above the tulips looking down.
var lookX = null;
var lookY = null;
var startZoom = 0.8;   // starting zoom, as a fraction of the way down the window
var closestZoom = 200; // at 0 the camera looks straight down and sees only sky
var lastTouch = null;  // where the finger was on the last touch event
var lastTouchTime = -10000;


function setup() {
  createCanvas(windowWidth, windowHeight, WEBGL);
  // Phone screens can be 3x density; 2x looks the same and draws much faster
  pixelDensity(min(2, displayDensity()));
  cursor(CROSS);
  noiseDetail(1, 0.2);

  gui = createGui("Settings").setPosition(10, 140);
  gui.addGlobals(
    "numberOfTulipsOnEachSide",
    "tulipGap",
    "windStrength",
    "windSpeed",
    "gustSize",
    "variety",
    "tulipColours",
    "seed",
    "hilliness",
    "hillSize",
    "groundColour"
  );
  // Buttons for things that are otherwise only on the keyboard (for phones)
  gui.prototype.addButton("Reshuffle tulips", reshuffle);
  gui.prototype.addButton("Save picture", savePicture);
  gui.prototype.addButton("Reset to defaults", resetSettings);
  // Restore any saved settings, then save again whenever one changes
  gui.prototype.saveInLocalStorage(settingsStorageName);
  gui.hide();
  guiVisible = false;

}

function draw() {
  background(color("lightblue"));
  ambientLight(200);
  directionalLight(250, 250, 250, height / 2, width / 2, -250);
  positionCamera();

  windTime += windSpeed;

  // Draw rolling ground
  planeSize = (numberOfTulipsOnEachSide-1) * tulipGap + (tulipGap*2);
  drawGround();

  var tulipOffset = ((numberOfTulipsOnEachSide-1)*tulipGap)/2;
  for (let i = 0; i < numberOfTulipsOnEachSide; i++) {
    for (let j = 0; j < numberOfTulipsOnEachSide; j++) {
      var x = i * tulipGap - tulipOffset;
      var z = j * tulipGap - tulipOffset;
      var traits = tulipTraits(i, j);

      // Wind gusts drift across the field along x, so neighbouring tulips
      // sway one after another instead of all together
      var gust = noise(i * gustSize - windTime, j * gustSize);
      var lean = windStrength * (gust * 1.6 - 0.4) + traits.lean;
      // A little flutter in the head, different for every tulip
      var flutter = noise(windTime * 5 + i * 10, j * 10) * 10;

      push();
      translate(x, groundHeight(x, z), z);
      rotateZ(radians(lean));
      rotateY(traits.turn);
      scale(traits.size);
      drawTulip(flutter, traits.colours);
      pop();
    }
  }
}

// Each tulip gets its own colour, size, turn and resting lean. Seeding the
// random numbers from its grid position keeps them the same every frame.
function tulipTraits(i, j) {
  randomSeed(seed * 100003 + i * 7919 + j * 104729);
  var palette = palettes[tulipColours] || palettes["Red"];
  return {
    colours: palette[floor(random(palette.length))],
    size: 1 + (random() - 0.5) * 0.5 * variety,
    turn: random(TWO_PI) * variety,
    lean: (random() - 0.5) * 16 * variety
  };
}

// Height of the ground at (x, z). Hills go up, which is -y in p5.
function groundHeight(x, z) {
  return -noise(x * hillSize + 1000, z * hillSize + 1000) * hilliness;
}

function drawGround() {
  var key = [planeSize, hilliness, hillSize].join(",");
  if (key != groundKey) {
    if (groundGeometry) freeGeometry(groundGeometry);
    groundGeometry = buildGeometry(buildGroundMesh);
    groundGeometry.computeNormals();
    // Drop the colour captured while building so fill() below applies
    groundGeometry.clearColors();
    groundKey = key;
  }
  push();
  fill(color(groundColour));
  noStroke();
  model(groundGeometry);
  pop();
}

function buildGroundMesh() {
  var cell = planeSize / groundCells;
  var start = -planeSize / 2;
  beginShape(TRIANGLES);
  for (let gx = 0; gx < groundCells; gx++) {
    for (let gz = 0; gz < groundCells; gz++) {
      var x0 = start + gx * cell, x1 = x0 + cell;
      var z0 = start + gz * cell, z1 = z0 + cell;
      // Wound so the faces point up towards the light
      vertex(x0, groundHeight(x0, z0), z0);
      vertex(x1, groundHeight(x1, z0), z0);
      vertex(x0, groundHeight(x0, z1), z1);
      vertex(x1, groundHeight(x1, z0), z0);
      vertex(x1, groundHeight(x1, z1), z1);
      vertex(x0, groundHeight(x0, z1), z1);
    }
  }
  endShape();
}

function drawTulip(n, colours){
    // Draw Stem
    stroke(color("green"));
    strokeWeight(25);
    line(0, 0, 0, 0, -310, 50);
    line(0, -300, 50, 50, -710, 100);
    line(50, -700, 100, 0 + n, -1010, 0 + n);

    // Draw leaf 1
    push();
    translate(0,-300,50);
    scale(.5, 2, .5);
    noStroke();
    fill(color("green"));
    drawPetal();
    pop();

    push();
    // Draw outer petals
    translate(0 + n, -1000, 0 + n);
    fill(color(colours[0]));
    noStroke();
    for (let i = 0; i < 4; i++) {
      drawPetal();
      rotateY((2 * PI) / 4);
    }

    // Draw inner petals
    scale(0.6);
    translate(0, -120, 0);
    fill(color(colours[1]));
    for (let i = 0; i < 4; i++) {
      drawPetal();
      rotateY((2 * PI) / 4);
    }

        // Draw white petals
        scale(0.4);
        translate(0, -120, 0);
        fill(color("white"));
        for (let i = 0; i < 4; i++) {
          drawPetal();
          rotateY((2 * PI) / 4);
        }

    pop();
}

function drawPetal(){
  beginShape(TRIANGLE_STRIP);
  vertex(0, 0, 0); // Bottom
  vertex(0, -100, 150); // Middle
  vertex(100, -100, 100); // Right
  vertex(100, -200, 100); //Right Up
  vertex(0, -300, 100); // Top
  vertex(0, -100, 150); // Middle
  vertex(-100, -200, 80); // Left Up
  vertex(-100, -100, 80); // Left
  vertex(0, -100, 150); // Middle
  vertex(0, 0, 00); // Bottom
  endShape();
}

// ** CAMERA AND INPUT **
//----------------------------

function positionCamera() {
  startLook();
  // Zoom covers 0 to 3x the window's longer side. On a landscape screen that's
  // the width, as the original left-right zoom had; an upright phone needs the
  // height or it can't zoom out far enough to see the field.
  var zoom = max(closestZoom, map(lookY, 0, height, 0, max(width, height) * 3));
  // Middle of the window gives the original view, from 45 degrees round
  var angle = QUARTER_PI + map(lookX, 0, width, -PI, PI);
  var distance = zoom * sqrt(2);
  camera(cos(angle) * distance, -1500, sin(angle) * distance, 0, -1000, 0, 0, 1, 0);
}

function startLook() {
  if (lookX === null) {
    lookX = width / 2;
    lookY = height * startZoom;
  }
}

// Only react to the pointer over the tulips, not over the settings panel
function onCanvas(event) {
  return event && event.target === drawingContext.canvas;
}

function mouseMoved(event) {
  // Phones send a pretend mouse move after a tap: ignore it
  if (millis() - lastTouchTime < 1000) return;
  if (onCanvas(event)) {
    lookX = mouseX;
    lookY = mouseY;
  }
}

function touchStarted(event) {
  lastTouchTime = millis();
  lastTouch = (onCanvas(event) && touches.length) ? touches[0] : null;
}

function touchMoved(event) {
  lastTouchTime = millis();
  if (!lastTouch || !touches.length) return;
  // Drag rather than jump: move the view by how far the finger moved.
  // Spinning carries on round; zoom stops at the window's top and bottom.
  startLook();
  lookX += touches[0].x - lastTouch.x;
  lookY = constrain(lookY + touches[0].y - lastTouch.y, 0, height);
  lastTouch = touches[0];
}

function touchEnded() {
  lastTouch = null;
}

function windowResized() {
  resizeCanvas(windowWidth, windowHeight);
  if (lookY !== null) lookY = constrain(lookY, 0, height);
}

// ** ACTIONS (keys, panel buttons and the Settings button) **
//----------------------------

function reshuffle() {
  seed = floor(random(seedMin, seedMax + 1));
  gui.prototype.setValue("seed", seed);
}

function savePicture() {
  saveCanvas("Tulip", "png");
}

function resetSettings() {
  // Forget the saved settings and reload with the defaults
  gui.prototype.clearLocalStorage(settingsStorageName);
  location.reload();
}

function toggleSettings() {
  if (guiVisible) {
    gui.hide();
    guiVisible = false;
  } else {
    gui.show();
    guiVisible = true;
  }
}

function keyReleased() {

  if (keyCode == 187) { // '+'
    numberOfTulipsOnEachSide+=numberOfTulipsOnEachSideStep;
    if (numberOfTulipsOnEachSide > numberOfTulipsOnEachSideMax) numberOfTulipsOnEachSide = numberOfTulipsOnEachSideMax;
    gui.prototype.setValue("numberOfTulipsOnEachSide", numberOfTulipsOnEachSide);
  }
  if (keyCode == 189) { // '-'
    numberOfTulipsOnEachSide-=numberOfTulipsOnEachSideStep;
    if (numberOfTulipsOnEachSide < numberOfTulipsOnEachSideMin) numberOfTulipsOnEachSide = numberOfTulipsOnEachSideMin;
    gui.prototype.setValue("numberOfTulipsOnEachSide", numberOfTulipsOnEachSide);
  }
  if (keyCode == 221){
    tulipGap += tulipGapStep;
    if (tulipGap > tulipGapMax) tulipGap = tulipGapMax;
    gui.prototype.setValue("tulipGap", tulipGap);
  }
  if (keyCode == 219){
    tulipGap -= tulipGapStep;
    if (tulipGap < tulipGapMin) tulipGap = tulipGapMin;
    gui.prototype.setValue("tulipGap", tulipGap);
  }
  if (key == "r" || key == "R") reshuffle();
  if (key == "d" || key == "D") resetSettings();
  if (key == "s" || key == "S") savePicture();
  if (key == "g" || key == "G") toggleSettings();
}
