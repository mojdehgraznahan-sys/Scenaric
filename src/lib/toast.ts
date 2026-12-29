// The app's one toast: a short message in the bottom-right corner, optionally with an action.
// Call toast("Saved.") or toast({ message, actionText, action }) from anywhere on the client;
// GlobalToast (components/global-toast.tsx, mounted in the app shell) shows it.

export interface ToastOpts {
  message: string;
  actionText?: string;
  /** What the action button does. open-canvas: go to Futures. */
  action?: "open-canvas";
  /** Milliseconds; defaults to 4000. */
  duration?: number;
}

type Listener = (opts: ToastOpts) => void;
let listener: Listener | null = null;

export function toast(opts: ToastOpts | string): void {
  listener?.(typeof opts === "string" ? { message: opts } : opts);
}

/** For GlobalToast only. Returns the unsubscribe function. */
export function onToast(l: Listener): () => void {
  listener = l;
  return () => {
    if (listener === l) listener = null;
  };
}
