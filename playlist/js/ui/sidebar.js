// js/ui/sidebar.js
// LOAD DEFAULT PAGE WITH THIS INDEX *********************************************
let default_sidebar_index = 0
import { cycleSidebar, rememberSidebarPage } from "../nav/side-bar-nav.js";
import { refreshSteps } from "../nav/main-landing-nav.js";
import { mainLandingPage } from "../nav/keyboard-nav.js";
import { loadPages, savePages } from "../data/page-storage.js";
import { staticLesson } from "../templates/static-lesson.js";
import { changeTutorialLink } from "./change-tutorial-link.js";
import { lessonTemplate } from "../templates/lesson-template.js";
import {
    isEditMode,
    exitEditMode
} from "./sidebar-edit-mode.js";
import {
    initEditButton,
    editPageName,
    initOutsideExit,
    initKeyExit
} from "./sidebar-edit-mode.js";
import { initialLesson, beginLesson, lessonReady, focusLesson } from "../nav/lesson-focus.js";
import { initSidebarReorder } from "./sidebar-reorder.js";
let pages = loadPages();
let resetReorder;
const collapsed = new Set();

export function initSidebar() {
    resetReorder = initSidebarReorder(movePages, confirmPageDelete);
    renderSidebar();
    initSidebarClickHandler();
    initSidebarToggle();
    initCreatePageButton();
    initPageHistory();
    initEditButton(renderSidebar);
    initOutsideExit(renderSidebar);
    initKeyExit({ renderSidebar, exitEditMode });
}

function initSidebarToggle() {
    const sidebar = document.querySelector(".side-bar");
    const button = document.querySelector("#sideBarBtn");
    const panel = document.querySelector("#playlist-panel");

    const nav = document.querySelector("#playlistNav");

    const drawerStyles = document.querySelector("#drawerStyles");
    const narrow = matchMedia(drawerStyles.media);
    const touch = matchMedia("(pointer: coarse) and (hover: none)");
    const background = document.querySelectorAll(".page-header, #playlistNav, .main-landing-page");
    let desktopHidden = panel.hidden;

    // The keyboard and pinch zoom can shrink or pan the visible part of the page.
    const viewport = window.visualViewport;
    function positionSidebar() {
        if (!viewport || !touch.matches) return;
        if (!panel.hidden) {
            sidebar.style.setProperty("--visible-top", viewport.offsetTop + "px");
            sidebar.style.setProperty("--visible-height", viewport.height + "px");
            return;
        }
        button.style.setProperty("--visible-bottom", (viewport.offsetTop + viewport.height) + "px");
        button.style.setProperty("--visible-left", viewport.offsetLeft + "px");
    }
    viewport?.addEventListener("resize", positionSidebar);
    viewport?.addEventListener("scroll", positionSidebar);

    function setHidden(hidden, trigger) {
        panel.hidden = hidden;
        positionSidebar();
        const inline = narrow.matches && !touch.matches && !hidden && trigger === nav;
        // The title opens the same in-flow sidebar as a wide desktop window.
        drawerStyles.media = inline ? "not all" : narrow.media;
        const overlay = narrow.matches && !hidden && !inline;
        for (const element of background) element.inert = overlay;
        if (!narrow.matches) desktopHidden = hidden;
        button.setAttribute("aria-expanded", String(!panel.hidden));
        nav.setAttribute("aria-expanded", String(!panel.hidden));
        if (panel.hidden && isEditMode()) {
            exitEditMode();
            renderSidebar();
        }
    }

    function toggle(trigger) {
        setHidden(!panel.hidden, trigger);
        (nav.inert ? button : trigger).focus({ preventScroll: true });
    }

    function syncLayout() {
        if (narrow.matches && sidebar.contains(document.activeElement)) button.focus();
        setHidden(narrow.matches || desktopHidden);
    }
    mainLandingPage.addEventListener("beforelessonfocus", () => {
        if (mainLandingPage.inert) toggle(button);
    });
    narrow.addEventListener("change", syncLayout);
    touch.addEventListener("change", () => {
        if (narrow.matches) syncLayout();
    });
    syncLayout();

    sidebar.addEventListener("keydown", event => {
        if (narrow.matches && !panel.hidden && event.key === "Escape" &&
            !isEditMode() && !event.target.closest("dialog, input")) {
            event.preventDefault();
            toggle(button);
        }
    });
    panel.addEventListener("click", event => {
        if (mainLandingPage.inert && !isEditMode() && !isFingerTap(event) &&
            event.target.closest("a[data-page-id]")) {
            toggle(button);
        }
    });

    let swipe;
    let swiped = false;
    sidebar.addEventListener("pointerdown", event => {
        swiped = false;
        swipe = null;
        if (event.pointerType !== "touch" || !event.isPrimary || isEditMode() ||
            event.target.closest("input, textarea, select, dialog")) return;
        swipe = { id: event.pointerId, x: event.clientX, y: event.clientY };
    });
    sidebar.addEventListener("pointercancel", () => { swipe = null; });
    sidebar.addEventListener("pointerup", event => {
        if (event.pointerId !== swipe?.id) return;
        const dx = event.clientX - swipe.x;
        const dy = event.clientY - swipe.y;
        swipe = null;
        if (Math.abs(dx) < 28 || Math.abs(dx) < Math.abs(dy) * 1.5) return;
        swiped = true;
        if ((dx > 0) === panel.hidden) toggle(button);
    });
    // A swipe that starts on a link must not also load its lesson.
    sidebar.addEventListener("click", event => {
        if (!swiped || !event.detail) return;
        swiped = false;
        event.preventDefault();
        event.stopPropagation();
    }, true);
    sidebar.addEventListener("click", event => {
        if (event.defaultPrevented || event.metaKey || event.ctrlKey || event.altKey) return;
        const control = event.target.closest("a, button, input, select, textarea, dialog, [contenteditable]");
        if (control && control !== button) return;
        toggle(button);
    });
    nav.addEventListener("click", () => toggle(nav));
    nav.addEventListener("keydown", event => {
        if (event.defaultPrevented || event.isComposing || event.metaKey || event.ctrlKey ||
            event.altKey || event.shiftKey || !["Enter", " "].includes(event.key)) return;
        event.preventDefault();
        if (!event.repeat) toggle(nav);
    });
}

