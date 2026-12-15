import {
  advanceRound,
  createGameState,
  parseGuessInput,
  resolveRound,
  startRound,
} from "./game.js";
import { createScenario } from "./scenarios.js";
import {
  colorizeGroups,
  drawGroupRegressionLines,
  drawRegressionLine,
  markOutlier,
  renderPlot,
  updatePlotLabels,
} from "./plot.js";
import { CHARACTER_NAMES, createCharacterSprite } from "./characters.js";
import { createRng } from "./rng.js";
import { createIcon, preloadIcons, setIconLabel } from "./icons.js";
import { createResultScale } from "./resultscale.js";
import { pearson } from "./stats.js";
import {
  APP_TITLE,
  explanationFor,
  formatNumber,
  getLanguage,
  loadLanguage,
  saveLanguage,
  TEXTS,
  setLanguage,
} from "./texts.js";
import { highscoreKey, parseVariant } from "./variant.js";

const variant = parseVariant(window.location.search);
if (variant.language) setLanguage(variant.language);
else loadLanguage();
const HIGH_SCORE_KEY = highscoreKey(variant.categories);
const root = document.querySelector("#app");
if (!root) {
  throw new Error("The game container #app is missing.");
}

const elements = {
  startScreen: document.querySelector("#start-screen"),
  gameScreen: document.querySelector("#game-screen"),
  gameOverScreen: document.querySelector("#game-over"),
  menuCharacters: document.querySelector("#menu-characters"),
  menuStatus: document.querySelector("#menu-status"),
  endCharacters: document.querySelector("#end-characters"),
  startHighscore: document.querySelector("#start-highscore-value"),
  startStorageNotice: document.querySelector("#start-storage-notice"),
  startButton: document.querySelector("#start-button"),
  rulesButton: document.querySelector("#rules-button"),
  menuButton: document.querySelector("#menu-button"),
  menuConfirmation: document.querySelector("#menu-confirmation"),
  menuConfirmYes: document.querySelector("#menu-confirm-yes"),
  menuConfirmNo: document.querySelector("#menu-confirm-no"),
  rulesCard: document.querySelector("#rules-card"),
  prompt: document.querySelector("#round-prompt"),
  promptBoard: document.querySelector("#prompt-board"),
  promptTitle: document.querySelector("#round-prompt-title"),
  promptCaption: document.querySelector("#round-prompt-caption"),
  roundCharacter: document.querySelector("#round-character"),
  lives: document.querySelector("#lives-value"),
  coins: document.querySelector("#coins-value"),
  roundCount: document.querySelector("#round-count"),
  averageErrorDisplay: document.querySelector("#average-error-display"),
  storageNotice: document.querySelector("#storage-notice"),
  plot: document.querySelector("#plot"),
  form: document.querySelector("#guess-form"),
  slider: document.querySelector("#guess-slider"),
  scaleMin: document.querySelector(".guess-scale-min b"),
  scaleMid: document.querySelector(".guess-scale-mid b"),
  scaleMax: document.querySelector(".guess-scale-max b"),
  input: document.querySelector("#guess-input"),
  inputError: document.querySelector("#input-error"),
  resolution: document.querySelector("#resolution"),
  resolutionTitle: document.querySelector("#resolution-title"),
  resolutionRound: document.querySelector("#resolution-round"),
  coefficients: document.querySelector("#coefficients"),
  resultScale: document.querySelector("#result-scale"),
  guessResult: document.querySelector("#guess-result"),
  roundReward: document.querySelector("#round-reward"),
  explanation: document.querySelector("#scenario-explanation"),
  regression: document.querySelector("#regression-slope"),
  groupResults: document.querySelector("#group-results"),
  continueButton: document.querySelector("#continue-button"),
  gameOverRounds: document.querySelector("#game-over-rounds"),
  gameOverError: document.querySelector("#game-over-error"),
  gameOverCoins: document.querySelector("#game-over-coins"),
  gameOverMessage: document.querySelector("#game-over-message"),
  pearsonCategoryStat: document.querySelector("#pearson-category-stat"),
  pearsonCategoryValue: document.querySelector("#pearson-category-value"),
  spearmanCategoryStat: document.querySelector("#spearman-category-stat"),
  spearmanCategoryValue: document.querySelector("#spearman-category-value"),
  slopeCategoryStat: document.querySelector("#slope-category-stat"),
  slopeCategoryValue: document.querySelector("#slope-category-value"),
  highscore: document.querySelector("#highscore-value"),
  reviewRoundsButton: document.querySelector("#review-rounds-button"),
  roundReview: document.querySelector("#round-review"),
  roundReviewTitle: document.querySelector("#round-review-title"),
  closeRoundReviewButton: document.querySelector("#close-round-review-button"),
  roundReviewList: document.querySelector("#round-review-list"),
  newGameButton: document.querySelector("#new-game-button"),
  mainMenuButton: document.querySelector("#main-menu-button"),
  subtitle: document.querySelector("#subtitle"),
  variantHint: document.querySelector("#variant-hint"),
  rulesCategories: document.querySelector("#rules-categories"),
  languageMenu: document.querySelector("#language-button-menu"),
  languageHud: document.querySelector("#language-button-hud"),
};

