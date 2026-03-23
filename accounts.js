/**
 * ENDIS Global Text Interception System
 *
 * This is NOT a page-level effect. It is a platform-level text interception layer
 * that operates below page logic and above rendering output.
 *
 * All text nodes in the DOM are intercepted and obfuscated before becoming visible.
 * The system treats the entire document as a single surface, not a collection of pages.
 */

(function() {
    'use strict';

    // ============================================
    // Character Substitution Maps
    // ============================================
    const CHAR_MAPS = {
        // Level 1: Cyrillic/Greek lookalikes (subtle)
        L1: {
            'A':'А','B':'В','C':'С','E':'Е','H':'Н','I':'Ι','J':'Ј','K':'Κ','M':'М',
            'N':'Ν','O':'О','P':'Р','S':'Ѕ','T':'Т','X':'Х','Y':'Υ','Z':'Ζ',
            'a':'а','c':'с','e':'е','i':'і','j':'ј','o':'о','p':'р','s':'ѕ','x':'х','y':'у'
        },
        // Level 2: Cherokee + more substitutions
        L2: {
            'A':'Ꭺ','B':'Ᏼ','C':'Ꮯ','D':'Ꭰ','E':'Ꭼ','G':'Ꮐ','H':'Ꮋ','K':'Ꮶ',
            'L':'Ꮮ','M':'Ꮇ','O':'Ꮎ','P':'Ꮲ','R':'Ꮢ','S':'Ꮪ','T':'Ꭲ','W':'Ꮃ',
            'a':'ɑ','b':'ƅ','d':'ԁ','g':'ɡ','h':'һ','l':'ӏ','n':'ո','q':'զ','r':'г'
        },
        // Level 3+: Additional substitutions
        L3: {
            'D':'Ꭰ','F':'Ғ','L':'Ꮮ','Q':'Ԛ','U':'Ս','V':'Ѵ',
            'f':'ғ','k':'κ','m':'м','t':'т','u':'ս','v':'ѵ','w':'ѡ','z':'ᴢ'
        }
    };

    // Zero-width characters for higher levels
    const ZWSP = '\u200B';
    const COMBINING = ['\u0300','\u0301','\u0302','\u0303','\u0304'];

    // ============================================
    // State
    // ============================================
    const textNodeMap = new WeakMap(); // textNode -> { original, processed }
    let currentLevel = 0;
    let isActive = false;
    let globalObserver = null;

    // ============================================
    // Storage Integration
    // ============================================
    function getStoredLevel() {
        try {
            const stored = localStorage.getItem('endis_stealthLevel');
            if (stored === null) return 4; // Default to max stealth
            const parsed = JSON.parse(stored);
            return typeof parsed === 'number' ? parsed : parseInt(parsed, 10) || 4;
        } catch {
            return 4;
        }
    }

    function setStoredLevel(level) {
        localStorage.setItem('endis_stealthLevel', JSON.stringify(level));
    }

    // ============================================
    // Text Obfuscation Engine
    // ============================================
    function getCharMap(level) {
        const map = {};
        if (level >= 1) Object.assign(map, CHAR_MAPS.L1);
        if (level >= 2) Object.assign(map, CHAR_MAPS.L2);
        if (level >= 3) Object.assign(map, CHAR_MAPS.L3);
        return map;
    }

    function obfuscateText(text, level) {
        if (level === 0 || !text) return text;

        const map = getCharMap(level);
        let result = '';

        for (let i = 0; i < text.length; i++) {
            const char = text[i];
            result += map[char] || char;

            // Level 4+: Insert zero-width spaces periodically
            if (level >= 4 && i > 0 && i % 5 === 0 && /\S/.test(char)) {
                result += ZWSP;
            }
        }

        return result;
    }

    function deobfuscateText(text) {
        if (!text) return text;

        // Remove zero-width characters
        let result = text.replace(/[\u200B\u200C\u200D]/g, '');

        // Build reverse map
        const reverseMap = {};
        [CHAR_MAPS.L1, CHAR_MAPS.L2, CHAR_MAPS.L3].forEach(map => {
            Object.entries(map).forEach(([orig, sub]) => {
                reverseMap[sub] = orig;
            });
        });

        // Apply reverse substitution
        let final = '';
        for (const char of result) {
            final += reverseMap[char] || char;
        }

        return final;
    }

    // ============================================
    // Text Node Processing
    // ============================================
    function shouldProcessNode(node) {
        // Skip script, style, and other non-visible elements
        const parent = node.parentNode;
        if (!parent) return false;

        const tagName = parent.tagName?.toUpperCase();
        if (['SCRIPT', 'STYLE', 'NOSCRIPT', 'TEXTAREA', 'INPUT', 'CODE', 'PRE'].includes(tagName)) {
            return false;
        }

        // Skip if parent is contenteditable
        if (parent.isContentEditable) return false;

        // Skip empty or whitespace-only nodes
        if (!node.textContent || !node.textContent.trim()) return false;

        return true;
    }

    function processTextNode(node) {
        if (!shouldProcessNode(node)) return;

        // Get or create entry in map
        let entry = textNodeMap.get(node);

        if (!entry) {
            // First time seeing this node - store original
            entry = { original: node.textContent, level: 0 };
            textNodeMap.set(node, entry);
        }

        // Apply obfuscation based on current level
        if (isActive && currentLevel > 0) {
            const obfuscated = obfuscateText(entry.original, currentLevel);
            if (node.textContent !== obfuscated) {
                node.textContent = obfuscated;
            }
            entry.level = currentLevel;
        } else if (entry.level > 0) {
            // Restore original
            if (node.textContent !== entry.original) {
                node.textContent = entry.original;
            }
            entry.level = 0;
        }
    }

    function walkTextNodes(root, callback) {
        const walker = document.createTreeWalker(
            root,
            NodeFilter.SHOW_TEXT,
            null,
            false
        );

        let node;
        while (node = walker.nextNode()) {
            callback(node);
        }
    }

    function processAllTextNodes() {
        walkTextNodes(document.body, processTextNode);

        // Also process shadow DOMs if any
        document.querySelectorAll('*').forEach(el => {
            if (el.shadowRoot) {
                walkTextNodes(el.shadowRoot, processTextNode);
            }
        });
    }

    // ============================================
    // Mutation Observer - Global Interception
    // ============================================
    function handleMutations(mutations) {
        if (!isActive) return;

        for (const mutation of mutations) {
            if (mutation.type === 'childList') {
                // Process new nodes
                mutation.addedNodes.forEach(node => {
                    if (node.nodeType === Node.TEXT_NODE) {
                        processTextNode(node);
                    } else if (node.nodeType === Node.ELEMENT_NODE) {
                        walkTextNodes(node, processTextNode);

                        // Handle shadow DOM
                        if (node.shadowRoot) {
                            walkTextNodes(node.shadowRoot, processTextNode);
                            observeShadowRoot(node.shadowRoot);
                        }
                    }
                });
            } else if (mutation.type === 'characterData') {
                // Text content changed
                const node = mutation.target;
                const entry = textNodeMap.get(node);

                if (entry) {
                    // Check if this was our own change
                    const expected = obfuscateText(entry.original, currentLevel);
                    if (node.textContent !== expected) {
                        // External change - update original and reprocess
                        entry.original = deobfuscateText(node.textContent);
                        processTextNode(node);
                    }
                } else {
                    // New text node we haven't seen
                    processTextNode(node);
                }
            }
        }
    }

    function observeShadowRoot(shadowRoot) {
        const observer = new MutationObserver(handleMutations);
        observer.observe(shadowRoot, {
            childList: true,
            subtree: true,
            characterData: true
        });
    }

    function startGlobalObserver() {
        if (globalObserver) return;

        globalObserver = new MutationObserver(handleMutations);
        globalObserver.observe(document.body, {
            childList: true,
            subtree: true,
            characterData: true,
            characterDataOldValue: true
        });

        // Observe existing shadow DOMs
        document.querySelectorAll('*').forEach(el => {
            if (el.shadowRoot) {
                observeShadowRoot(el.shadowRoot);
            }
        });
    }

    function stopGlobalObserver() {
        if (globalObserver) {
            globalObserver.disconnect();
            globalObserver = null;
        }
    }

    // ============================================
    // Activation / Level Control
    // ============================================
    function activate(level) {
        currentLevel = level;
        isActive = level > 0;

        if (isActive) {
            startGlobalObserver();
        }

        // Process all existing text nodes
        processAllTextNodes();
    }

    function deactivate() {
        isActive = false;
        currentLevel = 0;
        processAllTextNodes(); // Restore all to original
    }

    // Unicode-supporting font for obfuscated characters
    const UNICODE_FONT = "'Noto Sans', 'Segoe UI', 'Arial Unicode MS', sans-serif";
    const DEFAULT_FONT = "'Figtree', -apple-system, BlinkMacSystemFont, sans-serif";

    function applyStealthFont(active) {
        // Apply Unicode-supporting font when stealth is active
        if (active) {
            // Ensure Noto Sans is loaded for proper Unicode character rendering
            if (!document.querySelector('link[href*="Noto+Sans"]')) {
                const link = document.createElement('link');
                link.rel = 'stylesheet';
                link.href = 'https://fonts.googleapis.com/css2?family=Noto+Sans:wght@400;500;600;700&display=swap';
                document.head.appendChild(link);
            }
            document.body.style.fontFamily = UNICODE_FONT;
            document.documentElement.style.setProperty('--font-family', UNICODE_FONT);
        } else {
            document.body.style.fontFamily = DEFAULT_FONT;
            document.documentElement.style.setProperty('--font-family', DEFAULT_FONT);
        }
    }

    function setLevel(level) {
        level = Math.max(0, Math.min(4, parseInt(level) || 0));
        currentLevel = level;
        setStoredLevel(level);

        if (level > 0) {
            isActive = true;
            startGlobalObserver();
        } else {
            isActive = false;
        }

        // Apply Unicode font for proper character rendering
        applyStealthFont(level > 0);

        // Use non-blocking processing to prevent tab freezing
        processAllTextNodesAsync();
    }

    // Async processing to prevent UI freezing
    function processAllTextNodesAsync() {
        const nodes = [];
        walkTextNodes(document.body, node => nodes.push(node));

        // Also collect from shadow DOMs
        document.querySelectorAll('*').forEach(el => {
            if (el.shadowRoot) {
                walkTextNodes(el.shadowRoot, node => nodes.push(node));
            }
        });

        // Process in chunks using requestAnimationFrame
        let index = 0;
        const chunkSize = 50; // Process 50 nodes per frame

        function processChunk() {
            const end = Math.min(index + chunkSize, nodes.length);
            for (let i = index; i < end; i++) {
                processTextNode(nodes[i]);
            }
            index = end;

            if (index < nodes.length) {
                requestAnimationFrame(processChunk);
            }
        }

        if (nodes.length > 0) {
            requestAnimationFrame(processChunk);
        }
    }

    // ============================================
    // Cross-Tab Synchronization
    // ============================================
    window.addEventListener('storage', (e) => {
        if (e.key === 'endis_stealthLevel') {
            const newLevel = getStoredLevel();
            if (newLevel !== currentLevel) {
                setLevel(newLevel);
            }
        }
    });

    // ============================================
    // Initialization
    // ============================================
    function init() {
        currentLevel = getStoredLevel();
        isActive = currentLevel > 0;

        // Apply Unicode font if stealth is active
        applyStealthFont(isActive);

        // Start observing immediately
        if (document.body) {
            if (isActive) startGlobalObserver();
            processAllTextNodesAsync();
        } else {
            // Wait for body
            document.addEventListener('DOMContentLoaded', () => {
                if (isActive) startGlobalObserver();
                processAllTextNodesAsync();
            });
        }
    }

    // Run initialization as early as possible
    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', init);
    } else {
        init();
    }

    // Cleanup observer on page unload to prevent memory leaks
    window.addEventListener('pagehide', stopGlobalObserver);

    // ============================================
    // Public API
    // ============================================
    window.Stealth = {
        // Get current level
        getLevel: () => currentLevel,

        // Set level (0-4) - this is what the slider should call
        setLevel: setLevel,

        // Deprecated - kept for compatibility
        updateLevel: setLevel,

        // Force reprocess all text (async, non-blocking)
        refresh: processAllTextNodesAsync,

        // Sync version for mutation observer (processes immediately)
        refreshSync: processAllTextNodes,

        // Manual obfuscate/deobfuscate for edge cases
        obfuscate: obfuscateText,
        deobfuscate: deobfuscateText,

        // Check if active
        isActive: () => isActive,

        // Apply/remove Unicode font
        applyFont: applyStealthFont,

        // For debugging
        _getMap: () => textNodeMap,
        _getLevel: getStoredLevel
    };

    console.log('[Stealth] Global text interception active, level:', currentLevel);
})();

