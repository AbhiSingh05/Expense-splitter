export interface CloudConfig { apiKey: string; authDomain: string; projectId: string; appId: string }

/**
 * Web app settings from the Firebase console. They only name the project and are public by design:
 * access is controlled by firestore.rules. While this is null, sign-in stays hidden.
 */
const PROJECT: CloudConfig | null = null;

/** "npm run dev:cloud" talks to the local Firebase emulators instead of a real project. */
export const EMULATOR = import.meta.env.VITE_EMULATOR === "1";
export const CONFIG: CloudConfig | null = EMULATOR
  ? { apiKey: "demo", authDomain: "localhost", projectId: "demo-hisaab", appId: "demo" } : PROJECT;
