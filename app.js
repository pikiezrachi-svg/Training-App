const STORAGE_KEY = "training-picker.trainings";
const RECENT_PICKS_STORAGE_KEY = "training-picker.recent-picks";
const RANDOMIZER_STATE_STORAGE_KEY = "training-picker.randomizer-state";
const COMPLETION_COUNT_STORAGE_KEY = "training-picker.completion-count";
// NEW: remembers which training is currently picked, so it survives closing the app
const CURRENT_PICK_STORAGE_KEY = "training-picker.current-pick";
const THEME_STORAGE_KEY = "training-picker.theme";
const BACKUP_FORMAT = "training-picker-backup";
const RECENT_PICK_LIMIT = 2;

const form = document.getElementById("training-form");
const titleInput = document.getElementById("training-title");
const contentInput = document.getElementById("training-content");
const saveButton = document.getElementById("save-button");
const cancelEditButton = document.getElementById("cancel-edit");
const formMessage = document.getElementById("form-message");
const progressPanel = document.getElementById("progress-panel");
const completionCountElement = document.getElementById("completion-count");
const addPointButton = document.getElementById("add-point");
const subtractPointButton = document.getElementById("subtract-point");
const trainingList = document.getElementById("training-list");
const emptyState = document.getElementById("empty-state");
const trainingCount = document.getElementById("training-count");
const toggleEditorButton = document.getElementById("toggle-editor");
const editorContent = document.getElementById("editor-content");
const toggleTrainingsButton = document.getElementById("toggle-trainings");
const trainingsContent = document.getElementById("trainings-content");
const pickButton = document.getElementById("pick-button");
const randomResult = document.getElementById("random-result");
const installButton = document.getElementById("install-button");
const trainingModal = document.getElementById("training-modal");
const modalTitle = document.getElementById("modal-title");
const modalContent = document.getElementById("modal-content");
const closeModalButton = document.getElementById("close-modal");
const closeModalFooterButton = document.getElementById("close-modal-footer");
const completeTrainingButton = document.getElementById("complete-training");
const celebrationLayer = document.getElementById("celebration-layer");
// NEW: backup controls
const exportButton = document.getElementById("export-button");
const importButton = document.getElementById("import-button");
const importFileInput = document.getElementById("import-file");
const backupMessage = document.getElementById("backup-message");
const themeButton = document.getElementById("theme-button");
const themeColorMeta = document.getElementById("theme-color-meta");

let trainings = loadTrainings();
let completionCount = loadCompletionCount();
let editingId = null;
let deferredInstallPrompt = null;
let lastPickedTraining = null;
let recentPickIds = loadRecentPickIds();
let randomizerState = loadRandomizerState();

function loadTrainings() {
  try {
    const stored = localStorage.getItem(STORAGE_KEY);
    const parsed = stored ? JSON.parse(stored) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch (error) {
    console.error("Failed to load trainings", error);
    return [];
  }
}

function persistTrainings() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(trainings));
}

function loadCompletionCount() {
  const stored = Number.parseInt(localStorage.getItem(COMPLETION_COUNT_STORAGE_KEY) || "0", 10);
  return Number.isFinite(stored) && stored > 0 ? stored : 0;
}

function persistCompletionCount() {
  localStorage.setItem(COMPLETION_COUNT_STORAGE_KEY, String(completionCount));
}

// NEW: save / clear the current pick
function persistCurrentPick(trainingId) {
  try {
    if (trainingId) {
      localStorage.setItem(CURRENT_PICK_STORAGE_KEY, trainingId);
    } else {
      localStorage.removeItem(CURRENT_PICK_STORAGE_KEY);
    }
  } catch (error) {
    console.error("Failed to save current pick", error);
  }
}

function clearCurrentPick() {
  lastPickedTraining = null;
  persistCurrentPick(null);
}