// ===== Ad Failure Handler =====
// Gracefully hide ad containers that fail to load
(function() {
    // Wait for DOM to be ready
    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', initAdHandler);
    } else {
        initAdHandler();
    }

    function initAdHandler() {
        // Monitor for ad iframes that fail
        const observer = new MutationObserver((mutations) => {
            mutations.forEach((mutation) => {
                mutation.addedNodes.forEach((node) => {
                    if (node.nodeName === 'IFRAME') {
                        handleAdIframe(node);
                    }
                    if (node.querySelectorAll) {
                        node.querySelectorAll('iframe').forEach(handleAdIframe);
                    }
                });
            });
        });

        observer.observe(document.body, {
            childList: true,
            subtree: true
        });

        // Also handle existing iframes
        document.querySelectorAll('iframe').forEach(handleAdIframe);
    }

    function handleAdIframe(iframe) {
        // Check if it's an ad iframe (in ad-banner container or from ad domain)
        const parent = iframe.closest('.ad-banner-desktop, .ad-banner-mobile');
        if (!parent) return;

        // Add error handler
        iframe.onerror = () => {
            hideAdContainer(parent);
        };

        // Check for load failure after a timeout
        setTimeout(() => {
            try {
                // If iframe has no content or about:blank, hide it
                if (!iframe.contentWindow ||
                    !iframe.src ||
                    iframe.src === 'about:blank' ||
                    iframe.offsetHeight < 10) {
                    hideAdContainer(parent);
                }
            } catch (e) {
                // Cross-origin error means content loaded (from ad domain)
                // This is actually successful - ad loaded from different domain
            }
        }, 5000);
    }

    function hideAdContainer(container) {
        if (container) {
            container.style.display = 'none';
            container.style.minHeight = '0';
            container.style.height = '0';
            container.style.margin = '0';
            container.style.padding = '0';
        }
    }
})();
