// Retain the actual nodes so undo preserves drafts, media and event listeners.
NoteSteps.createHistory = function (container, storage) {
    const past = [], future = [];
    const undo = document.querySelector('#undo-change');
    const redo = document.querySelector('#redo-change');

    function syncText(el, block = storage.notes[el.closest('.note-step').dataset.note].blocks[el.dataset.block]) {
        block.paragraphs = Array.from(el.children, p => p.innerText);
        block.text = block.paragraphs.join('\n');
    }

    function refresh() {
        Array.from(container.children).forEach((article, i) => {
            article.dataset.note = i;
            article.querySelector('.step-number').textContent = (i + 1) + '.';
            Array.from(article.querySelector('.note-blocks').children).forEach((el, j) => {
                el.dataset.block = j;
            });
        });
        storage.save();
        undo.hidden = !past.length;
        redo.hidden = !future.length;
    }

    // Retain step references across renumbering and pause replay at locked changes.
    function record(change, ...steps) {
        past.push({ change, steps });
        future.length = 0;
        refresh();
    }

    // The renderer has already inserted the new item at this point.
    function added(el, previous = null) {
        record(describe(el, previous, true), el.closest('.note-step'));
    }

    function describe(el, previous, adding) {
        const parent = el.parentElement;
        const index = Array.from(parent.children).indexOf(el);
        const list = parent === container ? storage.notes :
            parent.matches('.note-text') ? null : storage.notes[el.closest('.note-step').dataset.note].blocks;
        const item = list?.[index];
        const textBlock = !list && storage.notes[el.closest('.note-step').dataset.note].blocks[parent.dataset.block];
        return function apply(forward) {
            const insert = forward === adding;
            const outgoing = insert ? previous?.el : el;
            const incoming = insert ? el : previous?.el;
            outgoing?.querySelectorAll('video').forEach(video => video.pause());
            outgoing?.remove();
            if (incoming) parent.insertBefore(incoming, parent.children[index] || null);
            if (list) list.splice(index, outgoing ? 1 : 0, ...(incoming ? [insert ? item : previous.item] : []));
            else syncText(parent, textBlock);
        };
    }

    function removal(el) {
        if (!el.matches('[data-field="title"]')) return describe(el, null, false);
        const note = storage.notes[el.closest('.note-step').dataset.note];
        // Keep line 0 focusable. Redo also preserves a replacement typed after clearing.
        let alternate = '';
        return () => {
            [note.title, alternate] = [alternate, note.title];
            NoteSteps.readField(el, note.title);
        };
    }

    function remove(elements) {
        const targets = new Set(elements);
        // Never leave a text block without a paragraph.
        for (const el of elements) {
            if (!el.matches('.note-text > p')) continue;
            const parent = el.parentElement;
            if ([...parent.children].every(p => targets.has(p))) {
                for (const p of parent.children) targets.delete(p);
                targets.add(parent);
            }
        }
        // Capture all indices first. Remove from the end and restore from the start.
        const changes = [...targets].sort((a, b) =>
            a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING ? 1 : -1
        ).map(removal);
        function apply(forward) {
            const ordered = forward ? changes : [...changes].reverse();
            for (const change of ordered) change(forward);
        }
        const steps = [...targets].map(el => el.closest('.note-step'));
        if (steps.some(step => step.matches('.is-locked'))) return;
        apply(true);
        record(apply, ...steps);
    }

    function move(forward) {
        const stack = forward ? future : past;
        const entry = stack.at(-1);
        if (!entry || entry.steps.some(step => step.matches('.is-locked'))) return false;
        stack.pop();
        entry.change(forward);
        (forward ? past : future).push(entry);
        refresh();
        return true;
    }

    container.addEventListener('input', event => {
        future.length = 0;
        redo.hidden = true;
    });
    undo.onclick = () => move(false);
    redo.onclick = () => move(true);
    return { added, remove, move, syncText, record };
};
