import { doc, getDoc, updateDoc } from "firebase/firestore";
import { create } from "zustand";
// Ensure these imports are correct, especially signInWithCustomToken and signInAnonymously
import { auth, db } from "./firebase";
import { onAuthStateChanged, signOut, signInWithCustomToken, signInAnonymously } from "firebase/auth";

export const useUserStore = create((set, get) => ({
    currentUser: null,
    isLoading: true,

    fetchUserInfo: async (uid) => {
        set({ isLoading: true }); // Always set loading to true when fetching
        if (!uid) {
            // If no UID, user is not authenticated or not found in Firebase Auth
            set({ currentUser: null, isLoading: false });
            return;
        }

        try {
            const docRef = doc(db, "users", uid);
            const docSnap = await getDoc(docRef);

            if (docSnap.exists()) {
                const userData = docSnap.data();
                // Ensure emailVerified status is up-to-date from auth.currentUser
                set({ currentUser: { ...userData, emailVerified: auth.currentUser?.emailVerified || false }, isLoading: false });
            } else {
                // User document not found in Firestore. This might happen immediately after a new registration
                // before the user doc is written, or if a user signs in but no corresponding profile exists.
                // We do NOT sign out here; App.jsx will redirect based on `currentUser === null`.
                set({ currentUser: null, isLoading: false });
                console.warn("User document not found in Firestore for UID:", uid, ". Allowing Login.jsx to handle state.");
            }
        } catch (err) {
            console.error("Error fetching user info from Firestore:", err);
            // On a genuine fetch error (e.g., network, permissions), sign out to prevent broken state
            try {
                await signOut(auth);
            } catch (signOutError) {
                console.error("Error during signOut after fetch error:", signOutError);
            }
            set({ currentUser: null, isLoading: false });
        }
    },

    refreshCurrentUser: async () => {
        const currentUser = get().currentUser;
        if (currentUser?.id) {
            await get().fetchUserInfo(currentUser.id);
        }
    },

    updateUserInfo: async (data) => {
        const { currentUser } = get();
        if (!currentUser?.id) return;

        try {
            const userRef = doc(db, "users", currentUser.id);
            await updateDoc(userRef, data);

            set((state) => ({
                currentUser: {
                    ...state.currentUser,
                    ...data,
                },
            }));
        } catch (err) {
            console.error("Error updating user:", err);
        }
    },
}));

let unsubscribeFromAuth = null; // Declare once outside the function

export const initializeAuthListener = () => {
    // Unsubscribe from any previous listener to prevent duplicates
    if (unsubscribeFromAuth) {
        unsubscribeFromAuth();
    }

    unsubscribeFromAuth = onAuthStateChanged(auth, async (user) => {
        const { fetchUserInfo } = useUserStore.getState();

        if (user) {
            // User is logged in via Firebase Authentication
            try {
                await user.reload(); // Reload to get the most current verification status
                if (user.emailVerified) {
                    fetchUserInfo(user.uid); // If email is verified, fetch their Firestore data
                } else {
                    // User is logged in but NOT verified.
                    // Clear user data in store to force App.jsx to show login/verification prompt.
                    fetchUserInfo(null);
                    console.warn("User is logged in but email is not verified. UI should prompt for verification.");
                }
            } catch (error) {
                console.error("Error in onAuthStateChanged (user reload/fetch):", error);
                // If there's an error reloading user or fetching info, sign out to clear state
                try {
                    await signOut(auth);
                } catch (signOutErr) {
                    console.error("Error during signOut in auth listener error handling:", signOutErr);
                }
                fetchUserInfo(null); // Clear user state
            }
        } else {
            // No user logged in (initial app load or after explicit signOut)
            // Attempt to sign in with custom token (for Canvas) or anonymously
            const initialAuthToken = typeof __initial_auth_token !== 'undefined' ? __initial_auth_token : null;
            try {
                if (initialAuthToken) {
                    await signInWithCustomToken(auth, initialAuthToken);
                    // The onAuthStateChanged listener will fire again with the new user object
                } else {
                    // Fallback to anonymous sign-in if no custom token is available
                    await signInAnonymously(auth);
                    // The onAuthStateChanged listener will fire again with the new user object
                }
            } catch (error) {
                console.error("Firebase initial sign-in attempt failed:", error);
                // If initial sign-in fails, ensure loading is off and user is null
                fetchUserInfo(null); // This sets isLoading to false and currentUser to null
            }
        }
    });
};
