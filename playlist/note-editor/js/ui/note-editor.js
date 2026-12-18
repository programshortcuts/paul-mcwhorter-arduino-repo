// Find the card or floated media sharing a row with this text.
NoteSteps.textNeighbor = function (text) {
    if (text.matches('[data-code-side]:has(+ .code-container)')) return text.nextElementSibling;
    const bounds = text.getBoundingClientRect();
    for (let node = text.previousElementSibling; node; node = node.previousElementSibling) {
        if (!node.matches('.media-block[data-float]')) continue;
        const box = node.getBoundingClientRect();
        if (box.top < bounds.bottom && box.bottom > bounds.top) return node;
    }
};

NoteSteps.initEditor = function (container, storage, renderer, history) {
    const { notes, save } = storage;
    const { renderNote, renderBlock } = renderer;

    container.addEventListener('keydown', event => {
        const field = event.target;
        if (event.defaultPrevented || event.isComposing || event.metaKey || event.ctrlKey || event.altKey ||
            !event.shiftKey || event.key.toLowerCase() !== 'd' || field.isContentEditable ||
            !field.matches('.note-step, .note-text > p, pre.copy-code, .code-container > button, .media-stage img')) return;
        event.preventDefault();
        if (event.repeat) return;
        if (field.matches('.note-step')) {
            const index = Number(field.dataset.note);
            const note = structuredClone(notes[index]);
            notes.splice(index + 1, 0, note);
            const copy = renderNote(note, index + 1);
            field.after(copy);
            history.added(copy);
            copy.focus();
            return;
        }
        field.closest('.note-step').classList.remove('is-compact');
        const source = field.closest('[data-block]');
        // A new sibling block would separate the text column from its code card.
        if (field.matches('p') && (source.childElementCount > 1 || NoteSteps.textNeighbor(source))) {
            const copy = field.cloneNode(true);
            field.after(copy);
            history.syncText(source);
            history.added(copy);
            copy.focus({ preventScroll: true });
            copy.scrollIntoView({ block: 'nearest', inline: 'nearest' });
            return;
        }
        const blocks = notes[source.closest('.note-step').dataset.note].blocks;
        const index = Number(source.dataset.block);
        const { block, el } = renderer.duplicateBlock(source, blocks[index], field.matches('p') ? field : null);
        if (field.matches('img')) {
            block.stacked = true;
            el.setAttribute('data-stacked', '');
        }
        blocks.splice(index + 1, 0, block);
        source.after(el);
        history.added(el);
        el.querySelector('[data-field], .media-stage img').focus();
    });

    container.addEventListener('focusout', event => {
        const field = event.target;
        if (field.matches('[data-field]') && field.isContentEditable) NoteSteps.readField(field);
    });
    container.addEventListener('click', event => {
        const title = event.target.closest('.step-number, [data-field="title"]');
        if (title && !title.isContentEditable && !event.defaultPrevented) {
            title.closest('.note-step').classList.toggle('is-compact');
        }
    });
    container.addEventListener('dblclick', event => {
        // Line 0 is drawn by the title's ::before, outside the editable box.
        if (event.target.matches('[data-field="title"]') &&
            event.clientX < event.target.getBoundingClientRect().left) return;
        if (event.target.matches('[data-field]')) NoteSteps.editField(event.target);
    });

    // Enter at the end creates a separately selectable paragraph.
    container.addEventListener('beforeinput', event => {
        const p = event.target;
        if (!p.matches('.note-text > p') || event.isComposing || !event.cancelable ||
            event.inputType !== 'insertParagraph') return;
        const selection = window.getSelection();
        if (!selection.isCollapsed || !selection.rangeCount) return;
        const tail = selection.getRangeAt(0).cloneRange();
        tail.setEnd(p, p.childNodes.length);
        if (tail.toString()) return;
        event.preventDefault();
        const next = p.cloneNode(false);
        p.after(next);
        history.syncText(p.parentElement);
        history.added(next);
        next.focus();
    });

    container.addEventListener('input', event => {
        const field = event.target.closest('[data-field]');
        if (!field) return;
        const note = notes[Number(field.closest('.note-step').dataset.note)];
        if (field.dataset.field === 'title') note.title = field.innerText;
        else if (field.matches(".note-text > p")) history.syncText(field.parentElement);
        else note.blocks[Number(field.closest('[data-block]').dataset.block)].text = field.innerText;
        save();
    });
    container.addEventListener('click', event => {
        const button = event.target.closest('[data-add]');
        if (!button) return;
        const article = button.closest('.note-step');
        const note = notes[Number(article.dataset.note)];
        const type = button.dataset.add;
        const block = ['text', 'code'].includes(type) ? { type, text: '' } : { type, url: '', alt: '' };
        note.blocks.push(block);
        const el = renderBlock(block, article, note.blocks.length - 1);
        history.added(el);
        article.querySelector('.add-menu').open = false;
        const field = el.querySelector('[data-field]');
        if (field) NoteSteps.editField(field);
        else el.querySelector('input').focus();
    });
    document.querySelector('#add-note-step').addEventListener('click', () => {
        const note = { title: '', blocks: [] };
        notes.push(note);
        const article = renderNote(note, notes.length - 1);
        history.added(article);
        article.querySelector('.add-menu').open = true;
        NoteSteps.editField(article.querySelector('[data-field="title"]'));
    });
};
