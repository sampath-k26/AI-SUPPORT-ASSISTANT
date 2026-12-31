export type ChatStreamEvent =
  | { type: "status"; message: string }
  | { type: "text"; text: string };

type TextBlock = { type?: string; text?: string };

export class ChatTextBuffer {
  private node = "";
  private text = "";

  consume(node: string, content: string | TextBlock[]) {
    if (node !== "answer" && node !== "respond") return;
    if (node !== this.node) {
      this.node = node;
      this.text = "";
    }
    const token = typeof content === "string" ? content
      : content.filter(block => block.type === "text").map(block => block.text ?? "").join("");
    if (!token) return;
    this.text += token;
    return this.text;
  }
}
