document.addEventListener('DOMContentLoaded', function () {
    const trigger = InitPluginSuiteLiveSearch?.trigger || {};
    const input = document.querySelector('input[name="s"]');

    if (!input && trigger.input_focus && !trigger.triple_click && !trigger.ctrl_slash) return;

    let modalInitialized = false;
    let modal, overlay, resultsContainer, closeButton, inputSearch, hiddenUrl, suggestionBox;

    const isMobile = /Mobi|Android/i.test(navigator.userAgent);
    const delay = isMobile ? (InitPluginSuiteLiveSearch.debounce * 1.5) : InitPluginSuiteLiveSearch.debounce;

    function renderSuggestions() {
        const keywords = (InitPluginSuiteLiveSearch.suggested || []).filter(k => k.trim().length);
        if (!keywords.length) {
            suggestionBox.remove();
            return;
        }

        suggestionBox.innerHTML = keywords.map(keyword => 
            `<span class="ils-suggest-pill" role="button" tabindex="0">${keyword}</span>`
        ).join('');

        suggestionBox.style.display = 'flex';

        suggestionBox.querySelectorAll('.ils-suggest-pill').forEach(pill => {
            pill.addEventListener('click', () => {
                inputSearch.value = pill.textContent;
                inputSearch.dispatchEvent(new Event('input'));
                inputSearch.focus();
                handleSearch();
            });
        });
    }

    function createModal() {
        modal = document.createElement('div');
        modal.id = 'ils-modal';

        const theme = (window.InitPluginSuiteLiveSearchConfig && window.InitPluginSuiteLiveSearchConfig.theme) || '';
        if (theme === 'dark') modal.classList.add('dark');
        if (theme === 'light') modal.classList.add('light');
        if (theme === 'auto') {
            if (window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches) {
                modal.classList.add('dark');
            }
        }

        modal.innerHTML = `
            <div class="ils-overlay"></div>
            <div class="ils-content">
                <button class="ils-search"><svg width="20" height="20" viewBox="0 0 20 20"><circle fill="none" stroke="currentColor" stroke-width="1.1" cx="9" cy="9" r="7"></circle><path fill="none" stroke="currentColor" stroke-width="1.1" d="M14,14 L18,18 L14,14 Z"></path></svg></button>
                <button class="ils-close"><svg width="20" height="20" viewBox="0 0 24 24"><path d="m21 21-9-9m0 0L3 3m9 9 9-9m-9 9-9 9" stroke="currentColor" stroke-width="1.1" stroke-linecap="round" stroke-linejoin="round"/></svg></button>
                <input type="text" class="ils-input" placeholder="${InitPluginSuiteLiveSearch.i18n.placeholder}" aria-label="Search input" maxlength="100" />
                <input type="hidden" class="ils-hidden-url" />
                <div class="ils-suggestions" role="region" aria-label="Search suggestions"></div>
                <div class="ils-results" aria-label="Search Results"></div>
            </div>
        `;
        document.body.appendChild(modal);

        overlay = modal.querySelector('.ils-overlay');
        closeButton = modal.querySelector('.ils-close');
        resultsContainer = modal.querySelector('.ils-results');
        inputSearch = modal.querySelector('.ils-input');
        btnSearch = modal.querySelector('.ils-search');
        hiddenUrl = modal.querySelector('.ils-hidden-url');

        btnSearch.addEventListener('click', () => {
            if (btnSearch.classList.contains('ils-clear-active')) {
                inputSearch.value = '';
                inputSearch.dispatchEvent(new Event('input'));
                inputSearch.focus();
            }
        });

        const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
        if (SpeechRecognition && InitPluginSuiteLiveSearch.enable_voice) {
            const voiceBtn = document.createElement('button');
            voiceBtn.className = 'ils-voice';
            voiceBtn.innerHTML = '<svg width="20" height="20" viewBox="0 0 1920 1920" fill="currentColor"><path d="M960.3 96.8a339 339 0 0 0-338.8 338.9v484c0 187 152 339 338.8 339s338.9-152 338.9-339v-484c0-186.9-152-338.9-338.9-338.9M427.8 710v233.4c0 293.6 239 532.5 532.5 532.5 293.6 0 532.5-239 532.5-532.5V710h96.8v233.4a630 630 0 0 1-580.9 627.5v252.3h242v96.8H670v-96.8h242v-252.3a630 630 0 0 1-581-627.5V710zM960.3 0A436 436 0 0 1 1396 435.7v484a436 436 0 0 1-435.7 435.7 436 436 0 0 1-435.7-435.6V435.7A436 436 0 0 1 960.3 0" fill-rule="evenodd"/></svg>';
            inputSearch.insertAdjacentElement('beforebegin', voiceBtn);

            const recognition = new SpeechRecognition();
            const langMap = {
                vi: 'vi-VN',
                en: 'en-US',
                fr: 'fr-FR',
                ja: 'ja-JP',
            };

            const htmlLang = (document.documentElement.lang || 'vi').replace('_', '-').toLowerCase();
            recognition.lang = langMap[htmlLang] || (htmlLang.includes('-') ? htmlLang : `${htmlLang}-VN`);
            recognition.interimResults = false;

            recognition.onresult = function(event) {
                const text = event.results[0][0].transcript;
                inputSearch.value = text;
                sessionStorage.setItem('ils-term', text);
                handleSearch();
            };

            recognition.onerror = function(event) {
                console.warn('Voice recognition error:', event.error);
            };

            voiceBtn.addEventListener('click', () => {
                try {
                    recognition.start();
                } catch (e) {
                    console.warn('Speech recognition already started.');
                }
            });
        }

        overlay.addEventListener('click', closeModal);
        closeButton.addEventListener('click', closeModal);
        document.addEventListener('keydown', e => {
            if (e.key === 'Escape') closeModal();
        });

        resultsContainer.addEventListener('click', (e) => {
            const target = e.target.closest('.ils-item');
            if (target && window.innerWidth < 768) {
                closeModal();
            }
        });

        inputSearch.addEventListener('input', debounce(() => {
            sessionStorage.setItem('ils-term', inputSearch.value.trim());
            handleSearch();
        }, delay));

        inputSearch.addEventListener('input', () => {
            const term = inputSearch.value.trim();

            if (term.length) {
                btnSearch.classList.add('ils-clear-active');
                btnSearch.innerHTML = '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round"><path d="M3 9h18v11h-9"/><path d="M8 4 3 9l5 5"/></svg>';
            } else {
                btnSearch.classList.remove('ils-clear-active');
                btnSearch.innerHTML = `<svg width="20" height="20" viewBox="0 0 20 20"><circle fill="none" stroke="currentColor" stroke-width="1.1" cx="9" cy="9" r="7"></circle><path fill="none" stroke="currentColor" stroke-width="1.1" d="M14,14 L18,18 L14,14 Z"></path></svg>`;
            }
        });

        modalInitialized = true;

        let selectedIndex = -1;
        let resultItems = [];

        inputSearch.addEventListener("keydown", function (e) {
            const term = inputSearch.value.trim();
            resultItems = Array.from(resultsContainer.querySelectorAll('.ils-item'));

            if (e.key === "Enter") {
                e.preventDefault();

                if (hiddenUrl.value) {
                    window.location.href = hiddenUrl.value;
                } else if (term.length >= 2) {
                    window.location.href = "/?s=" + encodeURIComponent(term);
                }
            }

            if (resultItems.length === 0) return;

            if (e.key === "ArrowDown") {
                e.preventDefault();
                selectedIndex = (selectedIndex + 1) % resultItems.length;
                updateSelection();
            }

            if (e.key === "ArrowUp") {
                e.preventDefault();
                selectedIndex = (selectedIndex - 1 + resultItems.length) % resultItems.length;
                updateSelection();
            }
        });

        function updateSelection() {
            resultItems.forEach((item, index) => {
                if (index === selectedIndex) {
                    item.classList.add("active");
                    item.setAttribute("aria-selected", "true");
                    const title = item.getAttribute("data-title");
                    const url = item.getAttribute("data-url");
                    inputSearch.value = title;
                    hiddenUrl.value = url;
                } else {
                    item.classList.remove("active");
                    item.setAttribute("aria-selected", "false");
                }
            });
        }

        suggestionBox = modal.querySelector('.ils-suggestions');

        renderSuggestions();

    }

    function openModal() {
        if (!modalInitialized) createModal();
        modal.classList.add('open');
        setTimeout(() => {
            const saved = sessionStorage.getItem('ils-term');
            if (saved) {
                inputSearch.value = saved + ' ';
                inputSearch.select();
            }
            inputSearch.focus();
        }, 100);
    }

    function closeModal() {
        modal.classList.remove('open');
        resultsContainer.innerHTML = '';
        inputSearch.value = '';
        hiddenUrl.value = '';
        suggestionBox.style.display = 'flex';
    }

    function parseSlashCommand(term) {
        const parts = term.slice(1).trim().split(/\s+/);
        const cmd = parts[0]?.toLowerCase();
        const arg = parts.slice(1).join(' ');

        if (!cmd) return false;

        if (cmd === 'clear') {
            try {
                localStorage.clear();
                showMessage(InitPluginSuiteLiveSearch.i18n.cache_cleared);
            } catch (e) {
                showMessage(InitPluginSuiteLiveSearch.i18n.cache_failed);
            }
            return true;
        }

        if (cmd === 'reset') {
            inputSearch.value = '';
            inputSearch.dispatchEvent(new Event('input'));
            inputSearch.focus();
            return true;
        }

        if (cmd === 'help') {
            const helpList = Object.entries(InitPluginSuiteLiveSearch.commands || {}).map(([key, val]) => {
                return `<li><code class="ils-command">/${key}</code> – ${val}</li>`;
            }).join('');
            const helpMessage = `<p><strong>${InitPluginSuiteLiveSearch.i18n.supported_commands}</strong></p><ul>${helpList}</ul>`;
            showMessage(helpMessage);

            modal.addEventListener('click', function (e) {
                const code = e.target.closest('.ils-command');
                if (code) {
                    const command = code.textContent.trim();
                    inputSearch.value = command + ' ';
                    inputSearch.dispatchEvent(new Event('input'));
                    inputSearch.focus();
                    handleSearch();
                }
            });

            return true;
        }

        if (cmd === 'id' && /^\d+$/.test(arg)) {
            const id = parseInt(arg, 10);
            fetch(`${InitPluginSuiteLiveSearch.api.replace(/\/search$/, '')}/id/${id}`)
                .then(res => {
                    if (!res.ok) throw new Error();
                    return res.json();
                })
                .then(post => {
                    if (post && post.url) {
                        window.location.href = post.url;
                    } else {
                        console.warn('[Init Live Search] Post not found.');
                    }
                })
                .catch(() => {
                    console.error('[Init Live Search] Error fetching post info.');
                });
            return true;
        }

        if (cmd === 'recent') {
            const cacheKey = `ils-cache-/recent`;

            if (InitPluginSuiteLiveSearch.use_cache) {
                const cached = localStorage.getItem(cacheKey);
                if (cached) {
                    renderResults(JSON.parse(cached));
                    return true;
                }
            }

            fetch(`${InitPluginSuiteLiveSearch.api.replace('/search', '/recent')}`)
                .then(res => {
                    if (!res.ok) throw new Error('Failed to fetch');
                    return res.json();
                })
                .then(data => {
                    if (!Array.isArray(data) || data.length === 0) {
                        showMessage(InitPluginSuiteLiveSearch.i18n.no_results);
                        return;
                    }
                    if (InitPluginSuiteLiveSearch.use_cache) {
                        localStorage.setItem(cacheKey, JSON.stringify(data));
                    }
                    renderResults(data);
                })
                .catch(() => {
                    showMessage(InitPluginSuiteLiveSearch.i18n.error);
                });

            return true;
        }

        if (cmd === 'popular') {
            const cacheKey = 'ils-cache-popular';

            if (InitPluginSuiteLiveSearch.use_cache) {
                const cached = localStorage.getItem(cacheKey);
                if (cached) {
                    try {
                        const data = JSON.parse(cached);
                        renderResults(data);
                        return true;
                    } catch (e) {
                        localStorage.removeItem(cacheKey);
                    }
                }
            }

            const endpoint = `${location.origin}/wp-json/initvico/v1/top?number=10&fields=full`;

            fetch(endpoint)
                .then(res => {
                    if (!res.ok) throw new Error('not-supported');
                    return res.json();
                })
                .then(posts => {
                    if (!Array.isArray(posts) || posts.length === 0) {
                        showMessage(InitPluginSuiteLiveSearch.i18n.no_results);
                        return;
                    }

                    const data = posts.map(post => ({
                        title: post.title,
                        url: post.url,
                        type: post.type || '',
                        thumb: (typeof post.thumbnail === 'undefined' ? (post.thumb || InitPluginSuiteLiveSearch.default_thumb) : post.thumbnail),
                        date: post.date || '',
                        category: post.category || ''
                    }));

                    if (InitPluginSuiteLiveSearch.use_cache) {
                        localStorage.setItem(cacheKey, JSON.stringify(data));
                    }

                    renderResults(data);
                })
                .catch(err => {
                    if (err.message === 'not-supported') {
                        showMessage(InitPluginSuiteLiveSearch.i18n.popular_not_supported);
                    } else {
                        showMessage(InitPluginSuiteLiveSearch.i18n.error);
                    }
                });

            return true;
        }

        if (cmd === 'related') {
            const pageTitle = document.title.trim();
            if (!pageTitle) {
                showMessage(InitPluginSuiteLiveSearch.i18n.no_results);
                return true;
            }

            const cacheKey = `ils-cache-related-${pageTitle}`;
            if (InitPluginSuiteLiveSearch.use_cache) {
                const cached = localStorage.getItem(cacheKey);
                if (cached) {
                    try {
                        renderResults(JSON.parse(cached));
                        return true;
                    } catch (e) {
                        localStorage.removeItem(cacheKey);
                    }
                }
            }

            const endpoint = `${InitPluginSuiteLiveSearch.api.replace('/search', '/related')}?title=${encodeURIComponent(document.title)}&exclude=${InitPluginSuiteLiveSearch.post_id || 0}`;
            fetch(endpoint)
                .then(res => res.json())
                .then(data => {
                    if (!Array.isArray(data) || data.length === 0) {
                        showMessage(InitPluginSuiteLiveSearch.i18n.no_results);
                        return;
                    }

                    if (InitPluginSuiteLiveSearch.use_cache) {
                        localStorage.setItem(cacheKey, JSON.stringify(data));
                    }

                    renderResults(data);
                })
                .catch(() => {
                    showMessage(InitPluginSuiteLiveSearch.i18n.error);
                });

            return true;
        }

        if (cmd === 'read') {
            const prefix = 'init_rp_';
            const keys = Object.keys(localStorage)
                .filter(k => k.startsWith(prefix))
                .reverse()
                .slice(0, 10);

            if (!keys.length) {
                showMessage(InitPluginSuiteLiveSearch.i18n.no_results);
                return true;
            }

            const postIds = keys
                .map(k => parseInt(k.replace(prefix, ''), 10))
                .filter(id => id > 0);

            if (!postIds.length) {
                showMessage(InitPluginSuiteLiveSearch.i18n.no_results);
                return true;
            }

            const endpoint = InitPluginSuiteLiveSearch.api.replace('/search', '/read');
            fetch(endpoint + '?ids=' + postIds.join(','))
                .then(res => res.json())
                .then(data => {
                    if (!Array.isArray(data) || data.length === 0) {
                        showMessage(InitPluginSuiteLiveSearch.i18n.no_results);
                        return;
                    }
                    renderResults(data);
                })
                .catch(() => {
                    showMessage(InitPluginSuiteLiveSearch.i18n.error);
                });

            return true;
        }

        if (cmd === 'random') {
            const endpoint = InitPluginSuiteLiveSearch.api.replace('/search', '/random');
            fetch(endpoint)
                .then(res => res.json())
                .then(post => {
                    if (post && post.url) {
                        window.location.href = post.url;
                    } else {
                        showMessage(InitPluginSuiteLiveSearch.i18n.no_results);
                    }
                })
                .catch(() => {
                    showMessage(InitPluginSuiteLiveSearch.i18n.error);
                });
            return true;
        }

        if (cmd === 'categories' || cmd === 'tags') {
            const taxonomy = cmd === 'categories' ? 'category' : 'post_tag';
            const endpoint = InitPluginSuiteLiveSearch.api.replace('/search', '/taxonomies?taxonomy=' + taxonomy);

            fetch(endpoint)
                .then(res => res.json())
                .then(data => {
                    if (!Array.isArray(data) || data.length === 0) {
                        showMessage(InitPluginSuiteLiveSearch.i18n.no_results);
                        return;
                    }

                    const suggestionBox = document.querySelector('.ils-suggestions');
                    if (suggestionBox) suggestionBox.innerHTML = '';

                    const fragment = document.createDocumentFragment();
                    data.forEach(item => {
                        const pill = document.createElement('a');
                        pill.href = item.url;
                        pill.className = 'ils-suggest-pill';
                        pill.textContent = item.name;
                        pill.title = `${item.name} (${item.count})`;
                        fragment.appendChild(pill);
                    });

                    if (suggestionBox) {
                        suggestionBox.appendChild(fragment);
                        resultsContainer.innerHTML = '';
                        suggestionBox.style.display = 'flex';
                    }
                })
                .catch(() => {
                    showMessage(InitPluginSuiteLiveSearch.i18n.error);
                });

            return true;
        }

        if (cmd === 'date' && arg) {
            const normalized = arg.trim().replace(/^\/+|\/+$/g, '');
            const cacheKey = `ils-cache-date-${normalized}`;

            if (InitPluginSuiteLiveSearch.use_cache) {
                const cached = localStorage.getItem(cacheKey);
                if (cached) {
                    try {
                        renderResults(JSON.parse(cached));
                        return true;
                    } catch (e) {
                        localStorage.removeItem(cacheKey);
                    }
                }
            }

            const endpoint = `${InitPluginSuiteLiveSearch.api.replace('/search', '/date')}?value=${encodeURIComponent(normalized)}`;

            fetch(endpoint)
                .then(res => {
                    if (!res.ok) throw new Error();
                    return res.json();
                })
                .then(data => {
                    if (!Array.isArray(data) || data.length === 0) {
                        showMessage(InitPluginSuiteLiveSearch.i18n.no_results);
                        return;
                    }
                    if (InitPluginSuiteLiveSearch.use_cache) {
                        localStorage.setItem(cacheKey, JSON.stringify(data));
                    }
                    renderResults(data);
                })
                .catch(() => {
                    showMessage(InitPluginSuiteLiveSearch.i18n.error);
                });

            return true;
        }

        if (['category', 'tag'].includes(cmd) || /^[a-z0-9_-]+$/.test(cmd)) {
            if (!arg) {
                showMessage(InitPluginSuiteLiveSearch.i18n.no_results);
                return true;
            }

            const cacheKey = `ils-cache-tax-${cmd}-${arg}`;
            if (InitPluginSuiteLiveSearch.use_cache) {
                const cached = localStorage.getItem(cacheKey);
                if (cached) {
                    try {
                        renderResults(JSON.parse(cached));
                        return true;
                    } catch (e) {
                        localStorage.removeItem(cacheKey);
                    }
                }
            }

            const endpoint = `${InitPluginSuiteLiveSearch.api.replace('/search', '/tax')}?taxonomy=${encodeURIComponent(cmd)}&term=${encodeURIComponent(arg)}`;

            fetch(endpoint)
                .then(res => {
                    if (!res.ok) throw new Error();
                    return res.json();
                })
                .then(posts => {
                    if (!Array.isArray(posts) || posts.length === 0) {
                        showMessage(InitPluginSuiteLiveSearch.i18n.no_results);
                        return;
                    }

                    const data = posts.map(post => ({
                        title: post.title,
                        url: post.url,
                        type: post.type || '',
                        thumb: post.thumb || InitPluginSuiteLiveSearch.default_thumb,
                        date: post.date || '',
                        category: post.category || ''
                    }));

                    if (InitPluginSuiteLiveSearch.use_cache) {
                        localStorage.setItem(cacheKey, JSON.stringify(data));
                    }

                    renderResults(data);
                })
                .catch(() => {
                    showMessage(InitPluginSuiteLiveSearch.i18n.error);
                });

            return true;
        }

        return false; // not a valid slash command
    }

    function showMessage(msg) {
        resultsContainer.innerHTML = `<div class="ils-message">${msg}</div>`;
    }

    function stripHtml(html) {
        const tempDiv = document.createElement("div");
        tempDiv.innerHTML = html;
        return tempDiv.textContent || tempDiv.innerText || "";
    }

    function addUtm(url) {
        const utm = InitPluginSuiteLiveSearch.utm?.trim();
        if (!utm) return url;
        return url.includes('?') ? `${url}&${utm}` : `${url}?${utm}`;
    }

    function renderResults(data) {
        if (!data.length) {
            resultsContainer.innerHTML = `<p class="ils-empty">${InitPluginSuiteLiveSearch.i18n.no_results}</p>`;
            return;
        }

        resultsContainer.innerHTML = data.map(item => {
            const finalUrl = addUtm(item.url);
            return `
                <a href="${finalUrl}" class="ils-item" data-url="${finalUrl}" data-title="${stripHtml(item.title)}" data-category="${item.category || ''}">
                    <div class="ils-thumb">
                        <img src="${item.thumb}" alt="">
                    </div>
                    <div class="ils-meta">
                        <div class="ils-title">${item.title}</div>
                        <div class="ils-info">${[item.date, item.type].filter(Boolean).join(' &middot; ')}</div>
                    </div>
                </a>
            `;
        }).join('');

        const categories = [...new Set(data.map(item => item.category).filter(Boolean))];
        if (!categories.length) return;

        suggestionBox.innerHTML = `
            <span class="ils-suggest-pill active" data-filter="*">${InitPluginSuiteLiveSearch.i18n.all}</span>
            ${categories.map(cat => `<span class="ils-suggest-pill" data-filter="${cat}">${cat}</span>`).join('')}
        `;
        suggestionBox.style.display = 'flex';

        suggestionBox.querySelectorAll('.ils-suggest-pill').forEach(pill => {
            pill.addEventListener('click', () => {
                const filter = pill.getAttribute('data-filter');
                resultsContainer.querySelectorAll('.ils-item').forEach(item => {
                    const itemCat = item.getAttribute('data-category') || '';
                    item.style.display = (filter === '*' || itemCat === filter) ? '' : 'none';
                });
                suggestionBox.querySelectorAll('.ils-suggest-pill').forEach(p => p.classList.remove('active'));
                pill.classList.add('active');
            });
        });
    }

    function handleSearch() {
        const term = inputSearch.value.trim();
        if (!term.length) {
            renderSuggestions();
            resultsContainer.innerHTML = '';
            return;
        }

        suggestionBox.style.display = 'none';

        if (term.startsWith('/') && parseSlashCommand(term)) return;
        if (term.length < 2) {
            resultsContainer.innerHTML = '';
            return;
        }

        const cacheKey = `ils-cache-${term}`;
        if (InitPluginSuiteLiveSearch.use_cache) {
            const cached = localStorage.getItem(cacheKey);
            if (cached) {
                renderResults(JSON.parse(cached));
                return;
            }
        }

        resultsContainer.innerHTML = `<p class="ils-loading">${InitPluginSuiteLiveSearch.i18n.loading}</p>`;

        fetch(`${InitPluginSuiteLiveSearch.api}?term=${encodeURIComponent(term)}`)
            .then(res => res.json())
            .then(data => {
                if (InitPluginSuiteLiveSearch.use_cache) {
                    localStorage.setItem(cacheKey, JSON.stringify(data));
                }
                renderResults(data);
            })
            .catch(() => {
                resultsContainer.innerHTML = `<p class="ils-error">${InitPluginSuiteLiveSearch.i18n.error}</p>`;
            });
    }

    function debounce(fn, delay) {
        let timer;
        return function () {
            clearTimeout(timer);
            timer = setTimeout(fn, delay);
        };
    }

    createModal();

    if (InitPluginSuiteLiveSearch?.trigger?.input_focus) {
        document.addEventListener('focusin', function (e) {
            if (e.target.matches('input[name="s"]')) {
                e.preventDefault();
                openModal();
            }
        });
    }

    if (InitPluginSuiteLiveSearch?.trigger?.triple_click) {
        let clickCount = 0;
        let lastClickTime = 0;

        document.addEventListener('click', (e) => {
            const now = Date.now();
            const el = e.target;

            const excludedTags = [
                'input', 'textarea', 'button', 'a', 'label', 'select', 'option',
                'h1', 'h2', 'h3', 'h4', 'h5', 'h6',
                'p', 'span', 'strong', 'em', 'b', 'i', 'u', 'small', 'sub', 'sup',
                'code', 'pre', 'blockquote', 'li', 'dt', 'dd', 'th', 'td'
            ];

            if (excludedTags.includes(el.tagName.toLowerCase())) {
                clickCount = 0;
                return;
            }

            if (now - lastClickTime < 500) {
                clickCount++;
                if (clickCount >= 3) {
                    openModal();
                    clickCount = 0;
                }
            } else {
                clickCount = 1;
            }

            lastClickTime = now;
        });
    }

    if (InitPluginSuiteLiveSearch?.trigger?.ctrl_slash) {
        document.addEventListener('keydown', (e) => {
            if ((e.ctrlKey || e.metaKey) && e.key === '/') {
                e.preventDefault();
                openModal();
            }
        });
    }
});
