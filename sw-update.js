/**
 * ENDIS Stealth Mode Notification Modal
 * One-time modal to inform users about max stealth being enabled by default.
 * Shows exactly once per user (tracked via localStorage).
 */
(function() {
    'use strict';

    const MODAL_KEY = 'endis_stealthModalSeen';

    function hasSeenModal() {
        try {
            return localStorage.getItem(MODAL_KEY) === 'true';
        } catch { return false; }
    }

    function markModalSeen() {
        try {
            localStorage.setItem(MODAL_KEY, 'true');
        } catch {}
    }

    function createModal() {
        if (hasSeenModal()) return;

        const overlay = document.createElement('div');
        overlay.id = 'stealth-notify-modal';
        overlay.setAttribute('role', 'dialog');
        overlay.setAttribute('aria-modal', 'true');
        overlay.setAttribute('aria-label', 'Stealth Mode Notification');

        overlay.innerHTML = `
            <div class="snm-backdrop"></div>
            <div class="snm-dialog">
                <div class="snm-slides">
                    <div class="snm-slide snm-slide-active" data-slide="1">
                        <div class="snm-icon">🛡️</div>
                        <h2>Max Stealth Mode is On</h2>
                        <p>Max stealth mode is now enabled by default to help prevent your links from being blocked or flagged by network filters.</p>
                        <p class="snm-subtle">This applies text obfuscation across all pages for maximum protection. You can change this anytime in Settings.</p>
                        <button class="snm-btn snm-btn-primary" id="snm-next">Got it, next &rarr;</button>
                    </div>
                    <div class="snm-slide" data-slide="2">
                        <div class="snm-icon">💜</div>
                        <h2>Thanks for using Endis!</h2>
                        <p>We're always working to make your experience better and keep things running smooth.</p>
                        <p class="snm-subtle">Make sure to join <a href="https://discord.gg/unblocked" target="_blank" rel="noopener noreferrer" class="snm-link">discord.gg/unblocked</a> for more links, updates, and community support!</p>
                        <button class="snm-btn snm-btn-primary" id="snm-close">Close</button>
                    </div>
                </div>
                <div class="snm-dots">
                    <span class="snm-dot snm-dot-active" data-dot="1"></span>
                    <span class="snm-dot" data-dot="2"></span>
                </div>
            </div>
        `;

        // Inject styles
        const style = document.createElement('style');
        style.textContent = `
            #stealth-notify-modal {
                position: fixed;
                inset: 0;
                z-index: 99999;
                display: flex;
                align-items: center;
                justify-content: center;
                animation: snmFadeIn 0.3s ease;
            }
            @keyframes snmFadeIn {
                from { opacity: 0; }
                to { opacity: 1; }
            }
            .snm-backdrop {
                position: absolute;
                inset: 0;
                background: rgba(0,0,0,0.7);
                backdrop-filter: blur(4px);
                z-index: 0;
            }
            .snm-dialog {
                position: relative;
                background: var(--bg-secondary, #1e1e2e);
                border: 1px solid var(--border-primary, rgba(255,255,255,0.1));
                border-radius: 20px;
                padding: 2.5rem 2rem 1.5rem;
                max-width: 440px;
                width: 90%;
                text-align: center;
                box-shadow: 0 24px 48px rgba(0,0,0,0.4);
                z-index: 1;
            }
            .snm-slides { position: relative; }
            .snm-slide {
                display: none;
                animation: snmSlideIn 0.3s ease;
            }
            .snm-slide-active { display: block; }
            @keyframes snmSlideIn {
                from { opacity: 0; transform: translateX(20px); }
                to { opacity: 1; transform: translateX(0); }
            }
            .snm-icon {
                font-size: 3rem;
                margin-bottom: 1rem;
            }
            .snm-dialog h2 {
                color: var(--text-primary, #fff);
                font-family: 'Instrument Serif', Georgia, serif;
                font-size: 1.5rem;
                margin-bottom: 0.75rem;
            }
            .snm-dialog p {
                color: var(--text-secondary, #aaa);
                font-size: 0.95rem;
                line-height: 1.6;
                margin-bottom: 0.5rem;
            }
            .snm-subtle {
                font-size: 0.85rem !important;
                color: var(--text-muted, #777) !important;
            }
            .snm-link {
                color: var(--accent-primary, #d4647a);
                text-decoration: underline;
                font-weight: 600;
            }
            .snm-btn {
                margin-top: 1.25rem;
                padding: 0.7rem 2rem;
                border: none;
                border-radius: 10px;
                font-size: 0.95rem;
                font-weight: 600;
                cursor: pointer;
                font-family: 'Figtree', sans-serif;
                transition: transform 0.15s, background 0.2s;
            }
            .snm-btn:hover { transform: scale(1.03); }
            .snm-btn:active { transform: scale(0.98); }
            .snm-btn-primary {
                background: var(--accent-primary, #d4647a);
                color: #fff;
            }
            .snm-btn-primary:hover {
                background: var(--accent-hover, #c0556b);
            }
            .snm-dots {
                display: flex;
                gap: 8px;
                justify-content: center;
                margin-top: 1.25rem;
            }
            .snm-dot {
                width: 8px;
                height: 8px;
                border-radius: 50%;
                background: var(--bg-tertiary, #333);
                transition: background 0.2s;
            }
            .snm-dot-active {
                background: var(--accent-primary, #d4647a);
            }
        `;
        document.head.appendChild(style);
        document.body.appendChild(overlay);

        // Slide navigation — use event delegation on overlay for robustness
        // (direct getElementById can fail if DOM is mutated by other scripts)
        overlay.addEventListener('click', function(e) {
            const target = e.target;

            // "Got it, next" button
            if (target.id === 'snm-next' || target.closest('#snm-next')) {
                e.stopPropagation();
                var slides = overlay.querySelectorAll('.snm-slide');
                var dots = overlay.querySelectorAll('.snm-dot');
                slides[0].classList.remove('snm-slide-active');
                slides[1].classList.add('snm-slide-active');
                dots[0].classList.remove('snm-dot-active');
                dots[1].classList.add('snm-dot-active');
                return;
            }

            // "Close" button
            if (target.id === 'snm-close' || target.closest('#snm-close')) {
                e.stopPropagation();
                markModalSeen();
                overlay.style.animation = 'snmFadeIn 0.25s ease reverse';
                setTimeout(function() { overlay.remove(); }, 250);
                return;
            }
        });
    }

    // Init after DOM ready
    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', createModal);
    } else {
        createModal();
    }
})();
