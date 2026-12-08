const form = document.getElementById('settings');

chrome.storage.sync.get(AUTOSKIP_DEFAULTS).then((stored) => {
  for (const [key, value] of Object.entries(stored)) {
    if (form.elements[key]) form.elements[key].checked = value;
  }
});

form.addEventListener('change', (event) => {
  chrome.storage.sync.set({ [event.target.name]: event.target.checked });
});

chrome.storage.local.get({ skipped: 0 }).then(({ skipped }) => {
  document.getElementById('count').textContent = skipped;
});
