// Each editor has its own document so its styles, shortcuts and undo stack
// are discarded when the sidebar switches lessons.
export function lessonTemplate(page) {
    const frame = document.createElement('iframe');
    const url = new URL('../../note-steps/index.html', import.meta.url);
    url.searchParams.set('page', page.id);
    frame.className = 'note-steps';
    frame.title = page.title;
    frame.startWithStep = page.startWithStep;
    frame.src = url.href;
    return frame;
}
