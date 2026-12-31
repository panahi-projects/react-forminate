import type { FormInternals } from "@/context/formStore";

type Identifier = string;

type Callback = () => void;

export class Observer {
  /**
   * What the actions of events need from the form. Here, because the observer is
   * what an app passes on when it replaces the contexts.
   * @internal
   */
  form?: FormInternals;
  private subscribers: Map<Identifier, Set<Callback>> = new Map();

  subscribe(fieldId: Identifier, callback: Callback): () => void {
    if (!this.subscribers.has(fieldId)) {
      this.subscribers.set(fieldId, new Set());
    }
    this.subscribers.get(fieldId)!.add(callback);
    return () => this.subscribers.get(fieldId)?.delete(callback);
  }

  notify(fieldId: Identifier): void {
    const subs = this.subscribers.get(fieldId);
    if (subs) {
      subs.forEach((cb) => cb());
    }
  }

  unsubscribeAll(fieldId: Identifier): void {
    this.subscribers.delete(fieldId);
  }

  clear(): void {
    this.subscribers.clear();
  }
}
