NoteSteps.initKeyboardNav = function (zoom, moveBlock) {
    const page = document.querySelector('.lesson-page');
    const addKeys = new Map([['t', 'text'], ['c', 'code'], ['i', 'image'], ['v', 'video']]);
    // Intercept preview arrows before native seeking, focus navigation and block moves.
    window.addEventListener('keydown', event => {
        if (!event.key.startsWith('Arrow') || event.defaultPrevented || event.isComposing ||
            event.metaKey || event.ctrlKey || event.altKey || document.querySelector('dialog[open]')) return;
        const video = page.querySelector('.media-stage.enlarge video');
        if (!video || event.target !== video) return;
        event.preventDefault();
        event.stopPropagation();

        if (event.key === 'ArrowUp' || event.key === 'ArrowDown') {
            const delta = event.key === 'ArrowUp' ? 0.05 : -0.05;
            video.volume = Math.max(0, Math.min(1, video.volume + delta));
            if (delta > 0) video.muted = false;
            return;
        }

        if (!Number.isFinite(video.duration) || video.duration <= 0) return;
        // Stay just inside the final frame instead of triggering playback completion.
        const last = Math.max(0, video.duration - 0.001);
        const forward = event.key === 'ArrowRight';
        const time = video.currentTime;
        let destination;
        if (event.shiftKey) destination = forward ? last : 0;
        else if (forward) destination = time >= last - 0.001 ? 0 : Math.min(last, time + 5);
        else destination = time <= 0.001 ? last : Math.max(0, time - 5);

        if (destination === 0 || destination === last) video.pause();
        video.currentTime = destination;
    }, true);

    // Handle menu choices before the document shortcuts for tutorial and media.
    page.addEventListener('keydown', event => {
        if (event.defaultPrevented || event.isComposing || event.metaKey || event.ctrlKey ||
            event.altKey || event.shiftKey || event.target.isContentEditable ||
            event.target.matches('input, textarea, select')) return;
        const type = addKeys.get(event.key.toLowerCase());
        if (!type) return;
        const menu = event.target.closest('.note-step')?.querySelector('.add-menu[open]');
        const button = menu?.querySelector('[data-add="' + type + '"]');
        if (!button || !visible(button) || (type === 'text' && event.target === button)) return;
        if (event.repeat) event.preventDefault();
        else go(event, button);
    });

    function visible(node) {
        if (node.disabled || node.closest('[inert], [hidden]') || !node.getClientRects().length) return false;
        const closed = node.closest('details:not([open])');
        return (!closed || node === closed.querySelector('summary')) && getComputedStyle(node).visibility === 'visible';
    }
    function items(step) {
        // Measure on each keypress so dragging, undo and resizing need no cache updates.
        const targets = step.querySelectorAll('[data-field], a[href], img, video, button, summary, input');
        const positions = [...targets].filter(visible).map(node => {
            // Zoom transforms the media, but its stage stays in the original row.
            const box = node.closest('.media-stage') || node;
            let rect = box.getClientRects()[0];
            if (node.matches('p[data-field]')) {
                // A paragraph's box extends behind a left float. Its text starts beside it.
                const range = document.createRange();
                range.selectNodeContents(node);
                rect = range.getClientRects()[0] || rect;
            }
            return { node, top: rect.top, left: rect.left, height: rect.height };
        });
        positions.sort((a, b) => a.top - b.top);
        const rows = [];
        for (const position of positions) {
            const row = rows.at(-1);
            // Allow for paragraph padding and the baseline of inline links.
            const alignedMedia = position.node.matches('img, video') && row?.some(other =>
                other.node.matches('img, video') &&
                position.top - other.top <= Math.min(36, other.height / 2, position.height / 2));
            if (!row || (!alignedMedia && position.top - row[0].top > 14)) rows.push([position]);
            else row.push(position);
        }
        return rows.flatMap(row => row.sort((a, b) => a.left - b.left).map(item => item.node));
    }

    function navigationBox(node, horizontal = false) {
        // The first neighboring line can sit beside the code header, above the pre.
        const card = horizontal && node.closest('.code-container');
        if (card) return card.getBoundingClientRect();
        const stage = node.closest('.media-stage');
        if (stage) return stage.getBoundingClientRect();
        if (node.matches('p[data-field]')) {
            const range = document.createRange();
            range.selectNodeContents(node);
            // A wrapped paragraph may continue under a float at full width.
            const rect = (horizontal && range.getClientRects()[0]) || range.getBoundingClientRect();
            if (rect.width) return rect;
            // Empty paragraphs show a CSS placeholder. Exclude the adjacent floats.
            const box = node.getBoundingClientRect();
            let { left, right } = box;
            for (const media of node.closest('.note-blocks').querySelectorAll('[data-float]')) {
                const edge = media.getBoundingClientRect();
                if (edge.bottom <= box.top || edge.top >= box.bottom) continue;
                const style = getComputedStyle(media);
                if (media.dataset.float === 'left') left = Math.max(left, edge.right + parseFloat(style.marginRight));
                else right = Math.min(right, edge.left - parseFloat(style.marginLeft));
            }
            return { left, right, top: box.top, bottom: box.bottom };
        }
        return node.getBoundingClientRect();
    }

    function arrowFocus(event, step) {
        const vertical = event.key === 'ArrowUp' || event.key === 'ArrowDown';
        const forward = event.key === 'ArrowDown' || event.key === 'ArrowRight';
        const selector = '[data-field], img, video';
        const nodes = items(step).filter(node => node.matches(selector));
        const current = event.target.closest(selector) || event.target;
        const origin = navigationBox(current, !vertical);
        event.preventDefault();
        // The preceding line can be far to the left of a right-hand column.
        if (vertical && !forward && current.matches('.note-text > p')) {
            const text = current.parentElement;
            const neighbor = NoteSteps.textNeighbor(text);
            if (neighbor) {
                const first = neighbor.matches('.media-block') ? neighbor : text;
                const previous = current.previousElementSibling ||
                    first.previousElementSibling?.querySelector(':scope > p:last-child');
                if (previous && nodes.includes(previous)) return go(event, previous);
            }
        }
        let best, score = Infinity;
        let below, belowGap = Infinity;
        for (const node of nodes) {
            if (node === current) continue;
            const rect = navigationBox(node, !vertical);
            const [a, b] = forward ? [origin, rect] : [rect, origin];
            const gap = vertical ? b.top - a.bottom : b.left - a.right;
            if (gap < -1) continue;
            const offset = vertical
                ? Math.max(a.left - b.right, b.left - a.right)
                : Math.max(a.top - b.bottom, b.top - a.bottom);
            // Prefer a direct neighbor, then the nearest lower card on that side.
            if (!vertical && offset >= 0) {
                const drop = rect.top - origin.bottom;
                if (drop >= 0 && drop < belowGap && node.matches('pre.copy-code, img, video')) {
                    below = node;
                    belowGap = drop;
                }
                continue;
            }
            const distance = vertical ? gap + Math.max(0, offset) * 2
                : gap + Math.abs(a.top - b.top) * 0.5;
            if (distance < score) {
                best = node;
                score = distance;
            }
        }
        best ??= below;
        if (best) {
            best.focus({ preventScroll: true });
            best.scrollIntoView({ block: 'nearest', inline: 'nearest' });
        } else if (event.key === 'ArrowLeft' && !event.repeat) {
            window.frameElement?.cycleSidebar?.();
        }
    }

    function go(event, node) {
        if (!node) return;
        event.preventDefault();
        node.focus({ preventScroll: true });
        if (node === page && event.key.toLowerCase() === 'm' && !event.shiftKey) {
            window.scrollTo({ top: 0 });
            if (window.frameElement) parent.scrollTo({ top: 0 });
            return;
        }
        const returningToStep = node !== event.target && node.matches('.note-step') && node.contains(event.target);
        node.scrollIntoView({ block: node === page || returningToStep ? 'start' : 'center', inline: 'nearest' });
    }

    let lineReturn = null;
    page.addEventListener('focusout', () => { lineReturn = null; });

    function jumpToLine(event, step, digit) {
        // Reveal the full step before checking which numbered lines are visible.
        step.classList.remove('is-compact');
        const title = step.querySelector('[data-field="title"]');
        const lines = [title, ...step.querySelectorAll('.note-text > p, pre.copy-code')];
        jumpWithin(event, lines, digit, event.target.closest('[data-field]'));
    }

    function jumpWithin(event, lines, digit, target) {
        const current = lines.indexOf(target);
        const matches = lines.filter((node, number) => number % 10 === digit && node && visible(node));
        event.preventDefault();
        const last = lines.findLast(node => node && visible(node));
        const saved = lineReturn;
        lineReturn = null;
        if (!event.shiftKey && saved?.digit === digit && last === lines[current] &&
            lines.includes(saved.origin) && visible(saved.origin)) {
            return go(event, saved.origin);
        }
        const index = matches.indexOf(lines[current]);
        if (!event.shiftKey && last && index === matches.length - 1) {
            const origin = lines[current];
            if (origin === last) return go(event, matches.at(-2));
            go(event, last);
            if (origin) lineReturn = { digit, origin };
            return;
        }
        if (!matches.length) return;
        if (index >= 0) {
            return go(event, event.shiftKey ? matches.at(index - 1) : matches[index + 1]);
        }
        if (!digit && !event.shiftKey) return go(event, matches[0]);
        // Like question navigation, a different digit stays in the current group of ten.
        const group = Math.floor(Math.max(current, 0) / 10) - Number(event.shiftKey);
        const candidate = lines[group * 10 + digit];
        go(event, matches.includes(candidate) ? candidate : event.shiftKey ? matches.at(-1) : matches[0]);
    }

    function cycleFocus(event, list, direction) {
        let index = list.indexOf(event.target);
        if (index < 0 && direction < 0) index = 0;
        for (let count = 0; count < list.length; count++) {
            index = (index + direction + list.length) % list.length;
            const next = list[index];
            // F/E skip Lock and Copy. Tab still reaches both.
            if (next.matches('.step-lock, .code-container > button')) continue;
            // Skip controls that refuse focus or would swallow the next F/E as text.
            if (next.matches('input:not([type="file"]), textarea, select')) continue;
            go(event, next);
            if (document.activeElement === next) return;
        }
    }

    const codePositions = new WeakMap();

    function caretLine(pre) {
        const selection = window.getSelection();
        if (!pre.contains(selection.focusNode)) return codePositions.get(pre) ?? 0;
        const range = document.createRange();
        range.setStart(pre, 0);
        range.setEnd(selection.focusNode, selection.focusOffset);
        // Existing lines use newlines, but Enter can insert a <br> during editing.
        const prefix = range.cloneContents();
        return prefix.textContent.split('\n').length - 1 + prefix.querySelectorAll('br').length;
    }

    function enterCode(event, pre) {
        event.preventDefault();
        if (event.repeat) return;
        const index = codePositions.get(pre) ?? 0;
        go(event, pre.children[index] || pre.lastElementChild);
    }

    function navigateCode(event, line, key, digit) {
        const pre = line.parentElement;
        if (digit !== null) {
            // Slot zero is reserved for the step title in note navigation.
            return jumpWithin(event, [null, ...pre.children], Number(digit), line);
        }
        if (key === 'f' || key === 'e') {
            return cycleFocus(event, [...pre.children], key === 'f' ? 1 : -1);
        }
        if (key === 'escape' || key === 'arrowleft') return go(event, pre);
        if (key === 'arrowup' || key === 'arrowdown') {
            const next = key === 'arrowup' ? line.previousElementSibling : line.nextElementSibling;
            return go(event, next || line);
        }
        if (key === 'home' || key === 'end') {
            return go(event, key === 'home' ? pre.firstElementChild : pre.lastElementChild);
        }
        if (key === 'enter' && event.shiftKey) {
            event.preventDefault();
            const range = document.createRange();
            range.setStart(pre, 0);
            range.setEndBefore(line);
            const offset = range.toString().length;
            if (pre.closest('.is-locked')) return;
            NoteSteps.editField(pre);
            if (pre.firstChild) window.getSelection().collapse(pre.firstChild, offset);
        }
    }

    let lastStep = null;
    let lastItem = null;
    let addReturn = null;
    document.addEventListener('focusin', event => {
        if (event.target !== addReturn?.button) addReturn = null;
    });
    page.addEventListener('focusin', event => {
        const step = event.target.closest('.note-step');
        if (!step) return;
        if (step !== lastStep) lastItem = null;
        lastStep = step;
        if (event.target.matches('.code-line')) {
            codePositions.set(event.target.parentElement, Number(event.target.dataset.line) - 1);
        }
        if (event.target !== step) lastItem = event.target;
    });

    function resumeLastItem(event) {
        if (!lastItem || !page.contains(lastStep) || !lastStep.contains(lastItem) || !visible(lastItem)) return false;
        go(event, lastItem);
        return document.activeElement === lastItem;
    }
    if (window.frameElement) window.frameElement.resumeLastItem = resumeLastItem;

    function cycleMain(event, step, steps) {
        event.preventDefault();
        if (event.repeat) return;
        if (event.target.matches('.code-line')) {
            go(event, event.target.parentElement);
            // Moving up must not replace the line we resume from the page.
            lastItem = event.target;
            return;
        }
        if (step) {
            go(event, event.target === step ? page : step);
            return;
        }
        if (resumeLastItem(event)) return;
        if (event.target !== page && !event.shiftKey) return go(event, page);
        const destination = steps.includes(lastStep) ? lastStep : steps[0];
        go(event, destination || document.querySelector('#add-note-step'));
    }

    function focusNearbyMedia(event, step) {
        const backward = event.shiftKey;
        const media = items(page).filter(node => node.matches('img, video') && node.closest('.note-step'));
        if (!media.length) return;
        if (backward) media.reverse();
        const target = step || event.target;
        const pageFocus = target === page || target === document.body;
        const origin = pageFocus ? (backward ? innerHeight : 0) : target.getBoundingClientRect().top;
        const distance = node => {
            const rect = (node.closest('.media-stage') || node).getBoundingClientRect();
            return backward ? origin - rect.top : rect.bottom - origin;
        };
        // Include partially visible media and skip steps without a preview.
        const next = media.find(node => distance(node) > 0);
        go(event, next || (step ? media[0] : media.at(-1)));
    }

    function cyclePreview(event, step) {
        const media = items(step).filter(node => node.matches('img, video') && node.closest('.media-stage'));
        if (!media.length) return;
        event.preventDefault();
        if (event.repeat) return;
        const current = media.findIndex(node => node.closest('.media-stage.enlarge'));
        if (media.length === 1 && current === 0 && !event.shiftKey) {
            if (media[0].matches('video')) media[0].pause();
            zoom.collapse();
            return;
        }
        const direction = event.shiftKey ? -1 : 1;
        const index = current < 0 ? (event.shiftKey ? media.length - 1 : 0)
            : (current + direction + media.length) % media.length;
        const next = media[index];
        if (current !== index) {
            if (media[current]?.matches('video')) media[current].pause();
            next.focus({ preventScroll: true });
            next.scrollIntoView({ block: 'nearest', inline: 'nearest' });
            zoom.toggleMedia(next.closest('.media-block'));
        }
        if (next.matches('video')) {
            next.play().catch(() => {
                // Playback may be blocked or interrupted by another shortcut.
                // The native controls remain available.
            });
        }
    }

    document.addEventListener('keydown', event => {
        const target = event.target;
        if (event.defaultPrevented || event.isComposing || event.ctrlKey ||
            document.querySelector('dialog[open]')) return;
        let key = event.key.toLowerCase();
        if (event.altKey) {
            // Option changes the character produced by the +/- keys on macOS.
            const plus = ['Equal', 'NumpadAdd'].includes(event.code) || ['+', '='].includes(key);
            const minus = ['Minus', 'NumpadSubtract'].includes(event.code) || ['-', '_'].includes(key);
            if (event.shiftKey && !event.metaKey && (plus || minus) && target.matches('.note-step .media-stage img')) {
                event.preventDefault();
                zoom.resizeMedia(target, plus, true);
            }
            return;
        }
        if (!page.contains(target) && target !== document.body && !['a', 'k', 'i', 'c'].includes(key)) return;
        const step = target.closest('.note-step');
        const field = target.closest('[data-field]');
        if (event.metaKey) {
            if (step && key === 'enter') cyclePreview(event, step);
            return;
        }
        if (step && key === 'enter' && ((target === step && event.shiftKey) ||
            (!event.shiftKey && !target.isContentEditable && target.matches('[data-field="title"]')))) {
            event.preventDefault();
            if (!event.repeat) step.classList.toggle('is-compact');
            return;
        }
        if (event.shiftKey && key === 'enter' && target.matches('.code-container > button')) {
            event.preventDefault();
            if (!event.repeat) NoteSteps.editField(target.parentElement.querySelector('pre'));
            return;
        }
        // Shift + 8 produces "*" on US keyboards, so read the physical digit.
        const digit = /^(?:Digit|Numpad)([0-9])$/.exec(event.code)?.[1] ?? (/^[0-9]$/.test(key) ? key : null);
        if (target.matches('.code-line') &&
            (digit !== null || ['f', 'e', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright',
                'home', 'end', 'escape', 'enter'].includes(key))) {
            event.preventDefault();
            return navigateCode(event, target, key, digit);
        }
        const toggleEdit = event.shiftKey && key === 'enter' && target === field;
        if (toggleEdit) {
            event.preventDefault();
            if (event.repeat) return;
            if (!field.isContentEditable) {
                NoteSteps.editField(field);
                return;
            }
        }
        if (target.isContentEditable || target.matches('input:not([type="file"]), textarea, select')) {
            if (field && (key === 'escape' || toggleEdit)) {
                event.preventDefault();
                // Blur rebuilds the highlighted rows, so capture the caret first.
                const line = toggleEdit && field.matches('pre.copy-code') ? caretLine(field) : null;
                field.blur();
                if (line !== null) return go(event, field.children[line] || field.lastElementChild);
                field.focus({ preventScroll: true });
            }
            return;
        }
        if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(event.key)) {
            if (event.shiftKey) return moveBlock(event);
            if (step && target !== step) return arrowFocus(event, step);
            if (step && key === 'arrowleft' && window.frameElement?.cycleSidebar) {
                event.preventDefault();
                if (!event.repeat) window.frameElement.cycleSidebar();
                return;
            }
            // Whole-step arrows share F/E navigation without entering the step.
            if (target === step && key === 'arrowdown') key = 'f';
            else if (target === step && key === 'arrowup') key = 'e';
            else return;
        }
        if (event.shiftKey && target.matches('img, video') && ['+', '=', '_', '-'].includes(key)) {
            event.preventDefault();
            zoom.resizeMedia(target, key === '+' || key === '=');
            return;
        }
        if (key === 'c') {
            const codes = [...page.querySelectorAll('.note-step pre.copy-code')].filter(visible);
            if (!codes.length) return;
            const origin = target.closest('.code-container') || target;
            const direction = event.shiftKey ? Node.DOCUMENT_POSITION_PRECEDING : Node.DOCUMENT_POSITION_FOLLOWING;
            if (event.shiftKey) codes.reverse();
            const next = codes.find(code => code.closest('.code-container') !== origin &&
                (origin.compareDocumentPosition(code) & direction));
            return go(event, next || codes[0]);
        }
        if (key === 'i') {
            if (!step) return focusNearbyMedia(event);
            // Keep the current item as a starting point, even when it's text.
            const stops = items(step).filter(node => node === target || node.matches('img, video'));
            if (!stops.some(node => node.matches('img, video'))) return focusNearbyMedia(event, step);
            if (stops.length === 1 && stops[0] === target) return;
            return cycleFocus(event, stops, event.shiftKey ? -1 : 1);
        }
        if (step && target === step && digit === '0' && !event.shiftKey) {
            return go(event, step.querySelector('[data-field="title"]'));
        }
        if (step && target !== step && digit !== null) return jumpToLine(event, step, Number(digit));
        if (event.shiftKey && key !== 'm') return;
        if (key === 'k' && window.frameElement) {
            return go(event, parent.document.querySelector('.shortcut-guide > summary'));
        }
        const steps = [...page.querySelectorAll('.note-step')].filter(visible);
        const inside = step && target !== step;
        if (key === 'a') {
            if (inside) step.classList.remove('is-compact');
            const button = inside ? step.querySelector('.add-menu > summary') : document.querySelector('#add-note-step');
            if (event.repeat || button === target) return;
            addReturn = { button, origin: target === document.body ? page : target };
            go(event, button);
        } else if (key === 'm' && !event.shiftKey && target === addReturn?.button) {
            if (event.repeat) return;
            const saved = addReturn;
            addReturn = null;
            go(event, saved.origin.isConnected && visible(saved.origin) ? saved.origin : step || page);
        } else if (key === 'm') {
            cycleMain(event, step, steps);
        } else if (key === 'escape') {
            if (page.querySelector('.enlarge')) zoom.collapse();
            else if (target.matches('.is-resizing :is(img, video)')) zoom.resetSize(target);
            else if (step) go(event, inside ? step : page);
        } else if (/^[1-9]$/.test(key)) {
            const index = Number(key) - 1;
            go(event, steps[Math.min(index, steps.length - 1)]);
        } else if (key === 'f' || key === 'e') {
            cycleFocus(event, inside ? items(step) : steps, key === 'f' ? 1 : -1);
        } else if (key === 'enter') {
            if (target === page || target === document.body) go(event, steps[0]);
            else if (target === step) go(event, items(step)[0]);
            else if (target.matches('.code-container, pre.copy-code')) {
                enterCode(event, target.closest('.code-container').querySelector('pre.copy-code'));
            }
            else if (target.matches('img, video')) {
                event.preventDefault();
                zoom.toggleMedia(target.closest('.media-block'));
            }
        }
    });
    // Widening the editor for a preview resizes the iframe, not the browser.
    const viewport = window.frameElement ? parent : window;
    function onResize() {
        // Mobile browser controls can resize the viewport during playback.
        if (matchMedia('(any-pointer: coarse)').matches && page.querySelector('.media-stage.enlarge video')) return;
        zoom.collapse();
    }
    viewport.addEventListener('resize', onResize);
    window.addEventListener('pagehide', () => viewport.removeEventListener('resize', onResize));
    if (!window.frameElement && document.activeElement === document.body) page.focus({ preventScroll: true });
    return items;
};
