const toast = document.getElementById("toast");
const toastText = document.getElementById("toastText");
const toastButton = document.getElementById("toastButton");
let hideTimer;

// A short message at the bottom. It can have one button, such as Undo.
export function showToast(text, { isError = false, action } = {}) {
  clearTimeout(hideTimer);
  toastText.textContent = text;
  toast.classList.toggle("error", isError);
  toastButton.hidden = !action;
  if (action) toastButton.textContent = action.label;
  toastButton.onclick = () => {
    toast.hidden = true;
    action.run();
  };
  toast.hidden = false;
  hideTimer = setTimeout(() => (toast.hidden = true), isError ? 9000 : 6000);
}

const failedText = "Something went wrong. Try again.";

// A request that fails shows a message instead of doing nothing. Without a fallback,
// it returns the error like the main process does, for the caller to show.
export async function safely(request, fallback) {
  try {
    return await request();
  } catch (error) {
    console.error(error);
    if (fallback === undefined) return { error: failedText };
    showToast(failedText, { isError: true });
    return fallback;
  }
}

export function showResult({ message, error }, action) {
  if (error) showToast(error, { isError: true });
  else if (message) showToast(message, { action });
}
