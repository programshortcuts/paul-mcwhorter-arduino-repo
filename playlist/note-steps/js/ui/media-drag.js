NoteSteps.initMediaDrag = function (container, storage, history, zoom, renderer) {
    let drag;
    let suppressClick = false;

    function hideGrip() {
        clearTimeout(drag.gripTimer);
        drag.paragraph?.classList.remove('show-grip');
    }

    function place(parent, el, index, side, stacked = false, gapLines = 0, beside = false) {
        const siblings = [...parent.children].filter(node => node !== el);
        const anchor = siblings[index] || null;
        if (el.nextElementSibling !== anchor) {
            if (parent.moveBefore) parent.moveBefore(el, anchor);
            else parent.insertBefore(el, anchor);
        }
        if (side) el.dataset.float = side;
        else delete el.dataset.float;
        el.toggleAttribute('data-stacked', stacked);
        el.toggleAttribute('data-beside', beside);
        if (gapLines) el.style.setProperty('--gap-lines', gapLines);
        else el.style.removeProperty('--gap-lines');
    }

    function codeSide(el, side) {
        if (side) el.dataset.codeSide = side;
        else delete el.dataset.codeSide;
    }

    function alignMedia(target, side) {
        if (side) target.node.dataset.float = side;
        else delete target.node.dataset.float;
    }

    // Keep the other paragraphs in their column. The temporary block is
    // committed only at drop time, using the same insertion path as a copy.
    function liftParagraph(state) {
        const { el, paragraph, blocks, from } = state;
        const before = paragraph.nextElementSibling;
        const source = blocks[from];
        const part = document.createElement('div');
        part.className = 'note-text';
        part.tabIndex = -1;
        const item = { type: 'text' };
        state.lift = forward => {
            if (forward) {
                part.append(paragraph);
                history.syncText(part, item);
            } else {
                el.insertBefore(paragraph, before);
                part.remove();
            }
            history.syncText(el, source);
        };
        state.el = part;
        state.copy = item;
        state.originalCodeSide = null;
        el.after(part);
        state.lift(true);
    }

    function moveText(event, y) {
        const { parent, el, targets, changed, boundary } = drag;
        if (boundary) boundary.node.removeAttribute('data-stacked');
        drag.boundary = null;
        if (changed) alignMedia(changed, changed.side);
        drag.changed = null;
        const x = event.clientX;
        drag.column?.node.classList.remove('drop-column');
        drag.column = null;
        if (el.matches('.note-text')) {
            const source = drag.source;
            if (source && y >= source.top && y <= source.top + source.height &&
                x >= source.left - 36 && x <= source.right) {
                drag.column = source;
                drag.before = source.lines.find(line => y < line.middle)?.node || null;
                source.node.insertBefore(drag.paragraph, drag.before);
                el.remove();
                return;
            }
            if (source && !el.isConnected) {
                el.append(drag.paragraph);
                parent.append(el);
            }
            drag.before = null;
            codeSide(el, null);
            // Allow drops just outside either edge, including the line-number gutter.
            const bounds = parent.getBoundingClientRect();
            const code = targets.find(t => t.code && y >= t.top && y <= t.top + t.height &&
                (t.paired || (x >= t.left - 36 && x <= t.right + 36)));
            if (code) {
                const index = targets.indexOf(code);
                const column = targets[index - 1];
                if (source && column === source) {
                    return place(parent, el, y < source.top ? index - 1 : index + 1, '', true);
                }
                if (column?.node.matches('.note-text[data-code-side]')) {
                    drag.column = column;
                    column.node.classList.add('drop-column');
                    return place(parent, el, index + 1, '');
                }
                const middle = code.paired ? bounds.left + bounds.width / 2 : code.middle;
                codeSide(el, x < middle ? 'left' : 'right');
                return place(parent, el, index, '');
            }
        }
        const target = targets.filter(t => t.stage?.width && y >= t.top - 12 &&
            y <= t.top + t.height + 48).sort((a, b) => {
                const distance = t => Math.max(t.stage.left - x, x - t.stage.right, 0) +
                    Math.max(t.top - y, y - t.top - t.height, 0) * 4;
                return distance(a) - distance(b);
            })[0];
        if (!target) {
            const index = targets.findIndex(t => y < t.top + t.height / 2);
            place(parent, el, index < 0 ? targets.length : index, '', index < 0 && targets.some(t => t.side));
            return;
        }
        const index = targets.indexOf(target);
        const box = target.stage;
        const over = x >= box.left && x <= box.right;
        if (y < target.top || (over && y < target.top + box.height * 0.2)) {
            return place(parent, el, index, '');
        }

        // Keep the paragraphs already beside the media ahead of a drop below it.
        const below = y >= target.top + target.height || (over && y >= target.stackStart);
        let insertion = index + 1;
        while (insertion < targets.length) {
            const next = targets[insertion];
            if (!next.node.matches(':is(.note-text, .code-container):not([data-stacked])') ||
                next.top >= target.top + target.height ||
                (!below && (over || y < next.top + next.height / 2))) break;
            insertion++;
        }
        if (below) return place(parent, el, insertion, '', true);

        const side = x < box.left + box.width / 2 ? 'right' : 'left';
        if (side !== target.side) {
            drag.changed = target;
            alignMedia(target, side);
        }
        place(parent, el, insertion, '');
        // A float also pulls later paragraphs up. Preserve the first paragraph
        // that started below this media, even when the dragged block used to clear it.
        const following = targets[insertion];
        if (following?.node.matches(':is(.note-text, .code-container):not([data-stacked])') &&
            following.top >= target.top + target.height) {
            following.node.setAttribute('data-stacked', '');
            drag.boundary = following;
        }
        if (over || !target.side) return;

        // Measure the natural first line after reordering, without the old gap.
        // Snap the pointer to whole lines, stopping at the last one that fits.
        const first = el.firstElementChild.getBoundingClientRect().top - parent.getBoundingClientRect().top;
        const line = target.lineHeight;
        const available = Math.floor((target.mediaBottom - first) / line);
        const gap = Math.min(available - 1, Math.floor((y - first) / line));
        if (gap > 0) el.style.setProperty('--gap-lines', gap);
    }

    container.addEventListener('dragstart', event => {
        if (event.target.closest('.media-stage')) event.preventDefault();
    });
    container.addEventListener('pointerdown', event => {
        suppressClick = false;
        if (drag || !event.isPrimary || event.button !== 0) return;
        const media = NoteSteps.mediaTarget(event.target);
        const text = event.target.closest('.note-text, .code-container');
        if ((!media && !text) || event.target.matches('.note-text')) return;
        if (text && (event.shiftKey || event.target.isContentEditable || event.target.closest('a, button'))) return;
        // Leave the native video controls available for scrubbing and volume.
        if (media && event.target === media && media.matches('video') && (media.closest('.enlarge') ||
            event.clientY > media.getBoundingClientRect().bottom - 44)) return;
        const el = text || media.closest('.media-block');
        const parent = el.parentElement;
        const article = el.closest('.note-step');
        // Check before the browser focuses the target on this press.
        if (!article.matches(':not(.is-locked):focus-within:not(:has(.code-line:focus))')) return;
        drag = {
            el, text, parent, article, id: event.pointerId, x: event.clientX, y: event.clientY,
            originalCodeSide: el.dataset.codeSide,
            duplicate: event.altKey, paragraph: event.target.closest('.note-text > p'),
            from: Number(el.dataset.block), side: el.dataset.float || '',
            stacked: el.hasAttribute('data-stacked'),
            beside: el.hasAttribute('data-beside'),
            gapLines: Number(el.style.getPropertyValue('--gap-lines')),
            blocks: storage.notes[article.dataset.note].blocks
        };
        if (drag.paragraph) {
            drag.gripTimer = setTimeout(() => drag.paragraph.classList.add('show-grip'), 250);
        }
    });

    document.addEventListener('pointermove', event => {
        if (!drag || event.pointerId !== drag.id) return;
        const { parent } = drag;
        let el = drag.el;
        if (!drag.active) {
            if (Math.hypot(event.clientX - drag.x, event.clientY - drag.y) < 11) return;
            hideGrip();
            zoom.collapse();
            if (drag.text) window.getSelection().removeAllRanges();
            drag.active = true;
            suppressClick = true;
            container.setPointerCapture(event.pointerId);
            const bounds = parent.getBoundingClientRect();
            parent.style.minHeight = bounds.height + 'px';
            const lineHeight = drag.text && parseFloat(getComputedStyle(el).lineHeight);
            // Freeze insertion thresholds so wrapping cannot move the target under the pointer.
            const lift = !drag.duplicate && drag.paragraph && el.childElementCount > 1;
            drag.targets = [...parent.children].filter(node => lift || drag.duplicate || node !== el).map(node => {
                const rect = node.getBoundingClientRect();
                const stage = node.querySelector('.media-stage')?.getBoundingClientRect();
                return { top: rect.top - bounds.top, height: rect.height, middle: rect.left + rect.width / 2,
                    stackStart: stage && stage.top - bounds.top + stage.height * 0.7,
                    mediaBottom: stage && stage.bottom - bounds.top, lineHeight,
                    paired: !!node.previousElementSibling?.dataset.codeSide,
                    code: node.matches('.code-container'), left: rect.left, right: rect.right,
                    stage, node, item: drag.blocks[node.dataset.block], side: node.dataset.float || '',
                    media: node.matches('.media-block') };
            });
            if (lift) {
                drag.source = drag.targets.find(t => t.node === el);
                drag.source.lines = [...el.children].filter(row => row !== drag.paragraph).map(node => {
                    const rect = node.getBoundingClientRect();
                    return { node, middle: rect.top - bounds.top + rect.height / 2 };
                });
                liftParagraph(drag);
                el = drag.el;
            } else if (drag.duplicate) {
                const copy = renderer.duplicateBlock(el, drag.blocks[drag.from], drag.paragraph);
                drag.copy = copy.block;
                drag.el = el = copy.el;
            }
            const partner = el.previousElementSibling;
            if (!drag.duplicate && el.matches('.code-container') && partner?.dataset.codeSide) {
                const original = partner.dataset.codeSide;
                const item = drag.blocks[partner.dataset.block];
                drag.unpair = forward => {
                    codeSide(partner, forward ? null : original);
                    if (forward) delete item.codeSide;
                    else item.codeSide = original;
                };
                codeSide(partner, null);
            }
            el.classList.add('is-moving');
        }
        const bounds = parent.getBoundingClientRect();
        const x = (event.clientX - bounds.left) / bounds.width;
        const y = event.clientY - bounds.top;
        // A vertical swipe moves through rows even when it starts near an edge.
        // Use the original row bounds so the preview cannot chase the finger.
        if ((event.pointerType === 'touch' || drag.unpair) && el.matches('.media-block, .code-container') &&
            Math.abs(event.clientY - drag.y) >= Math.abs(event.clientX - drag.x)) {
            if (drag.changed) alignMedia(drag.changed, drag.changed.side);
            drag.changed = null;
            drag.boundary?.node.removeAttribute('data-stacked');
            drag.boundary = null;
            // A tall code card can start beside a much shorter paragraph.
            // An upward pull should still clear that paragraph.
            const index = drag.targets.findIndex((t, i) =>
                (drag.unpair && i === drag.from - 1 && event.clientY < drag.y) ||
                y < t.top + t.height / 2);
            return place(parent, el, index < 0 ? drag.targets.length : index, '', true);
        }
        if (drag.text) return moveText(event, y);
        const side = x < 0.37 ? 'left' : x > 0.63 ? 'right' : '';
        // Match the visible media, not the full row or a paragraph behind a float.
        const below = drag.targets.findLastIndex(target => {
            const { stage, top, height } = target;
            if (!stage?.width || event.clientX < stage.left || event.clientX > stage.right) return false;
            return y >= target.stackStart && y <= top + height + 100;
        });
        if (below >= 0) {
            place(parent, el, below + 1, drag.targets[below].side, true);
            return;
        }
        const index = drag.targets.findIndex(target => {
            if (y < target.top) return true;
            if (y >= target.top + target.height) return false;
            if (target.media) return event.clientX < target.middle;
            return !!side || y < target.top + target.height / 2;
        });
        place(parent, el, index < 0 ? drag.targets.length : index, side);
    });

    container.addEventListener('step-locking', event => {
        if (drag?.article === event.target) finish(true);
    });

    function finish(cancel) {
        if (!drag) return;
        hideGrip();
        const { active, id, parent, el, from, side, stacked, beside, gapLines, blocks, changed, boundary, copy } = drag;
        const { column, lift, unpair, before, paragraph } = drag;
        if (lift && !el.isConnected) el.append(paragraph);
        column?.node.classList.remove('drop-column');
        const originalCodeSide = drag.originalCodeSide;
        const nextCodeSide = el.dataset.codeSide;
        drag = null;
        if (!active) return;
        if (container.hasPointerCapture(id)) container.releasePointerCapture(id);
        parent.style.minHeight = '';
        el.classList.remove('is-moving');
        const to = [...parent.children].indexOf(el);
        const nextSide = el.dataset.float || '';
        const nextStacked = el.hasAttribute('data-stacked');
        const nextGap = Number(el.style.getPropertyValue('--gap-lines'));
        if (boundary) boundary.node.removeAttribute('data-stacked');
        if (cancel) {
            if (changed) alignMedia(changed, changed.side);
            if (lift) return lift(false);
            unpair?.(false);
            if (copy) return el.remove();
            codeSide(el, originalCodeSide);
            return place(parent, el, from, side, stacked, gapLines, beside);
        }
        function commit(change) {
            unpair?.(true);
            change(true);
            history.record(forward => {
                if (forward) lift?.(true);
                unpair?.(forward);
                change(forward);
                if (!forward) lift?.(false);
            }, parent.closest('.note-step'));
        }
        if (column) {
            // Append paragraphs without breaking an existing code/text pair.
            const rows = [...el.children];
            const item = blocks[from];
            function join(forward) {
                if (forward) {
                    for (const row of rows) column.node.insertBefore(row, before || null);
                    el.remove();
                    if (!copy) blocks.splice(from, 1);
                } else {
                    el.append(...rows);
                    if (!copy) {
                        parent.insertBefore(el, parent.children[from] || null);
                        blocks.splice(from, 0, item);
                        codeSide(el, originalCodeSide);
                        place(parent, el, from, side, stacked, gapLines, beside);
                        history.syncText(el, item);
                    }
                }
                history.syncText(column.node, column.item);
            }
            commit(join);
            return;
        }
        if (!unpair && !copy && !changed && !beside && originalCodeSide === nextCodeSide && from === to && side === nextSide && stacked === nextStacked && gapLines === nextGap) return;
        const newFloat = changed?.node.dataset.float;
        const item = copy || blocks[from];
        function apply(forward) {
            if (boundary) {
                boundary.node.toggleAttribute('data-stacked', forward);
                if (forward) boundary.item.stacked = true;
                else delete boundary.item.stacked;
            }
            if (changed) {
                const value = forward ? newFloat : changed.side;
                alignMedia(changed, value);
                if (value) changed.item.float = value;
                else delete changed.item.float;
            }
            const index = forward ? to : from;
            const align = forward ? nextSide : side;
            if (!copy || !forward) blocks.splice(blocks.indexOf(item), 1);
            if (copy && !forward) {
                el.querySelector('video')?.pause();
                el.remove();
                return;
            }
            if (copy && !el.isConnected) parent.append(el);
            blocks.splice(index, 0, item);
            const codePosition = forward ? nextCodeSide : originalCodeSide;
            codeSide(el, codePosition);
            if (codePosition) item.codeSide = codePosition;
            else delete item.codeSide;
            if (align) item.float = align;
            else delete item.float;
            const stack = forward ? nextStacked : stacked;
            if (stack) item.stacked = true;
            else delete item.stacked;
            const gap = forward ? nextGap : gapLines;
            if (gap) item.gapLines = gap;
            else delete item.gapLines;
            if (!forward && beside) item.beside = true;
            else delete item.beside;
            place(parent, el, index, align, stack, gap, item.beside);
        }
        commit(apply);
    }

    document.addEventListener('pointerup', event => {
        if (event.pointerId !== drag?.id) return;
        const rect = drag.article.getBoundingClientRect();
        finish(event.clientX < rect.left || event.clientX > rect.right ||
            event.clientY < rect.top || event.clientY > rect.bottom);
    });
    document.addEventListener('pointercancel', event => {
        if (event.pointerId === drag?.id) finish(true);
    });
    window.addEventListener('blur', () => finish(true));
    document.addEventListener('keydown', event => {
        if (!drag?.active) return;
        if (event.key === 'Escape') finish(true);
        event.preventDefault();
    }, true);
    container.addEventListener('click', event => {
        if (!suppressClick || !event.detail) return;
        suppressClick = false;
        event.preventDefault();
        event.stopImmediatePropagation();
    }, true);
};