function updateGuessScale() {
  const min = Number(elements.slider.min);
  const max = Number(elements.slider.max);
  const mid = (min + max) / 2;
  const label = (value) => `${value > 0 ? "+" : ""}${value}`;
  elements.scaleMin.textContent = label(min).replace("-", "−");
  elements.scaleMid.textContent = label(mid).replace("-", "−");
  elements.scaleMax.textContent = label(max).replace("-", "−");
}

function guessLimit() {
  return state?.scenario?.coefficient === "slope" ? 2 : 1;
}

function promptTexts(coefficient) {
  if (coefficient === "pearson") return [TEXTS.pearsonPrompt, TEXTS.promptCaption, "linie"];
  if (coefficient === "spearman") return [TEXTS.spearmanPrompt, TEXTS.promptCaption, "treppe"];
  return [TEXTS.slopePrompt, TEXTS.slopePromptCaption, "steigung"];
}

function updateLanguageButton(button) {
  const active = getLanguage();
  const image = document.createElement("img");
  image.src = new URL(`../assets/icons/language-${active}.png`, import.meta.url).href;
  image.alt = TEXTS.switchLanguage;
  button.replaceChildren(image);
  button.setAttribute("aria-label", TEXTS.switchLanguage);
  button.title = TEXTS.switchLanguage;
}

const CATEGORY_NAMES = {
  pearson: () => TEXTS.pearson,
  spearman: () => TEXTS.spearman,
  slope: () => TEXTS.regressionSlope,
};

function activeCategoryLabels() {
  return variant.categories.map((category) => CATEGORY_NAMES[category]());
}

function updateCharacterLabels() {
  for (const sprite of [...menuCharacters.values(), roundCharacter].filter(Boolean)) {
    sprite.image.alt = `${TEXTS.characterNames[sprite.element.dataset.character]} – ${
      TEXTS.poseNames[sprite.pose]
    }`;
  }
  elements.endCharacters.querySelectorAll("[data-character]").forEach((element) => {
    const character = element.dataset.character;
    const image = element.querySelector("img");
    const pose = image?.dataset.pose ?? "ruhe";
    if (image) image.alt = `${TEXTS.characterNames[character]} – ${TEXTS.poseNames[pose]}`;
  });
  elements.menuCharacters.setAttribute("aria-label", TEXTS.figuresLabel);
  elements.endCharacters.setAttribute("aria-label", TEXTS.figuresLabel);
}

function applyTexts() {
  document.documentElement.lang = getLanguage();
  document.title = APP_TITLE;
  updateGuessScale();
  elements.subtitle.textContent = TEXTS.subtitle;
  const categoryLabels = activeCategoryLabels();
  elements.variantHint.textContent = TEXTS.variantHint(categoryLabels);
  elements.variantHint.hidden = variant.categories.length === 3;
  document.querySelector("#app-title").textContent = APP_TITLE;
  document.querySelector("#start-highscore-label").textContent = TEXTS.highscore;
  elements.startButton.textContent = TEXTS.startGame;
  elements.rulesButton.textContent = TEXTS.gameRules;
  document.querySelector("#rules-title").textContent = TEXTS.rulesTitle;
  elements.rulesCategories.textContent = TEXTS.activeCategories(categoryLabels);
  document.querySelector("#rules-start").textContent = TEXTS.rulesStart;
  document.querySelector("#rules-perfect").textContent = TEXTS.rulesPerfect;
  document.querySelector("#rules-close").textContent = TEXTS.rulesClose;
  document.querySelector("#rules-miss").textContent = TEXTS.rulesMiss;
  document.querySelector("#lives-label").textContent = TEXTS.lives;
  document.querySelector("#coins-label").textContent = TEXTS.coins;
  document.querySelector("#round-label").textContent = TEXTS.round;
  document.querySelector("#average-error-label").textContent = TEXTS.averageError;
  document.querySelector("#average-error-value").setAttribute("aria-label", TEXTS.averageErrorAccessible);
  document.querySelector("#guess-label").textContent = TEXTS.guessLabel;
  document.querySelector("#guess-input").setAttribute("aria-label", TEXTS.numberInputLabel);
  document.querySelector("#submit-guess").textContent = TEXTS.submitGuess;
  setIconLabel(elements.menuButton, "burg", TEXTS.menu);
  document.querySelector("#menu-confirmation-text").textContent = TEXTS.abandonPrompt;
  elements.menuConfirmYes.textContent = TEXTS.yes;
  elements.menuConfirmNo.textContent = TEXTS.no;
  elements.resolutionTitle.textContent = TEXTS.resolutionTitle;
  document.querySelector("#game-over-title").textContent = TEXTS.gameOverTitle;
  document.querySelector("#game-over-rounds-label").textContent = TEXTS.gameOverRounds;
  document.querySelector("#game-over-error-label").textContent = TEXTS.gameOverCorrect;
  document.querySelector("#game-over-coins-label").textContent = TEXTS.gameOverCoins;
  document.querySelector("#category-stats-title").textContent = TEXTS.categoryStatsTitle;
  document.querySelector("#pearson-category-label").textContent = TEXTS.pearson;
  document.querySelector("#spearman-category-label").textContent = TEXTS.spearman;
  document.querySelector("#slope-category-label").textContent = TEXTS.regressionSlope;
  document.querySelector("#highscore-label").textContent = TEXTS.highscore;
  elements.reviewRoundsButton.textContent = TEXTS.reviewRounds;
  elements.roundReviewTitle.textContent = TEXTS.roundReviewTitle;
  elements.closeRoundReviewButton.textContent = TEXTS.closeReview;
  elements.newGameButton.textContent = TEXTS.newGame;
  setIconLabel(elements.mainMenuButton, "burg", TEXTS.mainMenu);
  setIconLabel(elements.continueButton, "pfeil", TEXTS.continue);
  updateLanguageButton(elements.languageMenu);
  updateLanguageButton(elements.languageHud);
  for (const [character, sprite] of menuCharacters) {
    sprite.element.parentElement.querySelector(".menu-character-name").textContent = TEXTS.characterNames[character];
    sprite.element.setAttribute("aria-label", TEXTS.characterNames[character]);
  }
  updateCharacterLabels();
  const currentInput = parseGuessInput(elements.input.value);
  if (Number.isFinite(currentInput)
    && currentInput >= -guessLimit() && currentInput <= guessLimit()) {
    elements.input.value = formatNumber(currentInput);
  }
  if (state.phase === "guess" && state.scenario) {
    const [prompt, caption] = promptTexts(state.scenario.coefficient);
    elements.promptTitle.querySelector("span:last-child").textContent = prompt;
    elements.promptTitle.setAttribute("aria-label", prompt);
    elements.promptCaption.textContent = caption;
  } else if (state.phase === "resolution" && state.result) {
    renderResolution(state.result.estimate, state.lives, state.coins, false);
  } else if (state.phase === "gameover") {
    elements.gameOverMessage.textContent = highscoreBeatenThisGame
      ? TEXTS.newHighscore : TEXTS.highscoreUnchanged;
    renderRoundReview();
    renderCategoryStats();
    elements.gameOverRounds.textContent = String(state.completedRounds);
    elements.gameOverError.textContent = `${countCorrectRounds(state.roundHistory)}/${state.completedRounds}`;
  }
  updateStatus();
}

