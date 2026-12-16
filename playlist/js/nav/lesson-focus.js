const landing = document.querySelector('.main-landing-page');
const positions = new Map();
let lastElement;
let restore;
let lastStep;
let stopTracking;
let pending;
let ready = true;

export function beginLesson() {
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
        // Keep the live element until the page is rebuilt, then locate it within its step.
        const path = [];
        for (let node = lastElement; node !== (lastStep || root); node = node.parentElement) {
            path.unshift([...node.parentElement.children].indexOf(node));
        }
        positions.set(page.id, {
            step: lastStep ? [...root.querySelectorAll('.note-step')].indexOf(lastStep) : -1,
            path,
            tag: lastElement.localName
        });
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
    if (pending && document.activeElement === pending.origin) focusLesson(pending.resume, pending.fromMainKey);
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

export function focusLesson(resume, fromMainKey = false) {
    if (!ready) {
        pending = { origin: document.activeElement, resume, fromMainKey };
        return;
    }
    const editor = landing.querySelector('.note-editor')?.contentDocument;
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
