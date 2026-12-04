export type DeviceKind = "microphone" | "camera" | "location";
export type DevicePrefs = Record<DeviceKind, boolean>;

const KEY = "paceup_device_access";
const EVENT = "paceup:device-access";
const DEFAULTS: DevicePrefs = { microphone: true, camera: true, location: true };

export const DEVICE_LABELS: Record<DeviceKind, string> = {
  microphone: "Microphone",
  camera: "Camera",
  location: "Location",
};

export function getDevicePrefs(): DevicePrefs {
  if (typeof window === "undefined") return DEFAULTS;
  try {
    const raw = window.localStorage.getItem(KEY);
    if (!raw) return DEFAULTS;
    const parsed = JSON.parse(raw) as Partial<DevicePrefs>;
    return {
      microphone: parsed.microphone !== false,
      camera: parsed.camera !== false,
      location: parsed.location !== false,
    };
  } catch {
    return DEFAULTS;
  }
}

export function isDeviceAllowed(kind: DeviceKind): boolean {
  return getDevicePrefs()[kind];
}

export function setDevicePref(kind: DeviceKind, enabled: boolean): void {
  const next = { ...getDevicePrefs(), [kind]: enabled };
  try {
    window.localStorage.setItem(KEY, JSON.stringify(next));
  } catch {
    /* storage may be blocked */
  }
  window.dispatchEvent(new CustomEvent<DevicePrefs>(EVENT, { detail: next }));
}

export function subscribeDevicePrefs(listener: (prefs: DevicePrefs) => void): () => void {
  function onCustom(event: Event) {
    listener((event as CustomEvent<DevicePrefs>).detail ?? getDevicePrefs());
  }
  function onStorage(event: StorageEvent) {
    if (event.key === KEY) listener(getDevicePrefs());
  }
  window.addEventListener(EVENT, onCustom);
  window.addEventListener("storage", onStorage);
  return () => {
    window.removeEventListener(EVENT, onCustom);
    window.removeEventListener("storage", onStorage);
  };
}