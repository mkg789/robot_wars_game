export interface SystemContext {
  readonly applicationName: string;
}

export interface SystemModule<Context extends SystemContext = SystemContext> {
  readonly id: string;
  initialize(context: Context): void | Promise<void>;
  dispose(): void | Promise<void>;
}
