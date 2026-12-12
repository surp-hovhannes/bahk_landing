import { iconTagLabel, iconTags } from "../lib/iconTags";

const apiBase = document.getElementById("icon-library").dataset.apiBase;
const PAGE_SIZE = 15;

let currentPage = 1;
let currentSearch = ""; // sent as ?search= (title lookup)
let currentTags = "";   // sent as ?tags= (tag filter, from tag links)
let totalCount = 0;

// DOM refs
const searchInput = document.getElementById("search-input");
const clearBtn = document.getElementById("clear-search");
const searchLabel = document.getElementById("search-label");
const searchHelp = document.getElementById("search-help");
const keywordHelp = searchHelp.textContent.trim();
const backToResults = document.getElementById("back-to-results");
const emptyHelp = document.getElementById("empty-help");
const searchBtn = document.getElementById("search-btn");
const aiBtn = document.getElementById("ai-btn");
const statusBar = document.getElementById("status-bar");
const loading = document.getElementById("loading");
const loadingMsg = document.getElementById("loading-msg");
const emptyState = document.getElementById("empty-state");
const errorState = document.getElementById("error-state");
const retryBtn = document.getElementById("retry-btn");
const errorMsg = document.getElementById("error-msg");
const resultsGrid = document.getElementById("results-grid");
const pagination = document.getElementById("pagination");
const prevBtn = document.getElementById("prev-btn");
const nextBtn = document.getElementById("next-btn");
const pageInfo = document.getElementById("page-info");

