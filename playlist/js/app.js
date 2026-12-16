// app.js
import { initSidebar } from "./ui/sidebar.js";
import { initKeyboardNav } from "./nav/keyboard-nav.js";
import { cycleSidebar } from "./nav/side-bar-nav.js";
import { focusLesson, focusAddText } from "./nav/lesson-focus.js";
import { changeTutorialLink } from "./ui/change-tutorial-link.js";

const pageWrapper = document.querySelector('.page-wrapper')
function initApp() {
    const landing = document.querySelector('.main-landing-page');
    landing.addEventListener('focus', () => {
        landing.querySelector('.note-editor')?.contentDocument?.querySelector('.lesson-page')?.focus();
    });
    initSidebar();
    initGloablListeners()
    const allEls_TEMPORARY = pageWrapper.querySelectorAll('*')
    allEls_TEMPORARY.forEach(el => {
        if (el.hasAttribute('data-autoload')){
            el.focus({ preventScroll: true })
        }
    })
}

function initGloablListeners(){
    const guide = document.querySelector('.shortcut-guide');
    document.querySelector('#tutorialLink').addEventListener('keydown', focusAddText);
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

