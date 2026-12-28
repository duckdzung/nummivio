/** A browser has no keystore. The session lives in this tab only: it survives a
 * reload and ends with the tab. Tabs never share a refresh token, which the
 * server rotates on every use. */
export async function getItemAsync(key:string){return window.sessionStorage.getItem(key);}
export async function setItemAsync(key:string,value:string){window.sessionStorage.setItem(key,value);}
export async function deleteItemAsync(key:string){window.sessionStorage.removeItem(key);}