document.querySelectorAll("[data-icon]").forEach((element) => {
  element.replaceChildren(createIcon(element.dataset.icon));
});
preloadIcons().catch((error) => {
  elements.menuStatus.textContent = error.message;
});

const menuCharacters = new Map();
const MENU_CHARACTER_ORDER = ["pearson", "regression", "spearman"];
for (const character of MENU_CHARACTER_ORDER) {
  const item = document.createElement("div");
  item.className = "menu-character";
  item.setAttribute("aria-label", TEXTS.characterNames[character]);
  const sprite = createCharacterSprite(character, {
    scale: window.innerWidth >= 900 ? 3 : 2,
    // Spear-Man steht ganz rechts und blickt gespiegelt zur Mitte (SPEC Abschnitt 10, „Hauptmenü“).
    className: character === "spearman" ? "mirrored" : "",
  });
  const label = document.createElement("span");
  label.className = "menu-character-name";
  label.textContent = TEXTS.characterNames[character];
  item.append(sprite.element, label);
  elements.menuCharacters.append(item);
  menuCharacters.set(character, sprite);
}

window.addEventListener("resize", () => {
  const scale = window.innerWidth >= 900 ? 3 : 2;
  Promise.all([...menuCharacters.values()].map((sprite) => sprite.setScale(scale)))
    .catch((error) => {
      elements.menuStatus.textContent = TEXTS.charactersLoadError(error.message);
    });
});

let roundCharacter;
let highscoreBeatenThisGame = false;
let heartAnimationTimer;
let coinAnimationTimer;
let coinAnimationGeneration = 0;
const menuButtons = [
  document.querySelector("#start-button"),
  document.querySelector("#rules-button"),
];
menuButtons.forEach((button) => {
  button.disabled = true;
});
elements.menuStatus.textContent = TEXTS.charactersLoading;
Promise.all([...menuCharacters.values()].map((sprite) => sprite.ready))
  .then(() => {
    elements.menuStatus.textContent = "";
    menuButtons.forEach((button) => {
      button.disabled = false;
    });
    greetMenu();
  })
  .catch((error) => {
    elements.menuStatus.textContent = TEXTS.charactersLoadError(error.message);
  });

// Einzelne Posen werden im Hauptmenü ersetzt (SPEC Abschnitt 10, „Hauptmenü“):
// Spear-Mans Lanzenstoß wirkt wie ein Angriff, der Stab der Magierin würde in Spear-Man hineinragen,
// Pear-Sons Winken-Bild ist fehlerhaft (Birne schwebt), er denkt stattdessen nach.
const MENU_POSE_OVERRIDES = {
  winken: { pearson: "nachdenken" },
};
const MENU_HOVER_POSES = {
  start: { pearson: "erklaeren", spearman: "winken", regression: "ueberrascht" },
  rules: { pearson: "nachdenken", spearman: "nachdenken", regression: "nachdenken" },
};

function setMenuCharacters(pose, selected = CHARACTER_NAMES) {
  for (const character of selected) {
    const actualPose = MENU_POSE_OVERRIDES[pose]?.[character] ?? pose;
    void menuCharacters.get(character).setPose(actualPose);
  }
}

const GREETING_DURATION = 1000;
const THINKING_DELAY = 4000;
let greetingTimer;
let thinkingTimer;

// Hauptmenü: beim Öffnen einmal kurz winken, danach Ruhe bzw. Zeigen (SPEC Abschnitt 10).
function greetMenu() {
  window.clearTimeout(greetingTimer);
  setMenuCharacters("winken");
  greetingTimer = window.setTimeout(() => {
    greetingTimer = undefined;
    if (!elements.startScreen.hidden) syncMenuCharacters();
  }, GREETING_DURATION);
}