// ======================
// RENDER SIDEBAR
// ======================
function renderSidebar() {
    const sideBarList = document.querySelector("#sideBarList");
    document.querySelector("#editSideBarBtn").setAttribute("aria-pressed", isEditMode());
    resetReorder();
    sideBarList.classList.toggle("is-editing", isEditMode());
    sideBarList.innerHTML = "";
    // A flat store keeps existing page IDs and saved notes intact. Each parent
    // owns one list, regardless of where its children occur in storage.
    const lists = new Map();
    for (const page of pages) {
        if (page.parentId && !lists.has(page.parentId)) {
            lists.set(page.parentId, document.createElement("ul"));
        }
    }
    pages.forEach(page => {
        const li = document.createElement("li");
        const link = document.createElement("a");
        link.href = "#";
        link.textContent = page.title;
        link.dataset.pageId = page.id;
        li.append(link);
        // =========================
        // DELETE BUTTON (EDIT MODE ONLY)
        // =========================
        if (isEditMode()) {
            const deleteBtn = document.createElement("button");
            deleteBtn.textContent = "-";
            deleteBtn.classList.add("delete-page-btn");
            deleteBtn.setAttribute("aria-label", "Delete " + page.title);
            deleteBtn.addEventListener("click", () => confirmPageDelete([link], deleteBtn));
            li.append(deleteBtn);
        }
        const submenu = lists.get(page.id);
        if (submenu) {
            const toggle = document.createElement("button");
            toggle.type = "button";
            toggle.className = "submenu-toggle";
            toggle.setAttribute("aria-label", "Subpages of " + page.title);
            submenu.id = "subpages-" + page.id;
            toggle.setAttribute("aria-controls", submenu.id);
            function expand(open) {
                submenu.hidden = !open;
                toggle.textContent = open ? "▾" : "▸";
                toggle.setAttribute("aria-expanded", String(open));
                link.setAttribute("aria-expanded", String(open));
                if (open) collapsed.delete(page.id);
                else collapsed.add(page.id);
            }
            expand(!collapsed.has(page.id));
            toggle.addEventListener("click", () => {
                expand(submenu.hidden);
                link.focus({ preventScroll: true });
            });
            li.prepend(toggle);
            li.append(submenu);
        }
        (lists.get(page.parentId) || sideBarList).append(li);
    });
}
// ======================
function confirmPageDelete(links, origin) {
    const dialog = document.querySelector("#delete-page");
    // Collapsed lists stay in the DOM, so include every level of each selected branch.
    const removed = new Set();
    for (const link of links) {
        for (const item of link.parentElement.querySelectorAll("a[data-page-id]")) {
            removed.add(item.dataset.pageId);
        }
    }
    const descendants = removed.size - links.length;
    const selection = links.length === 1 ? `“${links[0].textContent}”` : `${links.length} selected pages`;
    const children = descendants ? ` and ${descendants} nested subpage${descendants === 1 ? "" : "s"}` : "";
    dialog.querySelector("p").textContent = `Delete ${selection}${children}?`;
    dialog.onsubmit = event => {
        event.preventDefault();
        dialog.close();
        if (event.submitter?.value !== "delete") {
            origin.focus();
            return;
        }
        const first = pages.find(page => page.id === links[0].dataset.pageId);
        const siblings = pages.filter(page => page.parentId === first.parentId);
        const start = siblings.indexOf(first);
        const fallback = siblings[start - 1] || siblings[start + links.length] ||
            pages.find(page => page.id === first.parentId);
        const next = pages.filter(page => !removed.has(page.id));
        changePages(next, Math.max(0, next.indexOf(fallback)));
    };
    dialog.showModal();
}

