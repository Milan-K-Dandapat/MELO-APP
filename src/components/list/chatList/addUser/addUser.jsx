    import React, { useState, useEffect } from 'react';
    import "./addUser.css";
    import { db } from '../../../../lib/firebase';
    import {
        arrayUnion,
        collection,
        doc,
        getDoc,
        getDocs,
        serverTimestamp,
        setDoc,
        updateDoc,
    } from 'firebase/firestore';
    import { useUserStore } from "../../../../lib/userStore";
    import { toast } from 'react-toastify'; // Import toast

    const AddUser = ({ onClose }) => {
        const [allUsers, setAllUsers] = useState([]);
        const [loading, setLoading] = useState(true);
        const [searchQuery, setSearchQuery] = useState("");
        const [lastSearchQuery, setLastSearchQuery] = useState("");
        const { currentUser } = useUserStore();

        const [existingChatReceivers, setExistingChatReceivers] = useState(new Set());
        const SELF_CHAT_RECEIVER_ID_PREFIX = "_SELF_CHAT_";
        const SELF_CHAT_ID = currentUser?.id ? `${SELF_CHAT_RECEIVER_ID_PREFIX}${currentUser.id}` : null;

        const OFFICIAL_USER_UID = "Ecuxe0G9PKfsDlJ80bzodkeA5n92"; // Ensure this matches your Login.jsx

        useEffect(() => {
            const fetchInitialData = async () => {
                setLoading(true);
                try {
                    if (!currentUser?.id) {
                        setLoading(false);
                        setAllUsers([]);
                        setExistingChatReceivers(new Set());
                        return;
                    }

                    const userRef = collection(db, "users");
                    const querySnapshot = await getDocs(userRef);

                    const usersList = [];
                    querySnapshot.forEach((document) => {
                        if (document.id !== currentUser.id) {
                            usersList.push({ id: document.id, ...document.data() });
                        }
                    });
                    setAllUsers(usersList);

                    const currentUserChatsRef = doc(db, "userchats", currentUser.id);
                    const currentUserChatsSnap = await getDoc(currentUserChatsRef);
                    if (currentUserChatsSnap.exists()) {
                        const chats = currentUserChatsSnap.data().chats || [];
                        const receiverIds = new Set(chats.map(chat => chat.receiverId));
                        setExistingChatReceivers(receiverIds);
                    } else {
                        setExistingChatReceivers(new Set());
                    }

                } catch (err) {
                    console.error("AddUser: Error fetching initial data:", err);
                    toast.error("Error loading user data for adding chats."); // Use toast
                } finally {
                    setLoading(false);
                }
            };

            fetchInitialData();
        }, [currentUser?.id]);

        const handleFormSubmit = (e) => {
            e.preventDefault();
            setLastSearchQuery(searchQuery);
        };

        const handleAdd = async (selectedUser) => {
            if (!selectedUser) {
                toast.error("No user selected for adding."); // Use toast
                return;
            }

            const isSelfChat = selectedUser.id === SELF_CHAT_ID;

            if (selectedUser.id === currentUser.id && !isSelfChat) {
                toast.warn("You cannot add yourself as a regular chat partner."); // Use toast
                return;
            }

            if (existingChatReceivers.has(selectedUser.id)) {
                toast.info("Chat already exists with this user!"); // Use toast
                return;
            }

            const chatRef = collection(db, "chats");
            const currentUserChatsRef = doc(db, "userchats", currentUser.id);

            try {
                const newChatRef = doc(chatRef); // Get a new document reference with an auto-generated ID

                // Create the chat document with initial members
                await setDoc(newChatRef, {
                    createdAt: serverTimestamp(),
                    messages: [],
                    members: [currentUser.id, selectedUser.id], // Store members directly in the chat document
                    // Add other initial chat properties if needed, e.g., chatName for group chats
                });
                toast.success("Chat document created."); // Use toast

                const chatDataForCurrentUser = {
                    chatId: newChatRef.id,
                    lastMessage: "",
                    receiverId: selectedUser.id,
                    updatedAt: Date.now(),
                    isSeen: true, // Mark as seen for the current user
                };

                // Update current user's chat list
                await setDoc(currentUserChatsRef, {
                    chats: arrayUnion(chatDataForCurrentUser),
                }, { merge: true });
                toast.success(`Chat with ${selectedUser.username} added to your list!`); // Use toast

                // Removed the client-side update for the selected user's chat list.
                // This will now be handled by a Firebase Cloud Function.
                // The Cloud Function will be triggered by the creation of the 'chats' document.

                setExistingChatReceivers(prev => new Set(prev).add(selectedUser.id));
                setSearchQuery("");
                setLastSearchQuery("");
                if (onClose) {
                    onClose();
                }

            } catch (err) {
                console.error("AddUser: handleAdd: FATAL ERROR adding chat:", err);
                toast.error(`Failed to add chat: ${err.message || "Unknown error."}`); // Use toast
            }
        };

        const currentFilteredUsers = searchQuery.trim() !== ""
            ? allUsers.filter(u =>
                  u.username.toLowerCase().includes(searchQuery.toLowerCase())
              )
            : [];

        const usersToDisplay = [];
        if (currentUser?.id && SELF_CHAT_ID) {
            const isSelfChatAdded = existingChatReceivers.has(SELF_CHAT_ID);
            if (!isSelfChatAdded && ("myself".includes(searchQuery.toLowerCase()) || searchQuery.trim() === "")) {
                usersToDisplay.push({
                    id: SELF_CHAT_ID,
                    username: "My Notes",
                    avatar: currentUser.avatar || "./avatar.png",
                    isSelf: true,
                });
            }
        }
        usersToDisplay.push(...currentFilteredUsers);

        if (lastSearchQuery.trim() !== "") {
            const exactMatch = usersToDisplay.find(u => u.username.toLowerCase() === lastSearchQuery.toLowerCase() && !u.isSelf);
            if (exactMatch) {
                const index = usersToDisplay.indexOf(exactMatch);
                if (index > -1) {
                    usersToDisplay.splice(index, 1);
                }
                usersToDisplay.splice(usersToDisplay.findIndex(u => u.isSelf) + 1, 0, exactMatch);
            }
        }

        return (
            <div className="modal-overlay">
                <div className='addUser'>
                    <button className="close-button" onClick={onClose}>×</button>

                    <form onSubmit={handleFormSubmit}>
                        <input
                            type="text"
                            placeholder='Search username or "myself"'
                            name='username'
                            value={searchQuery}
                            onChange={(e) => setSearchQuery(e.target.value)}
                        />
                        <button type="submit">Search</button>
                    </form>

                    {loading ? (
                        <p>Loading users...</p>
                    ) : (
                        <div className="user-list">
                            {usersToDisplay.length > 0 ? (
                                usersToDisplay.map((u) => (
                                    <div className="user" key={u.id}>
                                        <img src={u.avatar || "./avatar.png"} alt="" className="user-avatar" />
                                        <span className="user-username">{u.username}</span>
                                        <button
                                            onClick={() => handleAdd(u)}
                                            disabled={existingChatReceivers.has(u.id)}
                                            className="user-add-button"
                                        >
                                            {existingChatReceivers.has(u.id) ? "Added" : (u.isSelf ? "Add Notes" : "Add User")}
                                        </button>
                                    </div>
                                ))
                            ) : (
                                <p>{searchQuery.trim() === "" ? "Start typing to search for users or add 'My Notes'." : "No users found matching your search."}</p>
                            )}
                        </div>
                    )}
                </div>
            </div>
        );
    };

    export default AddUser;
    