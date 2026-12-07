import { createContext } from "react";

interface Card {
  id: string;
  number: string;
  name: string;
  credit: number;
  status: string;
  giftTo?: string | null;
  claimCode?: string | null;
}
interface User {
  id: string;
  marketingConsent: boolean;
  firstName: string;
  lastName: string;
  email: string;
  phone: string;
  address: string;
  city: string;
  zipCode: string;
  country: string;
  discount: number;
  role: "USER" | "ADMIN";
  cards: Card[];
  companyName: string;
  companyICO: string;
  companyDIC: string;
  companyAddress: string;
  companyZipCode: string;
  companyCity: string;
}

interface AuthContextType {
  user: User | null;
  loading: boolean;
  setUser: (user: User | null) => void;
  logout: () => Promise<void>;
  checkAuth: () => Promise<void>;
  refreshCards: () => Promise<void>;
}

export const AuthContext = createContext<AuthContextType | undefined>(
  undefined,
);
export type { User, AuthContextType };