function escape(str) {
  return String(str ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function iconPath(id) {
  return `/icons/${encodeURIComponent(String(id ?? ""))}`;
}

// Remember only the listing URL. Descriptions and matches stay in this page.
let previousListing = null;

function setMatchMode(active) {
  searchBtn.classList.toggle("hidden", active);
  aiBtn.classList.toggle("col-span-2", active);
  aiBtn.classList.toggle("sm:col-span-1", active);
  backToResults.classList.toggle("hidden", !active);
  searchLabel.textContent = active ? "Describe an icon" : "Search icons";
  searchInput.placeholder = active ? "Mary holding Jesus…" : "Search icons…";
  searchHelp.textContent = active
    ? "Press Enter to run AI Match again. Your description stays out of the page address."
    : keywordHelp;
}

let request;
function setLoading(msg) {
  request?.abort();
  retryBtn.onclick = null;
  request = new AbortController();
  statusBar.textContent = "";
  loadingMsg.textContent = msg;
  loading.classList.remove("hidden");
  resultsGrid.style.display = "none";
  pagination.style.display = "none";
  emptyState.classList.add("hidden");
  errorState.classList.add("hidden");
  return request.signal;
}

function setError(msg, retry) {
  retryBtn.textContent = "Retry";
  retryBtn.onclick = retry;
  loading.classList.add("hidden");
  errorMsg.textContent = msg;
  errorState.classList.remove("hidden");
  resultsGrid.style.display = "none";
  pagination.style.display = "none";
}

function confidenceBadgeHtml(confidence) {
  if (!confidence) return "";
  const dot = confidence === "high" ? "●" : confidence === "medium" ? "◐" : "○";
  const bgClass = confidence === "high" ? "bg-success/10 text-success" : confidence === "medium" ? "bg-warn/10 text-warn" : "bg-muted/10 text-muted";
  return `<span class="${bgClass} text-xs px-2 py-1 rounded-md" aria-label="Confidence: ${escape(confidence)}" data-testid="confidence-badge">${dot} ${escape(confidence)}</span>`;
}

function iconCardHtml(icon, confidence = null) {
  const path = iconPath(icon.id);
  const tags = iconTags(icon.tag_list ?? []).slice(0, 3);
  const tagChips = tags
    .map(
      ({ label }) =>
        `<span class="bg-accent-alt/10 text-accent-alt text-xs px-2 py-1 rounded-md">${escape(label)}</span>`
    )
    .join("");

  const imgSrc = icon.thumbnail_url || icon.image;
  const imgHtml = imgSrc
    ? `<img src="${escape(imgSrc)}" alt="" loading="lazy" class="object-cover w-full h-full" />`
    : `<div aria-hidden="true" class="flex items-center justify-center w-full h-full text-2xl text-muted font-bold select-none">${escape(icon.title.charAt(0).toUpperCase())}</div>`;

  return `
    <a href="${path}" class="block bg-surface rounded-lg shadow-xs overflow-hidden border border-border hover:shadow-md transition">
      <div class="aspect-square bg-surface overflow-hidden">${imgHtml}</div>
      <div class="p-3 wrap-anywhere">
        <h2 class="font-semibold text-fg text-sm leading-tight mb-1 text-balance">${escape(icon.title)}</h2>
        ${icon.church_name ? `<p class="text-xs text-muted mb-2">${escape(icon.church_name)}</p>` : ""}
        <div class="flex flex-wrap gap-1 items-center">
          ${tagChips}
          ${confidence ? confidenceBadgeHtml(confidence) : ""}
        </div>
      </div>
    </a>
  `;
}

function renderIcons(icons, aiMatches = null) {
  loading.classList.add("hidden");

  if (!icons.length) {
    emptyHelp.textContent = aiMatches
      ? "Try a shorter description or return to search by title."
      : "Try a different title or describe the scene with AI Match.";
    emptyState.classList.remove("hidden");
    resultsGrid.style.display = "none";
    return;
  }

  emptyState.classList.add("hidden");
  resultsGrid.style.display = "grid";

  if (aiMatches) {
    resultsGrid.innerHTML = aiMatches
      .map((m) => iconCardHtml(m.icon, m.confidence))
      .join("");
  } else {
    resultsGrid.innerHTML = icons.map((icon) => iconCardHtml(icon)).join("");
  }
}

async function doSearch(page = 1) {
  searchInput.setAttribute("aria-describedby", "search-help");
  searchInput.removeAttribute("aria-invalid");
  const signal = setLoading("Loading icons…");
  const failedInput = searchInput.value;

  const params = new URLSearchParams({ page: String(page) });
  if (currentSearch) params.set("search", currentSearch);
  if (currentTags) params.set("tags", currentTags);

  try {
    const res = await fetch(`${apiBase}/api/icons/?${params}`, {
      signal: AbortSignal.any([signal, AbortSignal.timeout(15000)]),
    });
    if (res.status === 404 && page > 1 && !signal.aborted) {
      setError("This page of results is no longer available.", () => navigate(currentSearch, currentTags));
      retryBtn.textContent = "Show first page";
      return;
    }
    if (!res.ok) throw new Error(`Server error ${res.status}`);
    const data = await res.json();
    if (signal.aborted) return;

    totalCount = data.count ?? 0;
    currentPage = page;
    const icons = data.results ?? [];
    const totalPages = Math.ceil(totalCount / PAGE_SIZE);

    const filter = iconTagLabel(currentTags) || currentSearch;
    statusBar.textContent = filter
      ? `${totalCount} result${totalCount !== 1 ? "s" : ""} for "${filter}"`
      : `${totalCount} icon${totalCount !== 1 ? "s" : ""} in the library`;

    renderIcons(icons);

    if (totalPages > 1) {
      pagination.style.display = "flex";
      prevBtn.disabled = !data.previous;
      nextBtn.disabled = !data.next;
      pageInfo.textContent = `Page ${currentPage} of ${totalPages}`;
    } else {
      pagination.style.display = "none";
    }
  } catch {
    if (!signal.aborted) {
      setError("We couldn’t load the icon library.", () => {
        if (searchInput.value !== failedInput) search();
        else doSearch(page);
      });
    }
  }
}

async function doAiMatch() {
  const query = searchInput.value.trim();
  if (!previousListing) {
    previousListing = location.href;
    setMatchMode(true);
    updateUrl("", "");
  }
  if (!query) {
    request?.abort();
    loading.classList.add("hidden");
    pagination.style.display = "none";
    errorState.classList.add("hidden");
    emptyState.classList.add("hidden");
    resultsGrid.style.display = "none";
    statusBar.textContent = "Describe an icon to match, for example, Mary holding Jesus.";
    searchInput.setAttribute("aria-describedby", "search-help status-bar");
    searchInput.setAttribute("aria-invalid", "true");
    searchInput.focus();
    return;
  }

  searchInput.setAttribute("aria-describedby", "search-help");
  searchInput.removeAttribute("aria-invalid");
  const signal = setLoading("Finding the best matching icons…");

  try {
    const res = await fetch(`${apiBase}/api/icons/match/`, {
      signal: AbortSignal.any([signal, AbortSignal.timeout(30000)]),
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ prompt: query, return_format: "full", max_results: 9 }),
    });
    if (!res.ok) throw new Error(`Server error ${res.status}`);
    const data = await res.json();
    if (signal.aborted) return;

    const matches = (data.matches ?? []).filter((match) => match.icon);
    statusBar.textContent =
      matches.length > 0
        ? `AI found ${matches.length} match${matches.length !== 1 ? "es" : ""} for "${query}"`
        : `No AI matches found for "${query}"`;

    renderIcons(matches.map((m) => m.icon), matches);
  } catch {
    if (!signal.aborted) setError("We couldn’t match your description to an icon.", doAiMatch);
  }
}

