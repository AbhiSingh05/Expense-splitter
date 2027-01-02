export interface CloudConfig { apiKey: string; authDomain: string; projectId: string; appId: string }

/**
 * Web app settings from the Firebase console. They only name the project and are public by design:
 * access is controlled by firestore.rules. Set it to null to hide sign-in.
 */
const PROJECT: CloudConfig | null = {
  apiKey: "AIzaSyAMuFJGPh5ayU3WwZ7EMC6Im-ch67V6eDo",
  authDomain: "hisaab-59b93.firebaseapp.com",
  projectId: "hisaab-59b93",
  appId: "1:1053787586828:web:d0d9a705960a82e8c5c929",
};

/** "npm run dev:cloud" talks to the local Firebase emulators instead of a real project. */
export const EMULATOR = import.meta.env.VITE_EMULATOR === "1";
export const CONFIG: CloudConfig | null = EMULATOR
  ? { apiKey: "demo", authDomain: "localhost", projectId: "demo-hisaab", appId: "demo" } : PROJECT;

/**
 * Site key of a score-based reCAPTCHA Enterprise key, also public by design. Firebase asks for it before
 * it lets a web page use the AI that reads bills. While it is empty, bill scanning stays hidden.
 */
export const RECAPTCHA_KEY: string = "6Le5mVYuAAAAANxHh2OdBzjsqd7l0WK9AqpVL2zh";
export const CAN_SCAN = EMULATOR || (!!CONFIG && !!RECAPTCHA_KEY);