// NEW: when the app opens, bring back the training that was picked before
function restoreCurrentPick({ openModal = false } = {}) {
  let savedId = null;
  try {
    savedId = localStorage.getItem(CURRENT_PICK_STORAGE_KEY);
  } catch (error) {
    console.error("Failed to read current pick", error);
  }

  if (!savedId) {
    return;
  }

  const training = trainings.find((entry) => entry.id === savedId);
  if (!training) {
    persistCurrentPick(null);
    return;
  }

  showRandomTraining(training, { openModal });
}

function animateCompletionCount() {
  if (!completionCountElement) {
    return;
  }

  completionCountElement.classList.remove("bump");
  window.requestAnimationFrame(() => {
    completionCountElement.classList.add("bump");
    window.setTimeout(() => {
      completionCountElement.classList.remove("bump");
    }, 300);
  });
}

function updateCompletionCountDisplay(shouldAnimate = false) {
  if (completionCountElement) {
    completionCountElement.textContent = String(completionCount);
    if (shouldAnimate) {
      animateCompletionCount();
    }
  }
}

function changeCompletionCount(amount, shouldAnimate = false) {
  completionCount = Math.max(0, completionCount + amount);
  persistCompletionCount();
  updateCompletionCountDisplay(shouldAnimate);
}

function loadRandomizerState() {
  try {
    const stored = localStorage.getItem(RANDOMIZER_STATE_STORAGE_KEY);
    const parsed = stored ? JSON.parse(stored) : {};
    return parsed && typeof parsed === "object" ? parsed : {};
  } catch (error) {
    console.error("Failed to load randomizer state", error);
    return {};
  }
}

function persistRandomizerState() {
  localStorage.setItem(RANDOMIZER_STATE_STORAGE_KEY, JSON.stringify(randomizerState));
}

