import fs from "node:fs";
const raw=process.env.EXPO_PUBLIC_API_URL?.trim();
if(process.env.EXPO_PUBLIC_RELEASE_CHANNEL!=="production")throw Error("Set EXPO_PUBLIC_RELEASE_CHANNEL=production");
if(!raw)throw Error("Configure EXPO_PUBLIC_API_URL");
const url=new URL(raw);
if(url.protocol!=="https:"||url.username||url.password||url.search||url.hash||!["","/","/api/v1","/api/v1/"].includes(url.pathname)||["localhost","127.0.0.1","[::1]","0.0.0.0","example.com","example.org","example.net"].includes(url.hostname)||/\.(localhost|invalid|example|test)$/.test(url.hostname)||/(^|\.)example\.(com|org|net)$/.test(url.hostname))throw Error("Production API must use a real HTTPS origin (optional /api/v1)");
const mode=process.env.EXPO_PUBLIC_REGISTRATION_MODE||"invite";
if(!["invite","open","closed"].includes(mode))throw Error("Invalid registration mode");
const reset=process.env.EXPO_PUBLIC_PASSWORD_RECOVERY_ENABLED||"false";
if(!["true","false"].includes(reset))throw Error("Invalid recovery flag");
const config=JSON.parse(fs.readFileSync("app.json","utf8"));
const android=process.env.NUMMIVIO_ANDROID_VERSION_CODE;
const ios=process.env.NUMMIVIO_IOS_BUILD_NUMBER;
if(android!==undefined){
 const n=Number(android);if(!Number.isSafeInteger(n)||n<config.expo.android.versionCode||n>2100000000)throw Error("Android versionCode must not go backwards");
 config.expo.android.versionCode=n;
}
if(ios!==undefined){
 const n=Number(ios);if(!Number.isSafeInteger(n)||n<Number(config.expo.ios.buildNumber)||n>999999999)throw Error("iOS buildNumber must not go backwards");
 config.expo.ios.buildNumber=String(n);
}
fs.writeFileSync("app.json",JSON.stringify(config,null,2)+"\n");
console.log("Production API and version configuration valid. No secrets printed.");
