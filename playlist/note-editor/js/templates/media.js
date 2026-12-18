NoteSteps.createMedia = function (zoom, save, addFiles) {
    const { collapse } = zoom;
    const { fileStore } = NoteSteps;
    const attachmentFiles = new WeakMap();

    // The video can be narrower than its flex column.
    const videoWidths = new ResizeObserver(entries => {
        for (const { target, contentRect } of entries) {
            target.parentElement?.style.setProperty('--video-width', contentRect.width + 'px');
        }
    });

    function source(value) {
        const url = new URL(value, document.baseURI);
        if (!['http:', 'https:', 'file:'].includes(url.protocol)) throw Error('Unsupported URL');
        return url.href;
    }

    function showFile(el, block, file) {
        attachmentFiles.set(el, file);
        const link = el.querySelector('a');
        link.href = URL.createObjectURL(file);
        link.download = block.alt;
        link.textContent = block.alt;
        if (block.type === 'file') return;
        const media = document.createElement(block.type === 'image' ? 'img' : 'video');
        if (block.type === 'image') {
            media.tabIndex = 0;
            media.alt = block.alt;
        } else {
            media.tabIndex = 0; media.controls = true;
            media.playsInline = true;
            media.preload = 'metadata';
            media.setAttribute('aria-label', block.alt);
        }
        media.onerror = () => {
            media.hidden = true;
            el.querySelector('.preview-error').textContent = 'Preview unavailable. Use the file link to download.';
        };
        media.src = link.href;
        el.querySelector('.media-stage').append(media);
    }

    function renderAttachment(el, block, file) {
        el.className = 'attachment ' + (block.type === 'file' ? '' : 'media-block ' + (block.type === 'image' ? 'step-img' : 'step-vid'));
        el.innerHTML = '<div class="media-stage"></div><a></a> <span class="file-status" role="status"></span><p class="preview-error"></p>';
        el.querySelector('a').textContent = block.alt;
        if (file) showFile(el, block, file);
        else fileStore('readonly', store => store.get(block.fileId)).then(blob => {
            if (!blob) throw Error('Missing file');
            showFile(el, block, blob);
        }).catch(() => { el.querySelector('.file-status').textContent = 'File unavailable in this browser.'; });
    }

    function renderMedia(el, block, article) {
        el.className = `media-block ${block.type === 'image' ? 'step-img' : 'step-vid'}`;
        el.innerHTML = `<div class="media-stage"></div><details class="media-editor"><summary>Media source</summary><label>File URL or relative path<input data-media="url" placeholder="../path/to/file"></label><label>Description<input data-media="alt"></label><button type="button" class="apply-media">Apply</button></details><p class="media-error" role="status"></p>`;
        el.querySelector('[data-media="url"]').value = block.url;
        el.querySelector('[data-media="alt"]').value = block.alt;
        el.querySelector('details').open = !block.url;
        const stage = el.querySelector('.media-stage');
        if (block.type === 'video') videoWidths.observe(stage);
        const error = el.querySelector('.media-error');
        const apply = () => {
            collapse();
            stage.querySelector('video')?.pause();
            stage.replaceChildren();
            error.textContent = '';
            if (!block.url) return;
            let url;
            try { url = source(block.url); } catch { error.textContent = 'Use an http, https, or local file path.'; return; }
            const media = document.createElement(block.type === 'image' ? 'img' : 'video');
            if (block.type === 'image') {
                media.tabIndex = 0;
                media.alt = block.alt;
            } else {
                media.tabIndex = 0; media.controls = true;
                media.playsInline = true;
                media.preload = 'metadata';
                media.setAttribute('aria-label', block.alt || 'Step video');
            }
            media.addEventListener('error', () => { error.textContent = 'Could not load media. Check the file path and format.'; });
            if (block.poster && block.type === 'video') media.poster = source(block.poster);
            media.src = url;
            stage.append(media);
        };
        el.querySelector('.apply-media').addEventListener('click', () => {
            const url = el.querySelector('[data-media="url"]').value.trim();
            try { if (url) source(url); } catch { error.textContent = 'Use an http, https, or local file path.'; return; }
            block.url = url;
            block.alt = el.querySelector('[data-media="alt"]').value;
            apply(); save();
            el.querySelector('details').open = !url;
        });
        const picker = document.createElement('input');
        picker.type = 'file';
        picker.multiple = true;
        picker.accept = block.type + '/*';
        picker.setAttribute('aria-label', 'Choose ' + block.type + ' files');
        picker.onchange = () => addFiles(article, picker.files, picker);
        el.querySelector('summary').after(picker);
        apply();
    }

    return { renderAttachment, renderMedia, attachmentFile: el => attachmentFiles.get(el) };
};
