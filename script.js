const API_KEY = "....";
const BASE_URL = "https://api.themoviedb.org/3";
const IMAGE_BASE = "https://image.tmdb.org/t/p/w500";

// UI elements
const searchForm = document.getElementById("search-form");
const searchInput = document.getElementById("search-input");
const moviesGrid = document.getElementById("movies-grid");
const favoritesGrid = document.getElementById("favorites-grid");
const statusMessage = document.getElementById("status-message");
const loader = document.getElementById("loader");
const clearSearchButton = document.getElementById("clear-search");
const genreSelect = document.getElementById("genre-select");
const ratingRange = document.getElementById("rating-range");
const ratingValue = document.getElementById("rating-value");
const yearFromInput = document.getElementById("year-from");
const yearToInput = document.getElementById("year-to");
const sortSelect = document.getElementById("sort-select");
const filterCount = document.getElementById("filter-count");
const filtersButton = document.querySelector(".filters-button");
const categoryTabs = document.querySelectorAll(".category-tab");
const moviesHeading = document.getElementById("movies-heading");
const homePage = document.getElementById("home-page");
const detailPage = document.getElementById("detail-page");
const backButton = document.getElementById("back-button");
const detailBackdrop = document.getElementById("detail-backdrop");
const detailTitle = document.getElementById("detail-title");
const detailYear = document.getElementById("detail-year");
const detailRuntime = document.getElementById("detail-runtime");
const detailRating = document.getElementById("detail-rating");
const detailOverview = document.getElementById("detail-overview");
const detailGenres = document.getElementById("detail-genres");
const castList = document.getElementById("cast-list");
const similarRow = document.getElementById("similar-row");
const trailerRow = document.getElementById("trailer-row");
const toast = document.getElementById("toast");

let currentMovies = [];
let currentCategory = "/movie/popular";
let genres = [];
let favorites = loadFavorites();
let toastTimeout = null;

function loadFavorites() {
  const saved = localStorage.getItem("movieAppFavorites");
  try {
    return saved ? JSON.parse(saved) : [];
  } catch (error) {
    console.error("Error parsing favorites from localStorage.", error);
    return [];
  }
}

function saveFavorites() {
  localStorage.setItem("movieAppFavorites", JSON.stringify(favorites));
}

function showLoader(show) {
  loader.classList.toggle("hidden", !show);
}

function showStatus(message, isError = false) {
  statusMessage.textContent = message;
  statusMessage.style.color = isError ? "#ff7a7a" : "var(--muted)";
}

function showToast(message) {
  clearTimeout(toastTimeout);
  toast.textContent = message;
  toast.classList.add("visible");
  toast.classList.remove("hidden");
  toastTimeout = setTimeout(() => {
    toast.classList.remove("visible");
    toast.classList.add("hidden");
  }, 2000);
}

function buildUrl(path, params = {}) {
  const url = new URL(`${BASE_URL}${path}`);
  url.searchParams.set("api_key", API_KEY);
  url.searchParams.set("language", "en-US");
  Object.entries(params).forEach(([key, value]) => url.searchParams.set(key, value));
  return url.toString();
}

async function fetchData(path, params = {}) {
  const response = await fetch(buildUrl(path, params));
  if (!response.ok) {
    throw new Error(`Failed request: ${response.status}`);
  }
  return response.json();
}

async function fetchGenres() {
  try {
    const data = await fetchData("/genre/movie/list");
    genres = data.genres || [];
    populateGenreSelect();
  } catch (error) {
    console.error(error);
    showStatus("Unable to load genre list.", true);
  }
}

function populateGenreSelect() {
  genreSelect.innerHTML = `<option value="">All genres</option>`;
  genres.forEach((genre) => {
    const option = document.createElement("option");
    option.value = genre.id;
    option.textContent = genre.name;
    genreSelect.appendChild(option);
  });
}

function renderSkeletonCards(count = 8) {
  moviesGrid.innerHTML = "";
  const fragment = document.createDocumentFragment();
  for (let i = 0; i < count; i += 1) {
    const skeleton = document.createElement("div");
    skeleton.className = "skeleton-card";
    skeleton.innerHTML = `<div class="skeleton-inner"></div>`;
    fragment.appendChild(skeleton);
  }
  moviesGrid.appendChild(fragment);
}

function getGenreNames(movie) {
  const ids = movie.genre_ids || (movie.genres ? movie.genres.map((genre) => genre.id) : []);
  return genres.filter((genre) => ids.includes(genre.id)).map((genre) => genre.name);
}

