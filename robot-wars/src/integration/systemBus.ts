export class SystemEventDispatchError extends AggregateError {
  readonly eventName: PropertyKey;

  constructor(
    eventName: PropertyKey,
    errors: readonly unknown[]
  ) {
    super(errors, `One or more listeners failed for event "${String(eventName)}".`);
    this.name = "SystemEventDispatchError";
    this.eventName = eventName;
  }
}

export class SystemBus<Events extends object> {
  private readonly listeners = new Map<
    keyof Events,
    Set<(payload: unknown) => void>
  >();

  subscribe<EventName extends keyof Events>(
    eventName: EventName,
    listener: (payload: Events[EventName]) => void
  ): () => void {
    let eventListeners = this.listeners.get(eventName);
    if (!eventListeners) {
      eventListeners = new Set();
      this.listeners.set(eventName, eventListeners);
    }

    const handler = (payload: unknown) =>
      listener(payload as Events[EventName]);
    eventListeners.add(handler);

    return () => {
      eventListeners?.delete(handler);
      if (eventListeners?.size === 0) {
        this.listeners.delete(eventName);
      }
    };
  }

  publish<EventName extends keyof Events>(
    eventName: EventName,
    payload: Events[EventName]
  ): void {
    const eventListeners = this.listeners.get(eventName);
    if (!eventListeners) {
      return;
    }

    const errors: unknown[] = [];
    for (const listener of [...eventListeners]) {
      try {
        listener(payload);
      } catch (error) {
        errors.push(error);
      }
    }

    if (errors.length > 0) {
      throw new SystemEventDispatchError(eventName, errors);
    }
  }
}