function loadRecentPickIds() {
  try {
    const stored = localStorage.getItem(RECENT_PICKS_STORAGE_KEY);
    const parsed = stored ? JSON.parse(stored) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch (error) {
    console.error("Failed to load recent picks", error);
    return [];
  }
}

function persistRecentPickIds() {
  localStorage.setItem(RECENT_PICKS_STORAGE_KEY, JSON.stringify(recentPickIds));
}

function syncRecentPicksWithTrainings() {
  const validIds = new Set(trainings.map((training) => training.id));
  recentPickIds = recentPickIds
    .filter((id) => validIds.has(id))
    .slice(0, RECENT_PICK_LIMIT);
  persistRecentPickIds();
}

function syncRandomizerStateWithTrainings() {
  const nextState = {};

  trainings.forEach((training) => {
    nextState[training.id] = {
      skipStreak: randomizerState[training.id]?.skipStreak ?? 0,
      pickCount: randomizerState[training.id]?.pickCount ?? 0,
      lastPickedAt: randomizerState[training.id]?.lastPickedAt ?? null,
    };
  });

  randomizerState = nextState;
  persistRandomizerState();
}

function setFormMessage(message = "", type = "") {
  formMessage.textContent = message;
  formMessage.className = `form-message${type ? ` ${type}` : ""}`;
}

function setBackupMessage(message = "", type = "") {
  if (!backupMessage) {
    return;
  }
  backupMessage.textContent = message;
  backupMessage.className = `form-message${type ? ` ${type}` : ""}`;
}

function formatCount(count) {
  return `${count} training${count === 1 ? "" : "s"}`;
}

function summarizeText(text, maxLength = 140) {
  const normalized = text.replace(/\s+/g, " ").trim();
  return normalized.length <= maxLength
    ? normalized
    : `${normalized.slice(0, maxLength).trim()}...`;
}

function formatDate(dateString) {
  return new Date(dateString).toLocaleString(undefined, {
    dateStyle: "medium",
    timeStyle: "short",
  });
}

function createId() {
  if (window.crypto?.randomUUID) {
    return window.crypto.randomUUID();
  }

  return `training-${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

function resetForm() {
  editingId = null;
  form.reset();
  saveButton.textContent = "Save training";
  cancelEditButton.hidden = true;
}

function launchCelebration() {
  if (!celebrationLayer) {
    return;
  }

  celebrationLayer.innerHTML = "";
  const colors = ["#3767ff", "#13b36b", "#ffb020", "#ff6b6b", "#7c4dff"];

  for (let index = 0; index < 36; index += 1) {
    const piece = document.createElement("span");
    piece.className = "confetti-piece";
    piece.style.left = `${Math.random() * 100}%`;
    piece.style.background = colors[index % colors.length];
    piece.style.setProperty("--drift", `${Math.round(Math.random() * 180 - 90)}px`);
    piece.style.setProperty("--duration", `${(1.4 + Math.random() * 0.8).toFixed(2)}s`);
    piece.style.transform = `rotate(${Math.round(Math.random() * 360)}deg)`;
    celebrationLayer.append(piece);
  }

  window.setTimeout(() => {
    celebrationLayer.innerHTML = "";
  }, 1800);
}

function handleCounterAdjustment(amount) {
  const actionLabel = amount > 0 ? "add 1 point" : "subtract 1 point";
  const confirmed = window.confirm(`Are you sure you want to ${actionLabel}?`);

  if (!confirmed) {
    return;
  }

  if (amount < 0 && completionCount === 0) {
    setFormMessage("The counter is already at 0.", "warning");
    return;
  }

  changeCompletionCount(amount, true);
  setFormMessage(
    amount > 0 ? "Nice work — 1 point added." : "1 point was removed.",
    "success"
  );
}

function scrollToProgressPanel(onComplete) {
  if (!progressPanel) {
    onComplete?.();
    return;
  }

  progressPanel.scrollIntoView({ behavior: "smooth", block: "start" });
  window.setTimeout(() => {
    onComplete?.();
  }, 650);
}

function handleTrainingCompleted() {
  completeTrainingButton?.setAttribute("disabled", "disabled");
  setFormMessage("Great job! You completed a training and earned 1 point.", "success");
  launchCelebration();

  window.setTimeout(() => {
    closeTrainingModal();
    // NEW: the training is done, so it no longer stays as the current pick
    clearCurrentPick();
    updatePickerPlaceholder();
    scrollToProgressPanel(() => {
      changeCompletionCount(1, true);
      completeTrainingButton?.removeAttribute("disabled");
    });
  }, 900);
}

function setEditorCollapsed(isCollapsed) {
  if (!editorContent || !toggleEditorButton) {
    return;
  }

  editorContent.hidden = isCollapsed;
  toggleEditorButton.textContent = isCollapsed ? "Show form" : "Hide form";
  toggleEditorButton.setAttribute("aria-expanded", String(!isCollapsed));
}

function toggleEditorVisibility() {
  if (!editorContent) {
    return;
  }

  setEditorCollapsed(!editorContent.hidden);
}

function setTrainingsCollapsed(isCollapsed) {
  if (!trainingsContent || !toggleTrainingsButton) {
    return;
  }

  trainingsContent.hidden = isCollapsed;
  toggleTrainingsButton.textContent = isCollapsed ? "Show list" : "Hide list";
  toggleTrainingsButton.setAttribute("aria-expanded", String(!isCollapsed));
}

function toggleTrainingsVisibility() {
  if (!trainingsContent) {
    return;
  }

  setTrainingsCollapsed(!trainingsContent.hidden);
}

function closeTrainingModal() {
  if (!trainingModal) {
    return;
  }

  trainingModal.classList.remove("is-open");
  trainingModal.hidden = true;
  document.body.classList.remove("modal-open");
}

function openTrainingModal(training) {
  if (!trainingModal || !modalTitle || !modalContent) {
    return;
  }

  completeTrainingButton?.removeAttribute("disabled");
  modalTitle.textContent = training.title;
  modalContent.textContent = training.content;
  trainingModal.hidden = false;
  trainingModal.classList.add("is-open");
  document.body.classList.add("modal-open");
  closeModalButton?.focus();
}

function updatePickerPlaceholder() {
  if (trainings.length === 0) {
    randomResult.className = "random-result empty-result";
    randomResult.textContent = "Save at least one training to start picking.";
    pickButton.disabled = true;
    clearCurrentPick();
    recentPickIds = [];
    randomizerState = {};
    persistRecentPickIds();
    persistRandomizerState();
    closeTrainingModal();
    return;
  }

  if (!lastPickedTraining) {
    randomResult.className = "random-result empty-result";
    randomResult.textContent = "Press the button to choose a random training.";
  }

  pickButton.disabled = false;
}

function createActionButton(label, onClick, extraClass = "") {
  const button = document.createElement("button");
  button.type = "button";
  button.textContent = label;
  button.className = `action-button${extraClass ? ` ${extraClass}` : ""}`;
  button.addEventListener("click", onClick);
  return button;
}

function renderTrainings() {
  syncRecentPicksWithTrainings();
  syncRandomizerStateWithTrainings();
  trainingList.innerHTML = "";
  trainingCount.textContent = formatCount(trainings.length);

  if (trainings.length === 0) {
    emptyState.hidden = false;
    updatePickerPlaceholder();
    return;
  }

  emptyState.hidden = true;

  trainings.forEach((training) => {
    const item = document.createElement("li");
    item.className = "training-card";

    const header = document.createElement("div");
    header.className = "training-card-header";

    const title = document.createElement("h3");
    title.textContent = training.title;

    const actions = document.createElement("div");
    actions.className = "card-actions";
    actions.append(
      createActionButton("Edit", () => startEdit(training.id)),
      createActionButton("Delete", () => deleteTraining(training.id), "delete")
    );

    header.append(title, actions);

    const preview = document.createElement("p");
    preview.className = "training-preview";
    preview.textContent = summarizeText(training.content);

    const meta = document.createElement("small");
    meta.className = "training-meta";
    meta.textContent = `Last updated: ${formatDate(
      training.updatedAt || training.createdAt
    )}`;

    item.append(header, preview, meta);
    trainingList.append(item);
  });

  updatePickerPlaceholder();
}

function startEdit(id) {
  const training = trainings.find((entry) => entry.id === id);
  if (!training) {
    return;
  }

  setEditorCollapsed(false);
  editingId = id;
  titleInput.value = training.title;
  contentInput.value = training.content;
  saveButton.textContent = "Update training";
  cancelEditButton.hidden = false;
  setFormMessage(`Editing “${training.title}”.`, "success");
  titleInput.focus();
}

function deleteTraining(id) {
  const training = trainings.find((entry) => entry.id === id);
  if (!training) {
    return;
  }

  const confirmed = window.confirm(`Delete \"${training.title}\"?`);
  if (!confirmed) {
    return;
  }

  trainings = trainings.filter((entry) => entry.id !== id);
  persistTrainings();

  if (editingId === id) {
    resetForm();
  }

  if (lastPickedTraining?.id === id) {
    clearCurrentPick();
    closeTrainingModal();
  }

  recentPickIds = recentPickIds.filter((entryId) => entryId !== id);
  delete randomizerState[id];
  persistRecentPickIds();
  persistRandomizerState();

  renderTrainings();
  setFormMessage(`Deleted “${training.title}”.`, "success");
}

function showRandomTraining(training, { openModal = true } = {}) {
  lastPickedTraining = training;
  // NEW: remember this pick even if the app is closed
  persistCurrentPick(training.id);
  randomResult.className = "random-result";
  randomResult.innerHTML = "";

  const heading = document.createElement("h3");
  heading.textContent = training.title;

  const note = document.createElement("p");
  note.textContent =
    "This is your current training. It stays here until you mark it completed or pick a new one.";

  const content = document.createElement("pre");
  content.className = "result-content";
  content.textContent = summarizeText(training.content, 220);

  const reopenButton = document.createElement("button");
  reopenButton.type = "button";
  reopenButton.className = "action-button";
  reopenButton.textContent = "Open reading window again";
  reopenButton.addEventListener("click", () => {
    if (lastPickedTraining) {
      openTrainingModal(lastPickedTraining);
    }
  });

  randomResult.append(heading, note, content, reopenButton);

  if (openModal) {
    openTrainingModal(training);
  }
}

function chooseWeightedTraining(candidates) {
  const weightedCandidates = candidates.map((training) => {
    const skipStreak = randomizerState[training.id]?.skipStreak ?? 0;
    const weight = 1 + skipStreak * 2;
    return { training, weight };
  });

  const totalWeight = weightedCandidates.reduce((sum, entry) => sum + entry.weight, 0);
  let threshold = Math.random() * totalWeight;

  for (const entry of weightedCandidates) {
    threshold -= entry.weight;
    if (threshold <= 0) {
      return entry.training;
    }
  }

  return weightedCandidates[weightedCandidates.length - 1].training;
}

function getRandomTrainingChoice() {
  if (trainings.length === 1) {
    return trainings[0];
  }

  const recentLimit = Math.min(RECENT_PICK_LIMIT, Math.max(trainings.length - 1, 1));
  const blockedIds = recentPickIds.slice(0, recentLimit);

  let availableTrainings = trainings.filter(
    (training) => !blockedIds.includes(training.id)
  );

  if (availableTrainings.length === 0) {
    availableTrainings = trainings.filter(
      (training) => training.id !== recentPickIds[0]
    );
  }

  return chooseWeightedTraining(availableTrainings);
}

function updateRandomizerState(selectedTrainingId) {
  syncRandomizerStateWithTrainings();

  Object.keys(randomizerState).forEach((trainingId) => {
    if (trainingId === selectedTrainingId) {
      randomizerState[trainingId].skipStreak = 0;
      randomizerState[trainingId].pickCount += 1;
      randomizerState[trainingId].lastPickedAt = new Date().toISOString();
      return;
    }

    randomizerState[trainingId].skipStreak += 1;
  });

  persistRandomizerState();
}

function rememberPickedTraining(trainingId) {
  recentPickIds = [trainingId, ...recentPickIds.filter((id) => id !== trainingId)].slice(
    0,
    RECENT_PICK_LIMIT
  );
  persistRecentPickIds();
}

function pickRandomTraining() {
  if (trainings.length === 0) {
    updatePickerPlaceholder();
    setFormMessage("Add at least one training first.", "warning");
    return;
  }

  // NEW: protect the current training from an accidental re-pick
  if (lastPickedTraining) {
    const confirmed = window.confirm(
      `“${lastPickedTraining.title}” is still your current training. Pick a new one instead?`
    );
    if (!confirmed) {
      return;
    }
  }

  const selectedTraining = getRandomTrainingChoice();
  updateRandomizerState(selectedTraining.id);
  rememberPickedTraining(selectedTraining.id);
  showRandomTraining(selectedTraining);
}

// ---------- NEW: backup (export / import) ----------

function buildBackup() {
  return {
    format: BACKUP_FORMAT,
    version: 1,
    exportedAt: new Date().toISOString(),
    trainings,
    completionCount,
    recentPickIds,
    randomizerState,
    currentPickId: lastPickedTraining?.id ?? null,
  };
}

function downloadFile(file) {
  const url = URL.createObjectURL(file);
  const link = document.createElement("a");
  link.href = url;
  link.download = file.name;
  document.body.append(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

async function exportBackup() {
  const json = JSON.stringify(buildBackup(), null, 2);
  const date = new Date().toISOString().slice(0, 10);
  // Saved as .txt so the phone's share menu accepts it (WhatsApp, Gmail, Drive...)
  const file = new File([json], `training-picker-backup-${date}.txt`, {
    type: "text/plain",
  });

  if (navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file], title: "Training Picker backup" });
      setBackupMessage(
        `Backup shared: ${formatCount(trainings.length)}, ${completionCount} points.`,
        "success"
      );
      return;
    } catch (error) {
      if (error.name === "AbortError") {
        setBackupMessage("Export cancelled.");
        return;
      }
      console.error("Share failed, downloading instead", error);
    }
  }

  downloadFile(file);
  setBackupMessage(
    `Backup saved to your Downloads folder: ${formatCount(trainings.length)}, ${completionCount} points.`,
    "success"
  );
}

