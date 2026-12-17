// ============================================================
// INPUT, AUDIO & GLOBAL SETUP
// ============================================================

const cropAssetIds = [
  "wheat", "potato", "turnip", "carrot", "lettuce",
  "tomato", "corn", "celery", "greenbeans", "blackberry",
  "leek", "broccoli", "redonion", "garlic", "strawberry",
  "cauliflower", "beetroot", "redpepper", "asparagus", "pumpkin",
  "redcabbage", "zucchini", "raspberry", "chili", "sunflower"
];
const playerAssetAngles = ["0", "45", "90", "135", "180"];
const gameImageAssets = [
  "Grass.png",
  "bag-icon.png",
  "menu-icon.png",
  "store-icon.png",
  "shop-icon.png",
  "profile.png",
  ...Array.from({ length: 9 }, (_, index) => `dirt/dirt_${String(index + 1).padStart(2, "0")}.png`),
  ...playerAssetAngles.flatMap(angle => [
    `idle${angle}.png`,
    `walk${angle}.png`,
    ...Array.from({ length: 5 }, (_, index) => `walk${angle}.${index + 1}.png`)
  ]),
  ...cropAssetIds.flatMap(cropId => [
    ...Array.from({ length: 4 }, (_, index) => `crops, seeds, signs, items/${cropId}${index + 1}.png`),
    `crops, seeds, signs, items/${cropId}-item.png`,
    `crops, seeds, signs, items/${cropId}-seeds.png`,
    `crops, seeds, signs, items/${cropId}-sign.png`
  ])
];
const gameAudioAssets = [
  "background-music.mp3",
  ...[
    "buttonpress", "buying", "correct", "harvesting", "incorrect", "levelup",
    "open-close-inventory", "planting", "quest-complete", "selling", "timed-mode-end"
  ].map(name => `sfx/${name}.mp3`)
];

const loadingScreen = document.getElementById("asset-loading-screen");
const loadingBar = document.getElementById("asset-loading-bar");
const loadingPercentage = document.getElementById("asset-loading-percentage");
const titleScreen = document.getElementById("title-screen");
const loadingProgress = document.getElementById("asset-loading-content");
const continueGameButton = document.getElementById("continue-game-btn");
const newGameButton = document.getElementById("new-game-btn");
const newGameConfirmation = document.getElementById("new-game-confirmation");
const cancelNewGameButton = document.getElementById("cancel-new-game-btn");
const confirmNewGameButton = document.getElementById("confirm-new-game-btn");
let gameStarted = false;
let loadingStarted = false;
let titleScreenInitialized = false;

function settleWithTimeout(promise, timeoutMs = 15000) {
  let timeoutId;
  const timeout = new Promise(resolve => {
    timeoutId = setTimeout(resolve, timeoutMs);
  });

  return Promise.race([promise, timeout]).finally(() => clearTimeout(timeoutId));
}

function preloadImage(src) {
  return settleWithTimeout(new Promise(resolve => {
    const image = new Image();
    image.onload = () => {
      if (typeof image.decode === "function") {
        image.decode().catch(() => {}).finally(resolve);
      } else {
        resolve();
      }
    };
    image.onerror = resolve;
    image.src = src;
  }));
}

function preloadAudio(src) {
  return settleWithTimeout(fetch(src).then(response => {
    if (!response.ok) return;
    return response.blob();
  }).catch(() => {}));
}

function preloadGameAssets() {
  const assets = [
    ...gameImageAssets.map(src => ({ src, preload: preloadImage })),
    ...gameAudioAssets.map(src => ({ src, preload: preloadAudio }))
  ];
  let completed = 0;

  return Promise.all(assets.map(asset => asset.preload(asset.src).then(() => {
    completed += 1;
    const percentage = Math.round((completed / assets.length) * 100);
    loadingBar.style.width = `${percentage}%`;
    loadingPercentage.textContent = `${percentage}%`;
  }))).then(() => {
    loadingBar.style.width = "100%";
    loadingPercentage.textContent = "100%";
  });
}

function startAssetLoading() {
  if (loadingStarted) return;
  loadingStarted = true;
  gameStarted = true;
  titleScreen.classList.add("is-leaving");
  loadingScreen.setAttribute("aria-label", "Loading game assets");
  loadingBar.style.width = "0%";
  loadingPercentage.textContent = "0%";

  setTimeout(() => {
    titleScreen.hidden = true;
    loadingProgress.hidden = false;
    requestAnimationFrame(() => loadingProgress.classList.add("is-entering"));

    preloadGameAssets().finally(() => {
      loadingScreen.classList.add("is-fading");
      setTimeout(() => loadingScreen.remove(), 500);
    });
  }, 220);
}

function hasSavedGame() {
  try {
    return Boolean(localStorage.getItem("kanaGardenGameState"));
  } catch (error) {
    console.error("Failed to read save data:", error);
    return false;
  }
}

function closeNewGameConfirmation() {
  newGameConfirmation.classList.remove("is-visible");
  setTimeout(() => newGameConfirmation.classList.add("hidden"), 180);
  newGameButton.focus();
}

function confirmNewGame() {
  newGameConfirmation.classList.remove("is-visible");
  setTimeout(() => newGameConfirmation.classList.add("hidden"), 180);
  resetGameState();
  startAssetLoading();
}

function initializeTitleScreen() {
  if (titleScreenInitialized) return;
  titleScreenInitialized = true;

  const savedGameExists = hasSavedGame();
  continueGameButton.hidden = !savedGameExists;

  continueGameButton.addEventListener("click", () => {
    loadGameState();
    startAssetLoading();
  });

  newGameButton.addEventListener("click", () => {
    if (savedGameExists) {
      newGameConfirmation.classList.remove("hidden");
      requestAnimationFrame(() => {
        newGameConfirmation.classList.add("is-visible");
        confirmNewGameButton.focus();
      });
      return;
    }

    confirmNewGame();
  });

  cancelNewGameButton.addEventListener("click", closeNewGameConfirmation);
  confirmNewGameButton.addEventListener("click", confirmNewGame);
}

initializeTitleScreen();

// state tracker for 4 primary movement keys (arrow keys and WASD)
const movement = {
    up: false,
    down: false,
    left: false,
    right: false
};

// Map keys to movement directions
const keyMap = {
    'ArrowUp': 'up', 'w': 'up', 'W': 'up',
    'ArrowDown': 'down', 's': 'down', 'S': 'down',
    'ArrowLeft': 'left', 'a': 'left', 'A': 'left',
    'ArrowRight': 'right', 'd': 'right', 'D': 'right'
};

function isTextInput(target) {
  return target instanceof HTMLInputElement
    || target instanceof HTMLTextAreaElement
    || target.isContentEditable;
}

const backgroundMusic = document.getElementById("background-music");
const musicSlider = document.getElementById("music-slider");
const sfxSlider = document.getElementById("sfx-slider");
let musicStarted = false;
let resumeMusicWhenVisible = false;
const sfxAudioMap = {};
const questsToggle = document.querySelector(".quests-toggle");
const questsToggleIcon = questsToggle.querySelector(".quests-toggle-icon");
const questContent = document.getElementById("quest-content");

questsToggle.addEventListener("click", () => {
  const isOpen = questsToggle.getAttribute("aria-expanded") === "true";
  if (!isOpen) closeAllPopups();
  questsToggle.setAttribute("aria-expanded", String(!isOpen));
  questContent.classList.toggle("is-open", !isOpen);
  questContent.style.maxHeight = isOpen ? "0px" : `${questContent.scrollHeight}px`;
  questsToggleIcon.textContent = isOpen ? "☰" : "X";
});

backgroundMusic.volume = Number(musicSlider.value) / 100;

function renderTextWithKana(element, text) {
  element.replaceChildren();
  const kanaPattern = /[\u3040-\u30ff\u31f0-\u31ff]+/g;
  let lastIndex = 0;

  for (const match of text.matchAll(kanaPattern)) {
    element.append(document.createTextNode(text.slice(lastIndex, match.index)));
    const kana = document.createElement("span");
    kana.className = "kana-glyph";
    kana.textContent = match[0];
    element.append(kana);
    lastIndex = match.index + match[0].length;
  }

  element.append(document.createTextNode(text.slice(lastIndex)));
}

document.addEventListener("visibilitychange", () => {
  if (document.hidden) {
    resumeMusicWhenVisible = !backgroundMusic.paused;
    if (resumeMusicWhenVisible) backgroundMusic.pause();
  } else if (resumeMusicWhenVisible) {
    backgroundMusic.play().catch(() => {
    });
    resumeMusicWhenVisible = false;
  }
});

function startBackgroundMusic() {
  if (musicStarted) return;

  backgroundMusic.play().then(() => {
    musicStarted = true;
    document.removeEventListener("pointerdown", startBackgroundMusic);
    document.removeEventListener("keydown", startBackgroundMusic);
  }).catch(() => {
    // playback will be retried on the next user interaction if the browser blocks it
  });
}

function playSfx(name) {
  if (!name) return;

  let audio = sfxAudioMap[name];
  if (!audio) {
    audio = new Audio(`sfx/${name}.mp3`);
    audio.volume = Number(sfxSlider.value) / 100;
    sfxAudioMap[name] = audio;
  }

  audio.currentTime = 0;
  audio.play().catch(() => {
  });
}

musicSlider.addEventListener("input", () => {
  backgroundMusic.volume = Number(musicSlider.value) / 100;
  saveGameState();
});

sfxSlider.addEventListener("input", () => {
  const volume = Number(sfxSlider.value) / 100;
  Object.values(sfxAudioMap).forEach(audio => {
    audio.volume = volume;
  });
  saveGameState();
});