// ======================
// CLICK SIDEBAR LINKS
// ======================
function isFingerTap(event) {
    // Older touch browsers send a MouseEvent for the resulting click.
    return event.pointerType === "touch" ||
        (event.detail > 0 && matchMedia("(pointer: coarse) and (hover: none)").matches);
}

function initSidebarClickHandler() {
    const sideBarList = document.querySelector("#sideBarList");

    let sequence;
    let tappedLink;
    let savedOpen;
    sideBarList.addEventListener("keydown", event => {
        const link = event.target.closest("a[data-page-id]");
        if (!link || event.key !== "Enter" || !event.metaKey || event.ctrlKey ||
            event.altKey || event.shiftKey || event.isComposing || event.defaultPrevented) return;
        event.preventDefault();
        if (event.repeat) return;

        const top = link.closest("#sideBarList > li").querySelector(":scope > a");
        const parents = [...sideBarList.querySelectorAll("a[aria-expanded]")];
        const open = parents.filter(item => item.getAttribute("aria-expanded") === "true");
        if (open.length) {
            savedOpen = new Set(open.map(item => item.dataset.pageId));
            for (const id of savedOpen) collapsed.add(id);
        } else if (savedOpen) {
            for (const id of savedOpen) collapsed.delete(id);
            savedOpen = null;
        } else if (!isEditMode()) {
            return;
        }

        exitEditMode();
        renderSidebar();
        const target = [...sideBarList.querySelectorAll(":scope > li > a")]
            .find(item => item.dataset.pageId === top.dataset.pageId);
        target?.focus();
    });
    document.addEventListener("keydown", event => {
        tappedLink = null;
        const link = event.target.closest("#sideBarList a");
        if (!link || event.key !== "Enter" || event.metaKey || event.ctrlKey ||
            event.altKey || event.shiftKey || event.isComposing || event.defaultPrevented) {
            sequence = null;
            return;
        }
        event.preventDefault();
        if (!event.repeat) activateLink(link);
    });

    function activateLink(link) {
        const page = pages.find(item => item.id === link.dataset.pageId);
        if (!page) return;
        const count = sequence?.link === link ? sequence.count + 1 : 1;
        const toggle = link.parentElement.querySelector(":scope > .submenu-toggle");
        // Toggle on the first press, then keep the branch open for lesson focus.
        const wasCollapsed = toggle?.getAttribute("aria-expanded") === "false";
        if (toggle && (count === 1 || wasCollapsed)) {
            toggle.click();
        }
        sequence = { link, count };
        loadPage(page);
        if (count >= 2 && !wasCollapsed) {
            sequence = null;
            focusLesson(false);
        }
    }
    sideBarList.addEventListener("focusout", () => sequence = null);
    document.addEventListener("pointerdown", event => {
        sequence = null;
        if (event.target.closest("#sideBarList a") !== tappedLink) tappedLink = null;
    }, true);
    document.addEventListener("pointercancel", () => tappedLink = null);
    sideBarList.closest(".side-bar").addEventListener("focusin", event => {
        if (event.target !== tappedLink) tappedLink = null;
    });

    loadPage(initialLesson(pages, pages[default_sidebar_index]));
    sideBarList.addEventListener("click", (e) => {
        const link = e.target.closest("a");
        if (!link) return;
        e.preventDefault();

        // Touch browsers do not always focus a tapped link before the next tap.
        link.focus({ preventScroll: true });
        if (isFingerTap(e) && !isEditMode()) {
            // A parent may collapse on tap one. Tap two still enters its lesson.
            if (tappedLink === link) {
                tappedLink = null;
                focusLesson(false);
                return;
            }
            tappedLink = link;
        } else {
            tappedLink = null;
        }
        rememberSidebarPage(link.dataset.pageId);
        link.parentElement.querySelector(":scope > .submenu-toggle")?.click();
        const page = pages.find(item => item.id === link.dataset.pageId);
        if (page && page !== currentPage) loadPage(page);
    });
}
// ======================
// LOAD PAGE
// ======================
function updateLessonTitle() {
    const frame = mainLandingPage.querySelector(".note-steps");
    if (frame) {
        frame.title = currentPage.title;
        const doc = frame.contentDocument;
        const heading = doc?.querySelector(".lesson-page h2");
        if (heading) {
            heading.textContent = currentPage.title;
            doc.title = currentPage.title;
        }
        return;
    }
    let heading = mainLandingPage.querySelector("h2, h3");
    if (!heading || heading.closest(".note-step, .step")) {
        heading = document.createElement("h2");
        mainLandingPage.prepend(heading);
    }
    heading.textContent = currentPage.title;
}

