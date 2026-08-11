import { initializeApp } from "firebase/app";
import { getAuth } from "firebase/auth";
import { getFirestore } from "firebase/firestore";
import { getStorage } from "firebase/storage";

const firebaseConfig = {
  apiKey: import.meta.env.VITE_API_KEY,
  authDomain: "reactchat-e7841.firebaseapp.com",
  projectId: "reactchat-e7841",
  storageBucket: "reactchat-e7841.appspot.com",
  messagingSenderId: "35355405407",
  appId: "1:35355405407:web:546ef4e6a767869f937fea",
};


export const app = initializeApp(firebaseConfig);


export const auth = getAuth(app);
export const db = getFirestore(app);
export const storage = getStorage(app);