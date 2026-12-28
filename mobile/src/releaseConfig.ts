// EXPO_PUBLIC values are public build-time configuration. Never put keys or invitations here.
export type RegistrationMode = "open" | "invite" | "closed";
export const productionRelease = process.env.EXPO_PUBLIC_RELEASE_CHANNEL === "production";
export const registrationMode:RegistrationMode = productionRelease
  ? (process.env.EXPO_PUBLIC_REGISTRATION_MODE === "open" ? "open" :
      process.env.EXPO_PUBLIC_REGISTRATION_MODE === "closed" ? "closed" : "invite") : "open";
export const passwordRecoveryEnabled = !productionRelease || process.env.EXPO_PUBLIC_PASSWORD_RECOVERY_ENABLED === "true";

/** A browser in development calls its own origin; metro.config.js forwards the API. */
export function devWebOrigin():string|undefined {
  return !productionRelease&&typeof document!=="undefined"?window.location.origin:undefined;
}

export function normalizeApiBase(value:string|undefined,production:boolean):string|null {
  if (!value?.trim()) return production ? null : "http://localhost:8080/api/v1";
  try {
    const url=new URL(value.trim()), host=url.hostname.toLowerCase();
    if(!["http:","https:"].includes(url.protocol)||url.username||url.password||url.search||url.hash)return null;
    if(production&&(url.protocol!=="https:"||host==="localhost"||host.endsWith(".localhost")||host==="127.0.0.1"||host==="[::1]"||host==="0.0.0.0"||host.endsWith(".invalid")||host.endsWith(".example")||host.endsWith(".test")||/(^|\.)example\.(com|org|net)$/.test(host)))return null;
    const path=url.pathname.replace(/\/+$/,"");
    if(path!==""&&path!=="/api/v1")return null;
    return url.origin+"/api/v1";
  } catch {return null;}
}
