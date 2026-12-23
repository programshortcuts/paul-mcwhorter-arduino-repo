NoteSteps.readField = function (field, text = field.innerText) {
    field.tabIndex = 0;
    field.contentEditable = 'false';
    field.setAttribute('aria-readonly', 'true');
    field.textContent = text;
    if (field.matches("pre.copy-code")) return NoteSteps.formatCode(field);
    if (!field.matches('p') || !text) return;
    // Build anchors without interpreting pasted markup as HTML.
    field.replaceChildren();
    let offset = 0;
    for (const match of text.matchAll(/\b(?:https?:\/\/|www\.)[^\s<>"']+/gi)) {
        let label = match[0].replace(/[.,!?;:]+$/, '');
        while (label.endsWith(')') && label.split(')').length > label.split('(').length) label = label.slice(0,-1);
        const link = document.createElement('a');
        try { link.href = new URL(/^www\./i.test(label) ? 'https://' + label : label).href; }
        catch { continue; }
        link.textContent = label;
        link.target = '_blank';
        link.rel = 'noopener noreferrer';
        field.append(text.slice(offset, match.index), link);
        offset = match.index + label.length;
    }
    field.append(text.slice(offset));
};

NoteSteps.editField = function (field) {
    if (field.isContentEditable || field.closest('.is-locked')) return;
    field.textContent = field.textContent;
    field.contentEditable = 'plaintext-only';
    field.setAttribute('aria-readonly', 'false');
    field.focus();
    const selection = window.getSelection();
    selection.selectAllChildren(field);
    selection.collapseToEnd();
};