// Schätzphase: nach 4 s ohne Eingabe nachdenken, bei der nächsten Eingabe zurück zur Ruhe.
function cancelThinking() {
  window.clearTimeout(thinkingTimer);
  thinkingTimer = undefined;
}

function scheduleThinking() {
  cancelThinking();
  thinkingTimer = window.setTimeout(() => {
    thinkingTimer = undefined;
    if (state.phase === "guess" && roundCharacter && !elements.form.hidden) {
      void roundCharacter.setPose("nachdenken");
    }
  }, THINKING_DELAY);
}

function registerGuessActivity() {
  if (state.phase !== "guess" || !roundCharacter) return;
  if (roundCharacter.pose === "nachdenken") void roundCharacter.setPose("ruhe");
  scheduleThinking();
}

function syncMenuCharacters() {
  if (greetingTimer) return;
  const attendedButton = menuButtons.find((button) => (
    button === document.activeElement || button.matches(":hover")
  ));
  if (!attendedButton) {
    setMenuCharacters("ruhe");
    return;
  }
  const buttonPoses = MENU_HOVER_POSES[attendedButton.id === "start-button" ? "start" : "rules"];
  for (const character of CHARACTER_NAMES) {
    void menuCharacters.get(character).setPose(buttonPoses[character]);
  }
}

function playMenuAction(selectedCharacters, action) {
  if (menuButtons.some((button) => button.disabled)) return;
  menuButtons.forEach((button) => {
    button.disabled = true;
  });
  window.clearTimeout(greetingTimer);
  greetingTimer = undefined;
  const animations = selectedCharacters.map((character) => (
    menuCharacters.get(character).setPose("jubel")
  ));
  Promise.all(animations)
    .then(() => new Promise((resolve) => {
      const delay = window.matchMedia("(prefers-reduced-motion: reduce)").matches ? 0 : 600;
      window.setTimeout(resolve, delay);
    }))
    .then(() => {
      menuButtons.forEach((button) => {
        button.disabled = false;
      });
      action();
      if (!elements.startScreen.hidden) syncMenuCharacters();
    });
}

function showStorageNotice(message) {
  elements.startStorageNotice.textContent = message;
  elements.storageNotice.textContent = message;
}

function readHighscore() {
  try {
    const stored = localStorage.getItem(HIGH_SCORE_KEY);
    if (stored === null) return 0;
    const value = Number(stored);
    if (Number.isSafeInteger(value) && value >= 0) return value;
    showStorageNotice(TEXTS.invalidHighscore);
  } catch (error) {
    showStorageNotice(TEXTS.highscoreLoadError(error.message));
  }
  return 0;
}

let highscore = readHighscore();
elements.startHighscore.textContent = String(highscore);
let state = createGameState(highscore);
applyTexts();

function saveHighscore(value) {
  if (value <= highscore) return;
  highscore = value;
  highscoreBeatenThisGame = true;
  try {
    localStorage.setItem(HIGH_SCORE_KEY, String(highscore));
  } catch (error) {
    showStorageNotice(TEXTS.highscoreSaveError(error.message));
  }
  elements.startHighscore.textContent = String(highscore);
}

function renderHearts(previousLives = state.lives) {
  if (heartAnimationTimer) {
    window.clearTimeout(heartAnimationTimer);
    heartAnimationTimer = undefined;
  }
  const lostLife = state.lives < previousLives;
  const gainedLife = state.lives > previousLives;
  const animatedSlot = lostLife ? state.lives : previousLives;
  const slots = document.createElement("span");
  slots.className = "lives-slots";
  for (let index = 0; index < 3; index += 1) {
    const icon = document.createElement("span");
    icon.className = "icon heart-slot";
    const broken = lostLife && index === animatedSlot;
    const filling = gainedLife && index === animatedSlot;
    icon.append(createIcon(
      broken ? "herz-gebrochen" : index < state.lives ? "herz-voll" : "herz-leer",
    ));
    if (broken) icon.classList.add("is-breaking");
    if (filling) icon.classList.add("is-filling");
    slots.append(icon);
  }
  elements.lives.replaceChildren(slots);
  elements.lives.setAttribute("aria-label", `${TEXTS.lives}: ${state.lives} von 3`);
  if (lostLife) {
    const round = state.round;
    const lives = state.lives;
    heartAnimationTimer = window.setTimeout(() => {
      if (state.round !== round || state.lives !== lives) return;
      renderHearts();
    }, 540);
  }
}

function updateCoinDisplay(previousCoins = state.coins) {
  if (coinAnimationTimer) {
    window.clearInterval(coinAnimationTimer);
    coinAnimationTimer = undefined;
  }
  coinAnimationGeneration += 1;
  const generation = coinAnimationGeneration;
  const display = document.createElement("span");
  elements.coins.replaceChildren(display);
  const icon = document.createElement("span");
  icon.className = "icon status-icon";
  icon.append(createIcon("muenze"));
  elements.coins.prepend(icon);
  elements.coins.setAttribute("aria-label", `${TEXTS.coins}: ${state.coins}`);

  if (previousCoins >= state.coins || window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
    display.textContent = String(state.coins);
    return;
  }

  let visibleCoins = previousCoins;
  display.textContent = String(visibleCoins);
  coinAnimationTimer = window.setInterval(() => {
    if (generation !== coinAnimationGeneration) {
      window.clearInterval(coinAnimationTimer);
      return;
    }
    visibleCoins = Math.min(state.coins, visibleCoins + 1);
    display.textContent = String(visibleCoins);
    if (visibleCoins === state.coins) {
      window.clearInterval(coinAnimationTimer);
      coinAnimationTimer = undefined;
    }
  }, 70);
}

