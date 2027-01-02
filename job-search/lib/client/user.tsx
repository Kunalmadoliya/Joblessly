"use client";

import { createContext, use } from "react";

export type AppUser = { name: string; email: string };
/** Who is signed in, as the server already knew when it drew the page. */
export const UserContext = createContext<AppUser>({ name: "", email: "" });
export const useUser = () => use(UserContext);
