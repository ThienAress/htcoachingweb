import * as SecureStore from "expo-secure-store";

const key = "htcoaching.v1.refresh";
const options = { keychainAccessible: SecureStore.AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY };

export const tokenStore = {
  read: () => SecureStore.getItemAsync(key, options),
  save: (value: string) => SecureStore.setItemAsync(key, value, options),
  clear: () => SecureStore.deleteItemAsync(key, options),
};

export type TokenStore = typeof tokenStore;
