NoteSteps.createZoom = function (container) {
    const frame = window.frameElement;
    const controlStripHeight = 72;
    let touchPlayer = null;
    function outsidePlayer(event) {
        if (event.target.ownerDocument !== document || !touchPlayer?.contains(event.target)) collapse();
    }
    function clipPreview() {
        const stage = container.querySelector('.media-stage.enlarge');
        if (!stage) return;
        // Leave sidebar controls above and below the preview clickable.
        const rect = stage.getBoundingClientRect();
        const center = rect.top + rect.height / 2 + parseFloat(stage.style.getPropertyValue('--shift-y'));
        const half = rect.height * Number(stage.style.getPropertyValue('--zoom')) / 2;
        const top = center - half;
        const bottom = center + half + parseFloat(stage.style.getPropertyValue('--controls-height'));
        const edge = document.body.style.marginLeft;
        frame.style.clipPath = `polygon(${edge} 0, 100% 0, 100% 100%, ${edge} 100%,
            ${edge} ${bottom}px, 0 ${bottom}px, 0 ${top}px, ${edge} ${top}px)`;
    }

    function collapse() {
        if (touchPlayer) {
            document.removeEventListener('pointerdown', outsidePlayer, true);
            if (frame) parent.document.removeEventListener('pointerdown', outsidePlayer, true);
            touchPlayer = null;
        }
        window.removeEventListener('scroll', clipPreview);
        frame?.style.removeProperty('clip-path');
        frame?.style.removeProperty('--preview-overlap');
        document.body.style.removeProperty('margin-left');
        container.querySelectorAll('.media-stage.enlarge').forEach(stage => {
            stage.classList.remove('enlarge');
        });
    }
    function resetSize(media) {
        const block = media.closest('.media-block');
        block.classList.remove('is-resizing');
        block.style.removeProperty('--media-width');
        block.style.removeProperty('--image-ratio');
    }
    function toggleMedia(blockEl) {
        const stage = blockEl.querySelector('.media-stage');
        const media = stage.querySelector('img, video');
        if (!media || media.hidden) return;
        const wasEnlarged = stage.classList.contains('enlarge');
        collapse();
        if (wasEnlarged) return;
        const compact = innerWidth < 750;
        // The stage stays in place even if the previous zoom is still shrinking.
        const rect = stage.getBoundingClientRect();
        if (!rect.width || !rect.height) return;
        // Fit even small floated thumbnails to the viewport without cropping.
        const margin = innerWidth < 600 ? 4 : 12;
        const fitWidth = (innerWidth - 2 * margin) / rect.width;
        const bounds = frame?.getBoundingClientRect();
        const room = Math.max(0, (bounds?.left || 0) - margin);
        const top = Math.max(0, -(bounds?.top || 0)) + margin;
        const bottom = Math.min(innerHeight, bounds ? parent.innerHeight - bounds.top : innerHeight) - margin;
        const controls = media.matches('video[controls]') ? controlStripHeight : 0;
        const availableHeight = bottom - top - controls;
        const compactZoom = Math.min(fitWidth, (innerHeight - 2 * margin) / rect.height) * 1.1;
        const wideZoom = Math.max(1, Math.min(fitWidth, availableHeight / rect.height));
        const zoom = compact ? Math.min(compactZoom, fitWidth + room / rect.width) : wideZoom;
        const width = rect.width * zoom;
        const right = innerWidth - margin;
        const shift = Math.min(0, right - width - rect.left);

        // A transform cannot cross an iframe edge. Extend only the left edge,
        // keeping the lesson and the playing video in their original document.
        const overlap = Math.ceil(Math.max(0, width + 2 * margin - innerWidth));
        if (frame && overlap) {
            frame.style.setProperty('--preview-overlap', overlap + 'px');
            document.body.style.marginLeft = overlap + 'px';
        }

        // Keep the original center unless an edge would leave the visible area.
        const center = rect.top + rect.height / 2;
        const half = rect.height * zoom / 2;
        const shiftY = Math.min(bottom - controls - half, Math.max(top + half, center)) - center;
        stage.style.setProperty('--controls-height', controls + 'px');
        if (controls) {
            // Keep the original layout slot while the native player grows independently.
            stage.style.setProperty('--slot-width', rect.width + 'px');
            stage.style.setProperty('--slot-height', rect.height + 'px');
        }
        applyZoom(stage, zoom, shift, shiftY);
        if (controls && matchMedia('(any-pointer: coarse)').matches) {
            touchPlayer = media;
            document.addEventListener('pointerdown', outsidePlayer, true);
            if (frame) parent.document.addEventListener('pointerdown', outsidePlayer, true);
        }
        if (frame && overlap) {
            clipPreview();
            window.addEventListener('scroll', clipPreview);
        }
    }

    function applyZoom(stage, zoom, shift, shiftY) {
        stage.style.setProperty('--zoom', zoom);
        stage.style.setProperty('--shift', `${shift}px`);
        stage.style.setProperty('--shift-y', `${shiftY}px`);
        stage.classList.add('enlarge');
    }

    function resizeMedia(media, grow, heightOnly = false) {
        const stage = media.closest('.media-stage');
        if (!stage) return;
        const block = stage.closest('.media-block');
        const limit = block.parentElement.clientWidth;
        if (!limit) return;
        const rect = stage.getBoundingClientRect();
        if (!rect.width || !rect.height) return;
        // Resize the actual float or row item so text follows its animated edge.
        if (!block.classList.contains('is-resizing')) {
            const scale = stage.classList.contains('enlarge') ? Number(stage.style.getPropertyValue('--zoom')) : 1;
            const width = Math.min(limit, rect.width * scale);
            block.style.setProperty('--media-width', width + 'px');
            block.classList.add('is-resizing');
            // Establish a pixel starting width before transitioning from fit-content.
            block.getBoundingClientRect();
        }
        collapse();
        const current = parseFloat(block.style.getPropertyValue('--media-width'));
        if (heightOnly) {
            // Keep the adjusted shape when proportional resizing resumes.
            const ratio = parseFloat(block.style.getPropertyValue('--image-ratio')) || rect.width / rect.height;
            const height = Math.max(1, current / ratio * (grow ? 1.1 : 1 / 1.1));
            block.style.setProperty('--image-ratio', current / height);
            return;
        }
        const next = Math.min(limit, Math.max(32, current * (grow ? 1.1 : 1 / 1.1)));
        block.style.setProperty('--media-width', next + 'px');
    }

    // On touch screens the stage covers the picture above the native controls.
    NoteSteps.mediaTarget = target => target.closest('.media-stage img, .media-stage video') ||
        (target.matches('.media-stage') && target.querySelector('video'));

    container.addEventListener('click', event => {
        const media = NoteSteps.mediaTarget(event.target);
        if (!media || event.defaultPrevented) return;
        // Mobile playback and seek controls can cover the entire picture.
        if (media === touchPlayer) return;
        if (media.matches('video') && event.target === media) {
            const strip = media.closest('.enlarge') ? controlStripHeight : 44;
            if (event.clientY >= media.getBoundingClientRect().bottom - strip) return;
        }
        event.preventDefault();
        media.focus({ preventScroll: true });
        toggleMedia(media.closest('.media-block'));
    });

    container.addEventListener('focusout', event => {
        const video = event.target;
        if (video.matches('video') && !video.paused && !video.contains(event.relatedTarget)) {
            video.pause();
        }
    });

    function collapseOutside(event) {
        if (touchPlayer) return;
        const stage = container.querySelector('.media-stage.enlarge');
        if (!stage || stage.contains(event.target)) return;
        collapse();
    }

    document.addEventListener('mousedown', collapseOutside, true);
    document.addEventListener('click', collapseOutside, true);
    document.addEventListener('focusin', collapseOutside, true);
    window.addEventListener('pagehide', collapse);

    return { collapse, toggleMedia, resizeMedia, resetSize };
};
