const copy = document.querySelector('#copy');
copy.addEventListener('click', async () => {
 const commands = document.querySelector('#commands').textContent;
 const status = document.querySelector('#copy-status');
 try { await navigator.clipboard.writeText(commands); status.textContent = 'Commands copied.'; }
 catch { const range = document.createRange(); range.selectNodeContents(document.querySelector('#commands')); const selection = window.getSelection(); selection.removeAllRanges(); selection.addRange(range); status.textContent = 'Commands selected. Copy them using your device’s copy action.'; }
});
