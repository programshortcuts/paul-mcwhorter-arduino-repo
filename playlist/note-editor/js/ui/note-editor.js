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
    // Keep temporary controls outside .note-blocks so they never enter saved notes.
    let clipboard;
    container.addEventListener('copy-note-item', event => {
        const field = event.target;
        const source = field.closest('[data-block]');
        if (field.matches('p, [data-field="title"]')) {
            clipboard = renderer.cloneBlock(null, field);
        } else if (source) {
            const note = notes[source.closest('.note-step').dataset.note];
            clipboard = renderer.cloneBlock(note.blocks[source.dataset.block]);
            delete clipboard.float;
        }
    });

    let insertion;
    function dismissInsertion() {
        insertion?.menu.remove();
        insertion = null;
    }
    document.addEventListener('pointerdown', event => {
        if (!insertion?.menu.contains(event.target)) dismissInsertion();
    }, true);
    if (window.frameElement) {
        const shell = parent.document;
        shell.addEventListener('pointerdown', dismissInsertion, true);
        window.addEventListener('pagehide', () => shell.removeEventListener('pointerdown', dismissInsertion, true));
    }
    container.addEventListener('keydown', event => {
        if (event.defaultPrevented || event.isComposing || event.ctrlKey || event.metaKey ||
            event.altKey || event.shiftKey || event.target.isContentEditable ||
            event.target.closest('input, textarea, select, dialog')) return;
        if (event.key === 'Escape' && insertion?.origin) {
            event.preventDefault();
            const { origin } = insertion;
            dismissInsertion();
            origin.focus();
            return;
        }
        if (event.key !== '=') return;
        const origin = event.target;
        const article = origin.closest('.note-step');
        if (!article || origin.closest('.insert-menu')) return;
        event.preventDefault();
        if (event.repeat) return;
        article.classList.remove('is-compact');
        article.querySelector('.add-menu').open = false;
        const row = origin.closest('.note-text > p');
        const block = origin.closest('[data-block]');
        const anchor = row || block || origin.closest('header') || origin;
        const rect = anchor.getBoundingClientRect();
        const list = article.querySelector('.note-blocks');
        let before = block ? block.nextElementSibling :
            origin.closest('header') ? list.firstElementChild : null;
        if (block?.dataset.codeSide && before?.matches('.code-container')) before = before.nextElementSibling;
        showInsertion(article, rect.left, rect.bottom + 18, {
            origin, before, column: row?.parentElement, row: row?.nextElementSibling
        });
        insertion.menu.querySelector('button').focus({ preventScroll: true });
        insertion.menu.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    });
    document.addEventListener('keydown', event => {
        if (event.key === 'Escape') dismissInsertion();
    });
    document.addEventListener('focusin', event => {
        if (insertion?.origin && !insertion.menu.contains(event.target)) dismissInsertion();
    });

    container.addEventListener('insert-at-line', event => {
        dismissInsertion();
        const article = event.target;
        const { x, y } = event.detail;
        const blocks = article.querySelector('.note-blocks');
        const children = [...blocks.children];
        const below = node => node.getBoundingClientRect().top > y;
        const column = children.find(node => {
            if (!node.matches('.note-text')) return false;
            const rect = node.getBoundingClientRect();
            const neighbor = NoteSteps.textNeighbor(node);
            const bottom = neighbor ? Math.max(rect.bottom, neighbor.getBoundingClientRect().bottom) : rect.bottom;
            return y >= rect.top && y <= bottom && x >= rect.left && x <= rect.right;
        });
        let before = children.find(below);
        // A new block must never split a side column from its code card.
        if (before?.previousElementSibling?.dataset.codeSide) before = before.nextElementSibling;
        showInsertion(article, x, y, { before, column, row: column && [...column.children].find(below) });
    });

    function showInsertion(article, x, y, point) {
        dismissInsertion();
        const bounds = article.getBoundingClientRect();
        const menu = article.querySelector('.add-menu').cloneNode(true);
        menu.classList.add('insert-menu');
        menu.open = true;
        if (clipboard && !point.origin) {
            const paste = document.createElement('button');
            paste.type = 'button';
            paste.dataset.paste = '';
            paste.textContent = 'Paste';
            menu.querySelector('summary').after(paste);
        }
        article.append(menu);
        menu.style.left = Math.max(4, Math.min(x - bounds.left - 12, bounds.width - menu.offsetWidth - 6)) + 'px';
        menu.style.top = Math.max(0, y - bounds.top - 14) + 'px';
        insertion = { menu, ...point };
    }

    container.addEventListener('click', event => {
        const button = event.target.closest('[data-add], [data-paste]');
        if (!button) return;
        const article = button.closest('.note-step');
        const note = notes[Number(article.dataset.note)];
        const pasting = button.hasAttribute('data-paste');
        const type = pasting ? clipboard.type : button.dataset.add;
        const block = pasting ? structuredClone(clipboard) :
            ['text', 'code'].includes(type) ? { type, text: '' } : { type, url: '', alt: '' };
        const point = insertion?.menu.contains(button) ? insertion : null;
        dismissInsertion();
        if (point?.column?.isConnected && type === 'text') {
            const row = point.column.firstElementChild.cloneNode(false);
            row.classList.remove('item-selected', 'range-selected', 'show-grip');
            if (pasting) NoteSteps.readField(row, block.text);
            point.column.insertBefore(row, point.row || null);
            history.syncText(point.column);
            history.added(row);
            return pasting ? row.focus() : NoteSteps.editField(row);
        }
        const before = point?.before;
        const index = before?.isConnected ? Number(before.dataset.block) : note.blocks.length;
        if (point?.origin && point.origin.closest('.media-block')) block.stacked = true;
        const el = renderBlock(block, article, index);
        if (before?.isConnected) before.before(el);
        if (point?.origin && point.row) {
            // Split a paragraph group at the chosen line as one undoable insertion.
            const { column, row } = point;
            const original = note.blocks[column.dataset.block];
            const tail = document.createElement('div');
            tail.className = 'note-text';
            tail.tabIndex = -1;
            const remainder = { type: 'text', stacked: true };
            tail.setAttribute('data-stacked', '');
            const rows = [...column.children].slice([...column.children].indexOf(row));
            function insert(forward) {
                if (forward) {
                    column.parentNode.insertBefore(el, before || null);
                    el.after(tail);
                    tail.append(...rows);
                    note.blocks.splice(index, 0, block, remainder);
                    history.syncText(tail, remainder);
                } else {
                    column.append(...tail.children);
                    tail.remove();
                    el.remove();
                    note.blocks.splice(index, 2);
                }
                history.syncText(column, original);
            }
            insert(true);
            history.record(insert);
        } else {
            note.blocks.splice(index, 0, block);
            history.added(el);
        }
        article.querySelector('.add-menu').open = false;
        const field = el.querySelector('[data-field]');
        if (pasting) return (field || el.querySelector('img, video, a, summary') || el).focus();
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