// Only ordinary searches are shareable. Never put an AI prompt in the URL
// or automatically repeat a match request on reload.
function restoreSearch() {
  previousListing = null;
  setMatchMode(false);
  const params = new URLSearchParams(location.search);
  currentTags = params.get("tags")?.trim() || "";
  currentSearch = currentTags ? "" : params.get("search")?.trim() || "";
  searchInput.value = iconTagLabel(currentTags) || currentSearch;
  const page = Number(params.get("page"));
  doSearch(Number.isSafeInteger(page) && page > 0 ? page : 1);
}

function updateUrl(search, tags, page = 1) {
  const url = new URL(location.href);
  url.searchParams.delete("tags");
  url.searchParams.delete("search");
  url.searchParams.delete("page");
  if (tags) url.searchParams.set("tags", tags);
  else if (search) url.searchParams.set("search", search);
  if (page > 1) url.searchParams.set("page", String(page));
  if (url.href !== location.href) history.pushState(null, "", url);
}

function navigate(search, tags, page = 1) {
  updateUrl(search, tags, page);
  restoreSearch();
}

function search() {
  const input = searchInput.value.trim();
  if (currentTags && input === iconTagLabel(currentTags)) navigate("", currentTags);
  else navigate(input, "");
}

searchBtn.addEventListener("click", search);
searchInput.addEventListener("keydown", (e) => {
  if (e.key !== "Enter" || e.isComposing) return;
  e.preventDefault();
  if (previousListing) doAiMatch();
  else search();
});
backToResults.addEventListener("click", () => {
  // A filtered listing pushed one entry when AI Match opened.
  // Pop it instead of creating two identical entries in Back history.
  if (previousListing && previousListing !== location.href) {
    window.addEventListener("popstate", () => searchInput.focus(), { once: true });
    history.back();
  } else {
    restoreSearch();
    searchInput.focus();
  }
});
clearBtn.addEventListener("click", () => {
  navigate("", "");
  searchInput.focus();
});
aiBtn.addEventListener("click", doAiMatch);
function goToPage(page) {
  navigate(currentSearch, currentTags, page);
  statusBar.focus({ preventScroll: true });
  statusBar.scrollIntoView({ block: "start" });
}

prevBtn.addEventListener("click", () => {
  if (currentPage > 1) goToPage(currentPage - 1);
});
nextBtn.addEventListener("click", () => goToPage(currentPage + 1));
window.addEventListener("popstate", restoreSearch);
restoreSearch();