function isValidBackup(data) {
  return (
    data &&
    data.format === BACKUP_FORMAT &&
    Array.isArray(data.trainings) &&
    data.trainings.every(
      (entry) =>
        entry &&
        typeof entry.id === "string" &&
        typeof entry.title === "string" &&
        typeof entry.content === "string"
    )
  );
}

async function handleImportFile(event) {
  const file = event.target.files?.[0];
  event.target.value = "";
  if (!file) {
    return;
  }

  let data;
  try {
    data = JSON.parse(await file.text());
  } catch (error) {
    data = null;
  }

  if (!isValidBackup(data)) {
    setBackupMessage(
      "This file is not a Training Picker backup. Choose the file you exported from the app.",
      "warning"
    );
    return;
  }

  const importedCount = Number.isFinite(data.completionCount)
    ? Math.max(0, Math.floor(data.completionCount))
    : 0;

  const confirmed = window.confirm(
    `Load ${formatCount(data.trainings.length)} and ${importedCount} points from this backup?\n\n` +
      `This replaces what is on this phone now (${formatCount(trainings.length)}, ${completionCount} points).`
  );
  if (!confirmed) {
    setBackupMessage("Import cancelled.");
    return;
  }

  closeTrainingModal();
  trainings = data.trainings;
  completionCount = importedCount;
  recentPickIds = Array.isArray(data.recentPickIds) ? data.recentPickIds : [];
  randomizerState =
    data.randomizerState &&
    typeof data.randomizerState === "object" &&
    !Array.isArray(data.randomizerState)
      ? data.randomizerState
      : {};
  lastPickedTraining = null;

  persistTrainings();
  persistCompletionCount();
  persistRecentPickIds();
  persistRandomizerState();
  persistCurrentPick(typeof data.currentPickId === "string" ? data.currentPickId : null);

  renderTrainings();
  updateCompletionCountDisplay(true);
  restoreCurrentPick({ openModal: false });
  setBackupMessage(
    `Backup loaded: ${formatCount(trainings.length)}, ${completionCount} points.`,
    "success"
  );
}

