const landing = document.querySelector('.main-landing-page');
const positions = new Map();
let lastElement;
let restore;
let lastStep;
let stopTracking;
let pending;
let ready = true;

// Keep each playlist tab independent, including when two tabs show the same URL.
const sessionKey = 'arduino:resume:' + location.pathname;
let activeId;
let startup;

export function initialLesson(pages, fallback) {
    try {
        const saved = JSON.parse(sessionStorage.getItem(sessionKey));
        const page = pages.find(item => item.id === saved?.pageId);
        if (page) {
            startup = saved;
            if (Array.isArray(saved.position?.path)) positions.set(page.id, saved.position);
            return page;
        }
    } catch {
        // Storage may be unavailable in a private browser.
    }
    return fallback;
}

function rememberPosition(id, root, element) {
    const step = element.closest('.note-step');
    const path = [];
    for (let node = element; node !== (step || root); node = node.parentElement) {
        path.unshift([...node.parentElement.children].indexOf(node));
    }
    positions.set(id, {
        step: step ? [...root.querySelectorAll('.note-step')].indexOf(step) : -1,
        path,
        tag: element.localName
    });
}

function saveSession() {
    if (activeId == null) return;
    // A keyboard move can change the path without firing another focus event.
    const target = document.activeElement;
    const editor = landing.querySelector('.note-steps')?.contentDocument;
    const root = editor?.querySelector('.lesson-page') || landing;
    const focused = root.ownerDocument.activeElement;
    if (root.contains(focused) && !focused.matches('iframe')) {
        rememberPosition(activeId, root, focused);
    } else if (lastElement && root.contains(lastElement)) {
        rememberPosition(activeId, root, lastElement);
    }
    const link = target.closest('#sideBarList li')?.querySelector(':scope > a');
    const state = {
        pageId: activeId,
        position: positions.get(activeId),
        inLesson: landing.contains(target),
        sidebarId: link?.dataset.pageId,
        toggle: target.matches('.submenu-toggle'),
        control: target.id,
        nav: target.dataset.navTarget,
        guide: target.matches('.shortcut-guide > summary')
    };
    try {
        sessionStorage.setItem(sessionKey, JSON.stringify(state));
    } catch {
        // Navigation still works without session storage.
    }
}

window.addEventListener('pagehide', saveSession);
document.addEventListener('visibilitychange', () => {
    if (document.hidden) saveSession();
});

function restoreSession(saved) {
    if (document.activeElement !== landing && document.activeElement !== document.body) return;
    if (saved.inLesson) {
        const target = restore?.();
        if (target && !target.matches('summary')) {
            const details = target.closest('details');
            if (details) details.open = true;
        }
        focusLesson(positions.has(saved.pageId));
        return;
    }
    let target;
    if (saved.sidebarId) {
        const link = [...document.querySelectorAll('#sideBarList a')]
            .find(item => item.dataset.pageId === saved.sidebarId);
        target = saved.toggle ? link?.parentElement.querySelector('.submenu-toggle') : link;
    } else if (saved.control) target = document.getElementById(saved.control);
    else if (saved.guide) target = document.querySelector('.shortcut-guide > summary');
    else if (saved.nav) target = [...document.querySelectorAll('[data-nav-target]')]
        .find(item => item.dataset.navTarget === saved.nav);
    target?.focus();
}

export function beginLesson(id) {
    if (activeId != null) startup = null;
    activeId = id;
    stopTracking?.();
    lastElement = null;
    lastStep = null;
    pending = null;
    ready = false;
}

export function lessonReady(page, root = landing) {
    const saved = positions.get(page.id);
    lastStep = saved && root.querySelectorAll('.note-step')[saved.step];

    function remember(event) {
        lastElement = event.target;
        lastStep = lastElement.closest('.note-step');
        rememberPosition(page.id, root, lastElement);
    }

    // File previews may finish loading after the iframe's load event.
    function restoredElement() {
        if (!saved) return null;
        const base = saved.step === -1 ? root : lastStep;
        const node = saved.path.reduce((parent, index) => parent?.children[index], base);
        return node?.localName === saved.tag ? node : null;
    }

    stopTracking?.();
    root.addEventListener('focusin', remember);
    stopTracking = () => root.removeEventListener('focusin', remember);
    restore = restoredElement;
    ready = true;
    const session = startup;
    startup = null;
    if (pending && document.activeElement === pending.origin) focusLesson(pending.resume, pending.fromMainKey);
    else if (session) restoreSession(session);
    pending = null;
}

export function focusAddText(event) {
    if (event.key.toLowerCase() !== 't' || event.isComposing || event.metaKey ||
        event.ctrlKey || event.altKey || event.shiftKey) return;
    const button = lastStep?.querySelector('.add-menu[open] [data-add="text"]');
    if (!button?.getClientRects().length) return;
    event.preventDefault();
    if (!event.repeat) button.focus();
}

export function focusLesson(resume, fromMainKey = false, event) {
    // Release the drawer's inert background before focusing the lesson or its iframe.
    if (landing.inert) landing.dispatchEvent(new Event('beforelessonfocus'));
    if (event && landing.querySelector('.note-steps')?.resumeLastItem?.(event)) return;
    if (!ready) {
        pending = { origin: document.activeElement, resume, fromMainKey };
        return;
    }
    const editor = landing.querySelector('.note-steps')?.contentDocument;
    const root = editor?.querySelector('.lesson-page') || landing;
    const targets = resume ? [lastElement || restore?.(), lastStep, root.querySelector('.note-step'),
        root.querySelector('#add-note-step'), root] : [root];
    for (const target of targets) {
        if (!target || !root.contains(target) || !target.getClientRects().length) continue;
        target.focus({ preventScroll: true });
        if (target.ownerDocument.activeElement !== target) continue;
        if (fromMainKey && target === root) {
            editor?.defaultView.scrollTo({ top: 0 });
            window.scrollTo({ top: 0 });
            break;
        }
        target.scrollIntoView({ block: target === root ? 'start' : 'center', inline: 'nearest' });
        break;
    }
}