function resetRoundReview() {
  elements.roundReview.hidden = true;
  elements.reviewRoundsButton.hidden = false;
}

function countCorrectRounds(entries) {
  return entries.filter((entry) => {
    const tolerance = entry.result.coefficient === "slope" ? 0.10 : 0.05;
    return entry.result.error <= tolerance;
  }).length;
}

function renderCategoryStats() {
  const entries = {
    pearson: state.roundHistory.filter((entry) => entry.result.coefficient === "pearson"),
    spearman: state.roundHistory.filter((entry) => entry.result.coefficient === "spearman"),
    slope: state.roundHistory.filter((entry) => entry.result.coefficient === "slope"),
  };

  const categoryStatElements = {
    pearson: [elements.pearsonCategoryStat, elements.pearsonCategoryValue],
    spearman: [elements.spearmanCategoryStat, elements.spearmanCategoryValue],
    slope: [elements.slopeCategoryStat, elements.slopeCategoryValue],
  };

  for (const [category, [container, valueElement]] of Object.entries(categoryStatElements)) {
    container.hidden = !variant.categories.includes(category);
    const roundEntries = entries[category];
    if (roundEntries.length === 0) {
      valueElement.textContent = TEXTS.categoryNoRounds;
      continue;
    }
    const tolerance = category === "slope" ? 0.10 : 0.05;
    const correctRounds = roundEntries.filter(
      (entry) => entry.result.error <= tolerance,
    ).length;
    valueElement.textContent = TEXTS.categoryCorrectRounds(
      correctRounds,
      roundEntries.length,
    );
  }
}

function renderRoundReview() {
  elements.roundReviewList.replaceChildren();
  for (const entry of state.roundHistory) {
    const item = document.createElement("li");
    item.classList.toggle("lost-life", entry.result.livesChange < 0);
    const summary = document.createElement("strong");
    const fullSummary = TEXTS.roundReviewItem(
      entry.round,
      CATEGORY_NAMES[entry.result.coefficient](),
      formatNumber(entry.result.estimate),
      formatNumber(entry.result.actual),
      formatNumber(entry.result.error),
    );
    const separatorIndex = fullSummary.indexOf(" · ");
    const roundLabel = document.createElement("span");
    roundLabel.className = entry.result.livesChange < 0 ? "lost-life-round" : "";
    roundLabel.textContent = separatorIndex >= 0
      ? fullSummary.slice(0, separatorIndex)
      : fullSummary;
    summary.append(roundLabel);
    if (separatorIndex >= 0) {
      summary.append(document.createTextNode(fullSummary.slice(separatorIndex)));
    }
    const outcome = document.createElement("span");
    const coins = entry.result.coinsChange;
    outcome.textContent = coins > 0
      ? `+${coins} ${TEXTS.coins}`
      : entry.result.livesChange < 0
        ? `−1 ${TEXTS.life}`
        : TEXTS.noChange;
    const details = document.createElement("div");
    details.className = "round-review-details";
    const plotContainer = document.createElement("div");
    plotContainer.className = "round-review-plot";
    details.append(plotContainer);
    const svg = renderPlot(plotContainer, entry.scenario.points, {
      random: createRng(entry.scenario.seed).random,
    });
    drawRegressionLine(svg, entry.scenario.points, {
      color: entry.result.coefficient === "slope" ? "var(--regression)" : "#416b38",
      strokeWidth: 2,
    });

    item.append(summary, outcome, details);
    elements.roundReviewList.append(item);
  }
}

function updateStatus({ previousLives = state.lives, previousCoins = state.coins } = {}) {
  renderHearts(previousLives);
  updateCoinDisplay(previousCoins);
  elements.roundCount.textContent = String(state.round);
  elements.averageErrorDisplay.textContent = state.completedRounds
    ? formatNumber(state.totalError / state.completedRounds)
    : "–";
}

function beginRound() {
  const seed = Math.floor(Math.random() * 4294967296);
  const scenario = createScenario(
    seed, state.round + 1, state.normalRounds + 1, variant.categories,
  );
  elements.startScreen.hidden = true;
  elements.gameOverScreen.hidden = true;
  elements.gameScreen.hidden = false;
  elements.menuConfirmation.hidden = true;
  state = startRound(state, scenario);
  updateStatus();
  const [prompt, caption, icon] = promptTexts(scenario.coefficient);
  setIconLabel(elements.promptTitle, icon, prompt);
  elements.promptCaption.textContent = caption;
  elements.promptBoard.classList.toggle("coefficient-pearson", scenario.coefficient === "pearson");
  elements.promptBoard.classList.toggle("coefficient-spearman", scenario.coefficient === "spearman");
  elements.promptBoard.classList.toggle("coefficient-slope", scenario.coefficient === "slope");
  elements.promptBoard.style.removeProperty("padding-left");
  elements.slider.style.setProperty(
    "--coefficient-color",
    scenario.coefficient === "pearson" ? "var(--pearson)"
      : scenario.coefficient === "spearman" ? "var(--spearman)" : "var(--regression)",
  );
  elements.slider.min = String(-guessLimit());
  elements.slider.max = String(guessLimit());
  updateGuessScale();
  roundCharacter = createCharacterSprite(
    scenario.coefficient === "slope" ? "regression" : scenario.coefficient,
    {
    pose: "ruhe",
    scale: 2,
    className: "round-character-sprite",
    },
  );
  elements.roundCharacter.replaceChildren(roundCharacter.element);
  elements.prompt.hidden = false;
  elements.form.hidden = false;
  elements.resolution.hidden = true;
  elements.inputError.textContent = "";
  elements.input.value = formatNumber(0);
  elements.slider.value = "0";
  renderPlot(elements.plot, scenario.points, { random: createRng(scenario.seed).random });
  setIconLabel(elements.continueButton, "pfeil", TEXTS.continue);
  if (window.matchMedia("(pointer: fine)").matches) {
    elements.input.focus();
    elements.input.select();
  }
  scheduleThinking();
}

