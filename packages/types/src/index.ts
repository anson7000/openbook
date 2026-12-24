export type StartRequest = {
  runId: string;
  input: unknown;
};

export type ChatEvent =
  | { runId: string; type: "chunk"; chunk: unknown }
  | { runId: string; type: "error"; message: string }
  | { runId: string; type: "done" };