function getFilterValues() {
  return {
    genreId: genreSelect.value ? parseInt(genreSelect.value, 10) : null,
    minRating: parseFloat(ratingRange.value) || 0,
    yearFrom: yearFromInput.value ? parseInt(yearFromInput.value, 10) : null,
    yearTo: yearToInput.value ? parseInt(yearToInput.value, 10) : null,
    sortBy: sortSelect.value,
  };
}

function updateFilterBadge() {
  const { genreId, minRating, yearFrom, yearTo, sortBy } = getFilterValues();
  let count = 0;
  if (genreId) count += 1;
  if (minRating > 0) count += 1;
  if (yearFrom) count += 1;
  if (yearTo) count += 1;
  if (sortBy !== "popularity") count += 1;
  filterCount.textContent = count;
  filtersButton.classList.toggle("active", count > 0);
}

function applyFiltersAndSort(movies) {
  const { genreId, minRating, yearFrom, yearTo, sortBy } = getFilterValues();
  let filtered = movies.slice();

  if (genreId) {
    filtered = filtered.filter((movie) => {
      const movieGenres = movie.genre_ids || (movie.genres ? movie.genres.map((genre) => genre.id) : []);
      return movieGenres.includes(genreId);
    });
  }

  if (minRating > 0) {
    filtered = filtered.filter((movie) => (movie.vote_average || 0) >= minRating);
  }

  if (yearFrom) {
    filtered = filtered.filter((movie) => {
      const year = movie.release_date ? parseInt(movie.release_date.slice(0, 4), 10) : null;
      return year ? year >= yearFrom : false;
    });
  }

  if (yearTo) {
    filtered = filtered.filter((movie) => {
      const year = movie.release_date ? parseInt(movie.release_date.slice(0, 4), 10) : null;
      return year ? year <= yearTo : false;
    });
  }

  if (sortBy === "rating") {
    filtered.sort((a, b) => (b.vote_average || 0) - (a.vote_average || 0));
  } else if (sortBy === "release") {
    filtered.sort((a, b) => (b.release_date || "").localeCompare(a.release_date || ""));
  } else {
    filtered.sort((a, b) => (b.popularity || 0) - (a.popularity || 0));
  }

  return filtered;
}

async function loadMovies(endpoint, query = "") {
  currentCategory = endpoint;
  if (!query) {
    moviesHeading.textContent = getCategoryLabel(endpoint);
  }
  renderSkeletonCards(8);
  showLoader(true);
  showStatus("Loading movies...");

  try {
    currentMovies = query ? await fetchMovies(endpoint, query) : await fetchMovies(endpoint);
    renderFilteredMovies();
  } finally {
    showLoader(false);
  }
}

function renderFilteredMovies() {
  updateFilterBadge();
  const filtered = applyFiltersAndSort(currentMovies);
  renderMovies(filtered);
}

async function fetchMovies(endpoint, query = "") {
  try {
    const params = query ? { query, include_adult: "false" } : {};
    const data = await fetchData(endpoint, params);
    return data.results || [];
  } catch (error) {
    console.error(error);
    showStatus("Unable to load movies. Try again later.", true);
    return [];
  }
}

function formatReleaseYear(dateString) {
  return dateString ? dateString.slice(0, 4) : "N/A";
}

function createMovieCard(movie) {
  const card = document.createElement("article");
  card.className = "movie-card";
  card.tabIndex = 0;
  card.setAttribute("data-id", movie.id);

  const posterPath = movie.poster_path
    ? `${IMAGE_BASE}${movie.poster_path}`
    : "https://via.placeholder.com/500x750?text=No+Image";

  const genreNames = getGenreNames(movie).slice(0, 2);
  const genreTags = genreNames.length
    ? genreNames.map((genre) => `<span>${genre}</span>`).join("")
    : "<span>Movie</span>";

  card.innerHTML = `
    <img src="${posterPath}" alt="${movie.title} poster" loading="lazy" />
    <div class="movie-card-overlay">
      <span>⭐ ${movie.vote_average?.toFixed(1) ?? "0.0"}</span>
      ${genreTags}
    </div>
    <div class="movie-card-content">
      <div>
        <h3 class="movie-card-title">${movie.title}</h3>
        <div class="movie-card-meta">
          <span>${formatReleaseYear(movie.release_date)}</span>
          <span>⭐ ${movie.vote_average?.toFixed(1) ?? "0.0"}</span>
        </div>
        <p class="movie-card-overview">${movie.overview || "No overview available."}</p>
      </div>
      <div class="card-actions">
        <button class="favorite-toggle ${isFavorite(movie.id) ? "active" : ""}" aria-label="Toggle favorite" data-movie-id="${movie.id}">
          ${isFavorite(movie.id) ? "♥" : "♡"}
        </button>
        <button class="detail-btn" type="button">Details</button>
      </div>
    </div>
  `;

  const favoriteButton = card.querySelector(".favorite-toggle");
  favoriteButton.classList.toggle("favorited", isFavorite(movie.id));
  favoriteButton.addEventListener("click", (event) => {
    event.stopPropagation();
    toggleFavorite(movie);
    renderFavorites();
    renderFilteredMovies();
  });

  const detailButton = card.querySelector(".detail-btn");
  detailButton.addEventListener("click", async (event) => {
    event.stopPropagation();
    await loadMovieDetail(movie.id);
  });

  card.addEventListener("click", async () => loadMovieDetail(movie.id));
  card.addEventListener("keydown", async (event) => {
    if (event.key === "Enter") await loadMovieDetail(movie.id);
  });

  return card;
}