function injectLesson(html) {
    mainLandingPage.innerHTML = html;
    updateLessonTitle();
    // Older saved pages used different names for steps and their text blocks.
    for (const step of mainLandingPage.querySelectorAll(".step, .note-step")) {
        step.classList.replace("step", "note-step");
        if (!step.hasAttribute("tabindex")) step.tabIndex = 0;
    }
    for (const text of mainLandingPage.querySelectorAll(".step-txt, .txt-step")) {
        text.classList.remove("step-txt", "txt-step");
        text.classList.add("note-text");
    }
    refreshSteps();
}

let currentPage;
let loadVersion = 0;
async function loadPage(page) {
    currentPage = page;
    rememberSidebarPage(page?.id);
    const version = ++loadVersion;
    mainLandingPage.replaceChildren();
    refreshSteps();
    beginLesson(page?.id);
    if (!page) {
        lessonReady({ id: null });
        return;
    }

    function openEditor(lesson) {
        const frame = lessonTemplate(currentPage);
        frame.lesson = lesson;
        frame.cycleSidebar = cycleSidebar;
        frame.addEventListener("load", () => {
            if (version !== loadVersion) return;
            // Focus inside the editor doesn't bubble to the playlist document.
            frame.contentWindow.addEventListener("focus", () => {
                if (!isEditMode()) return;
                exitEditMode();
                renderSidebar();
            }, true);
            const root = frame.contentDocument.querySelector(".lesson-page") || mainLandingPage;
            if (lesson) root.addEventListener("focusin", e => changeTutorialLink({ e }));
            lessonReady(page, root);
        }, { once: true });
        mainLandingPage.append(frame);
    }

    if (page.type === 'note-steps') return openEditor();

    if (!page.file) {
        // Earlier sidebar versions stored the lesson markup on the page itself.
        injectLesson(page.content || '');
        lessonReady(page);
        return;
    }

    try {
        const response = await fetch(page.file);
        if (!response.ok) throw new Error(response.statusText);
        const html = await response.text();
        if (version !== loadVersion) return;
        if (page.file.includes('static-sidebar-links/')) return openEditor(staticLesson(html));
        injectLesson(html);
    } catch (error) {
        if (version === loadVersion) mainLandingPage.textContent = 'Could not load this lesson.';
        console.error(error);
    }
    if (version === loadVersion) lessonReady(page);
}
// ======================
// CREATE PAGE
// ======================
function initCreatePageButton() {
    const createBtn = document.querySelector("#createSidePage");
    const list = document.querySelector("#sideBarList");
    function create(title, parentId, index = pages.length) {
        const newPage = {
            id: crypto.randomUUID(), title, parentId,
            type: 'note-steps', startWithStep: true
        };
        const next = [...pages];
        next.splice(index, 0, newPage);
        changePages(next, index);
    }

    const sidebar = list.closest(".side-bar");
    const button = sidebar.querySelector("#sideBarBtn");
    sidebar.addEventListener("keydown", event => {
        if (event.key !== "=" || event.shiftKey || event.metaKey || event.ctrlKey || event.altKey ||
            event.defaultPrevented || event.isComposing || event.target.closest("input, textarea, select, dialog, [contenteditable]")) return;
        event.preventDefault();
        event.stopPropagation();
        if (event.repeat) return;

        const id = event.target.closest("li")?.querySelector(":scope > a")?.dataset.pageId ?? currentPage?.id;
        if (button.getAttribute("aria-expanded") === "false") button.click();
        if (isEditMode()) {
            exitEditMode();
            renderSidebar();
        }
        const link = [...list.querySelectorAll("a")].find(item => item.dataset.pageId === id);
        const branch = link?.closest("#sideBarList > li");
        const draft = document.createElement("li");
        if (branch) branch.after(draft);
        else list.append(draft);
        const nextId = draft.nextElementSibling?.querySelector(":scope > a")?.dataset.pageId;
        const index = nextId ? pages.findIndex(page => page.id === nextId) : pages.length;
        const origin = link && !link.closest("[hidden]") ? link : button;
        editPageName(draft.appendChild(document.createElement("a")),
            title => create(title, undefined, index), origin);
    });

    list.addEventListener("keydown", event => {
        if (!event.shiftKey || event.defaultPrevented || event.metaKey || event.ctrlKey ||
            event.altKey || event.isComposing || !event.target.matches("a, .delete-page-btn")) return;
        const rename = event.key === "Enter";
        if (!rename && event.code !== "Equal" && event.key !== "+" && event.key !== "=") return;
        event.preventDefault();
        event.stopPropagation();
        if (event.repeat) return;

        const link = event.target.closest("li").querySelector(":scope > a");
        const id = link.dataset.pageId;
        if (rename) {
            const page = pages.find(item => item.id === id);
            editPageName(link, title => {
                const renamed = { ...page, title };
                const next = pages.map(item => item === page ? renamed : item);
                recordChange({ before: { pages, focus: page }, after: { pages: next, focus: renamed } });
            });
            return;
        }

        addChild(link);
    });

    function addChild(link, first = false) {
        const id = link.dataset.pageId;
        if (isEditMode()) {
            exitEditMode();
            renderSidebar();
            link = [...list.querySelectorAll("a")].find(item => item.dataset.pageId === id);
        }
        const row = link.parentElement;
        let submenu = row.querySelector(":scope > ul");
        if (!submenu) submenu = row.appendChild(document.createElement("ul"));
        if (submenu.hidden) row.querySelector(":scope > .submenu-toggle").click();
        const draft = document.createElement("li");
        if (first) submenu.prepend(draft);
        else submenu.append(draft);
        const child = draft.appendChild(document.createElement("a"));
        const index = first ? pages.findIndex(page => page.id === id) + 1 : pages.length;
        editPageName(child, title => create(title, id, index), link);
    }

    initSubpageHold(list, link => addChild(link, true));
    createBtn.addEventListener("click", () => {
        const title = prompt("Enter page title")?.trim();
        if (title) create(title);
    });
}