function appendCoefficient(label, value, highlighted, coefficient) {
  const item = document.createElement("div");
  item.className = `coefficient coefficient-${coefficient}${highlighted ? " coefficient-highlighted" : ""}`;
  const term = document.createElement("span");
  term.className = "coefficient-term";
  const icon = coefficient === "pearson" ? "linie" : coefficient === "spearman" ? "treppe" : "steigung";
  term.append(createIcon(icon), document.createTextNode(label));
  const number = document.createElement("strong");
  number.textContent = formatNumber(value);
  item.append(term, number);
  elements.coefficients.append(item);
  return item;
}

function appendReward(icon, message) {
  const item = document.createElement("span");
  item.className = "reward-item";
  const iconElement = document.createElement("span");
  iconElement.className = "icon";
  iconElement.append(createIcon(icon));
  const text = document.createElement("span");
  text.textContent = message;
  item.append(iconElement, text);
  elements.roundReward.append(item);
}

function renderResolution(estimate, previousLives, previousCoins, animate = true) {
  const { scenario, result } = state;
  const svg = elements.plot.querySelector("svg");
  elements.coefficients.replaceChildren();
  elements.coefficients.classList.toggle("single-coefficient", result.coefficient === "slope");
  if (result.coefficient === "slope") {
    const slopeCoefficient = appendCoefficient(
      TEXTS.regressionSlope, result.metrics.regression.b, true, "slope",
    );
    const pearsonComparison = document.createElement("small");
    pearsonComparison.className = "coefficient-comparison";
    pearsonComparison.textContent = `Pearson r = ${formatNumber(result.metrics.pearson)}`;
    slopeCoefficient.append(pearsonComparison);
  } else {
    if (variant.categories.includes("pearson")) {
      appendCoefficient(TEXTS.pearson, result.metrics.pearson, result.coefficient === "pearson", "pearson");
    }
    if (variant.categories.includes("spearman")) {
      appendCoefficient(TEXTS.spearman, result.metrics.spearman, result.coefficient === "spearman", "spearman");
    }
  }
  elements.resultScale.replaceChildren(createResultScale({
    estimate,
    pearson: result.coefficient === "slope" || variant.categories.includes("pearson")
      ? result.metrics.pearson : undefined,
    spearman: result.coefficient === "slope" ? undefined : result.metrics.spearman,
    slope: result.coefficient === "slope" ? result.metrics.regression.b : undefined,
    asked: result.coefficient,
    min: result.coefficient === "slope" ? -2 : -1,
    max: result.coefficient === "slope" ? 2 : 1,
    tolerance: result.coefficient === "slope" ? { wide: 0.2, narrow: 0.1 } : undefined,
    labels: {
      estimate: TEXTS.scaleEstimate,
      pearson: TEXTS.scalePearson,
      spearman: TEXTS.scaleSpearman,
      slope: TEXTS.scaleSlope,
      ariaLabel: TEXTS.scaleAria(
        formatNumber(estimate),
        formatNumber(result.metrics.pearson),
        formatNumber(result.metrics.spearman),
        formatNumber(result.metrics.regression.b),
        result.coefficient === "slope" ? 2 : 1,
        variant.categories,
      ),
    },
    activeCategories: variant.categories,
  }));
  elements.guessResult.textContent = TEXTS.guessResult(
    formatNumber(estimate),
    formatNumber(result.error),
  );
  elements.roundReward.replaceChildren();
  if (result.coinsChange > 0) {
    appendReward("muenze", `+${result.coinsChange} ${TEXTS.coins}`);
  }
  if (result.livesChange > 0) {
    appendReward("herz-voll", `+1 ${TEXTS.life}`);
  } else if (result.livesChange < 0) {
    appendReward("herz-gebrochen", `−1 ${TEXTS.life}`);
  }
  if (result.coinsChange === 0 && result.livesChange === 0) {
    const unchanged = document.createElement("span");
    unchanged.textContent = TEXTS.noChange;
    elements.roundReward.append(unchanged);
  }

  const outcome = result.error <= (result.coefficient === "slope" ? 0.10 : 0.05)
    ? "perfect" : result.error <= (result.coefficient === "slope" ? 0.20 : 0.10) ? "good" : "miss";
  elements.resolution.dataset.outcome = outcome;
  const outcomeText = outcome === "perfect"
    ? TEXTS.perfectHit
    : outcome === "good" ? TEXTS.goodHit : TEXTS.missed;
  if (["normal", "steigung"].includes(scenario.type)) {
    elements.resolutionTitle.textContent = outcomeText;
  } else {
    const hint = createIcon("hinweis", { className: "special-case-icon", label: TEXTS.specialCase });
    hint.title = TEXTS.specialCase;
    const text = document.createElement("span");
    text.textContent = outcomeText;
    elements.resolutionTitle.replaceChildren(hint, text);
  }
  elements.resolutionRound.textContent = TEXTS.roundResolved(state.round);

  const explanation = explanationFor(scenario, result.metrics);
  if (explanation) {
    setIconLabel(elements.explanation, "gluehbirne", explanation);
  } else {
    elements.explanation.replaceChildren();
  }
  elements.explanation.hidden = !explanation;
  elements.regression.hidden = result.coefficient === "slope";
  elements.regression.textContent = `${TEXTS.regressionSlope}: ${formatNumber(result.metrics.regression.b)}`;
  elements.regression.classList.toggle("slope-highlighted", result.coefficient === "slope");
  elements.groupResults.replaceChildren();

  if (scenario.type === "simpson") {
    colorizeGroups(svg);
    const lines = drawGroupRegressionLines(svg, scenario.points, scenario.groups);
    scenario.groups.forEach((group, index) => {
      const points = scenario.points.filter((point) => point.group === group);
      const correlation = pearson(
        points.map((point) => point.x),
        points.map((point) => point.y),
      );
      const row = document.createElement("p");
      row.textContent = TEXTS.groupCorrelation(
        index + 1,
        formatNumber(correlation),
        formatNumber(lines[index].b),
      );
      elements.groupResults.append(row);
    });
    drawRegressionLine(svg, scenario.points, {
      color: "#3F3F46",
      className: "regression-line overall-regression-line",
      strokeWidth: 4.5,
      strokeDasharray: "10 7",
    });
  } else {
    drawRegressionLine(svg, scenario.points, {
      color: result.coefficient === "slope" ? "var(--regression)" : "#416b38",
    });
  }
  if (scenario.type === "ausreisser") {
    markOutlier(svg, scenario.outlierIndex);
  }

  elements.form.hidden = true;
  elements.resolution.hidden = false;
  if (animate) {
    const reactingCharacter = roundCharacter;
    const spearmanPointing = result.coefficient === "spearman";
    if (spearmanPointing) {
      elements.promptBoard.style.paddingLeft = "5rem";
    }
    reactingCharacter.setPose("zeigen").then(() => {
      const delay = window.matchMedia("(prefers-reduced-motion: reduce)").matches ? 0 : 500;
      window.setTimeout(() => {
        reactingCharacter.setPose(result.error <= 0.10 ? "jubel" : "enttaeuscht")
          .then(() => {
            elements.promptBoard.style.removeProperty("padding-left");
          });
      }, delay);
    });
  }
  setIconLabel(elements.continueButton, "pfeil", state.lives === 0 ? TEXTS.finish : TEXTS.continue);
  updateStatus({ previousLives, previousCoins });
  elements.continueButton.focus({ preventScroll: true });
}

