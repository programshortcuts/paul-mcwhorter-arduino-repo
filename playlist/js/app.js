// app.js
import { initPlaylistLetterNav } from "./nav/playlist-letter-nav.js";
import { initSidebar } from "./ui/sidebar.js";
import { initKeyboardNav } from "./nav/keyboard-nav.js";
import { cycleSidebar } from "./nav/side-bar-nav.js";
import { focusLesson, focusAddText } from "./nav/lesson-focus.js";
import { changeTutorialLink } from "./ui/change-tutorial-link.js";

const pageWrapper = document.querySelector('.page-wrapper')
function initApp() {
    const landing = document.querySelector('.main-landing-page');
    landing.addEventListener('focus', () => {
        landing.querySelector('.note-steps')?.contentDocument?.querySelector('.lesson-page')?.focus();
    });
    // Set the default before a synchronous lesson can restore its own focus.
    pageWrapper.querySelector('[data-autoload]')?.focus({ preventScroll: true });
    initPlaylistLetterNav();
    initSidebar();
    initGloablListeners()
}

function initGloablListeners(){
    const guide = document.querySelector('.shortcut-guide');
    document.querySelector('#tutorialLink').addEventListener('keydown', focusAddText);
    // Catch C before the header's letter navigation. Editor key events stay in its iframe.
    document.addEventListener('keydown', e => {
        if (e.key.toLowerCase() !== 'c' || e.defaultPrevented || e.isComposing ||
            e.metaKey || e.ctrlKey || e.altKey || e.target.isContentEditable ||
            e.target.closest('dialog, input, textarea, select')) return;
        const landing = document.querySelector('.main-landing-page');
        const root = landing.querySelector('.note-steps')?.contentDocument || landing;
        const codes = [...root.querySelectorAll('.note-step pre.copy-code')].filter(code =>
            code.getClientRects().length && !code.closest('[hidden], [inert]') &&
            getComputedStyle(code).visibility === 'visible');
        if (!codes.length) return;
        e.preventDefault();
        guide.open = false;
        if (e.shiftKey) codes.reverse();
        const direction = e.shiftKey ? Node.DOCUMENT_POSITION_PRECEDING : Node.DOCUMENT_POSITION_FOLLOWING;
        const target = root === landing && landing.contains(e.target)
            ? codes.find(code => e.target.compareDocumentPosition(code) & direction) || codes[0]
            : codes[0];
        target.focus({ preventScroll: true });
        target.scrollIntoView({ block: 'center', inline: 'nearest' });
    }, true);
    document.addEventListener('keydown', e => {
        if (e.defaultPrevented || e.isComposing || e.metaKey || e.ctrlKey || e.altKey ||
            e.shiftKey || e.target.isContentEditable || e.target.closest('dialog, input, textarea, select')) return;
        const key = e.key.toLowerCase();
        if (key === 's' || key === 'h' || key === 'n') {
            e.preventDefault();
            if (e.repeat) return;
            if (key === 's') cycleSidebar();
            else if (key === 'n') document.querySelector('#playlistNav').focus();
            else document.querySelector('[data-nav-target="homepageLink"]').focus();
        } else if (key === 'k') {
            e.preventDefault();
            guide.querySelector('summary').focus();
        } else if (key === 'escape' && guide.open) {
            guide.open = false;
        } else if (key === 'm') {
            e.preventDefault();
            if (e.repeat) return;
            guide.open = false;
            if (document.querySelector('.note-steps')?.resumeLastItem?.(e)) return;
            focusLesson(!e.target.closest('.note-step'), true);
        }
    });
    guide.addEventListener('focusout', event => {
        if (!guide.contains(event.relatedTarget)) guide.open = false;
    });
    pageWrapper.addEventListener('keydown', e => {
        if (e.defaultPrevented || ['s', 'h'].includes(e.key.toLowerCase())) return;
        initKeyboardNav({
            e,
            container: pageWrapper
        })
        changeTutorialLink({e})        
    });
}


initApp();