function initSubpageHold(list, addChild) {
    const plus = document.createElement("button");
    plus.type = "button";
    plus.className = "add-subpage";
    plus.textContent = "+";
    let hold, suppressTap = false;

    function cancelHold() {
        clearTimeout(hold?.timer);
        hold = null;
    }

    document.addEventListener("pointerdown", event => {
        cancelHold();
        suppressTap = false;
        if (event.target === plus) return;
        plus.remove();
        const link = event.target.closest("#sideBarList a[data-page-id]");
        if (!link || event.pointerType !== "touch" || !event.isPrimary || isEditMode()) return;
        hold = { id: event.pointerId, x: event.clientX, y: event.clientY };
        hold.timer = setTimeout(() => {
            if (!link.isConnected) return;
            suppressTap = true;
            plus.setAttribute("aria-label", "Add subpage to " + link.textContent);
            link.after(plus);
        }, 550);
    }, true);
    list.addEventListener("pointermove", event => {
        if (event.pointerId !== hold?.id) return;
        if (Math.hypot(event.clientX - hold.x, event.clientY - hold.y) > 10) {
            cancelHold();
            plus.remove();
        }
    });
    list.addEventListener("pointerup", cancelHold);
    list.addEventListener("pointercancel", () => {
        cancelHold();
        plus.remove();
    });
    list.addEventListener("contextmenu", event => {
        if (hold || suppressTap) event.preventDefault();
    });
    // Releasing the hold must neither open the lesson nor activate the new button.
    list.addEventListener("click", event => {
        if (!suppressTap || !event.detail) return;
        suppressTap = false;
        event.preventDefault();
        event.stopImmediatePropagation();
    }, true);
    plus.addEventListener("click", () => {
        const link = plus.previousElementSibling;
        plus.remove();
        addChild(link);
    });
}