function renderMovies(movies) {
  moviesGrid.innerHTML = "";

  if (!movies.length) {
    showStatus("No results found.", false);
    return;
  }

  showStatus(`${movies.length} movies found.`);
  const fragment = document.createDocumentFragment();
  movies.forEach((movie) => fragment.appendChild(createMovieCard(movie)));
  moviesGrid.appendChild(fragment);
}

function createFavoriteCard(movie) {
  const card = document.createElement("article");
  card.className = "favorite-card";
  card.innerHTML = `
    <button class="favorite-remove" aria-label="Remove favorite" data-movie-id="${movie.id}">&times;</button>
    <img src="${movie.poster_path ? `${IMAGE_BASE}${movie.poster_path}` : "https://via.placeholder.com/500x750?text=No+Image"}" alt="${movie.title} poster" loading="lazy" />
    <div>
      <h3>${movie.title}</h3>
      <div class="favorite-card-meta">
        <span>⭐ ${movie.vote_average?.toFixed(1) ?? "0.0"}</span>
      </div>
    </div>
  `;

  card.querySelector(".favorite-remove").addEventListener("click", (event) => {
    event.stopPropagation();
    removeFavorite(movie.id);
  });

  card.addEventListener("click", () => loadMovieDetail(movie.id));
  return card;
}

function renderFavorites() {
  favoritesGrid.innerHTML = "";
  const favoriteCount = document.getElementById("favorite-count");
  favoriteCount.textContent = `${favorites.length} favorite${favorites.length === 1 ? "" : "s"}`;

  if (!favorites.length) {
    favoritesGrid.innerHTML = `<p class="empty-message">💫 No favorites yet. Tap the heart to save movies you love.</p>`;
    return;
  }

  const fragment = document.createDocumentFragment();
  favorites.forEach((movie) => fragment.appendChild(createFavoriteCard(movie)));
  favoritesGrid.appendChild(fragment);
}

function removeFavorite(movieId) {
  favorites = favorites.filter((item) => item.id !== movieId);
  saveFavorites();
  renderFavorites();
  renderFilteredMovies();
  showToast("Removed from favorites.");
}

function toggleFavorite(movie) {
  const index = favorites.findIndex((item) => item.id === movie.id);
  if (index >= 0) {
    favorites.splice(index, 1);
    showToast(`${movie.title} removed from favorites.`);
  } else {
    favorites.unshift({
      id: movie.id,
      title: movie.title,
      poster_path: movie.poster_path,
      vote_average: movie.vote_average,
    });
    showToast(`${movie.title} added to favorites.`);
  }
  saveFavorites();
}

function isFavorite(movieId) {
  return favorites.some((item) => item.id === movieId);
}

function showPage(page) {
  if (page === "detail") {
    homePage.classList.add("hidden");
    detailPage.classList.remove("hidden");
    window.scrollTo({ top: 0, behavior: "smooth" });
    return;
  }

  detailPage.classList.add("hidden");
  homePage.classList.remove("hidden");
  window.scrollTo({ top: 0, behavior: "smooth" });
}

function getCategoryLabel(endpoint) {
  switch (endpoint) {
    case "/movie/popular":
      return "Popular Movies";
    case "/movie/top_rated":
      return "Top Rated Movies";
    case "/movie/upcoming":
      return "Upcoming Movies";
    case "/movie/now_playing":
      return "Now Playing Movies";
    default:
      return "Movies";
  }
}

