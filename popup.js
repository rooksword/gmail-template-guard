const input = document.getElementById("chars");
const status = document.getElementById("status");

chrome.storage.sync.get({ blockedChars: "[]" }, settings => {
  input.value = settings.blockedChars;
});

document.getElementById("save").addEventListener("click", () => {
  const blockedChars = input.value;
  chrome.storage.sync.set({ blockedChars }, () => {
    status.textContent = "Settings saved.";
  });
});