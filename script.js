const wrapper = document.getElementById("videoWrapper");
const video = document.getElementById("video");
const playBtn = document.getElementById("playBtn");
const handle = document.getElementById("dragHandle");
const modeChip = document.getElementById("modeChip");
const scrollModeToggle = document.getElementById("scrollModeToggle");
const hero = document.querySelector(".app-shell");

const SHORTS_WIDTH = 340;
const SHORTS_RATIO = 9 / 16;
const VIDEO_RATIO = 16 / 9;
const MIN_WIDTH = 300;
const ANIMATION_MS = 380;
const MODE_SWITCH_PROGRESS = 0.34;

let currentWidth = SHORTS_WIDTH;
let maxWidth = getMaxWidth();
let isDragging = false;
let dragStartX = 0;
let dragStartWidth = SHORTS_WIDTH;
let animationFrame = 0;
let dragFrame = 0;
let pendingDragWidth = SHORTS_WIDTH;
let isScrollMode = false;
let scrollFrame = 0;

function getMaxWidth() {
  const viewportSafeWidth = window.innerWidth - 28;
  const maxVideoWidthForHeight = window.innerHeight * 0.96 * VIDEO_RATIO;
  return Math.min(viewportSafeWidth, maxVideoWidthForHeight, 1680);
}

function getFullscreenWidth() {
  return window.innerWidth;
}

function getFullscreenHeight() {
  return window.innerHeight;
}

function clampWidth(width) {
  return Math.max(MIN_WIDTH, Math.min(maxWidth, width));
}

function getProgress(width) {
  return (clampWidth(width) - MIN_WIDTH) / (maxWidth - MIN_WIDTH || 1);
}

function mix(start, end, progress) {
  return start + (end - start) * progress;
}

function getHeightForWidth(width) {
  const progress = getProgress(width);
  const maxHeight = window.innerHeight * 0.96;
  const currentRatio = mix(SHORTS_RATIO, VIDEO_RATIO, progress);
  return Math.min(width / currentRatio, maxHeight);
}

function applyFrame(width) {
  const clampedWidth = clampWidth(width);
  const progress = getProgress(clampedWidth);
  const height = getHeightForWidth(clampedWidth);
  const radius = mix(26, 18, progress);
  const scale = mix(0.985, 1, progress);
  const shadow = mix(0.54, 0.34, progress);

  currentWidth = clampedWidth;

  wrapper.style.setProperty("--player-width", `${clampedWidth}px`);
  wrapper.style.setProperty("--player-height", `${height}px`);
  wrapper.style.setProperty("--player-radius", `${radius}px`);
  wrapper.style.setProperty("--player-scale", scale);
  wrapper.style.setProperty("--player-glow", `0 34px 110px rgba(0, 0, 0, ${shadow})`);

  modeChip.textContent = progress >= MODE_SWITCH_PROGRESS ? "YouTube Video" : "Reels";
  wrapper.classList.toggle("is-expanded-video", progress >= MODE_SWITCH_PROGRESS);
}

function applyFullscreenFrame(progress) {
  const eased = 1 - Math.pow(1 - progress, 3);
  const startWidth = clampWidth(SHORTS_WIDTH);
  const startHeight = getHeightForWidth(startWidth);
  const width = mix(startWidth, getFullscreenWidth(), eased);
  const height = mix(startHeight, getFullscreenHeight(), eased);
  const radius = mix(26, 0, eased);
  const shadow = mix(0.54, 0.08, eased);

  currentWidth = width;

  wrapper.style.setProperty("--player-width", `${width}px`);
  wrapper.style.setProperty("--player-height", `${height}px`);
  wrapper.style.setProperty("--player-radius", `${radius}px`);
  wrapper.style.setProperty("--player-scale", 1);
  wrapper.style.setProperty("--player-glow", `0 20px 80px rgba(0, 0, 0, ${shadow})`);

  modeChip.textContent = eased >= MODE_SWITCH_PROGRESS ? "YouTube Video" : "Reels";
  wrapper.classList.toggle("is-expanded-video", eased >= MODE_SWITCH_PROGRESS);
}

function setWrapperFrame(width, animate = false) {
  cancelAnimationFrame(animationFrame);

  if (!animate) {
    applyFrame(width);
    return;
  }

  const startWidth = currentWidth;
  const endWidth = clampWidth(width);
  const startTime = performance.now();

  function tick(now) {
    const elapsed = now - startTime;
    const progress = Math.min(elapsed / ANIMATION_MS, 1);
    const eased = 1 - Math.pow(1 - progress, 3);

    applyFrame(mix(startWidth, endWidth, eased));

    if (progress < 1) {
      animationFrame = requestAnimationFrame(tick);
    }
  }

  animationFrame = requestAnimationFrame(tick);
}

