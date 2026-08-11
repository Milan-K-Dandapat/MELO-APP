import { doc, getDoc } from "firebase/firestore";
import { create } from "zustand";
import { db } from "./firebase";
import { useUserStore } from "./userStore";

export const useChatStore = create((set) => ({
    chatId:null,
    user:null,
    isCurrentUserBlocked:false,
    isReceiverBlocked:false,

    changeChat: (chatId, user) => {
        const currentUser = useUserStore.getState().currentUser;
        console.log("Changing to chatId:",chatId,"with user:",user);

        // NEW LOGIC: If it's a self-chat, bypass all blocking checks
        if (user && user.isSelfChat) { // Check user exists and has isSelfChat flag
            return set({
                chatId,
                user, // Pass the user object as is (will contain isSelfChat: true)
                isCurrentUserBlocked: false, // Self-chat cannot be blocked
                isReceiverBlocked: false,    // Self-chat cannot be blocked
            });
        }

        // Original blocking logic for regular chats
        // Check if current user is blocked by the selected user
        if (user && user.blocked && user.blocked.includes(currentUser.id)) { // Added null/undefined checks for user and user.blocked
            return set({
                chatId,
                user: null, // Clear user data if current user is blocked
                isCurrentUserBlocked: true,
                isReceiverBlocked: false,
            });
        } 
        
        // Check if the selected user is blocked by the current user
        else if (currentUser && currentUser.blocked && currentUser.blocked.includes(user.id)) { // Added null/undefined checks
            return set({
                chatId,
                user: user,
                isCurrentUserBlocked: false,
                isReceiverBlocked: true,
            });
        } 
        // If neither is blocked, set the chat normally
        else {
            return set({
                chatId,
                user,
                isCurrentUserBlocked: false,
                isReceiverBlocked: false,
            });
        } 
    },

    resetChat: () => {
        set({
            chatId: null,
            user: null,
            isCurrentUserBlocked: false,
            isReceiverBlocked: false,
        });
    },

    changeBlock: () => {
        set((state) => ({...state, isReceiverBlocked: !state.isReceiverBlocked}));
    },
}));