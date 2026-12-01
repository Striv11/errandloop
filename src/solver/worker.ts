import { handleSolve, type SolveRequest } from "./protocol";

self.addEventListener("message", (ev: MessageEvent<SolveRequest>) => {
  (self as unknown as Worker).postMessage(handleSolve(ev.data));
});