elements.slider.addEventListener("input", () => {
  elements.input.value = formatNumber(Number(elements.slider.value));
  elements.inputError.textContent = "";
  elements.input.removeAttribute("aria-invalid");
});

elements.input.addEventListener("input", () => {
  const value = parseGuessInput(elements.input.value);
  if (!Number.isFinite(value) || value < -guessLimit() || value > guessLimit()) return;
  const steppedValue = Math.round(value * 100) / 100;
  elements.slider.value = String(steppedValue);
  elements.inputError.textContent = "";
  elements.input.removeAttribute("aria-invalid");
});

elements.input.addEventListener("change", () => {
  const value = parseGuessInput(elements.input.value);
  if (!Number.isFinite(value) || value < -guessLimit() || value > guessLimit()) return;
  const steppedValue = Math.round(value * 100) / 100;
  elements.input.value = formatNumber(steppedValue);
  elements.slider.value = String(steppedValue);
});

elements.input.addEventListener("keydown", (event) => {
  if (event.key === "Enter") {
    event.preventDefault();
    elements.form.requestSubmit();
  }
});

function adjustGuessWithArrowKey(event) {
  if (!["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"].includes(event.key)) return;
  event.preventDefault();
  const parsed = parseGuessInput(elements.input.value);
  const current = Number.isFinite(parsed) ? parsed : Number(elements.slider.value);
  const step = event.shiftKey ? 0.1 : 0.01;
  const direction = event.key === "ArrowUp" || event.key === "ArrowRight" ? 1 : -1;
  const next = Math.max(-guessLimit(), Math.min(guessLimit(), Math.round((current + direction * step) * 100) / 100));
  elements.input.value = formatNumber(next);
  elements.slider.value = String(next);
  elements.inputError.textContent = "";
  elements.input.removeAttribute("aria-invalid");
}

elements.input.addEventListener("keydown", adjustGuessWithArrowKey);
elements.slider.addEventListener("keydown", adjustGuessWithArrowKey);

function switchLanguage() {
  const focusedId = document.activeElement?.id;
  saveLanguage(getLanguage() === "de" ? "en" : "de");
  applyTexts();
  const plotSvg = elements.plot.querySelector("svg");
  if (plotSvg) updatePlotLabels(plotSvg);
  if (focusedId) document.getElementById(focusedId)?.focus();
}

