(function () {
    'use strict';

    var SCENE_KEY = 'site-scene';
    var AMBIENT_KEY = 'site-ambient';
    var PET_HIDDEN_KEY = 'site-pet-hidden';
    var PET_POS_KEY = 'site-pet-pos';
    var GITHUB_URL = 'https://github.com/LN154';
    var IMG_RATIO = 1376 / 768;

    var SCENE_ORDER = ['day', 'dusk', 'night'];
    var SCENE_LABELS = {
        day: '晴空午后',
        dusk: '黄昏晚霞',
        night: '治愈雨夜'
    };

    var root = document.documentElement;
    var reducedMotionMedia = window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : null;
    var sceneChangeListeners = [];

    function readStorage(key) {
        try {
            return localStorage.getItem(key);
        } catch (err) {
            return null;
        }
    }

    function writeStorage(key, value) {
        try {
            localStorage.setItem(key, value);
        } catch (err) {
            // Ignore storage errors in restricted or offline contexts
        }
    }

    function removeStorage(key) {
        try {
            localStorage.removeItem(key);
        } catch (err) {
            // Ignore storage errors in restricted or offline contexts
        }
    }

    function padTwo(n) {
        return n < 10 ? '0' + n : String(n);
    }

    function clamp(val, min, max) {
        return Math.min(Math.max(val, min), max);
    }

    /* ======================================================================
       Time-of-Day Scene Engine (Shared Across All 4 Pages)
       ====================================================================== */

    function getSceneByHour(hour) {
        if (hour >= 6 && hour < 17) {
            return 'day';
        }
        if (hour >= 17 && hour < 20) {
            return 'dusk';
        }
        return 'night';
    }

    function getGreetingByHour(hour) {
        if (hour >= 5 && hour < 11) {
            return '早安';
        }
        if (hour >= 11 && hour < 14) {
            return '午间好';
        }
        if (hour >= 14 && hour < 17) {
            return '午后好';
        }
        if (hour >= 17 && hour < 20) {
            return '晚霞正好';
        }
        if (hour >= 20 && hour < 23) {
            return '晚上好';
        }
        return '夜深了';
    }

    function getSavedSceneMode() {
        var val = readStorage(SCENE_KEY);
        if (val === 'auto' || val === 'day' || val === 'dusk' || val === 'night') {
            return val;
        }
        return 'auto';
    }

    function getSceneMode() {
        var attr = root.getAttribute('data-scene-mode');
        if (attr === 'auto' || attr === 'day' || attr === 'dusk' || attr === 'night') {
            return attr;
        }
        return getSavedSceneMode();
    }

    function getActiveScene() {
        var attr = root.getAttribute('data-scene');
        if (attr === 'day' || attr === 'dusk' || attr === 'night') {
            return attr;
        }
        return getSceneByHour(new Date().getHours());
    }

    function notifySceneChange(scene, mode, isUserAction) {
        for (var i = 0; i < sceneChangeListeners.length; i += 1) {
            sceneChangeListeners[i](scene, mode, isUserAction);
        }
    }

    function applySceneMode(mode, persist, isUserAction) {
        var validMode = (mode === 'day' || mode === 'dusk' || mode === 'night') ? mode : 'auto';
        var nextScene = validMode === 'auto' ? getSceneByHour(new Date().getHours()) : validMode;
        var prevScene = root.getAttribute('data-scene');
        var prevMode = root.getAttribute('data-scene-mode');

        root.setAttribute('data-scene-mode', validMode);
        root.setAttribute('data-scene', nextScene);

        if (persist) {
            writeStorage(SCENE_KEY, validMode);
        }

        if (prevScene !== nextScene || prevMode !== validMode || isUserAction) {
            notifySceneChange(nextScene, validMode, !!isUserAction);
        }

        return { scene: nextScene, mode: validMode };
    }

    function cycleLampScene() {
        var mode = getSceneMode();
        var active = getActiveScene();
        var autoScene = getSceneByHour(new Date().getHours());

        if (mode === 'auto') {
            var nextFromAuto = SCENE_ORDER[(SCENE_ORDER.indexOf(active) + 1) % SCENE_ORDER.length];
            return applySceneMode(nextFromAuto, true, true);
        }

        var nextManual = SCENE_ORDER[(SCENE_ORDER.indexOf(mode) + 1) % SCENE_ORDER.length];
        if (nextManual === autoScene) {
            return applySceneMode('auto', true, true);
        }
        return applySceneMode(nextManual, true, true);
    }

    function initSceneEngine() {
        applySceneMode(getSavedSceneMode(), false, false);

        window.setInterval(function () {
            if (getSceneMode() === 'auto') {
                var target = getSceneByHour(new Date().getHours());
                if (target !== getActiveScene()) {
                    applySceneMode('auto', false, false);
                }
            }
        }, 30000);

        window.addEventListener('storage', function (event) {
            if (event.key !== SCENE_KEY) {
                return;
            }
            var nextMode = event.newValue;
            if (nextMode !== 'day' && nextMode !== 'dusk' && nextMode !== 'night') {
                nextMode = 'auto';
            }
            applySceneMode(nextMode, false, false);
        });
    }

    /* ======================================================================
       Whisper Toast Notification
       ====================================================================== */

    var toastNode = null;
    var toastTimer = null;

    function showToast(message) {
        if (!document.body) {
            return;
        }
        if (!toastNode) {
            toastNode = document.createElement('div');
            toastNode.className = 'scene-toast';
            toastNode.setAttribute('role', 'status');
            toastNode.setAttribute('aria-live', 'polite');
            document.body.appendChild(toastNode);
        }
        if (toastTimer) {
            window.clearTimeout(toastTimer);
        }
        toastNode.textContent = message;
        toastNode.classList.add('is-visible');
        toastTimer = window.setTimeout(function () {
            toastNode.classList.remove('is-visible');
        }, 2400);
    }

    /* ======================================================================
       Clipboard Helper (With file:// Fallback)
       ====================================================================== */

    function copyTextFallback(text) {
        var textarea = document.createElement('textarea');
        textarea.value = text;
        textarea.setAttribute('readonly', '');
        textarea.style.position = 'fixed';
        textarea.style.top = '-9999px';
        textarea.style.left = '-9999px';
        document.body.appendChild(textarea);
        textarea.focus();
        textarea.select();

        var ok = false;
        try {
            ok = document.execCommand('copy');
        } catch (err) {
            ok = false;
        }
        document.body.removeChild(textarea);
        return ok;
    }

    function copyText(text, onSuccess, onError) {
        if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
            navigator.clipboard.writeText(text).then(onSuccess, function () {
                if (copyTextFallback(text)) {
                    onSuccess();
                } else {
                    onError();
                }
            });
            return;
        }

        if (copyTextFallback(text)) {
            onSuccess();
        } else {
            onError();
        }
    }

    function bindCopyButtons() {
        var btns = document.querySelectorAll('[data-copy-github], [data-copy-text]');
        for (var i = 0; i < btns.length; i += 1) {
            (function (btn) {
                var defaultText = btn.textContent;
                var timer = null;
                btn.addEventListener('click', function () {
                    var targetText = btn.getAttribute('data-copy-text') || GITHUB_URL;
                    var label = btn.getAttribute('data-copy-label') || 'GitHub 主页地址';
                    copyText(
                        targetText,
                        function () {
                            if (timer) {
                                window.clearTimeout(timer);
                            }
                            btn.classList.add('is-copied');
                            btn.textContent = '已复制 ✓';
                            showToast('已复制 ' + label);
                            timer = window.setTimeout(function () {
                                btn.classList.remove('is-copied');
                                btn.textContent = defaultText;
                            }, 2200);
                        },
                        function () {
                            btn.textContent = '复制失败';
                        }
                    );
                });
            })(btns[i]);
        }
    }

    function initImageLightbox() {
        var imgs = document.querySelectorAll('[data-zoom-img]');
        if (!imgs.length || !document.body) {
            return;
        }

        var box = document.createElement('div');
        box.className = 'img-lightbox';
        box.setAttribute('role', 'dialog');
        box.setAttribute('aria-modal', 'true');
        box.setAttribute('aria-label', '放大查看作品或实验图片');
        box.hidden = true;
        box.innerHTML =
            '<button type="button" class="img-lightbox-close" aria-label="关闭大图预览">×</button>' +
            '<figure class="img-lightbox-stage">' +
                '<img class="img-lightbox-pic" src="" alt="">' +
                '<figcaption class="img-lightbox-cap"></figcaption>' +
            '</figure>';
        document.body.appendChild(box);

        var pic = box.querySelector('.img-lightbox-pic');
        var cap = box.querySelector('.img-lightbox-cap');
        var closeBtn = box.querySelector('.img-lightbox-close');
        var lastEl = null;

        function closeBox() {
            if (box.hidden) {
                return;
            }
            box.hidden = true;
            document.body.classList.remove('is-lightbox-open');
            if (lastEl && typeof lastEl.focus === 'function') {
                lastEl.focus();
                lastEl = null;
            }
        }

        function openBox(imgEl) {
            lastEl = imgEl;
            pic.src = imgEl.getAttribute('src') || '';
            pic.alt = imgEl.getAttribute('alt') || '';
            var fig = imgEl.closest ? imgEl.closest('figure') : null;
            var figcap = fig ? fig.querySelector('figcaption') : null;
            cap.textContent = figcap ? figcap.textContent : (imgEl.getAttribute('alt') || '');
            box.hidden = false;
            document.body.classList.add('is-lightbox-open');
            closeBtn.focus();
        }

        for (var i = 0; i < imgs.length; i += 1) {
            (function (imgEl) {
                imgEl.setAttribute('tabindex', '0');
                imgEl.setAttribute('title', '点击放大查看细节');
                imgEl.addEventListener('click', function () {
                    openBox(imgEl);
                });
                imgEl.addEventListener('keydown', function (event) {
                    if (event.key === 'Enter' || event.key === ' ') {
                        event.preventDefault();
                        openBox(imgEl);
                    }
                });
            })(imgs[i]);
        }

        closeBtn.addEventListener('click', closeBox);
        box.addEventListener('click', function (event) {
            if (event.target === box) {
                closeBox();
            }
        });
        document.addEventListener('keydown', function (event) {
            if (event.key === 'Escape' && !box.hidden) {
                closeBox();
            }
        });
    }

    /* ======================================================================
       Subpage Controls: Live Scene Chip Sync & Scene Cycle (about/projects/contact)
       ====================================================================== */

    function initSubpageControls() {
        var sceneNameEls = document.querySelectorAll('[data-scene-name]');

        function refreshSubpageSceneNames() {
            var active = getActiveScene();
            var label = SCENE_LABELS[active] || '晴空午后';
            for (var i = 0; i < sceneNameEls.length; i += 1) {
                sceneNameEls[i].textContent = label;
            }
        }

        if (sceneNameEls.length) {
            sceneChangeListeners.push(refreshSubpageSceneNames);
            refreshSubpageSceneNames();
        }

        var cycleBtns = document.querySelectorAll('[data-cycle-scene]');
        for (var j = 0; j < cycleBtns.length; j += 1) {
            cycleBtns[j].addEventListener('click', function () {
                var res = cycleLampScene();
                if (res.mode === 'auto') {
                    showToast('已切回自动天色 · 当前为' + SCENE_LABELS[res.scene]);
                } else {
                    showToast('页面天色已切换为 · ' + SCENE_LABELS[res.scene]);
                }
            });
        }
    }

    /* ======================================================================
       Live Local Clock & Time-of-Day Greeting (index.html)
       ====================================================================== */

    function initLiveClock() {
        var greetingEl = document.getElementById('live-greeting');
        var clockEl = document.getElementById('live-clock');
        var sceneEl = document.getElementById('scene-label');

        if (!greetingEl && !clockEl && !sceneEl) {
            return;
        }

        function refreshClock() {
            var now = new Date();
            var h = now.getHours();
            var m = now.getMinutes();
            var activeScene = getActiveScene();
            if (greetingEl) {
                var mode = getSceneMode();
                if (mode === 'auto') {
                    greetingEl.textContent = getGreetingByHour(h);
                } else if (activeScene === 'night') {
                    greetingEl.textContent = '夜色正好';
                } else if (activeScene === 'dusk') {
                    greetingEl.textContent = '晚霞正好';
                } else {
                    greetingEl.textContent = '午后好';
                }
            }
            if (clockEl) {
                var formatted = padTwo(h) + ':' + padTwo(m);
                clockEl.textContent = formatted;
                clockEl.setAttribute('datetime', formatted);
            }
            if (sceneEl) {
                sceneEl.textContent = SCENE_LABELS[activeScene] || '晴空午后';
            }
        }

        sceneChangeListeners.push(refreshClock);
        refreshClock();
        window.setInterval(refreshClock, 15000);
    }

    /* ======================================================================
       Full-Bleed Pulled-Back 2.5D Room Stage Sync & Parallax (index.html)
       ====================================================================== */

    function initSceneStage25D() {
        var hero = document.getElementById('scene-hero');
        var stage = document.getElementById('scene-stage');
        var box = document.getElementById('scene-canvas-box');
        if (!hero || !stage || !box) {
            return { sync: function () {} };
        }

        var BLEED = 1.024;
        var targetX = 0;
        var targetY = 0;
        var currentX = 0;
        var currentY = 0;
        var rafId = null;

        function syncFrame() {
            if (window.innerWidth <= 860) {
                box.style.width = '';
                box.style.height = '';
                box.style.left = '';
                box.style.top = '';
                hero.style.setProperty('--px', '0');
                hero.style.setProperty('--py', '0');
                return;
            }

            var sw = stage.clientWidth || window.innerWidth;
            var sh = stage.clientHeight || window.innerHeight;
            var bw;
            var bh;
            var left;
            var top;

            /* Full-bleed cover with right-biased horizontal anchor (0.84) on narrower ratios
               so the desk lamp & headphones stay 100% inside the frame while trimming only
               calm blank plaster on the far-left wall edge. */
            if (sw / sh < IMG_RATIO) {
                bh = sh * BLEED;
                bw = bh * IMG_RATIO;
                left = (sw - bw) * 0.84;
                top = (sh - bh) * 0.50;
            } else {
                bw = sw * BLEED;
                bh = bw / IMG_RATIO;
                left = (sw - bw) * 0.50;
                top = (sh - bh) * 0.58;
            }

            box.style.width = Math.round(bw) + 'px';
            box.style.height = Math.round(bh) + 'px';
            box.style.left = Math.round(left) + 'px';
            box.style.top = Math.round(top) + 'px';
        }

        function tickParallax() {
            rafId = null;
            if (window.innerWidth <= 860 || (reducedMotionMedia && reducedMotionMedia.matches)) {
                return;
            }
            currentX += (targetX - currentX) * 0.085;
            currentY += (targetY - currentY) * 0.085;

            hero.style.setProperty('--px', currentX.toFixed(4));
            hero.style.setProperty('--py', currentY.toFixed(4));

            if (Math.abs(targetX - currentX) > 0.0015 || Math.abs(targetY - currentY) > 0.0015) {
                rafId = window.requestAnimationFrame(tickParallax);
            }
        }

        function wakeParallax() {
            if (!rafId && window.innerWidth > 860 && !(reducedMotionMedia && reducedMotionMedia.matches)) {
                rafId = window.requestAnimationFrame(tickParallax);
            }
        }

        hero.addEventListener('pointermove', function (event) {
            if (event.pointerType === 'touch' || window.innerWidth <= 860) {
                return;
            }
            var rect = hero.getBoundingClientRect();
            targetX = clamp(((event.clientX - rect.left) / rect.width) * 2 - 1, -1, 1);
            targetY = clamp(((event.clientY - rect.top) / rect.height) * 2 - 1, -1, 1);
            wakeParallax();
        }, { passive: true });

        hero.addEventListener('pointerleave', function () {
            targetX = 0;
            targetY = 0;
            wakeParallax();
        });

        window.addEventListener('resize', syncFrame);
        syncFrame();

        return { sync: syncFrame };
    }

    /* ======================================================================
       Watercolor Windowsill Crystal Glint Controller (index.html)
       ====================================================================== */

    function initCrystalGlint() {
        var hotspot = document.querySelector('.hotspot-crystal');
        var timer = null;

        return {
            pulse: function () {
                if (!hotspot || (reducedMotionMedia && reducedMotionMedia.matches)) {
                    return;
                }
                if (timer) {
                    window.clearTimeout(timer);
                }
                hotspot.classList.remove('is-sparkling');
                void hotspot.offsetWidth;
                hotspot.classList.add('is-sparkling');
                timer = window.setTimeout(function () {
                    hotspot.classList.remove('is-sparkling');
                }, 620);
            }
        };
    }

    /* ======================================================================
       Tactile In-Room Object Cards Controller (index.html)
       ====================================================================== */

    function initRoomOverlays() {
        var backdrop = document.getElementById('room-modal-backdrop');
        var sheets = {
            notebook: document.getElementById('modal-notebook'),
            laptop: document.getElementById('modal-laptop'),
            headphones: document.getElementById('modal-headphones')
        };

        if (!backdrop) {
            return {
                open: function () {},
                close: function () {},
                getActive: function () { return null; }
            };
        }

        var activeName = null;
        var lastTrigger = null;

        var tabBtns = document.querySelectorAll('[data-notebook-tab]');
        var tabPanels = {
            about: document.getElementById('tab-panel-about'),
            now: document.getElementById('tab-panel-now'),
            log: document.getElementById('tab-panel-log')
        };

        function setNotebookTab(tabName) {
            var target = tabPanels[tabName] ? tabName : 'about';
            for (var i = 0; i < tabBtns.length; i += 1) {
                var btn = tabBtns[i];
                var match = btn.getAttribute('data-notebook-tab') === target;
                btn.classList.toggle('is-active', match);
                btn.setAttribute('aria-selected', match ? 'true' : 'false');
            }
            for (var key in tabPanels) {
                if (Object.prototype.hasOwnProperty.call(tabPanels, key) && tabPanels[key]) {
                    tabPanels[key].hidden = key !== target;
                }
            }
        }

        function syncActiveIndicators() {
            var items = document.querySelectorAll('[data-index-target], [data-desk-action]');
            for (var i = 0; i < items.length; i += 1) {
                var el = items[i];
                var name = el.getAttribute('data-index-target') || el.getAttribute('data-desk-action');
                el.classList.toggle('is-active', !!activeName && name === activeName);
            }
        }

        function open(name, tabName, triggerEl) {
            if (!sheets[name]) {
                return;
            }
            if (triggerEl) {
                lastTrigger = triggerEl;
            }
            for (var key in sheets) {
                if (Object.prototype.hasOwnProperty.call(sheets, key) && sheets[key]) {
                    sheets[key].hidden = key !== name;
                }
            }
            if (name === 'notebook' && tabName) {
                setNotebookTab(tabName);
            }
            activeName = name;
            backdrop.hidden = false;
            document.body.classList.add('is-modal-open');
            syncActiveIndicators();

            var closeBtn = sheets[name].querySelector('[data-close-overlay]');
            if (closeBtn) {
                closeBtn.focus();
            }
        }

        function close() {
            if (!activeName) {
                return;
            }
            for (var key in sheets) {
                if (Object.prototype.hasOwnProperty.call(sheets, key) && sheets[key]) {
                    sheets[key].hidden = true;
                }
            }
            backdrop.hidden = true;
            document.body.classList.remove('is-modal-open');
            activeName = null;
            syncActiveIndicators();

            if (sheets.headphones) {
                sheets.headphones.style.setProperty('--card-rx', '0deg');
                sheets.headphones.style.setProperty('--card-ry', '0deg');
            }

            if (lastTrigger && typeof lastTrigger.focus === 'function') {
                lastTrigger.focus();
                lastTrigger = null;
            }
        }

        for (var i = 0; i < tabBtns.length; i += 1) {
            (function (btn) {
                btn.addEventListener('click', function () {
                    setNotebookTab(btn.getAttribute('data-notebook-tab'));
                });
            })(tabBtns[i]);
        }

        var closeBtns = document.querySelectorAll('[data-close-overlay]');
        for (var j = 0; j < closeBtns.length; j += 1) {
            closeBtns[j].addEventListener('click', close);
        }

        backdrop.addEventListener('click', function (event) {
            if (event.target === backdrop) {
                close();
            }
        });

        document.addEventListener('keydown', function (event) {
            if (event.key === 'Escape' && activeName) {
                close();
            }
        });

        var openTriggers = document.querySelectorAll('[data-open-overlay]');
        for (var k = 0; k < openTriggers.length; k += 1) {
            (function (el) {
                el.addEventListener('click', function () {
                    var target = el.getAttribute('data-open-overlay');
                    var tab = el.getAttribute('data-open-tab');
                    open(target, tab, el);
                });
            })(openTriggers[k]);
        }

        var hpSheet = sheets.headphones;
        if (hpSheet) {
            hpSheet.addEventListener('pointermove', function (event) {
                if (event.pointerType === 'touch' || window.innerWidth <= 860 || (reducedMotionMedia && reducedMotionMedia.matches)) {
                    return;
                }
                var rect = hpSheet.getBoundingClientRect();
                var nx = clamp(((event.clientX - rect.left) / rect.width) * 2 - 1, -1, 1);
                var ny = clamp(((event.clientY - rect.top) / rect.height) * 2 - 1, -1, 1);
                hpSheet.style.setProperty('--card-ry', (nx * 6.5).toFixed(2) + 'deg');
                hpSheet.style.setProperty('--card-rx', (-ny * 5.2).toFixed(2) + 'deg');
            }, { passive: true });

            hpSheet.addEventListener('pointerleave', function () {
                hpSheet.style.setProperty('--card-rx', '0deg');
                hpSheet.style.setProperty('--card-ry', '0deg');
            });
        }

        return {
            open: open,
            close: close,
            getActive: function () { return activeName; }
        };
    }

    /* ======================================================================
       Diegetic Desk Objects & Bidirectional Optional Index Bar (index.html)
       ====================================================================== */

    function initDeskInteractions(ambientCtrl, petCtrl, crystalCtrl, overlayCtrl) {
        var stage = document.getElementById('scene-stage');
        var rippleLayer = document.querySelector('.hero-ripple-layer');
        var lampGlow = document.getElementById('lamp-glow');
        var mugSteam = document.getElementById('mug-steam');
        var deskBubble = document.getElementById('desk-bubble');

        if (!stage) {
            return;
        }

        var tagAmbient = document.querySelector('[data-tag-state="ambient"]');
        var tagPet = document.querySelector('[data-tag-state="pet"]');
        var tagScene = document.querySelector('[data-tag-state="scene"]');
        var indexScene = document.querySelector('[data-index-state="scene"]');
        var indexAmbient = document.querySelector('[data-index-state="ambient"]');

        var bubbleTimer = null;
        var crystalClickTimer = null;
        var mugIdx = 0;
        var succulentIdx = 0;

        var mugLines = [
            '「刚泡好的热茶，坐下来歇一会儿吧。」',
            '「敲完一段 Python / C，记得喝口热水～」',
            '「窗外风正好，这杯茶还冒着热气。」'
        ];
        var succulentLines = [
            '「窗台小多肉：今天也在安静晒太阳。」',
            '「不用太着急，像多肉一样慢慢长就好。」',
            '「旁边的小冰晶好像又在偷偷转圈圈了。」'
        ];

        function syncLabels() {
            var ambientOn = ambientCtrl.isEnabled();
            var mode = getSceneMode();
            var active = getActiveScene();

            if (tagAmbient) {
                tagAmbient.textContent = ambientOn ? '粒子开' : '粒子关';
            }
            if (indexAmbient) {
                indexAmbient.textContent = ambientOn ? '粒子开' : '粒子关';
            }
            if (tagPet) {
                tagPet.textContent = petCtrl && petCtrl.isVisible() ? '收起琪露诺' : '唤出琪露诺';
            }
            if (tagScene) {
                tagScene.textContent = mode === 'auto'
                    ? (SCENE_LABELS[active] + '·自动')
                    : SCENE_LABELS[active];
            }
            if (indexScene) {
                indexScene.textContent = SCENE_LABELS[active] || '天色';
            }
        }

        function nudgeEl(el) {
            if (!el) {
                return;
            }
            el.classList.remove('is-nudged');
            void el.offsetWidth;
            el.classList.add('is-nudged');
            window.setTimeout(function () {
                el.classList.remove('is-nudged');
            }, 400);
        }

        function showDeskBubble(hotspotEl, text) {
            if (!deskBubble || !hotspotEl) {
                return;
            }
            if (bubbleTimer) {
                window.clearTimeout(bubbleTimer);
            }
            var box = document.getElementById('scene-canvas-box');
            var bw = box ? box.clientWidth : 1;
            var bh = box ? box.clientHeight : 1;
            var cx = ((hotspotEl.offsetLeft + hotspotEl.offsetWidth * 0.5) / bw) * 100;
            var cy = (hotspotEl.offsetTop / bh) * 100;

            deskBubble.style.left = clamp(cx, 16, 84).toFixed(1) + '%';
            deskBubble.style.top = clamp(cy, 16, 84).toFixed(1) + '%';
            deskBubble.textContent = text;
            deskBubble.classList.add('is-visible');

            bubbleTimer = window.setTimeout(function () {
                deskBubble.classList.remove('is-visible');
            }, 2800);
        }

        function spawnRipple(clientX, clientY) {
            if (!rippleLayer || (reducedMotionMedia && reducedMotionMedia.matches)) {
                return;
            }
            var rect = stage.getBoundingClientRect();
            var ring = document.createElement('span');
            ring.className = 'hero-ripple';
            ring.style.left = Math.round(clientX - rect.left) + 'px';
            ring.style.top = Math.round(clientY - rect.top) + 'px';
            rippleLayer.appendChild(ring);
            window.setTimeout(function () {
                if (ring.parentNode) {
                    ring.parentNode.removeChild(ring);
                }
            }, 980);
        }

        function triggerDeskAction(action, triggerEl) {
            if (action === 'notebook') {
                overlayCtrl.open('notebook', null, triggerEl);
                return;
            }
            if (action === 'laptop') {
                overlayCtrl.open('laptop', null, triggerEl);
                return;
            }
            if (action === 'headphones') {
                overlayCtrl.open('headphones', null, triggerEl);
                return;
            }
            if (action === 'lamp') {
                var res = cycleLampScene();
                if (lampGlow) {
                    lampGlow.classList.remove('is-pulsing');
                    void lampGlow.offsetWidth;
                    lampGlow.classList.add('is-pulsing');
                }
                if (res.mode === 'auto') {
                    showToast('台灯轻按 · 已切回自动天色（当前：' + SCENE_LABELS[res.scene] + '）');
                } else if (res.scene === 'night') {
                    showToast('台灯亮起 · 窗外进入治愈雨夜');
                } else if (res.scene === 'dusk') {
                    showToast('台灯微暖 · 窗外切至黄昏晚霞');
                } else {
                    showToast('熄灯迎光 · 窗外切至晴空午后');
                }
                return;
            }
            if (action === 'curtain') {
                var on = ambientCtrl.toggle();
                nudgeEl(document.querySelector('.hotspot-curtain'));
                showToast(on ? '微风拂过窗帘 · 已开启窗景粒子' : '拉静窗帘 · 已暂停窗景粒子');
                return;
            }
            if (action === 'crystal') {
                crystalCtrl.pulse();
                if (petCtrl) {
                    var nowVisible = petCtrl.toggleVisible();
                    showToast(nowVisible ? '窗台冰晶微光一闪 · 琪露诺现身 ❄' : '琪露诺暂时回雾之湖休息啦（再点冰晶唤回）');
                }
                return;
            }
            if (action === 'mug') {
                var mugEl = document.querySelector('.hotspot-mug');
                nudgeEl(mugEl);
                if (mugSteam) {
                    mugSteam.classList.add('is-boosted');
                    window.setTimeout(function () {
                        mugSteam.classList.remove('is-boosted');
                    }, 2200);
                }
                showDeskBubble(mugEl, mugLines[mugIdx % mugLines.length]);
                mugIdx += 1;
                return;
            }
            if (action === 'succulent') {
                var sucEl = document.querySelector('.hotspot-succulent');
                nudgeEl(sucEl);
                var currentScene = getActiveScene();
                var firstLine = currentScene === 'night'
                    ? '「窗台小多肉：雨夜也在安静陪你发呆。」'
                    : (currentScene === 'dusk'
                        ? '「窗台小多肉：沾着晚霞的光，今天也过得不错。」'
                        : '「窗台小多肉：今天也在安静晒太阳。」');
                var pool = [firstLine, succulentLines[1], succulentLines[2]];
                showDeskBubble(sucEl, pool[succulentIdx % pool.length]);
                succulentIdx += 1;
            }
        }

        function setLinkedHover(key, on) {
            var hotspot = document.querySelector('[data-desk-action="' + key + '"]');
            var indexItem = document.querySelector('[data-index-target="' + key + '"]');
            if (hotspot) {
                hotspot.classList.toggle('is-linked-hover', on);
            }
            if (indexItem) {
                indexItem.classList.toggle('is-linked-hover', on);
            }
        }

        /* Bind action hotspots */
        var hotspots = document.querySelectorAll('[data-desk-action]');
        for (var i = 0; i < hotspots.length; i += 1) {
            (function (el) {
                var action = el.getAttribute('data-desk-action');

                el.addEventListener('pointerenter', function () {
                    setLinkedHover(action, true);
                });
                el.addEventListener('pointerleave', function () {
                    setLinkedHover(action, false);
                });

                if (action === 'crystal') {
                    el.addEventListener('click', function (event) {
                        event.stopPropagation();
                        if (crystalClickTimer) {
                            window.clearTimeout(crystalClickTimer);
                            crystalClickTimer = null;
                            return;
                        }
                        crystalClickTimer = window.setTimeout(function () {
                            crystalClickTimer = null;
                            triggerDeskAction('crystal', el);
                        }, 220);
                    });

                    el.addEventListener('dblclick', function (event) {
                        event.stopPropagation();
                        event.preventDefault();
                        if (crystalClickTimer) {
                            window.clearTimeout(crystalClickTimer);
                            crystalClickTimer = null;
                        }
                        crystalCtrl.pulse();
                        if (petCtrl) {
                            petCtrl.resetAndSpin();
                            showToast('窗台冰晶共鸣 · 琪露诺归位 360° 旋转 ❄');
                        }
                    });
                    return;
                }

                el.addEventListener('click', function (event) {
                    event.stopPropagation();
                    triggerDeskAction(action, el);
                });
            })(hotspots[i]);
        }

        /* Bind optional bottom index bar */
        var indexItems = document.querySelectorAll('[data-index-target]');
        for (var j = 0; j < indexItems.length; j += 1) {
            (function (item) {
                var target = item.getAttribute('data-index-target');

                item.addEventListener('pointerenter', function () {
                    setLinkedHover(target, true);
                });
                item.addEventListener('pointerleave', function () {
                    setLinkedHover(target, false);
                });
                item.addEventListener('focus', function () {
                    setLinkedHover(target, true);
                });
                item.addEventListener('blur', function () {
                    setLinkedHover(target, false);
                });

                if (target === 'crystal') {
                    item.addEventListener('click', function () {
                        if (crystalClickTimer) {
                            window.clearTimeout(crystalClickTimer);
                            crystalClickTimer = null;
                            return;
                        }
                        crystalClickTimer = window.setTimeout(function () {
                            crystalClickTimer = null;
                            triggerDeskAction('crystal', item);
                        }, 220);
                    });
                    item.addEventListener('dblclick', function (event) {
                        event.preventDefault();
                        if (crystalClickTimer) {
                            window.clearTimeout(crystalClickTimer);
                            crystalClickTimer = null;
                        }
                        crystalCtrl.pulse();
                        if (petCtrl) {
                            petCtrl.resetAndSpin();
                            showToast('窗台冰晶共鸣 · 琪露诺归位 360° 旋转 ❄');
                        }
                    });
                    return;
                }

                item.addEventListener('click', function () {
                    triggerDeskAction(target, item);
                });
            })(indexItems[j]);
        }

        /* Optional Desktop Index Bar Toggle (Hidden by default) */
        var indexBar = document.getElementById('room-index-bar');
        var indexToggle = document.getElementById('index-bar-toggle');

        function setIndexBarVisible(visible) {
            if (!indexBar || !indexToggle) {
                return;
            }
            indexBar.hidden = !visible;
            indexToggle.setAttribute('aria-expanded', visible ? 'true' : 'false');
            indexToggle.textContent = visible ? '收起索引' : '物件索引';
        }

        if (indexToggle && indexBar) {
            indexToggle.addEventListener('click', function (event) {
                event.stopPropagation();
                setIndexBarVisible(indexBar.hidden);
            });

            document.addEventListener('keydown', function (event) {
                if (event.key === 'Escape' && !indexBar.hidden && !overlayCtrl.getActive()) {
                    setIndexBarVisible(false);
                }
            });
        }

        stage.addEventListener('click', function (event) {
            if (event.target && event.target.closest && event.target.closest('[data-desk-action], a, button')) {
                return;
            }
            if (indexBar && !indexBar.hidden) {
                setIndexBarVisible(false);
            }
            spawnRipple(event.clientX, event.clientY);
        });

        sceneChangeListeners.push(syncLabels);
        ambientCtrl.onChange(syncLabels);
        if (petCtrl) {
            petCtrl.onChange(syncLabels);
        }
        syncLabels();
    }

    /* ======================================================================
       Time-Aware Watercolor Ambient Canvas (Shared Across All 4 Pages)
       ====================================================================== */

    function initAmbientCanvas() {
        if (!document.body) {
            return {
                isEnabled: function () { return false; },
                toggle: function () { return false; },
                onChange: function () {}
            };
        }

        var canvas = document.createElement('canvas');
        canvas.className = 'ambient-canvas';
        canvas.setAttribute('aria-hidden', 'true');
        document.body.appendChild(canvas);

        var ctx = canvas.getContext ? canvas.getContext('2d') : null;
        if (!ctx) {
            return {
                isEnabled: function () { return false; },
                toggle: function () { return false; },
                onChange: function () {}
            };
        }

        var saved = readStorage(AMBIENT_KEY);
        var prefersReduced = !!(reducedMotionMedia && reducedMotionMedia.matches);
        var enabled = saved === null ? !prefersReduced : saved === '1';
        var currentScene = getActiveScene();
        var rafId = null;
        var width = 0;
        var height = 0;
        var particles = [];
        var pointer = { x: -9999, y: -9999, active: false };
        var stateListeners = [];

        function notifyState() {
            for (var i = 0; i < stateListeners.length; i += 1) {
                stateListeners[i](enabled);
            }
        }

        function createParticle(scene, randomY) {
            if (scene === 'night') {
                var isBokeh = Math.random() < 0.22;
                if (isBokeh) {
                    return {
                        kind: 'bokeh',
                        x: Math.random() * width,
                        y: randomY ? Math.random() * height : -20,
                        r: 1.6 + Math.random() * 2.4,
                        vx: -0.06 + Math.random() * 0.12,
                        vy: 0.12 + Math.random() * 0.22,
                        phase: Math.random() * Math.PI * 2,
                        alpha: 0.12 + Math.random() * 0.16,
                        warm: Math.random() < 0.55
                    };
                }
                return {
                    kind: 'rain',
                    x: Math.random() * (width + 120) - 60,
                    y: randomY ? Math.random() * height : -30 - Math.random() * 90,
                    len: 14 + Math.random() * 18,
                    vx: -1.05 - Math.random() * 0.55,
                    vy: 5.2 + Math.random() * 3.4,
                    alpha: 0.12 + Math.random() * 0.14
                };
            }

            if (scene === 'dusk') {
                return {
                    kind: 'dusk',
                    x: Math.random() * width,
                    y: randomY ? Math.random() * height : height + 14,
                    r: 1.4 + Math.random() * 2.4,
                    vx: 0.12 + Math.random() * 0.26,
                    vy: -0.18 - Math.random() * 0.26,
                    phase: Math.random() * Math.PI * 2,
                    alpha: 0.18 + Math.random() * 0.22
                };
            }

            return {
                kind: 'day',
                x: Math.random() * width,
                y: randomY ? Math.random() * height : -14 - Math.random() * 30,
                r: 1.4 + Math.random() * 2.3,
                vx: -0.12 + Math.random() * 0.28,
                vy: 0.14 + Math.random() * 0.22,
                phase: Math.random() * Math.PI * 2,
                alpha: 0.16 + Math.random() * 0.18
            };
        }

        function rebuildParticles() {
            var mobile = width <= 640;
            var count;
            if (currentScene === 'night') {
                count = mobile ? 24 : 44;
            } else if (currentScene === 'dusk') {
                count = mobile ? 14 : 28;
            } else {
                count = mobile ? 14 : 26;
            }
            particles = [];
            for (var i = 0; i < count; i += 1) {
                particles.push(createParticle(currentScene, true));
            }
        }

        function resizeCanvas() {
            var dpr = Math.min(window.devicePixelRatio || 1, 2);
            width = window.innerWidth;
            height = window.innerHeight;
            canvas.width = Math.round(width * dpr);
            canvas.height = Math.round(height * dpr);
            ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
            rebuildParticles();
        }

        function drawFrame(now) {
            rafId = null;
            if (!enabled || document.hidden) {
                return;
            }

            ctx.clearRect(0, 0, width, height);
            var t = (now || 0) * 0.0012;

            for (var i = 0; i < particles.length; i += 1) {
                var p = particles[i];
                p.x += p.vx;
                p.y += p.vy;

                if (p.kind !== 'rain' && pointer.active) {
                    var dx = p.x - pointer.x;
                    var dy = p.y - pointer.y;
                    var distSq = dx * dx + dy * dy;
                    if (distSq > 1 && distSq < 13225) {
                        var dist = Math.sqrt(distSq);
                        var push = (1 - dist / 115) * 0.5;
                        p.x += (dx / dist) * push;
                        p.y += (dy / dist) * push;
                    }
                }

                if (p.kind === 'rain') {
                    if (pointer.active) {
                        var rdx = p.x - pointer.x;
                        var rdy = p.y - pointer.y;
                        if (rdx * rdx + rdy * rdy < 7200) {
                            p.x += rdx > 0 ? 0.55 : -0.55;
                        }
                    }
                    if (p.y > height + 32 || p.x < -80) {
                        particles[i] = createParticle('night', false);
                        continue;
                    }
                    ctx.strokeStyle = 'rgba(182, 212, 240, ' + p.alpha.toFixed(3) + ')';
                    ctx.lineWidth = 1;
                    ctx.lineCap = 'round';
                    ctx.beginPath();
                    ctx.moveTo(p.x, p.y);
                    ctx.lineTo(p.x + p.vx * 2.2, p.y + p.len);
                    ctx.stroke();
                    continue;
                }

                if (p.kind === 'bokeh') {
                    if (p.y > height + 20) {
                        particles[i] = createParticle('night', false);
                        continue;
                    }
                    var bAlpha = p.alpha * (0.7 + 0.3 * Math.sin(t * 2 + p.phase));
                    var bRgb = p.warm ? '240, 198, 136' : '164, 206, 240';
                    ctx.fillStyle = 'rgba(' + bRgb + ', ' + bAlpha.toFixed(3) + ')';
                    ctx.beginPath();
                    ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
                    ctx.fill();
                    continue;
                }

                if (p.kind === 'dusk') {
                    p.x += Math.sin(t + p.phase) * 0.14;
                    if (p.y < -20 || p.x > width + 24) {
                        particles[i] = createParticle('dusk', false);
                        particles[i].x = Math.random() * width;
                        continue;
                    }
                    var dAlpha = p.alpha * (0.72 + 0.28 * Math.sin(t * 1.8 + p.phase));
                    ctx.fillStyle = 'rgba(242, 168, 108, ' + dAlpha.toFixed(3) + ')';
                    ctx.beginPath();
                    ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
                    ctx.fill();
                    continue;
                }

                p.x += Math.sin(t + p.phase) * 0.12;
                if (p.y > height + 20) {
                    particles[i] = createParticle('day', false);
                    continue;
                }
                if (p.x < -20) {
                    p.x = width + 18;
                } else if (p.x > width + 20) {
                    p.x = -18;
                }
                var dayAlpha = p.alpha * (0.75 + 0.25 * Math.sin(t * 1.6 + p.phase));
                ctx.fillStyle = 'rgba(214, 168, 104, ' + dayAlpha.toFixed(3) + ')';
                ctx.beginPath();
                ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
                ctx.fill();
            }

            rafId = window.requestAnimationFrame(drawFrame);
        }

        function start() {
            canvas.hidden = false;
            if (!rafId && !document.hidden) {
                rafId = window.requestAnimationFrame(drawFrame);
            }
        }

        function stop() {
            if (rafId) {
                window.cancelAnimationFrame(rafId);
                rafId = null;
            }
            ctx.clearRect(0, 0, width, height);
            canvas.hidden = true;
        }

        function setEnabled(next, persist) {
            enabled = !!next;
            if (persist) {
                writeStorage(AMBIENT_KEY, enabled ? '1' : '0');
            }
            if (enabled) {
                resizeCanvas();
                start();
            } else {
                stop();
            }
            notifyState();
        }

        sceneChangeListeners.push(function (nextScene) {
            if (nextScene !== currentScene) {
                currentScene = nextScene;
                if (enabled) {
                    rebuildParticles();
                }
            }
        });

        document.addEventListener('pointermove', function (event) {
            if (event.pointerType === 'touch') {
                return;
            }
            pointer.x = event.clientX;
            pointer.y = event.clientY;
            pointer.active = true;
        }, { passive: true });

        document.addEventListener('pointerleave', function () {
            pointer.active = false;
        });

        document.addEventListener('visibilitychange', function () {
            if (document.hidden) {
                if (rafId) {
                    window.cancelAnimationFrame(rafId);
                    rafId = null;
                }
            } else if (enabled) {
                start();
            }
        });

        window.addEventListener('resize', function () {
            if (enabled) {
                resizeCanvas();
            }
        });

        window.addEventListener('storage', function (event) {
            if (event.key === AMBIENT_KEY) {
                setEnabled(event.newValue !== '0', false);
            }
        });

        resizeCanvas();
        if (enabled) {
            start();
        } else {
            stop();
        }

        return {
            isEnabled: function () { return enabled; },
            toggle: function () {
                setEnabled(!enabled, true);
                return enabled;
            },
            onChange: function (fn) {
                stateListeners.push(fn);
            }
        };
    }

    /* ======================================================================
       Draggable 11-Frame Local Cirno Fumo Companion (Shared Across All 4 Pages)
       ====================================================================== */

    function initCirnoFumo() {
        if (!document.body) {
            return null;
        }

        var SPIN_FRAMES = [0, 4, 5, 6, 7, 8, 9, 10];
        var DRAG_THRESHOLD = 6;
        var reactions = [
            { frame: 2, holdMs: 1850, text: '「本小姐可是货真价实的天才 ⑨！」' },
            { frame: 1, holdMs: 1200, text: '「雾之湖的头号 Fumo，在线守着你的书桌！」' },
            { frame: 2, holdMs: 1850, text: '「写完 Python 和 C 语言，来请教本小姐吧～」' },
            { frame: 3, holdMs: 1650, text: '「才、才不是笨蛋呢！！⑨ 是最强的数字！」' },
            { frame: 1, holdMs: 1200, text: '「哼哼，看在你的份上，勉为其难让你摸一下！」' },
            { frame: 2, holdMs: 1850, text: '「点点桌上的手账、电脑和耳机，就能直接翻出卡片哦！」' },
            { frame: 1, holdMs: 1200, text: '「双击首页窗台的小冰晶，就能叫本小姐回来转圈 ❄」' },
            { frame: 3, holdMs: 1650, text: '「完美冻结！……呜哇，代码怎么也冻住了！？」' }
        ];
        var pickupLines = [
            '「哇呀！别随便拎起最强的冰之妖精啦！」',
            '「本小姐自己会飞啦，放我下来 ❄」'
        ];
        var dropLines = [
            '「哼哼，换个位置看窗外倒也不错！」',
            '「安全着陆！本小姐可是平衡感满分！」'
        ];
        var spinLines = [
            '「最强冰之妖精·360° 旋转启动！❄」',
            '「转起来啦——这就是 Fumo 的力量！」'
        ];
        var particleSymbols = ['❄', '⑨', '♥', '✦'];

        var widget = document.createElement('aside');
        widget.className = 'pet-widget';
        widget.setAttribute('aria-label', '角落小宠物琪露诺 Fumo');
        widget.innerHTML =
            '<div class="pet-stage">' +
                '<div class="pet-bubble" role="status" aria-live="polite"></div>' +
                '<div class="pet-particles" aria-hidden="true"></div>' +
                '<button type="button" class="pet-trigger" aria-label="摸摸或拖动琪露诺 Fumo（双击触发 360 度旋转）" title="单击摸头 · 拖动换位 · 双击 360° 旋转">' +
                    '<span class="pet-sprite" aria-hidden="true"></span>' +
                '</button>' +
            '</div>';

        document.body.appendChild(widget);

        var bubble = widget.querySelector('.pet-bubble');
        var particles = widget.querySelector('.pet-particles');
        var trigger = widget.querySelector('.pet-trigger');
        var sprite = widget.querySelector('.pet-sprite');

        var isHidden = readStorage(PET_HIDDEN_KEY) === '1';
        var isBusy = false;
        var isDragging = false;
        var suppressNextClick = false;
        var lastReactionIndex = -1;
        var spinCount = 0;
        var dragCount = 0;
        var savedRatio = readSavedRatio();
        var bubbleTimer = null;
        var poseTimer = null;
        var spinTimer = null;
        var winkTimer = null;
        var hopTimer = null;
        var hopClassTimer = null;
        var stateListeners = [];

        var activePointerId = null;
        var dragStartClientX = 0;
        var dragStartClientY = 0;
        var dragStartLeft = 0;
        var dragStartTop = 0;
        var lastDragClientX = 0;
        var currentLeft = null;
        var currentTop = null;

        function notifyPetState() {
            for (var i = 0; i < stateListeners.length; i += 1) {
                stateListeners[i](!isHidden);
            }
        }

        function readSavedRatio() {
            var raw = readStorage(PET_POS_KEY);
            if (!raw) {
                return null;
            }
            try {
                var parsed = JSON.parse(raw);
                if (
                    parsed &&
                    typeof parsed.rx === 'number' &&
                    typeof parsed.ry === 'number' &&
                    isFinite(parsed.rx) &&
                    isFinite(parsed.ry)
                ) {
                    return {
                        rx: clamp(parsed.rx, 0, 1),
                        ry: clamp(parsed.ry, 0, 1)
                    };
                }
            } catch (err) {
                return null;
            }
            return null;
        }

        function getBounds() {
            var pad = window.innerWidth <= 640 ? 12 : 16;
            var rect = trigger.getBoundingClientRect();
            var w = rect.width || (window.innerWidth <= 640 ? 55 : 69);
            var h = rect.height || (window.innerWidth <= 640 ? 91 : 114);
            var minX = pad;
            var maxX = Math.max(pad, window.innerWidth - w - pad);
            var minY = pad;
            var maxY = Math.max(pad, window.innerHeight - h - pad);
            return { minX: minX, maxX: maxX, minY: minY, maxY: maxY, w: w, h: h };
        }

        function updateBubblePlacement(leftPx, topPx) {
            var left = typeof leftPx === 'number' ? leftPx : trigger.getBoundingClientRect().left;
            var top = typeof topPx === 'number' ? topPx : trigger.getBoundingClientRect().top;
            widget.classList.toggle('bubble-align-left', left < 190);
            widget.classList.toggle('bubble-below', top < 108);
        }

        function setWidgetPosition(leftPx, topPx) {
            var b = getBounds();
            var x = clamp(leftPx, b.minX, b.maxX);
            var y = clamp(topPx, b.minY, b.maxY);
            currentLeft = x;
            currentTop = y;
            widget.style.left = Math.round(x) + 'px';
            widget.style.top = Math.round(y) + 'px';
            widget.style.right = 'auto';
            widget.style.bottom = 'auto';
            updateBubblePlacement(x, y);
            return { x: x, y: y, bounds: b };
        }

        function clearWidgetPosition() {
            currentLeft = null;
            currentTop = null;
            savedRatio = null;
            widget.style.left = '';
            widget.style.top = '';
            widget.style.right = '';
            widget.style.bottom = '';
            widget.classList.remove('bubble-align-left', 'bubble-below');
        }

        function applySavedPosition() {
            if (isHidden) {
                return;
            }
            if (!savedRatio) {
                clearWidgetPosition();
                updateBubblePlacement();
                return;
            }
            var b = getBounds();
            var x = b.minX + savedRatio.rx * (b.maxX - b.minX);
            var y = b.minY + savedRatio.ry * (b.maxY - b.minY);
            setWidgetPosition(x, y);
        }

        function saveCurrentPosition(x, y, bounds) {
            var spanX = bounds.maxX - bounds.minX;
            var spanY = bounds.maxY - bounds.minY;
            savedRatio = {
                rx: spanX > 0 ? clamp((x - bounds.minX) / spanX, 0, 1) : 1,
                ry: spanY > 0 ? clamp((y - bounds.minY) / spanY, 0, 1) : 1
            };
            writeStorage(PET_POS_KEY, JSON.stringify({
                rx: Number(savedRatio.rx.toFixed(4)),
                ry: Number(savedRatio.ry.toFixed(4))
            }));
        }

        function setFrame(index) {
            sprite.style.setProperty('--pet-frame', String(index));
            widget.setAttribute('data-frame', String(index));
        }

        function stopActivePose() {
            if (poseTimer) {
                window.clearTimeout(poseTimer);
                poseTimer = null;
            }
            if (spinTimer) {
                window.clearInterval(spinTimer);
                spinTimer = null;
            }
            isBusy = false;
            widget.classList.remove('is-spinning');
        }

        function applyHiddenState() {
            widget.classList.toggle('is-hidden', isHidden);
            if (isHidden) {
                stopActivePose();
                bubble.classList.remove('is-visible');
                setFrame(0);
            } else {
                applySavedPosition();
            }
            notifyPetState();
        }

        function triggerHop() {
            if (isHidden || isDragging || (reducedMotionMedia && reducedMotionMedia.matches)) {
                return;
            }
            if (hopClassTimer) {
                window.clearTimeout(hopClassTimer);
            }
            trigger.classList.remove('is-hopping');
            void trigger.offsetWidth;
            trigger.classList.add('is-hopping');
            hopClassTimer = window.setTimeout(function () {
                trigger.classList.remove('is-hopping');
            }, 440);
        }

        function showBubble(text, duration) {
            if (isHidden) {
                return;
            }
            updateBubblePlacement(currentLeft, currentTop);
            if (bubbleTimer) {
                window.clearTimeout(bubbleTimer);
            }
            bubble.textContent = text;
            bubble.classList.add('is-visible');
            bubbleTimer = window.setTimeout(function () {
                bubble.classList.remove('is-visible');
            }, duration || 3200);
        }

        function spawnParticles(count) {
            if (isHidden || (reducedMotionMedia && reducedMotionMedia.matches)) {
                return;
            }
            var total = count || 2;
            for (var i = 0; i < total; i += 1) {
                var el = document.createElement('span');
                el.className = 'pet-particle';
                el.textContent = particleSymbols[Math.floor(Math.random() * particleSymbols.length)];
                el.style.left = (22 + Math.random() * 56) + '%';
                el.style.top = (22 + Math.random() * 14) + '%';
                el.style.animationDelay = (i * 90) + 'ms';
                particles.appendChild(el);
                (function (node) {
                    window.setTimeout(function () {
                        if (node.parentNode) {
                            node.parentNode.removeChild(node);
                        }
                    }, 1000);
                })(el);
            }
        }

        function holdFrame(frameIndex, durationMs) {
            stopActivePose();
            isBusy = true;
            setFrame(frameIndex);
            poseTimer = window.setTimeout(function () {
                isBusy = false;
                setFrame(0);
            }, durationMs || 1500);
        }

        function playSpin(loops, lineText) {
            if (isHidden || isDragging) {
                return;
            }
            stopActivePose();
            if (lineText) {
                showBubble(lineText, 3000);
            }
            if (reducedMotionMedia && reducedMotionMedia.matches) {
                holdFrame(2, 1600);
                return;
            }
            isBusy = true;
            widget.classList.add('is-spinning');
            triggerHop();
            spawnParticles(3);

            var totalSteps = SPIN_FRAMES.length * (loops || 3);
            var step = 0;
            setFrame(SPIN_FRAMES[1]);
            spinTimer = window.setInterval(function () {
                step += 1;
                if (step >= totalSteps) {
                    stopActivePose();
                    setFrame(0);
                    return;
                }
                setFrame(SPIN_FRAMES[step % SPIN_FRAMES.length]);
            }, 85);
        }

        function scheduleWink() {
            if (winkTimer) {
                window.clearTimeout(winkTimer);
            }
            var delay = 3800 + Math.random() * 3000;
            winkTimer = window.setTimeout(function () {
                if (!isHidden && !isBusy && !isDragging && !(reducedMotionMedia && reducedMotionMedia.matches)) {
                    setFrame(1);
                    window.setTimeout(function () {
                        if (!isBusy && !isDragging) {
                            setFrame(0);
                        }
                        scheduleWink();
                    }, 180);
                } else {
                    scheduleWink();
                }
            }, delay);
        }

        function scheduleIdleHop() {
            if (hopTimer) {
                window.clearTimeout(hopTimer);
            }
            var delay = 14000 + Math.random() * 14000;
            hopTimer = window.setTimeout(function () {
                if (!isHidden && !isBusy && !isDragging) {
                    triggerHop();
                }
                scheduleIdleHop();
            }, delay);
        }

        function pickReaction() {
            var idx = Math.floor(Math.random() * reactions.length);
            if (idx === lastReactionIndex) {
                idx = (idx + 1) % reactions.length;
            }
            lastReactionIndex = idx;
            return reactions[idx];
        }

        function finishDrag(cancelled) {
            if (activePointerId === null) {
                return;
            }
            var pointerId = activePointerId;
            activePointerId = null;
            if (typeof trigger.releasePointerCapture === 'function') {
                try {
                    if (trigger.hasPointerCapture && trigger.hasPointerCapture(pointerId)) {
                        trigger.releasePointerCapture(pointerId);
                    }
                } catch (err) {
                    // Ignore capture release errors
                }
            }

            if (!isDragging) {
                return;
            }

            isDragging = false;
            widget.classList.remove('is-dragging');
            sprite.style.removeProperty('--pet-tilt');
            isBusy = false;

            if (!cancelled && typeof currentLeft === 'number' && typeof currentTop === 'number') {
                var settled = setWidgetPosition(currentLeft, currentTop);
                saveCurrentPosition(settled.x, settled.y, settled.bounds);
                triggerHop();
                holdFrame(1, 950);
                spawnParticles(2);
                showBubble(dropLines[dragCount % dropLines.length], 2600);
                dragCount += 1;
            } else {
                setFrame(0);
            }

            suppressNextClick = true;
            window.setTimeout(function () {
                suppressNextClick = false;
            }, 120);
        }

        trigger.addEventListener('pointerdown', function (event) {
            if (event.button !== 0 && event.pointerType === 'mouse') {
                return;
            }
            var rect = trigger.getBoundingClientRect();
            activePointerId = event.pointerId;
            dragStartClientX = event.clientX;
            dragStartClientY = event.clientY;
            lastDragClientX = event.clientX;
            dragStartLeft = rect.left;
            dragStartTop = rect.top;
            isDragging = false;

            if (typeof trigger.setPointerCapture === 'function') {
                try {
                    trigger.setPointerCapture(event.pointerId);
                } catch (err) {
                    // Ignore pointer capture errors
                }
            }
        });

        trigger.addEventListener('pointermove', function (event) {
            if (activePointerId === null || event.pointerId !== activePointerId) {
                return;
            }
            var dx = event.clientX - dragStartClientX;
            var dy = event.clientY - dragStartClientY;

            if (!isDragging) {
                if (Math.sqrt(dx * dx + dy * dy) < DRAG_THRESHOLD) {
                    return;
                }
                isDragging = true;
                stopActivePose();
                isBusy = true;
                widget.classList.add('is-dragging');
                setFrame(3);
                showBubble(pickupLines[dragCount % pickupLines.length], 2200);
            }

            var vx = event.clientX - lastDragClientX;
            lastDragClientX = event.clientX;
            var tilt = clamp(vx * 0.7, -10, 10);
            sprite.style.setProperty('--pet-tilt', tilt.toFixed(1) + 'deg');

            setWidgetPosition(dragStartLeft + dx, dragStartTop + dy);
        });

        trigger.addEventListener('pointerup', function (event) {
            if (event.pointerId === activePointerId) {
                finishDrag(false);
            }
        });

        trigger.addEventListener('pointercancel', function (event) {
            if (event.pointerId === activePointerId) {
                finishDrag(true);
            }
        });

        trigger.addEventListener('click', function () {
            if (suppressNextClick || isDragging) {
                suppressNextClick = false;
                return;
            }
            if (widget.classList.contains('is-spinning')) {
                return;
            }
            var item = pickReaction();
            triggerHop();
            holdFrame(item.frame, item.holdMs);
            spawnParticles(2);
            showBubble(item.text, 3200);
        });

        trigger.addEventListener('dblclick', function (event) {
            event.preventDefault();
            if (isDragging) {
                return;
            }
            var text = spinLines[spinCount % spinLines.length];
            spinCount += 1;
            playSpin(3, text);
        });

        window.addEventListener('resize', function () {
            if (!isHidden) {
                applySavedPosition();
            }
        });

        window.addEventListener('storage', function (event) {
            if (event.key === PET_HIDDEN_KEY) {
                isHidden = event.newValue === '1';
                applyHiddenState();
            } else if (event.key === PET_POS_KEY) {
                savedRatio = readSavedRatio();
                applySavedPosition();
            }
        });

        setFrame(0);
        applyHiddenState();
        scheduleWink();
        scheduleIdleHop();

        return {
            isVisible: function () { return !isHidden; },
            setVisible: function (visible) {
                isHidden = !visible;
                writeStorage(PET_HIDDEN_KEY, isHidden ? '1' : '0');
                applyHiddenState();
                if (!isHidden) {
                    triggerHop();
                    holdFrame(1, 1000);
                    spawnParticles(2);
                    showBubble('「被窗台冰晶叫出来啦 ❄」', 2600);
                }
            },
            toggleVisible: function () {
                this.setVisible(isHidden);
                return !isHidden;
            },
            resetAndSpin: function () {
                removeStorage(PET_POS_KEY);
                clearWidgetPosition();
                if (isHidden) {
                    isHidden = false;
                    writeStorage(PET_HIDDEN_KEY, '0');
                    applyHiddenState();
                }
                var text = spinLines[spinCount % spinLines.length];
                spinCount += 1;
                playSpin(3, text);
            },
            onChange: function (fn) {
                stateListeners.push(fn);
            }
        };
    }

    initSceneEngine();
    initLiveClock();
    bindCopyButtons();
    initImageLightbox();
    initSubpageControls();
    initSceneStage25D();
    var ambient = initAmbientCanvas();
    var pet = initCirnoFumo();
    var crystal = initCrystalGlint();
    var overlays = initRoomOverlays();
    initDeskInteractions(ambient, pet, crystal, overlays);
})();
