// Move existing nodes so media controls, drafts and focus survive reordering.
NoteSteps.createBlockMover = function (storage, history, zoom) {
    function layout(item) {
        return { beside: item.beside, float: item.float, stacked: item.stacked, gapLines: item.gapLines };
    }

    function setLayout(node, item, values) {
        for (const key of ['float', 'stacked', 'gapLines', 'beside']) {
            if (values[key]) item[key] = values[key];
            else delete item[key];
        }
        if (item.float) node.dataset.float = item.float;
        else delete node.dataset.float;
        node.toggleAttribute('data-beside', !!item.beside);
        node.toggleAttribute('data-stacked', !!item.stacked);
        if (item.gapLines) node.style.setProperty('--gap-lines', item.gapLines);
        else node.style.removeProperty('--gap-lines');
    }

    // Leave both blocks in reading order. Removing the side restores the
    // original float, spacing and dimensions without rebuilding either block.
    function positionByCode(node, item, side) {
        const previous = item.codeSide;
        if (previous === side) return;
        return forward => {
            const value = forward ? side : previous;
            if (value) {
                item.codeSide = value;
                node.dataset.codeSide = value;
            } else {
                delete item.codeSide;
                delete node.dataset.codeSide;
            }
        };
    }

    function swapSides(node, blocks, right, group) {
        const media = node.matches('.media-block');
        const parent = node.parentElement;
        const pictures = [...parent.querySelectorAll('.media-block')];
        const box = el => el.querySelector('.media-stage, p, pre').getBoundingClientRect();
        const current = box(node);

        // Two media items in the same row exchange their slots, including floats.
        if (media) {
            const adjacent = pictures.filter(other => {
                const rect = box(other);
                return !group.has(other) && rect.width && Math.abs(rect.top - current.top) < 36 &&
                    (right ? rect.left >= current.right : rect.right <= current.left);
            }).sort((a, b) => Math.abs(box(a).left - current.left) - Math.abs(box(b).left - current.left))[0];
            if (adjacent) {
                const a = Number(node.dataset.block), b = Number(adjacent.dataset.block);
                const first = blocks[a], second = blocks[b];
                const before = layout(first), after = layout(second);
                return forward => {
                    const marker = document.createComment('swap');
                    parent.insertBefore(marker, node);
                    const move = parent.moveBefore ? parent.moveBefore.bind(parent) : parent.insertBefore.bind(parent);
                    move(node, adjacent);
                    move(adjacent, marker);
                    marker.remove();
                    blocks[a] = forward ? second : first;
                    blocks[b] = forward ? first : second;
                    setLayout(node, first, forward ? after : before);
                    setLayout(adjacent, second, forward ? before : after);
                };
            }
        }

        // Text and code follow their float in DOM order, even on its left.
        const side = media === right ? 'left' : 'right';
        for (const picture of media ? [node] : pictures.reverse()) {
            if (picture.dataset.float !== side) continue;
            const rect = box(picture);
            let sibling = picture.nextElementSibling;
            while (sibling?.matches('.note-text, .code-container') && !sibling.hasAttribute('data-stacked')) {
                const content = box(sibling);
                if (content.top >= rect.bottom) break;
                if ((media || sibling === node) && content.bottom > rect.top) {
                    const item = blocks[picture.dataset.block];
                    const original = layout(item);
                    const flipped = { ...original, float: side === 'left' ? 'right' : 'left' };
                    // Don't squeeze the lower picture into the previous float's column.
                    if (picture.nextElementSibling.hasAttribute('data-beside')) flipped.stacked = true;
                    return forward => setLayout(picture, item, forward ? flipped : original);
                }
                sibling = sibling.nextElementSibling;
            }
        }

        // With no neighbor to swap, clear only the requested side so smaller
        // pictures can sit directly beneath earlier media on that edge.
        if (media) {
            const item = blocks[node.dataset.block];
            const original = layout(item);
            const edge = right ? 'right' : 'left';
            if (original.float === edge && original.stacked) return;
            const aligned = { ...original, float: edge, stacked: true };
            return forward => setLayout(node, item, forward ? aligned : original);
        }
    }

    // Below and beside a float have the same DOM order. Change the layout
    // before swapping nodes so the keyboard can reach both positions.
    function sideStop(nodes, blocks, down) {
        const first = nodes[0], last = nodes.at(-1);
        // Other lines may already occupy the top of the media's side column.
        const previous = first.previousElementSibling;
        let media = previous;
        while (media?.matches('.note-text, .code-container')) media = media.previousElementSibling;
        if (!media?.matches('.media-block') ||
            !nodes.every((node, i) => node.matches('.note-text, .code-container') &&
                (!i || node.previousElementSibling === nodes[i - 1]))) return;
        const box = media.querySelector('.media-stage').getBoundingClientRect();
        if (!box.height) return;
        const beside = node => node?.matches('.note-text, .code-container') &&
            node.querySelector('p, pre').getBoundingClientRect().top < box.bottom;
        if (previous !== media && !beside(previous)) return;
        const following = last.nextElementSibling;
        if (down ? !beside(first) || beside(following) : beside(first)) return;
        const changes = [];
        function update(node, next) {
            const item = blocks[node.dataset.block];
            const original = layout(item);
            changes.push(forward => setLayout(node, item, forward ? next : original));
        }
        if (down) {
            // Move the text below the float without changing the media’s side or size.
            update(first, { stacked: true });
        } else {
            if (!media.dataset.float) {
                const bounds = media.parentElement.getBoundingClientRect();
                const side = box.left - bounds.left <= bounds.right - box.right ? 'left' : 'right';
                update(media, { float: side, stacked: true });
            }
            for (const node of nodes) update(node, { beside: node === first && previous === media });
            if (following?.matches('.note-text, .code-container') && !beside(following)) {
                update(following, { ...layout(blocks[following.dataset.block]), stacked: true, beside: false });
            }
        }
        const apply = forward => changes.forEach(change => change(forward));
        // If the column is full, allow the normal reorder instead of trapping
        // the selection at the same position on every press.
        if (!down) {
            apply(true);
            const fits = first.querySelector('p, pre').getBoundingClientRect().top <
                media.querySelector('.media-stage').getBoundingClientRect().bottom;
            apply(false);
            if (!fits) return;
        }
        return apply;
    }

    function moveVertical(node, blocks, down) {
        const other = down ? node.nextElementSibling : node.previousElementSibling;
        if (!other) return;
        const a = Number(node.dataset.block), b = Number(other.dataset.block);
        const first = blocks[a], second = blocks[b];
        const before = layout(first), adjacent = layout(second);
        const content = node.matches('.note-text, .code-container');
        const bothText = content && other.matches('.note-text, .code-container');
        const bothMedia = node.matches('.media-block') && other.matches('.media-block');
        let moved = {}, neighbor = adjacent;
        let boundary;
        if (bothText || bothMedia) {
            moved = { ...adjacent };
            neighbor = { ...before };
            if (bothMedia) {
                const upper = down ? neighbor : moved;
                const lower = down ? moved : neighbor;
                lower.float = upper.float;
                lower.stacked = true;
            }
        } else if (down && content && other.matches('.media-block')) {
            const previous = [...node.parentElement.children].slice(0, a).reverse()
                .find(el => el.dataset.float);
            if (adjacent.float || previous || other.querySelector('.media-stage').offsetHeight) {
                moved.beside = true;
                neighbor = { ...adjacent };
                if (!neighbor.float) neighbor.float = previous?.dataset.float === 'left' ? 'right' : 'left';
                if (previous?.dataset.float === neighbor.float) neighbor.stacked = true;
                const following = other.nextElementSibling;
                if (following?.matches('.note-text, .code-container') &&
                    following.getBoundingClientRect().top >= other.getBoundingClientRect().bottom) {
                    const item = blocks[following.dataset.block];
                    const old = layout(item);
                    boundary = forward => setLayout(following, item, forward
                        ? { ...old, stacked: true, beside: false } : old);
                }
            } else {
                moved.stacked = true;
            }
        }
        return forward => {
            const after = forward ? down : !down;
            const anchor = after ? other.nextElementSibling : other;
            const parent = node.parentElement;
            if (parent.moveBefore) parent.moveBefore(node, anchor);
            else parent.insertBefore(node, anchor);
            blocks[a] = forward ? second : first;
            blocks[b] = forward ? first : second;
            setLayout(node, first, forward ? moved : before);
            setLayout(other, second, forward ? neighbor : adjacent);
            boundary?.(forward);
        };
    }

    // A line entering an occupied column belongs after its existing paragraphs.
    function enterColumn(fields, blocks, key) {
        const source = fields[0].parentElement;
        const up = key === 'ArrowUp';
        if (!source.matches('.note-text') || !fields.every(row => row.parentElement === source) ||
            !fields.includes(up ? source.firstElementChild : source.lastElementChild) ||
            NoteSteps.textNeighbor(source)) return;
        const next = source.nextElementSibling;
        const media = !up && next?.matches('.media-block[data-float]');
        const previous = source.previousElementSibling;
        if (up && !previous?.matches('.code-container')) return;
        let column = up ? previous.previousElementSibling : media ? next.nextElementSibling : next;
        if (!column?.matches('.note-text')) return;
        if (media) {
            if (NoteSteps.textNeighbor(column) !== next) return;
            while (column.nextElementSibling?.matches('.note-text') &&
                NoteSteps.textNeighbor(column.nextElementSibling) === next) {
                column = column.nextElementSibling;
            }
        } else if (!column.matches('[data-code-side]:has(+ .code-container)')) return;
        const side = media ? (next.dataset.float === 'left' ? 'right' : 'left') : column.dataset.codeSide;
        if (!up && key !== 'ArrowDown' && (key === 'ArrowRight') !== (side === 'right')) return;

        const index = Number(source.dataset.block);
        const original = blocks[index], destination = blocks[column.dataset.block];
        const rows = [...source.children];
        const moving = rows.filter(row => fields.includes(row));
        const whole = moving.length === rows.length;
        return forward => {
            if (forward) {
                column.append(...moving);
                if (whole) {
                    source.remove();
                    blocks.splice(index, 1);
                }
            } else {
                if (whole) {
                    if (up) previous.after(source);
                    else next.before(source);
                    blocks.splice(index, 0, original);
                }
                source.append(...rows);
            }
            if (!whole) history.syncText(source, original);
            history.syncText(column, destination);
        };
    }

    // Reverse a move out of a side column only while the same rows and
    // adjacent blocks are still present. Ordinary moves keep their usual order.
    const sideOrigins = new WeakMap();
    function returnToColumn(fields, blocks, down) {
        const part = fields[0].parentElement;
        const origin = sideOrigins.get(part);
        if (!origin || origin.down === down || fields.length !== part.childElementCount ||
            !fields.every(field => field.parentElement === part)) return;
        const { source, neighbor, first, last, before } = origin;
        if ((down ? part.nextElementSibling !== first : part.previousElementSibling !== last) ||
            NoteSteps.textNeighbor(source) !== neighbor ||
            (before && before.parentElement !== source)) return;
        const index = Number(part.dataset.block);
        const item = blocks[index];
        const original = blocks[source.dataset.block];
        const rows = [...part.children];
        return forward => {
            if (forward) {
                for (const row of rows) source.insertBefore(row, before);
                part.remove();
                blocks.splice(index, 1);
            } else {
                if (down) first.before(part);
                else last.after(part);
                blocks.splice(index, 0, item);
                part.append(...rows);
                history.syncText(part, item);
            }
            history.syncText(source, original);
        };
    }

    // Paragraphs share a block, but each one (including an empty line) is a stop.
    function moveOneLine(fields, blocks, down) {
        const source = fields[0].parentElement;
        if (!source.matches('.note-text') || !fields.every(row => row.parentElement === source)) return;
        const rows = [...source.children];
        const moving = rows.filter(row => fields.includes(row));
        const edge = down ? moving.at(-1) : moving[0];
        const adjacent = down ? edge.nextElementSibling : edge.previousElementSibling;
        if (!adjacent) return;
        const original = blocks[source.dataset.block];
        const before = moving.at(-1).nextElementSibling;
        return forward => {
            const anchor = forward ? (down ? adjacent.nextElementSibling : adjacent) : before;
            for (const row of moving) source.insertBefore(row, anchor);
            history.syncText(source, original);
        };
    }

    // Recover the side when reversing the final move out of a code pair.
    const previousPair = new WeakMap();
    function rejoinCode(field, blocks, down) {
        const node = field.closest('[data-block]');
        const pair = previousPair.get(node);
        if (!pair || pair.down === down || node.dataset.codeSide || pair.code.previousElementSibling?.dataset.codeSide ||
            (down ? node.nextElementSibling : node.previousElementSibling) !== pair.code) return;
        const move = down ? null : moveVertical(node, blocks, false);
        const align = positionByCode(node, blocks[node.dataset.block], pair.side);
        return forward => {
            move?.(forward);
            align(forward);
        };
    }

    // Leave the original column paired with its neighbor. Only the requested
    // paragraphs leave the row, in their original reading order.
    function moveSideParagraphs(fields, blocks, down) {
        const source = fields[0].parentElement;
        if (!source.matches('.note-text') || fields.length === source.childElementCount ||
            !fields.every(field => field.parentElement === source)) return;
        const neighbor = NoteSteps.textNeighbor(source);
        if (!neighbor) return;

        const rows = [...source.children];
        const moving = rows.filter(row => fields.includes(row));
        const original = blocks[source.dataset.block];
        const code = neighbor.matches('.code-container');
        const adjacent = down ? source.nextElementSibling : source.previousElementSibling;
        if (!code && adjacent?.matches('.note-text, .code-container') &&
            NoteSteps.textNeighbor(adjacent) === neighbor) return;
        const first = code ? source : neighbor;
        const last = code ? neighbor : source;
        const index = down ? Number(last.dataset.block) + 1 : Number(first.dataset.block);
        const part = document.createElement('div');
        part.className = 'note-text';
        part.tabIndex = -1;
        const item = { type: 'text' };
        setLayout(part, item, { stacked: true });
        sideOrigins.set(part, { source, neighbor, first, last, down, before: moving.at(-1).nextElementSibling });

        return forward => {
            if (forward) {
                if (down) last.after(part);
                else first.before(part);
                blocks.splice(index, 0, item);
                part.append(...moving);
                history.syncText(part, item);
            } else {
                source.append(...rows);
                part.remove();
                blocks.splice(index, 1);
            }
            history.syncText(source, original);
        };
    }

    // Split only at selection boundaries, keeping the original paragraph nodes
    // and their text histories. Undo rejoins the original block.
    function splitText(node, selected, blocks) {
        const rows = [...node.children];
        const runs = [];
        for (const row of rows) {
            const marked = selected.has(row);
            if (!runs.length || runs.at(-1).marked !== marked) runs.push({ marked, rows: [] });
            runs.at(-1).rows.push(row);
        }
        if (runs.length === 1) return;
        const index = Number(node.dataset.block);
        const original = blocks[index];
        const parts = runs.slice(1).map(run => {
            const el = document.createElement('div');
            el.className = 'note-text';
            el.tabIndex = -1;
            return { el, rows: run.rows, block: { type: 'text' } };
        });
        return forward => {
            if (forward) {
                node.after(...parts.map(part => part.el));
                blocks.splice(index + 1, 0, ...parts.map(part => part.block));
                for (const part of parts) {
                    part.el.append(...part.rows);
                    history.syncText(part.el, part.block);
                }
            } else {
                node.append(...rows);
                for (const part of parts) part.el.remove();
                blocks.splice(index + 1, parts.length);
            }
            history.syncText(node, original);
        };
    }

    function moveStep(event, step) {
        event.preventDefault();
        if (event.repeat) return;
        const down = event.key === 'ArrowDown';
        const neighbor = down ? step.nextElementSibling : step.previousElementSibling;
        if (!neighbor?.matches('.note-step:not(.is-locked)')) return;

        const parent = step.parentElement;
        const from = Number(step.dataset.note);
        const to = Number(neighbor.dataset.note);
        const notes = storage.notes;
        function apply(forward) {
            const anchor = forward === down ? neighbor.nextElementSibling : neighbor;
            if (parent.moveBefore) parent.moveBefore(step, anchor);
            else parent.insertBefore(step, anchor);
            [notes[from], notes[to]] = [notes[to], notes[from]];
        }
        apply(true);
        history.record(apply, step, neighbor);
        step.focus({ preventScroll: true });
        step.scrollIntoView({ block: 'start', inline: 'nearest' });
    }

    return function moveBlock(event, selection = null, field = event.target) {
        if (field.closest('.is-locked') || selection?.some(el => el.closest('.is-locked'))) return;
        if (field.matches('.note-step') && ['ArrowUp', 'ArrowDown'].includes(event.key)) {
            return moveStep(event, field);
        }
        const fields = (selection || [field]).filter(el =>
            el.matches('.note-text > p, .media-stage img, .media-stage video, pre.copy-code, .code-container > button'));
        if (!fields.length) return;
        event.preventDefault();
        const parent = fields[0].closest('.note-blocks');
        const blocks = storage.notes[parent.closest('.note-step').dataset.note].blocks;
        const vertical = event.key === 'ArrowUp' || event.key === 'ArrowDown';
        if (vertical && event.repeat) return;
        const forward = event.key === 'ArrowDown' || event.key === 'ArrowRight';
        const changes = [];
        function apply(change) {
            if (!change) return;
            change(true);
            changes.push(change);
            // The next swap uses the positions resulting from this one.
            [...parent.children].forEach((el, i) => el.dataset.block = i);
        }
        function replay(redo) {
            const ordered = redo ? changes : [...changes].reverse();
            for (const change of ordered) change(redo);
        }
        zoom.collapse();
        const sideMove = (vertical && moveOneLine(fields, blocks, forward)) ||
            (vertical && fields.length === 1 && rejoinCode(field, blocks, forward)) ||
            (vertical && returnToColumn(fields, blocks, forward)) ||
            enterColumn(fields, blocks, event.key) ||
            (vertical && moveSideParagraphs(fields, blocks, forward));
        if (sideMove) {
            sideMove(true);
            history.record(sideMove, parent.closest('.note-step'));
            field.focus({ preventScroll: true });
            field.scrollIntoView({ block: 'nearest', inline: 'nearest' });
            return;
        }
        if (vertical && (selection || field.matches('p'))) {
            const selected = new Set(fields);
            const texts = new Set(fields.filter(el => el.matches('p')).map(el => el.parentElement));
            for (const text of texts) apply(splitText(text, selected, blocks));
        }
        // A neighboring multi-line block also needs a single exposed row.
        if (vertical && fields.length === 1) {
            const node = field.closest('[data-block]');
            const other = forward ? node.nextElementSibling : node.previousElementSibling;
            if (other?.matches('.note-text:not([data-code-side])') && other.childElementCount > 1 &&
                !node.matches('.media-block') && !node.dataset.codeSide &&
                NoteSteps.textNeighbor(node) === NoteSteps.textNeighbor(other)) {
                const edge = forward ? other.firstElementChild : other.lastElementChild;
                apply(splitText(other, new Set([edge]), blocks));
            }
        }
        const splits = changes.length;
        const group = new Set(fields.map(el => el.closest('[data-block]')));
        const nodes = [...parent.children].filter(el => group.has(el));
        const single = nodes.length === 1 ? nodes[0] : null;
        const aboveCode = single?.nextElementSibling?.matches('.code-container');
        const paired = aboveCode && single.dataset.codeSide;
        if (vertical && paired) {
            previousPair.set(single, { code: single.nextElementSibling, side: paired, down: forward });
        }
        const stop = vertical && !paired && sideStop(nodes, blocks, forward);
        if (aboveCode && !vertical) {
            apply(positionByCode(single, blocks[single.dataset.block], forward ? 'right' : 'left'));
        } else if (paired && !forward) {
            apply(positionByCode(single, blocks[single.dataset.block], undefined));
        } else if (stop) {
            apply(stop);
        } else {
            if (paired) apply(positionByCode(single, blocks[single.dataset.block], undefined));
            // Move the leading edge first, then follow it without reversing the group.
            if (forward) nodes.reverse();
            for (const node of nodes) {
                if (vertical) {
                    const neighbor = forward ? node.nextElementSibling : node.previousElementSibling;
                    if (group.has(neighbor)) continue;
                    const leavingMedia = !forward && neighbor?.matches('.media-block[data-float]') &&
                        NoteSteps.textNeighbor(node) === neighbor;
                    const next = node.nextElementSibling;
                    const last = leavingMedia && !(next?.matches('.note-text, .code-container') &&
                        NoteSteps.textNeighbor(next) === neighbor);
                    apply(moveVertical(node, blocks, forward));
                    if (last) {
                        const item = blocks[neighbor.dataset.block];
                        const prior = layout(item);
                        apply(redo => setLayout(neighbor, item, redo ? { stacked: true } : prior));
                    }
                } else {
                    apply(swapSides(node, blocks, forward, group));
                }
            }
        }
        if (changes.length === splits) {
            replay(false);
            [...parent.children].forEach((el, i) => el.dataset.block = i);
        } else {
            history.record(replay, parent.closest('.note-step'));
        }
        field.focus({ preventScroll: true });
        field.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    };
};