function regularButton(button) {
  if (!button) return false;

  if (button.id === "inventory-btn" || button.id === "shop-btn") return false;
  if (button.closest(".shop-action-btn") || button.closest(".choice-btn") || button.closest(".quantity-btn")) return false;
  if (button.closest("#inventory-btn") || button.closest("#shop-btn")) return false;

  return true;
}

document.addEventListener("pointerdown", startBackgroundMusic);
document.addEventListener("keydown", startBackgroundMusic);
document.addEventListener("click", (event) => {
  const button = event.target.closest("button");
  if (button && regularButton(button)) playSfx("buttonpress");
});
startBackgroundMusic();

window.addEventListener("keydown", (event) => {
  if (isTextInput(event.target)) return;

  if (event.key.toLowerCase() === "e") {
    toggleInventory();
    return;
  }

  if (event.key.toLowerCase() === "f") {
    if (nearbyInteraction?.type === "harvest") harvestCrop(nearbyInteraction.plotId, nearbyInteraction.slotIndex);
    return;
  }

    if (keyMap[event.key]) {
        event.preventDefault();
        movement[keyMap[event.key]] = true;
    }
});
window.addEventListener("keyup", (event) => {
    if (keyMap[event.key]) {
        movement[keyMap[event.key]] = false;
    }
});

const playerAnimations = {
    '0': ['walk0.1.png', 'walk0.2.png', 'walk0.3.png', 'walk0.4.png', 'walk0.5.png'], // up
    '180': ['walk180.1.png', 'walk180.2.png', 'walk180.3.png', 'walk180.4.png', 'walk180.5.png'], // down
    '90': ['walk90.1.png', 'walk90.2.png', 'walk90.3.png', 'walk90.4.png', 'walk90.5.png'], // right
    '45': ['walk45.1.png', 'walk45.2.png', 'walk45.3.png', 'walk45.4.png', 'walk45.5.png'], // up-right
    '135': ['walk135.1.png', 'walk135.2.png', 'walk135.3.png', 'walk135.4.png', 'walk135.5.png'], // down-right
};

// ============================================================
// PLAYER & MOVEMENT
// ============================================================

const joystickRing = document.getElementById("joystick-ring");
const joystick = document.getElementById("joystick-knob");
let isDraggingJoystick = false;
let joystickX = 0;
let joystickY = 0;

joystick.addEventListener("pointerdown", (event) => {
  event.preventDefault();
  isDraggingJoystick = true;
  joystick.classList.add("is-dragging");
  joystick.setPointerCapture(event.pointerId);
});

joystick.addEventListener("pointermove", (event) => {
  if (!isDraggingJoystick) return;

  const ringBounds = joystickRing.getBoundingClientRect();
  const maximumOffset = (ringBounds.width - joystick.offsetWidth) / 2;
  let offsetX = event.clientX - (ringBounds.left + ringBounds.width / 2);
  let offsetY = event.clientY - (ringBounds.top + ringBounds.height / 2);
  const distance = Math.hypot(offsetX, offsetY);

  if (distance > maximumOffset) {
    const scale = maximumOffset / distance;
    offsetX *= scale;
    offsetY *= scale;
  }

  joystick.style.setProperty("--offset-x", `${offsetX}px`);
  joystick.style.setProperty("--offset-y", `${offsetY}px`);
  joystickX = offsetX / maximumOffset;
  joystickY = offsetY / maximumOffset;
});

function centerJoystick() {
  isDraggingJoystick = false;
  joystickX = 0;
  joystickY = 0;
  joystick.classList.remove("is-dragging");
  joystick.style.setProperty("--offset-x", "0px");
  joystick.style.setProperty("--offset-y", "0px");
}

joystick.addEventListener("pointerup", centerJoystick);
joystick.addEventListener("pointercancel", centerJoystick);

// player physics & rendering state
const mainScene = document.getElementById("main-scene");
const world = document.getElementById("world");
const playerWidth = 35;
const playerHeight = 35;
let player = {
  x: (world.clientWidth - playerWidth) / 2,
  y: (world.clientHeight - playerHeight) / 2,
  speed: 5
};
let camera = {
  x: mainScene.clientWidth / 2 - (player.x + playerWidth / 2),
  y: mainScene.clientHeight / 2 - (player.y + playerHeight / 2)
};
let lastAngle = '180';
let animationFrame = 0;
let animationTimer = 0;
const ANIMATION_SPEED = 6; // higher = slower switching (e.g., switch frame every 10 ticks)

function isPlayerPositionBlocked(x, y) {
  const worldRect = world.getBoundingClientRect();
  const playerRect = {
    left: x,
    top: y,
    right: x + playerWidth,
    bottom: y + playerHeight
  };

  return Array.from(document.querySelectorAll(".garden-plot")).some(plotElement => {
    const plotRect = plotElement.getBoundingClientRect();
    const plotBounds = {
      left: plotRect.left - worldRect.left,
      top: plotRect.top - worldRect.top,
      right: plotRect.right - worldRect.left,
      bottom: plotRect.bottom - worldRect.top
    };

    return playerRect.left < plotBounds.right
      && playerRect.right > plotBounds.left
      && playerRect.top < plotBounds.bottom
      && playerRect.bottom > plotBounds.top;
  });
}

function updateCamera() {
  const maximumCameraX = Math.min(0, mainScene.clientWidth - world.clientWidth);
  const maximumCameraY = Math.min(0, mainScene.clientHeight - world.clientHeight);

  const deadZone = {
    left: mainScene.clientWidth * 0.25,
    right: mainScene.clientWidth * 0.75,
    top: mainScene.clientHeight * 0.25,
    bottom: mainScene.clientHeight * 0.75
  };
  const playerScreenLeft = player.x + camera.x;
  const playerScreenTop = player.y + camera.y;
  const playerScreenRight = playerScreenLeft + playerWidth;
  const playerScreenBottom = playerScreenTop + playerHeight;

  if (playerScreenLeft < deadZone.left) {
    camera.x += deadZone.left - playerScreenLeft;
  } else if (playerScreenRight > deadZone.right) {
    camera.x -= playerScreenRight - deadZone.right;
  }

  if (playerScreenTop < deadZone.top) {
    camera.y += deadZone.top - playerScreenTop;
  } else if (playerScreenBottom > deadZone.bottom) {
    camera.y -= playerScreenBottom - deadZone.bottom;
  }

  camera.x = Math.max(maximumCameraX, Math.min(0, camera.x));
  camera.y = Math.max(maximumCameraY, Math.min(0, camera.y));
  world.style.transform = `translate(${camera.x}px, ${camera.y}px)`;
}

function updateMovement() {
    if (isGamePaused) {
        requestAnimationFrame(updateMovement);
        return; 
    }
    let dx = Number(movement.right) - Number(movement.left) + joystickX;
    let dy = Number(movement.down) - Number(movement.up) + joystickY;

    const movementMagnitude = Math.hypot(dx, dy);
    if (movementMagnitude > 1) {
      dx /= movementMagnitude;
      dy /= movementMagnitude;
    }

    const movementScale = Math.max(0.9, Math.min(1, mainScene.clientWidth / 800));
    const movementSpeed = player.speed * movementScale;

    // resolve each axis independently so the player can slide along plot edges
    const nextX = player.x + dx * movementSpeed;
    const nextY = player.y + dy * movementSpeed;
    if (!isPlayerPositionBlocked(nextX, player.y)) player.x = nextX;
    if (!isPlayerPositionBlocked(player.x, nextY)) player.y = nextY;

    let isMoving = (dx !== 0 || dy !== 0);
    let lookupAngle = '180';
    let shouldFlip = false;   // CSS transform flag
    let currentSpriteImg = '';

    if (isMoving) {
        const facingAngle = (Math.round(Math.atan2(dx, -dy) * 180 / Math.PI / 45) * 45 + 360) % 360;
        lastAngle = String(facingAngle);

        if (facingAngle === 45 || facingAngle === 315) lookupAngle = '45';
        else if (facingAngle === 135 || facingAngle === 225) lookupAngle = '135';
        else if (facingAngle === 90 || facingAngle === 270) lookupAngle = '90';
        else lookupAngle = lastAngle;

        shouldFlip = facingAngle === 225 || facingAngle === 270 || facingAngle === 315;

        animationTimer += movementScale;
        if (animationTimer >= ANIMATION_SPEED) {
            animationTimer -= ANIMATION_SPEED;
            animationFrame = (animationFrame + 1) % playerAnimations[lookupAngle].length;
        }

        // set sprite name string
        player.currentSpriteImg = playerAnimations[lookupAngle][animationFrame];

    } else {
        animationFrame = 0;
        animationTimer = 0;

        // decode idle asset states out of last known facing direction
        if (lastAngle === '315') { lookupAngle = '45'; shouldFlip = true; }
        else if (lastAngle === '225') { lookupAngle = '135'; shouldFlip = true; }
        else if (lastAngle === '270') { lookupAngle = '90'; shouldFlip = true; }
        else { lookupAngle = lastAngle; shouldFlip = false; }

        player.currentSpriteImg = `idle${lookupAngle}.png`;
    }

    const playerWrapper = document.getElementById("player");
    if (playerWrapper) {
        const characterImg = playerWrapper.querySelector("img");

        if (characterImg) {
            characterImg.src = player.currentSpriteImg;
        }

      // keep the player fully inside the world
      const minimumPlayerX = 0;
      const maximumPlayerX = world.clientWidth - playerWidth;
      const minimumPlayerY = 0;
      const maximumPlayerY = world.clientHeight - playerHeight;

      if (player.x < minimumPlayerX) player.x = minimumPlayerX;
      if (player.x > maximumPlayerX) {
        player.x = maximumPlayerX;
      }

      if (player.y < minimumPlayerY) player.y = minimumPlayerY;
      if (player.y > maximumPlayerY) {
        player.y = maximumPlayerY;
      }

      // position the wrapper and handle the horizontal left-flip transform
      playerWrapper.style.transform = `translate(${player.x}px, ${player.y}px) scaleX(${shouldFlip ? -1 : 1})`;
      updateCamera();
      updateInteractionPrompt();
    }

    requestAnimationFrame(updateMovement);
}

