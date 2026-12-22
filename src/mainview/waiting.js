import { safely } from "./toast.js";

const waitDialog = document.getElementById("waitDialog");

// While a Windows dialog is open, EvoKey waits for it and can't do anything else.
// Covering the page stops clicks from piling up until it's closed.
export async function whileDialogOpen(request, fallback) {
  waitDialog.showModal();
  try {
    return await safely(request, fallback);
  } finally {
    waitDialog.close();
  }
}

// Stopped when it's pressed, because the browser only lets a page stop
// a dialog from closing once in a row.
document.addEventListener(
  "keydown",
  (e) => {
    if (waitDialog.open && e.key === "Escape") e.preventDefault();
  },
  true,
);
waitDialog.addEventListener("cancel", (e) => e.preventDefault());
