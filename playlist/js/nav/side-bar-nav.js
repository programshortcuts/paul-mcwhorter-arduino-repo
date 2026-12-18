// nav/side-bar-nav.js

import { tutorialLink } from "../ui/change-tutorial-link.js";
import { focusLesson } from "./lesson-focus.js";

const sidebarButton = document.querySelector('#sideBarBtn');
const list = document.querySelector('#sideBarList');
let lastPageId;
let activePageId;
let fromOutside;

export function rememberSidebarPage(id) {
    activePageId = lastPageId = id;
}

function visibleLinks() {
    return [...list.querySelectorAll('a')].filter(link => !link.closest('[hidden]'));
}

function parentLink(target) {
    return target.closest('#sideBarList ul')?.parentElement.querySelector(':scope > a');
}

list.addEventListener('focusin', event => {
    if (event.target.matches('a')) lastPageId = event.target.dataset.pageId;
});

function focusSidebarLink(id) {
    if (sidebarButton.getAttribute('aria-expanded') === 'false') sidebarButton.click();
    const remembered = [...list.querySelectorAll('a')].find(link => link.dataset.pageId === id);
    if (!remembered) return (visibleLinks()[0] || sidebarButton).focus();
    const ancestors = [];
    for (let link = parentLink(remembered); link; link = parentLink(link)) ancestors.unshift(link);
    for (const link of ancestors) {
        if (link.getAttribute('aria-expanded') === 'false') {
            link.parentElement.querySelector(':scope > .submenu-toggle').click();
        }
    }
    remembered.focus();
}

// Only a consecutive S after returning from the lesson skips the parent links.
list.addEventListener('focusout', () => fromOutside = null);
list.addEventListener('pointerdown', () => fromOutside = null);
list.addEventListener('keydown', event => {
    if (event.key.toLowerCase() !== 's') fromOutside = null;
});

export function cycleSidebar() {
    const current = document.activeElement;
    if (!current.closest('.side-bar')) {
        focusSidebarLink(activePageId);
        fromOutside = document.activeElement;
        return;
    }
    const parent = parentLink(current);
    if (current !== fromOutside && parent) {
        // Walking up with S is temporary. Keep the return link across every level.
        const returnId = lastPageId;
        parent.focus();
        lastPageId = returnId;
        return;
    }
    if (current.matches('#sideBarBtn, #editSideBarBtn, #createSidePage')) {
        focusSidebarLink(lastPageId);
    } else {
        sidebarButton.focus();
        window.scrollTo({ top: 0 });
    }
}

export function sideBarNav(e) {
    const plusBtn = document.querySelector('[data-nav-target="plus-btn"]')
    const editBtn = document.querySelector('[data-nav-target="edit-side-bar-btn"]')

    const key = e.key.toLowerCase();

    if (e.defaultPrevented || e.metaKey || e.ctrlKey || e.altKey || e.isComposing ||
        e.target.closest('dialog, input, textarea, [contenteditable]') || key === 'tab') return false;

    // Reveal the panel before keyboard shortcuts try to focus a hidden control.
    if (e.target === sidebarButton && sidebarButton.getAttribute('aria-expanded') === 'false' &&
        (['f', 'e', 'p', '+', '-'].includes(key) || /^[1-9]$/.test(key) ||
            (!e.shiftKey && ['arrowup', 'arrowdown'].includes(key)))) {
        sidebarButton.click();
    }

    if (!e.shiftKey && key === 'arrowright') {
        e.preventDefault();
        if (!e.repeat) focusLesson(true, true);
        return true;
    }

    const row = e.target.closest('#sideBarList li');
    const link = row?.querySelector(':scope > a');
    const toggle = row?.querySelector(':scope > .submenu-toggle');
    if (link === e.target && !e.shiftKey && [' ', 'arrowleft'].includes(key)) {
        e.preventDefault();
        const open = toggle?.getAttribute('aria-expanded') === 'true';
        if (key === ' ') {
            if (!e.repeat) toggle?.click();
        } else if (open) toggle.click();
        else parentLink(link)?.focus();
        return true;
    }

    if (!e.shiftKey && (key === 'arrowup' || key === 'arrowdown')) {
        const links = visibleLinks();
        const stops = [sidebarButton, ...links, plusBtn, editBtn];
        // Treat a row's delete button as its link, keeping destructive actions out of the cycle.
        const current = link || e.target;
        const index = stops.indexOf(current);
        if (index < 0) return false;
        e.preventDefault();
        const direction = key === 'arrowdown' ? 1 : -1;
        stops[(index + direction + stops.length) % stops.length].focus();
        return true;
    }

    if (key === '-') {
        e.preventDefault();
        if (e.repeat) return true;
        // Toggling rebuilds the rows. Restore the link for the same page.
        const id = e.target.closest('li')?.querySelector('a')?.dataset.pageId;
        editBtn.click();
        if (id) {
            const link = [...list.querySelectorAll('a')].find(item => item.dataset.pageId === id);
            link?.focus({ preventScroll: true });
        }
        return true;
    }

    if (/^[1-9]$/.test(key)) {
        const scope = e.target.closest('ul') || list;
        const siblings = scope.querySelectorAll(':scope > li > a');
        e.preventDefault();
        siblings[Number(key) - 1]?.focus();
        return true;
    }
    if (key === 'p' || key === '+') {
        e.preventDefault();
        plusBtn.focus();
        return true;
    }
    if (key === 'f' || key === 'e') {
        const links = visibleLinks();
        if (!links.length) return false;
        e.preventDefault();
        const index = links.indexOf(link);
        const start = index < 0 && key === 'e' ? 0 : index;
        links[(start + (key === 'f' ? 1 : -1) + links.length) % links.length].focus();
        return true;
    }

    if (key == 't') {
        
        console.log(tutorialLink)
        tutorialLink.focus()
    }
    return false;
}
