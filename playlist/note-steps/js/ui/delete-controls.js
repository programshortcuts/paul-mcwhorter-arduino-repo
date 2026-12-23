NoteSteps.initDeleteControls = function (container, history, zoom, navigationItems, moveBlock) {
    const copy = document.querySelector('#copy-item');
    const cross = document.querySelector('#remove-item');
    const dialog = document.querySelector('#confirm-delete');
    const selector = '[data-field="title"], .note-text > p, [data-block], .note-step';
    let selected, start, timer, pending, resumeAt, suppressClick;
    let range = [], anchor, end;
    let modifierTap = false;

    function clearHold() {
        clearTimeout(timer);
        start = null;
        container.classList.remove('selecting-items');
    }

    function clear() {
        modifierTap = false;
        clearHold();
        selected?.classList.remove('item-selected');
        selected = null;
        for (const el of range) el.classList.remove('range-selected');
        range = [];
        anchor = end = null;
        copy.hidden = cross.hidden = true;
    }

    container.addEventListener('step-locking', clear);

    function content(step) {
        const items = navigationItems(step).filter(node => node.matches('[data-field], img, video'));
        // A neighboring card can align with the middle of a text column.
        // Select consecutive paragraphs before crossing to the other column.
        const columns = new Set();
        return items.flatMap(node => {
            if (!node.matches('.note-text > p')) return [node];
            const column = node.parentElement;
            if (columns.has(column)) return [];
            columns.add(column);
            return [...column.children];
        });
    }

    function showCross(node) {
        const rect = node.getBoundingClientRect();
        cross.hidden = false;
        const row = node.closest('.note-step')?.getBoundingClientRect() || rect;
        cross.style.left = Math.max(4, Math.min(row.right - 48, innerWidth - 48)) + 'px';
        const top = Math.max(4, Math.min(rect.bottom - 44, innerHeight - 48));
        cross.style.top = top + 'px';
        copy.hidden = range.length !== 1 || node.matches('.note-step');
        if (!copy.hidden) {
            const right = Math.min(row.right, innerWidth) - 4;
            copy.style.left = Math.max(4, right - copy.offsetWidth - (top < 56 ? 52 : 0)) + 'px';
            copy.style.top = (top < 56 ? top : top - 52) + 'px';
        }
    }

    function extend(items, node, pointer) {
        const first = items.indexOf(anchor), last = items.indexOf(node);
        if (first < 0 || last < 0) return;
        for (const el of range) el.classList.remove('range-selected');
        end = node;
        range = items.slice(Math.min(first, last), Math.max(first, last) + 1);
        for (const el of range) el.classList.add('range-selected');
        if (pointer) showCross(node);
        else {
            node.focus({ preventScroll: true });
            node.scrollIntoView({ block: 'nearest', inline: 'nearest' });
        }
    }

    function neighbor(elements) {
        const step = elements[0].closest('.note-step');
        if (elements[0] === step) {
            return step.nextElementSibling || step.previousElementSibling || document.querySelector('#add-note-step');
        }
        const items = navigationItems(step);
        const removed = node => elements.some(el => el.contains(node));
        const index = items.findIndex(removed);
        const remaining = node => !removed(node) && node.matches('[data-field], img, video');
        return items.slice(index + 1).find(remaining) || items.findLast(remaining) ||
            step.querySelector('.add-menu > summary') || step;
    }

    function confirmRemoval(nodes) {
        const elements = [...new Set(nodes.map(node => node.closest(selector)))];
        const el = elements[0];
        if (!el || elements.some(item => item?.closest('.is-locked, .step-lock')) || !elements.every(item => container.contains(item))) return;
        const titleOnly = elements.length === 1 && el.matches('[data-field="title"]');
        if (titleOnly && !el.textContent) {
            clear();
            return el.focus();
        }
        const kind = el.matches('.note-step') ? 'note-step and all its contents' :
            el.matches('p') ? 'paragraph' : 'element';
        document.querySelector('#delete-question').textContent = titleOnly
            ? 'Are you sure you want to clear this title?'
            : elements.length > 1 ? 'Are you sure you want to delete these ' + elements.length + ' selected items?'
            : 'Are you sure you want to delete this ' + kind + '?';
        dialog.querySelector('[value="delete"]').textContent = titleOnly ? 'Clear' : 'Delete';
        pending = elements;
        dialog.returnValue = '';
        dialog.showModal();
    }

    copy.onclick = () => {
        range[0]?.dispatchEvent(new CustomEvent('copy-note-item', { bubbles: true }));
        clear();
    };
    cross.onclick = () => {
        if (range.length) confirmRemoval(range);
    };
    dialog.addEventListener('close', () => {
        const elements = pending;
        pending = null;
        if (!elements || dialog.returnValue !== 'delete') return;
        if (!elements.every(el => container.contains(el))) return clear();
        clear();
        zoom.collapse();
        const step = elements[0].closest('.note-step');
        resumeAt = neighbor(elements);
        history.remove(elements);
        if (step.isConnected && !resumeAt.getClientRects().length) resumeAt = content(step)[0] || step;
        resumeAt.focus({ preventScroll: true });
        resumeAt.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    });

    function blankStep(target) {
        return target.matches('.note-step, .note-blocks, .note-text') &&
            target.closest('.note-step:not(.is-compact)');
    }

    function openInsertion(step, x, y) {
        step.dispatchEvent(new CustomEvent('insert-at-line', {
            bubbles: true, detail: { x, y }
        }));
    }

    container.addEventListener('dblclick', event => {
        if (event.button !== 0 || event.sourceCapabilities?.firesTouchEvents ||
            !matchMedia('(any-pointer: fine)').matches) return;
        const step = blankStep(event.target);
        if (!step) return;
        event.preventDefault();
        clear();
        window.getSelection().removeAllRanges();
        openInsertion(step, event.clientX, event.clientY);
    });

    document.addEventListener('pointerdown', event => {
        if (dialog.open || event.target === copy || event.target === cross || !event.isPrimary || event.button !== 0 ||
            event.target.closest('.media-stage.enlarge video')) return;
        clear();
        suppressClick = false;
        if (event.target.closest('.is-locked, .step-lock')) return;
        const blank = blankStep(event.target);
        const el = blank || event.target.closest(selector);
        if (!el || !container.contains(el)) return;
        selected = el;
        el.classList.add('item-selected');
        if (event.altKey || event.shiftKey || event.target.isContentEditable ||
            event.target.closest('button, input, summary, a, textarea, select')) return;
        const visual = NoteSteps.mediaTarget(event.target) || event.target.closest('[data-field]') || el;
        if (event.target === visual && visual.matches('video') && event.clientY > visual.getBoundingClientRect().bottom - 44) return;
        start = { id: event.pointerId, x: event.clientX, y: event.clientY };
        timer = setTimeout(() => {
            if (!el.isConnected) return;
            const items = content(el.closest('.note-step'));
            start.items = items.includes(visual) ? items : [visual];
            anchor = visual;
            suppressClick = true;
            el.classList.remove('item-selected');
            container.classList.add('selecting-items');
            window.getSelection().removeAllRanges();
            extend(start.items, visual, true);
            if (blank) openInsertion(blank, start.x, start.y);
        }, 550);
    });

    document.addEventListener('pointermove', event => {
        if (!start || event.pointerId !== start.id) return;
        if (!start.items) {
            if (Math.hypot(event.clientX - start.x, event.clientY - start.y) > 10) clearHold();
            return;
        }
        // Let the drag handler take over after a stationary hold on a movable block.
        if (event.pointerType === 'touch' &&
            anchor?.closest('.note-text > p, .code-container, .media-stage img, .media-stage video') &&
            Math.hypot(event.clientX - start.x, event.clientY - start.y) >= 11) {
            clear();
            return;
        }
        // Other long presses extend the selection.
        event.stopImmediatePropagation();
        if (event.cancelable) event.preventDefault();
        const hit = document.elementFromPoint(event.clientX, event.clientY);
        const node = hit?.closest('[data-field], img, video');
        if (node && node !== end) extend(start.items, node, true);
    }, true);
    document.addEventListener('pointerup', event => {
        if (start?.id === event.pointerId) clearHold();
    });
    document.addEventListener('pointercancel', event => {
        if (start?.id === event.pointerId) clear();
    });
    function reposition() {
        if (!cross.hidden && end?.isConnected) showCross(end);
        else clearHold();
    }
    document.addEventListener('scroll', reposition, true);
    window.addEventListener('resize', reposition);
    container.addEventListener('contextmenu', event => {
        if (start || range.length) event.preventDefault();
    });
    container.addEventListener('click', event => {
        if (!suppressClick) return;
        event.preventDefault();
        event.stopImmediatePropagation();
        suppressClick = false;
    }, true);

    // Wait for release so a selection shortcut isn't mistaken for a tap.
    document.addEventListener('keyup', event => {
        if (modifierTap && ['Shift', 'Meta', 'Control'].includes(event.key)) clear();
    });
    // Keep the desktop Shift+Delete shortcut tied to an explicit Shift press.
    let shiftPressed = false;
    window.addEventListener('keyup', event => {
        if (event.key === 'Shift') shiftPressed = false;
    }, true);
    window.addEventListener('blur', () => {
        modifierTap = false;
        shiftPressed = false;
    });
    document.addEventListener('keydown', event => {
        if (event.key === 'Shift') shiftPressed = true;
        if (dialog.open || event.isComposing || event.defaultPrevented) return;
        const target = event.target;
        if (target.closest('.is-locked, .step-lock')) return;
        const editing = target.isContentEditable || target.matches('input, textarea, select');
        const command = event.metaKey || event.ctrlKey;
        modifierTap = range.length && command && event.shiftKey &&
            ['Shift', 'Meta', 'Control'].includes(event.key);
        if (!editing && range.length && event.shiftKey && !command && !event.altKey &&
            ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(event.key)) {
            event.preventDefault();
            moveBlock(event, range, end);
            if (!cross.hidden) showCross(end);
            return;
        }
        if (!editing && command && event.shiftKey && !event.altKey &&
            ['ArrowUp', 'ArrowDown'].includes(event.key) && container.contains(target)) {
            const step = target.closest('.note-step');
            if (!step) return;
            const items = content(step);
            if (!items.includes(target)) return;
            event.preventDefault();
            const direction = event.key === 'ArrowUp' ? -1 : 1;
            if (!anchor || target !== end || !items.includes(anchor)) {
                clear();
                anchor = target;
                window.getSelection().removeAllRanges();
                extend(items, target, false);
            } else {
                extend(items, items[items.indexOf(target) + direction] || target, false);
            }
            return;
        }
        if (event.key === 'Escape' && range.length) {
            event.preventDefault();
            clear();
            return;
        }
        if (event.key === 'Tab' && !event.shiftKey && !command && !event.altKey &&
            (target === document.body || target.id === 'undo-change') &&
            resumeAt?.isConnected && resumeAt.getClientRects().length) {
            event.preventDefault();
            resumeAt.focus();
            return;
        }
        if (command && !event.altKey && event.key.toLowerCase() === 'z') {
            if (editing) return;
            clear();
            if (history.move(event.shiftKey)) event.preventDefault();
            return;
        }
        if (!['Delete', 'Backspace'].includes(event.key)) {
            if (range.length && !['Control', 'Meta', 'Shift', 'Alt'].includes(event.key)) clear();
            return;
        }
        if (command || event.altKey || event.repeat) return;
        // Touch keyboards can synthesize Shift or retarget Backspace during editing.
        // Leave deletion to the keyboard even if focus briefly leaves the field.
        const touchKeyboard = matchMedia('(pointer: coarse)').matches ||
            (editing && navigator.maxTouchPoints > 0);
        if (touchKeyboard && (editing || event.key === 'Backspace')) return;
        if (editing && !(event.shiftKey && shiftPressed)) return;
        if (range.length && !editing) {
            event.preventDefault();
            confirmRemoval(range);
            return;
        }
        if (target.closest('.add-menu')) return;
        let el = target.closest(selector);
        if (event.shiftKey) {
            if (!container.contains(target) || target.closest('input, textarea, select, summary')) return;
            if (!el || (el.matches('.note-step') && target !== el)) return;
        } else {
            if (!window.getSelection().isCollapsed) return;
            if (!el && selected?.isConnected) el = selected;
            if (!el) return;
        }
        event.preventDefault();
        confirmRemoval([el]);
    }, true);
};