requestAnimationFrame(updateMovement);

// ============================================================
// QUIZ / KANA PRACTICE SYSTEM
// ============================================================

const kanaBank = [
    { romaji: "a", hiragana: "あ", katakana: "ア" },
    { romaji: "i", hiragana: "い", katakana: "イ" },
    { romaji: "u", hiragana: "う", katakana: "ウ" },
    { romaji: "e", hiragana: "え", katakana: "エ" },
    { romaji: "o", hiragana: "お", katakana: "オ" },
    { romaji: "ka", hiragana: "か", katakana: "カ" },
    { romaji: "ki", hiragana: "き", katakana: "キ" },
    { romaji: "ku", hiragana: "く", katakana: "ク" },
    { romaji: "ke", hiragana: "け", katakana: "ケ" },
    { romaji: "ko", hiragana: "こ", katakana: "コ" },
    { romaji: "sa", hiragana: "さ", katakana: "サ" },
    { romaji: "shi", hiragana: "し", katakana: "シ" },
    { romaji: "su", hiragana: "す", katakana: "ス" },
    { romaji: "se", hiragana: "せ", katakana: "セ" },
    { romaji: "so", hiragana: "そ", katakana: "ソ" },
    { romaji: "ta", hiragana: "た", katakana: "タ" },
    { romaji: "chi", hiragana: "ち", katakana: "チ" },
    { romaji: "tsu", hiragana: "つ", katakana: "ツ" },
    { romaji: "te", hiragana: "て", katakana: "テ" },
    { romaji: "to", hiragana: "と", katakana: "ト" },
    { romaji: "na", hiragana: "な", katakana: "ナ" },
    { romaji: "ni", hiragana: "に", katakana: "ニ" },
    { romaji: "nu", hiragana: "ぬ", katakana: "ヌ" },
    { romaji: "ne", hiragana: "ね", katakana: "ネ" },
    { romaji: "no", hiragana: "の", katakana: "ノ" },
    { romaji: "ha", hiragana: "は", katakana: "ハ" },
    { romaji: "hi", hiragana: "ひ", katakana: "ヒ" },
    { romaji: "fu", hiragana: "ふ", katakana: "フ" },
    { romaji: "he", hiragana: "へ", katakana: "ヘ" },
    { romaji: "ho", hiragana: "ほ", katakana: "ホ" },
    { romaji: "ma", hiragana: "ま", katakana: "マ" },
    { romaji: "mi", hiragana: "み", katakana: "ミ" },
    { romaji: "mu", hiragana: "む", katakana: "ム" },
    { romaji: "me", hiragana: "め", katakana: "メ" },
    { romaji: "mo", hiragana: "も", katakana: "モ" },
    { romaji: "ya", hiragana: "や", katakana: "ヤ" },
    { romaji: "yu", hiragana: "ゆ", katakana: "ユ" },
    { romaji: "yo", hiragana: "よ", katakana: "ヨ" },
    { romaji: "ra", hiragana: "ら", katakana: "ラ" },
    { romaji: "ri", hiragana: "り", katakana: "リ" },
    { romaji: "ru", hiragana: "る", katakana: "ル" },
    { romaji: "re", hiragana: "れ", katakana: "レ" },
    { romaji: "ro", hiragana: "ろ", katakana: "ロ" },
    { romaji: "wa", hiragana: "わ", katakana: "ワ" },
    { romaji: "wo", hiragana: "を", katakana: "ヲ" },
    { romaji: "n", hiragana: "ん", katakana: "ン" }
];

// --- player progression & XP ---

let playerLevel = 1;
const maxPlayerLevel = 25;
let currentEXP = 0;
let expNeededForLevelUp = 100;
let totalCorrectAnswers = 0;

let currentQuestion = null;   
let currentMode = "free";    
let isGamePaused = false;    

let timedCountdownInterval = null;
let secondsRemaining = 60;
let timedSessionCorrectCount = 0;

const openBtn = document.getElementById("practice-btn");
const overlay = document.getElementById("quiz-modal-overlay");
const settingsBtn = document.getElementById("settings-btn");
const settingsPanel = document.getElementById("settings-panel");
const closeSettingsBtn = document.getElementById("close-settings-btn");
const creditsBtn = document.getElementById("credits-btn");
const kanaReferenceBtn = document.getElementById("kana-reference-btn");
const kanaReferenceOverlay = document.getElementById("kana-reference-overlay");
const closeKanaReferenceBtn = document.getElementById("close-kana-reference-btn");
const kanaReferenceGrid = document.getElementById("kana-reference-grid");
const closeBtn = document.getElementById("close-modal-btn");
const menuScreen = document.getElementById("mode-selection-menu");
const casualMenuScreen = document.getElementById("casual-practice-menu");
const gameScreen = document.getElementById("question-gameplay-screen");
const questionText = document.getElementById("question-text");
const choicesContainer = document.getElementById("choices-container");
const feedbackText = document.getElementById("feedback-text");

const modalTimerBlock = document.getElementById("modal-timer");
const modalTimerText = document.getElementById("modal-timer-countdown");

function closeAllPopups() {
  document.querySelectorAll("#inventory-panel, #settings-panel, #shop-modal-overlay, #quiz-modal-overlay, #level-up-overlay, #kana-reference-overlay")
    .forEach(popup => popup.classList.add("hidden"));

  questsToggle.setAttribute("aria-expanded", "false");
  questsToggleIcon.textContent = "☰";
  questContent.classList.remove("is-open");
  questContent.style.maxHeight = "0px";

  if (timedCountdownInterval) {
    clearInterval(timedCountdownInterval);
    timedCountdownInterval = null;
  }

  feedbackText.classList.add("hidden");
  modalTimerBlock.classList.add("hidden");
  isGamePaused = false;
}

settingsBtn.addEventListener("click", () => {
  closeAllPopups();
  settingsPanel.classList.remove("hidden");
  isGamePaused = true;
});

closeSettingsBtn.addEventListener("click", () => {
  settingsPanel.classList.add("hidden");
  isGamePaused = false;
});

openBtn.addEventListener("click", openQuizModal);
closeBtn.addEventListener("click", closeQuizModal);
kanaReferenceBtn.addEventListener("click", openKanaReference);
closeKanaReferenceBtn.addEventListener("click", closeKanaReference);
document.getElementById("casual-practice-btn").addEventListener("click", () => {
  menuScreen.classList.add("hidden");
  casualMenuScreen.classList.remove("hidden");
});
document.getElementById("casual-back-btn").addEventListener("click", () => {
  casualMenuScreen.classList.add("hidden");
  menuScreen.classList.remove("hidden");
});

document.querySelectorAll("[data-mode]").forEach(btn => {
  btn.addEventListener("click", () => {
    currentMode = btn.dataset.mode;
    
    menuScreen.classList.add("hidden");
    casualMenuScreen.classList.add("hidden");
    gameScreen.classList.remove("hidden");
    
    // start specialized clock if timed mode is chosen
    if (currentMode === "timed") {
      startTimedPracticeSession();
    } else {
      nextQuestionSession();
    }
  });
});

function openQuizModal() {
  closeAllPopups();
  overlay.classList.remove("hidden");
  menuScreen.classList.remove("hidden"); // always route back to choice center
  casualMenuScreen.classList.add("hidden");
  gameScreen.classList.add("hidden");
  isGamePaused = true; // signals character movement updates to halt execution
}

function closeQuizModal() {
  // if player clicks close button while timed mode interval is actively processing...
  if (currentMode === "timed" && timedCountdownInterval !== null && secondsRemaining > 0) {
    const confirmExit = confirm("⚠️ Are you sure you want to exit early? You will not gain any EXP for this session!");
    
    if (!confirmExit) {
      return;
    }
  }

  // clear running timers if player leaves early
  if (timedCountdownInterval) {
    clearInterval(timedCountdownInterval);
    timedCountdownInterval = null;
  }

  overlay.classList.add("hidden");
  feedbackText.classList.add("hidden");
  modalTimerBlock.classList.add("hidden"); 
  isGamePaused = false; 
  updateInteractionPrompt();
  updateHUD();
}

function openKanaReference() {
  closeAllPopups();

  kanaReferenceGrid.innerHTML = "";
  const kanaRows = [
    ["a", "i", "u", "e", "o"],
    ["ka", "ki", "ku", "ke", "ko"],
    ["sa", "shi", "su", "se", "so"],
    ["ta", "chi", "tsu", "te", "to"],
    ["na", "ni", "nu", "ne", "no"],
    ["ha", "hi", "fu", "he", "ho"],
    ["ma", "mi", "mu", "me", "mo"],
    ["ya", "yu", "yo"],
    ["ra", "ri", "ru", "re", "ro"],
    ["wa", "wo", "n"]
  ];

  kanaRows.forEach(rowRomaji => {
    const row = document.createElement("div");
    row.className = "kana-reference-row";

    rowRomaji.forEach(romaji => {
      const kana = kanaBank.find(entry => entry.romaji === romaji);
      if (!kana) return;

      const referenceItem = document.createElement("div");
      referenceItem.className = "kana-reference-item";
      referenceItem.innerHTML = `
        <span class="kana-character">${kana.hiragana}</span>
        <span class="kana-character">${kana.katakana}</span>
        <span class="kana-romaji">${kana.romaji}</span>
      `;
      row.appendChild(referenceItem);
    });

    kanaReferenceGrid.appendChild(row);
  });

  kanaReferenceOverlay.classList.remove("hidden");
  isGamePaused = true;
}

function closeKanaReference() {
  kanaReferenceOverlay.classList.add("hidden");
  isGamePaused = false;
}

// --- timed practice ---

