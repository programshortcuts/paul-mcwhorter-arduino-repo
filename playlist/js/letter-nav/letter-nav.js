// Mount once on the host page. A cycle can span same-origin frames.
export function initLetterNav({ targets, localTargets, shortcuts = {}, frames, numbers, passThrough }) {
    let enabled = false;
    let cycle;
    let timer;
    const status = document.createElement('div');
    status.className = 'letter-nav-status';
    status.setAttribute('role', 'status');
    document.body.append(status);

    function frameDocs() {
        return frames ? [...document.querySelectorAll(frames)].map(f => f.contentDocument).filter(Boolean) : [];
    }

    function toggle() {
        enabled = !enabled;
        cycle = null;
        for (const doc of [document, ...frameDocs()]) {
            doc.documentElement.classList.toggle('letter-nav-on', enabled);
        }
        status.textContent = 'LetterNav: ' + enabled;
        status.classList.add('show');
        clearTimeout(timer);
        timer = setTimeout(() => status.classList.remove('show'), 1800);
    }

    function visible(el) {
        return el && !el.closest('[hidden], [inert], :disabled') && el.getClientRects().length &&
            el.ownerDocument.defaultView.getComputedStyle(el).visibility === 'visible';
    }

    function navigate(event) {
        if (event.isComposing || event.defaultPrevented || event.altKey || event.ctrlKey) return;
        const target = event.target;
        const key = event.key.toLowerCase();
        if (event.metaKey && event.shiftKey && key === 'x') {
            event.preventDefault();
            event.stopImmediatePropagation();
            if (!event.repeat) toggle();
            return;
        }
        if (!enabled || event.metaKey || target.isContentEditable ||
            target.closest('input, textarea, select, dialog') || passThrough?.(event)) return;
        const digit = /^(?:Digit|Numpad)([0-9])$/.exec(event.code)?.[1] ?? (/^[0-9]$/.test(key) ? key : null);
        if (!digit && !/^[a-z]$/.test(key)) {
            if (key !== 'shift') cycle = null;
            return;
        }

        const docs = [document, ...frameDocs()];
        // A numbered title like "2. Example" matches both 2 and E.
        const initial = digit ? /[a-z0-9]/i : /[a-z]/i;
        const matchesKey = el =>
            el.textContent.match(initial)?.[0].toLowerCase() === (digit ?? key) && visible(el);
        // Keep matching initials inside an open menu, even for global shortcuts.
        const local = localTargets && !digit
            ? [...document.querySelectorAll(localTargets)].filter(matchesKey) : [];
        const matches = local.length ? local :
            docs.flatMap(doc => [...doc.querySelectorAll(targets)]).filter(matchesKey);
        // Keep the original number scope when a match moves focus into another list or frame.
        const continuing = !event.shiftKey && cycle?.key === (digit ?? key) && cycle.last === target;
        let primary;
        if (digit) {
            primary = continuing ? cycle.primary : numbers?.(event, Number(digit), matches);
            // Let the application's own number handler run when it has no extra matches.
            if (primary === null) return;
        } else {
            primary = local.length ? [] : [shortcuts[key]?.()];
        }
        event.preventDefault();
        event.stopImmediatePropagation();
        if (event.repeat) return;
        const stops = [...new Set([...(primary || []).filter(visible), ...matches])];
        if (!stops.length) return;
        // A fresh positional jump takes priority over a text match at the current focus.
        const index = !continuing && !event.shiftKey && primary?.some(visible) &&
            !primary.includes(target) ? -1 : stops.indexOf(target);
        const next = event.shiftKey && !digit
            ? stops.at(index <= 0 ? -1 : index - 1)
            : stops[(index + 1) % stops.length];
        next.focus({ preventScroll: true });
        next.scrollIntoView({ block: 'nearest', inline: 'nearest' });
        cycle = { key: digit ?? key, last: next, primary };
    }

    const bound = new WeakSet();
    function bind(doc) {
        if (!doc?.documentElement || bound.has(doc)) return;
        bound.add(doc);
        cycle = null;
        doc.documentElement.classList.toggle('letter-nav-on', enabled);
        doc.defaultView.addEventListener('keydown', navigate, true);
        doc.addEventListener('pointerdown', () => { cycle = null; }, true);
    }

    bind(document);
    if (frames) {
        for (const doc of frameDocs()) bind(doc);
        function bindFrame(event) {
            if (event.target.matches?.(frames)) bind(event.target.contentDocument);
        }
        document.addEventListener('letter-nav-ready', bindFrame, true);
        document.addEventListener('load', bindFrame, true);
    }
}