elements.languageMenu.addEventListener("click", switchLanguage);
elements.languageHud.addEventListener("click", switchLanguage);

["input", "keydown", "pointerdown"].forEach((type) => {
  elements.form.addEventListener(type, registerGuessActivity);
});

elements.form.addEventListener("submit", (event) => {
  event.preventDefault();
  cancelThinking();
  const typedEstimate = parseGuessInput(elements.input.value);
  if (!Number.isFinite(typedEstimate)
    || typedEstimate < -guessLimit() || typedEstimate > guessLimit()) {
    elements.inputError.textContent = TEXTS.invalidGuess(guessLimit());
    elements.input.setAttribute("aria-invalid", "true");
    elements.input.focus();
    return;
  }
  elements.input.removeAttribute("aria-invalid");
  const estimate = Math.round(typedEstimate * 100) / 100;
  elements.input.value = formatNumber(estimate);
  const previousLives = state.lives;
  const previousCoins = state.coins;
  state = resolveRound(state, estimate);
  saveHighscore(state.highscore);
  renderResolution(estimate, previousLives, previousCoins);
});

elements.continueButton.addEventListener("click", () => {
  state = advanceRound(state);
  if (state.phase === "gameover") {
    elements.gameOverRounds.textContent = String(state.completedRounds);
    elements.gameOverError.textContent = `${countCorrectRounds(state.roundHistory)}/${state.completedRounds}`;
    elements.gameOverCoins.textContent = String(state.coins);
    elements.highscore.textContent = String(highscore);
    elements.gameOverMessage.textContent = highscoreBeatenThisGame
      ? TEXTS.newHighscore
      : TEXTS.highscoreUnchanged;
    elements.endCharacters.replaceChildren();
    const activeCharacters = variant.categories.map((category) => (
      category === "slope" ? "regression" : category
    ));
    for (const character of [...new Set(activeCharacters)]) {
      const item = document.createElement("span");
      item.className = "end-character";
      const sprite = createCharacterSprite(character, {
        pose: highscoreBeatenThisGame ? "jubel" : "enttaeuscht",
        scale: 2,
      });
      item.append(sprite.element);
      elements.endCharacters.append(item);
    }
    elements.gameScreen.hidden = true;
    elements.gameOverScreen.hidden = false;
    resetRoundReview();
    renderRoundReview();
    renderCategoryStats();
    elements.newGameButton.focus();
    return;
  }
  beginRound();
});

elements.startButton.addEventListener("pointerenter", syncMenuCharacters);
elements.startButton.addEventListener("focus", syncMenuCharacters);
elements.startButton.addEventListener("pointerleave", syncMenuCharacters);
elements.startButton.addEventListener("blur", syncMenuCharacters);
elements.rulesButton.addEventListener("pointerenter", syncMenuCharacters);
elements.rulesButton.addEventListener("focus", syncMenuCharacters);
elements.rulesButton.addEventListener("pointerleave", syncMenuCharacters);
elements.rulesButton.addEventListener("blur", syncMenuCharacters);

elements.startButton.addEventListener("click", () => {
  highscoreBeatenThisGame = false;
  playMenuAction(CHARACTER_NAMES, beginRound);
});

elements.rulesButton.addEventListener("click", () => {
  playMenuAction(["regression"], () => {
    const expanded = elements.rulesButton.getAttribute("aria-expanded") === "true";
    elements.rulesButton.setAttribute("aria-expanded", String(!expanded));
    elements.rulesCard.hidden = expanded;
  });
});

elements.reviewRoundsButton.addEventListener("click", () => {
  elements.roundReview.hidden = false;
  elements.reviewRoundsButton.hidden = true;
  elements.closeRoundReviewButton.focus();
});

elements.closeRoundReviewButton.addEventListener("click", () => {
  elements.roundReview.hidden = true;
  elements.reviewRoundsButton.hidden = false;
  elements.reviewRoundsButton.focus();
});

elements.newGameButton.addEventListener("click", () => {
  resetRoundReview();
  state = createGameState(highscore);
  highscoreBeatenThisGame = false;
  beginRound();
});

elements.menuButton.addEventListener("click", () => {
  elements.menuConfirmation.hidden = false;
  elements.menuButton.setAttribute("aria-expanded", "true");
  elements.menuConfirmNo.focus();
});

elements.menuConfirmNo.addEventListener("click", () => {
  elements.menuConfirmation.hidden = true;
  elements.menuButton.setAttribute("aria-expanded", "false");
  elements.menuButton.focus();
});

elements.menuConfirmYes.addEventListener("click", () => {
  resetRoundReview();
  state = createGameState(highscore);
  highscoreBeatenThisGame = false;
  elements.menuConfirmation.hidden = true;
  elements.menuButton.setAttribute("aria-expanded", "false");
  elements.gameScreen.hidden = true;
  elements.gameOverScreen.hidden = true;
  elements.startScreen.hidden = false;
  elements.startHighscore.textContent = String(highscore);
  cancelThinking();
  greetMenu();
  elements.startButton.focus();
});

elements.mainMenuButton.addEventListener("click", () => {
  resetRoundReview();
  state = createGameState(highscore);
  highscoreBeatenThisGame = false;
  elements.gameOverScreen.hidden = true;
  elements.startScreen.hidden = false;
  elements.startHighscore.textContent = String(highscore);
  greetMenu();
  elements.startButton.focus();
});