async function loadMovieDetail(movieId) {
  showLoader(true);
  showStatus("Loading movie details...");

  try {
    const [details, credits, similar, videos] = await Promise.all([
      fetchData(`/movie/${movieId}`),
      fetchData(`/movie/${movieId}/credits`),
      fetchData(`/movie/${movieId}/similar`),
      fetchData(`/movie/${movieId}/videos`),
    ]);

    renderMovieDetail(details, credits.cast || [], similar.results || [], videos.results || []);
    showPage("detail");
  } catch (error) {
    console.error(error);
    showStatus("Could not load movie details.", true);
  } finally {
    showLoader(false);
  }
}

function renderMovieDetail(details, cast, similarMovies, videos) {
  detailBackdrop.style.backgroundImage = details.backdrop_path
    ? `url(${IMAGE_BASE}${details.backdrop_path})`
    : "url(https://via.placeholder.com/1200x650?text=No+Backdrop)";
  detailTitle.textContent = details.title;
  detailYear.textContent = details.release_date ? details.release_date.slice(0, 4) : "N/A";
  detailRuntime.textContent = details.runtime ? `${details.runtime} min` : "Runtime unavailable";
  detailRating.textContent = `Rating: ${details.vote_average?.toFixed(1) ?? "N/A"} / 10`;
  detailOverview.textContent = details.overview || "No summary available.";
  detailGenres.innerHTML = details.genres && details.genres.length
    ? details.genres.map((genre) => `<span class="genre-chip">${genre.name}</span>`).join("")
    : `<span class="genre-chip">No genres</span>`;

  castList.innerHTML = cast.length
    ? cast.slice(0, 5).map((member) => `
      <div class="cast-card">
        <img src="${member.profile_path ? `${IMAGE_BASE}${member.profile_path}` : "https://via.placeholder.com/300x450?text=No+Image"}" alt="${member.name}" />
        <p>${member.name}</p>
      </div>
    `).join("")
    : `<p class="empty-message">No cast information available.</p>`;

  similarRow.innerHTML = similarMovies.length
    ? similarMovies.slice(0, 8).map((movie) => `
      <button class="similar-card" type="button" data-movie-id="${movie.id}">
        <img src="${movie.poster_path ? `${IMAGE_BASE}${movie.poster_path}` : "https://via.placeholder.com/300x450?text=No+Image"}" alt="${movie.title}" />
        <p>${movie.title}</p>
      </button>
    `).join("")
    : `<p class="empty-message">No similar movies to show.</p>`;

  const trailer = videos.find((video) => video.site === "YouTube" && video.type === "Trailer") || videos.find((video) => video.site === "YouTube");
  if (trailer) {
    trailerRow.innerHTML = `<iframe src="https://www.youtube.com/embed/${trailer.key}" allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture" allowfullscreen></iframe>`;
  } else {
    trailerRow.innerHTML = `<a href="https://www.youtube.com/results?search_query=${encodeURIComponent(details.title + " trailer")}" target="_blank" rel="noopener">Watch trailer on YouTube</a>`;
  }

  similarRow.querySelectorAll(".similar-card").forEach((button) => {
    button.addEventListener("click", () => loadMovieDetail(button.dataset.movieId));
  });
}

searchForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  const query = searchInput.value.trim();
  if (!query) return;

  await loadMovies("/search/movie", query);
});

clearSearchButton.addEventListener("click", async () => {
  searchInput.value = "";
  await loadMovies(currentCategory);
  showStatus("Showing current category.");
});

Array.from(categoryTabs).forEach((tab) => {
  tab.addEventListener("click", async () => {
    categoryTabs.forEach((item) => item.classList.remove("active"));
    tab.classList.add("active");
    await loadMovies(tab.dataset.endpoint);
  });
});

[genreSelect, ratingRange, yearFromInput, yearToInput, sortSelect].forEach((input) => {
  input.addEventListener("change", renderFilteredMovies);
});

ratingRange.addEventListener("input", () => {
  ratingValue.textContent = ratingRange.value;
  renderFilteredMovies();
});

backButton.addEventListener("click", () => showPage("home"));

window.addEventListener("keydown", (event) => {
  if (event.key === "Escape" && !detailPage.classList.contains("hidden")) {
    showPage("home");
  }
});

async function initialize() {
  await fetchGenres();
  await loadMovies(currentCategory);
  renderFavorites();
  updateFilterBadge();
  showPage("home");
}

initialize();