// timer engine
function startTimedPracticeSession() {
  secondsRemaining = 60;
  timedSessionCorrectCount = 0;
  modalTimerText.textContent = secondsRemaining;
  modalTimerBlock.classList.remove("hidden"); // render clock panel above question blocks
  
  nextQuestionSession();
  
  timedCountdownInterval = setInterval(() => {
    secondsRemaining--;
    modalTimerText.textContent = secondsRemaining;
    
    if (secondsRemaining <= 0) {
      endTimedPracticeSession();
    }
  }, 1000);
}

function endTimedPracticeSession() {
  clearInterval(timedCountdownInterval);
  timedCountdownInterval = null;
  modalTimerBlock.classList.add("hidden"); 
  playSfx("timed-mode-end");

  const expGained = timedSessionCorrectCount * 2; 
  
  questionText.textContent = "⏱️ Time's Up!";
  feedbackText.classList.remove("hidden");
  feedbackText.className = "correct-msg";
  feedbackText.innerHTML = `Great job! You answered <strong>${timedSessionCorrectCount}</strong> questions correctly.<br>🎉 Gained <strong>+${expGained} EXP</strong>!`;
  choicesContainer.innerHTML = "";
  
  gainEXP(expGained);
  updateQuestProgress("timed", null, 1);

  const menuReturnBtn = document.createElement("button");
  menuReturnBtn.className = "choice-btn";
  menuReturnBtn.textContent = "Return to Menu";
  menuReturnBtn.style.marginTop = "25px";
  
  menuReturnBtn.addEventListener("click", () => {
    feedbackText.classList.add("hidden"); 
    feedbackText.innerHTML = "";
    
    menuScreen.classList.remove("hidden");
    casualMenuScreen.classList.add("hidden");
    gameScreen.classList.add("hidden");
  });
  
  choicesContainer.appendChild(menuReturnBtn);
}

// --- leveling ---

function gainEXP(amount) {
  currentEXP += amount;
  
  while (currentEXP >= expNeededForLevelUp) {
    if (playerLevel >= maxPlayerLevel) {
      currentEXP = 0;
      break;
    }
    currentEXP -= expNeededForLevelUp;
    playerLevel++;
    expNeededForLevelUp += 20; 
    showLevelUpPopup();
  }
  updateHUD();
}

function showLevelUpPopup() {
  playSfx("levelup");
  closeAllPopups();

  const levelUpOverlay = document.getElementById("level-up-overlay");
  const levelUpMessage = document.getElementById("level-up-message");
  const unlockedCropsContainer = document.getElementById("unlocked-crops-container");

  levelUpMessage.textContent = `You reached Level ${playerLevel}!`;
  unlockedCropsContainer.innerHTML = "";

  const unlockedCrops = Object.values(seedCatalog)
    .filter(crop => crop.unlockLevel === playerLevel)
    .sort((firstCrop, secondCrop) => firstCrop.name.localeCompare(secondCrop.name));

  if (unlockedCrops.length === 0) {
    unlockedCropsContainer.textContent = "No new crops at this level.";
  } else {
    unlockedCrops.forEach(crop => {
      const cropElement = document.createElement("div");
      cropElement.className = "unlocked-crop";
      cropElement.innerHTML = `
        <img src="crops, seeds, signs, items/${crop.id}-item.png" alt="${crop.name}">
        <span>${crop.name}</span>
      `;
      unlockedCropsContainer.appendChild(cropElement);
    });
  }

  levelUpOverlay.classList.remove("hidden");
  isGamePaused = true;
}

document.getElementById("level-up-close-btn").addEventListener("click", () => {
  document.getElementById("level-up-overlay").classList.add("hidden");
  isGamePaused = false;
});

// --- question generation & answer checking ---

function generateRandomQuestion() {
  const targetIndex = Math.floor(Math.random() * kanaBank.length);
  const target = kanaBank[targetIndex];
  
  let questionText = "";
  let correctAnswerText = "";
  let wrongChoicesPool = [];

  let isHiragana = true;
  if (currentMode === "katakana") isHiragana = false;
  if (currentMode === "free" || currentMode === "timed") isHiragana = Math.random() < 0.5;  
  const scriptName = isHiragana ? "Hiragana" : "Katakana";
  const kanaChar = isHiragana ? target.hiragana : target.katakana;

  if (currentMode === "matching") {
    // Mode C: Connection Matching 
    questionText = `Match the Hiragana character "${target.hiragana}" to its Katakana pair:`;
    correctAnswerText = target.katakana;
    wrongChoicesPool = kanaBank.filter(k => k.romaji !== target.romaji).map(k => k.katakana);
    
  } else {
    // Modes A & B: Sub-split into Identification vs Sound prompts
    const subType = Math.floor(Math.random() * 2);
    
    if (subType === 0) {
      questionText = `What sound does the ${scriptName} character "${kanaChar}" make?`;
      correctAnswerText = target.romaji;
      wrongChoicesPool = kanaBank.filter(k => k.romaji !== target.romaji).map(k => k.romaji);
    } else {
      questionText = `Which ${scriptName} character makes the sound "${target.romaji}"?`;
      correctAnswerText = kanaChar;
      wrongChoicesPool = kanaBank.filter(k => k.romaji !== target.romaji).map(k => isHiragana ? k.hiragana : k.katakana);
    }
  }

  // shuffle selections array down to exactly 3 wrong items + 1 right choice
  wrongChoicesPool.sort(() => 0.5 - Math.random());
  const finalChoices = [correctAnswerText, wrongChoicesPool[0], wrongChoicesPool[1], wrongChoicesPool[2]];
  finalChoices.sort(() => 0.5 - Math.random()); 

  return { prompt: questionText, choices: finalChoices, correct: correctAnswerText };
}

function nextQuestionSession() {
  feedbackText.classList.add("hidden");
  choicesContainer.innerHTML = ""; 

  currentQuestion = generateRandomQuestion();
  renderTextWithKana(questionText, currentQuestion.prompt);

  currentQuestion.choices.forEach(choice => {
    const button = document.createElement("button");
    button.classList.add("choice-btn");
    renderTextWithKana(button, choice);
    button.addEventListener("click", () => checkKanaAnswer(button, choice));
    choicesContainer.appendChild(button);
  });
}

function checkKanaAnswer(selectedButton, chosenText) {
  feedbackText.classList.remove("hidden");
  
  // lock selection choices immediately
  const choiceButtons = choicesContainer.querySelectorAll(".choice-btn");
  choiceButtons.forEach(btn => btn.disabled = true);

  if (chosenText === currentQuestion.correct) {
    playSfx("correct");
    if (currentMode === "timed") {
      timedSessionCorrectCount++; 
    } else {
      totalCorrectAnswers++;
      progressGardenGrowth();
    }
    updateQuestProgress("questions", null, 1);
    feedbackText.textContent = "✨ Great job! Your answer is correct.";
    feedbackText.className = "correct-msg";
    selectedButton.style.borderColor = "#2e7d32";
    selectedButton.style.backgroundColor = "#61b168";
  } else {
    playSfx("incorrect");
    feedbackText.textContent = `❌ Not quite! The correct answer was "${currentQuestion.correct}".`;
    feedbackText.className = "wrong-msg";
    selectedButton.style.borderColor = "#c62828";
    selectedButton.style.backgroundColor = "#f17b8d";
  }

  // if in timed mode, skip the manual "next question" click
  // it waits exactly 0.6 seconds so they see the feedback color, then auto-loads the next question
  if (currentMode === "timed") {
    setTimeout(() => {
      if (secondsRemaining > 0) nextQuestionSession();
    }, 600);
  } else {
    // normal practice modes get the manual click button path
    const nextBtn = document.createElement("button");
    nextBtn.id = "modal-next-action-btn";
    nextBtn.textContent = "Next Question 👉";
    nextBtn.style.marginTop = "20px";
    nextBtn.style.padding = "10px 20px";
    nextBtn.className = "choice-btn";
    nextBtn.addEventListener("click", nextQuestionSession);
    choicesContainer.appendChild(nextBtn);
  }
}

// --- HUD ---

// REFRESH STAT DATA COUNTERS
function updateHUD() {
  document.getElementById("hud-coins").textContent = playerWallet;
  document.getElementById("hud-level").textContent = playerLevel;
  document.getElementById("hud-exp").textContent = `${currentEXP}/${expNeededForLevelUp}`;
}

// ============================================================
// GARDEN SYSTEM
// ============================================================

// --- garden configuration ---

// represents the interactive soil plots on screen
const dirtTileImages = [
  "dirt/dirt_01.png",
  "dirt/dirt_03.png",
  "dirt/dirt_06.png",
  "dirt/dirt_08.png"
];
const maxGardenPlots = 6;
const plotUpgrades = [
  { plotNumber: 2, unlockLevel: 5, price: 200 },
  { plotNumber: 3, unlockLevel: 10, price: 400 },
  { plotNumber: 4, unlockLevel: 15, price: 600 },
  { plotNumber: 5, unlockLevel: 20, price: 800 },
  { plotNumber: 6, unlockLevel: 25, price: 1000 }
];
const interactionDistance = 90;
const plotsContainer = document.getElementById("plots-container");
let nearbyInteraction = null;
let plantingTarget = null;

function createGardenPlot(id) {
  return { id, plants: [null, null, null, null] };
}

let gardenPlots = [createGardenPlot(1)];
gardenPlots[0].plants[0] = {
  cropType: "wheat",
  image: "crops, seeds, signs, items/wheat4.png",
  questionsAnswered: 3,
  currentStage: 3
};

// --- crop helpers ---

function getCropTier(cropOrId) {
  const crop = typeof cropOrId === "string" ? seedCatalog[cropOrId] : cropOrId;
  if (!crop || !Number.isFinite(crop.unlockLevel)) return 1;
  return Math.max(1, Math.ceil(crop.unlockLevel / 5));
}

