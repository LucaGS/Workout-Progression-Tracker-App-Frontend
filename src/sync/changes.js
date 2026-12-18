// Tiny event hub between the local repositories, the sync engine and the screens.
const localListeners = new Set();
const remoteListeners = new Set();

// A repository wrote something the backend should get.
export const notifyLocalChange = () => localListeners.forEach((fn) => fn());
export const onLocalChange = (fn) => {
  localListeners.add(fn);
  return () => localListeners.delete(fn);
};

// A pull changed the local cache; screens reload what they show.
export const notifyRemoteChange = () => remoteListeners.forEach((fn) => fn());
export const onRemoteChange = (fn) => {
  remoteListeners.add(fn);
  return () => remoteListeners.delete(fn);
};