// ---------------------------------------------------

// ---------- NEW: theme (Auto / Dark / Light) ----------

const THEME_LABELS = {
  auto: "🌓 Auto",
  dark: "🌙 Dark",
  light: "☀️ Light",
};
const darkQuery = window.matchMedia?.("(prefers-color-scheme: dark)");

function loadThemeSetting() {
  try {
    const stored = localStorage.getItem(THEME_STORAGE_KEY);
    return stored === "dark" || stored === "light" ? stored : "auto";
  } catch (error) {
    return "auto";
  }
}

function applyTheme(setting) {
  const root = document.documentElement;
  if (setting === "auto") {
    delete root.dataset.theme;
  } else {
    root.dataset.theme = setting;
  }

  const isDark = setting === "dark" || (setting === "auto" && Boolean(darkQuery?.matches));
  themeColorMeta?.setAttribute("content", isDark ? "#142038" : "#eef3ff");

  if (themeButton) {
    themeButton.textContent = THEME_LABELS[setting];
    themeButton.setAttribute("aria-label", `Theme: ${setting}. Tap to change.`);
  }
}

function cycleTheme() {
  const order = ["auto", "dark", "light"];
  const current = loadThemeSetting();
  const next = order[(order.indexOf(current) + 1) % order.length];
  try {
    if (next === "auto") {
      localStorage.removeItem(THEME_STORAGE_KEY);
    } else {
      localStorage.setItem(THEME_STORAGE_KEY, next);
    }
  } catch (error) {
    console.error("Failed to save theme", error);
  }
  applyTheme(next);
}

