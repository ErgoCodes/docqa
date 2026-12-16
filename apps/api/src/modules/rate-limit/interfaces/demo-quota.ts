export interface DemoQuota {
  consume: (key: string, limit: number) => Promise<boolean>;
}
