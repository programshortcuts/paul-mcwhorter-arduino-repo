// Read the original lesson without modifying the source or executing its markup.
export function staticLesson(html) {
    const template = document.createElement('template');
    template.innerHTML = html;
    const content = template.content;
    const heading = content.querySelector('h2, h3');
    const notes = [...content.querySelectorAll('.note-step, .step')].map(step => {
        const title = step.querySelector('h4')?.textContent.trim().replace(/^\d+\s*[-.]?\s*/, '') || '';
        const blocks = [];
        for (const item of step.querySelectorAll('p, pre, img, video')) {
            if (item.matches('pre')) {
                blocks.push({ type: 'code', text: item.textContent });
            } else if (item.matches('p')) {
                blocks.push({ type: 'text', text: item.textContent.trim().replace(/\s+/g, ' ') });
            } else if (item.getAttribute('src')) {
                // Resolve against the playlist just as the original injected HTML did.
                const url = new URL(item.getAttribute('src'), document.baseURI);
                const block = {
                    type: item.matches('video') ? 'video' : 'image',
                    url: url.href, alt: item.getAttribute('alt') || ''
                };
                if (item.getAttribute('poster')) block.poster = new URL(item.getAttribute('poster'), document.baseURI).href;
                blocks.push(block);
            }
        }
        if (!blocks.length && !step.querySelector('h4') && step.textContent.trim()) {
            blocks.push({ type: 'text', text: step.textContent.trim() });
        }
        return { title, blocks, video: step.dataset.video, timestamp: step.dataset.timestamp };
    });
    return { heading: heading?.textContent.trim(), notes };
}
