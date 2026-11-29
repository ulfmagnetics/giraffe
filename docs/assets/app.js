// Client-side search and filtering for Giraffe music portfolio

(function() {
    'use strict';

    // Wait for DOM to be ready
    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', init);
    } else {
        init();
    }

    function init() {
        // Only run on index page
        const trackGrid = document.getElementById('track-grid');
        if (!trackGrid) return;

        const searchInput = document.getElementById('search');
        const tagFiltersContainer = document.getElementById('tag-filters');
        const noResults = document.getElementById('no-results');
        const trackCards = Array.from(document.querySelectorAll('.track-card'));

        // Extract all unique tags from tracks
        const allTags = new Set();
        trackCards.forEach(card => {
            const tags = card.dataset.tags;
            if (tags) {
                tags.split(',').forEach(tag => allTags.add(tag.trim()));
            }
        });

        // Create tag filter buttons
        const sortedTags = Array.from(allTags).sort();
        sortedTags.forEach(tag => {
            const button = document.createElement('button');
            button.className = 'tag tag-filter';
            button.textContent = tag;
            button.dataset.tag = tag;
            button.addEventListener('click', () => {
                button.classList.toggle('active');
                filterTracks();
                writeUrlState();
            });
            tagFiltersContainer.appendChild(button);
        });

        // Sort toggle
        const sortToggle = document.getElementById('sort-toggle');
        if (sortToggle) {
            sortToggle.addEventListener('click', function() {
                setSortOrder(this.dataset.order === 'desc' ? 'asc' : 'desc');
                writeUrlState();
            });
        }

        function setSortOrder(order) {
            if (sortToggle) {
                sortToggle.dataset.order = order;
                sortToggle.textContent = order === 'desc' ? 'Newest first \u2193' : 'Oldest first \u2191';
            }
            sortTracks(order);
        }

        // Keep sort order, selected tags and search text in the query string
        // (?sort=oldest&tags=maths,popple&q=juno) so a reload or a shared
        // link shows the same view. Defaults are left out of the URL.
        function writeUrlState() {
            const params = new URLSearchParams(window.location.search);
            const order = sortToggle ? sortToggle.dataset.order : 'desc';
            const tags = Array.from(document.querySelectorAll('.tag-filter.active')).map(btn => btn.dataset.tag);
            const query = searchInput ? searchInput.value.trim() : '';

            if (order === 'asc') params.set('sort', 'oldest'); else params.delete('sort');
            if (tags.length) params.set('tags', tags.join(',')); else params.delete('tags');
            if (query) params.set('q', query); else params.delete('q');

            const search = params.toString().replace(/%2C/gi, ',');
            const url = window.location.pathname + (search ? '?' + search : '') + window.location.hash;
            try {
                history.replaceState(history.state, '', url);
            } catch (e) { /* e.g. some file:// contexts: just don't persist */ }
        }

        function readUrlState() {
            const params = new URLSearchParams(window.location.search);

            const sort = params.get('sort');
            if (sort === 'oldest' || sort === 'asc') setSortOrder('asc');

            const tags = (params.get('tags') || '').split(',').map(t => t.trim()).filter(Boolean);
            tags.forEach(tag => {
                const btn = Array.from(tagFiltersContainer.querySelectorAll('.tag-filter'))
                    .find(b => b.dataset.tag === tag);
                if (btn) btn.classList.add('active');  // unknown tags are ignored
            });

            const query = params.get('q');
            if (query && searchInput) searchInput.value = query;

            filterTracks();
        }

        function sortTracks(order) {
            const sorted = trackCards.slice().sort(function(a, b) {
                const dateA = a.dataset.date || '';
                const dateB = b.dataset.date || '';
                return order === 'asc' ? dateA.localeCompare(dateB) : dateB.localeCompare(dateA);
            });
            sorted.forEach(function(card) {
                trackGrid.appendChild(card);
            });
        }

        // Event listeners
        if (searchInput) {
            searchInput.addEventListener('input', () => {
                filterTracks();
                writeUrlState();
            });
        }

        // Filter function
        function filterTracks() {
            const searchTerm = searchInput ? searchInput.value.toLowerCase() : '';
            const activeTagButtons = document.querySelectorAll('.tag-filter.active');
            const activeTags = Array.from(activeTagButtons).map(btn => btn.dataset.tag);

            let visibleCount = 0;

            trackCards.forEach(card => {
                let visible = true;

                // Filter by search term (title, category, year)
                if (searchTerm) {
                    const title = card.dataset.title || '';
                    const category = card.dataset.category || '';
                    const year = card.dataset.year || '';
                    const tags = card.dataset.tags || '';

                    const searchableText = `${title} ${category} ${year} ${tags}`.toLowerCase();
                    if (!searchableText.includes(searchTerm)) {
                        visible = false;
                    }
                }

                // Filter by active tags (AND logic - track must have all active tags)
                if (activeTags.length > 0) {
                    const trackTags = card.dataset.tags ? card.dataset.tags.split(',').map(t => t.trim()) : [];
                    const hasAllTags = activeTags.every(tag => trackTags.includes(tag));
                    if (!hasAllTags) {
                        visible = false;
                    }
                }

                // Show/hide card
                if (visible) {
                    card.classList.remove('hidden');
                    visibleCount++;
                } else {
                    card.classList.add('hidden');
                }
            });

            // Show "no results" message if needed
            if (noResults) {
                noResults.style.display = visibleCount === 0 ? 'block' : 'none';
            }
        }

        // Add CSS for active tag filters
        const style = document.createElement('style');
        style.textContent = `
            .tag-filter {
                cursor: pointer;
                transition: all 0.2s;
                border: 1px solid transparent;
            }
            .tag-filter:hover {
                background: var(--border);
                border-color: var(--secondary-color);
            }
            .tag-filter.active {
                background: var(--primary-color);
                color: white;
                border-color: var(--primary-color);
            }
        `;
        document.head.appendChild(style);

        readUrlState();

        initPlayer(trackGrid);
    }

    // Queue player for the index page. The queue is always "the playable
    // cards currently visible in the grid, in display order", read fresh
    // whenever we need it, so sorting and filtering just work.
    function initPlayer(trackGrid) {
        const bar = document.getElementById('player-bar');
        const audio = document.getElementById('player-audio');
        if (!bar || !audio) return;

        const toggleBtn = document.getElementById('player-toggle');
        const prevBtn = document.getElementById('player-prev');
        const nextBtn = document.getElementById('player-next');
        const coverEl = document.getElementById('player-cover');
        const titleEl = document.getElementById('player-title');
        const timeEl = document.getElementById('player-time');
        const progress = document.getElementById('player-progress');
        const progressFill = document.getElementById('player-progress-fill');
        const volumeWrap = document.getElementById('player-volume');
        const muteBtn = document.getElementById('player-mute');
        const volumeSlider = document.getElementById('player-volume-slider');

        let currentCard = null;

        function queue() {
            return Array.from(trackGrid.querySelectorAll('.track-card'))
                .filter(card => card.dataset.mp3 && !card.classList.contains('hidden'));
        }

        function cardTitle(card) {
            const link = card.querySelector('.track-title a');
            return link ? link.textContent.trim() : '';
        }

        function formatTime(seconds) {
            if (!isFinite(seconds) || seconds < 0) return '0:00';
            const m = Math.floor(seconds / 60);
            const s = Math.floor(seconds % 60);
            return m + ':' + String(s).padStart(2, '0');
        }

        function syncPlayingState() {
            const playing = !audio.paused && !audio.ended;
            bar.classList.toggle('is-playing', playing);
            toggleBtn.setAttribute('aria-label', playing ? 'Pause' : 'Play');
            trackGrid.querySelectorAll('.track-card').forEach(card => {
                const isCurrent = card === currentCard;
                card.classList.toggle('is-current', isCurrent);
                card.classList.toggle('is-playing', isCurrent && playing);
                const btn = card.querySelector('.play-btn');
                if (btn) {
                    btn.setAttribute('aria-label', (isCurrent && playing ? 'Pause ' : 'Play ') + cardTitle(card));
                }
            });
            if ('mediaSession' in navigator) {
                navigator.mediaSession.playbackState = playing ? 'playing' : 'paused';
            }
        }

        function playCard(card) {
            if (!card) return;
            currentCard = card;
            audio.src = card.dataset.mp3;
            audio.play().catch(() => syncPlayingState());

            const title = cardTitle(card);
            const img = card.querySelector('.track-cover img');
            coverEl.src = img ? img.src : '';
            titleEl.textContent = title;
            titleEl.href = card.dataset.href;
            timeEl.textContent = '0:00 / 0:00';
            progressFill.style.width = '0%';

            bar.hidden = false;
            document.body.classList.add('has-player');

            if ('mediaSession' in navigator && window.MediaMetadata) {
                navigator.mediaSession.metadata = new MediaMetadata({
                    title: title,
                    artist: document.title,
                    artwork: img ? [{ src: img.src }] : []
                });
            }
            syncPlayingState();
        }

        function step(offset) {
            const q = queue();
            if (q.length === 0) return;
            let index = q.indexOf(currentCard);
            if (index === -1) {
                // Current track was filtered out: start from the top (or bottom)
                playCard(offset > 0 ? q[0] : q[q.length - 1]);
                return;
            }
            const target = q[index + offset];
            if (target) {
                playCard(target);
            } else if (offset > 0) {
                // End of the queue: stop on the last track
                audio.pause();
                audio.currentTime = 0;
            }
        }

        function previous() {
            // Like most players: restart the track unless we're near its start
            if (audio.currentTime > 3) {
                audio.currentTime = 0;
            } else {
                step(-1);
            }
        }

        function togglePlay() {
            if (!currentCard) {
                playCard(queue()[0]);
            } else if (audio.paused) {
                audio.play().catch(() => syncPlayingState());
            } else {
                audio.pause();
            }
        }

        // Play buttons on the cards
        trackGrid.addEventListener('click', e => {
            const btn = e.target.closest('.play-btn');
            if (!btn) return;
            e.preventDefault();
            e.stopPropagation();
            const card = btn.closest('.track-card');
            if (card === currentCard) {
                togglePlay();
            } else {
                playCard(card);
            }
        });

        toggleBtn.addEventListener('click', togglePlay);
        prevBtn.addEventListener('click', previous);
        nextBtn.addEventListener('click', () => step(1));

        audio.addEventListener('play', syncPlayingState);
        audio.addEventListener('pause', syncPlayingState);
        audio.addEventListener('ended', () => step(1));
        audio.addEventListener('error', () => {
            // Skip tracks whose audio can't load rather than stalling the queue
            if (audio.getAttribute('src')) step(1);
        });

        audio.addEventListener('timeupdate', () => {
            const pct = audio.duration ? (audio.currentTime / audio.duration) * 100 : 0;
            progressFill.style.width = pct + '%';
            progress.setAttribute('aria-valuenow', Math.round(pct));
            timeEl.textContent = formatTime(audio.currentTime) + ' / ' + formatTime(audio.duration);
        });

        function seekTo(fraction) {
            if (!audio.duration) return;
            audio.currentTime = Math.min(Math.max(fraction, 0), 1) * audio.duration;
        }

        progress.addEventListener('click', e => {
            const rect = progress.getBoundingClientRect();
            seekTo((e.clientX - rect.left) / rect.width);
        });

        progress.addEventListener('keydown', e => {
            if (!audio.duration) return;
            if (e.key === 'ArrowLeft') { audio.currentTime = Math.max(0, audio.currentTime - 5); e.preventDefault(); }
            if (e.key === 'ArrowRight') { audio.currentTime = Math.min(audio.duration, audio.currentTime + 5); e.preventDefault(); }
        });

        if ('mediaSession' in navigator) {
            navigator.mediaSession.setActionHandler('play', togglePlay);
            navigator.mediaSession.setActionHandler('pause', togglePlay);
            navigator.mediaSession.setActionHandler('previoustrack', previous);
            navigator.mediaSession.setActionHandler('nexttrack', () => step(1));
        }

        initVolume();

        function initVolume() {
            if (!volumeWrap || !muteBtn || !volumeSlider) return;

            // iOS ignores audio.volume (hardware buttons only), so hide the
            // slider there and keep just the mute button.
            const probe = document.createElement('audio');
            probe.volume = 0.5;
            if (probe.volume !== 0.5) volumeWrap.classList.add('no-slider');

            // Remember the level between visits (per browser; optional)
            try {
                const saved = parseFloat(localStorage.getItem('giraffe-volume'));
                if (saved >= 0 && saved <= 1) audio.volume = saved;
                audio.muted = localStorage.getItem('giraffe-muted') === '1';
            } catch (e) { /* storage unavailable: use defaults */ }

            function render() {
                const level = audio.muted ? 0 : audio.volume;
                volumeSlider.value = level;
                volumeSlider.style.setProperty('--vol', (level * 100) + '%');
                volumeSlider.setAttribute('aria-valuetext', Math.round(level * 100) + '%');
                volumeWrap.classList.toggle('is-muted', level === 0);
                volumeWrap.classList.toggle('is-low', level > 0 && level < 0.5);
                muteBtn.setAttribute('aria-label', level === 0 ? 'Unmute' : 'Mute');
                try {
                    localStorage.setItem('giraffe-volume', String(audio.volume));
                    localStorage.setItem('giraffe-muted', audio.muted ? '1' : '0');
                } catch (e) { /* ignore */ }
            }

            volumeSlider.addEventListener('input', () => {
                const v = parseFloat(volumeSlider.value);
                audio.volume = v;
                audio.muted = v === 0;
            });

            muteBtn.addEventListener('click', () => {
                if (audio.muted || audio.volume === 0) {
                    if (audio.volume === 0) audio.volume = 0.5;
                    audio.muted = false;
                } else {
                    audio.muted = true;
                }
            });

            audio.addEventListener('volumechange', render);
            render();
        }
    }

    // Image Carousel (for track detail pages)
    function initCarousel() {
        const carousel = document.querySelector('[data-carousel]');
        if (!carousel) return;

        const images = carousel.querySelectorAll('.carousel-image');
        const dots = carousel.querySelectorAll('.carousel-dot');
        const prevBtn = carousel.querySelector('.carousel-prev');
        const nextBtn = carousel.querySelector('.carousel-next');
        let currentIndex = 0;

        function showImage(index) {
            // Wrap around
            if (index < 0) index = images.length - 1;
            if (index >= images.length) index = 0;

            // Update images
            images.forEach((img, i) => {
                img.classList.toggle('active', i === index);
            });

            // Update dots
            dots.forEach((dot, i) => {
                dot.classList.toggle('active', i === index);
            });

            currentIndex = index;
        }

        // Navigation buttons
        if (prevBtn) {
            prevBtn.addEventListener('click', () => showImage(currentIndex - 1));
        }

        if (nextBtn) {
            nextBtn.addEventListener('click', () => showImage(currentIndex + 1));
        }

        // Dot navigation
        dots.forEach((dot, index) => {
            dot.addEventListener('click', () => showImage(index));
        });

        // Keyboard navigation
        document.addEventListener('keydown', (e) => {
            if (e.key === 'ArrowLeft') showImage(currentIndex - 1);
            if (e.key === 'ArrowRight') showImage(currentIndex + 1);
        });
    }

    // Initialize carousel if on track page
    initCarousel();

    // Lightbox functionality
    function initLightbox() {
        const lightbox = document.getElementById('lightbox');
        const lightboxImage = document.getElementById('lightbox-image');
        if (!lightbox || !lightboxImage) return;

        const closeBtn = lightbox.querySelector('.lightbox-close');
        const prevBtn = lightbox.querySelector('.lightbox-prev');
        const nextBtn = lightbox.querySelector('.lightbox-next');

        // Get all clickable images
        const images = Array.from(document.querySelectorAll('.track-cover-large img, .carousel-image'));
        let currentLightboxIndex = 0;

        function openLightbox(index) {
            currentLightboxIndex = index;
            const imgSrc = images[index].src;
            lightboxImage.src = imgSrc;
            lightboxImage.alt = images[index].alt;

            lightbox.style.display = 'flex';
            // Trigger reflow for animation
            setTimeout(() => lightbox.classList.add('active'), 10);

            // Prevent body scroll
            document.body.style.overflow = 'hidden';
        }

        function closeLightbox() {
            lightbox.classList.remove('active');
            setTimeout(() => {
                lightbox.style.display = 'none';
                document.body.style.overflow = '';
            }, 300);
        }

        function showLightboxImage(index) {
            if (index < 0) index = images.length - 1;
            if (index >= images.length) index = 0;

            currentLightboxIndex = index;
            lightboxImage.src = images[index].src;
            lightboxImage.alt = images[index].alt;
        }

        // Click on images to open lightbox
        images.forEach((img, index) => {
            img.addEventListener('click', (e) => {
                // Don't open lightbox if clicking carousel buttons
                if (e.target.closest('.carousel-btn')) return;
                openLightbox(index);
            });
        });

        // Close lightbox
        if (closeBtn) {
            closeBtn.addEventListener('click', closeLightbox);
        }

        // Click outside image to close
        lightbox.addEventListener('click', (e) => {
            if (e.target === lightbox || e.target === lightboxImage) {
                closeLightbox();
            }
        });

        // Navigation buttons in lightbox
        if (prevBtn) {
            prevBtn.addEventListener('click', (e) => {
                e.stopPropagation();
                showLightboxImage(currentLightboxIndex - 1);
            });
        }

        if (nextBtn) {
            nextBtn.addEventListener('click', (e) => {
                e.stopPropagation();
                showLightboxImage(currentLightboxIndex + 1);
            });
        }

        // Keyboard navigation
        document.addEventListener('keydown', (e) => {
            if (lightbox.style.display === 'none') return;

            if (e.key === 'Escape') {
                closeLightbox();
            } else if (e.key === 'ArrowLeft' && images.length > 1) {
                showLightboxImage(currentLightboxIndex - 1);
            } else if (e.key === 'ArrowRight' && images.length > 1) {
                showLightboxImage(currentLightboxIndex + 1);
            }
        });
    }

    // Initialize lightbox
    initLightbox();
})();
