export const tutorialLink = document.querySelector('#tutorialLink')
export function changeTutorialLink({e}){
    const step = e.target.closest('[data-video][data-timestamp]');
    if (!step) return;
    const url = new URL(step.dataset.video, document.baseURI);
    if (!['http:', 'https:'].includes(url.protocol)) return;
    tutorialLink.dataset.timestamp = step.dataset.timestamp;
    url.searchParams.set('t', step.dataset.timestamp + 's');
    tutorialLink.href = url.href;
}