function createTierCrop({ id, name, buyPrice, unlockLevel }) {
  const tier = Math.ceil(unlockLevel / 5);
  const questionsPerTier = 3;
  const requiredQuestions = tier * questionsPerTier;
  const maxStages = 4; // seed + 3 growth stages before harvest

  return {
    id,
    name,
    buyPrice,
    sellPrice: buyPrice + (tier * 2),
    requiredQuestions,
    maxStages,
    unlockLevel
  };
}

function getCropHarvestReward(cropOrId) {
  return getCropTier(cropOrId);
}

function getStageImage(cropType, stage) {
  return `crops, seeds, signs, items/${cropType}${Math.max(1, Math.min(stage, 4))}.png`;
}

// --- garden rendering ---

function renderGardenPlots() {
  plotsContainer.innerHTML = "";
  const plotRow = document.createElement("div");
  plotRow.className = "plot-row";

  gardenPlots.slice(0, maxGardenPlots).forEach(plot => {
    const plotColumn = document.createElement("div");
    plotColumn.className = "plot-slot";

    const plotElement = document.createElement("div");
    plotElement.className = "garden-plot";
    plotElement.dataset.plotId = plot.id;

    plot.plants.forEach((plant, slotIndex) => {
      const plantWrapper = document.createElement("div");
      plantWrapper.className = "plant-wrapper";
      plantWrapper.dataset.plotId = plot.id;
      plantWrapper.dataset.slotIndex = slotIndex;
      plantWrapper.style.backgroundImage = `url("${dirtTileImages[slotIndex]}")`;

      if (plant?.image) {
        const cropImage = document.createElement("img");
        cropImage.className = "crop-image";
        cropImage.src = plant.image;
        cropImage.alt = plant.cropType || "Growing crop";
        plantWrapper.appendChild(cropImage);
      }

      const interactionButton = document.createElement("button");
      interactionButton.className = "plot-interaction-btn hidden";
      interactionButton.type = "button";
      interactionButton.addEventListener("click", () => handleNearbyInteraction(plot.id, slotIndex));
      plantWrapper.appendChild(interactionButton);

      if (plantingTarget && !plant) {
        plantWrapper.classList.add("planting-slot");
        plantWrapper.addEventListener("click", () => {
          plantCrop(plot.id, slotIndex, plantingTarget.cropType);
        });
      }

      plotElement.appendChild(plantWrapper);
    });

    plotColumn.appendChild(plotElement);
    plotRow.appendChild(plotColumn);
  });

  plotsContainer.appendChild(plotRow);
  requestAnimationFrame(() => {
    if (typeof seedCatalog !== "undefined") updateInteractionPrompt();
  });
}

// --- planting & harvesting ---

function getPlotPlant(plotId, slotIndex) {
  const plot = gardenPlots.find(currentPlot => currentPlot.id === plotId);
  return plot?.plants[slotIndex] || null;
}

function plantCrop(plotId, slotIndex, cropType, image = getStageImage(cropType, 1)) {
  const plot = gardenPlots.find(currentPlot => currentPlot.id === plotId);
  const crop = seedCatalog[cropType];
  const seedKey = `${cropType}Seeds`;
  if (!plot || !crop || slotIndex < 0 || slotIndex >= dirtTileImages.length
    || plot.plants[slotIndex] || !playerInventory[seedKey]
    || plantingTarget?.cropType !== cropType) return false;

  plot.plants[slotIndex] = {
    cropType,
    image,
    questionsAnswered: 0,
    currentStage: 0
  };
  playerInventory[seedKey]--;
  if (playerInventory[seedKey] <= 0) plantingTarget = null;
  inventoryPanel.classList.add("hidden");
  isGamePaused = false;
  renderGardenPlots();
  renderInventory();
  playSfx("planting");
  return true;
}

function harvestCrop(plotId, slotIndex) {
  const plant = getPlotPlant(plotId, slotIndex);
  if (!plant || !seedCatalog[plant.cropType] || plant.currentStage < seedCatalog[plant.cropType].maxStages - 1
    || !hasInventorySpace()) return false;

  const cropInfo = seedCatalog[plant.cropType];
  const plot = gardenPlots.find(currentPlot => currentPlot.id === plotId);
  const plantWrapper = document.querySelector(`.plant-wrapper[data-plot-id="${plotId}"][data-slot-index="${slotIndex}"]`);
  const harvestedKey = `harvested${plant.cropType.charAt(0).toUpperCase()}${plant.cropType.slice(1)}`;
  const harvestedCropType = plant.cropType;
  plot.plants[slotIndex] = null;
  playerInventory[harvestedKey] = (playerInventory[harvestedKey] || 0) + 1;
  gainEXP(getCropHarvestReward(cropInfo));
  showHarvestEXP(plantWrapper, getCropHarvestReward(cropInfo));
  updateQuestProgress("harvest", quest => quest.cropId === harvestedCropType, 1);
  nearbyInteraction = null;
  renderGardenPlots();
  renderInventory();
  playSfx("harvesting");
  return true;
}

function showHarvestEXP(plantWrapper, expValue = 1) {
  if (!plantWrapper) return;

  const sceneRect = mainScene.getBoundingClientRect();
  const plantRect = plantWrapper.getBoundingClientRect();
  const expPopup = document.createElement("span");
  expPopup.className = "harvest-exp-popup";
  expPopup.textContent = `+${expValue}⚡`;
  expPopup.style.left = `${plantRect.left - sceneRect.left + plantRect.width / 2}px`;
  expPopup.style.top = `${plantRect.top - sceneRect.top + plantRect.height / 2}px`;
  mainScene.appendChild(expPopup);
  expPopup.addEventListener("animationend", () => expPopup.remove(), { once: true });
}

// --- garden interaction ---

function handleNearbyInteraction(plotId, slotIndex) {
  const interaction = nearbyInteraction;
  if (!interaction || interaction.plotId !== plotId || interaction.slotIndex !== slotIndex) return;
  if (interaction.type === "harvest") harvestCrop(plotId, slotIndex);
}

function updateInteractionPrompt() {
  const playerElement = document.getElementById("player");
  if (!playerElement) return;

  const playerRect = playerElement.getBoundingClientRect();
  const playerCenter = {
    x: playerRect.left + playerRect.width / 2,
    y: playerRect.top + playerRect.height / 2
  };
  let closestInteraction = null;
  let closestDistance = interactionDistance;

  document.querySelectorAll(".plant-wrapper").forEach(wrapper => {
    const plotId = Number(wrapper.dataset.plotId);
    const slotIndex = Number(wrapper.dataset.slotIndex);
    const plant = getPlotPlant(plotId, slotIndex);
    const wrapperRect = wrapper.getBoundingClientRect();
    const slotCenter = {
      x: wrapperRect.left + wrapperRect.width / 2,
      y: wrapperRect.top + wrapperRect.height / 2
    };
    const distance = Math.hypot(playerCenter.x - slotCenter.x, playerCenter.y - slotCenter.y);
    let type = null;

    if (plant && seedCatalog[plant.cropType] && plant.currentStage >= seedCatalog[plant.cropType].maxStages - 1
      && hasInventorySpace() && distance <= closestDistance) type = "harvest";
    if (!type) return;

    closestDistance = distance;
    closestInteraction = { type, plotId, slotIndex, wrapper };
  });

  document.querySelectorAll(".plot-interaction-btn").forEach(button => {
    button.classList.add("hidden");
  });
  document.querySelectorAll(".plant-wrapper").forEach(wrapper => {
    wrapper.classList.remove("interaction-active");
  });

  nearbyInteraction = closestInteraction;
  if (closestInteraction) {
    const button = closestInteraction.wrapper.querySelector(".plot-interaction-btn");
    button.textContent = "(F) Harvest";
    button.classList.remove("hidden");
    closestInteraction.wrapper.classList.add("interaction-active");
  }
}

renderGardenPlots();

// --- plant growth ---

function progressGardenGrowth() {
  gardenPlots.forEach(plot => {
    plot.plants.forEach(plant => {
      const cropInfo = plant && seedCatalog[plant.cropType];
      if (!cropInfo || !Number.isFinite(cropInfo.requiredQuestions) || plant.currentStage >= cropInfo.maxStages - 1) return;

      plant.questionsAnswered++;
      const questionsPerStage = cropInfo.requiredQuestions / (cropInfo.maxStages - 1);

      if (plant.questionsAnswered >= (plant.currentStage + 1) * questionsPerStage) {
        plant.currentStage++;
        plant.image = getStageImage(plant.cropType, plant.currentStage + 1);
        console.log(`${cropInfo.name} grew to stage ${plant.currentStage}!`);
      }
    });
  });
  renderGardenPlots();
  updateInteractionPrompt();
}

// ============================================================
// CROP DATA, INVENTORY & SHOP
// ============================================================

// --- crop catalog ---