const undo = [];
const redo = [];
const undoButton = document.querySelector("#undo-page");
const redoButton = document.querySelector("#redo-page");

function changePages(next, index) {
    const change = {
        before: { pages, page: currentPage },
        after: { pages: next, page: next[index] }
    };
    recordChange(change);
}

function movePages(start, count, destination, focusedId) {
    const focus = pages.find(page => page.id === focusedId);
    const siblings = pages.filter(page => page.parentId === focus.parentId);
    siblings.splice(destination, 0, ...siblings.splice(start, count));
    let index = 0;
    const next = pages.map(page => page.parentId === focus.parentId ? siblings[index++] : page);
    recordChange({ before: { pages, focus }, after: { pages: next, focus } });
}

function recordChange(change) {
    undo.push(change);
    redo.length = 0;
    showState(change.after);
}

function showState(state) {
    pages = state.pages;
    savePages(pages);
    const target = state.focus || state.page;
    for (let page = target; page?.parentId; page = pages.find(item => item.id === page.parentId)) {
        collapsed.delete(page.parentId);
    }
    renderSidebar();
    undoButton.hidden = !undo.length;
    redoButton.hidden = !redo.length;
    const link = [...document.querySelectorAll("#sideBarList a")].find(item => item.dataset.pageId === target?.id);
    (link || document.querySelector("#createSidePage")).focus();
    if (!state.focus && currentPage !== state.page) loadPage(state.page);
    if (state.focus && state.focus.id === currentPage?.id && state.focus !== currentPage) {
        // Rename the open editor without replacing its document or undo stack.
        currentPage = state.focus;
        updateLessonTitle();
    }
}

function initPageHistory() {
    function restore(backward) {
        const change = (backward ? undo : redo).pop();
        if (!change) return;
        (backward ? redo : undo).push(change);
        showState(backward ? change.before : change.after);
    }
    undoButton.addEventListener("click", () => restore(true));
    redoButton.addEventListener("click", () => restore(false));
    document.querySelector(".side-bar").addEventListener("keydown", event => {
        if (event.defaultPrevented || event.isComposing || event.altKey ||
            event.target.closest("dialog, input, textarea, [contenteditable]") ||
            !(event.metaKey || event.ctrlKey) || event.key.toLowerCase() !== "z") return;
        event.preventDefault();
        restore(!event.shiftKey);
    });
}
