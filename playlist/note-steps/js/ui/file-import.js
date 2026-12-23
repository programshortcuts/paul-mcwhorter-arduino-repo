NoteSteps.createImporter = function (container, storage, history) {
    const { notes, save, canSave } = storage;
    const { fileStore } = NoteSteps;

    function bindImports(renderBlock) {
        function addFiles(article, files, target) {
            if (article.classList.contains("is-locked")) return;
            const note = notes[Number(article.dataset.note)];
            let slot = target.closest('.media-block') || article.querySelector('.media-editor[open]')?.closest('.media-block');
            for (const file of files) {
                const type = file.type.startsWith('image/') || /[.](png|jpe?g|gif|webp|avif|heic|bmp|svg)$/i.test(file.name)
                    ? 'image' : file.type.startsWith('video/') || /[.](mov|mp4|webm|m4v|avi|mkv)$/i.test(file.name) ? 'video' : 'file';
                const block = { type, url: '', alt: file.name || type, fileId: crypto.randomUUID() };
                const previous = slot && note.blocks[Number(slot.dataset.block)];
                const reuse = previous && !previous.url && !previous.fileId && previous.type === type && !slot.querySelector('[data-media=url]').value;
                const index = reuse ? Number(slot.dataset.block) : note.blocks.length;
                note.blocks[index] = block;
                const el = renderBlock(block, article, index, file);
                if (reuse) slot.replaceWith(el);
                history.added(el, reuse ? { el: slot, item: previous } : null);
                if (reuse) slot = null;
                const message = el.querySelector('.file-status');
                message.textContent = 'Saving file…';
                fileStore('readwrite', store => store.put(file, block.fileId)).then(() => {
                    message.textContent = canSave ? '' : 'Available in this tab only.';
                    save();
                }).catch(() => { message.textContent = 'File could not be saved. Keep this tab open.'; });
            }
            article.querySelector('.add-menu').open = false;
        }

        container.addEventListener('paste', event => {
            const article = event.target.closest('.note-step');
            const files = event.clipboardData?.files;
            if (!article || !files?.length) return;
            event.preventDefault();
            addFiles(article, files, event.target);
        });
        for (const name of ['dragover', 'drop']) {
            document.addEventListener(name, event => {
                if (!event.dataTransfer.types.includes('Files')) return;
                event.preventDefault();
                const article = event.target.closest('.note-step');
                if (!article || article.matches('.is-locked')) return;
                if (name === 'dragover') {
                    article.classList.add('dragging');
                    event.dataTransfer.dropEffect = 'copy';
                } else {
                    article.classList.remove('dragging');
                    addFiles(article, event.dataTransfer.files, event.target);
                }
            });
        }
        container.addEventListener('dragleave', event => {
            const article = event.target.closest('.note-step');
            if (article && !article.contains(event.relatedTarget)) article.classList.remove('dragging');
        });
        return addFiles;
    }

    return { bindImports };
};