const seedCatalog = {
  // Tier 1: Levels 1-5 | 3 questions each | +1 EXP harvest
  wheat: createTierCrop({ id: "wheat", name: "Wheat", buyPrice: 5, unlockLevel: 1 }),
  potato: createTierCrop({ id: "potato", name: "Potato", buyPrice: 6, unlockLevel: 2 }),
  turnip: createTierCrop({ id: "turnip", name: "Turnip", buyPrice: 7, unlockLevel: 3 }),
  carrot: createTierCrop({ id: "carrot", name: "Carrot", buyPrice: 8, unlockLevel: 4 }),
  lettuce: createTierCrop({ id: "lettuce", name: "Lettuce", buyPrice: 9, unlockLevel: 5 }),

  // Tier 2: Levels 6-10 | 6 questions each | +2 EXP harvest
  tomato: createTierCrop({ id: "tomato", name: "Tomato", buyPrice: 10, unlockLevel: 6 }),
  corn: createTierCrop({ id: "corn", name: "Corn", buyPrice: 11, unlockLevel: 7 }),
  celery: createTierCrop({ id: "celery", name: "Celery", buyPrice: 12, unlockLevel: 8 }),
  greenbeans: createTierCrop({ id: "greenbeans", name: "Green Beans", buyPrice: 13, unlockLevel: 9 }),
  blackberry: createTierCrop({ id: "blackberry", name: "Blackberry", buyPrice: 14, unlockLevel: 10 }),

  // Tier 3: Levels 11-15 | 9 questions each | +3 EXP harvest
  leek: createTierCrop({ id: "leek", name: "Leek", buyPrice: 15, unlockLevel: 11 }),
  broccoli: createTierCrop({ id: "broccoli", name: "Broccoli", buyPrice: 16, unlockLevel: 12 }),
  redonion: createTierCrop({ id: "redonion", name: "Red Onion", buyPrice: 17, unlockLevel: 13 }),
  garlic: createTierCrop({ id: "garlic", name: "Garlic", buyPrice: 18, unlockLevel: 14 }),
  strawberry: createTierCrop({ id: "strawberry", name: "Strawberry", buyPrice: 19, unlockLevel: 15 }),

  // Tier 4: Levels 16-20 | 12 questions each | +4 EXP harvest
  cauliflower: createTierCrop({ id: "cauliflower", name: "Cauliflower", buyPrice: 20, unlockLevel: 16 }),
  beetroot: createTierCrop({ id: "beetroot", name: "Beetroot", buyPrice: 21, unlockLevel: 17 }),
  redpepper: createTierCrop({ id: "redpepper", name: "Red Pepper", buyPrice: 22, unlockLevel: 18 }),
  asparagus: createTierCrop({ id: "asparagus", name: "Asparagus", buyPrice: 23, unlockLevel: 19 }),
  pumpkin: createTierCrop({ id: "pumpkin", name: "Pumpkin", buyPrice: 24, unlockLevel: 20 }),

  // Tier 5: Levels 21-25 | 15 questions each | +5 EXP harvest
  redcabbage: createTierCrop({ id: "redcabbage", name: "Red Cabbage", buyPrice: 25, unlockLevel: 21 }),
  zucchini: createTierCrop({ id: "zucchini", name: "Zucchini", buyPrice: 26, unlockLevel: 22 }),
  raspberry: createTierCrop({ id: "raspberry", name: "Raspberry", buyPrice: 27, unlockLevel: 23 }),
  chili: createTierCrop({ id: "chili", name: "Chili", buyPrice: 28, unlockLevel: 24 }),
  sunflower: createTierCrop({ id: "sunflower", name: "Sunflower", buyPrice: 29, unlockLevel: 25 })
};

// --- player wallet & inventory ---

let playerWallet = 10; 
let playerInventory = {
  // seeds available for planting
  wheatSeeds: 0,
  // harvested mature crops available to sell
  harvestedWheat: 0
};

const inventoryCapacity = 8;
const inventoryButton = document.getElementById("inventory-btn");
const inventoryPanel = document.getElementById("inventory-panel");
const inventorySlots = document.getElementById("inventory-slots");

function getInventoryItems() {
  const items = [];

  Object.values(seedCatalog).forEach(crop => {
    const seedCount = playerInventory[`${crop.id}Seeds`] || 0;
    const harvestedCount = getHarvestedCropCount(crop);

    if (seedCount > 0) {
      items.push({ crop, kind: "seed", count: seedCount, image: `crops, seeds, signs, items/${crop.id}-seeds.png`, label: `${crop.name} seed` });
    }
    if (harvestedCount > 0) {
      items.push({ crop, kind: "harvested", count: harvestedCount, image: `crops, seeds, signs, items/${crop.id}-item.png`, label: crop.name });
    }
  });

  return items.slice(0, inventoryCapacity);
}

function hasInventorySpace() {
  return getInventoryItems().length < inventoryCapacity;
}

// --- inventory rendering ---

function renderInventory() {
  inventorySlots.innerHTML = "";
  const ownedItems = getInventoryItems();

  for (let slotIndex = 0; slotIndex < inventoryCapacity; slotIndex++) {
    const inventoryItem = document.createElement("div");
    inventoryItem.className = "inventory-item";

    const slot = document.createElement("div");
    slot.className = "inventory-slot";

    const item = ownedItems[slotIndex];
    if (item) {
      const itemImage = document.createElement("img");
      itemImage.src = item.image;
      itemImage.alt = item.label;
      itemImage.title = item.label;
      slot.appendChild(itemImage);

      const quantity = document.createElement("span");
      quantity.className = "inventory-quantity";
      quantity.textContent = item.count;
      inventoryItem.appendChild(quantity);

      if (!plantingTarget && item.kind === "seed") {
        slot.classList.add("planting-choice");
        slot.title = `Plant ${item.label}`;
        slot.addEventListener("click", () => {
          plantingTarget = { cropType: item.crop.id };
          inventoryPanel.classList.add("hidden");
          isGamePaused = false;
          renderGardenPlots();
        });
      }
    }

    inventoryItem.prepend(slot);
    inventorySlots.appendChild(inventoryItem);
  }
}

function toggleInventory() {
  if (plantingTarget) {
    plantingTarget = null;
    inventoryPanel.classList.add("hidden");
    isGamePaused = false;
    renderGardenPlots();
    playSfx("open-close-inventory");
    return;
  }

  if (inventoryPanel.classList.contains("hidden")) closeAllPopups();
  inventoryPanel.classList.toggle("hidden");
  playSfx("open-close-inventory");
  if (!inventoryPanel.classList.contains("hidden")) {
    isGamePaused = true;
    renderInventory();
  } else {
    isGamePaused = false;
  }
}

inventoryButton.addEventListener("click", toggleInventory);

renderInventory();
updateHUD();

// --- shop state & UI ---

let currentShopTab = "buy"; // 'buy' or 'sell'
const buyQuantities = {};
const sellQuantities = {};

const shopOpenBtn = document.getElementById("shop-btn");
const shopOverlay = document.getElementById("shop-modal-overlay");
const shopCloseBtn = document.getElementById("close-shop-btn");
const tabBuyBtn = document.getElementById("tab-buy-btn");
const tabSellBtn = document.getElementById("tab-sell-btn");
const itemsContainer = document.getElementById("shop-items-container");
const walletDisplay = document.getElementById("wallet-coins");
const shopSearchInput = document.getElementById("shop-search");

shopOpenBtn.addEventListener("click", () => {
  closeAllPopups();
  shopOverlay.classList.remove("hidden");
  isGamePaused = true; // freeze walking input arrays
  updateShopUI();
});

shopCloseBtn.addEventListener("click", () => {
  shopOverlay.classList.add("hidden");
  isGamePaused = false; // restore movement 
  updateInteractionPrompt();
});

tabBuyBtn.addEventListener("click", () => { switchTab("buy"); });
tabSellBtn.addEventListener("click", () => { switchTab("sell"); });
shopSearchInput.addEventListener("input", updateShopUI);

function switchTab(tabName) {
  currentShopTab = tabName;
  if (tabName === "buy") {
    tabBuyBtn.classList.add("active-tab");
    tabSellBtn.classList.remove("active-tab");
  } else {
    tabSellBtn.classList.add("active-tab");
    tabBuyBtn.classList.remove("active-tab");
  }
  updateShopUI();
}