darkQuery?.addEventListener?.("change", () => applyTheme(loadThemeSetting()));

// ---------------------------------------------------

async function handleInstallClick() {
  if (deferredInstallPrompt) {
    deferredInstallPrompt.prompt();
    const choice = await deferredInstallPrompt.userChoice;

    if (choice.outcome === "accepted") {
      setFormMessage("The app is being installed on your device.", "success");
    }

    deferredInstallPrompt = null;
    return;
  }

  const isAppleMobile = /iphone|ipad|ipod/i.test(window.navigator.userAgent);

  if (isAppleMobile) {
    setFormMessage(
      "On iPhone, open this page in Safari, tap Share, then choose ‘Add to Home Screen’.",
      "success"
    );
    return;
  }

  setFormMessage(
    "Open the hosted page on your phone and use the browser menu to choose ‘Install app’ or ‘Add to Home Screen’.",
    "success"
  );
}

function registerServiceWorker() {
  const supportedHost =
    location.protocol === "https:" ||
    location.hostname === "localhost" ||
    location.hostname === "127.0.0.1";

  if (!("serviceWorker" in navigator) || !supportedHost) {
    return;
  }

  window.addEventListener("load", () => {
    navigator.serviceWorker
      .register("./service-worker.js")
      .catch((error) => console.error("Service worker registration failed", error));
  });
}

