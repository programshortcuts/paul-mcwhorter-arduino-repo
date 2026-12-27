// js/ui/sidebar-edit-mode.js
let editMode = false;
export function toggleEditMode() {
    editMode = !editMode;
}

export function isEditMode() {
    return editMode;
}

export function exitEditMode() {
    editMode = false;
}

// ======================
// EDIT MODE BUTTON
// ======================

export function initEditButton(renderSidebar) {
    const editBtn = document.querySelector("#editSideBarBtn");
    editBtn.addEventListener("click", (e) => {
        e.stopPropagation();
        toggleEditMode();
        renderSidebar();
    });
}

// ======================
// EXIT ON OUTSIDE CLICK OR FOCUS
// ======================
export function initOutsideExit(renderSidebar) {
    function handleOutside(event) {
        if (!isEditMode() || event.target.closest(".side-bar, #sideBarBtn")) return;
        exitEditMode();
        renderSidebar();
    }

    document.addEventListener("focusin", handleOutside);
    document.addEventListener("click", handleOutside);
}

// ======================
// EXIT ON KEY PRESS
// ======================
export function initKeyExit({renderSidebar,exitEditMode}) {
    document.addEventListener("keydown", (e) => {
        if (!isEditMode() || e.defaultPrevented || e.isComposing) return;
        if (e.key === "Enter" && e.metaKey && !e.shiftKey && !e.ctrlKey && !e.altKey &&
            e.target.matches("#sideBarList a")) {
            e.preventDefault();
            const id = e.target.dataset.pageId;
            exitEditMode();
            renderSidebar();
            const link = [...document.querySelectorAll("#sideBarList a")].find(item => item.dataset.pageId === id);
            link?.focus({ preventScroll: true });
            return;
        }
        if (e.key === "Escape" && !document.querySelector("#delete-page").open) {
            if (e.target.closest("#sideBarList")) document.querySelector("#editSideBarBtn").focus();
            exitEditMode();
            renderSidebar();
        }
    });
}

// Edit in the link's place so the input is never nested inside an interactive anchor.
export function editPageName(link, save, parent = null) {
    const input = document.createElement("input");
    input.className = "rename-page";
    const topLevel = link.parentElement.parentElement.id === "sideBarList";
    input.setAttribute("aria-label", !parent ? "Page name" : topLevel ? "New page name" : "New subpage name");
    input.value = parent ? "" : link.textContent;
    const row = link.parentElement;
    const list = row.parentElement;
    link.replaceWith(input);

    function cancel() {
        if (parent) {
            row.remove();
            if (!topLevel && !list.children.length) list.remove();
        } else {
            input.replaceWith(link);
        }
    }
    // The iOS keyboard checkmark can dismiss the field without sending Enter.
    function onBlur() {
        const title = input.value.trim();
        if (parent && title && matchMedia("(any-pointer: coarse)").matches) {
            save(title);
        } else {
            cancel();
        }
    }
    if (parent) input.enterKeyHint = "done";
    input.addEventListener("blur", onBlur, { once: true });
    input.addEventListener("keydown", event => {
        event.stopPropagation();
        if (event.isComposing || !["Enter", "Escape"].includes(event.key)) return;
        event.preventDefault();
        if (event.repeat) return;
        const title = input.value.trim();
        input.removeEventListener("blur", onBlur);
        if (event.key === "Enter" && title && title !== link.textContent) save(title);
        else {
            cancel();
            (parent || link).focus();
        }
    });
    input.focus();
    input.select();
}
