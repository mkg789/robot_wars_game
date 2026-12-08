import crypto from "node:crypto";
export class ComponentEventBus {
    listeners = new Set();
    emit(input) {
        const event = {
            ...input,
            eventId: crypto.randomUUID(),
            timestamp: new Date().toISOString(),
        };
        for (const listener of this.listeners) {
            listener(event);
        }
        return event;
    }
    subscribe(listener) {
        this.listeners.add(listener);
        return () => {
            this.listeners.delete(listener);
        };
    }
}
//# sourceMappingURL=eventBus.js.map