form.addEventListener("submit", (event) => {
  event.preventDefault();

  const title = titleInput.value.trim();
  const content = contentInput.value.trim();

  if (!title || !content) {
    setFormMessage("Please add both a title and training text.", "warning");
    return;
  }

  const timestamp = new Date().toISOString();
  const editedId = editingId;

  if (editingId) {
    trainings = trainings.map((entry) =>
      entry.id === editingId
        ? {
            ...entry,
            title,
            content,
            updatedAt: timestamp,
          }
        : entry
    );
    setFormMessage(`Updated “${title}”.`, "success");
  } else {
    trainings.unshift({
      id: createId(),
      title,
      content,
      createdAt: timestamp,
      updatedAt: timestamp,
    });
    setFormMessage(`Saved “${title}”.`, "success");
  }

  persistTrainings();
  renderTrainings();

  // NEW: if you edited the current training, show the updated text
  if (editedId && lastPickedTraining?.id === editedId) {
    const updated = trainings.find((entry) => entry.id === editedId);
    if (updated) {
      showRandomTraining(updated, { openModal: false });
    }
  }

  resetForm();
});

cancelEditButton?.addEventListener("click", () => {
  resetForm();
  setFormMessage("Edit cancelled.");
});

pickButton?.addEventListener("click", pickRandomTraining);
addPointButton?.addEventListener("click", () => handleCounterAdjustment(1));
subtractPointButton?.addEventListener("click", () => handleCounterAdjustment(-1));
toggleEditorButton?.addEventListener("click", toggleEditorVisibility);
toggleTrainingsButton?.addEventListener("click", toggleTrainingsVisibility);
installButton?.addEventListener("click", handleInstallClick);
themeButton?.addEventListener("click", cycleTheme);
exportButton?.addEventListener("click", exportBackup);
importButton?.addEventListener("click", () => importFileInput?.click());
importFileInput?.addEventListener("change", handleImportFile);
closeModalButton?.addEventListener("click", (event) => {
  event.preventDefault();
  closeTrainingModal();
});
closeModalFooterButton?.addEventListener("click", (event) => {
  event.preventDefault();
  closeTrainingModal();
});
completeTrainingButton?.addEventListener("click", handleTrainingCompleted);
trainingModal?.addEventListener("click", (event) => {
  if (event.target === trainingModal) {
    closeTrainingModal();
  }
});

document.addEventListener("keydown", (event) => {
  if (event.key === "Escape" && trainingModal && !trainingModal.hidden) {
    closeTrainingModal();
  }
});

window.addEventListener("beforeinstallprompt", (event) => {
  event.preventDefault();
  deferredInstallPrompt = event;
});

window.addEventListener("appinstalled", () => {
  deferredInstallPrompt = null;
  setFormMessage("Training Picker was installed on your device.", "success");
});

applyTheme(loadThemeSetting());
renderTrainings();
updateCompletionCountDisplay();
setEditorCollapsed(true);
setTrainingsCollapsed(true);
updatePickerPlaceholder();
restoreCurrentPick();
registerServiceWorker();
