NoteSteps.createRenderer = function (container, template, media) {
    function renderBlock(block, article, index, file) {
        const el = document.createElement('div');
        el.dataset.block = index;
        el.tabIndex = -1;
        if (block.float === 'left' || block.float === 'right') el.dataset.float = block.float;
        if (block.codeSide === 'left' || block.codeSide === 'right') el.dataset.codeSide = block.codeSide;
        if (block.beside) el.toggleAttribute('data-beside', true);
        if (block.stacked) el.toggleAttribute('data-stacked', true);
        if (['text', 'code'].includes(block.type) && Number.isInteger(block.gapLines) && block.gapLines > 0) {
            el.style.setProperty('--gap-lines', block.gapLines);
        }
        if (block.type === 'image' && Number.isFinite(block.imageWidth)) {
            el.style.setProperty('--media-width', block.imageWidth + 'px');
        }
        if (block.fileId) {
            media.renderAttachment(el, block, file);
        } else if (block.type === 'text' || block.type === 'code') {
            el.className = block.type === 'text' ? 'note-text' : 'code-container';
            const editable = el.appendChild(document.createElement(block.type === 'text' ? 'p' : 'pre'));
            if (block.type === 'code') NoteSteps.initCopyCode(editable);
            editable.contentEditable = 'plaintext-only';
            editable.dataset.field = 'text';
            editable.setAttribute('role', 'textbox');
            editable.setAttribute('aria-label', block.type === 'code' ? 'Code' : 'Step text');
            editable.setAttribute('aria-multiline', 'true');
            editable.dataset.placeholder = block.type === 'code' ? 'Write or paste code…' : 'Write your text…';
            editable.textContent = block.text;
            if (block.type === 'text') {
                const paragraphs = block.paragraphs || block.text.split('\n');
                editable.textContent = paragraphs[0];
                for (const text of paragraphs.slice(1)) {
                    const p = editable.cloneNode(false);
                    p.textContent = text;
                    el.append(p);
                }
            }
        } else {
            media.renderMedia(el, block, article);
        }
        if (el.style.getPropertyValue('--media-width')) el.classList.add('is-resizing');
        el.querySelectorAll('[data-field]').forEach(field => NoteSteps.readField(field, field.textContent));
        article.querySelector('.note-blocks').append(el);
        return el;
    }
    function renderNote(note, index) {
        const article = template.content.firstElementChild.cloneNode(true);
        article.dataset.note = index;
        if (note.video && note.timestamp) {
            article.dataset.video = note.video;
            article.dataset.timestamp = note.timestamp;
        }
        article.querySelector('.step-number').textContent = `${index + 1}.`;
        NoteSteps.readField(article.querySelector('[data-field="title"]'), note.title);
        container.append(article);
        note.blocks.forEach((block, i) => renderBlock(block, article, i));
        NoteSteps.showLock(article, note.locked === true);
        return article;
    }

    // Render a fresh node so the copy has its own editing and media controls.
    function cloneBlock(item, paragraph) {
        const block = paragraph
            ? { type: 'text', text: paragraph.innerText, paragraphs: [paragraph.innerText] }
            : structuredClone(item);
        delete block.codeSide;
        delete block.gapLines;
        delete block.stacked;
        delete block.beside;
        return block;
    }

    function duplicateBlock(source, item, paragraph) {
        const block = cloneBlock(item, paragraph);
        const parent = source.parentElement;
        // Reuse the loaded file so a copied attachment can receive focus immediately.
        const el = renderBlock(block, source.closest('.note-step'), parent.children.length, media.attachmentFile(source));
        if (source.classList.contains('is-resizing')) {
            el.classList.add('is-resizing');
            el.style.setProperty('--media-width', source.style.getPropertyValue('--media-width'));
            el.style.setProperty('--image-ratio', source.style.getPropertyValue('--image-ratio'));
        }
        return { block, el };
    }

    return { renderNote, renderBlock, cloneBlock, duplicateBlock };
};
