// detail/Detail.jsx

import React, { useEffect, useState, useCallback } from 'react';
import './detail.css'; // Ensure this CSS is updated as well
import { auth, db } from '../../lib/firebase';
import { signOut } from 'firebase/auth';
import { useChatStore } from '../../lib/chatStore';
import { useUserStore } from '../../lib/userStore';
import {
    arrayRemove,
    arrayUnion,
    doc,
    onSnapshot,
    updateDoc,
    deleteField,
    getDoc,
    serverTimestamp,
} from 'firebase/firestore';
import { X } from 'lucide-react';

const Detail = ({ onClose }) => {
    // Destructure necessary states and actions from your Zustand stores
    const { chatId, user, isCurrentUserBlocked, isReceiverBlocked, changeBlock } = useChatStore();
    const { currentUser, refreshCurrentUser } = useUserStore();

    // State for editing user bio
    const [editingBio, setEditingBio] = useState(false);
    const [bioInput, setBioInput] = useState(currentUser?.bio || "");

    // Update bioInput when currentUser changes (e.g., after initial load or refresh)
    useEffect(() => {
        setBioInput(currentUser?.bio || "");
    }, [currentUser]);

    // States for shared media (images/videos) and documents
    const [sharedMedia, setSharedMedia] = useState([]);
    const [sharedDocuments, setSharedDocuments] = useState([]);
    const [selectedMediaIndex, setSelectedMediaIndex] = useState(null);

    // States for chat settings
    const [messageSound, setMessageSound] = useState(true);
    const [messagePreviews, setMessagePreviews] = useState(true);

    // State for profile picture preview modal
    const [showProfilePreview, setShowProfilePreview] = useState(false);

    // States for Followers/Following features
    const [followersCount, setFollowersCount] = useState(0);
    const [followingCount, setFollowingCount] = useState(0);
    const [isFollowing, setIsFollowing] = useState(false); // Tracks if currentUser follows 'user'
    const [followersList, setFollowersList] = useState([]); // List of user objects who follow 'user'
    const [followingList, setFollowingList] = useState([]); // List of user objects 'user' is following

    // State to manage open/closed sections in the detail panel
    const [openSections, setOpenSections] = useState({
        chat: false,
        privacy: false,
        media: false,
        files: false,
        followers: false, // For followers list section
        following: false, // For following list section
    });

    // Helper to toggle section visibility
    const toggleSection = (key) => {
        setOpenSections((prev) => ({ ...prev, [key]: !prev[key] }));
    };

    /**
     * Diagnostic useEffect to log component lifecycle.
     * This will help confirm if the component is indeed unmounting and remounting,
     * which happens on a full page refresh.
     */
    useEffect(() => {
        console.log("Detail component Mounted for chatId:", chatId, "user:", user?.username);
        return () => {
            console.log("Detail component Unmounted for chatId:", chatId, "user:", user?.username);
        };
    }, [chatId, user?.username]);


    /**
     * Fetches and updates follower and following data for the displayed user
     * and checks if the current user is following the displayed user.
     * Uses onSnapshot for real-time updates.
     */
    const fetchFollowData = useCallback(async () => {
        // Only proceed if both user and currentUser are available
        if (!user || !currentUser) {
            // Reset all follow-related states if data is missing
            setFollowersCount(0);
            setFollowingCount(0);
            setIsFollowing(false);
            setFollowersList([]);
            setFollowingList([]);
            return () => {}; // Return an empty cleanup function
        }

        let unsubscribeCurrentUser = () => {};
        let unsubscribeUser = () => {};

        try {
            // 1. Listen to current user's document to determine if they are following 'user'
            const currentUserDocRef = doc(db, 'users', currentUser.id);
            unsubscribeCurrentUser = onSnapshot(currentUserDocRef, (snap) => {
                if (snap.exists()) {
                    const data = snap.data();
                    // 'following' array stores UIDs of users the currentUser follows
                    const followingArray = data.following || [];
                    const isUserFollowing = followingArray.includes(user.id);
                    setIsFollowing(isUserFollowing);
                }
            }, (error) => {
                console.error("Error fetching current user following data (onSnapshot):", error);
                // On error, assume not following and log
                setIsFollowing(false);
            });

            // 2. Listen to the displayed user's document for their followers and following lists
            const userDocRef = doc(db, 'users', user.id);
            unsubscribeUser = onSnapshot(userDocRef, async (snap) => {
                if (snap.exists()) {
                    const data = snap.data();
                    // 'followers' array stores UIDs of users who follow 'user'
                    const userFollowers = data.followers || [];
                    // 'following' array stores UIDs of users whom 'user' follows
                    const userFollowing = data.following || [];

                    setFollowersCount(userFollowers.length);
                    setFollowingCount(userFollowing.length);

                    // Fetch full user details for each ID in the followers list
                    const fetchedFollowers = [];
                    for (const followerId of userFollowers) {
                        try {
                            const followerDoc = await getDoc(doc(db, 'users', followerId));
                            if (followerDoc.exists()) {
                                fetchedFollowers.push({ id: followerDoc.id, ...followerDoc.data() });
                            }
                        } catch (err) {
                            console.error(`Error fetching follower ${followerId}:`, err);
                        }
                    }
                    setFollowersList(fetchedFollowers);

                    // Fetch full user details for each ID in the following list
                    const fetchedFollowing = [];
                    for (const followedId of userFollowing) {
                        try {
                            const followedDoc = await getDoc(doc(db, 'users', followedId));
                            if (followedDoc.exists()) {
                                fetchedFollowing.push({ id: followedDoc.id, ...followedDoc.data() });
                            }
                        } catch (err) {
                            console.error(`Error fetching followed user ${followedId}:`, err);
                        }
                    }
                    setFollowingList(fetchedFollowing);
                } else {
                    // If the user document no longer exists (e.g., deleted), reset states
                    setFollowersCount(0);
                    setFollowingCount(0);
                    setIsFollowing(false);
                    setFollowersList([]);
                    setFollowingList([]);
                    console.warn(`User document for ${user.id} not found during onSnapshot. Resetting follow data.`);
                }
            }, (error) => {
                console.error("Error fetching target user follow data (onSnapshot):", error);
                // On error, reset relevant states to avoid displaying stale data
                setFollowersCount(0);
                setFollowingCount(0);
                setIsFollowing(false);
                setFollowersList([]);
                setFollowingList([]);
            });

        } catch (err) {
            console.error("Error setting up follow data listeners:", err);
            // Ensure cleanup is attempted even if initial setup fails
            unsubscribeCurrentUser();
            unsubscribeUser();
        }

        // Return a cleanup function to unsubscribe from listeners when component unmounts or dependencies change
        return () => {
            unsubscribeCurrentUser();
            unsubscribeUser();
        };
    }, [user?.id, currentUser?.id]); // Dependencies: Re-run effect if the displayed user or current user changes

    // useEffect hook to call fetchFollowData when relevant dependencies change
    useEffect(() => {
        const cleanup = fetchFollowData();
        return () => {
            // Ensure cleanup function is called if it was returned
            if (typeof cleanup === 'function') {
                cleanup();
            }
        };
    }, [fetchFollowData]);


    /**
     * Handles the follow/unfollow action between the current user and the displayed user.
     * Updates Firestore documents for both users.
     * @param {Event} e The click event object.
     */
    const handleFollow = async (e) => {
        // Prevent the default form submission behavior (page refresh)
        e.preventDefault();

        // Prevent following/unfollowing self or if user data is missing
        if (!user || !currentUser || user.id === currentUser.id) {
            alert("Cannot follow/unfollow yourself or missing user data.");
            return;
        }

        const currentUserRef = doc(db, "users", currentUser.id);
        const targetUserRef = doc(db, "users", user.id);

        try {
            if (isFollowing) {
                // If currently following, unfollow
                await updateDoc(currentUserRef, {
                    following: arrayRemove(user.id) // Remove user.id from current user's following list
                });
                await updateDoc(targetUserRef, {
                    followers: arrayRemove(currentUser.id) // Remove current user's ID from target user's followers list
                });
            } else {
                // If not currently following, follow
                await updateDoc(currentUserRef, {
                    following: arrayUnion(user.id) // Add user.id to current user's following list
                });
                await updateDoc(targetUserRef, {
                    followers: arrayUnion(currentUser.id) // Add current user's ID to target user's followers list
                });
            }
            // State (isFollowing, counts) will be updated automatically by the onSnapshot listener in fetchFollowData
            refreshCurrentUser(); // Important: Refresh current user's store to ensure its 'following' list is up-to-date across the app
        } catch (err) {
            console.error("Failed to update follow status:", err);
            alert("Failed to update follow status. Please try again.");
        }
    };

    /**
     * Handles blocking/unblocking a user. Updates chat messages and user documents.
     * This function is intended to cause a page refresh if it's within a form and
     * the button's type is default ('submit') or if a global refresh is triggered.
     * No e.preventDefault() is called here, to allow the refresh.
     */
    const handleBlock = async () => { // Removed 'e' parameter
        // No e.preventDefault() here, to allow the global refresh if present.

        if (!user || !currentUser) {
            console.warn("Cannot block: user or currentUser is undefined.");
            return;
        }
        const userDocRef = doc(db, "users", currentUser.id); // Reference to the current user's document

        try {
            // Add a system message to the current chat indicating block/unblock action
            await updateDoc(doc(db, 'chats', chatId), {
                messages: arrayUnion({
                    senderId: currentUser.id,
                    text: isReceiverBlocked ? `You unblocked ${user.username}` : `You blocked ${user.username}`,
                    createdAt: new Date(),
                    system: true,
                }),
            });

            // Only send a reciprocal message to the other user if we are *blocking* them (not unblocking)
            if (!isReceiverBlocked) {
                await updateDoc(doc(db, 'chats', chatId), {
                    messages: arrayUnion({
                        senderId: user.id, // The recipient's perspective
                        text: `${currentUser.username} blocked you`, // Only indicate block from current user's side
                        createdAt: new Date(),
                        system: true,
                    }),
                });
            }

            // Update the current user's blocked list in Firestore
            await updateDoc(userDocRef, {
                blocked: isReceiverBlocked ? arrayRemove(user.id) : arrayUnion(user.id), // Add or remove the target user's ID
            });

            // Update the Zustand chat store's block state
            changeBlock();
            refreshCurrentUser(); // Refresh current user's data to reflect changes in blocked list

            // CONSIDER: If the refresh is global and not from this function directly,
            // you might need to explicitly trigger it here for 'Block User' if it's not happening automatically.
            // e.g., window.location.reload();
            // However, based on your description, it already refreshes, so we'll assume it's implicit.

        } catch (err) {
            console.error("Failed to update block:", err);
            alert("Failed to update block status. Please try again.");
        }
    };

    /**
     * Handles reporting and blocking a user.
     * Increments report count, adds system message, and then calls handleBlock.
     * This function is also intended to cause a page refresh implicitly.
     */
    const handleReportUser = async () => {
        if (!user || !currentUser || !chatId) {
            alert("Cannot report: Missing user, current user, or chat data.");
            return;
        }

        // Use a custom modal/dialog instead of window.confirm for better UX.
        if (!window.confirm(`Are you sure you want to report and block ${user.username}? This action will be recorded and the user will be blocked from sending you messages.`)) {
            return;
        }

        try {
            console.log(`Reporting user: ${user.username} (ID: ${user.id}) from chat: ${chatId} by ${currentUser.username} (ID: ${currentUser.id})`);

            // Update user's report count in Firestore
            await updateDoc(doc(db, 'users', user.id), {
                reportsCount: (user.reportsCount || 0) + 1, // Increment report count
                lastReportedAt: serverTimestamp(), // Record timestamp of last report
            });

            // Add a system message to the chat confirming report and block
            await updateDoc(doc(db, 'chats', chatId), {
                messages: arrayUnion({
                    senderId: currentUser.id,
                    text: `You reported and blocked ${user.username}. Our team will review.`,
                    createdAt: new Date(),
                    system: true,
                }),
            });

            // Call handleBlock() to also execute the blocking logic
            await handleBlock(); // This will not prevent default, allowing refresh if within a form

            alert(`${user.username} has been reported and blocked ✅. Thank you for helping keep the community safe. 🙏`);

        } catch (err) {
            console.error("Error reporting and blocking user:", err);
            alert("Failed to report and block user. Please try again.");
        }
    };

    /**
     * Handles saving the current user's bio to Firestore.
     */
    const handleSaveBio = async () => {
        if (!currentUser?.id) {
            console.warn("Cannot save bio: currentUser ID is undefined.");
            return;
        }
        try {
            await updateDoc(doc(db, "users", currentUser.id), {
                bio: bioInput, // Update the bio field
            });
            setEditingBio(false); // Exit editing mode
            refreshCurrentUser(); // Refresh current user's data in store to reflect new bio
        } catch (err) {
            console.error("Failed to update bio:", err);
            alert("Failed to save bio. Please try again.");
        }
    };

    /**
     * Toggles the message sound setting.
     */
    const handleToggleMessageSound = () => {
        setMessageSound(prev => !prev);
    };

    /**
     * Toggles the message previews setting.
     */
    const handleToggleMessagePreviews = () => {
        setMessagePreviews(prev => !prev);
    };

    /**
     * Clears the chat history for the current chat by deleting the 'messages' field.
     * Also updates the 'userchats' documents to clear the last message and mark as seen.
     */
    const handleClearChatHistory = async () => {
        // Use a custom modal/dialog instead of window.confirm for better UX.
        if (!window.confirm("Are you sure you want to clear chat history? This action cannot be undone.")) {
            return;
        }

        if (!chatId || !user || !currentUser) {
            console.warn("Cannot clear chat history: Missing chatId, user, or currentUser data.");
            alert("Cannot clear chat history: Please select a chat first.");
            return;
        }

        try {
            const chatDocRef = doc(db, "chats", chatId);

            // Delete the 'messages' field from the chat document
            await updateDoc(chatDocRef, {
                messages: deleteField()
            });

            // Update userchats documents for both current user and receiver
            const userIDs = [currentUser.id, user.id];
            for (const id of userIDs) {
                const userChatsRef = doc(db, 'userchats', id);
                const userChatsSnap = await getDoc(userChatsRef);

                if (userChatsSnap.exists()) {
                    const userChatsData = userChatsSnap.data();
                    // Find the specific chat entry in the user's chat list
                    const chatIndex = userChatsData.chats.findIndex(c => c.chatId === chatId);

                    if (chatIndex !== -1) {
                        // Create a new array with the specific chat's last message cleared
                        const updatedChats = userChatsData.chats.map((c, index) => {
                            if (index === chatIndex) {
                                return {
                                    ...c,
                                    lastMessage: "", // Clear last message preview
                                    isSeen: true,    // Mark as seen
                                    updatedAt: new Date(), // Update timestamp
                                };
                            }
                            return c;
                        });
                        // Update the userchats document with the modified chats array
                        await updateDoc(userChatsRef, { chats: updatedChats });
                    } else {
                        console.warn(`Chat entry for chatId ${chatId} not found in userchats for user ${id}.`);
                    }
                } else {
                    console.warn(`userchats document not found for user ${id}.`);
                }
            }

            console.log(`Chat history for chat ID: ${chatId} cleared successfully.`);
            alert("Chat history cleared!");

        } catch (err) {
            console.error("Failed to clear chat history:", err);
            alert("Failed to clear chat history. Please try again. Error: " + err.message);
        }
    };

    /**
     * Fetches shared media (images/videos) and documents from the current chat.
     * Uses onSnapshot for real-time updates.
     */
    useEffect(() => {
        // Clear media/documents if no chat is selected
        if (!chatId) {
            setSharedMedia([]);
            setSharedDocuments([]);
            return;
        }

        const chatDocRef = doc(db, 'chats', chatId);

        // Subscribe to real-time updates of the chat document
        const unSub = onSnapshot(chatDocRef, (res) => {
            if (res.exists()) {
                const messages = res.data()?.messages || [];

                // Filter for messages containing images or videos
                const mediaMessages = messages
                    .filter((msg) => msg.img || msg.video)
                    .map((msg, index) => {
                        if (msg.img) {
                            return {
                                type: 'image',
                                url: msg.img,
                                // Assign a name based on sender and index for clarity
                                name: msg.senderId === currentUser.id ? `You: Image ${index + 1}` : `${user?.username || 'User'}: Image ${index + 1}`,
                            };
                        } else if (msg.video) {
                            return {
                                type: 'video',
                                url: msg.video,
                                name: msg.senderId === currentUser.id ? `You: Video ${index + 1}` : `${user?.username || 'User'}: Video ${index + 1}`,
                            };
                        }
                        return null; // Should not happen with the filter, but good practice
                    })
                    .filter(Boolean); // Remove any null entries

                // Filter for messages containing documents
                const documentMessages = messages
                    .filter((msg) => msg.documentUrl)
                    .map((msg, index) => ({
                        type: 'document',
                        url: msg.documentUrl,
                        name: msg.fileName || `Document ${index + 1}`, // Use provided fileName or a generic one
                        sender: msg.senderId === currentUser.id ? "You" : user?.username || 'User',
                        createdAt: msg.createdAt ? msg.createdAt.toDate() : null, // Convert Firestore timestamp to Date object
                    }))
                    .filter(Boolean);

                // Set states, reversing to show most recent first
                setSharedMedia(mediaMessages.reverse());
                setSharedDocuments(documentMessages.reverse());
            } else {
                // If chat document doesn't exist, clear shared media/documents
                setSharedMedia([]);
                setSharedDocuments([]);
            }
        }, (error) => {
            console.error("Error fetching chat messages with onSnapshot:", error);
            // On error, clear shared media/documents
            setSharedMedia([]);
            setSharedDocuments([]);
        });

        // Cleanup function for the onSnapshot listener
        return () => unSub();
    }, [chatId, currentUser?.id, user?.username]); // Dependencies: Re-run when chat ID, current user ID, or other user's username changes


    /**
     * Handles clicking on the profile picture to show a larger preview.
     */
    const handleProfilePicClick = () => {
        // Only show preview if user has an avatar and is not blocked
        if (user?.avatar && !isReceiverBlocked) {
            setShowProfilePreview(true);
        }
    };


    // --- Conditional Rendering for Detail Component based on chat state ---

    // 1. If no chat is selected OR the current user's data isn't loaded
    if (!chatId || !currentUser) {
        console.log("Detail: No chat selected or current user not loaded.");
        return (
            <div className="detail">
                <div className="detail-close-button">
                    <X size={28} onClick={onClose} style={{ cursor: 'pointer' }} />
                </div>
                <div className="user placeholder">
                    <img src="./avatar.png" alt="Placeholder" />
                    <h2>Select a chat to view details</h2>
                    <p>Details will appear here once a chat is selected.</p>
                </div>
                <div className="info placeholder">
                    <p>No chat selected or user not logged in.</p>
                </div>
            </div>
        );
    }

    // 2. If a chat is selected, but the current user is blocked by the receiver
    // This condition is specifically for when 'user' in chatStore is set to null
    // because currentUser is blocked by 'user'.
    if (isCurrentUserBlocked) {
        console.log("Detail: Current user is blocked by receiver.");
        return (
            <div className="detail">
                <div className="detail-close-button">
                    <X size={28} onClick={onClose} style={{ cursor: 'pointer' }} />
                </div>
                <div className="user placeholder">
                    {/* Display receiver's avatar or a generic blocked icon */}
                    <img src={user?.avatar || './avatar.png'} alt="Blocked User" />
                    <h2>{user?.username || "Blocked User"}</h2> {/* Show receiver's name if available, else "Blocked User" */}
                    <p className="text-red-400">You have been blocked by this user. You cannot view their full details or send messages.</p>
                </div>
                <div className="info placeholder">
                    {/* Optionally, provide actions like logout here if desired */}
                    <button type="button" className="logout" onClick={() => signOut(auth)}>
                        Logout
                    </button>
                </div>
            </div>
        );
    }

    // 3. Fallback for when 'user' object is unexpectedly null at this point
    // This should ideally be covered by the isCurrentUserBlocked check, but for robustness
    if (!user) {
         console.warn("Detail: 'user' object is unexpectedly null, even after block check.");
         return (
            <div className="detail">
                <div className="detail-close-button">
                    <X size={28} onClick={onClose} style={{ cursor: 'pointer' }} />
                </div>
                <div className="user placeholder">
                    <img src="./avatar.png" alt="Placeholder" />
                    <h2>User Data Missing</h2>
                    <p>Could not load user details. Please try selecting the chat again.</p>
                </div>
                <div className="info placeholder">
                    <p>An error occurred or data is unavailable.</p>
                </div>
            </div>
        );
    }

    // 4. If none of the above conditions are met, render the full detail panel
    return (
        <>
            <div className="detail">
                <div className="detail-close-button">
                    <X size={28} onClick={onClose} style={{ cursor: 'pointer' }} />
                </div>

                <div className="user">
                    <img
                        src={isReceiverBlocked ? "./avatar.png" : user.avatar || './avatar.png'}
                        alt="User Avatar"
                        onClick={handleProfilePicClick}
                        style={{ cursor: user?.avatar && !isReceiverBlocked ? 'pointer' : 'default' }}
                    />
                    <h2>{isReceiverBlocked ? "Blocked user" : user.username || "No Name"}</h2>

                    {/* Conditional rendering for bio editing or display */}
                    {user?.id === currentUser?.id ? (
                        !editingBio ? (
                            <>
                                <p>{currentUser.bio || "Hey there! I'm using the melo ☺"}</p>
                                <button type="button" onClick={() => setEditingBio(true)}>Edit Bio</button>
                            </>
                        ) : (
                            <div className="bio-edit">
                                <input
                                    type="text"
                                    value={bioInput}
                                    onChange={(e) => setBioInput(e.target.value)}
                                    placeholder="Enter your bio..."
                                />
                                <div className="bio-buttons">
                                    <button type="button" onClick={handleSaveBio}>Save</button>
                                    <button type="button" onClick={() => setEditingBio(false)}>Cancel</button>
                                </div>
                            </div>
                        )
                    ) : (
                        <p>{user.bio || "Hey there! I'm using the melo ☺"}</p>
                    )}

                    {/* Followers and Following Counts */}
                    <div className="follow-stats">
                        <span onClick={() => toggleSection("followers")} className="stat-item">
                            <span className="count">{followersCount}</span> Followers
                        </span>
                        <span onClick={() => toggleSection("following")} className="stat-item">
                            <span className="count">{followingCount}</span> Following
                        </span>
                    </div>

                    {/* Follow/Unfollow Button (only if not viewing own profile) */}
                    {user?.id !== currentUser?.id && (
                        <button
                            type="button" // Keep type="button" to prevent refresh
                            onClick={handleFollow}
                            disabled={isCurrentUserBlocked || isReceiverBlocked} // Disable if either side is blocked
                            className={`follow-button ${isFollowing ? 'unfollow-btn' : 'follow-btn'}`}
                        >
                            {isFollowing ? "Unfollow" : "Follow"}
                        </button>
                    )}
                </div>

                <div className="info">
                    {/* Chat Settings Section */}
                    <div className="option">
                        <div className="title" onClick={() => toggleSection("chat")}>
                            <span>Chat Settings</span>
                            <img src={openSections.chat ? "./arrowUp.png" : "./arrowDown.png"} alt="" />
                        </div>
                        {openSections.chat && (
                            <div className="content">
                                <p>Configure your chat experience.</p>
                                <div className="setting-item">
                                    <span>Message Sound</span>
                                    <label className="switch">
                                        <input
                                            type="checkbox"
                                            checked={messageSound}
                                            onChange={handleToggleMessageSound}
                                        />
                                        <span className="slider round"></span>
                                    </label>
                                </div>
                                <div className="setting-item">
                                    <span>Message Previews</span>
                                    <label className="switch">
                                        <input
                                            type="checkbox"
                                            checked={messagePreviews}
                                            onChange={handleToggleMessagePreviews}
                                        />
                                        <span className="slider round"></span>
                                    </label>
                                </div>
                                <button type="button" className="clear-chat-btn" onClick={handleClearChatHistory}>
                                    Clear Chat History
                                </button>
                            </div>
                        )}
                    </div>

                    {/* Privacy & Help Section */}
                    <div className="option">
                        <div className="title" onClick={() => toggleSection("privacy")}>
                            <span>Privacy & Help</span>
                            <img src={openSections.privacy ? "./arrowUp.png" : "./arrowDown.png"} alt="" />
                        </div>
                        {openSections.privacy && (
                            <div className="content">
                                <p>Manage block list, report users, and view help resources.</p>
                                <button
                                    // Removed type="button" to allow default submit behavior (page refresh if in a form)
                                    onClick={handleReportUser}
                                    disabled={isCurrentUserBlocked || isReceiverBlocked} // Disable if already blocked
                                    className="privacy-action-btn report-btn"
                                >
                                    Report & Block User
                                </button>
                                <div className="contact-info">
                                    <p>
                                        📞 <a href="tel:+916370381040">+91 63703 81040</a>
                                    </p>
                                    <p>
                                        📧 <a href="mailto:milankumar07@outlook.com">milankumar07@outlook.com</a>
                                    </p>
                                </div>
                            </div>
                        )}
                    </div>

                    {/* Followers Section */}
                    <div className="option">
                        <div className="title" onClick={() => toggleSection("followers")}>
                            <span>Followers ({followersCount})</span>
                            <img src={openSections.followers ? "./arrowUp.png" : "./arrowDown.png"} alt="" />
                        </div>
                        {openSections.followers && (
                            <div className="content user-list">
                                {followersList.length > 0 ? (
                                    followersList.map(follower => (
                                        <div key={follower.id} className="user-list-item">
                                            <img src={follower.avatar || './avatar.png'} alt={follower.username} />
                                            <span>{follower.username}</span>
                                        </div>
                                    ))
                                ) : (
                                    <p>No followers yet.</p>
                                )}
                            </div>
                        )}
                    </div>

                    {/* Following Section */}
                    <div className="option">
                        <div className="title" onClick={() => toggleSection("following")}>
                            <span>Following ({followingCount})</span>
                            <img src={openSections.following ? "./arrowUp.png" : "./arrowDown.png"} alt="" />
                        </div>
                        {openSections.following && (
                            <div className="content user-list">
                                {followingList.length > 0 ? (
                                    followingList.map(followed => (
                                        <div key={followed.id} className="user-list-item">
                                            <img src={followed.avatar || './avatar.png'} alt={followed.username} />
                                            <span>{followed.username}</span>
                                        </div>
                                    ))
                                ) : (
                                    <p>{user.username} isn't following anyone yet.</p>
                                )}
                            </div>
                        )}
                    </div>

                    {/* Shared Media Section */}
                    <div className="option">
                        <div className="title" onClick={() => toggleSection("media")}>
                            <span>Shared Media</span>
                            <img src={openSections.media ? "./arrowUp.png" : "./arrowDown.png"} alt="" />
                        </div>
                        {openSections.media && (
                            <div className="photos">
                                {sharedMedia.length > 0 ? (
                                    sharedMedia.map((mediaItem, index) => (
                                        <div
                                            className="photoItem"
                                            key={index}
                                            onClick={() =>
                                                setSelectedMediaIndex(selectedMediaIndex === index ? null : index)
                                            }
                                        >
                                            {mediaItem.type === 'image' ? (
                                                <img
                                                    src={mediaItem.url}
                                                    alt={`Shared ${mediaItem.type} ${index + 1}`}
                                                    onError={(e) => {
                                                        e.target.src = "./fallback-image.png";
                                                    }}
                                                />
                                            ) : (
                                                <video
                                                    controls
                                                    src={mediaItem.url}
                                                    alt={`Shared ${mediaItem.type} ${index + 1}`}
                                                    onError={(e) => {
                                                        console.error("Error loading video:", e);
                                                    }}
                                                >
                                                    Your browser does not support the video tag.
                                                </video>
                                            )}
                                            {selectedMediaIndex === index && (
                                                <button
                                                    type="button" // Explicitly set type to button
                                                    className="download-btn"
                                                    onClick={(e) => {
                                                        e.stopPropagation(); // Prevent photoItem click from toggling
                                                        const link = document.createElement('a');
                                                        link.href = mediaItem.url;
                                                        link.download = mediaItem.name || `${mediaItem.type}-${index + 1}.${mediaItem.type === 'image' ? 'jpg' : 'mp4'}`;
                                                        document.body.appendChild(link);
                                                        link.click();
                                                        document.body.removeChild(link);
                                                    }}
                                                    title={`Download ${mediaItem.type}`}
                                                >
                                                    <svg
                                                        xmlns="http://www.w3.org/2000/svg"
                                                        width="16"
                                                        height="16"
                                                        fill="white"
                                                        viewBox="0 0 24 24"
                                                    >
                                                        <path d="M5 20h14v-2H5v2zm7-18v12l5-5h-3V6h-4v3H7l5 5z" />
                                                    </svg>
                                                </button>
                                            )}
                                            <span>{mediaItem.name}</span>
                                        </div>
                                    ))
                                ) : (
                                    <p>No shared media</p>
                                )}
                            </div>
                        )}
                    </div>

                    {/* Shared Files Section */}
                    <div className="option">
                        <div className="title" onClick={() => toggleSection("files")}>
                            <span>Shared Files</span>
                            <img src={openSections.files ? "./arrowUp.png" : "./arrowDown.png"} alt="" />
                        </div>
                        {openSections.files && (
                            <div className="content shared-files-list">
                                {sharedDocuments.length > 0 ? (
                                    sharedDocuments.map((docItem, index) => (
                                        <a
                                            key={index}
                                            href={docItem.url}
                                            target="_blank"
                                            rel="noopener noreferrer"
                                            className="shared-file-item"
                                            title={`Click to view/download ${docItem.name}`}
                                        >
                                            <img src="./document.png" alt="Document Icon" className="file-icon" />
                                            <div className="file-info">
                                                <span>{docItem.name}</span>
                                                <span className="file-meta">
                                                    Sent by {docItem.sender} {docItem.createdAt ? `on ${docItem.createdAt.toLocaleDateString()}` : ''}
                                                </span>
                                            </div>
                                        </a>
                                    ))
                                ) : (
                                    <p>No shared documents.</p>
                                )}
                            </div>
                        )}
                    </div>

                    {/* Block/Unblock Button (now outside options, below sections) */}
                    <button onClick={handleBlock} disabled={isCurrentUserBlocked}>
                        {isCurrentUserBlocked
                            ? "You are blocked!" // If the current user is blocked by the receiver
                            : isReceiverBlocked
                                ? "Unblock User" // If the current user has blocked the receiver
                                : "Block User"}
                    </button>

                    {/* Logout Button */}
                    <button type="button" className="logout" onClick={() => signOut(auth)}>
                        Logout
                    </button>
                </div>
            </div>

            {/* Profile Picture Preview Overlay */}
            {showProfilePreview && user?.avatar && (
                <div className="profile-preview-overlay" onClick={() => setShowProfilePreview(false)}>
                    <div className="profile-preview-content">
                        <img
                            src={user.avatar}
                            alt={`${user.username}'s Profile Picture`}
                            className="profile-preview-img"
                            onClick={() => setShowProfilePreview(false)}
                        />
                        <span className="profile-preview-username">{user.username}</span>
                    </div>
                </div>
            )}
        </>
    );
};

export default Detail;
