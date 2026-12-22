import { previewBackend } from "./preview.js";

// The requests the main process answers. Filled in by connect().
export let backend;

export async function connect(onStateChanged) {
  if (location.protocol === "views:") await connectToApp(onStateChanged);
  else backend = previewBackend(onStateChanged);
  return backend.getState();
}

async function connectToApp(onStateChanged) {
  const { Electroview } = await import("electrobun/view");
  const rpc = Electroview.defineRPC({
    // Long enough for someone to take their time in a Save or Open dialog.
    maxRequestTime: 60 * 60 * 1000,
    handlers: { requests: {}, messages: { stateChanged: onStateChanged } },
  });
  new Electroview({ rpc });
  // Can't be returned from here: await would mistake it for a promise.
  backend = rpc.request;
}
