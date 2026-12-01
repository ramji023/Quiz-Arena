import { create } from "zustand";
interface AuthStore {
  isAuthenticate: boolean;
  token: string | null;
  userName: string | null;
  email: string | null;
  id: string | null;
  setIsAuthenticate: (isAuthenticate: boolean) => void;
  setToken: (
    token: string,
    id: string,
    userName: string,
    email?: string | null,
  ) => void;
}
// define zustand store to store user authentication data
export const useAuthStore = create<AuthStore>((set) => ({
  isAuthenticate: false, // authenticate state
  token: null, //store access token
  id: null, // store user id
  userName: null, // store user username
  email: null, // store user email (shown in the navbar)
  setIsAuthenticate: (isAuthenticate) => set({ isAuthenticate }), // function to set the authentication state
  setToken: (
    token,
    id,
    userName, // function to set the token, id, name and email
    email = null,
  ) => set({ token, userName, id, email }),
}));