function syncPlaybackUi() {
  const isPaused = video.paused;

  wrapper.classList.toggle("is-paused", isPaused);
  wrapper.classList.toggle("is-playing", !isPaused);
  playBtn.setAttribute("aria-label", isPaused ? "Play video" : "Pause video");
}

async function playVideo() {
  try {
    await video.play();
  } catch (error) {
    wrapper.classList.add("is-paused");
  } finally {
    syncPlaybackUi();
  }
}

function pauseVideo() {
  video.pause();
  syncPlaybackUi();
}

function togglePlay(event) {
  if (event) {
    event.stopPropagation();
  }

  if (isDragging || event?.target?.closest("#dragHandle")) {
    return;
  }

  if (video.paused) {
    playVideo();
  } else {
    pauseVideo();
  }
}

function startDrag(event) {
  if (isScrollMode) {
    return;
  }

  event.preventDefault();
  isDragging = true;
  dragStartX = event.clientX;
  dragStartWidth = currentWidth;
  pendingDragWidth = currentWidth;
  wrapper.classList.add("is-dragging");
  handle.setPointerCapture(event.pointerId);
  cancelAnimationFrame(animationFrame);
  cancelAnimationFrame(dragFrame);
}

function getScrollProgress() {
  const rect = hero.getBoundingClientRect();
  const available = hero.offsetHeight - window.innerHeight;

  if (available <= 0) {
    return 0;
  }

  return Math.max(0, Math.min(1, -rect.top / available));
}

function updateScrollExpansion() {
  scrollFrame = 0;

  if (!isScrollMode) {
    return;
  }

  applyFullscreenFrame(getScrollProgress());
}

function requestScrollExpansion() {
  if (!isScrollMode || scrollFrame) {
    return;
  }

  scrollFrame = requestAnimationFrame(updateScrollExpansion);
}

function setScrollMode(enabled) {
  isScrollMode = enabled;
  document.body.classList.toggle("is-scroll-expand", enabled);
  wrapper.classList.toggle("is-scroll-controlled", enabled);
  scrollModeToggle.setAttribute("aria-pressed", String(enabled));
  scrollModeToggle.textContent = enabled ? "Drag expand" : "Scroll expand";
  handle.setAttribute("aria-disabled", String(enabled));
  cancelAnimationFrame(animationFrame);
  cancelAnimationFrame(dragFrame);
  cancelAnimationFrame(scrollFrame);
  dragFrame = 0;
  scrollFrame = 0;

  if (enabled) {
    updateScrollExpansion();
    return;
  }

  setWrapperFrame(SHORTS_WIDTH, true);
}

function moveDrag(event) {
  if (!isDragging) {
    return;
  }

  const deltaX = event.clientX - dragStartX;
  pendingDragWidth = dragStartWidth + deltaX;

  if (dragFrame) {
    return;
  }

  dragFrame = requestAnimationFrame(() => {
    applyFrame(pendingDragWidth);
    dragFrame = 0;
  });
}

function endDrag(event) {
  if (!isDragging) {
    return;
  }

  isDragging = false;
  wrapper.classList.remove("is-dragging");
  cancelAnimationFrame(dragFrame);
  dragFrame = 0;

  if (handle.hasPointerCapture(event.pointerId)) {
    handle.releasePointerCapture(event.pointerId);
  }

  applyFrame(pendingDragWidth);
  setWrapperFrame(currentWidth, true);
}

playBtn.addEventListener("click", togglePlay);
video.addEventListener("click", togglePlay);
wrapper.addEventListener("click", togglePlay);

video.addEventListener("loadedmetadata", () => {
  setWrapperFrame(currentWidth);
  playVideo();
});

video.addEventListener("pause", syncPlaybackUi);
video.addEventListener("play", syncPlaybackUi);

handle.addEventListener("pointerdown", startDrag);
handle.addEventListener("pointermove", moveDrag);
handle.addEventListener("pointerup", endDrag);
handle.addEventListener("pointercancel", endDrag);
scrollModeToggle.addEventListener("click", () => {
  setScrollMode(!isScrollMode);
});

window.addEventListener("scroll", requestScrollExpansion, { passive: true });

window.addEventListener("resize", () => {
  maxWidth = getMaxWidth();

  if (isScrollMode) {
    updateScrollExpansion();
  } else {
    setWrapperFrame(currentWidth, true);
  }
});

setWrapperFrame(currentWidth);
syncPlaybackUi();