function updateShopUI() {
  walletDisplay.textContent = playerWallet; // refresh coin display text
  itemsContainer.innerHTML = ""; // clear existing elements

  const searchTerm = shopSearchInput.value.trim().toLowerCase();
  const isBuyTab = currentShopTab === "buy";

  const nextPlot = plotUpgrades[gardenPlots.length - 1];
  if (isBuyTab && nextPlot && playerLevel >= nextPlot.unlockLevel
    && (searchTerm === "" || `garden plot ${nextPlot.plotNumber}`.includes(searchTerm))) {
    const plotCard = document.createElement("div");
    plotCard.className = "shop-card shop-upgrade-card";
    const canBuyPlot = playerWallet >= nextPlot.price;
    plotCard.innerHTML = `
      <h3>Garden Plot ${nextPlot.plotNumber}</h3>
      <p>Price: ${nextPlot.price} 🪙</p>
      <p>${canBuyPlot ? "Available" : "Not enough coins"}</p>
      <button class="shop-action-btn">Buy Plot</button>
    `;
    const plotActionButton = plotCard.querySelector("button");
    plotActionButton.disabled = !canBuyPlot;
    plotActionButton.addEventListener("click", buyNextGardenPlot);
    itemsContainer.appendChild(plotCard);
  }

  const crops = Object.values(seedCatalog)
    .filter(crop => {
      const hasPrice = isBuyTab ? Number.isFinite(crop.buyPrice) : Number.isFinite(crop.sellPrice);
      const isUnlocked = Number.isFinite(crop.unlockLevel) && playerLevel >= crop.unlockLevel;
      return hasPrice && isUnlocked && crop.name.toLowerCase().includes(searchTerm);
    })
    .sort((firstCrop, secondCrop) => {
      const firstConfigured = isBuyTab
        ? Number.isFinite(firstCrop.buyPrice)
        : Number.isFinite(firstCrop.sellPrice);
      const secondConfigured = isBuyTab
        ? Number.isFinite(secondCrop.buyPrice)
        : Number.isFinite(secondCrop.sellPrice);
      const firstOwned = isBuyTab ? 0 : getHarvestedCropCount(firstCrop);
      const secondOwned = isBuyTab ? 0 : getHarvestedCropCount(secondCrop);

      return Number(secondConfigured) - Number(firstConfigured)
        || secondOwned - firstOwned
        || firstCrop.unlockLevel - secondCrop.unlockLevel
        || firstCrop.name.localeCompare(secondCrop.name);
    });

  if (crops.length === 0 && itemsContainer.children.length === 0) {
    itemsContainer.innerHTML = '<p class="shop-empty-message">No crops match your search.</p>';
    return;
  }

  crops.forEach(crop => {
    const card = document.createElement("div");
    card.classList.add("shop-card");

    if (currentShopTab === "buy") {
      // --- BUY TAB INTERFACE ---
      const ownedSeeds = playerInventory[`${crop.id}Seeds`] || 0;
      const hasBuyPrice = Number.isFinite(crop.buyPrice);
      const buyQuantity = buyQuantities[crop.id] || 1;
      const hasInsufficientFunds = hasBuyPrice && playerWallet < crop.buyPrice * buyQuantity;
      card.innerHTML = `
      <img src="crops, seeds, signs, items/${crop.id}-seeds.png" alt="${crop.name} Seed" style="width: 80px; height: 80px; object-fit: contain; image-rendering: pixelated;">
        <h3>${crop.name} Seed</h3>
        <h4>Takes ${crop.requiredQuestions} questions to mature</h4>
        <p>Price: ${hasBuyPrice ? `${crop.buyPrice} 🪙` : "Unavailable"}</p>
        <p>Owned: ${ownedSeeds}</p>
        <div class="buy-quantity-controls">
          <button class="quantity-btn" type="button" aria-label="Decrease purchase quantity">-</button>
          <button class="shop-action-btn">${hasBuyPrice ? `Buy ${buyQuantity}` : "Locked"}</button>
          <button class="quantity-btn" type="button" aria-label="Increase purchase quantity">+</button>
        </div>
        ${hasInsufficientFunds ? '<p class="insufficient-funds-message">Insufficient funds</p>' : ""}
      `;
      const decreaseQuantityBtn = card.querySelector(".quantity-btn");
      const buyActionBtn = card.querySelector(".shop-action-btn");
      const increaseQuantityBtn = card.querySelectorAll(".quantity-btn")[1];
      const canStoreSeeds = ownedSeeds > 0 || hasInventorySpace();
      const canBuyQuantity = hasBuyPrice && canStoreSeeds && playerWallet >= crop.buyPrice * buyQuantity;
      const canPurchaseCrop = hasBuyPrice && playerLevel >= crop.unlockLevel
        && canStoreSeeds && playerWallet >= crop.buyPrice;
      decreaseQuantityBtn.disabled = buyQuantity <= 1 || !canPurchaseCrop;
      buyActionBtn.disabled = !canBuyQuantity;
      increaseQuantityBtn.disabled = !canPurchaseCrop;
      decreaseQuantityBtn.addEventListener("click", () => {
        buyQuantities[crop.id] = Math.max(1, buyQuantity - 1);
        updateShopUI();
      });
      increaseQuantityBtn.addEventListener("click", () => {
        buyQuantities[crop.id] = buyQuantity + 1;
        updateShopUI();
      });
      buyActionBtn.addEventListener("click", () => buySeedItem(crop, buyQuantity));
      
    } else {
      // --- SELL TAB INTERFACE ---
      const ownedCrops = getHarvestedCropCount(crop);
      const hasSellPrice = Number.isFinite(crop.sellPrice);
      const sellQuantity = sellQuantities[crop.id] || 1;
      card.innerHTML = `
        <img src="crops, seeds, signs, items/${crop.id}-item.png" alt="${crop.name} Crop" style="width: 80px; height: 80px; object-fit: contain; image-rendering: pixelated;">
        <h3>${crop.name.replace(" Seed", "")}</h3>
        <p>Value: ${hasSellPrice ? `${crop.sellPrice} 🪙` : "Unavailable"}</p>
        <p>In Bag: ${ownedCrops}</p>
        <div class="buy-quantity-controls">
          <button class="quantity-btn" type="button" aria-label="Decrease sale quantity">-</button>
          <button class="shop-action-btn shop-sell-action-btn">${hasSellPrice ? `Sell ${sellQuantity}` : "Locked"}</button>
          <button class="quantity-btn" type="button" aria-label="Increase sale quantity">+</button>
        </div>
      `;

      const decreaseQuantityBtn = card.querySelector(".quantity-btn");
      const sellActionBtn = card.querySelector(".shop-sell-action-btn");
      const increaseQuantityBtn = card.querySelectorAll(".quantity-btn")[1];
      const canSell = hasSellPrice && ownedCrops >= sellQuantity;
      decreaseQuantityBtn.disabled = sellQuantity <= 1 || !canSell;
      sellActionBtn.disabled = !canSell;
      increaseQuantityBtn.disabled = !hasSellPrice || sellQuantity >= ownedCrops;
      decreaseQuantityBtn.addEventListener("click", () => {
        sellQuantities[crop.id] = Math.max(1, sellQuantity - 1);
        updateShopUI();
      });
      increaseQuantityBtn.addEventListener("click", () => {
        sellQuantities[crop.id] = Math.min(ownedCrops, sellQuantity + 1);
        updateShopUI();
      });
      sellActionBtn.addEventListener("click", () => sellCropItem(crop, sellQuantity));
    }

    itemsContainer.appendChild(card);
  });
}

// --- shop transactions ---

function buyNextGardenPlot() {
  const nextPlot = plotUpgrades[gardenPlots.length - 1];
  if (!nextPlot || playerLevel < nextPlot.unlockLevel || playerWallet < nextPlot.price) return;

  playerWallet -= nextPlot.price;
  gardenPlots.push(createGardenPlot(nextPlot.plotNumber));
  updateHUD();
  renderGardenPlots();
  updateShopUI();
  playSfx("buying");
}

function getHarvestedCropCount(crop) {
  const cropKey = `harvested${crop.id.charAt(0).toUpperCase() + crop.id.slice(1)}`;
  return playerInventory[cropKey] || 0;
}

function buySeedItem(crop, quantity = 1) {
  const seedKey = `${crop.id}Seeds`;
  const ownedSeeds = playerInventory[seedKey] || 0;
  const canStoreSeeds = ownedSeeds > 0 || hasInventorySpace();
  if (Number.isFinite(crop.buyPrice) && Number.isFinite(crop.unlockLevel)
    && playerLevel >= crop.unlockLevel && playerWallet >= crop.buyPrice * quantity && canStoreSeeds) {
    playerWallet -= crop.buyPrice * quantity;
    playerInventory[seedKey] = ownedSeeds + quantity;
    buyQuantities[crop.id] = 1;
    updateHUD();
    renderInventory();
    updateShopUI();
    playSfx("buying");
  }
}

function sellCropItem(crop, quantity = 1) {
  const cropKey = `harvested${crop.id.charAt(0).toUpperCase() + crop.id.slice(1)}`;
  if (Number.isFinite(crop.sellPrice) && Number.isInteger(quantity) && quantity > 0
    && playerInventory[cropKey] >= quantity) {
    playerInventory[cropKey] -= quantity;
    playerWallet += crop.sellPrice * quantity;
    sellQuantities[crop.id] = 1;
    updateHUD();
    renderInventory();
    updateInteractionPrompt();
    updateShopUI();
    playSfx("selling");
  }
}

// ============================================================
// QUEST SYSTEM
// ============================================================

const questSlotCount = 3;
const questsContainer = document.getElementById("quests-container");
let activeQuests = [null, null, null];

// --- quest progression & generation ---

// quest tier climbs with player level, the same way crop tiers do, and
// controls both the size of quest targets and the size of their rewards.
function getQuestTier() {
  return Math.min(5, Math.max(1, Math.ceil(playerLevel / 5)));
}

function getUnlockedCrops() {
  return Object.values(seedCatalog).filter(crop => Number.isFinite(crop.unlockLevel) && crop.unlockLevel <= playerLevel);
}

function makeQuestId() {
  return `quest-${Date.now()}-${Math.floor(Math.random() * 100000)}`;
}

// rewards scale with tier: higher tiers roll bigger coin/EXP ranges.
function rollQuestReward(tier) {
  const rewardIsCoins = Math.random() < 0.5;

  if (rewardIsCoins) {
    const minCoins = tier * 10;
    const maxCoins = tier * 20;
    return { type: "coins", amount: minCoins + Math.floor(Math.random() * (maxCoins - minCoins + 1)) };
  }

  const minExp = tier * 5;
  const maxExp = tier * 12;
  return { type: "exp", amount: minExp + Math.floor(Math.random() * (maxExp - minExp + 1)) };
}

function createHarvestQuest(tier) {
  const unlockedCrops = getUnlockedCrops();
  if (unlockedCrops.length === 0) return null;

  const crop = unlockedCrops[Math.floor(Math.random() * unlockedCrops.length)];
  const target = tier + Math.floor(Math.random() * 3) + 2; // e.g. tier 1 -> 3-5

  return {
    id: makeQuestId(),
    type: "harvest",
    cropId: crop.id,
    title: `Harvest Crops`,
    description: `Harvest ${target} ${crop.name}`,
    progress: 0,
    target,
    reward: rollQuestReward(tier),
    tier
  };
}

function createQuestionsQuest(tier) {
  const target = tier * 5 + Math.floor(Math.random() * 6); // e.g. tier 1 -> 5-10

  return {
    id: makeQuestId(),
    type: "questions",
    title: "Kana Practice",
    description: `Answer ${target} questions`,
    progress: 0,
    target,
    reward: rollQuestReward(tier),
    tier
  };
}

function createTimedQuest(tier) {
  const target = Math.min(5, Math.max(1, Math.ceil(tier / 2) + Math.floor(Math.random() * 2))); // 1-3ish sessions

  return {
    id: makeQuestId(),
    type: "timed",
    title: "Timed Practice",
    description: `Finish ${target} timed session${target > 1 ? "s" : ""}`,
    progress: 0,
    target,
    reward: rollQuestReward(tier),
    tier
  };
}

