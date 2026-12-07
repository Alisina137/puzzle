import {isSharedLibraryAdmin} from "./request-policy";
export function canManageSharedLibrary(email:string|null|undefined){return isSharedLibraryAdmin(email,process.env.SHARED_LIBRARY_ADMIN_EMAIL);}
