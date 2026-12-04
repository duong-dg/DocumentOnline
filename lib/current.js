import { cookies } from "next/headers";
import { cookieName, sessionUser } from "./auth.mjs";
import { query } from "./db.mjs";

export async function viewer() {
  return sessionUser((await cookies()).get(cookieName())?.value);
}

export const rows = async (...args) => (await query(...args)).rows;
export const canUpload = user => user.role === "admin" || user.role === "uploader";