// builds one fresh quest, picking randomly among the three quest families:
// harvesting (reflecting only crops the player currently has unlocked),
// kana practice (regular questions), and timed practice sessions.
// `excludeTypes` lets callers avoid handing back a type that's already
// active elsewhere
function generateQuest(excludeTypes = []) {
  const tier = getQuestTier();
  const questBuilders = {
    harvest: () => createHarvestQuest(tier),
    questions: () => createQuestionsQuest(tier),
    timed: () => createTimedQuest(tier)
  };

  const preferredTypes = Object.keys(questBuilders).filter(type => !excludeTypes.includes(type));
  const typesToTry = preferredTypes.length > 0 ? preferredTypes : Object.keys(questBuilders);

  // Try types in a random order in case the first pick can't produce a quest yet
  // (e.g. a harvest quest with no unlocked crops, which shouldn't normally happen).
  const shuffledTypes = [...typesToTry].sort(() => 0.5 - Math.random());
  for (const type of shuffledTypes) {
    const quest = questBuilders[type]();
    if (quest) return quest;
  }

  // last-resort fallback across every type
  const allTypesShuffled = Object.keys(questBuilders).sort(() => 0.5 - Math.random());
  for (const type of allTypesShuffled) {
    const quest = questBuilders[type]();
    if (quest) return quest;
  }

  return createQuestionsQuest(tier);
}

// --- quest rendering ---

function renderQuestCard(quest) {
  const card = document.createElement("div");
  updateQuestCard(card, quest);
  return card;
}

function updateQuestCard(card, quest) {
  card.className = "quest-card";
  card.dataset.questId = quest.id;

  const isComplete = quest.progress >= quest.target;
  const rewardLabel = quest.reward.type === "coins" ? `${quest.reward.amount}g` : `${quest.reward.amount}xp`;
  const clampedProgress = Math.min(quest.progress, quest.target);

  card.innerHTML = `
    <div class="quest-info">
      <span class="quest-title">${quest.title}</span>
      <span class="quest-description">${quest.description}</span>
      <span class="quest-progress">Progress: ${clampedProgress}/${quest.target}</span>
    </div>
    <div class="quest-action">
      <button type="button" class="quest-check-btn${isComplete ? " completed" : ""}"
        aria-label="${isComplete ? `Claim reward for ${quest.title}` : `${quest.title} in progress`}">
        <span class="quest-check-icon">✓</span>
      </button>
      <span class="quest-reward">Reward: ${rewardLabel}</span>
    </div>
  `;

  card.querySelector(".quest-check-btn").addEventListener("click", () => claimQuest(quest.id));
}

function renderQuests() {
  questsContainer.innerHTML = "";

  const hasAnyQuest = activeQuests.some(Boolean);
  if (!hasAnyQuest) {
    questsContainer.innerHTML = '<p class="quests-empty-message">No quests available right now.</p>';
    return;
  }

  activeQuests.forEach(quest => {
    if (quest) questsContainer.appendChild(renderQuestCard(quest));
  });

  // keep the collapsible panel's max-height in sync if it's currently open.
  if (questContent.classList.contains("is-open")) {
    questContent.style.maxHeight = `${questContent.scrollHeight}px`;
  }
}

// claiming a completed quest pays out its reward, fades the card out,
// then replaces it with a freshly generated quest that fades back in.

// --- quest claiming & progress ---

function claimQuest(questId) {
  const questIndex = activeQuests.findIndex(quest => quest && quest.id === questId);
  if (questIndex === -1) return;

  const quest = activeQuests[questIndex];
  if (quest.progress < quest.target) return;

  if (quest.reward.type === "coins") {
    playerWallet += quest.reward.amount;
    updateHUD();
  } else {
    gainEXP(quest.reward.amount);
  }
  playSfx("quest-complete");

  const cardElement = questsContainer.querySelector(`.quest-card[data-quest-id="${questId}"]`);
  let didReplace = false;
  let didStartFadeOut = false;
  let replacementTimer;
  let shimmerTimer;
  const replaceQuest = (event) => {
    if (didReplace || (event && event.propertyName !== "opacity")) return;
    didReplace = true;
    clearTimeout(replacementTimer);
    cardElement?.removeEventListener("transitionend", replaceQuest);

    const otherActiveTypes = activeQuests
      .filter((otherQuest, otherIndex) => otherIndex !== questIndex && otherQuest)
      .map(otherQuest => otherQuest.type);
    const replacementQuest = generateQuest(otherActiveTypes);
    activeQuests[questIndex] = replacementQuest;

    if (cardElement) {
      updateQuestCard(cardElement, replacementQuest);
      cardElement.classList.add("quest-fade-in");
      if (questContent.classList.contains("is-open")) {
        questContent.style.maxHeight = `${questContent.scrollHeight}px`;
      }
    } else {
      renderQuests();
    }
    saveGameState();
  };

  const startFadeOut = (event) => {
    if (didStartFadeOut || (event && event.animationName !== "quest-claim-shimmer")) return;
    didStartFadeOut = true;
    clearTimeout(shimmerTimer);
    cardElement.removeEventListener("animationend", startFadeOut);
    cardElement.classList.remove("quest-claim-shimmer");
    cardElement.classList.add("quest-fade-out");
    cardElement.addEventListener("transitionend", replaceQuest);
    // fallback in case the transition event doesn't fire.
    replacementTimer = setTimeout(replaceQuest, 450);
  };

  if (cardElement) {
    cardElement.classList.add("quest-claim-shimmer");
    cardElement.addEventListener("animationend", startFadeOut);
    // fallback in case the shimmer animation doesn't fire.
    shimmerTimer = setTimeout(startFadeOut, 750);
  } else {
    replaceQuest();
  }
}

// advances progress on every active quest of a given type that matches an
// optional filter (used so harvest progress only applies to the matching crop).
function updateQuestProgress(type, matcher, amount = 1) {
  let didChange = false;

  activeQuests.forEach(quest => {
    if (!quest || quest.type !== type) return;
    if (matcher && !matcher(quest)) return;
    if (quest.progress >= quest.target) return;

    quest.progress = Math.min(quest.target, quest.progress + amount);
    didChange = true;
  });

  if (didChange) renderQuests();
  if (didChange) saveGameState();
}

function initQuests() {
  activeQuests = [];
  for (let slotIndex = 0; slotIndex < questSlotCount; slotIndex++) {
    const usedTypes = activeQuests.map(quest => quest && quest.type).filter(Boolean);
    activeQuests.push(generateQuest(usedTypes));
  }
  renderQuests();
}

initQuests();

// ============================================================
// SAVE / LOAD & AUTOSAVE
// ============================================================

function saveGameState() {
  const gameState = {
    playerLevel,
    currentEXP,
    expNeededForLevelUp,
    playerWallet,
    playerInventory,
    gardenPlots,
    activeQuests,
    musicVolume: Number(musicSlider.value),
    sfxVolume: Number(sfxSlider.value)
  };
  localStorage.setItem("kanaGardenGameState", JSON.stringify(gameState));
  console.log("Game state saved.");
}

function autosave() {
  setInterval(saveGameState, 30000); 
}

function resetGameState() {
  localStorage.removeItem("kanaGardenGameState");

  playerLevel = 1;
  currentEXP = 0;
  expNeededForLevelUp = 100;
  totalCorrectAnswers = 0;
  playerWallet = 10;
  playerInventory = {
    wheatSeeds: 0,
    harvestedWheat: 0
  };
  gardenPlots = [createGardenPlot(1)];
  gardenPlots[0].plants[0] = {
    cropType: "wheat",
    image: "crops, seeds, signs, items/wheat4.png",
    questionsAnswered: 3,
    currentStage: 3
  };
  initQuests();
  musicSlider.value = "100";
  sfxSlider.value = "100";
  backgroundMusic.volume = 1;
  Object.values(sfxAudioMap).forEach(audio => {
    audio.volume = 1;
  });
  currentQuestion = null;
  currentMode = "free";
  isGamePaused = false;
  nearbyInteraction = null;
  plantingTarget = null;
  if (timedCountdownInterval) {
    clearInterval(timedCountdownInterval);
  }
  timedCountdownInterval = null;
  secondsRemaining = 60;
  timedSessionCorrectCount = 0;

  updateHUD();
  renderGardenPlots();
  renderInventory();
  renderQuests();
  saveGameState();
}

function loadGameState() {
  const savedState = localStorage.getItem("kanaGardenGameState");
  if (savedState) {
    try {
      const gameState = JSON.parse(savedState);
      playerLevel = gameState.playerLevel || 1;
      currentEXP = gameState.currentEXP || 0;
      expNeededForLevelUp = gameState.expNeededForLevelUp || 10;
      playerWallet = gameState.playerWallet || 10;
      playerInventory = gameState.playerInventory || {};
      gardenPlots = gameState.gardenPlots || [createGardenPlot(1)];
      if (Array.isArray(gameState.activeQuests) && gameState.activeQuests.length === questSlotCount) {
        activeQuests = gameState.activeQuests;
      }
      if (Number.isFinite(gameState.musicVolume)) {
        musicSlider.value = Math.max(0, Math.min(100, gameState.musicVolume));
        backgroundMusic.volume = Number(musicSlider.value) / 100;
      }
      if (Number.isFinite(gameState.sfxVolume)) {
        sfxSlider.value = Math.max(0, Math.min(100, gameState.sfxVolume));
        const sfxVolume = Number(sfxSlider.value) / 100;
        Object.values(sfxAudioMap).forEach(audio => {
          audio.volume = sfxVolume;
        });
      }
      updateHUD();
      renderGardenPlots();
      renderInventory();
      renderQuests();
      console.log("Game state loaded.");
    } catch (error) {
      console.error("Failed to load game state:", error);
    }
  }
}

window.addEventListener("beforeunload", () => {
  if (gameStarted) saveGameState();
});
window.addEventListener("load", initializeTitleScreen);